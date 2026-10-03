import { readPng } from "./png.mjs";
const img = readPng(process.argv[2]);
const at=(x,y)=>{const i=(y*img.w+x)*4;return [img.data[i],img.data[i+1],img.data[i+2]];};
const peak=(cx,cy,r=4)=>{let b=null,s=-1;for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){const p=at(x,y);const t=p[0]+p[1]+p[2];if(t>s){s=t;b={x,y,p};}}return b;};
console.log("冷青换皮段中心附近：");
for (const [x,y] of [[1161,107],[1141,125]]) { const b=peak(x,y); console.log(`  (${x},${y}) 峰值 ${b.p.join(",")} @${b.x},${b.y}   B-R=${b.p[2]-b.p[0]}`); }
console.log("同一条线上的白虚线（往下 120~220px）：");
for (const [x,y] of [[1140,250],[1150,300],[1155,350]]) { const b=peak(x,y); console.log(`  (${x},${y}) 峰值 ${b.p.join(",")} @${b.x},${b.y}   B-R=${b.p[2]-b.p[0]}`); }
