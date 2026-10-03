#!/usr/bin/env node
// P1-R4 · 枪卡美术图里「画出来的枪管」在卡内是不是竖直的？
//
// 背景：P1-R4 要裁决 critic 的「枪管与瞄准线反向 1.33°」与 P1-R3 自测的「枪卡轴 vs 虚线轴 Δ0.03°」
// 这两个冲突数据。渲染层矩阵已经证明**卡轴**与**虚线轴**同向同角（Δ0.017°），但屏幕上量到的
// 「画出来的枪管尖」与线差 0.88°。差的这一份只能来自**美术图里枪管与卡片竖轴不平行**。
// 本工具把美术图逐行的 alpha 占据中心打出来，直接量卡内的倾角。
//
// 用法：node docs/shots/p1-r4/_tools/gunaxis.mjs
import { readPng } from "./png.mjs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ART = resolve(HERE, "../../../../local/public/cdn/value.e612f29bc6f7a7612bb957e1c5e024f530815cce6c3c0900a19f74fe6d2a7959.png");
const A_MIN = +(process.argv[2] || 32);
const img = readPng(ART);
const { w, h } = img;

const rows = [];
for (let y = 0; y < h; y++) {
  let n = 0, lo = -1, hi = -1, sum = 0, sumA = 0;
  for (let x = 0; x < w; x++) {
    const a = img.data[(y * w + x) * 4 + 3];
    if (a >= A_MIN) { n++; sum += x; sumA += x * a; if (lo < 0) lo = x; hi = x; }
  }
  rows.push({ y, n, lo, hi, cx: n ? sum / n : null, acx: sumA ? sumA / rows._a : null });
}
const fit = (pts) => {
  const n = pts.length; if (n < 2) return null;
  let sy = 0, sx = 0, syy = 0, syx = 0;
  for (const p of pts) { sy += p[0]; sx += p[1]; syy += p[0] * p[0]; syx += p[0] * p[1]; }
  const k = (n * syx - sy * sx) / (n * syy - sy * sy), c = (sx - k * sy) / n;
  let e = 0; for (const p of pts) { const d = p[1] - (k * p[0] + c); e += d * d; }
  return { dxdy: +k.toFixed(5), deg: +(Math.atan(k) * 180 / Math.PI).toFixed(3), rms: +Math.sqrt(e / n).toFixed(2), n, xAt0: +c.toFixed(2) };
};
// 顶部 60 个有像素的行 = 枪管尖到机匣
const occ = rows.filter((r) => r.n > 0);
const top60 = occ.slice(0, 60);
console.log(`art ${w}x${h}  firstPaintedRow=${occ[0].y}  lastPaintedRow=${occ[occ.length - 1].y}`);
console.log("y / n / lo / hi / cx（顶部 60 个有像素的行）");
for (const r of top60) console.log(`  y=${String(r.y).padStart(4)} n=${String(r.n).padStart(3)} lo=${String(r.lo).padStart(3)} hi=${String(r.hi).padStart(3)} cx=${r.cx.toFixed(2)}`);
console.log("\n卡内倾角拟合（dx/dy，向下为正 y）：");
console.log("  前 18 行       :", JSON.stringify(fit(top60.slice(0, 18).map((r) => [r.y, r.cx]))));
console.log("  前 30 行       :", JSON.stringify(fit(top60.slice(0, 30).map((r) => [r.y, r.cx]))));
console.log("  前 60 行       :", JSON.stringify(fit(top60.map((r) => [r.y, r.cx]))));
// 屏幕上「可见枪管」对应的 art 行：枪管在屏上宽 ~9px，而整根枪管宽 ~34 art px -> 可见的是中段
const mid = top60.filter((r) => r.n >= 20 && r.n <= 40);
console.log("  中段(n 20..40)  :", JSON.stringify(fit(mid.map((r) => [r.y, r.cx]))));
