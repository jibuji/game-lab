#!/usr/bin/env node
// 一次性的取证复核：在 blind-p1r4/A.png 上定位「英雄卡的实际屏幕 x」和「线的锚点 x」，
// 看 65px 的间隙是不是等于 heroX（逻辑英雄 x）与英雄卡实际渲染 x 之间的差。
// 用法：node _dbg-hero.mjs
import { readPng } from "./png.mjs";
const f = process.argv[2] || "docs/shots/blind-p1r4/A.png";
const img = readPng(f);
const px = (x, y) => { const i = (y * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
// 1) 英雄剪影：y>640 的斑马线区里，只有英雄（橄榄绿/红围巾/深色靴子）不是地面/条纹
let lo = 1e9, hi = -1, y0 = 1e9, y1 = -1;
for (let y = 650; y < img.h - 60; y++) for (let x = 850; x < 1250; x++) {
  const [r, g, b] = px(x, y);
  const olive = g > r && g > b && g > 45 && g < 190 && r > g - 40;      // 橄榄绿军装
  const red = r > 130 && g < 90 && b < 90;                               // 红围巾
  const boot = r < 110 && g < 90 && b < 80;                              // 深色靴子/枪身
  if (olive || red || boot) { lo = Math.min(lo, x); hi = Math.max(hi, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
}
const heroCx = (lo + hi) / 2;
// 2) 红围巾的重心 x（最可靠的一个特征点）
let rx = 0, rn = 0;
for (let y = 650; y < img.h - 60; y++) for (let x = 850; x < 1250; x++) { const [r, g, b] = px(x, y); if (r > 150 && g < 80 && b < 80) { rx += x; rn++; } }
// 3) 线上像素最低处（锚点）
let tail = null;
for (let y = 150; y < img.h; y++) { let n = 0, a = -1, b2 = -1; for (let x = 1000; x < 1220; x++) { const p = px(x, y); if (Math.min(...p) >= 245) { n++; if (a < 0) a = x; b2 = x; } } if (n >= 3 && y > 600 && !tail) tail = { y, cx: (a + b2) / 2, lo: a, hi: b2 }; }
// 4) 中线（x = 画面中心）—— 英雄卡在 heroX=0 时正好在这儿
console.log(JSON.stringify({
  file: f, w: img.w, midX: img.w / 2,
  heroBBox: { lo, hi, y0, y1, cx: heroCx, width: hi - lo },
  scarfCx: rn ? +(rx / rn).toFixed(1) : null, scarfPx: rn,
  heroCxOffsetFromMid: +(heroCx - img.w / 2).toFixed(1),
  tail,
}, null, 1));
