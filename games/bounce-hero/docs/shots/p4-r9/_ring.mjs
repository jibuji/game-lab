#!/usr/bin/env node
// P4-R9 · 靶子②「环的 ΔV_out 不得退化」—— **按层名锁半径**的量法（补 R8 §8 欠账 1）
//
// 为什么要有这个工具：R5~R8 一直用的 `_meas.measureCore` 是「径向剖面上 lift 最大的亮局部峰」
//   —— 它**没有锁到被测的那个环**。实测证据（R8 §3.2）：
//     · 同一帧同一档，桌面 0ms 的检出半径在改前是 52px、改后是 24px；笔记本 0ms 是 26px → 59px。
//       前后两趟量的根本不是同一个物体。
//     · 手机档 `measureCore(..., rad=120)` 的 rad 是**图上像素**，dsf=2 ⇒ 120 图上像素 = 60 CSS px，
//       而 `shock:mesh` 在 90~103 CSS px ⇒ 手机这一列**从设计上就够不到**被测的环。
//
// 本工具的做法（几何来自**隔离帧**，读数来自**全开帧**）：
//   1. `iso.set(['shock:mesh'])` 拍一张 —— 这一帧里 fx 的粒子**一层都不画**，
//      所以掩膜（ΔE vs 「一层都不画」帧 ≥ 阈值）**就是环自己画的像素**，不多不少。
//   2. 从掩膜反解几何：环心（接触点投影）、外半轴 aOut、内孔半径 aIn、俯角压扁系数 q=b/a。
//      —— 半径不再靠「找峰」，而是**从被测层自己的像素**里量出来，跨 run 可比。
//   3. 在**全开帧**（玩家真正看到的那一帧）上，按 ρ=hypot(dx, dy/q) 分三条带：
//        带   ρ ∈ [aIn, aOut]      → 环带中位 V
//        内侧 ρ ∈ [aIn-12, aIn-3]  → 内侧中位 V   ⇒ ΔV_in
//        外侧 ρ ∈ [aOut+3, aOut+14]→ 外侧中位 V   ⇒ ΔV_out
//      **ΔV_out 就是 R5 那个 0.55~0.77 的量。**
//   4. 顺带量 **图集 tile 7 的径向软晕剖面**（`ring` 层隔离帧 + 一个合成 bench：
//      直接往 ctx.bursts 推 `pop benchXX ... r=sprite(ring,alpha)`，size 取 1.05/1.5/2.2
//      —— 覆盖 SPARK 的 ring2/ring 与 POP_COIN 的 ring 三档真实尺寸）。
//      用「白贴图 + 普通混合」把屏上结果反解成 alpha 代理：a = (V_out - V_dst) / (1 - V_dst)。
//
// 取证纪律（照抄 R5/R7 已踩过的坑，不重走）：
//   · 1× 原速真实对局 + 命中即冻，冻结后**立刻**掐 `__fx.trail`（R5 §1.2 坑 B）。慢放一次没用。
//   · 基线帧 = `iso.set(['__nothing__'])` 那一帧，**不是**命中前的 pre（R7：pre 会给每层记上 ~2700px 假落屏）。
//   · 年龄**显式钉**：每个档位用 `__fx.step(d)` 精确推进，并把 `dump().rings[0].age` 读回来自证。
//   · `Page.captureScreenshot` 的 clip 是 **CSS px**，dsf=2 时 PNG 是两倍（R5 §1.2 坑 C）：坐标一律乘 k。
//   · 像素差分先量 A/A 噪声地板（R7 §2.2 第四坑）。
//   · 工具必须 catch + 非零 exitCode。
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const TAG = process.argv[2] || "ring";
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");

