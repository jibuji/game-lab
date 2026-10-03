#!/usr/bin/env node
// 对已落盘的整帧做「平铺检测」：象限逐像素相同度 + 四象限 heat。
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, statsIn } from "./_lib.mjs";
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
for (const f of process.argv.slice(2)) {
  const img = decodePng(readFileSync(resolve(ROOT, f)));
  const qw = img.w >> 1, qh = img.h >> 1;
  const cmp = (bx, by) => {
    let same = 0, n = 0;
    for (let y = 0; y < qh; y += 5) for (let x = 0; x < qw; x += 5) {
      const a = (y * img.w + x) * img.ch, b = ((by + y) * img.w + (bx + x)) * img.ch;
      if (img.data[a] === img.data[b] && img.data[a + 1] === img.data[b + 1] && img.data[a + 2] === img.data[b + 2]) same++;
      n++;
    }
    return +(same / n).toFixed(4);
  };
  const q = (x, y) => statsIn(img, { x, y, w: qw, h: qh }).heat;
  console.log(`${f}  ${img.w}x${img.h}  TL≡TR:${cmp(qw, 0)}  TL≡BL:${cmp(0, qh)}  TR≡BR:${cmp(qw, qh)}   heat TL=${q(0, 0)} TR=${q(qw, 0)} BL=${q(0, qh)} BR=${q(qw, qh)}`);
}
