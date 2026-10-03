/** Tier map: which value band does each pixel fall in? */
import { readFileSync, writeFileSync } from 'node:fs';
import { decodePng, encodePng } from './tools/lib/png.mjs';
const img = decodePng(readFileSync(process.argv[2]));
const { width: W, height: H, data } = img;
const COL = { ground: [40,40,120], mid: [40,160,60], subject: [230,150,30], gap: [120,120,120], focus: [230,40,40], crushed: [10,10,10] };
const out = new Uint8Array(W*H*4);
const hist = { ground:0, mid:0, subject:0, gap:0, focus:0, crushed:0 };
for (let i=0;i<W*H;i++){
  const r=data[i*4],g=data[i*4+1],b=data[i*4+2];
  const V=Math.max(r,g,b)/255, L=(0.2126*r+0.7152*g+0.0722*b)/255;
  let k;
  if (L<0.126) k='crushed';
  else if (V<0.2) k='ground';
  else if (V<0.4) k='mid';
  else if (V<0.7) k='subject';
  else if (V<0.85) k='gap';
  else k='focus';
  hist[k]++;
  const c=COL[k];
  out[i*4]=c[0]; out[i*4+1]=c[1]; out[i*4+2]=c[2]; out[i*4+3]=255;
}
writeFileSync(process.argv[3], encodePng(W,H,out));
const n=W*H;
console.log(Object.entries(hist).map(([k,v])=>`${k}=${(v/n*100).toFixed(1)}%`).join('  '));
