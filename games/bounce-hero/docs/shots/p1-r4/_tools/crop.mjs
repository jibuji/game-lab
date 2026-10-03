#!/usr/bin/env node
// 通用放大裁剪（不画标记）：node crop.mjs --file X.png --cx 1110 --cy 700 --cw 300 --ch 260 --scale 6 --out out.png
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
const out = resolve(process.cwd(), arg("out", "crop.png"));
console.log(JSON.stringify(writePng(out, W, H, buf), null, 1), "crop origin", ox, oy, "scale", S);
