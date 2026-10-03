#!/usr/bin/env node
// P4-R9 · 「环的 ΔV_out 到底退化了没有」的**判决性对照**。
//
// 为什么要单独一个工具：`_ring.mjs` 的 ΔV_out 是从**全开帧**上量的，而全开帧里
// `shock:mesh`（renderOrder 0）**上面**还压着 SPARK 的 `ring` 粒子（Points，renderOrder 2）。
// 收窄 tile 7 的软晕把这个粒子的铺开面积从 ~4400px 砍到 ~1450px，
// 于是**全开帧里环带上的读数会变** —— 但那是「粒子洗掉了什么」的读数，不是环自己的读数。
//
// 本工具改从 **`shock:mesh` 隔离帧**上量（`iso.set(['shock:mesh'])` 那一帧里 fx 粒子一层都不画，
// 所以那一帧只有环自己 + 场景），并对 before/after 做**同画幅、同实测环龄**的逐条对照 + 逐像素差。
// 若这两项都对得上 ⇒ ΔV_out 的变化**不可能**来自 `shock:mesh` 本身。
//
// 用法：node docs/shots/p4-r9/_bandcmp.mjs <beforeTag> <afterTag> [viewKey]
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const A_TAG = process.argv[2] || "before2";
const B_TAG = process.argv[3] || "after";
const VIEWS = process.argv[4] ? [process.argv[4]] : ["2208x968x1", "2241x1115x1", "390x844x2"];
const MASK_DE = 6, RINNER_MESH = 0.86;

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
const r3 = (x) => (x == null ? null : +x.toFixed(3));
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