const VIEWS = (process.env.P4_VIEWS || "2208x968x1").split(",").map((s) => s.split("x").map(Number));
const ROI_W = 320, ROI_H = 240;
const SEED = process.env.P4_SEED ? +process.env.P4_SEED : 0;
const SCEN = process.env.P4_SCEN || "lvl20";
const SCENARIOS = { lvl1: { level: 1, wave: 1 }, lvl20: { level: 20, wave: 9 }, lvl20p: { level: 20, wave: 9, power: 40 } };
const HIDE_NUM = process.env.P4_HIDENUM === "1";
const NOFLASH = process.env.P4_NOFLASH === "1";
const STEPS = (process.env.P4_STEPS || "0,16,32,48,80").split(",").map((x) => +x / 1000);
const HALO_AGE = +(process.env.P4_HALO_AGE || 0.096);           // 与 _iso.mjs 同龄
const MASK_DE = +(process.env.P4_MASKDE || 6);                  // 「这一层自己画上去了」的 ΔE76 阈值
// shock 外环是 fx.js 的 `new THREE.RingGeometry(0.86, 1, 48)` ⇒ 内沿恒在 0.86·外沿。
const RINNER_MESH = +(process.env.P4_RINNER_MESH || 0.86);
// 图集 tile 7 的渐变从纹素 15 起、填充外沿在纹素 30 ⇒ 内沿在 0.5·外沿。
const RINNER_T7 = +(process.env.P4_RINNER_T7 || 0.5);
const BENCH_SIZES = [[1.05, "bench105"], [1.5, "bench15"], [2.2, "bench22"]];

const rgb2hsv = (r, g, b) => {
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
};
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
const de76 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const r2 = (x) => (x == null ? null : +x.toFixed(2));
const r3 = (x) => (x == null ? null : +x.toFixed(3));
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/** 逐像素 Lab（整帧一次，几张图复用）。 */
function labs(img) {
  const n = img.w * img.h, out = new Array(n);
  for (let i = 0; i < n; i++) { const o = i * img.ch; out[i] = rgb2lab(img.data[o], img.data[o + 1], img.data[o + 2]); }
  return out;
}
/** 「A 自己画上去了」的掩膜：ΔE76(A, none 帧) ≥ th。 */
function maskOf(img, noneImg, th) {
  const A = labs(img), B = labs(noneImg);
  const m = new Uint8Array(img.w * img.h);
  let n = 0;
  for (let i = 0; i < m.length; i++) { if (de76(A[i], B[i]) >= th) { m[i] = 1; n++; } }
  return { m, n };
}
/**
 * 从掩膜反解环的几何（外半轴 / 俯角压扁 q）。环心用接触点投影（对遮挡稳健）。
 *
 * **内半径不���量、用常数算**：fx.js 的 shock 外环是 `new THREE.RingGeometry(0.86, 1, 48)`，
 * 内沿恒在 0.86·外沿。实测掩膜的内沿**量不准**（实测 aIn/aOut = 0.71~0.74，而常数是 0.86）——
 * 原因有二：① 环内侧紧贴 `shock:shade` 暗描边与 `shock:scorch` 暗池，掩膜在内沿被它们污染；
 * ② 掩膜是逐像素的，抗锯齿把内外沿各糊半像素，而内沿那一侧的**梯度更陡**（贴图里内侧斜坡
 * 从 texel 15 起，外侧到 30 止），糊出来的偏移不对称。**用常数比用被污染的量更可信**，
 * 并且改前改后完全一致（同一个常数），不影响 A/B。
 */
