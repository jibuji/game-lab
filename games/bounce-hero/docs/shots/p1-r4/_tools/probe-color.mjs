import { readPng } from "./png.mjs";
const img = readPng(process.argv[2]);
const at = (x, y) => { const i = (y * img.w + x) * 4; return `${x},${y}=(${img.data[i]},${img.data[i+1]},${img.data[i+2]})`; };
for (const [x0, y0, y1, tag] of [[966, 70, 84, "冷青段"], [966, 150, 200, "白线段"]]) {
  const out = [];
  for (let y = y0; y <= y1; y++) { let best = null, bl = -1;
    for (let x = x0 - 14; x <= x0 + 14; x++) { const i = (y * img.w + x) * 4; const l = img.data[i] + img.data[i+1] + img.data[i+2]; if (l > bl) { bl = l; best = x; } }
    out.push(at(best, y)); }
  console.log(tag, out.join(" "));
}
