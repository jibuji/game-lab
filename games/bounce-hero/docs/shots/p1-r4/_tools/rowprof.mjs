import { readPng } from "./png.mjs";
const img = readPng(process.argv[2]);
for (const y of (process.argv[3] || "76,99,150").split(",").map(Number)) {
  const row = [];
  for (let x = 930; x <= 1010; x++) { const i = (y * img.w + x) * 4; row.push(`${x}:${img.data[i]},${img.data[i+1]},${img.data[i+2]}`); }
  console.log(`y=${y}: ` + row.join(" | "));
}
