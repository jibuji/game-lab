/**
 * hudhist.mjs - the dominant colours in a rectangle of an image, with the share
 * of each and its value tier.
 *
 * The brief's table (slate #3c4a5e, V33-42%) and the reference pixels disagree,
 * and the pixels are the binding evidence. This prints the top colours of any
 * region so that disagreement can be settled by measurement instead of taste.
 *
 *   node tools/hudhist.mjs reference/sts2-1.jpg --rect 0,0,1920,80 --top 10
 */
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const files = argv.filter((a, i) => !a.startsWith('--') && !['--rect','--top','--port'].includes(argv[i-1]));
if (!files.length) { console.error('usage: node tools/hudhist.mjs <image>... [--rect x,y,w,h] [--top N]'); process.exit(2); }
const RECT = arg('rect', '0,0,0,0').split(',').map(Number);
const TOP = parseInt(arg('top', '10'), 10);

function chromePath() {
  for (const c of [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`].filter(Boolean)) {
    if (existsSync(c)) return c;
  }
  throw new Error('Chrome not found. Set CHROME_PATH.');
}
const PORT = parseInt(arg('port', '9357'), 10);
const profile = mkdtempSync(join(tmpdir(), 'hudhist-'));
const chrome = spawn(chromePath(), [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  '--force-device-scale-factor=1', '--window-size=2400,1400', 'about:blank',
], { stdio: 'ignore' });
async function waitForEndpoint() {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return await r.json(); } catch {}
    await sleep(250);
  }
  throw new Error('chrome debug endpoint never came up');
}
class CDP {
  constructor(ws) { this.ws=ws; this.id=0; this.pending=new Map();
    ws.addEventListener('message', (ev) => { const m=JSON.parse(ev.data);
      if (m.id!=null && this.pending.has(m.id)) { const {res,rej}=this.pending.get(m.id); this.pending.delete(m.id);
        m.error?rej(new Error(m.error.message)):res(m.result); } }); }
  static async connect(url) { const ws=new WebSocket(url);
    await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});}); return new CDP(ws); }
  send(method, params = {}, sessionId) { const id=++this.id; this.ws.send(JSON.stringify({id,method,params,sessionId}));
    return new Promise((res,rej)=>{ this.pending.set(id,{res,rej});
      setTimeout(()=>{ if(this.pending.has(id)){this.pending.delete(id);rej(new Error('timeout '+method));} },30000); }); }
}
const version = await waitForEndpoint();
const cdp = await CDP.connect(version.webSocketDebuggerUrl);
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
const send = (m,p={}) => cdp.send(m,p,sessionId);
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description||''));
  return r.result?.value;
}
const out = {};
for (const f of files) {
  const abs = resolve(f);
  if (!existsSync(abs)) { out[f]={error:'missing'}; continue; }
  const kind = /\.jpe?g$/i.test(abs) ? 'jpeg' : 'png';
  const dataUrl = `data:image/${kind};base64,` + readFileSync(abs).toString('base64');
  out[f] = await evaluate(`(async () => {
    const img=new Image(); img.src=${JSON.stringify(dataUrl)}; await img.decode();
    const W=img.naturalWidth,H=img.naturalHeight;
    const c=document.createElement('canvas'); c.width=W;c.height=H;
    const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(img,0,0);
    const d=g.getImageData(0,0,W,H).data;
    const rect=${JSON.stringify(RECT)};
    const x0=rect[2]?rect[0]:0, y0=rect[2]?rect[1]:0;
    const w=rect[2]?Math.min(rect[2],W-x0):W, h=rect[3]?Math.min(rect[3],H-y0):H;
    // bucket to 4 bits per channel
    const m=new Map(); let n=0;
    for(let y=y0;y<y0+h;y++) for(let x=x0;x<x0+w;x++){
      const i=(y*W+x)*4; if(d[i+3]<8) continue;
      const k=((d[i]>>4)<<8)|((d[i+1]>>4)<<4)|(d[i+2]>>4);
      m.set(k,(m.get(k)||0)+1); n++;
    }
    const rows=[...m.entries()].sort((a,b)=>b[1]-a[1]).slice(0,${TOP}).map(([k,cnt])=>{
      const r=((k>>8)&15)*17, gg=((k>>4)&15)*17, b=(k&15)*17;
      const L=0.2126*r+0.7152*gg+0.0722*b;
      const mx=Math.max(r,gg,b),mn=Math.min(r,gg,b);
      let h=0; if(mx!==mn){const dd=mx-mn;
        if(mx===r)h=((gg-b)/dd)%6; else if(mx===gg)h=(b-r)/dd+2; else h=(r-gg)/dd+4; h=((h*60)+360)%360;}
      const hx=v=>v.toString(16).padStart(2,'0');
      return { hex:'#'+hx(r)+hx(gg)+hx(b), share:+(cnt/n).toFixed(3), L:Math.round(L),
               V:+(mx/255).toFixed(3), S:mx===0?0:+((mx-mn)/mx).toFixed(2), hue:Math.round(h) };
    });
    const CX = "900";
    let colScan = null;
    if (CX) {
      const x = parseInt(CX,10); const rows=[];
      for (let y=0;y<Math.min(H,300);y++){ const i=(y*W+x)*4;
        const R=d[i],G=d[i+1],B=d[i+2];
        const L=Math.round(0.2126*R+0.7152*G+0.0722*B);
        const hx=v=>v.toString(16).padStart(2,'0');
        rows.push([y,'#'+hx(R)+hx(G)+hx(B),L]); }
      colScan = { x, rows };
    }
    return { W,H, region:[x0,y0,w,h], sampled:n, top:rows, colScan };
  })()`);
}
try { chrome.kill('SIGKILL'); } catch {}
console.log(JSON.stringify(out,null,1));
