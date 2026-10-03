import { readPng } from "./png.mjs";
const img = readPng(process.argv[2]);
const w = img.w;
const runs = (y) => { const r = []; let s = -1;
  for (let x = 0; x < w; x++) { const i = (y*w+x)*4; const nw = Math.min(img.data[i],img.data[i+1],img.data[i+2]) >= 240;
    if (nw && s < 0) s = x; if ((!nw || x === w-1) && s >= 0) { const e = x-1; if (e-s >= 2) r.push([s, e, e-s+1]); s = -1; } }
  return r.filter((q) => q[0] > 900 && q[1] < 1400); };
const out = [];
for (let y = 60; y < 620; y += 4) { const r = runs(y); if (r.length) out.push({ y, w: r.map(q=>q[2]).join("/") }); }
// 打印宽度直方图 + 连续实心段
const hist = {};
for (const o of out) for (const s of o.w.split("/")) hist[s] = (hist[s]||0)+1;
console.log("白线段宽度直方图(px: 行数):", JSON.stringify(hist));
let prev = -9, runs2 = [];
for (const o of out) { if (o.y !== prev + 4) runs2.push({ y0: o.y, y1: o.y, w: o.w }); else { runs2[runs2.length-1].y1 = o.y; runs2[runs2.length-1].w += "|" + o.w; } prev = o.y; }
for (const r of runs2.slice(0, 14)) console.log(`  y ${r.y0}..${r.y1} (${r.y1-r.y0}px) 宽度序列 ${r.w}`);
