#!/usr/bin/env node
// P4-R5 · 用**同一把尺子**量任意一张已有的 PNG（量口径 = _meas.mjs）。
// 主要用途：先拿 R4 盲评的 A.png（改前）跑一遍，验证测量模块能复现 critic 的读数，
// 再用它量本轮的新峰值帧（改后）。改前改后同代码同口径，才算同一把尺子。
//
// 用法：node docs/shots/p4-r5/_ref.mjs <png> <cx> <cy> [outName] [winW] [winH]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng } from "./_lib.mjs";
import { measureCore, particleBands, heat } from "./_meas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "ref");

const f = process.argv[2];
if (!f) { console.error("usage: node _ref.mjs <png> <cx> <cy> [outName] [winW] [winH]"); process.exit(2); }
const cx = +process.argv[3], cy = +process.argv[4];
const name = process.argv[5] || basename(f).replace(/\.png$/, "");
const winW = +(process.argv[6] || 260), winH = +(process.argv[7] || 200);

const img = decodePng(readFileSync(f));
const res = {
  file: f.replace(/\\/g, "/"), size: [img.w, img.h], center: [cx, cy],
  heat: heat(img),
  core: measureCore(img, cx, cy, 20, Math.round(Math.min(img.w, img.h) * 0.16)),
  particles: particleBands(img, cx, cy, winW, winH),
};
mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, `${name}.json`), JSON.stringify(res, null, 2));
const c = res.core, r = c.ring;
console.log(`[ref:${name}] ${img.w}x${img.h} center=(${cx},${cy}) heat=${res.heat.heat}`);
console.log(`  核: ${c.corePx}px meanV=${c.coreMeanV} 地板V=${c.floorMedV}(${c.floorPx}px) **ΔV_core=${c.dV_core}** 暖像素=${c.warmPx}/${c.n} (${(c.warmFrac * 100).toFixed(1)}%) 核内暖色相=${c.coreHueWarmWeighted}° 核均S=${c.coreMeanSat}`);
if (r) console.log(`  环: r=${r.rPx}px 环带V=${r.bandV} (5%=${r.bandVp5} 95%=${r.bandVp95}) 内侧V=${r.innerV} 外侧V=${r.outerV} **ΔV_in=${r.dV_in} ΔV_out=${r.dV_out} |ΔV_ring|=${r.dV}**`);
else console.log("  环: 未检出（径向剖面里没有亮/暖的局部峰）");
const P = res.particles;
const row = (n, f2) => console.log(`  ${n.padEnd(9)} 1-2px:${f2["1-2"].n} 3-11px:${f2["3-11"].n} 12-30px:${f2["12-30"].n} ≥31px:${f2["31+"].n}  总块${f2.total} 总px${f2["1-2"].px + f2["3-11"].px + f2["12-30"].px + f2["31+"].px}`);
for (const [n, f2] of Object.entries(P.absolute)) row("绝对/" + n, f2);
if (P.diff) for (const [n, f2] of Object.entries(P.diff)) row("差分/" + n, f2);
process.exit(0);
