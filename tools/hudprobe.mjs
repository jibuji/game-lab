/**
 * hudprobe.mjs - read the chrome's numbers off real pixels.
 *
 * The reference files are JPEG and this repo only ships a PNG decoder, so the
 * pixels are pulled through headless Chrome (which decodes JPEG natively) and
 * read back over CDP. Same browser the capture harness already drives, so it
 * adds no dependency.
 *
 *   node tools/hudprobe.mjs reference/sts2-1.jpg reference/sts2-3.jpg
 *   node tools/hudprobe.mjs shots/chrome/chrome.png --bars 200,800,1400
 *
 * Per column it reports the slate band (top/bottom/value/hue), the warm rule
 * directly beneath it, and the bright-pixel box inside the band.
 */
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const files = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--bars' && argv[i - 1] !== '--port');
if (!files.length) { console.error('usage: node tools/hudprobe.mjs <image>... [--bars x,x,x]'); process.exit(2); }
const BARS = arg('bars', '200,800,1400').split(',').map(Number);

function chromePath() {
  for (const c of [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`].filter(Boolean)) {
    if (existsSync(c)) return c;
  }
  throw new Error('Chrome not found. Set CHROME_PATH.');
}

const PORT = parseInt(arg('port', '9355'), 10);
const profile = mkdtempSync(join(tmpdir(), 'hudprobe-'));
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
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id != null && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      }
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((r, j) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', j, { once: true }); });
    return new CDP(ws);
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); } }, 30000);
    });
  }
}

const version = await waitForEndpoint();
const cdp = await CDP.connect(version.webSocketDebuggerUrl);
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
const send = (m, p = {}) => cdp.send(m, p, sessionId);

async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
  return r.result?.value;
}

const out = {};
for (const f of files) {
  const abs = resolve(f);
  if (!existsSync(abs)) { out[f] = { error: 'missing' }; continue; }
  const kind = /\.jpe?g$/i.test(abs) ? 'jpeg' : 'png';
  const dataUrl = `data:image/${kind};base64,` + readFileSync(abs).toString('base64');
  out[f] = await evaluate(`(async () => {
    const img = new Image();
    img.src = ${JSON.stringify(dataUrl)};
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const W = c.width, H = c.height;
    const lum = (i) => 0.2126*d[i] + 0.7152*d[i+1] + 0.0722*d[i+2];
    const mx = (i) => Math.max(d[i], d[i+1], d[i+2]);
    const mn = (i) => Math.min(d[i], d[i+1], d[i+2]);
    const sat = (i) => { const a = mx(i), b = mn(i); return a === 0 ? 0 : (a-b)/a; };
    const hue = (i) => {
      const r=d[i],gg=d[i+1],b=d[i+2], a=mx(i), bq=mn(i), dd=a-bq;
      if (dd===0) return 0;
      let hh;
      if (a===r) hh=((gg-b)/dd)%6; else if (a===gg) hh=(b-r)/dd+2; else hh=(r-gg)/dd+4;
      return Math.round(((hh*60)+360)%360);
    };
    const hex = (i) => '#'+[d[i],d[i+1],d[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');
    const isSlate = (i) => d[i+2] >= d[i] && d[i+2] >= d[i+1] && lum(i) > 34 && lum(i) < 130 && sat(i) < 0.45;
    const isWarm  = (i) => d[i] > d[i+2] + 14 && d[i] > 90 && sat(i) > 0.22;
    const cols = ${JSON.stringify(BARS)};
    const res = { W, H, cols: {} };
    for (const x of cols) {
      if (x >= W) continue;
      const run = []; let start = -1;
      for (let y = 0; y < Math.min(H, 400); y++) {
        const i = (y*W+x)*4; const s = isSlate(i);
        if (s && start < 0) start = y;
        if (!s && start >= 0) { run.push([start, y-1, y-start]); start = -1; }
      }
      const best = run.sort((a,b)=>b[2]-a[2])[0] || null;
      let rule = null;
      if (best) {
        for (let y = best[1]+1; y < Math.min(H, best[1]+44); y++) {
          const i=(y*W+x)*4;
          if (isWarm(i)) { rule = { y, hex: hex(i), L: Math.round(lum(i)), sat: +sat(i).toFixed(2), hue: hue(i) }; break; }
        }
      }
      const prof = [];
      for (let y=0;y<Math.min(H,120);y+=4) { const i=(y*W+x)*4; prof.push([y, Math.round(lum(i)), hex(i)]); }
      let bx0=1e9,by0=1e9,bx1=-1,by1=-1,n=0;
      if (best) {
        for (let y=best[0]; y<=best[1]; y++) for (let xx=Math.max(0,x-170); xx<Math.min(W,x+170); xx++) {
          const i=(y*W+xx)*4;
          if (lum(i) > 150) { n++; if (xx<bx0)bx0=xx; if(xx>bx1)bx1=xx; if(y<by0)by0=y; if(y>by1)by1=y; }
        }
      }
      const midI = (Math.floor((best[0]+best[1])/2)*W+x)*4;
      res.cols[x] = {
        slate: best ? { top: best[0], bottom: best[1], h: best[2], midHex: hex(midI),
          midL: Math.round(lum(midI)), midSat: +sat(midI).toFixed(2), midHue: hue(midI) } : null,
        warmRule: rule,
        typeBox: n ? { x0:bx0,x1:bx1,y0:by0,y1:by1,w:bx1-bx0+1,h:by1-by0+1 } : null,
        prof,
      };
    }
    return res;
  })()`);
}

try { chrome.kill('SIGKILL'); } catch {}
console.log(JSON.stringify(out, null, 1));
