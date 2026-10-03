#!/usr/bin/env node
// P4-R7 · 靶子②「逐 pop 隔离渲染」取证
//
// 回答的唯一问题（R6 §2.6 的欠账）：
//   **R6 在桌面峰值帧量到 `fire`（火花层）14 颗只可辨 4 颗、`trail` 6 颗一颗不可辨 —— 是配色/尺寸问题，
//    还是被冲击核/暗池/其它粒子埋了？** R6 不能下结论，因为它把暗池边缘/环缘/血条标签碎片
//    和真粒子数在一起。
//
// 做法（用 fx.js 新增的 `__fx.iso` 隔离开关，**默认关**）：
//   ① 1× 原速真实对局 + 命中即冻（慢放会灌满 alpha 池，见 R5 §1.2 坑 A），冻结后立刻掐 `fx.trail`（坑 B）。
//   ② 逐层单独渲染：`iso.set([L])` → 只有第 L 层画在屏上，其余层完全不画（紧凑重排 + drawRange 收紧）。
//   ③ 同一帧再拍「全开」`iso.set(null)`。
//   ④ 归因三分类（对第 L 层的每一颗粒子）：
//        隔离下可辨 + 全开下可辨   ⇒ 本来就读得出来
//        隔离下可辨 + 全开下不可辨 ⇒ **被埋**
//        隔离下就不可辨            ⇒ **它自己就画不出来**（配色/尺寸，与被谁盖住无关）
//   ⑤ 对「被埋」的层再做 **留一法（leave-one-out）**：`iso` 全开但单独关掉某一层 O，
//      看第 L 层是否恢复可辨 ⇒ 直接点名是**哪一层**埋的。
//   ⑥ 每层同时报**屏上颜色**（采样点 RGB/H/S/V 与局部背景 V 之差 ΔV）与**屏上等效直径**，
//      于是「配色不够」与「太小」这两条也能分开判。
//
// **默认路径零变化的验证**（本工具自带的 A/B，必须 0 差异像素）：
//   冻结后第一张 ROI（从未碰过隔离） vs 跑完整轮逐层扫描后再 `iso.set(null)` 的那张 ——
//   同一个会话、同一帧、同一相机位姿，唯一变量是「过滤器被 set 成 null」。
//   再加一条：整轮扫描期间 `iso.set(["none"])` 时 drawAdd/drawAlpha 必须都是 0（证明层真的被关掉了）。
//
// 跑法：$env:P4_VIEWS="2208x968x1,2241x1115x1,390x844x2"; node docs/shots/p4-r7/_iso.mjs <tag>
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const TAG = process.argv[2] || "iso";
const OUT = resolve(HERE, "iso", TAG);
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");

const VIEWS = (process.env.P4_VIEWS || "2208x968x1").split(",").map((s) => s.split("x").map(Number));
const ROI_W = 320, ROI_H = 240;
const SEED = process.env.P4_SEED ? +process.env.P4_SEED : 0;
const SCEN = process.env.P4_SCEN || "lvl20";
const SCENARIOS = { lvl1: { level: 1, wave: 1 }, lvl20: { level: 20, wave: 9 }, lvl20p: { level: 20, wave: 9, power: 40 } };
const HIDE_NUM = process.env.P4_HIDENUM === "1";
const NOFLASH = process.env.P4_NOFLASH === "1";
const AGE = +(process.env.P4_AGE || 0.096);                       // R6 三画幅峰值帧都在 age=96ms
const TOPHAT_R = +(process.env.P4_TR || 5);
const TOPHAT_DE = +(process.env.P4_DE || 8);
const TOPHAT_DIFF_DE = +(process.env.P4_DEDE || 10);
const BURIAL_TARGETS = (process.env.P4_BURIAL || "fire").split(",").filter(Boolean);
const DRAIN = +(process.env.P4_DRAIN || 60);                       // 扫完几层后先 `iso.set(null)` 抽查一次

