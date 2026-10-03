#!/usr/bin/env node
// P4-R6 · 靶子③「粒子三层可数性」的干净量化（R5 §4.2 记的欠账）
//
// ============================ 口径（写在这里，别人可以照着重写一遍） ============================
//
// 【0】取帧方式：**1× 原速真实对局 + 命中即冻**。
//   绝不用慢放帧 —— R5 §1.2 坑 A 实测：慢放（ts=0.05）时球的拖尾走 `fx.trail`（吃**未缩放**的 dt）
//   按 50/s 狂喷，而粒子寿命在慢放里被拉长 20 倍 ⇒ alpha 池 418/420 全是拖尾，
//   **命中自己的 alpha 粒子（shard/emberd/dust/heat）一颗都不剩**。慢放帧上量到的「粒子少」是取证方式的假象。
//   本工具的做法照抄 R5 `_hit.mjs`：`shockwave` emit（y<1.0）里把 `ctx.hitUntil` 顶到未来并每 10ms 重挂
//   ⇒ `ctx.timeScale()≡0`、`fx.step(0)`，粒子停在撞击那一刻；冻结后**立刻**在页面里 `__fx.trail = () => {}`
//   （R5 §1.2 坑 B：冻结期间拖尾照旧喷，会把池子灌满）。之后用 `__fx.step(0.004)` **手动推进**到各档毫秒。
//   断言 `timeScale()===0`，否则判废重来。
//
// 【1】ROI：**320×240 CSS px**，以 `shockwave` 的世界位置 `worldToScreen` 投影点为中心，四档年龄用**同一块** ROI。
//   命中前（`fire()` 之前、同一 ROI、同一相机位姿）抓一张 `pre` 作**基线帧**。
//
// 【2】前景掩膜：**新画上去的像素** = `max(|A−base|) ≥ 24`（逐通道最大差）。
//   必须减基线 —— 浅蓝白棋盘格本身就有十几万近白像素（R3 §13 坑 1、R5 §1.1）。
//
// 【3】粘连分离（**这是最容易骗人的一步，口径写死**）：
//   对前景掩膜做 **E 轮 4 邻域腐蚀**（E ∈ {0,1,2}，本工具默认 **E=2**，与 critic P4-r4c §③ 的「2 次 4 邻域腐蚀」同口径）。
//   在**腐蚀后**的掩膜上做 8 邻接连通块 ⇒ 每块的 **core 面积**。
//   再在**腐蚀前**的掩膜上做 8 邻接连通块 ⇒ 每个 core 归属的 **extent 面积**。
//   **分档用 core 面积**（core 面积才是「一颗粒子在盘上真正独立占多大」的估计），
//   同时报 extent 分档，让「腐蚀吃掉了多少」一眼可见。
//   ⚠️ **已知偏差 1（低估）**：高密度拖尾链上相邻粒子 gap < 2px，腐蚀会把整条链连成一个 core 剩一个，
//   目视 25~30 颗只数出 13 团 —— critic P4-r4c §③ 自己写下了这个数。E=2 时**低估**，
//   E=0 时**高估并粘成大连通块**。本工具把 E=0/1/2 三档都算出来，读者可以自己挑。
//   ⚠️ **已知偏差 2（漏计）**：core 面积 < 3px 的粒子被 3-11px 档的下界排除。
//   ⚠️ **已知偏差 3（混入）**：这一拍里**球的拖尾**也在 ROI 内，它和命中特效用同一种差分口径数不��开。
//   本工具用 §【5】的 fx 侧真值来量化这个偏差，而不是假装它不存在。
//
// 【4】分档：3-11 / 12-39 / ≥40 px（**critic P4-r4b / r4c 的同一组档位**，面积制，不是直径制）。
//   等效直径只作为**报告量** d = 2√(A/π)。
//
// 【5】盘上真值（用来量化偏差）：冻结那一帧调 `__fx.dump()`，R6 给 fx.js 加了 **`pops` 字段**
//   （按 `pop <名字>` 分桶活体粒子数 + 各自的世界尺寸区间）。
//   ⇒ 「像素口径数出 k 块」与「盘上这一刻真的有 m 颗 fire」是**两个可以对照的数**，差值就是口径的偏差。
//
// 【6】颜色：**CIE76（ΔE76）**。每个 core 的平均 RGB → sRGB 线性 → XYZ(D65) → CIELAB；
//   然后按 **ΔE76 ≤ 12 判为同一色族**（贪心聚类，先到先得），报每族代表色 / 成员数 / 族内最大 ΔE76 / 族间最小 ΔE76。
//   阈值 12 的来历：ΔE76≈2.3 是「刚好可辨」（JND），≈10 是「明显不同色但同调」，
//   12 取在「同族 / 不同族」的分界上；本工具同时把 ΔE76 直方图落到 JSON，读者可自行改阈值重切。
//
// 【7】大小梯度：各档 core 面积的**等效直径中位数 + 四分位**，以及相邻档中位直径之比。
// 【8】速度梯度：**逐帧跟踪**。在相邻两档年龄（Δt=32ms≈1.92 帧@60fps）之间，
//   用「质心最近邻、门限 14px」把 core 配对，算位移 ⇒ px/帧。**同时报配对率**（配上的 / 上一档总数），
//   配对率低说明这档的速度数不可信。另外报 PCA 长短轴比（拉长率）作为**静态**速度代理
//   （`sprite(...,velocity,w)` 的火花会被拉成条，所以拉长率高 = 速度快）。
//
// 【9】地板参照环带（**固定**）：为了能说「亮的东西压不压得住浅色地面」，
//   取样环带写死为 **基线帧里、以接触点为心、r∈[40,70] 图上像素 的圆环**（y 方向按相机俯角 0.62 压扁），
//   **跨次、跨画幅都不变**。R5 试过 320/57/8502 px 三种 wildly 不同的取样量，数字就废了；
//   本轮把环带半径固定成绝对像素并写进 JSON 的 `floorRing` 字段，任何人都能复核。
//
// 产出：count/<tag>/{pre.png,a000.png,a032.png,a064.png,a096.png} + count-<tag>.json（+ exitCode）
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";
import { encodePng } from "./_png.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const TAG = process.argv[2] || "r6";
const OUT = resolve(HERE, "count", TAG);
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");

