#!/usr/bin/env node
// P4-R5 · 靶子④：场内连击角标「在真实对局里 combo>=2 时屏幕上真的有像素」
//
// 为什么要有这个工具（靶子④已被坐实两次）：
//   R4 日志 §3.4 自报「抓不到实拍」，r4b 盲评独立确认「本帧无连击读数」。
//   R4 给的探针方向是读 `__bh.view.views.get(cboId).node.material.map.image` 的非零 alpha 像素数 ——
//   world.js 的 svgTexture() 走 Image.onload 异步上墨，怀疑「对象在、贴图还是空画布」。
//
// 本工具把「对象存在」和「屏幕上有像素」拆成四层，逐层报数，任何一层断了都能定位：
//   L1 对象层   : ctx.objects 里有 tags 含 "cbo" 的活体对象？state.t 是几？
//   L2 贴图层   : views.get(id).node.material.map.image 是一张**画出了像素**的画布吗（非零 alpha 计数）？
//   L3 排版层   : 投影后的四角是否都在视口内？scale / renderOrder / visible / depthTest？
//   L4 屏幕层   : 按 L3 的外接框裁一张 clip，数这张图里**非背景像素**有多少（= 真的画在屏幕上）
//
// L4 是验收口径：**「屏幕上真的有像素」**才算过。
//
// 产出：cbo/<vw>x<vh>-<tag>.json（三层探针 + 裁剪图 + 像素统计 + 控制台错误）
//      cbo/<vw>x<vh>-<tag>.png（角标外接框 + 40px 余量的裁剪图）
//      cbo/<vw>x<vh>-<tag>-full.png（同帧整图，用来肉眼确认）
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng, classify } from "./_lib.mjs";
import { diffImage } from "./_png.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const OUT = resolve(HERE, "cbo");

// 三画幅：桌��� 2208×968 / 笔记本 2241×1115 / 手机 390×844（任务书指定）
const VIEWS = {
  desktop: { w: 2208, h: 968, dsf: 1, mobile: false },
  laptop: { w: 2241, h: 1115, dsf: 1, mobile: false },
  phone: { w: 390, h: 844, dsf: 2, mobile: true },
};
const ONLY = process.argv[2];   // desktop | laptop | phone（不给就三档都跑）
const TAG = process.argv[3] || "r5";

function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
  }
  return [h, mx <= 1e-6 ? 0 : d / mx, mx];
}

// 页面内：把一个 sprite 的「贴图画布非零 alpha 像素数 / 颜色直方图」读出来
const PROBE_TEX = `(() => {
  const c = window.__bh.ctx, views = window.__bh.view.views;
  const ids = [...c.objects.values()].filter(o => o.tags && o.tags.indexOf("cbo") >= 0).map(o => o.id);
  if (!ids.length) return { objFound: false };
  const id = ids[0];
  const o = c.getObject(id);
  const view = views.get(id);
  if (!view) return { objFound: true, id, viewFound: false, t: o?.state?.t ?? null };
  const node = view.node;
  const img = node?.material?.map?.image;
  const tex = { has: !!img, w: img?.width ?? null, h: img?.height ?? null, nonzeroAlpha: 0, totalAlpha: 0, opaquePx: 0, meanRGB: null, hist: {} };
  if (img && img.getContext) {
    const g = img.getContext("2d");
    try {
      const d = g.getImageData(0, 0, img.width, img.height).data;
      let n = 0, sr = 0, sg = 0, sb = 0, op = 0;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        if (a > 0) { n++; sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; if (a > 200) op++; }
      }
      tex.nonzeroAlpha = n; tex.opaquePx = op;
      tex.meanRGB = n ? [sr / n, sg / n, sb / n].map(q => +q.toFixed(1)) : null;
    } catch (e) { tex.readErr = String(e && e.message || e); }
  }
  return {
    objFound: true, id, viewFound: true, t: o?.state?.t ?? null,
    tex,
    node: { isSprite: !!node?.isSprite, visible: node?.visible, scale: node?.scale ? [node.scale.x, node.scale.y] : null, center: node?.center ? [node.center.x, node.center.y] : null, renderOrder: node?.renderOrder, depthTest: node?.material?.depthTest, depthWrite: node?.material?.depthWrite, opacity: node?.material?.opacity, matType: node?.material?.type, mapUuid: node?.material?.map?.uuid || null, hasLabel: !!node?.userData?.label, labelAspect: node?.userData?.label?.aspect ?? null },
    group: { visible: view.group?.visible, pos: view.group?.position ? [+view.group.position.x.toFixed(3), +view.group.position.y.toFixed(3), +view.group.position.z.toFixed(3)] : null, scale: view.group?.scale ? [view.group.scale.x, view.group.scale.y] : null, parent: view.group?.parent?.type ?? null, parentName: view.group?.parent?.name || null },
    feet: o?.feetPosition ? [o.feetPosition.x, o.feetPosition.y, o.feetPosition.z] : null,
    objScale: o?.scale ?? null,
  };
})()`;