// ---------------------------------------------------------------- 色彩（与 p4-r6/_count.mjs 同一套公式）
const srgb2lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function rgb2lab(r, g, b) {
  const R = srgb2lin(r / 255), G = srgb2lin(g / 255), B = srgb2lin(b / 255);
  const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const Y = 0.2126729 * R + 0.7151522 * G + 0.0721750 * B;
  const Z = (0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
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
const r2 = (x) => (x == null ? null : +x.toFixed(2));
const r3 = (x) => (x == null ? null : +x.toFixed(3));
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/** ΔE76 局部对比（top-hat）分数 + 与基线同位置的 ΔE76。全帧算一次，几张图复用。 */
function topHatScores(A, base, R) {
  const w = A.w, h = A.h;
  const la = [], lb = [];
  for (let i = 0; i < w * h; i++) { const o = i * A.ch; la.push(rgb2lab(A.data[o], A.data[o + 1], A.data[o + 2])); }
  for (let i = 0; i < w * h; i++) { const o = i * base.ch; lb.push(rgb2lab(base.data[o], base.data[o + 1], base.data[o + 2])); }
  const mk = (P, k) => {
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += P[y * w + x][k]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
    return I;
  };
  const Ia = [mk(la, 0), mk(la, 1), mk(la, 2)], Ib = [mk(lb, 0), mk(lb, 1), mk(lb, 2)];
  const bm = (I, x, y) => {
    const x0 = Math.max(0, x - R), x1 = Math.min(w - 1, x + R), y0 = Math.max(0, y - R), y1 = Math.min(h - 1, y + R);
    return (I[(y1 + 1) * (w + 1) + x1 + 1] - I[y0 * (w + 1) + x1 + 1] - I[(y1 + 1) * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0 + 1) * (y1 - y0 + 1));
  };
  const score = new Float32Array(w * h), dnew = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    score[i] = Math.hypot(la[i][0] - bm(Ia[0], x, y), la[i][1] - bm(Ia[1], x, y), la[i][2] - bm(Ia[2], x, y));
    dnew[i] = Math.hypot(la[i][0] - lb[i][0], la[i][1] - lb[i][1], la[i][2] - lb[i][2]);
  }
  return { score, dnew, w, h };
}

/**
 * 逐颗粒子的「屏上可辨性」。取样点是**它自己的圆心像素**（最近的在屏像素）。
 *
 * 为什么用圆心而不是「footprint 内取最大 top-hat 分数」（R6 的 3×3 最大值做法）：
 *   实测会把判据算到**背景自身的特征**上 —— 一枚 2.4px 的火花在 3×3 里，最大分数那一格
 *   常常是地砖的接缝（它在 pre 帧里同样高分，于是 `dnew≈0`），而火花自己反而被跳过
 *   （fire2 在旧口径下 median ΔE=31 却判 0/2 可辨，就是这么来的）。
 *   圆心是这颗粒子**自己**最实的地方，也是「它读不读得出来」在物理上唯一该问的位置。
 *   footprint 内的最大值仍会报出来（`mScore`），供复核口径差异。
 */
function perParticle(proj, sc, k, clip, img) {
  const out = [];
  for (const p of proj) {
    const x = Math.round((p.u * p.W - clip.x) * k), y = Math.round((p.v * p.H - clip.y) * k);
    const dPx = p.size * p.pxPerM * k;
    const e = { pop: p.pop, x, y, dPx: r2(dPx), add: p.add, size: p.size, age: p.age, wx: p.wx, wy: p.wy, wz: p.wz, uLife: p.uLife };
    if (x < 0 || y < 0 || x >= sc.w || y >= sc.h) { e.outside = true; out.push(e); continue; }
    const rad = Math.max(1, Math.round(dPx / 2));
    let mScore = -1, mNew = -1;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= sc.w || yy >= sc.h) continue;
      const i = yy * sc.w + xx;
      if (sc.score[i] > mScore) { mScore = sc.score[i]; mNew = sc.dnew[i]; }
    }
    e.score = r2(sc.score[y * sc.w + x]); e.scoreNew = r2(sc.dnew[y * sc.w + x]);
    e.mScore = r2(mScore); e.mScoreNew = r2(mNew);
    e.disc = e.score >= TOPHAT_DE && e.scoreNew >= TOPHAT_DIFF_DE;
    // 屏上颜色：取**圆心像素**的 RGB，配局部背景（R=TOPHAT_R 方框均色）
    const o = (y * img.w + x) * img.ch;
    e.rgb = [img.data[o], img.data[o + 1], img.data[o + 2]];
    const [hh, ss, vv] = rgb2hsv(...e.rgb);
    e.hue = Math.round(hh); e.sat = r2(ss); e.V = r2(vv);
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (let yy = Math.max(0, y - TOPHAT_R); yy <= Math.min(img.h - 1, y + TOPHAT_R); yy++)
      for (let xx = Math.max(0, x - TOPHAT_R); xx <= Math.min(img.w - 1, x + TOPHAT_R); xx++) {
        const oo = (yy * img.w + xx) * img.ch; sr += img.data[oo]; sg += img.data[oo + 1]; sb += img.data[oo + 2]; n++;
      }
    e.bgRGB = [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)];
    e.dV = r2(vv - rgb2hsv(e.bgRGB[0], e.bgRGB[1], e.bgRGB[2])[2]);
    out.push(e);
  }
  return out;
}
const byPop = (arr) => {
  const b = {};
  for (const e of arr) {
    const g = (b[e.pop] ||= { n: 0, inRoi: 0, outside: 0, disc: 0, scores: [], dPx: [], dV: [], hue: [], sat: [], V: [] });
    g.n++;
    if (e.outside) { g.outside++; continue; }
    g.inRoi++;
    if (e.disc) g.disc++;
    g.scores.push(e.score); g.dPx.push(e.dPx); g.dV.push(e.dV);
    if (e.hue != null) { g.hue.push(e.hue); g.sat.push(e.sat); g.V.push(e.V); }
  }
  for (const g of Object.values(b)) {
    g.discRate = g.inRoi ? r3(g.disc / g.inRoi) : null;
    g.medScore = r2(med(g.scores)); g.medDiaPx = r2(med(g.dPx));
    g.medDV = r2(med(g.dV)); g.medHue = med(g.hue) == null ? null : Math.round(med(g.hue));
    g.medSat = r2(med(g.sat)); g.medV = r2(med(g.V));
  }
  return b;
};
const rgbMed = (a, i) => { const v = a.filter((x) => x && x.rgb && x.rgb[i] != null).map((x) => x.rgb[i]); return v.length ? Math.round(med(v)) : null; };