const VIEWS = (process.env.P4_VIEWS || "2208x968x1,2241x1115x1,390x844x2").split(",").map((s) => s.split("x").map(Number));
const ROI_W = 320, ROI_H = 240;
const SCEN = process.env.P4_SCEN || "lvl20";
const SCENARIOS = {
  lvl1: { level: 1, wave: 1, power: 0 },
  lvl20: { level: 20, wave: 9, power: 0 },      // 血厚：一击不杀，量的是**纯命中**不是击杀
  lvl20p: { level: 20, wave: 9, power: 40 },     // 带 power，顺带把击杀层也带进来
};
const HIDE_NUM = process.env.P4_HIDENUM === "1";
const NOFLASH = process.env.P4_NOFLASH === "1";
const AGES = (process.env.P4_AGES || "0,32,64,96").split(",").map((x) => +x / 1000);
const ERODE = (process.env.P4_ERODE || "0,1,2").split(",").map(Number);
const DIFF_THR = +(process.env.P4_DIFF || 24);
const DE76_SAME = +(process.env.P4_DE76 || 12);
const TRACK_GATE = +(process.env.P4_GATE || 14);
// top-hat（局部色差）口径的三个阈值，全部写死并落进 JSON
const TOPHAT_R = +(process.env.P4_TR || 5);
const TOPHAT_DE = +(process.env.P4_DE || 8);
const TOPHAT_DIFF_DE = +(process.env.P4_DEDE || 10);
const DE_SWEEP = (process.env.P4_DESWEEP || "5,6,8,10,14").split(",").map(Number);
// 地板参照环带：**固定**，绝对像素，不随 ROI / 画幅 / 接触点变
const FLOOR_R0 = 40, FLOOR_R1 = 70, FLOOR_SQUASH = 0.62;

