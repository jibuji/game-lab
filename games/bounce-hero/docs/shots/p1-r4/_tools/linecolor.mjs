import { readPng } from "./png.mjs";
const img = readPng(process.argv[2]);
const rows = [];
for (let y = 40; y < 400; y++) {
  let white = null, cyan = null;
  for (let x = 900; x < 1100; x++) {
    const i = (y * img.w + x) * 4, r = img.data[i], g = img.data[i+1], b = img.data[i+2];
    if (Math.min(r, g, b) >= 200 && Math.max(r, g, b) - Math.min(r, g, b) <= 22) { if (!white || r + g + b > white.s) white = { x, s: r + g + b, rgb: [r, g, b] }; }
    if (b - r >= 45 && b >= 120 && g - r >= 18) { if (!cyan || b + g > cyan.s) cyan = { x, s: b + g, rgb: [r, g, b] }; }
  }
  if (white || cyan) rows.push({ y, white: white && `${white.rgb.join(",")}@${white.x}`, cyan: cyan && `${cyan.rgb.join(",")}@${cyan.x}` });
}
const w = rows.filter((r) => r.white).map((r) => r.y), c = rows.filter((r) => r.cyan).map((r) => r.y);
console.log("白线行范围", w[0], "..", w[w.length-1], " 共", w.length);
console.log("冷青行范围", c.length ? c[0] + ".." + c[c.length-1] : "(无)", " 共", c.length);
console.log("白线样例:", rows.filter((r) => r.white).slice(0, 3).map((r) => `y${r.y}:${r.white}`).join("  "), " ...",
  rows.filter((r) => r.white).slice(-3).map((r) => `y${r.y}:${r.white}`).join("  "));
console.log("冷青样例:", rows.filter((r) => r.cyan).slice(0, 3).map((r) => `y${r.y}:${r.cyan}`).join("  "), " ...",
  rows.filter((r) => r.cyan).slice(-3).map((r) => `y${r.y}:${r.cyan}`).join("  "));
