import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng } from "./_lib.mjs";
const HERE = dirname(fileURLToPath(import.meta.url));
const A = decodePng(readFileSync(resolve(HERE, "iso/after/only-fire.png")));
const B = decodePng(readFileSync(resolve(HERE, "iso/after/baseline-none.png")));
let out="";
for (let y=166; y<240; y++){ let row=String(y).padStart(3)+" ";
  for (let x=136; x<184; x++){ const o=(y*A.w+x)*A.ch, ob=(y*B.w+x)*B.ch;
    const d = Math.max(Math.abs(A.data[o]-B.data[ob]),Math.abs(A.data[o+1]-B.data[ob+1]),Math.abs(A.data[o+2]-B.data[ob+2]));
    row += d===0 ? "." : (d>40 ? "#" : (d>12?"+":(d>3?"-":"·")));
  } out+=row+"\n"; }
console.log(out);
console.log("legend: . = 同基线(没画上)  # >40  + >12  - >3  · 1-3    列 136..183");
for (const [x,y] of [[167,225],[152,231],[159,231],[162,223],[165,188],[170,190],[156,185]]) {
  const o=(y*A.w+x)*A.ch, ob=(y*B.w+x)*B.ch;
  console.log(`(${x},${y}) fire=rgb(${A.data[o]},${A.data[o+1]},${A.data[o+2]})  base=rgb(${B.data[ob]},${B.data[ob+1]},${B.data[ob+2]})`);
}