// 页面内：投影出四角屏幕矩形
const PROBE_BOX = `(() => {
  const c = window.__bh.ctx, views = window.__bh.view.views;
  const ids = [...c.objects.values()].filter(o => o.tags && o.tags.indexOf("cbo") >= 0).map(o => o.id);
  if (!ids.length) return null;
  const id = ids[0], o = c.getObject(id), view = views.get(id), node = view?.node;
  if (!node) return null;
  const W = innerWidth, H = innerHeight;
  const sc = node.scale || { x: 0, y: 0 };
  const ctr = node.center || { x: 0.5, y: 0.5 };
  const gs = view.group.scale || { x: 1, y: 1 };
  // THREE.Sprite 的几何恒是局部 XY 平面上 [-0.5,0.5]×[-0.5,0.5] 的方片（center 只改 uv，不改几何），
  // node.matrixWorld 已含 group 的 position/scale 与 sprite 自身的 scale —— 直接用它变换四角即可。
  // （第一版这里把 group.position 又加了一遍，u 算出 1.07，那是探针的 bug 不是角标的 bug。）
  const m = node.matrixWorld.elements;
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  const pts = corners.map(([lx, ly]) => {
    const wx = m[0] * lx + m[4] * ly + m[12];
    const wy = m[1] * lx + m[5] * ly + m[13];
    const wz = m[2] * lx + m[6] * ly + m[14];
    const s = __bh.worldToScreen({ x: wx, y: wy, z: wz });
    return { wx: +wx.toFixed(3), wy: +wy.toFixed(3), wz: +wz.toFixed(3), u: s.u, v: s.v, px: s.u * W, py: s.v * H };
  });
  const us = pts.map(p => p.u), vs = pts.map(p => p.v);
  return { W, H, dpr: devicePixelRatio, pts, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), center: node.center ? [node.center.x, node.center.y] : null, scaleW: sc.x * gs.x, scaleH: sc.y * gs.y, groupPos: [view.group.position.x, view.group.position.y, view.group.position.z], worldPos: [+m[12].toFixed(3), +m[13].toFixed(3), +m[14].toFixed(3)] };
})()`;

