#!/usr/bin/env node
// 带坐标网格的放大裁剪：网格每 10 源像素一条淡线、每 50px 一条深线；再用彩色横线标出指定 y。
// 用来把「critic 说的 y=639 / 701 / 704」和「画面上到底哪块是枪管」对齐到同一张图上。
// 用法：node grid.mjs --file A.png --cx 1110 --cy 660 --cw 220 --ch 200 --scale 8 --marks 639:ff4040,671:40ff40,704:4040ff
import { resolve } from "node:path";
import { readPng } from "./png.mjs";
import { writePng } from "./pngw.mjs";
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const img = readPng(resolve(process.cwd(), arg("file")));
const cw = +arg("cw", 300), ch = +arg("ch", 260), S = +arg("scale", 6);
const ox = Math.round(+arg("cx", img.w / 2) - cw / 2), oy = Math.round(+arg("cy", img.h / 2) - ch / 2);
const W = cw * S, H = ch * S, buf = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const sx = ox + Math.floor(x / S), sy = oy + Math.floor(y / S), i = (y * W + x) * 4;
  if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) { buf[i] = 24; buf[i + 1] = 24; buf[i + 2] = 30; buf[i + 3] = 255; continue; }
  const j = (sy * img.w + sx) * 4; buf[i] = img.data[j]; buf[i + 1] = img.data[j + 1]; buf[i + 2] = img.data[j + 2]; buf[i + 3] = 255;
}
const put = (x, y, c, a = 1) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; buf[i] = buf[i] * (1 - a) + c[0] * a; buf[i + 1] = buf[i + 1] * (1 - a) + c[1] * a; buf[i + 2] = buf[i + 2] * (1 - a) + c[2] * a; };
for (let sy = oy; sy < oy + ch; sy++) for (let x = 0; x < W; x++) { const yy = (sy - oy) * S; const major = sy % 50 === 0, minor = sy % 10 === 0; if (!minor) continue; for (let k = 0; k < S; k++) put(x, yy + k, major ? [255, 90, 255] : [255, 0, 255], major ? 0.55 : 0.18); }
for (let sx = ox; sx < ox + cw; sx++) for (let y = 0; y < H; y++) { const xx = (sx - ox) * S; const major = sx % 50 === 0, minor = sx % 10 === 0; if (!minor) continue; for (let k = 0; k < S; k++) put(xx + k, y, major ? [255, 255, 90] : [0, 200, 255], major ? 0.55 : 0.18); }
for (const m of arg("marks", "").split(",").filter(Boolean)) {
  const [yv, c] = m.split(":"); const y = +yv; const col = [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  const yy = (y - oy) * S; if (yy < 0 || yy >= H) continue;
  for (let k = 0; k < S; k++) for (let x = 0; x < W; x++) put(x, yy + k, col, 0.95);
}
for (const m of arg("vmarks", "").split(",").filter(Boolean)) {
  const [xv, c] = m.split(":"); const x = +xv; const col = [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  const xx = (x - ox) * S; if (xx < 0 || xx >= W) continue;
  for (let k = 0; k < S; k++) for (let y = 0; y < H; y++) put(xx + k, y, col, 0.95);
}
const out = resolve(process.cwd(), arg("out", "grid.png"));
writePng(out, W, H, buf);
console.log(JSON.stringify({ out, w: W, h: H, ox, oy, scale: S, grid: "品红横线=源 y 每10px，深=每50px；青蓝竖线=源 x" }));
