#!/usr/bin/env node
// 找平铺周期：把图降采样成粗网格，扫所有候选位移 (dx,dy)，找 block-MAD≈0 的那个。
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng } from "./_lib.mjs";
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const img = decodePng(readFileSync(resolve(ROOT, process.argv[2])));
const G = 32; // 粗网格 32x32 个采样点
const at = (x, y) => { const o = (y * img.w + x) * img.ch; return [img.data[o], img.data[o + 1], img.data[o + 2]]; };
const sample = (fx, fy) => at(Math.min(img.w - 1, Math.max(0, Math.round(fx))), Math.min(img.h - 1, Math.max(0, Math.round(fy))));
const res = [];
for (let dy = 1; dy < img.h; dy++) {
  for (let dx = 1; dx < img.w; dx++) {
    if (dx < 8 && dy < 8) continue;
    let sad = 0, n = 0;
    for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
      const x = Math.round((gx + 0.5) * img.w / G), y = Math.round((gy + 0.5) * img.h / G);
      if (x + dx >= img.w || y + dy >= img.h) continue;
      const a = at(x, y), b = at(x + dx, y + dy);
      sad += Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); n++;
    }
    if (n > 200) res.push({ dx, dy, mad: +(sad / n).toFixed(2) });
  }
}
res.sort((a, b) => a.mad - b.mad);
console.log(`${process.argv[2]}  ${img.w}x${img.h}`);
console.log("best 12 near-zero-shift matches (block MAD, 0 = identical):");
for (const r of res.slice(0, 12)) console.log(`   dx=${String(r.dx).padStart(5)} dy=${String(r.dy).padStart(5)}  mad=${r.mad}`);