function ringGeom(mask, cx, cy, rInnerFrac) {
  const { m, w, h } = mask;
  let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1, px = 0, sx = 0, sy = 0;
  const rows = [];
  for (let y = 0; y < h; y++) {
    let rmin = 1e9, rmax = -1, cnt = 0;
    for (let x = 0; x < w; x++) if (m[y * w + x]) {
      cnt++; sx += x; sy += y; px++;
      if (x < rmin) rmin = x; if (x > rmax) rmax = x;
    }
    if (cnt) {
      rows.push({ y, rmin, rmax, cnt });
      if (rmin < minX) minX = rmin; if (rmax > maxX) maxX = rmax;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  if (!rows.length) return null;
  const aVert = (maxY - minY) / 2;
  const aOut = Math.max(Math.max(...rows.map((r) => (r.rmax - r.rmin) / 2)), (maxX - minX) / 2);
  const aIn = aOut * rInnerFrac;
  const q = aOut > 0 ? aVert / aOut : 1;
  return {
    cx, cy, aIn: r2(aIn), aOut: r2(aOut), aVert: r2(aVert), q: r3(q),
    maskPx: px, maskBBox: [minX, minY, maxX - minX + 1, maxY - minY + 1],
    maskCentroid: [Math.round(sx / px), Math.round(sy / px)],
    rowCenterSpread: r2(Math.max(...rows.map((r) => Math.abs((r.rmin + r.rmax) / 2 - cx)))),
    rInnerFrac,
  };
}
/** 压扁坐标下的三条带的 V 统计。 */
function bandStats(img, cx, cy, g) {
  const { w, h, ch, data } = img;
  const q = g.q || 1;
  const band = [], inA = [], outA = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - cx, dy = (y - cy) / q;
    const rr = Math.hypot(dx, dy);
    const o = (y * w + x) * ch;
    if (rr < 1) continue;
    const v = rgb2hsv(data[o], data[o + 1], data[o + 2])[2];
    if (rr >= g.aIn && rr <= g.aOut) band.push(v);
    else if (rr >= g.aIn - 12 && rr < g.aIn - 3) inA.push(v);
    else if (rr > g.aOut + 3 && rr <= g.aOut + 14) outA.push(v);
  }
  const b = med(band), i = med(inA), o2 = med(outA);
  return {
    bandMedV: r3(b), innerMedV: r3(i), outerMedV: r3(o2), n: [band.length, inA.length, outA.length],
    dV_in: b != null && i != null ? r3(b - i) : null,
    dV_out: b != null && o2 != null ? r3(b - o2) : null,
  };
}
/**
 * 径向剖面：每 1px 一档，量「这一圈相对 none 帧暗了多少」。
 *
 * **bench 用黑色源**（`col=<0,0,0>`）：FRAG 输出 `vColor * t.rgb`，vColor=0 ⇒ 整片是黑的，
 * 而普通混合 `out = src·a + dst·(1-a)` 在 src=0 时就是 `out = dst·(1-a)` ⇒
 *   **a = 1 − lin(V_out)/lin(V_dst)**（在线性空间做，不是 sRGB 空间）。
 * 这一条是必需的：第一版用白色源 + 亮跑道时 a=0.1 只能把 sRGB 的 V 从 0.918 抬到 0.931，
 * 一圈 6.8 纹素的斜坡在 8bit 上全被量化掉了，量出来是「1 像素硬边」——**看着像没有斜坡**，
 * 实际上是探针本身饱和。换成黑源后 α 分辨率恢复（a=0.05 → V 掉 5%，=13/255，稳稳在 8bit 上）。
 */
function radialProfile(img, noneImg, cx, cy, g, rMax) {
  const q = g.q || 1;
  const out = [];
  for (let r = 1; r <= rMax; r++) {
    const a = [], b = [];
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const dx = x - cx, dy = (y - cy) / q;
      const rr = Math.hypot(dx, dy);
      if (rr < r - 0.7 || rr > r + 0.7) continue;
      const o = (y * img.w + x) * img.ch, o2 = (y * noneImg.w + x) * noneImg.ch;
      a.push(rgb2hsv(img.data[o], img.data[o + 1], img.data[o + 2])[2]);
      b.push(rgb2hsv(noneImg.data[o2], noneImg.data[o2 + 1], noneImg.data[o2 + 2])[2]);
    }
    if (!a.length) continue;
    const vi = med(a), vd = med(b);
    const ai = srgb2lin(vi), ad = srgb2lin(vd);
    out.push({ r, n: a.length, V: r3(vi), Vd: r3(vd), dark: r3(vd - vi),
      aHat: ad > 1e-4 ? r3(Math.max(0, Math.min(1, 1 - ai / ad))) : null });
  }
  return out;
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

async function once(V) {
  const [VW, VH, DSF] = V;
  const VKEY = `${VW}x${VH}x${DSF}`;
  const OUT = resolve(HERE, "ring", TAG, VKEY);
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
    const cxT = Math.round(sc.u * sc.w), cyT = Math.round(sc.v * sc.h);
    const rx = Math.max(0, Math.min(sc.w - ROI_W, cxT - ROI_W / 2)), ry = Math.max(0, Math.min(sc.h - ROI_H, cyT - ROI_H / 2));
    const clip = { x: rx, y: ry, width: ROI_W, height: ROI_H, scale: 1 };
    await ev(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await sleep(140);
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

    const setIso = async (names) => { await ev(`(() => { __fx.iso.set(${JSON.stringify(names)}); __fx.step(0); return 1; })()`); await sleep(90); };
    const grabB = async (nm) => { const p = resolve(OUT, nm); await s.grab(p, clip); return readFileSync(p); };

    // ---- A/A 噪声地板：同一帧连拍两张（R7 §2.2 第四坑：像素差分必须先量地板）----
    const aa1 = await grabB("aa1.png"); await sleep(260); const aa2 = await grabB("aa2.png");

    const frames = [];
    // ---- 年龄必须钉（R7 记的坑）：冻结生效的时刻不是确定的（实测同一份代码、同一个种子，
    //      环的起始年龄在 0ms 与 50ms 之间跳），所以**目标年龄按实际起点相对推进**，
    //      并把 `dump().rings[0].age` 读回来当自证。改前改后只要 ageStart 相同，档位就逐位可比。
    const ageStart = await ev("(() => { const d = __fx.dump(); return d.rings && d.rings[0] ? +d.rings[0].age.toFixed(4) : null; })()");
    if (ageStart == null) throw new Error("no shock ring at freeze");
    let cur = ageStart;
    for (const dAge of STEPS) {
      const target = +(ageStart + dAge).toFixed(4);
      const d = +(target - cur).toFixed(4); cur = target;
      if (d > 0) await ev(`(() => { for (let i=0;i<${Math.max(1, Math.round(d / 0.002))};i++) window.__fx.step(0.002); return 1; })()`);
      const probe = await ev("(() => (window.__fx ? __fx.probe() : null))()");
      const dump = await ev("(() => (window.__fx ? __fx.dump() : null))()");
      const nm = String(Math.round(dAge * 1000)).padStart(3, "0");
      await setIso(["shock:mesh"]);   const meshB = await grabB(`mesh-${nm}.png`);
      await setIso(["ring"]);         const prB = await grabB(`sparkring-${nm}.png`);
      await setIso(["__nothing__"]);  const noneB = await grabB(`none-${nm}.png`);
      await setIso(null);             const allB = await grabB(`all-${nm}.png`);
      const fp = await ev("+__fx.iso.fingerprint()");
      frames.push({ age: target, ageLabel: dAge, nm, probe, ringAge: dump && dump.rings && dump.rings[0] ? dump.rings[0].age : null,
        meshScale: dump && dump.rings && dump.rings[0] ? dump.rings[0].meshScale : null,
        meshOpacity: dump && dump.rings && dump.rings[0] ? dump.rings[0].meshOpacity : null,
        sparkRing: dump && dump.pops && dump.pops.ring ? dump.pops.ring : null,
        fingerprint: fp,
        mesh: meshB, spark: prB, none: noneB, all: allB,
        rel: { mesh: rel(resolve(OUT, `mesh-${nm}.png`)), spark: rel(resolve(OUT, `sparkring-${nm}.png`)), all: rel(resolve(OUT, `all-${nm}.png`)), none: rel(resolve(OUT, `none-${nm}.png`)) } });
    }

    // ---- 合成 bench：直接往 ctx.bursts 推 tile 7 的白贴图环，量它的**径向 alpha 剖面** ----
    // 说明：这是**台架**（只回答「贴图本身的软晕多宽」），**不代替**真实帧的验收读数
    //   （R5 §1.2：合成 bench 的结论代替不了真实帧的结论）。
    const benchInfo = [];
    for (const [size, pop] of BENCH_SIZES) {
      // 黑色源：见 radialProfile 的注释 —— 白色源在亮跑道上会把 6.8 纹素的斜坡量化掉。
      const script = `pop ${pop} burst=1 life=999 size=${size} sz=1 col=<0,0,0>><(0,0,0)> a=1>0 r=sprite(ring,alpha)`;
      await ev(`(() => { __bh.ctx.bursts.push({ position: { x: ${st.cp.x}, y: 1.0, z: ${st.cp.z} }, script: ${JSON.stringify(script)}, params: null }); return 1; })()`);
      await sleep(140);
      await setIso([pop]);
      const nm = `bench-${pop}-${size}`;
      const b = await grabB(`${nm}.png`);
      await setIso(["__nothing__"]);
      const n = await grabB(`none-${nm}.png`);
      await setIso(null);
      const bs = await ev(`(() => { const d = __fx.dump(); const p = (d.pops[${JSON.stringify(pop)}] || null); return p; })()`);
      const bq = await ev(`(() => { const s = __bh.worldToScreen({x:${st.cp.x}, y:1.0, z:${st.cp.z}}); return {u:s.u, v:s.v}; })()`);
      benchInfo.push({ pop, size, script, live: bs, screen: bq, buf: b, noneBuf: n,
        rel: rel(resolve(OUT, `${nm}.png`)), noneRel: rel(resolve(OUT, `none-${nm}.png`)) });
    }
    // bench 的中心是它自己的世界点投影（y=1.0），不是接触点
    const benchCenter = await ev(`(() => { const s = __bh.worldToScreen({x:${st.cp.x}, y:1.0, z:${st.cp.z}}); return {u:s.u, v:s.v, w:innerWidth, h:innerHeight}; })()`);

    const errs = await ev("__bh.errors()");
    const isoAfter = await ev("(() => __fx.iso.get())()");
    await setIso(null);
    return { frames, bench: benchInfo, benchCenter, aa1, aa2, clip, contact: st.cp, contactCss: [Math.round(qq.u * qq.w) - clip.x, Math.round(qq.v * qq.h) - clip.y], errs, isoAfter, viewport: [VW, VH], scen: SC, target: tgt };
  } finally { await s.close().catch(() => {}); }
}

async function main() {
  const views = []; let anyBad = false;
  for (const V of VIEWS) {
    const key = `${V[0]}x${V[1]}x${V[2]}`;
    const OUT = resolve(HERE, "ring", TAG, key);
    let run = null, lastErr = "";
    for (let a = 1; a <= 5; a++) {
      try { run = await once(V); break; }
      catch (e) { lastErr = String(e && e.message || e); console.error(`[ring:${key}] attempt ${a}: ${lastErr.slice(0, 220)}`); await sleep(1200); }
    }
    if (!run) { console.error(`[ring:${key}] FATAL ${lastErr}`); anyBad = true; continue; }
    const k = decodePng(run.frames[0].none).w / run.clip.width;
    const dAA = diffPx(decodePng(run.aa1), decodePng(run.aa2));
    const rows = [];
    for (const fr of run.frames) {
      const noneImg = decodePng(fr.none), meshImg = decodePng(fr.mesh), allImg = decodePng(fr.all), spImg = decodePng(fr.spark);
      const cc = run.contactCss.map((q) => Math.round(q * k));
      const mask = maskOf(meshImg, noneImg, MASK_DE);
      const g = ringGeom({ ...mask, w: meshImg.w, h: meshImg.h }, cc[0], cc[1], RINNER_MESH);
      const stats = g ? bandStats(allImg, cc[0], cc[1], g) : null;
      // SPARK 粒子环（tile 7）这一档的落屏几何 + 径向剖面
      const spMask = maskOf(spImg, noneImg, MASK_DE);
      const sg = ringGeom({ ...spMask, w: spImg.w, h: spImg.h }, cc[0], cc[1], RINNER_T7);
      const spProf = sg ? radialProfile(spImg, noneImg, cc[0], cc[1], sg, Math.min(160, Math.ceil((sg.aOut || 40) * 1.6))) : [];
      rows.push({ age: fr.age, ageLabel: fr.ageLabel, ringAge: fr.ringAge, meshScale: fr.meshScale, meshOpacity: fr.meshOpacity,
        sparkRingLive: fr.sparkRing ? fr.sparkRing.n : 0, sparkRingSize: fr.sparkRing ? [fr.sparkRing.sizeMin, fr.sparkRing.sizeMax] : null,
        meshGeom: g, dV: stats, sparkGeom: sg, sparkPaintPx: spMask.n, sparkProfile: spProf, rel: fr.rel, fingerprint: fr.fingerprint });
      if (!g) anyBad = true;
    }
    // bench：tile 7 的径向 alpha 剖面
    const bc = run.benchCenter;
    const ccB = [Math.round(bc.u * bc.w) - run.clip.x, Math.round(bc.v * bc.h) - run.clip.y];
    const benches = [];
    for (const b of run.bench) {
      const bi = decodePng(b.buf), ni = decodePng(b.noneBuf);
      const c = [Math.round(ccB[0] * k), Math.round(ccB[1] * k)];
      const m = maskOf(bi, ni, MASK_DE);
      const g = ringGeom({ ...m, w: bi.w, h: bi.h }, c[0], c[1], RINNER_T7);
      const prof = g ? radialProfile(bi, ni, c[0], c[1], g, Math.min(200, Math.ceil((g.aOut || 40) * 1.8))) : [];
      const t05 = prof.filter((p) => p.aHat != null && p.aHat >= 0.05).map((p) => p.r);
      const t10 = prof.filter((p) => p.aHat != null && p.aHat >= 0.1).map((p) => p.r);
      const t50 = prof.filter((p) => p.aHat != null && p.aHat >= 0.5).map((p) => p.r);
      benches.push({ pop: b.pop, size: b.size, script: b.script, live: b.live, centerImg: c, geom: g,
        r05: t05.length ? [t05[0], t05[t05.length - 1]] : null, r10: t10.length ? [t10[0], t10[t10.length - 1]] : null, r50: t50.length ? [t50[0], t50[t50.length - 1]] : null,
        haloWidthPxAt05: t05.length ? t05[t05.length - 1] - t05[0] + 1 : null,
        haloWidthPxAt10: t10.length ? t10[t10.length - 1] - t10[0] + 1 : null,
        profile: prof, rel: b.rel, noneRel: b.noneRel });
    }
    const res = {
      tag: TAG, view: key, viewport: run.viewport, scen: run.scen, seed: SEED, hideNum: HIDE_NUM, noflash: NOFLASH,
      clip: run.clip, target: run.target, contact: run.contact, contactCss: run.contactCss, roiScale: +k.toFixed(3),
      note: `P4-R9 靶子②。几何来自 **shock:mesh 隔离帧的掩膜**（该帧里 fx 粒子一层都不画 ⇒ 掩膜=环自己画的像素），
读数来自**全开帧**（玩家看到的那一帧）。ΔV_out = 环带中位 V − 紧邻外侧(aOut+3..aOut+14)中位 V。
${HALO_AGE * 1000}ms 是 SPARK 粒子环(tile 7)的读数年龄；bench 是合成台架，只量贴图本身的软晕，不代替真实帧。`,
      calib: {
        frameSource: "1x 真实对局 + 命中即冻 + 冻结后立刻掐 fx.trail（R5 §1.2 坑 A/B）",
        ages: "目标年龄 = 冻结瞬间**实测**的环年龄(ageStart) + 阶梯偏移；每档用 __fx.step(0.002) 显式推进，ringAge 字段是读回自证的实测年龄。改前改后只要 ageStart 相同，档位就逐位可比",
        maskDe: MASK_DE, baseline: "iso.set(['__nothing__']) 那一帧（不是 pre）",
        dVout: "R5 那个 0.55~0.77 的量：环带中位 V 减紧邻外侧中位 V",
        rInner: `shock:mesh 内沿用常数 ${RINNER_MESH}（fx.js 的 RingGeometry(0.86,1)）；tile 7 用常数 ${RINNER_T7}（渐变起于纹素 15 / 填充外沿 30）`,
        aHat: "bench 是**黑源** + 普通混合：out = dst·(1-a) ⇒ a = 1 − lin(V_out)/lin(V_dst)，在线性空间算；按环上同半径取中位",
        knownBias: [
          "掩膜阈值 ΔE76≥6 会漏掉环最外缘极淡的一两圈 ⇒ aOut 略偏小、dV_out 略偏保守（同样的偏在改前改后一致）。",
          "球与怪物是 depthTest 的实体，会切掉掩膜的一小段；半径取各行半宽的最大值 / 内孔取中位数，对遮挡稳健，但外侧环带若被怪挡住一半，外侧中位 V 会被抬高。",
          "bench 台架的粒子放在 y=1.0m 的空中、与真实命中点不同深度 ⇒ 它的**像素**尺度与真实帧不同，只用来量「软晕占半径的比例」。",
        ],
      },
      aaNoiseFloor: { px: dAA.n, maxCh: dAA.maxd },
      isoAfterSweep: run.isoAfter,
      frames: rows,
      bench: benches,
      consoleErrors: run.errs.length, errorList: run.errs.slice(0, 5),
    };
    writeFileSync(resolve(OUT, `ring-${key}.json`), JSON.stringify(res, null, 2));
    if (res.consoleErrors) anyBad = true;
    console.log(`\n[ring:${TAG}] ===== ${key} =====  seed=${SEED} ageStart=${(run.frames[0].age - run.frames[0].ageLabel) * 1000}ms clip=${JSON.stringify(run.clip)} roiScale=${k} A/A地板=${dAA.n}px(最大通道${dAA.maxd})`);
    for (const r of rows) {
      const g = r.meshGeom, d = r.dV;
      console.log(` age=+${(r.ageLabel * 1000).toFixed(0)}ms(实测环龄${r.ringAge == null ? "?" : (r.ringAge * 1000).toFixed(1)}ms) meshScale=${r.meshScale} meshOp=${r.meshOpacity} | 掩膜${g ? g.maskPx : "?"}px aIn=${g ? g.aIn : "?"} aOut=${g ? g.aOut : "?"} q=${g ? g.q : "?"} | 环带V=${d ? d.bandMedV : "?"} 内${d ? d.innerMedV : "?"} 外${d ? d.outerMedV : "?"} **ΔV_in=${d ? d.dV_in : "?"} ΔV_out=${d ? d.dV_out : "?"}** | SPARK环落屏${r.sparkPaintPx}px aIn=${r.sparkGeom ? r.sparkGeom.aIn : "?"} aOut=${r.sparkGeom ? r.sparkGeom.aOut : "?"}`);
    }
    for (const b of benches) {
      console.log(` bench ${b.pop}(size=${b.size}) 掩膜${b.geom ? b.geom.maskPx : "?"}px aOut=${b.geom ? b.geom.aOut : "?"} | α≥0.05 半径=${JSON.stringify(b.r05)}(宽${b.haloWidthPxAt05}px) α≥0.10 半径=${JSON.stringify(b.r10)}(宽${b.haloWidthPxAt10}px) α≥0.50 半径=${JSON.stringify(b.r50)}`);
    }
    console.log(` errors=${run.errs.length}`);
    views.push(res);
  }
  writeFileSync(resolve(HERE, "ring", `ring-${TAG}.json`), JSON.stringify({ tag: TAG, views }, null, 2));
  process.exit(anyBad ? 1 : 0);
}
main().catch((e) => { console.error("[ring] FATAL:", String(e && e.stack || e).slice(0, 1600)); process.exit(2); });
