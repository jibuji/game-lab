#!/usr/bin/env node
// 诊断：整帧 ROI heat 恒为 0（而同一物理区域的特写 ROI heat 正常）——定位热像素到底在哪。
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, statsIn, heatCentroid } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const f = process.argv[2];
const buf = readFileSync(resolve(ROOT, f));
const img = decodePng(buf);
console.log(`${f}  ${img.w}x${img.h} ch=${img.ch}`);

// 1) 整幅热像素质心（不设 ROI）
console.log("whole-image centroid:", JSON.stringify(heatCentroid(img, { x: 0, y: 0, w: img.w, h: img.h })));

// 2) 候选框
const A = JSON.parse(readFileSync(resolve(HERE, "passA/raw.json"), "utf8"));
const B = JSON.parse(readFileSync(resolve(HERE, "passB/raw.json"), "utf8"));
const cands = [];
if (f.includes("passA")) cands.push(["A contactPx", A.contactPx], ["A baselineAimPx", A.baselineAimPx]);
if (f.includes("passB")) cands.push(["B contactPx", B.contactPx], ["B baselineAimPx", B.baselineAimPx]);
for (const [label, p] of cands) {
  const roi = { x: Math.max(0, Math.min(img.w - 170, p[0] - 85)), y: Math.max(0, Math.min(img.h - 130, p[1] - 65)), w: 170, h: 130 };
  console.log(`${label} (${p}) roi=${JSON.stringify(roi)} ->`, JSON.stringify(statsIn(img, roi)), JSON.stringify(heatCentroid(img, roi)));
}
// 3) 沿 contactPx 上下左右扫，找热像素最密的 170x130 框
let best = -1, bx = 0, by = 0;
for (let y = 0; y + 130 <= img.h; y += 10) for (let x = 0; x + 170 <= img.w; x += 10) {
  const s = statsIn(img, { x, y, w: 170, h: 130 }).heat;
  if (s > best) { best = s; bx = x; by = y; }
}
console.log(`densest 170x130 box on full frame: (${bx},${by}) heat=${best}`);
// 4) 缩略图：把整幅按 16x16 分块统计热像素，肉眼定位热区在哪
const BX = 16, BY = 16, cw = Math.ceil(img.w / BX), chh = Math.ceil(img.h / BY);
const grid = [];
for (let gy = 0; gy < BY; gy++) { const row = []; for (let gx = 0; gx < BX; gx++) row.push(statsIn(img, { x: gx * cw, y: gy * chh, w: cw, h: chh }).heat); grid.push(row); }
console.log("heat grid (16x16 blocks, cell " + cw + "x" + chh + "):");
for (const row of grid) console.log("  " + row.map((v) => String(v).padStart(7)).join(""));
