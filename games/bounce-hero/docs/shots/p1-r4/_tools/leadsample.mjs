import { readPng } from "./png.mjs";
const img = readPng(process.argv[2]);
const at=(x,y)=>{const i=(y*img.w+x)*4;return [img.data[i],img.data[i+1],img.data[i+2]];};
const peak=(cx,cy,r=3)=>{let b=null,s=-1;for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){const p=at(x,y);const t=p[0]+p[1]+p[2];if(t>s){s=t;b={x,y,p};}}return b;};
console.log("实心引导段（带子）:");
for (const [x,y] of [[1105,150],[1080,200],[1040,250],[1000,300]]) { const b=peak(x,y); console.log(`  (${x},${y}) -> ${b.p.join(",")}`); }
console.log("白虚线:");
for (const [x,y] of [[990,360],[1000,420],[1010,470]]) { const b=peak(x,y); console.log(`  (${x},${y}) -> ${b.p.join(",")}`); }