// ---------------------------------------------------------------- 主流程
/** 一层单独画时**真正落到屏上的东西**有多少**：dnew ≥ 阈值的像素数、包围盒、颜色。
 *  这是不受 top-hat R=5 影响的「大面积软层」读数（heat/ring/scorch/trail 的屏上直径 15~138px，
 *  而 R=5 的方框对它们来说整块都在粒子内部 ⇒ 中心像素的 top-hat 分数天然偏低，会系统性低估）。 */
function layerPaint(sc, img, deMin) {
  let n = 0, minx = 1e9, maxx = -1, miny = 1e9, maxy = -1;
  const dv = [], dvNew = [], dvScore = [];
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const i = y * img.w + x;
    if (sc.dnew[i] < deMin) continue;
    n++;
    if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
    dv.push(sc.dnew[i]); dvNew.push(sc.score[i]);
  }
  return { paintPx: n, bbox: n ? [minx, miny, maxx - minx + 1, maxy - miny + 1] : null, medDnew: r2(med(dv)), medScore: r2(med(dvNew)) };
}
/** ΔE76：两张图同一像素。 */
const dePix = (a, b) => de76(rgb2lab(...a), rgb2lab(...b));
const de76 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function once(V) {
  const [VW, VH, DSF] = V;
  // P4-R9（补 R8 §5 第 1 条 / §8 第 6 条欠账）：逐层截图**按画幅分目录**。
  // 原写法把所有画幅的 only-*.png 写在同一个目录里，三画幅连跑时只剩最后一个（手机档）。
  // 口径（判可辨的判据、基线帧、年龄钉法）一个字没动，只改了落盘路径。
  const VKEY = `${VW}x${VH}x${DSF}`;
  const OUT = resolve(HERE, "iso", TAG, VKEY);
  mkdirSync(OUT, { recursive: true });
  const s = await openSession(URL);
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: DSF, mobile: false }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
    await sleep(700);
    const ev = async (expr, tries = 3) => {
      for (let k = 0; k < tries; k++) {
        try { return await s.evalJson(expr); }
        catch (e) {
          const m = String(e && e.message || e);
          if (!/__bh is not defined|Cannot read|page gone|WebSocket|target/i.test(m) || k === tries - 1) throw e;
          await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000).catch(() => {});
          await sleep(500);
        }
      }
      return null;
    };
    const SC = SCENARIOS[SCEN] || SCENARIOS.lvl20;
    if (SEED) await ev(`(() => { let s = ${SEED} >>> 0; const m = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; Math.random = m; if (__bh.ctx.random) __bh.ctx.random = m; return 1; })()`);
    await ev(`__bh.startLevel(${SC.level})`);
    if (SC.power) await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { power: ${SC.power}, multi: 6 }); return 1; })()`);
    else await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { multi: 6 }); return 1; })()`);
    await ev("__bh.setSpeed(1)");
    await ev(`__bh.forceWave(${SC.wave})`);
    await sleep(1400);
    if (HIDE_NUM) await ev(`(() => { const c = __bh.ctx; setInterval(() => { for (const o of c.objects.values()) if (o.tags && o.tags.indexOf("num") >= 0) o.visible = false; }, 16); return 1; })()`);
    await ev(`(() => { const c = __bh.ctx; const o = c.emit.bind(c); c.emit = (n, p) => { if (n === "screenShake" || n === "cameraPunch") return undefined; return o(n, p); }; return 1; })()`);
    await ev(`(() => {
      const c = __bh.ctx;
      window.__hit = { frozen: 0, cp: null };
      const orig = c.emit.bind(c);
      c.emit = (n, p) => {
        if (n === "shockwave" && p && p.position) {
          const q = p.position;
          if (!window.__hit.frozen && q.y < 1.0) {
            window.__hit.frozen = 1; window.__hit.cp = { x: q.x, y: q.y, z: q.z };
            c.hitUntil = performance.now() + 500;
            if (!window.__hit.timer) window.__hit.timer = setInterval(() => {
              c.hitUntil = performance.now() + 400;
              if (window.__fx && window.__fx.trail) window.__fx.trail = () => {};   // R5 §1.2 坑 B
            }, 10);
          }
        }
        ${NOFLASH ? 'if (n === "flash" && p && p.target) return undefined;' : ""}
        return orig(n, p);
      };
      return 1;
    })()`);
    for (let g = 0; g < 3000; g++) {
      const st = await ev("(() => { const s = __bh.state(); return { phase: s.phase }; })()");
      if (st.phase === "aim") break;
      if (st.phase === "cards") { await ev("__bh.pickCard(0)"); await sleep(100); continue; }
      if (st.phase === "aim") { await ev("__bh.demoStep()"); await sleep(60); continue; }
      await sleep(40);
    }
    const tgt = await ev("__bh.target()");
    if (!tgt) throw new Error("no target");
    const sc = await ev(`(() => { const s = __bh.worldToScreen({x:${tgt.x}, y:0.9, z:${tgt.z}}); return {u:s.u, v:s.v, w:innerWidth, h:innerHeight}; })()`);
    const cx = Math.round(sc.u * sc.w), cy = Math.round(sc.v * sc.h);
    const rx = Math.max(0, Math.min(sc.w - ROI_W, cx - ROI_W / 2)), ry = Math.max(0, Math.min(sc.h - ROI_H, cy - ROI_H / 2));
    const clip = { x: rx, y: ry, width: ROI_W, height: ROI_H, scale: 1 };
    await ev(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await sleep(140);
    const fPre = resolve(OUT, "pre.png");
    await s.grab(fPre, clip);
    await ev("__bh.fire()");
    let st = null, lastMs = -1;
    for (let i = 0; i < 4000; i++) {
      st = await ev("(() => { const h = window.__hit; return { f: !!(h && h.frozen), cp: h ? h.cp : null, ms: Math.round(performance.now()) }; })()");
      if (st.ms < lastMs) throw new Error("RELOAD mid-capture");
      lastMs = st.ms;
      if (st.f) break;
      await sleep(20);
    }
    if (!st || !st.f) throw new Error("no hit within 80s");
    const ts0 = await ev("+__bh.ctx.timeScale().toFixed(3)");
    if (ts0 !== 0) throw new Error("freeze did not hold: ts=" + ts0);
    const qq = await ev(`(() => { const cp = window.__hit.cp; const s = __bh.worldToScreen({x:cp.x,y:cp.y,z:cp.z}); return {u:s.u, v:s.v, w:innerWidth, h:innerHeight}; })()`);
    await sleep(300);

    // ---- 钉住年龄：先问当前 fire 的实际年龄，再补到目标值 ----
    // R6 欠下的一个坑：`__fx.step(0.096)` 之后 fire 的年龄其实是 **0.096~0.146s**（冻结生效前还走了 1~2 帧真 dt），
    // 而 fire 的 life 只有 .12..0.16 ⇒ 差 50ms 就从 14 颗掉到 4 颗，三画幅的「峰值帧」根本不是同一帧。
    // 所以先读当前年龄，再补差值。
    const curAge = await ev("(() => { const d = __fx.dump(); let mx = 0; for (const p of d.particles) if (p.pop === 'fire') mx = Math.max(mx, p.age); return mx; })()") || 0;
    const need = Math.max(0, +(AGE - curAge).toFixed(4));
    if (need > 0) await ev(`(() => { for (let i=0;i<${Math.max(1, Math.round(need / 0.004))};i++) window.__fx.step(0.004); return 1; })()`);
    const isoOff = await ev("(() => __fx.iso.get())()");
    const fp0 = await ev("+__fx.iso.fingerprint()");
    // ---- A/A 噪声地板：同一帧连拍两张，量「DOM HUD 自己在动」带来的差异 ----
    const fAA1 = resolve(OUT, "aa1.png"); await s.grab(fAA1, clip);
    await sleep(260);
    const fAA2 = resolve(OUT, "aa2.png"); await s.grab(fAA2, clip);
    // ---- 默认路径基准（**从未碰过隔离开关**的那一张）----
    const fBase = resolve(OUT, "all-default.png");
    await s.grab(fBase, clip);
    await sleep(260);
    const fBase2 = resolve(OUT, "all-default2.png"); await s.grab(fBase2, clip);
    const layers = await ev("(() => __fx.iso.layers())()");
    const dump = await ev("(() => __fx.dump())()");
    const proj = await ev(`(() => {
      const d = __fx.dump(); const W = innerWidth, H = innerHeight;
      return d.particles.map((p) => {
        const s = __bh.worldToScreen({ x: p.x, y: p.y, z: p.z });
        const s2 = __bh.worldToScreen({ x: p.x + 1, y: p.y, z: p.z });
        return { pop: p.pop, u: s.u, v: s.v, W, H, pxPerM: Math.abs(s2.u - s.u) * W, size: p.size, age: p.age, add: p.add,
                 wx: +p.x.toFixed(3), wy: +p.y.toFixed(3), wz: +p.z.toFixed(3), life: p.life, uLife: +(p.age / p.life).toFixed(3) };
      });
    })()`);

    // ---- 逐层隔离拍图 ----
    const only = layers.filter((L) => (dump.pops[L] ? dump.pops[L].n > 0 : true) && (L.startsWith("shock:") ? (dump.rings.length > 0) : true));
    const setIso = async (names) => {
      await ev(`(() => { __fx.iso.set(${JSON.stringify(names)}); __fx.step(0); return 1; })()`);
      await sleep(90);
    };
    const noneDrawn = await ev("(() => { __fx.iso.set(['__nothing__']); __fx.step(0); const d = __fx.iso.drawn(); return d; })()");
    // ---- 基线帧：**一层都不画**的那一张（不是命中前的 pre）----
    // 为什么不是 pre：冻结那一刻**球就停在接触点上**（顿帧让球不动），球是一颗大白球，
    // 命中前的 pre 里它在枪口 ⇒ 任何靠近接触点的像素在「dnew vs pre」里都是"新画上去的"，
    // 于是**每一层都被记上 ~2700px 的共同假落屏**、粒子圆心也全采到纯白（实测：所有层 V=1 rgb 255,255,255）。
    // 用「一层都不画」当基线，球/怪物剪影/数字/相机在前后两帧**完全相同**，逐像素相减，
    // 剩下的就是**这一层自己画上去的东西**。
    const fNone = resolve(OUT, "baseline-none.png");
    await sleep(90);
    await s.grab(fNone, clip);
    await ev("(() => { __fx.iso.set(null); __fx.step(0); return 1; })()");
    const shots = {};
    for (const L of only) {
      await setIso([L]);
      const f = resolve(OUT, `only-${L.replace(/[:*]/g, "_")}.png`);
      await s.grab(f, clip);
      shots[L] = { file: f, rel: rel(f) };
      if ((Object.keys(shots).length % DRAIN) === 0) { await setIso(null); }
    }
    // 「全开」在**扫完所有层之后**再拍一次 —— 与默认基准比，验「没有状态残留」
    await setIso(null);
    const fAll = resolve(OUT, "all-after.png");
    await s.grab(fAll, clip);
    const fp1 = await ev("+__fx.iso.fingerprint()");
    await sleep(260);
    const fAll2 = resolve(OUT, "all-after2.png"); await s.grab(fAll2, clip);

    // ---- 留一法（leave-one-out）：点名是**哪一层**埋的目标层 ----
    // iso = 除 O 之外的所有层 ⇒ 目标层 T 的可辨率是否回升。回升最多的那个 O 就是元凶。
    const drain = {};
    for (const T of BURIAL_TARGETS) {
      if (!only.includes(T)) { drain[T] = { skipped: "目标层这一帧不在扫描列表里（没有活粒子）" }; continue; }
      const others = only.filter((L) => L !== T);
      const frames = [];
      for (const O of others) {
        await setIso([...others.filter((L) => L !== O), T]);
        const buf = await s.grabBytes(clip);
        frames.push({ off: O, buf });
      }
      // 组合探针：只加**暗池** / 只加**全部冲击波 mesh**，把「是背景太亮」与「被谁盖住」分开
      const shockL = only.filter((L) => L.startsWith("shock:"));
      const combos = [
        { name: "T+scorchPool", set: [T, "shock:scorch"] },
        { name: "T+allShockMesh", set: [T, ...shockL] },
        { name: "T+shockMeshNoPool", set: [T, ...shockL.filter((L) => L !== "shock:scorch")] },
      ];
      const cframes = [];
      for (const c of combos) {
        await setIso(c.set);
        const buf = await s.grabBytes(clip);
        const cf = resolve(OUT, `combo-${T}-${c.name}.png`);
        writeFileSync(cf, buf);
        cframes.push({ name: c.name, set: c.set, buf, rel: rel(cf) });
      }
      drain[T] = { frames, combos: cframes };
    }
    await setIso(null);
    const fDrain = resolve(OUT, "all-after-drain.png");
    await s.grab(fDrain, clip);
    const fp2 = await ev("+__fx.iso.fingerprint()");

    const errs = await ev("__bh.errors()");
    const isoAfter = await ev("(() => __fx.iso.get())()");
    const drawnAfter = await ev("(() => __fx.iso.drawn())()");

    return {
      clip, target: tgt, contact: st.cp, contactCss: [Math.round(qq.u * qq.w) - clip.x, Math.round(qq.v * qq.h) - clip.y],
      pre: readFileSync(fPre), base: readFileSync(fBase), base2: readFileSync(fBase2), aa1: readFileSync(fAA1), aa2: readFileSync(fAA2),
      all: readFileSync(fAll), all2: readFileSync(fAll2), allDrain: readFileSync(fDrain), none: readFileSync(fNone),
      shots, drain, dump, proj, layers, only, isoOff, isoAfter, noneDrawn, drawnAfter, errs, viewport: [VW, VH], scen: SC,
      age: { target: AGE, actualBefore: +curAge.toFixed(4), stepped: need },
      fingerprint: { before: fp0, afterSweep: fp1, afterDrain: fp2 },
    };
  } finally { await s.close().catch(() => {}); }
}