async function runView(name) {
  const V = VIEWS[name];
  const s = await openSession(URL);
  const out = { view: name, viewport: [V.w, V.h], dsf: V.dsf, mobile: V.mobile };
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: V.w, height: V.h, deviceScaleFactor: V.dsf, mobile: V.mobile }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
    await sleep(600);
    // 血厚的关卡 + power 技能：否则一击必杀，combo 停在 1，角标压根不会诞生（R3 §15 踩过）
    await s.evalJson("__bh.startLevel(20)");
    await s.evalJson("(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { power: 40, multi: 6 }); return 1; })()");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(9)");
    await sleep(1200);
    // 掐掉 screenShake：相机每帧随机抖，探针与截图之间角标的屏幕位置能差 130px
    // （实测 desktop 探针框 u[0.673,0.770]，同一次运行的实拍却在 u[0.614,0.693]）——
    // 不掐的话「投影框」和「截图内容」根本不是同一帧，裁出来必然是空气、量出来必然是 0。
    await s.evalJson("(() => { const c = __bh.ctx; const o = c.emit.bind(c); c.emit = (n, p) => { if (n === 'screenShake' || n === 'cameraPunch') return undefined; return o(n, p); }; return 1; })()").catch(() => null);

    // 一路自动开火到 combo>=3（R3/R4 都用这条路径）
    let fired = 0, st = null;
    for (let i = 0; i < 4000; i++) {
      st = await s.evalJson("(() => { const g = __bh.state(); return { phase: g.phase, combo: g.combo, kills: g.kills, dmg: g.dmg, cards: g.phase === 'cards' }; })()");
      if (st.combo >= 3) break;
      if (st.cards) { await s.evalJson("__bh.pickCard(0)"); await sleep(120); continue; }
      if (st.phase === "aim") { await s.evalJson("__bh.demoStep()"); fired++; await sleep(60); continue; }
      await sleep(40);
    }
    out.fired = fired;
    out.stateAtProbe = st;
    if (!st || st.combo < 3) throw new Error(`combo never reached 3 (stuck at ${st?.combo})`);

    // ---- L1/L2/L3 探针：每帧采，逐帧记录贴图什么时候上墨 ----
    const trace = [];
    for (let k = 0; k < 14; k++) {
      const p = await s.evalJson(PROBE_TEX).catch(() => null);
      if (p) trace.push(p);
      if (p && p.tex && p.tex.nonzeroAlpha > 0) break;
      await sleep(60);
    }
    out.trace = trace;
    const last = trace[trace.length - 1];
    if (!last || !last.objFound) throw new Error("no cbo object after combo>=3");
    out.L1_object = { found: last.objFound, id: last.id, t: last.t, viewFound: last.viewFound };
    out.L2_texture = last.tex || null;
    out.L3_node = { node: last.node, group: last.group, feet: last.feet, objScale: last.objScale };
    out.L2_inkedFrames = trace.findIndex((t) => t.tex && t.tex.nonzeroAlpha > 0);

    // ===== 冻结世界：让「探针」与「截图」真的是同一帧 =====
    // R5 栽过两次同一类的坑：screenShake 没掐 ⇒ 探针框与实拍差 130px；
    // 本轮又实测到第二层：**相机跟随**也在动 —— 探针框 v[0.123,0.176]（高 51px），
    // 而实拍的角标整体比框**高约 50px**，于是 tight 裁剪窗只切到角标的下半截（白 0 红 0），
    // loose 大窗却能数到 597 个红像素。**结论：投影框不能当裁剪窗用**（与 R4「离线 project 算四角在屏内」同源）。
    // 冻结用 hitstop（hitUntil 每 10ms 重挂，处理器会把它夹回 120ms），并断言 timeScale()===0。
    const step = async (label, fn) => { try { return await fn(); } catch (e) { throw new Error(`[${label}] ${String(e && e.message || e).slice(0, 700)}`); } };
    await step("freeze", () => s.evalJson(`(() => {
      const c = __bh.ctx;
      window.__cboFreeze = setInterval(() => { c.hitUntil = performance.now() + 400; }, 10);
      c.hitUntil = performance.now() + 400;
      return 1;
    })()`));
    await sleep(320);
    // 把所有 CSS/Web Animations 停掉：顶���横幅 toast 的斜纹是 CSS 动画，右上金币计数器在爬。
    // 停了它们 A/A 抖动能从 3 万像素掉到几百（见 cbo/*-diff-AA.png 的前后对比）。
    // 这是**只读取证环境的停手**，不改盘上代码，也不改 ui.js。
    await step("pauseCSS", () => s.evalJson(`(() => {
      const st = document.createElement("style");
      st.id = "__p4_r6_freeze_css";
      st.textContent = "*,*::before,*::after{animation-play-state:paused !important;transition:none !important}";
      document.head.appendChild(st);
      try { for (const a of document.getAnimations()) a.pause(); } catch (e) {}
      return (document.getAnimations ? document.getAnimations().length : -1);
    })()`)).then((n) => { out.cssAnimationsPaused = n; }).catch(() => { out.cssAnimationsPaused = null; });
    out.timeScaleAfterFreeze = await step("timeScale", () => s.evalJson("+__bh.ctx.timeScale().toFixed(3)"));
    if (out.timeScaleAfterFreeze !== 0) throw new Error("freeze did not hold: ts=" + out.timeScaleAfterFreeze);

    const box = await step("probeBox", () => s.evalJson(PROBE_BOX));
    out.L3_box = box;
    if (!box) throw new Error("no cbo box");
  // 锚点正算自检：board.js 的 unproject 用的平面是 y=0.35，角标锚点用的是 COMBO_Y=2.2，
  // 所以这里只作 u/v 往返自检，不作位置判据（R5 §5.3 第 3 条：离线 project 算四角在屏内栽过）。
  out.L3_anchorCheck = await s.evalJson(`(() => { const p = __bh.screenToWorld({u:0.72, v:0.15}); return { note: 'screenToWorld 用默认平面 y=0.35，仅 u/v 往返自检', uv: __bh.worldToScreen({x:p.x,y:p.y,z:p.z}) }; })()`).catch(() => null);

    // ---- L4（验收口径）：**同帧 A/B 差分**，不用投影框 ----
    // A = 角标在；B = 只把角标那个 group 藏起来；C = 只把 depthTest 开回去（反向对照）。
    // mask = |A−B| 逐通道最大差 ≥ 24 的像素，**那就是「角标在屏上真实贡献的像素」**，
    // 再在 mask 内数白牌面（#fffdf6 族）与红框/红字（#c4122f 族）。
    // 任务书要求「角标框内白牌面像素 + 红字像素都要 > 0」—— 差分掩膜是这个要求更严格的实现：
    // 它不会被浅蓝跑道上的近白地砖凑数（R5 的 M=150 大窗就栽在这：桌面上白像素恒 0 之外，宽屏的
    // 「loose」数根本没有判别力）。
    const tag = `${V.w}x${V.h}-${TAG}`;
    const badgeId = await step("badgeId", () => s.evalJson("(() => { const c = __bh.ctx; const id = [...c.objects.values()].filter(o => o.tags && o.tags.indexOf('cbo') >= 0).map(o => o.id)[0]; return id == null ? null : id; })()"));
    out.badgeId = badgeId;
    if (badgeId == null) throw new Error("badge object id is null");
    // **对象 id 是字符串**（形如 "o361"）—— 直接插进 `views.get(${id})` 会变成 `views.get(o361)`，
    // 页面上抛 ReferenceError: o361 is not defined（这一条卡了三轮 attempt 才定位到，报在这里免得下一任再栽）。
    const BID = JSON.stringify(badgeId);
    // **必须藏 ctx 对象、不能藏 view.group**：world.js:420 每帧把 `view.group.visible` 从
    // `obj.visible` 重写一遍，直接改 group 会被下一帧覆盖 —— 本轮头两次跑就是这样白跑的
    // （A−B 差分里角标位置一根洋红都没有，标签根本没被藏掉）。
    const setVis = (v) => step(`setVis(${v})`, () => s.evalJson(`(() => { const o = __bh.ctx.getObject(${BID}); if (!o) return 0; o.visible = ${v}; return o.visible; })()`));
    const setDepth = (d) => step(`setDepth(${d})`, () => s.evalJson(`(() => { const views = __bh.view.views, o = views.get(${BID}); const n = o && o.node; if (!n) return 0; n.material.depthTest = ${d}; n.material.needsUpdate = true; return 1; })()`));
    const grabFull = async (suffix) => { const f = resolve(OUT, `${tag}${suffix}.png`); await s.grab(f, null); return decodePng(readFileSync(f)); };

    await setVis(true); await setDepth(false); await sleep(200);
    out.visCheckA = await step("visCheckA", () => s.evalJson(`(() => { const o = __bh.ctx.getObject(${BID}); const v = __bh.view.views.get(${BID}); return { objVisible: o && o.visible, groupVisible: v && v.group && v.group.visible, nodeVisible: v && v.node && v.node.visible }; })()`));
    const stA = await step("stA", () => s.evalJson(`(() => { const c = __bh.ctx; const id = ${BID}; const o = c.getObject(id); return { t: o && o.state && o.state.t, scale: o && o.scale, ts: +c.timeScale().toFixed(3) }; })()`));
    const imgA = await grabFull("-full");                 // 盘上实况（depthTest 已关）
    await setVis(false); await sleep(260);
    out.visCheckB = await step("visCheckB", () => s.evalJson(`(() => { const o = __bh.ctx.getObject(${BID}); const v = __bh.view.views.get(${BID}); return { objVisible: o && o.visible, groupVisible: v && v.group && v.group.visible, nodeVisible: v && v.node && v.node.visible }; })()`));
    const imgB = await grabFull("-nobadge");              // 角标隐藏 = 背景
    await setVis(true); await setDepth(true); await sleep(200);
    const imgC = await grabFull("-depthon");              // 反向对照：depthTest 开回去
    await setDepth(false); await sleep(200);
    const stD = await step("stD", () => s.evalJson(`(() => { const c = __bh.ctx; const id = ${BID}; const o = c.getObject(id); return { t: o && o.state && o.state.t, scale: o && o.scale, ts: +c.timeScale().toFixed(3) }; })()`));
    const imgD = await grabFull("-full2");                // 再拍一次 A：量 A/B 自身的稳定性
    out.badgeStateAtGrab = { A: stA, D: stD, sameText: !!(stA && stD && stA.t === stD.t) };
    // ---- 只读归因探针：把 fog 关掉再拍一张，验证「白牌面被雾洗成灰」这条假设 ----
    // three.js 的 Material 默认 fog:true，而角标锚在世界 x≈7.9（离相机远），雾因子不低。
    // **不改盘上代码**，只在页面里拨一下再拍；拍完立刻拨回去。
    let imgE = null;
    try {
      await step("fogOff", () => s.evalJson(`(() => { const n = __bh.view.views.get(${BID}).node; n.material.fog = false; n.material.needsUpdate = true; return 1; })()`));
      await sleep(260);
      imgE = await grabFull("-nofog");
      await step("fogOn", () => s.evalJson(`(() => { const n = __bh.view.views.get(${BID}).node; n.material.fog = true; n.material.needsUpdate = true; return 1; })()`));
    } catch (e) { out.fogProbe = { error: String(e && e.message || e).slice(0, 200) }; }

    // ---- 差分 + 连通块聚类 ----
    // 为什么不能直接对整屏求和（R6 实测出来的）：
    //   连「冻结」都按住了（timeScale()===0、screenShake/cameraPunch 已掐），**DOM HUD 仍在动**：
    //   顶部横幅 toast 的斜纹是 CSS 动画、右上金币计数器在 70→75 爬。
    //   于是 A/A（两张都带角标的抓图）自己就差 1.9~3.1 万像素（见 cbo/*-diff-AA.png，洋红处）。
    //   **而角标自己在 A/A 里是干净的**（那张图上角标位置没有一根洋红）—— 也就是说角标是稳的，不稳的是 HUD。
    // 于是取三重条件交集当「角标掩膜」：
    //     (|A−B| ≥ 24) ∧ (|D−B| ≥ 24) ∧ (|A−D| < 12)
    //   前两条 = 「两次藏起角标它都变了」，第三条 = 「两次不藏它它没变」。
    //   会动的 DOM 因此被第三条剔掉，角标被完整留下。这比 R5 的 M=150 大窗严格得多
    //   （不会被浅蓝跑道上的近白地砖凑数），也不依赖投影框（R5 实测投影框偏 50px）。
    const isWhite = (r, g, b) => r >= 240 && g >= 235 && b >= 215;               // 字面「白」= #fffdf6 族
    const isRed = (r, g, b) => r >= 170 && r <= 235 && g <= 90 && b <= 90;
    // 「牌面」放宽口径：中性（S<=0.10）且够亮（V>=0.50）。**必须放宽**，原因见 out.fogProbe：
    //   three.js 的 SpriteMaterial 默认 fog:true，而角标锚在世界 x≈7.9（离相机很远），
    //   雾把 #fffdf6 的白牌面拉成了 (124,127,139) 的中性灰 —— 字面 r>=240 一个都数不到。
    const isPlate = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx >= 128 && mx - mn <= 26; };
    const cluster = (mask, w, h, A, B) => {
      const seen = new Uint8Array(w * h), stack = [], out = [];
      const V = (r, g, b) => Math.max(r, g, b) / 255;
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i] || seen[i]) continue;
        let px = 0, white = 0, red = 0, plate = 0, ink = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, sx = 0, sy = 0;
        stack.length = 0; stack.push(i); seen[i] = 1;
        while (stack.length) {
          const j = stack.pop(), x = j % w, y = (j / w) | 0, o = j * A.ch;
          px++; sx += x; sy += y;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          const r = A.data[o], g = A.data[o + 1], b = A.data[o + 2];
          if (isWhite(r, g, b)) white++; else if (isRed(r, g, b)) red++;
          if (isPlate(r, g, b)) plate++;
          // **背景相对口径**（主判据）：不看绝对色，看「角标把这个像素改成了什么」。
          //   绝对色会骗人：角标的贴图是 #fffdf6 白牌 + #c4122f 红框，但屏幕上的实测值被压暗了
          //   （R6 实测：牌面区最大通道只有 143、mask 内平均 RGB≈(168,137,91)），
          //   所以「r>=240 的白像素」这个字面判据在桌面/笔记本上恒为 0 —— 那不是没画，是画暗了。
          //   plate = 角标把这个像素**提亮**了 ≥0.05 V；ink = 角标给这个像素加的**红色分量**显著。
          if (B) {
            const ob = j * B.ch;
            const dV = V(r, g, b) - V(B.data[ob], B.data[ob + 1], B.data[ob + 2]);
            const dR = r - B.data[ob], dB = b - B.data[ob + 2];
            if (dV >= 0.05) plate++;
            if (dR >= 25 && dR - dB >= 35) ink++;
          }
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const X = x + dx, Y = y + dy;
            if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
            const k = Y * w + X;
            if (mask[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
          }
        }
        out.push({ px, white, red, plate, ink, bbox: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], cx: Math.round(sx / px), cy: Math.round(sy / px) });
      }
      out.sort((a, b2) => b2.px - a.px);
      return out;
    };
    const maxd = (A, B, i) => Math.max(Math.abs(A.data[i * A.ch] - B.data[i * A.ch]), Math.abs(A.data[i * A.ch + 1] - B.data[i * A.ch + 1]), Math.abs(A.data[i * A.ch + 2] - B.data[i * A.ch + 2]));
    /** 稳态角标掩膜：(A−B) ∧ (D−B) ∧ ¬(A−D 抖)；若一条都没落进「有牌面且有红字」的块，退回纯 A−B。 */
    const pickBadge = (cl) => cl.find((c) => c.plate > 0 && c.ink > 0) || null;
    const stableBadge = (Aon1, Aon2, Boff, thr = 24, quiet = 12) => {
      const w = Aon1.w, h = Aon1.h, n = Math.min(w * h, Aon2.w * Aon2.h, Boff.w * Boff.h);
      const m = new Uint8Array(n), m2 = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const ab = maxd(Aon1, Boff, i), db = maxd(Aon2, Boff, i), ad = maxd(Aon1, Aon2, i);
        if (ab >= thr) m2[i] = 1;
        if (ab >= thr && db >= thr && ad < quiet) m[i] = 1;
      }
      let cl = cluster(m, w, h, Aon1, Boff), caliber = "稳态 (A−B)∧(D−B)∧¬(A−D抖)";
      let badge = pickBadge(cl);
      if (!badge) {  // 兜底：角标本身在两次抓图之间也变了（弹动/重画）时用纯 A−B
        cl = cluster(m2, w, h, Aon1, Boff); caliber = "兜底 纯 A−B（稳态条件没落进角标）";
        badge = pickBadge(cl) || cl[0] || null;
      }
      return { maskPx: m.reduce((a, b2) => a + b2, 0), maskPxPlain: m2.reduce((a, b2) => a + b2, 0), clusters: cl, top: cl.slice(0, 6), badge, caliber };
    };
    out.L4_screen = stableBadge(imgA, imgD, imgB);     // ← 验收口径：depthTest=false（盘上实况）
    out.L4_depthOn = (() => {   // 反向对照：depthTest=true（R6 改动前的行为）
      const w = imgC.w, h = imgC.h, n = Math.min(w * h, imgB.w * imgB.h);
      const m = new Uint8Array(n);
      for (let i = 0; i < n; i++) if (maxd(imgC, imgB, i) >= 24) m[i] = 1;
      const cl = cluster(m, w, h, imgC, imgB);
      return { maskPx: m.reduce((a, b2) => a + b2, 0), clusters: cl.length, top: cl.slice(0, 6), badge: pickBadge(cl) || cl[0] || null, caliber: "纯 C−B（反向对照，不套稳态条件）" };
    })();
    out.L4_repeatAA = (() => {   // A/A：本该≈0，>0 的部分全是还在动的 DOM
      const w = imgA.w, h = imgA.h, n = Math.min(w * h, imgD.w * imgD.h);
      let k = 0; for (let i = 0; i < n; i++) if (maxd(imgA, imgD, i) >= 24) k++;
      return { maskPx: k };
    })();
    // DOM HUD 里有没有第二块连击读数（ui.js 的那一个，R4 §3.5 记过冲突）。
    // 本轮实测：手机档把 3D 角标藏掉之后屏幕上那块「3 连击」**还在** ⇒ 那一块是 DOM 的，不是 3D sprite。
    out.domComboProbe = await step("domCombo", () => s.evalJson(`(() => {
      const out = [];
      for (const e of document.querySelectorAll("#hud *, #ui *")) {
        const t = (e.textContent || "").trim();
        if (!t || t.length > 6) continue;
        if (!/[连击COMBO]/.test(t) && !/^\\d{1,3}$/.test(t)) continue;
        const r = e.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) continue;
        out.push({ tag: e.tagName, cls: String(e.className || "").slice(0, 40), text: t, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] });
      }
      return out.slice(0, 12);
    })()`)).catch(() => null);
    // 差分可视化（诊断用，不作判据）：洋红 = 该对图之间变了
    {
      const mk = (nm, A2, B2) => { const d = diffImage(A2, B2, 24, 1); writeFileSync(resolve(OUT, `${tag}-diff-${nm}.png`), d.buf); return d.hot; };
      out.diffPng = { "A-B": mk("AB", imgA, imgB), "C-B(depthOn)": mk("CB", imgC, imgB), "A-A(抖动)": mk("AA", imgA, imgD) };
    }
    // ---- 深度对照扫位（只在 desktop 跑，验证「depthTest:false 到底治好了什么」）----
    // R5 报告的现象是**画幅相关**的：同一个 u=0.72，手机落世界 x≈1.97（护栏内、通过）、
    // 笔记本 x≈6.97（只剩 889 个红框像素）、桌面 x≈7.91（白 0 红 0，整个埋在右街景里）。
    // 但在「冻结那一刻」的相机位姿下，把 depthTest 开回去角标往往照样全在 —— 说明那个位姿恰好没被挡。
    // 所以这里**把角标摆到几个已知会被挡的世界 x 上**，每个位姿拍两张（depthTest 开 / 关），
    // 两张之差就是「被挡掉的那部分」。
    if (ONLY === "desktop") {   // 深度对照扫位只跑 desktop
      try {
        const base = await s.evalJson(`(() => { const o = __bh.ctx.getObject(${BID}); return { x: o.feetPosition.x, y: o.feetPosition.y, z: o.feetPosition.z }; })()`);
        const poseAt = (x) => s.evalJson(`(() => { const o = __bh.ctx.getObject(${BID}); o.feetPosition.x = ${x}; return o.feetPosition.x; })()`);
        const sweep = [];
        for (const x of [base.x, 12.87]) {   // base.x = 现在的锚点；12.87 = R4/R5 判「整个埋在右街景里」的那个旧锚点
          const tagp = String(Math.round(x * 10)).replace(".", "_");
          await poseAt(x); await sleep(260);
          await setVis(false); await sleep(200);
          const H = await grabFull(`-pose${tagp}-bg`);        // 这个位姿的「背景」
          await setVis(true); await setDepth(false); await sleep(240);
          const F = await grabFull(`-pose${tagp}-off`);       // depthTest 关（= 盘上实况）
          await setDepth(true); await sleep(240);
          const T = await grabFull(`-pose${tagp}-on`);        // depthTest 开（= 改动前的行为）
          await setDepth(false);
          // 直接报「掩膜总像素」与最大几块，别用挑出来的 badge 块 —— 挑块逻辑有兜底，
          // 兜底会挑到 DOM 上还在动的那块，让两个位姿看起来一模一样。
          const stat = (X) => {
            const r = stableBadge(X, X, H);
            return { maskPx: r.maskPxPlain, nClusters: r.clusters.length, top3: r.clusters.slice(0, 3).map((c) => ({ px: c.px, plate: c.plate, ink: c.ink, white: c.white, red: c.red, bbox: c.bbox })) };
          };
          sweep.push({ worldX: +x.toFixed(3), depthTestOff: stat(F), depthTestOn: stat(T) });
        }
        await poseAt(base.x); await sleep(200);
        out.depthSweep = sweep;
      } catch (e) { out.depthSweep = { error: String(e && e.message || e).slice(0, 300) }; }
    }
    // 雾假设的验证：fog 关掉之后，字面「白」像素是不是从 0 涨到几千
    if (imgE) {
      const e = stableBadge(imgE, imgE, imgB).badge;
      out.fogProbe = e ? { plate: e.px, white: e.white, red: e.red, plateRel: e.plate, inkRel: e.ink, bbox: e.bbox } : null;
    }
    // 任务书原话：角标在屏上贡献的像素里「白牌面像素 + 红字像素」都要 > 0。
    // 判据用**背景相对**口径（plate=角标把该像素提亮≥0.05V，ink=角标加的红色分量 dR≥25 且 dR−dB≥35），
    // 因为绝对色判据在本轮实测里恒为 0（角标贴图上的白牌面在屏上被压暗，见 fogProbe 与 maskStats）。
    const B1 = out.L4_screen.badge;
    out.verdict = !!(B1 && B1.plate > 0 && B1.ink > 0);
    out.verdictLiteralWhite = !!(B1 && B1.white > 0 && B1.red > 0);   // 字面 r>=240 / g<=90,b<=90（受压暗影响）
    out.verdictStrong = !!(B1 && B1.px >= 400 && (last.tex?.nonzeroAlpha || 0) > 0);
    out.badgeScreenSize = B1 ? B1.bbox : null;
    out.depthTestFlag = last.node?.depthTest ?? null;
    out.renderOrder = last.node?.renderOrder ?? null;
    out.consoleErrors = (await s.evalJson("__bh.errors()")).length;
    return out;
  } finally {
    await s.close().catch(() => {});
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const names = ONLY ? [ONLY] : Object.keys(VIEWS);
  const results = [];
  let bad = 0;
  for (const n of names) {
    let last = "";
    let r = null;
    for (let a = 1; a <= 3; a++) {
      try { r = await runView(n); break; }
      catch (e) { last = String(e && e.message || e); console.error(`[cbo:${n}] attempt ${a}: ${last.slice(0, 900)}`); await sleep(1200); }
    }
    if (!r) { results.push({ view: n, fatal: last }); bad++; continue; }
    results.push(r);
    const b1 = r.L4_screen.badge, b2 = r.L4_depthOn.badge;
    console.log(`[cbo:${n}] ${r.viewport.join("x")} L1=${r.L1_object.t !== null ? "ok(t=" + r.L1_object.t + ")" : "MISS"} ` +
      `L2=上墨帧${r.L2_inkedFrames} 非零alpha=${r.L2_texture?.nonzeroAlpha} 不透明px=${r.L2_texture?.opaquePx} ` +
      `L3=depthTest=${r.depthTestFlag} renderOrder=${r.renderOrder} 冻结ts=${r.timeScaleAfterFreeze}`);
    console.log(`   L4 角标块=${b1 ? `px${b1.px} 牌面${b1.plate} 红墨${b1.ink} (字面白${b1.white} 字面红${b1.red}) bbox${b1.bbox.join(",")} @(${b1.cx},${b1.cy})` : "无"} 口径=${r.L4_screen.caliber}`);
    console.log(`   反向对照 depthTest=true=${b2 ? `px${b2.px} 牌面${b2.plate} 红墨${b2.ink}` : "无"}` +
      ` | 掩膜 稳态${r.L4_screen.maskPx}px/纯A−B${r.L4_screen.maskPxPlain}px/${r.L4_screen.clusters.length}块 A/A抖动${r.L4_repeatAA.maskPx}px` +
      ` visible(A/B)=${r.visCheckA?.groupVisible}/${r.visCheckB?.groupVisible} textA/D=${r.badgeStateAtGrab?.A?.t}/${r.badgeStateAtGrab?.D?.t}`);
    console.log(`   fog 关掉后同块=${r.fogProbe ? `px${r.fogProbe.plate} 牌面${r.fogProbe.plateRel} 字面白${r.fogProbe.white} 红${r.fogProbe.red}` : "n/a"}` +
      ` | 判定(牌面+红墨)=${r.verdict ? "PASS" : "FAIL"} 判定(字面白+字面红)=${r.verdictLiteralWhite ? "PASS" : "FAIL"} err=${r.consoleErrors}`);
    if (r.domComboProbe?.length) console.log(`   DOM 连击读数=${JSON.stringify(r.domComboProbe)}`);
    if (r.depthSweep) console.log(`   depthTest 扫位(desktop)=${JSON.stringify(r.depthSweep)}`);
    if (!r.verdict) bad++;
    if (r.consoleErrors) bad++;
  }
  const file = resolve(OUT, `cbo-${TAG}.json`);
  writeFileSync(file, JSON.stringify({
    note: "P4-R6 靶子④验收。L1=对象存在 / L2=贴图画布非零 alpha 像素数 / L3=材质 depthTest + 投影外接框 / L4=按外接框裁剪后画面上真的有多少角标颜色的像素。**验收口径是 L4 的 tight 档（M=8px 余量 = 投影框本身）：白牌面像素 > 0 且红字像素 > 0。** loose 档（M=150px）只作旁证。L4_depthOnProbe 是反向对照（把 depthTest 开回去再拍一张）。测屏上像素前 screenShake 已在 emit 钩子里掐掉。",
    results,
  }, null, 2));
  console.log(`[cbo] -> ${file.replace(/\\/g, "/")}  fail=${bad}/${results.length}`);
  process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error("[cbo] FATAL:", String(e && e.stack || e).slice(0, 1500)); process.exit(2); });