// ---------------------------------------------------------------- 色彩
const srgb2lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function rgb2lab(r, g, b) {
  const R = srgb2lin(r / 255), G = srgb2lin(g / 255), B = srgb2lin(b / 255);
  // sRGB -> XYZ (D65)
  const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const Y = (0.2126729 * R + 0.7151522 * G + 0.0721750 * B) / 1.0;
  const Z = (0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const de76 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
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

// ---------------------------------------------------------------- 掩膜 / 连通块
function diffMask(A, B, thr) {
  const w = A.w, h = A.h, n = Math.min(w * h, B.w * B.h);
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * A.ch;
    if (Math.max(Math.abs(A.data[o] - B.data[o]), Math.abs(A.data[o + 1] - B.data[o + 1]), Math.abs(A.data[o + 2] - B.data[o + 2])) >= thr) m[i] = 1;
  }
  return m;
}
// ---------------------------------------------------------------- 局部对比（top-hat）
/**
 * **为什么要 top-hat（只靠「与基线帧的差」数不出粒子，这是本轮最关键的一步）**
 *
 * 第一次跑出来的掩膜是一整团洋红（`count/r6a/mask-*-a032.png`）：冲击核 + 暗池 + 环把接触点
 * 周围整片盖住了，**火花/碎屑全在这团里面**。逐通道差 ≥24 的口径对加色粒子在浅色地面上特别不灵 ——
 * 跑道 V≈0.92，加色 ember 叠上去 (1+a·r, 1+a·g, 1+a·b) 三个通道都逼近 1，逐通道差被钳到很小。
 * 尘土更糟：`a=.34` 的暖灰叠在浅蓝跑道上，明度几乎不变（明度口径完全看不见它）。
 *
 * 所以改成**局部色差**口径：对每个像素算
 *      ΔE76( 本像素颜色, 以它为中心 R 像素的方框均色 )
 *   这是形态学的 top-hat，对「比周围突出来的亮点」和「比周围艳的暖色」都敏感，
 *   而对「大而平的冲击核本体」不敏感（核内部均色≈自身 ⇒ ΔE≈0，只剩边缘一圈亮起）。
 * 再叠一条「必须是这一拍新画上去的」（与基线帧的 ΔE76 ≥ 阈值）。
 *
 * 口径（写死，可复核）：
 *   R = 5（图上像素，方框 11×11）；score 阈值 ΔE76 ≥ TOPHAT_DE；
 *   「新画上去」判据 ΔE76(与基线同位置) ≥ DIFF_DE。
 */
function labPlane(img) {
  const n = img.w * img.h, L = new Float32Array(n), A = new Float32Array(n), B2 = new Float32Array(n);
  for (let i = 0; i < n; i++) { const o = i * img.ch; const l = rgb2lab(img.data[o], img.data[o + 1], img.data[o + 2]); L[i] = l[0]; A[i] = l[1]; B2[i] = l[2]; }
  return { L, A, B: B2, w: img.w, h: img.h };
}
function topHatScores(Aimg, baseImg, R) {
  const w = Aimg.w, h = Aimg.h;
  const fa = labPlane(Aimg), fb = labPlane(baseImg);
  const mk = (P) => {
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += P[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
    return I;
  };
  const Ia = [mk(fa.L), mk(fa.A), mk(fa.B)], Ib = [mk(fb.L), mk(fb.A), mk(fb.B)];
  const boxMean = (I, x, y) => {
    const x0 = Math.max(0, x - R), x1 = Math.min(w - 1, x + R), y0 = Math.max(0, y - R), y1 = Math.min(h - 1, y + R);
    return (I[(y1 + 1) * (w + 1) + x1 + 1] - I[y0 * (w + 1) + x1 + 1] - I[(y1 + 1) * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0 + 1) * (y1 - y0 + 1));
  };
  const score = new Float32Array(w * h), dnew = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    score[i] = Math.hypot(fa.L[i] - boxMean(Ia[0], x, y), fa.A[i] - boxMean(Ia[1], x, y), fa.B[i] - boxMean(Ia[2], x, y));
    dnew[i] = Math.hypot(fa.L[i] - fb.L[i], fa.A[i] - fb.A[i], fa.B[i] - fb.B[i]);
  }
  return { score, dnew, w, h };
}
function topHatMask(Aimg, baseImg, R, deTophat, deDiff) {
  const { score, dnew, w, h } = topHatScores(Aimg, baseImg, R);
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (score[i] >= deTophat && dnew[i] >= deDiff) m[i] = 1;
  return m;
}
function erode(mask, w, h, rounds) {
  let cur = mask;
  for (let k = 0; k < rounds; k++) {
    const nx = new Uint8Array(cur.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!cur[i]) continue;
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1 &&
        cur[i - 1] && cur[i + 1] && cur[i - w] && cur[i + w]) nx[i] = 1;
    }
    cur = nx;
  }
  return cur;
}
/** 8 邻接连通块统计。labelAt: 由调用方给的「像素 → 归属标签」函数（-1 = 不属于）。 */
function components(label, n, size) {
  const seen = new Uint8Array(n), stack = [], out = [];
  for (let i = 0; i < n; i++) {
    const L = label[i];
    if (L < 0 || seen[i]) continue;
    let px = 0, sx = 0, sy = 0, sr = 0, sg = 0, sb = 0, minx = 1e9, maxx = -1, miny = 1e9, maxy = -1;
    stack.length = 0; stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), o = j * size.ch, x = j % size.w, y = (j / size.w) | 0;
      px++; sx += x; sy += y; sr += size.data[o]; sg += size.data[o + 1]; sb += size.data[o + 2];
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
      const X0 = x - 1, X1 = x + 1, Y0 = y - 1, Y1 = y + 1;
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
        if (X < 0 || Y < 0 || X >= size.w || Y >= size.h) continue;
        const k = Y * size.w + X;
        if (label[k] === L && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    out.push({ label: L, area: px, cx: sx / px, cy: sy / px, rgb: [sr / px, sg / px, sb / px], bbox: [minx, miny, maxx - minx + 1, maxy - miny + 1] });
  }
  return out;
}
/** 给每个像素打「所属 extent 连通块」的标签（−1 = 不在前景里）。 */
function labelComponents(mask, w, h) {
  const lab = new Int32Array(w * h).fill(-1);
  let id = 0;
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || lab[i] >= 0) continue;
    const stack = [i]; lab[i] = id;
    while (stack.length) {
      const j = stack.pop(), x = j % w, y = (j / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const k = Y * w + X;
        if (mask[k] && lab[k] < 0) { lab[k] = id; stack.push(k); }
      }
    }
    id++;
  }
  return lab;
}
/** PCA 长短轴比（拉长率）：>1 越是拉长的。 */
function elongation(px) {
  const n = px.length; if (n < 2) return 1;
  let mx = 0, my = 0; for (const p of px) { mx += p[0]; my += p[1]; } mx /= n; my /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of px) { const dx = p[0] - mx, dy = p[1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  sxx /= n; syy /= n; sxy /= n;
  const tr = sxx + syy, det = sxx * syy - sxy * sxy;
  const disc = Math.max(0, tr * tr / 4 - det);
  const l1 = tr / 2 + Math.sqrt(disc), l2 = Math.max(1e-9, tr / 2 - Math.sqrt(disc));
  return Math.sqrt(l1 / l2);
}
const pct = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))]; };
const med = (a) => pct(a, 0.5);
const r2 = (x) => (x == null ? null : +x.toFixed(2));
const r3 = (x) => (x == null ? null : +x.toFixed(3));

const BANDS = [["3-11", 3, 12], ["12-39", 12, 40], ["40+", 40, 0]];
const bandOf = (a) => BANDS.find(([, lo, hi]) => a >= lo && (hi === 0 || a < hi))?.[0] || "1-2";

// ---------------------------------------------------------------- 分析一个年龄档
/**
 * @param caliber "diff"（逐通道差 ≥24，量「冲击体」的大结构）
 *             | "tophat"（ΔE76 局部对比 + ΔE76 新画上去，量「可数粒子」）
 */