function maskOf(img, noneImg, th) {
  const A = [], B = [];
  for (let i = 0; i < img.w * img.h; i++) {
    const o = i * img.ch;
    A.push(rgb2lab(img.data[o], img.data[o + 1], img.data[o + 2]));
    B.push(rgb2lab(noneImg.data[o], noneImg.data[o + 1], noneImg.data[o + 2]));
  }
  const m = new Uint8Array(img.w * img.h);
  let n = 0;
  for (let i = 0; i < m.length; i++) if (de76(A[i], B[i]) >= th) { m[i] = 1; n++; }
  return { m, n };
}
function geom(mask, w, h, cx, cy) {
  const m = mask.m; let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1, px = 0;
  for (let y = 0; y < h; y++) {
    let rmin = 1e9, rmax = -1, c = 0;
    for (let x = 0; x < w; x++) if (m[y * w + x]) { c++; if (x < rmin) rmin = x; if (x > rmax) rmax = x; }
    if (c) { px += c; if (rmin < minX) minX = rmin; if (rmax > maxX) maxX = rmax; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  if (!px) return null;
  const aOut = (maxX - minX) / 2, aVert = (maxY - minY) / 2;
  return { aOut, aIn: aOut * RINNER_MESH, q: aOut ? aVert / aOut : 1, maskPx: px };
}
/**
 * 三条带的统计。
 *
 * ⚠ **环带只统计「环自己画上去的像素」**（shock:mesh 隔离帧的掩膜 ∩ 环带窗口），
 * 不是整个环带窗口的像素。第一版取整个窗口的中位，结果是**测量假象**：
 * 环带窗口面积 π(aOut²−aIn²) 里，亮环本身只占约 8~10%，中位数被暗池（`shock:scorch`，
 * #0d1a2b α0.95，renderOrder 1.6，**画在环(renderOrder 0)之上**）主导。
 * 改前 SPARK 的 `ring` 粒子（renderOrder 2）把整个环带窗口刷成亮琥珀 ⇒ 中位=亮；
 * 改后它缩成细环 ⇒ 中位=暗池。**那是粒子走了，不是环暗了。**
 * 掩膜来自隔离帧，所以「环画了哪些像素」这一项与改前改后无关（§「隔离帧」列已证逐位相同）。
 * 内侧/外侧参照取对应窗口里**非掩膜**的像素。
 */
function bands(img, cx, cy, g, mask) {
  const { w, h, ch, data } = img; const q = g.q || 1;
  const band = [], inA = [], outA = [];
  const at = (x, y) => { const o = (y * w + x) * ch; return [data[o], data[o + 1], data[o + 2]]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const rr = Math.hypot(x - cx, (y - cy) / q); if (rr < 1) continue;
    const p = at(x, y);
    const v = rgb2hsv(p[0], p[1], p[2])[2];
    const useMask = !!mask;
    const m = useMask ? mask[y * w + x] : 0;   // 没传掩膜（隔离帧自身）⇒ 三条带都收
    if (rr >= g.aIn && rr <= g.aOut) { if (!useMask || m) band.push([v, p]); }
    else if (rr >= g.aIn - 12 && rr < g.aIn - 3) { if (!useMask || !m) inA.push([v, p]); }
    else if (rr > g.aOut + 3 && rr <= g.aOut + 14) { if (!useMask || !m) outA.push([v, p]); }
  }
  const mv = (a) => a.length ? med(a.map((t) => t[0])) : null;
  const mr = (a) => a.length ? Math.round(med(a.map((t) => t[1][0]))) : null;
  const mg = (a) => a.length ? Math.round(med(a.map((t) => t[1][1]))) : null;
  const mb = (a) => a.length ? Math.round(med(a.map((t) => t[1][2]))) : null;
  const b = mv(band), i = mv(inA), o2 = mv(outA);
  const dE = (A, B) => (mr(A) == null || mr(B) == null) ? null : r3(de76(rgb2lab(mr(A), mg(A), mb(A)), rgb2lab(mr(B), mg(B), mb(B))));
  return {
    bandV: r3(b), innerV: r3(i), outerV: r3(o2), n: [band.length, inA.length, outA.length],
    dV_in: b != null && i != null ? r3(b - i) : null,
    dV_out: b != null && o2 != null ? r3(b - o2) : null,
    // R7 §3.1 的争点：「替换式环压在亮跑道上 ΔV 会为负，可读性要看 ΔE 不是 ΔV」。
    bandRGB: [mr(band), mg(band), mb(band)], outerRGB: [mr(outA), mg(outA), mb(outA)], innerRGB: [mr(inA), mg(inA), mb(inA)],
    dE_out: dE(band, outA), dE_in: dE(band, inA),
  };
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

const out = { note: "ΔV_out 在 **shock:mesh 隔离帧** 上量（该帧里 fx 粒子一层都不画）。同画幅、同实测环龄逐条对照。", a: A_TAG, b: B_TAG, views: {} };
let bad = 0;
for (const v of VIEWS) {
  const A = resolve(HERE, "ring", A_TAG, v, `ring-${v}.json`);
  const B = resolve(HERE, "ring", B_TAG, v, `ring-${v}.json`);
  if (!existsSync(A) || !existsSync(B)) { console.error(`[bandcmp] skip ${v}: missing json`); bad++; continue; }
  const ja = JSON.parse(readFileSync(A, "utf8")), jb = JSON.parse(readFileSync(B, "utf8"));
  const k = ja.roiScale;
  const cc = ja.contactCss.map((q) => Math.round(q * k));
  const dirA = resolve(HERE, "ring", A_TAG, v), dirB = resolve(HERE, "ring", B_TAG, v);
  const byAgeB = new Map(jb.frames.map((f) => [Math.round(f.ringAge * 1000), f]));
  const rows = [];
  for (const fa of ja.frames) {
    const ageMs = Math.round(fa.ringAge * 1000);
    const fb = byAgeB.get(ageMs);
    if (!fb) continue;
    const f = (dir, tag, nm) => {
      const m = resolve(dir, nm);
      return existsSync(m) ? decodePng(readFileSync(m)) : null;
    };
    // 文件名由 ageLabel 推（_ring.mjs 的结果 JSON 里没有保留 nm 字段）
    const nmOf = (fr) => String(Math.round((fr.ageLabel ?? 0) * 1000)).padStart(3, "0");
    const mA = f(dirA, A_TAG, `mesh-${nmOf(fa)}.png`), nA = f(dirA, A_TAG, `none-${nmOf(fa)}.png`);
    const mB = f(dirB, B_TAG, `mesh-${nmOf(fb)}.png`), nB = f(dirB, B_TAG, `none-${nmOf(fb)}.png`);
    if (!mA || !mB || !nA || !nB) continue;
    const maskA = maskOf(mA, nA, MASK_DE), maskB = maskOf(mB, nB, MASK_DE);
    const gA = geom(maskA, mA.w, mA.h, cc[0], cc[1]);
    const gB = geom(maskB, mB.w, mB.h, cc[0], cc[1]);
    if (!gA || !gB) { rows.push({ ageMs, skipped: "no mesh mask" }); continue; }
    const bA = bands(mA, cc[0], cc[1], gA), bB = bands(mB, cc[0], cc[1], gB);
    // 同一套几何、读**全开帧**（玩家真正看到的那一帧）—— 用来回答「环在改后还读不读得出来」。
    // 掩膜用**各自那一侧**的隔离帧：环画了哪些像素，在两侧已被下面那两列证明逐位相同。
    const oA = decodePng(readFileSync(resolve(dirA, `all-${nmOf(fa)}.png`)));
    const oB = decodePng(readFileSync(resolve(dirB, `all-${nmOf(fb)}.png`)));
    const openA = bands(oA, cc[0], cc[1], gA, maskA.m), openB = bands(oB, cc[0], cc[1], gB, maskB.m);
    const dPx = diffPx(mA, mB);
    const dNone = diffPx(nA, nB);
    rows.push({
      ageMs, meshScaleA: fa.meshScale, meshScaleB: fb.meshScale,
      meshOnlyA: { maskPx: gA.maskPx, aOut: r3(gA.aOut), q: r3(gA.q), ...bA },
      meshOnlyB: { maskPx: gB.maskPx, aOut: r3(gB.aOut), q: r3(gB.q), ...bB },
      allOpenA: openA, allOpenB: openB,
      delta: { bandV: r3((bB.bandV ?? 0) - (bA.bandV ?? 0)), dV_in: r3((bB.dV_in ?? 0) - (bA.dV_in ?? 0)), dV_out: r3((bB.dV_out ?? 0) - (bA.dV_out ?? 0)), maskPx: gB.maskPx - gA.maskPx },
      pixelDiffMeshFrames: { n: dPx.n, maxd: dPx.maxd },
      pixelDiffNoneFrames: { n: dNone.n, maxd: dNone.maxd },
      allOpen_dVout_A: fa.dV ? fa.dV.dV_out : null, allOpen_dVout_B: fb.dV ? fb.dV.dV_out : null,
    });
  }
  out.views[v] = { roiScale: k, contactImg: cc, rows };
  console.log(`\n[bandcmp] ===== ${v} =====  (ΔV_out 在 shock:mesh 隔离帧上量)`);
  console.log(` 环龄  |      shock:mesh 隔离帧      |  Δ  | 掩膜px A→B | 隔离帧差/none帧差 |  全开帧：带V A→B | ΔV_out A→B | ΔE_out A→B | 环带rgb A→B`);
  for (const r of rows) {
    if (r.skipped) { console.log(` ${String(r.ageMs).padStart(4)}ms | ${r.skipped}`); continue; }
    console.log(` ${String(r.ageMs).padStart(4)}ms | 带V ${String(r.meshOnlyA.bandV).padStart(5)} ΔV_out ${String(r.meshOnlyA.dV_out).padStart(6)} | ${String(r.delta.dV_out).padStart(5)} | ${String(r.meshOnlyA.maskPx).padStart(5)}→${String(r.meshOnlyB.maskPx).padEnd(5)} | ${String(r.pixelDiffMeshFrames.n).padStart(5)}/${String(r.pixelDiffNoneFrames.n).padEnd(5)} | ${String(r.allOpenA.bandV).padStart(5)}→${String(r.allOpenB.bandV).padEnd(5)} | ${String(r.allOpenA.dV_out).padStart(6)}→${String(r.allOpenB.dV_out).padEnd(6)} | ${String(r.allOpenA.dE_out).padStart(5)}→${String(r.allOpenB.dE_out).padEnd(5)} | ${JSON.stringify(r.allOpenA.bandRGB)}→${JSON.stringify(r.allOpenB.bandRGB)}`);
  }
}
console.log(`\n[bandcmp] done. views=${VIEWS.join(",")} skipped=${bad}`);
process.exit(bad ? 1 : 0);