function diffPx(A, B) {
  if (A.w !== B.w || A.h !== B.h) return { same: false, n: -1, maxd: -1 };
  let n = 0, maxd = 0;
  for (let i = 0; i < A.w * A.h; i++) {
    const o = i * A.ch;
    const d = Math.max(Math.abs(A.data[o] - B.data[o]), Math.abs(A.data[o + 1] - B.data[o + 1]), Math.abs(A.data[o + 2] - B.data[o + 2]));
    if (d) { n++; if (d > maxd) maxd = d; }
  }
  return { same: n === 0, n, maxd };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const views = []; let anyBad = false;
  for (const V of VIEWS) {
    const key = `${V[0]}x${V[1]}x${V[2]}`;
    let run = null, lastErr = "";
    for (let a = 1; a <= 5; a++) {
      try { run = await once(V); break; }
      catch (e) { lastErr = String(e && e.message || e); console.error(`[iso:${key}] attempt ${a}: ${lastErr.slice(0, 220)}`); await sleep(1200); }
    }
    if (!run) { console.error(`[iso:${key}] FATAL ${lastErr}`); anyBad = true; continue; }
    const baseImg = decodePng(run.base);
    const k = baseImg.w / run.clip.width;   // dsf=2 时截图是 clip 的两倍（R5 §1.2 坑 C）
    const preImg = decodePng(run.pre);
    // 基线 = 「一层都不画」那张（球/怪物剪影/数字/相机在前后两帧逐像素相同 ⇒ 相减后剩下的就是该层自己画的）
    const noneImg = decodePng(run.none);
    const allImg = decodePng(run.all);
    // ---- 默认路径零变化：指纹（无噪声）为主，像素差分（含 A/A 噪声地板）作旁证 ----
    const dAA = diffPx(decodePng(run.aa1), decodePng(run.aa2));
    const dDef = diffPx(decodePng(run.base), decodePng(run.all));
    const dDef2 = diffPx(decodePng(run.base2), decodePng(run.all2));
    const dDrain = diffPx(decodePng(run.all), decodePng(run.allDrain));
    const fpSame = run.fingerprint.before === run.fingerprint.afterSweep && run.fingerprint.afterSweep === run.fingerprint.afterDrain;
    const zeroDrawn = run.noneDrawn.add === 0 && run.noneDrawn.alpha === 0;

    // ---- 逐层 ----
    const sAll = topHatScores(allImg, noneImg, TOPHAT_R);
    const perAll = perParticle(run.proj, sAll, k, run.clip, allImg);
    const allBy = byPop(perAll);
    const layers = {};
    for (const L of run.only) {
      const img = decodePng(readFileSync(run.shots[L].file));
      const sIso = topHatScores(img, noneImg, TOPHAT_R);
      const per = perParticle(run.proj, sIso, k, run.clip, img);
      const by = byPop(per);
      const mine = by[L] || { n: 0, inRoi: 0, outside: 0, disc: 0, discRate: null, medScore: null, medDiaPx: null, medDV: null, medHue: null, medSat: null, medV: null };
      const aAll = allBy[L] || mine;
      // 归因：把这一层自己的颗粒逐颗比
      const mineList = per.filter((e) => e.pop === L && !e.outside);
      const allList = new Map(perAll.filter((e) => e.pop === L && !e.outside).map((e) => [`${e.x},${e.y}`, e]));
      let buried = 0, selfBad = 0, both = 0;
      const buriedPts = [], cover = [];
      for (const e of mineList) {
        const a = allList.get(`${e.x},${e.y}`);
        if (!a) continue;
        // coverDE：同一像素在「只画它」与「全开」两帧之间的色差。
        // 大 = 全开时这一格被别人画掉了（被埋的直接证据，不受 top-hat 窗口大小影响）。
        e.coverDE = r2(dePix(e.rgb, a.rgb));
        cover.push(e.coverDE);
        if (e.disc && !a.disc) { buried++; buriedPts.push([e.x, e.y]); }
        else if (!e.disc) selfBad++;
        else both++;
      }
      layers[L] = {
        rel: run.shots[L].rel,
        live: run.dump.pops[L] ? run.dump.pops[L].n : (L.startsWith("shock:") ? run.dump.rings.length * 1 : 0),
        inRoi: mine.inRoi, outside: mine.outside,
        // 隔离下这一层自己的可辨率
        iso: { disc: mine.disc, discRate: mine.discRate, medScore: mine.medScore, medDiaPx: mine.medDiaPx, medDV: mine.medDV, medHue: mine.medHue, medSat: mine.medSat, medV: mine.medV, medRGB: [rgbMed(mineList, 0), rgbMed(mineList, 1), rgbMed(mineList, 2)], paint: layerPaint(sIso, img, TOPHAT_DIFF_DE), medCoverDE: r2(med(cover)) },
        // 全开下这一层自己的可辨率
        all: { disc: aAll.disc, discRate: aAll.discRate, medScore: aAll.medScore, medDiaPx: aAll.medDiaPx, medDV: aAll.medDV, medHue: aAll.medHue, medSat: aAll.medSat, medV: aAll.medV, medRGB: [rgbMed(perAll.filter((e) => e.pop === L && !e.outside), 0), rgbMed(perAll.filter((e) => e.pop === L && !e.outside), 1), rgbMed(perAll.filter((e) => e.pop === L && !e.outside), 2)] },
        attribution: { both, buried, selfUnreadable: selfBad, buriedPts: buriedPts.slice(0, 40) },
        perParticleIso: mineList.map((e) => ({ x: e.x, y: e.y, wx: e.wx, wy: e.wy, wz: e.wz, uLife: e.uLife, dPx: e.dPx, score: e.score, scoreNew: e.scoreNew, mScore: e.mScore, disc: e.disc, coverDE: e.coverDE, dV: e.dV, hue: e.hue, sat: e.sat, V: e.V, rgb: e.rgb, bgRGB: e.bgRGB })),
      };
    }
    // ---- 留一法：点名是谁埋的 ----
    const burial = {};
    for (const T of BURIAL_TARGETS) {
      const d = run.drain[T];
      if (!d || d.skipped || !d.frames?.length) { burial[T] = { skipped: d?.skipped || "no frames" }; continue; }
      const rows = [];
      for (const fr of d.frames) {
        const img = decodePng(fr.buf);
        const sL = topHatScores(img, noneImg, TOPHAT_R);
        const per = perParticle(run.proj, sL, k, run.clip, img).filter((e) => e.pop === T && !e.outside);
        const g = byPop(per)[T];
        rows.push({ off: fr.off, disc: g ? g.disc : 0, inRoi: g ? g.inRoi : 0, rate: g ? g.discRate : null, medScore: g ? g.medScore : null });
      }
      const baseAll = allBy[T] || { disc: 0, inRoi: 0, discRate: null };
      const baseIso = (layers[T]?.iso) || { disc: 0, inRoi: 0, discRate: null };
      rows.sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
      const combos = (d.combos || []).map((c) => {
        const img = decodePng(c.buf);
        const sL = topHatScores(img, noneImg, TOPHAT_R);
        const per = perParticle(run.proj, sL, k, run.clip, img).filter((e) => e.pop === T && !e.outside);
        const g = byPop(per)[T];
        return { name: c.name, set: c.set, rel: c.rel, disc: g ? g.disc : 0, inRoi: g ? g.inRoi : 0, rate: g ? g.discRate : null, medDV: g ? g.medDV : null, medScore: g ? g.medScore : null, paintPx: layerPaint(sL, img, TOPHAT_DIFF_DE).paintPx };
      });
      burial[T] = {
        baseline: { allOpen: baseAll.discRate, isolated: baseIso.discRate, inRoi: baseAll.inRoi, discAll: baseAll.disc, discIso: baseIso.disc },
        // 关掉哪一层，目标层的可辨率回升最多 ⇒ 那一层就是埋人的
        ranked: rows, combos,
        culprits: rows.filter((r) => (r.rate ?? 0) > (baseAll.discRate ?? 0)).slice(0, 6),
      };
    }
    const res = {
      tag: TAG, view: key, viewport: run.viewport, scen: run.scen, seed: SEED, age: AGE, hideNum: HIDE_NUM, noflash: NOFLASH,
      clip: run.clip, target: run.target, contact: run.contact, contactCss: run.contactCss, roiScale: +k.toFixed(3),
      calib: {
        frameSource: "1x 真实对局 + 命中即冻 + 冻结后立刻掐 fx.trail（R5 §1.2 坑 A/B）；不用慢放",
        peakAge: AGE, tophat: { R: TOPHAT_R, deScore: TOPHAT_DE, deNewPixels: TOPHAT_DIFF_DE },
        sampleWindow: "每颗粒子取「自己的圆心像素」判可辨（ΔE76 局部对比 ≥ 8 且 ΔE76(这一层帧, 基线帧) ≥ 10）；footprint 内的最大值也报出来供复核",
        baseline: "**「一层都不画」那一帧**（iso.set(['__nothing__'])），不是命中前的 pre —— 冻结那一刻球就停在接触点上，是一颗大白球，用 pre 当基线会让每一层都记上 ~2700px 的假落屏、粒子圆心全采到纯白",
        attribution: "iso=只画L时不可辨 ⇒ 它自己就画不出来（配色/尺寸）；iso 可辨而 all 不可辨 ⇒ 被埋；两者皆可辨 ⇒ 本来就读得出来。coverDE = 同一像素在「只画它」与「全开」两帧之间的 ΔE76，大 = 被别人画掉",
        knownBias: [
          "怪物全白剪影（flash 事件）与街景遮挡**不在 fx.js 的开关范围内**；用「一层都不画」当基线后它们在前后两帧相同、天然抵消，所以它们的遮挡效应被本口径**系统性忽略**（这是本轮最偏的一条，方向是让可辨率偏高）。",
          "top-hat 的 R=5 方框对**大面积软层**（heat/ring/scorch/trail，屏上直径 15~138px）整块落在粒子内部 ⇒ 它们的中心像素 top-hat 分数天然偏低、可辨率被系统性低估。它们的正确读数是 `iso.paint`（这一层自己落屏的像素数/包围盒），不是 discRate。",
          "留一法只逐出「关掉哪一层能让目标层恢复可辨」，不区分是哪几层**叠加**造成的 —— 多层协同埋人的情况会漏。",
          "隔离下这一层的背景是「没有暗池的裸跑道」，与全开时的背景不同；所以 iso/all 两列的 ΔV 不可直接相减，只能各自读。组合探针（T+scorchPool / T+allShockMesh）就是为了补这一条。",
          "球停在接触点上，它自己是一颗大白球：火花是从球心往外飞的，所以「火花的圆心像素」有一部分可能落在球上而不是火花上（这会让火花**高估**可辨）。基线换成 none 帧只能消掉球的**贡献**，消不掉它**挡在火花前面**这件事。",
        ],
      },
      defaultPathUnchanged: {
        fingerprint: run.fingerprint, fingerprintSame: fpSame,
        fingerprintNote: "决定渲染结果的 GPU 侧状态（两个 Points 的 drawRange + 全部逐粒子属性 + 每枚冲击波 7 个 mesh 的 visible/scale/opacity）的校验和。**与 DOM HUD 无关**，是这条要求的无噪声证据。",
        pixelDiff: dDef.n, pixelDiff2: dDef2.n, pixelDiffMaxCh: dDef.maxd,
        aaNoiseFloor: dAA.n, aaNoiseMaxCh: dAA.maxd,
        afterDrainDiff: dDrain.n, afterDrainMaxCh: dDrain.maxd,
        identical: fpSame && dDef.same && dAA.same,
        isoOffAtStart: run.isoOff, isoAfterSweep: run.isoAfter,
        drawNone: run.noneDrawn, zeroDrawnOk: zeroDrawn, drawAfter: run.drawnAfter,
      },
      age: run.age,
      fxDump: { popTotal: run.dump.popTotal, pops: run.dump.pops, rings: run.dump.rings.length },
      layersSwept: run.only,
      layers,
      burial,
      allLayersByPop: allBy,
      consoleErrors: run.errs.length, errorList: run.errs.slice(0, 5),
    };
    writeFileSync(resolve(OUT, key, `iso-${key}.json`), JSON.stringify(res, null, 2));
    if (res.consoleErrors) anyBad = true;
    if (!res.defaultPathUnchanged.identical || !zeroDrawn) anyBad = true;
    console.log(`\n[iso:${TAG}] ===== ${key} =====  seed=${SEED} 目标年龄=${AGE * 1000}ms 实到=${(run.age.actualBefore * 1000).toFixed(0)}ms 补=${(run.age.stepped * 1000).toFixed(0)}ms clip=${JSON.stringify(run.clip)} roiScale=${k}`);
    console.log(` 默认路径零变化: 指纹 before/afterSweep/afterDrain=${run.fingerprint.before}/${run.fingerprint.afterSweep}/${run.fingerprint.afterDrain} 同=${fpSame ? "YES" : "NO"} | 像素差=${dDef.n}/${dDef2.n}px A/A噪声地板=${dAA.n}px(最大通道${dAA.maxd}) 扫后-扫前=${dDrain.n}px | 隔离起点=${JSON.stringify(run.isoOff)} 扫描后=${JSON.stringify(run.isoAfter)} | none时drawAdd/Alpha=${run.noneDrawn.add}/${run.noneDrawn.alpha}  ${res.defaultPathUnchanged.identical && zeroDrawn ? "PASS" : "FAIL"}`);
    console.log(` 层: ${run.only.join(", ")}`);
    console.log(` 目标层归因（iso=只画它 / all=全开）:`);
    for (const L of run.only) {
      const l = layers[L];
      if (!l.inRoi) continue;
      console.log(`   ${L.padEnd(14)} 活${String(l.live).padStart(3)} ROI${String(l.inRoi).padStart(3)} | iso 可辨${l.iso.disc}/${l.inRoi}(${l.iso.discRate}) 中位ΔE=${l.iso.medScore} d=${l.iso.medDiaPx}px ΔV=${l.iso.medDV} H=${l.iso.medHue} S=${l.iso.medSat} V=${l.iso.medV} rgb=${l.iso.medRGB} 落屏${l.iso.paint.paintPx}px | all 可辨${l.all.disc}/${l.inRoi}(${l.all.discRate}) | 埋${l.attribution.buried} 自身不可辨${l.attribution.selfUnreadable} 被盖色差中位ΔE76=${l.iso.medCoverDE}`);
    }
    for (const [T, b] of Object.entries(burial)) {
      if (b.skipped) { console.log(` 留一法 ${T}: ${b.skipped}`); continue; }
      console.log(` 留一法 ${T}: 全开可辨率=${b.baseline.allOpen} 隔离可辨率=${b.baseline.isolated} ⇒ 关掉哪层能救回来：` + b.ranked.map((r) => `${r.off}→${r.rate}`).slice(0, 8).join("  "));
      console.log(`   组合: ` + b.combos.map((c) => `${c.name}→${c.rate}(ΔV=${c.medDV} ΔE=${c.medScore})`).join("  "));
    }
    console.log(` errors=${run.errs.length}`);
    views.push(res);
  }
  writeFileSync(resolve(HERE, "iso", `iso-${TAG}.json`), JSON.stringify({ tag: TAG, views }, null, 2));
  process.exit(anyBad ? 1 : 0);
}
main().catch((e) => { console.error("[iso] FATAL:", String(e && e.stack || e).slice(0, 1600)); process.exit(2); });