function analyse(img, base, cx, cy, erodeRounds, caliber) {
  const w = img.w, h = img.h;
  const raw = caliber === "tophat"
    ? topHatMask(img, base, TOPHAT_R, TOPHAT_DE, TOPHAT_DIFF_DE)
    : diffMask(img, base, DIFF_THR);
  const rawPx = raw.reduce((a, b) => a + b, 0);
  const extLab = labelComponents(raw, w, h);
  const extComps = components(extLab, w * h, img).map((c) => ({ ...c, extentArea: c.area }));
  const ero = erode(raw, w, h, erodeRounds);
  const eroPx = ero.reduce((a, b) => a + b, 0);
  // 在腐蚀掩膜上做 8 邻接连通块 ⇒ core（这一颗在盘上真正独立占多大）
  const coreLab = labelComponents(ero, w, h);
  const coreComps = components(coreLab, w * h, img);
  const out = { caliber, rawPx, eroPx, erodeRounds, nExtents: extComps.length, nCores: coreComps.length, cores: [], byBand: {}, byBandExtent: {} };
  const bandStat = (arr) => ({ n: arr.length, medD: r2(med(arr)), q1: r2(pct(arr, 0.25)), q3: r2(pct(arr, 0.75)), min: r2(Math.min(...arr)), max: r2(Math.max(...arr)) });
  const coreArea = [], coreDia = [];
  for (const c of coreComps) {
    if (c.area < 1) continue;
    const d = 2 * Math.sqrt(c.area / Math.PI);
    const lab = rgb2lab(...c.rgb);
    const [hue, sat, val] = rgb2hsv(...c.rgb);
    const px = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (coreLab[i] === c.label) px.push([x, y]); }
    const rec = { area: c.area, d: r2(d), cx: +c.cx.toFixed(1), cy: +c.cy.toFixed(1), rgb: c.rgb.map((q) => +q.toFixed(1)), lab: lab.map((q) => +q.toFixed(1)), hue: +hue.toFixed(0), sat: +sat.toFixed(2), val: +val.toFixed(2), elong: +elongation(px).toFixed(2), band: bandOf(c.area) };
    out.cores.push(rec);
    if (rec.band !== "1-2") { coreArea.push(c.area); coreDia.push(d); }
  }
  // 分档
  for (const [name] of BANDS) {
    const sub = out.cores.filter((c) => c.band === name);
    out.byBand[name] = { ...bandStat(sub.map((c) => c.d)), medElong: r2(med(sub.map((c) => c.elong))), cores: sub };
  }
  // extent 分档（对照：腐蚀前这同一批东西连成了几块）
  for (const [name] of BANDS) {
    const sub = extComps.filter((c) => bandOf(c.extentArea) === name);
    out.byBandExtent[name] = { n: sub.length, medArea: r2(med(sub.map((c) => c.extentArea))) };
  }
  // 颜色聚类（CIE76）
  const reps = [];
  for (const c of out.cores) {
    let best = null, bd = 1e9;
    for (const g of reps) { const d = de76(c.lab, g.lab); if (d < bd) { bd = d; best = g; } }
    if (best && bd <= DE76_SAME) { best.members.push(c); best.maxDE = Math.max(best.maxDE, bd); }
    else reps.push({ lab: c.lab, rgb: c.rgb, hue: c.hue, members: [c], maxDE: 0 });
  }
  reps.sort((a, b) => b.members.length - a.members.length);
  out.colorFamilies = reps.slice(0, 8).map((g, i) => ({
    n: g.members.length, rgb: g.rgb.map((q) => +q.toFixed(0)), lab: g.lab.map((q) => +q.toFixed(1)), hue: g.hue,
    satMed: r2(med(g.members.map((c) => c.sat))), VMed: r2(med(g.members.map((c) => c.val))),
    dToPrev: i ? r2(de76(g.lab, reps[i - 1].lab)) : null, maxDEwithin: r2(g.maxDE),
    bandMix: BANDS.reduce((o, [nm]) => (o[nm] = g.members.filter((c) => c.band === nm).length, o), {}),
  }));
  // 大小梯度
  const md = BANDS.map(([n]) => out.byBand[n].medD).filter((x) => x != null);
  out.sizeGradient = { medDiaByBand: BANDS.map(([n]) => out.byBand[n].medD), ratioBetweenBands: md.length > 1 ? r2(md[md.length - 1] / md[0]) : null };
  return out;
}

/** 逐帧跟踪：把 prev 的 core 配到 cur 的 core（质心最近邻 + 门限）。 */
function track(prev, cur, gate) {
  if (!prev || !cur) return null;
  const used = new Set();
  const pairs = [];
  for (const a of prev.cores) {
    let best = null, bd = 1e9;
    for (const b of cur.cores) {
      if (used.has(b)) continue;
      const d = Math.hypot(a.cx - b.cx, a.cy - b.cy);
      if (d < bd) { bd = d; best = b; }
    }
    if (best && bd <= gate) { used.add(best); pairs.push({ from: a, to: best, dist: bd, areaRatio: best.area / a.area }); }
  }
  const byBand = {};
  for (const [name] of BANDS) {
    const sub = pairs.filter((p) => p.from.band === name);
    const prevN = prev.cores.filter((c) => c.band === name).length;
    byBand[name] = { pairs: sub.length, prevCount: prevN, matchRate: prevN ? r3(sub.length / prevN) : null, medDispPx: r2(med(sub.map((p) => p.dist))), medAreaRatio: r2(med(sub.map((p) => p.areaRatio))) };
  }
  return { gate, totalPairs: pairs.length, prevTotal: prev.cores.length, matchRate: r3(pairs.length / Math.max(1, prev.cores.length)), byBand };
}

