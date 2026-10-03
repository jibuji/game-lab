import { readFileSync, writeFileSync } from 'node:fs';
import { decodePng } from './tools/lib/png.mjs';
import { encodePng } from './tools/lib/png.mjs';
const img = decodePng(readFileSync(process.argv[2]));
const [cx,cy,cw,ch,sc] = process.argv.slice(4,9).map(Number);
const S = sc || 4;
const ow = cw*S, oh = ch*S;
const out = new Uint8Array(ow*oh*4);
for (let y=0;y<oh;y++) for (let x=0;x<ow;x++){
  const sx = cx + Math.floor(x/S), sy = cy + Math.floor(y/S);
  const si = (sy*img.width + sx)*4, di = (y*ow + x)*4;
  if (sx<0||sy<0||sx>=img.width||sy>=img.height){ out[di]=255;out[di+1]=0;out[di+2]=255;out[di+3]=255; continue; }
  out[di]=img.data[si];out[di+1]=img.data[si+1];out[di+2]=img.data[si+2];out[di+3]=255;
}
writeFileSync(process.argv[3], encodePng(ow, oh, out));
console.log('wrote', process.argv[3]);
