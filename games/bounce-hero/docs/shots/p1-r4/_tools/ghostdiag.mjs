#!/usr/bin/env node
// P1-R4 诊断：把 ghost.mjs 里 seam>0（暗带与线芯之间有缝）的行全部列出来，带逐像素剖面。
// 用途：证明剩下的 max 是**哪几行、什么东西**，而不是一句「判据没全过」。
import { readPng } from "./png.mjs";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const TAG = arg("tag", "after");
const A = JSON.parse(readFileSync(resolve(SHOTS, `anchors-${TAG}.json`), "utf8"));
const e = A.vp.find((v) => v.vp === (arg("vp", "2208x968")));
const img = readPng(e.shot.file);
const w = img.w;
const lum = (x, y) => (img.data[(y * w + x) * 4] + img.data[(y * w + x) * 4 + 1] + img.data[(y * w + x) * 4 + 2]) / 3;
const tipX = Math.round(e.anchors.gun.gTip_scr.pxX), d0 = Math.round(e.anchors.dashes[0].pxY);

function coreRun(y) {
  let s = -1;
  for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const nw = Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) >= 245;
    if (nw && s < 0) s = x;
    if ((!nw || x === w - 1) && s >= 0) { const en = x - 1; if (en - s >= 3) return { lo: s, hi: en }; s = -1; }
  }
  return null;
}
const bad = [];
const dump = [];
for (let y = Math.max(0, d0 - 200); y <= d0; y++) {
  const c = coreRun(y);
  if (!c || c.hi - c.lo + 1 !== 8) continue;
  const walk = (edge, step) => {
    let ground = 0;
    for (let k = 8; k <= 24; k++) { const x = edge + step * k; if (x >= 0 && x < w) ground = Math.max(ground, lum(x, y)); }
    let n = 0, seam = 0, dk = 1e9;
    for (let k = 1; k <= 26; k++) {
      const x = edge + step * k; if (x < 0 || x >= w) break;
      if (lum(x, y) < ground - 6) { if (n === 0) seam = k - 1; n++; dk = Math.min(dk, lum(x, y)); } else if (n) break;
    }
    return { n, seam, ground: +ground.toFixed(0), drop: +(ground - dk).toFixed(0) };
  };
  const L = walk(c.lo - 1, -1), R = walk(c.hi + 1, 1);
  if (L.n - R.n >= 5) {
    const prof = [];
    for (let x = c.lo - 22; x <= c.hi + 12; x++) if (x >= 0 && x < w) prof.push(`${x}:${lum(x, y).toFixed(0)}`);
    dump.push({ y, core: c, L, R, prof: prof.join(" ") });
  }
  if (L.seam > 0 || R.seam > 0) {
    const prof = [];
    for (let x = c.lo - 20; x <= c.hi + 20; x++) if (x >= 0 && x < w) prof.push(`${x}:${lum(x, y).toFixed(0)}`);
    bad.push({ y, core: c, L, R, prof: prof.join(" ") });
  }
}
console.log(`${e.vp} @tag=${TAG}`);
console.log(`  seam>0 的行: ${bad.length}`);
for (const b of bad.slice(0, 4)) console.log(`   y=${b.y} L(band=${b.L.n} seam=${b.L.seam}) R(band=${b.R.n} seam=${b.R.seam})  ${b.prof}`);
console.log(`  左比右宽>=5px 的行: ${dump.length}   前 4 条:`);
for (const b of dump.slice(0, 4)) console.log(`   y=${b.y} L(band=${b.L.n} seam=${b.L.seam} g=${b.L.ground} drop=${b.L.drop}) R(band=${b.R.n} seam=${b.R.seam} g=${b.R.ground})  ${b.prof}`);