// ---------------------------------------------------------------- 地板参照（固定环带）
function floorRing(base, cx, cy) {
  const v = [];
  for (let y = Math.max(0, Math.round(cy - FLOOR_R1)); y < Math.min(base.h, Math.round(cy + FLOOR_R1)); y++) {
    for (let x = 0; x < base.w; x++) {
      const rr = Math.hypot(x - cx, (y - cy) / FLOOR_SQUASH);
      if (rr < FLOOR_R0 || rr > FLOOR_R1) continue;
      const o = (y * base.w + x) * base.ch;
      const [hh, ss, vv] = rgb2hsv(base.data[o], base.data[o + 1], base.data[o + 2]);
      if (hh >= 165 && hh <= 262 && vv >= 0.7) v.push(vv);   // 只取浅蓝跑道地砖
    }
  }
  return { r0: FLOOR_R0, r1: FLOOR_R1, squash: FLOOR_SQUASH, n: v.length, VMed: r3(med(v)) };
}

// ---------------------------------------------------------------- 主流程
async function once(V) {
  const [VW, VH, DSF] = V;
  const s = await openSession(URL);
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: DSF, mobile: false }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
    await sleep(700);
    const ev = async (expr, tries = 3) => {
      for (let k = 0; k < tries; k++) {
        try { return await s.evalJson(expr); } catch (e) {
          const m = String(e && e.message || e);
          if (!/__bh is not defined|Cannot read|page gone|WebSocket|target/i.test(m) || k === tries - 1) throw e;
          await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000).catch(() => {});
          await sleep(500);
        }
      }
      return null;
    };
    const SC = SCENARIOS[SCEN] || SCENARIOS.lvl20;
    await ev(`__bh.startLevel(${SC.level})`);
    if (SC.power) await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { power: ${SC.power}, multi: 6 }); return 1; })()`);
    else await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { multi: 6 }); return 1; })()`);
    await ev("__bh.setSpeed(1)");
    await ev(`__bh.forceWave(${SC.wave})`);
    await sleep(1400);
    if (HIDE_NUM) await ev(`(() => { const c = __bh.ctx; setInterval(() => { for (const o of c.objects.values()) if (o.tags && o.tags.indexOf("num") >= 0) o.visible = false; }, 16); return 1; })()`);
    // screenShake / cameraPunch 掐掉：探针与截图之间相机会晃，差分里会出现几千像素的「谜之连通块」（R4 纪律 5）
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
              // R5 §1.2 坑 B：冻结后必须掐拖尾，否则 alpha 池被灌满、命中自己的粒子被挤掉
              if (window.__fx && window.__fx.trail) window.__fx.trail = () => {};
            }, 10);
          }
        }
        ${NOFLASH ? 'if (n === "flash" && p && p.target) return undefined;' : ""}
        return orig(n, p);
      };
      return 1;
    })()`);

    for (let g = 0; g < 3000; g++) {
      const st = await ev("(() => { const s = __bh.state(); return { phase: s.phase, combo: s.combo, kills: s.kills }; })()");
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
    // 接触点投影到 ROI 内的**图上像素**（dcf=2 时要换算：clip 是 CSS px，PNG 是它的两倍，R5 §1.2 坑 C）
    const qq = await ev(`(() => { const cp = window.__hit.cp; const s = __bh.worldToScreen({x:cp.x,y:cp.y,z:cp.z}); return {u:s.u, v:s.v, w:innerWidth, h:innerHeight}; })()`);
    await sleep(300);   // 让浏览器把 svg 贴图上墨、让冻结稳定

    const shots = [];
    let prev = 0;
    for (const a of AGES) {
      const d = +(a - prev).toFixed(4);
      if (d > 0) await ev(`(() => { for (let i=0;i<${Math.round(d / 0.004)};i++) window.__fx.step(0.004); return 1; })()`);
      prev = a;
      const nm = `a${String(Math.round(a * 1000)).padStart(3, "0")}.png`;
      const f = resolve(OUT, nm);
      await s.grab(f, clip);
      const dump = await ev("(() => (window.__fx && __fx.dump) ? __fx.dump() : null)()").catch(() => null);
      // **在页面里**做投影：board.js 的 project 不是 Node 侧能拿到的，只能借 __bh.worldToScreen。
      // 每米多少像素用「同一点 +1m 的 u 差 × 屏宽」现算（R4 §3.3 已验证 board.js 投影与渲染同源）。
      const proj = await ev(`(() => {
        const d = __fx && __fx.dump ? __fx.dump() : null;
        if (!d || !d.particles) return [];
        const W = innerWidth, H = innerHeight;
        return d.particles.map((p) => {
          const s = __bh.worldToScreen({ x: p.x, y: p.y, z: p.z });
          const s2 = __bh.worldToScreen({ x: p.x + 1, y: p.y, z: p.z });
          return { pop: p.pop, u: s.u, v: s.v, W, H, pxPerM: Math.abs(s2.u - s.u) * W, size: p.size, age: p.age, uLife: p.u, add: p.add, stretch: p.stretch };
        });
      })()`).catch(() => null);
      shots.push({ age: a, name: nm, rel: rel(f), buf: readFileSync(f), dump, proj });
    }
    const errs = await ev("__bh.errors()");
    const state = await ev("(() => { const g = __bh.state(); return { combo: g.combo, kills: g.kills, dmg: g.dmg, coins: g.coins, phase: g.phase }; })()");
    return { shots, pre: readFileSync(fPre), clip, target: tgt, errs, state, scen: SC, viewport: [VW, VH], contact: st.cp, contactCss: [Math.round(qq.u * qq.w) - clip.x, Math.round(qq.v * qq.h) - clip.y] };
  } finally { await s.close().catch(() => {}); }
}

// ---------------------------------------------------------------- 盘上真值 → 屏幕 → 可辨性
/**
 * `proj` 是页面里算好的每颗粒子屏幕投影（board.js 真投影 + 每米多少像素）。
 * 对每一颗，采样它在 ROI 里的**局部对比度分数**（top-hat 的 ΔE76），
 * 于是「盘上有 N 颗火花，其中几颗在屏上真的和背景分得开」有了答案。
 * 这正是像素口径数不出、而必须借真值才能回答的那一半（R5 §4.2 的欠账）。
 */
function groundTruth(proj, scores, k, clip) {
  if (!proj?.length) return null;
  const { score, dnew, w, h } = scores;
  const per = {};
  for (const p of proj) {
    const x = Math.round((p.u * p.W - clip.x) * k), y = Math.round((p.v * p.H - clip.y) * k);
    const dPx = p.size * p.pxPerM * k;               // 该颗在图上的等效直径（图上像素）
    const e = per[p.pop] ||= { n: 0, inRoi: 0, visible: 0, veryVisible: 0, medDiaPx: [], medScore: [], outside: 0, buried: 0 };
    e.n++;
    if (x < 0 || y < 0 || x >= w || y >= h) { e.outside++; continue; }
    e.inRoi++;
    // 取 3×3 邻域内的最大分数（粒子中心可能落在掩膜边缘外一两像素）
    let best = -1, bestD = -1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const i = yy * w + xx;
      if (score[i] > best) { best = score[i]; bestD = dnew[i]; }
    }
    e.medDiaPx.push(dPx); e.medScore.push(best);
    if (best >= TOPHAT_DE && bestD >= TOPHAT_DIFF_DE) e.visible++;
    if (best >= TOPHAT_DE * 2) e.veryVisible++;
    if (best < TOPHAT_DE) e.buried++;
  }
  for (const e of Object.values(per)) {
    e.medDiaPx = r2(med(e.medDiaPx)); e.medScore = r2(med(e.medScore));
    e.visibleRate = e.inRoi ? r3(e.visible / e.inRoi) : null;
  }
  const tot = Object.values(per).reduce((a, e) => ({ n: a.n + e.n, inRoi: a.inRoi + e.inRoi, visible: a.visible + e.visible, buried: a.buried + e.buried }), { n: 0, inRoi: 0, visible: 0, buried: 0 });
  tot.visibleRate = tot.inRoi ? r3(tot.visible / tot.inRoi) : null;
  // **把真值粒子映射到与像素口径同一组面积档**，于是「数出来的块数 ÷ 该档真正可辨的粒子数」
  // 就是这个口径的**回收率**（= 1 - 低估）。没有这一步，像素数就只是一个孤立的数。
  // 面积档（3-11 / 12-39 / ≥40 px²）↔ 等效直径：d = 2√(A/π) ⇒ 1.95-3.74 / 3.91-7.05 / ≥7.14 px
  const byBand = {};
  for (const [name] of BANDS) byBand[name] = { live: 0, visible: 0, visibleRate: null };
  for (const p of proj) {
    const x = Math.round((p.u * p.W - clip.x) * k), y = Math.round((p.v * p.H - clip.y) * k);
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const dPx = p.size * p.pxPerM * k;
    const area = Math.PI * (dPx / 2) ** 2;
    const band = bandOf(Math.round(area));
    if (!byBand[band]) continue;
    byBand[band].live++;
    let best = -1, bestD = -1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const i = yy * w + xx;
      if (score[i] > best) { best = score[i]; bestD = dnew[i]; }
    }
    if (best >= TOPHAT_DE && bestD >= TOPHAT_DIFF_DE) byBand[band].visible++;
  }
  for (const b of Object.values(byBand)) b.visibleRate = b.live ? r3(b.visible / b.live) : null;
  return {
    per, total: tot, byBand,
    note: "visible = 该颗粒子中心的 3×3 邻域最大 top-hat ΔE76 ≥ 阈值 且 与基线同位置 ΔE76 ≥ 阈值；buried = 落在冲击核/暗池/环底下、局部对比度不足。byBand 用与像素口径同一组**面积**档（把 d 换算成 π(d/2)²）。",
  };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const views = [];
  let anyBad = false;
  for (const V of VIEWS) {
    const key = `${V[0]}x${V[1]}x${V[2]}`;
    let run = null, lastErr = "";
    for (let a = 1; a <= 5; a++) {
      try { run = await once(V); break; }
      catch (e) { lastErr = String(e && e.message || e); console.error(`[count:${key}] attempt ${a}: ${lastErr.slice(0, 220)}`); await sleep(1200); }
    }
    if (!run) { console.error(`[count:${key}] FATAL ${lastErr}`); anyBad = true; continue; }
    const base = decodePng(run.pre);
    const k = base.w / run.clip.width;                 // dsf=2 时截图是 clip 的两倍（R5 §1.2 坑 C）
    const cc = run.contactCss.map((q) => Math.round(q * k));
    const baseImg = base;

    const frames = [];
    let prevMain = null, prevDiff = null;
    for (const sh of run.shots) {
      const img = decodePng(sh.buf);
      const top = {}, dif = {};
      for (const e of ERODE) top["E" + e] = analyse(img, baseImg, cc[0], cc[1], e, "tophat");
      for (const e of ERODE) dif["E" + e] = analyse(img, baseImg, cc[0], cc[1], e, "diff");
      const defE = ERODE.includes(2) ? 2 : ERODE[ERODE.length - 1];
      const main = top["E" + defE], mainD = dif["E" + defE];
      // **阈值灵敏度扫描**：同一帧只改 top-hat 的 ΔE76 阈值，看三档块数怎么动。
      // 这是把「口径最软的参数」的影响量化出来，而不是嘴上说一句「阈值敏感」。
      const deSweep = DE_SWEEP.map((de) => {
        const m = topHatMask(img, baseImg, TOPHAT_R, de, TOPHAT_DIFF_DE);
        const ero = erode(m, img.w, img.h, defE);
        const lab = labelComponents(ero, img.w, img.h);
        const comps = components(lab, img.w * img.h, img);
        const cnt = { "3-11": 0, "12-39": 0, "40+": 0 };
        for (const c of comps) { const b = bandOf(c.area); if (cnt[b] != null) cnt[b]++; }
        return { deTophat: de, maskPx: m.reduce((a, b) => a + b, 0), nCores: comps.length, ...cnt };
      });
      const strip = (b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, { ...v, cores: undefined }]));
      frames.push({
        age: sh.age, name: sh.name, rel: sh.rel, roiScale: +k.toFixed(3),
        // ★ 主口径：top-hat（可数粒子）
        caliber: "tophat(ΔE76 局部对比 + ΔE76 新画上去)",
        newPixels: main.rawPx, erodedPixels: main.eroPx,
        erodeSweep: ERODE.map((e) => ({ E: e, newPx: top["E" + e].rawPx, eroPx: top["E" + e].eroPx, nExtents: top["E" + e].nExtents, nCores: top["E" + e].nCores })),
        deSweep,
        bands: strip(main.byBand),
        bandsByExtentArea: main.byBandExtent,
        sizeGradient: main.sizeGradient,
        colorFamilies: main.colorFamilies,
        track: track(prevMain, main, TRACK_GATE),
        // ○ 对照口径：逐通道差（量冲击体的大结构，含冲击核/暗池/环）
        diffCaliber: {
          newPixels: mainD.rawPx, erodedPixels: mainD.eroPx,
          erodeSweep: ERODE.map((e) => ({ E: e, newPx: dif["E" + e].rawPx, eroPx: dif["E" + e].eroPx, nExtents: dif["E" + e].nExtents, nCores: dif["E" + e].nCores })),
          bands: strip(mainD.byBand), bandsByExtentArea: mainD.byBandExtent,
          sizeGradient: mainD.sizeGradient, colorFamilies: mainD.colorFamilies,
          track: track(prevDiff, mainD, TRACK_GATE),
        },
        dump: sh.dump,
        groundTruth: groundTruth(sh.proj, topHatScores(img, baseImg, TOPHAT_R), k, run.clip),
        analysis: { top, dif },
      });
      prevMain = main; prevDiff = mainD;
    }
    const res = {
      tag: TAG, view: key, viewport: run.viewport, scen: run.scen, hideNum: HIDE_NUM, noflash: NOFLASH,
      clip: run.clip, target: run.target, contact: run.contact, contactCss: run.contactCss, contactLocal: cc, roiScale: +k.toFixed(3),
      floorRing: floorRing(baseImg, cc[0], cc[1]),
      calib: {
        primary: "tophat", tophat: { R: TOPHAT_R, deScore: TOPHAT_DE, deNewPixels: TOPHAT_DIFF_DE, deSweep: DE_SWEEP },
        control: "diff", diffThr: DIFF_THR, erodeDefault: 2, erodeSweep: ERODE, de76SameFamily: DE76_SAME,
        trackGatePx: TRACK_GATE, ages: AGES, bandsPx: BANDS.map(([n, lo, hi]) => ({ n, lo, hi })),
        frameSource: "1x 真实对局 + 命中即冻（绝不用慢放；慢放会把球拖尾灌满 alpha 池、挤掉命中自己的粒子，见 R5 §1.2）",
        adhesion: "前景掩膜上做 E 轮 4 邻域腐蚀，在腐蚀后掩膜上做 8 邻接连通块；分档用 core 面积",
        knownBias: [
          "E=2 在高密度拖尾链上**低估**（相邻粒子 gap<2px 时整条链并成一个 core）；E=0 则**高估并粘成大连通块**。本工具三档都报。",
          "core 面积 <3px 的粒子被 3-11px 档下界排除 → 偏小的粒子系统性漏计。",
          "同一拍里球的拖尾也在 ROI 内，与命中特效用同一套口径，像素侧**分不开**；靠 fx.dump().pops 的真值量化这个偏差。",
          "top-hat 的 R=5/ΔE≥8 是本轮选的：R 太小会把一颗粒子的自身梯度切碎成几块，R 太大又会连背景一起兜进来。"
            + "**这是本口径最软的一个参数**，三画幅一致取同一组值，换值需重跑。",
          "速度靠逐帧最近邻配对，门限 14px；配对率低的档其速度数不可信（每帧都报 matchRate）。",
          "峰值帧是「四档年龄里新像素最多的那一档」，不是目视挑的；同一档的四张图都留在 count/<tag>/ 里。",
        ],
      },
      stateAtHit: run.state,
      frames,
      consoleErrors: run.errs.length, errorList: run.errs.slice(0, 5),
    };
    writeFileSync(resolve(OUT, `count-${key}.json`), JSON.stringify(res, null, 2));
    // 掩膜可视化（洋红=该口径选中的像素）——给人眼复核「数出来的那几团是不是真的那几团」
    for (const sh of run.shots) {
      const img = decodePng(sh.buf);
      const m = topHatMask(img, baseImg, TOPHAT_R, TOPHAT_DE, TOPHAT_DIFF_DE);
      const rgb = new Uint8Array(img.w * img.h * 3);
      for (let i = 0; i < img.w * img.h; i++) {
        const o = i * img.ch, g = (img.data[o] * 0.3 + img.data[o + 1] * 0.5 + img.data[o + 2] * 0.2) * 0.35;
        rgb[i * 3] = m[i] ? 255 : g; rgb[i * 3 + 1] = m[i] ? 0 : g; rgb[i * 3 + 2] = m[i] ? 255 : g;
      }
      writeFileSync(resolve(OUT, `mask-${key}-${sh.name}`), encodePng(img.w, img.h, rgb));
    }
    if (res.consoleErrors) anyBad = true;
    console.log(`\n[count:${TAG}] ===== ${key} ===== clip=${JSON.stringify(run.clip)} roiScale=${k} 地板环带V=${res.floorRing.VMed}(n=${res.floorRing.n})`);
    for (const f of frames) {
      console.log(` age=${(f.age * 1000).toFixed(0)}ms [tophat] 前=${f.newPixels} 核=${f.erodedPixels} | ` +
        `${BANDS.map(([n]) => `${n}:${f.bands[n].n}(d中位${f.bands[n].medD})`).join(" ")} | 直径比=${f.sizeGradient.ratioBetweenBands} | ` +
        `跟踪 ${f.track?.totalPairs ?? "-"}/${f.track?.prevTotal ?? "-"} 率${f.track?.matchRate ?? "-"} | 色族${f.colorFamilies.length} 最大${f.colorFamilies[0]?.n}`);
      console.log(`        [diff对照] 前=${f.diffCaliber.newPixels} 核=${f.diffCaliber.erodedPixels} | ` +
        `${BANDS.map(([n]) => `${n}:${f.diffCaliber.bands[n].n}(d中位${f.diffCaliber.bands[n].medD})`).join(" ")} | 直径比=${f.diffCaliber.sizeGradient.ratioBetweenBands}`);
      console.log(`        腐蚀扫描 ${f.erodeSweep.map((s) => `E${s.E}:前景${s.newPx}/核${s.eroPx}/块${s.nCores}`).join("  ")}` +
        ` | ΔE扫描 ${f.deSweep.map((s) => `ΔE${s.deTophat}:${s["3-11"]}/${s["12-39"]}/${s["40+"]}`).join(" ")}` +
        ` | extent分档 ${BANDS.map(([n]) => `${n}:${f.bandsByExtentArea[n].n}`).join(" ")}` +
        ` | fx真值 总粒子=${f.dump?.popTotal ?? "-"} pops=${f.dump ? Object.entries(f.dump.pops).map(([k2, v]) => `${k2}:${v.n}`).join(",") : "-"}`);
      const gt = f.groundTruth;
      console.log(`        [真值·可辨性] ROI内${gt?.total.inRoi ?? "-"}/${gt?.total.n ?? "-"} 可辨${gt?.total.visible ?? "-"} (率${gt?.total.visibleRate ?? "-"}) 被埋${gt?.total.buried ?? "-"}` +
        (gt ? ` | ${Object.entries(gt.per).map(([k2, v]) => `${k2}:${v.visible}/${v.inRoi}(d中位${v.medDiaPx}px)`).join(" ")}` : ""));
      if (gt) console.log(`        [回收率=像素块数/该档可辨粒子数] ${BANDS.map(([n]) => `${n}:${f.bands[n].n}/${gt.byBand[n].visible}(真值在档${gt.byBand[n].live} 可辨率${gt.byBand[n].visibleRate})`).join("  ")}`);
    }
    console.log(` errors=${run.errs.length}`);
    views.push(res);
  }
  writeFileSync(resolve(HERE, "count", `count-${TAG}.json`), JSON.stringify({ tag: TAG, views }, null, 2));
  console.log(`[count] -> ${rel(resolve(HERE, "count", `count-${TAG}.json`))}`);
  process.exit(anyBad ? 1 : 0);
}
main().catch((e) => { console.error("[count] FATAL:", String(e && e.stack || e).slice(0, 1600)); process.exit(2); });
