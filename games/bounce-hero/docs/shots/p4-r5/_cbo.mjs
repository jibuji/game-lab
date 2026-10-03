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

    const box = await s.evalJson(PROBE_BOX);
    out.L3_box = box;
    if (!box) throw new Error("no cbo box");
  // 锚点正算：board.js 的 unproject(0.86, 0.175, aspect, 2.2) 应该在 node 的实际世界位附近
  out.L3_anchorCheck = await s.evalJson(`(() => { const p = __bh.screenToWorld({u:0.86, v:0.175}); return { note: 'screenToWorld 用的是默认平面 y=0.35，只作 u/v 往返自检', uv: __bh.worldToScreen({x:p.x,y:p.y,z:p.z}) }; })()`).catch(() => null);
    // 静止一小会儿（让 slowMo/闪白消退），再拍 —— 角标是常驻 HUD 元素，峰值帧同理
    await sleep(420);

    // ---- L4：按外接框 + 余量裁剪，数非背景像素 ----
    // 余量必须**大**：screenShake 没掐，探针与截图之间相机会晃，角标的实际位置与投影框能差 130px
    // （实测 desktop：探针框 u[0.673,0.770]，实拍在 u[0.614,0.693]）。用 46px 余量会裁到空气 ——
    // 这是本轮第一次「明明有、却量成 0」的原因，不是角标的锅。
    const M = 150;
    const x0 = Math.max(0, Math.floor(box.u0 * box.W) - M), y0 = Math.max(0, Math.floor(box.v0 * box.H) - M);
    const w = Math.min(box.W - x0, Math.ceil((box.u1 - box.u0) * box.W) + M * 2);
    const h = Math.min(box.H - y0, Math.ceil((box.v1 - box.v0) * box.H) + M * 2);
    const clip = { x: x0, y: y0, width: Math.max(8, w), height: Math.max(8, h), scale: 1 };
    const tag = `${V.w}x${V.h}-${TAG}`;
    const fClip = resolve(OUT, `${tag}.png`);
    await s.grab(fClip, clip);
    const fFull = resolve(OUT, `${tag}-full.png`);
    await s.grab(fFull, null);

    // 裁剪图里数「角标自己的颜色」：白牌面 #fffdf6 + 红框 #c4122f
    const img = decodePng(readFileSync(fClip));
    const imgFull = decodePng(readFileSync(fFull));
    const inBadge = (r, g, b) => (r >= 240 && g >= 235 && b >= 215) || (r >= 170 && r <= 235 && g <= 90 && b <= 90);
    let nWhite = 0, nRed = 0;
    const { w: iw, h: ih, ch, data } = img;
    for (let i = 0; i < iw * ih; i++) {
      const o = i * ch, r = data[o], g = data[o + 1], b = data[o + 2];
      if (r >= 240 && g >= 235 && b >= 215) nWhite++;
      else if (r >= 170 && r <= 235 && g <= 90 && b <= 90) nRed++;
    }
    // 整图上也扫一遍同样的两种颜色，扣掉布景里本来就有的（楼面红橙色建筑面板）
    let fWhite = 0, fRed = 0;
    {
      const { w: W2, h: H2, ch: c2, data: d2 } = imgFull;
      for (let i = 0; i < W2 * H2; i++) {
        const o = i * c2, r = d2[o], g = d2[o + 1], b = d2[o + 2];
        if (r >= 240 && g >= 235 && b >= 215) fWhite++;
        else if (r >= 170 && r <= 235 && g <= 90 && b <= 90) fRed++;
      }
    }
    out.L4_screen = { clip, file: fClip.replace(/\\/g, "/"), badgeWhitePx: nWhite, badgeRedPx: nRed, badgePx: nWhite + nRed, fullWhitePx: fWhite, fullRedPx: fRed, clipArea: iw * ih, clipPct: +(100 * (nWhite + nRed) / (iw * ih)).toFixed(2) };
    out.fullFile = fFull.replace(/\\/g, "/");
    // ---- 归因探针（只读诊断，不改生产代码）：把角标材质的 depthTest 关掉再拍一张 ----
    // 关掉就出现 ⇒ 遮挡是真的，根治只需 world.js 给 HUD 类 sprite 开 depthTest:false（超出本轮写入面）；
    // 关掉还是 0 ⇒ 是别的原因。这个结论直接决定「要不要转派给 lead」。
    let probeDepth = null;
    try {
      await s.evalJson("(() => { const c = __bh.ctx, views = __bh.view.views; const id = [...c.objects.values()].filter(o => o.tags && o.tags.indexOf('cbo') >= 0).map(o => o.id)[0]; if (id == null) return 0; const n = views.get(id) && views.get(id).node; if (!n) return 0; window.__cboNode = n; n.material.depthTest = false; n.material.needsUpdate = true; n.renderOrder = 999; return 1; })()");
      await sleep(300);
      const f2 = resolve(OUT, `${tag}-nodepth.png`);
      await s.grab(f2, clip);
      const i2 = decodePng(readFileSync(f2));
      let w2 = 0, r2 = 0;
      for (let i = 0; i < i2.w * i2.h; i++) { const o = i * i2.ch, rr = i2.data[o], gg = i2.data[o + 1], bb = i2.data[o + 2]; if (rr >= 235 && gg >= 220 && bb >= 205) w2++; else if (rr >= 165 && rr <= 240 && gg <= 95 && bb <= 95) r2++; }
      probeDepth = { white: w2, red: r2, total: w2 + r2, file: f2.replace(/\\/g, "/") };
      await s.evalJson("(() => { const n = window.__cboNode; if (!n) return 0; n.material.depthTest = true; n.renderOrder = 5; n.material.needsUpdate = true; return 1; })()");
    } catch (e) { probeDepth = { error: String(e && e.message || e).slice(0, 200) }; }
    out.L4_nodepthProbe = probeDepth;
    out.verdict = (nWhite + nRed) >= 400 && (last.tex?.nonzeroAlpha || 0) > 0;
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
      catch (e) { last = String(e && e.message || e); console.error(`[cbo:${n}] attempt ${a}: ${last.slice(0, 220)}`); await sleep(1200); }
    }
    if (!r) { results.push({ view: n, fatal: last }); bad++; continue; }
    results.push(r);
    console.log(`[cbo:${n}] ${r.viewport.join("x")} L1=${r.L1_object.t !== null ? "ok(t=" + r.L1_object.t + ")" : "MISS"} ` +
      `L2=上墨帧${r.L2_inkedFrames} 非零alpha=${r.L2_texture?.nonzeroAlpha} 不透明px=${r.L2_texture?.opaquePx} ` +
      `L3=框 u[${r.L3_box.u0.toFixed(3)},${r.L3_box.u1.toFixed(3)}] v[${r.L3_box.v0.toFixed(3)},${r.L3_box.v1.toFixed(3)}] ` +
      `L4=白${r.L4_screen.badgeWhitePx} 红${r.L4_screen.badgeRedPx} (${r.L4_screen.clipPct}%) 判定=${r.verdict ? "PASS" : "FAIL"} err=${r.consoleErrors}`);
    if (!r.verdict) bad++;
  }
  const file = resolve(OUT, `cbo-${TAG}.json`);
  writeFileSync(file, JSON.stringify({
    note: "P4-R5 靶子④。L1=对象存在 / L2=贴图画布非零 alpha 像素数（world.js svgTexture 走 Image.onload 异步上墨） / L3=投影外接框是否在视口内 / L4=按外接框裁剪后画面上真的有多少角标颜色的像素。验收口径是 L4。",
    results,
  }, null, 2));
  console.log(`[cbo] -> ${file.replace(/\\/g, "/")}  fail=${bad}/${results.length}`);
  process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error("[cbo] FATAL:", String(e && e.stack || e).slice(0, 1500)); process.exit(2); });
