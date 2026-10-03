import { readPng } from "./png.mjs";
import { writePng } from "./pngw.mjs";
const [fa, fb, fo, cx, cy, cw, ch, S] = process.argv.slice(2);
const A = readPng(fa), B = readPng(fb);
const X = +cx, Y = +cy, W = +cw, H = +ch, k = +S;
const bw = W * k, bh = H * k, buf = Buffer.alloc(bw * bh * 4);
let maxd = 0;
for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
  const sx = X + Math.floor(x / k), sy = Y + Math.floor(y / k), o = (y * bw + x) * 4;
  if (sx < 0 || sy < 0 || sx >= A.w || sy >= A.h) { buf[o] = 20; buf[o+1] = 20; buf[o+2] = 26; buf[o+3] = 255; continue; }
  const i = (sy * A.w + sx) * 4;
  const d = (Math.abs(A.data[i]-B.data[i]) + Math.abs(A.data[i+1]-B.data[i+1]) + Math.abs(A.data[i+2]-B.data[i+2])) / 3;
  if (d > maxd) maxd = d;
  const v = Math.min(255, Math.round(d * 3));
  buf[o] = v; buf[o+1] = v; buf[o+2] = v; buf[o+3] = 255;
}
console.log(JSON.stringify(writePng(fo, bw, bh, buf)), "maxChannelDelta=", maxd.toFixed(1), "origin", X, Y, "scale", k);
