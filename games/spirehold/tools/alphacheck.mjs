/**
 * alphacheck.mjs — is a PNG's matte actually a matte?
 *
 * A generated PNG can be beautiful and still be useless: if the key colour was
 * not removed, the "transparent" regions are opaque background and every sprite
 * draws its own rectangle of scenery onto the board. That failure is invisible
 * in a thumbnail and obvious in-game, so it gets a number instead.
 *
 * Reports: dimensions, alpha histogram, how much of the frame is actually
 * opaque, and the mean colour of the fully-opaque pixels (a genuine matte
 * should leave the subject, not a flat field).
 *
 *   node tools/alphacheck.mjs assets/generated/*.png
 */
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
].filter(Boolean).find((p) => existsSync(p));
if (!CHROME) { console.error('no chrome'); process.exit(1); }

const files = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((f) => resolve(f));
if (!files.length) { console.error('usage: node tools/alphacheck.mjs <png...>'); process.exit(1); }

const PORT = 9356;
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + resolve('tools/.alpha-profile'),
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  '--force-device-scale-factor=1', '--window-size=800,600', 'about:blank',
], { stdio: 'ignore' });
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch { /* gone */ } });

async function endpoint() {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return r.json(); } catch {}
    await sleep(200);
  }
  throw new Error('chrome never came up');
}
await endpoint();

const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
};
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: 'about:blank' });
await sleep(200);

const rows = [];
for (const file of files) {
  const b64 = readFileSync(file).toString('base64');
  const expr = `(async () => {
    const img = new Image();
    img.src = 'data:image/png;base64,${b64}';
    await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.clearRect(0,0,W,H); g.drawImage(img,0,0);
    const d = g.getImageData(0,0,W,H).data;
    let opaque=0, translucent=0, clear=0, sr=0,sg=0,sb=0, so=0;
    const bins = new Array(11).fill(0);
    let minX=1e9,minY=1e9,maxX=-1,maxY=-1;
    for (let i=0;i<d.length;i+=4){
      const a=d[i+3], p=i/4, x=p%W, y=(p/W)|0;
      const t=a/255;
      bins[Math.min(10,Math.floor(t*10))]++;
      if (a===0) clear++; else if (a===255) { opaque++; sr+=d[i];sg+=d[i+1];sb+=d[i+2];so++; }
      else translucent++;
      if (a>8){ if(x<minX)minX=x; if(y<minY)minY=y; if(x>maxX)maxX=x; if(y>maxY)maxY=y; }
    }
    const n=W*H;
    return { W,H,
      opaquePct:+(opaque/n).toFixed(4), clearPct:+(clear/n).toFixed(4), translucentPct:+(translucent/n).toFixed(4),
      bbox: maxX<0 ? null : [minX,minY,maxX,maxY],
      fillRatio: maxX<0?0:+(((maxX-minX)*(maxY-minY))/n).toFixed(3),
      meanOpaqueRGB: so? [Math.round(sr/so),Math.round(sg/so),Math.round(sb/so)] : null,
      bins };
  })()`;
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  rows.push({ file, ...(r.exceptionDetails ? { error: r.exceptionDetails.text } : r.result.value) });
}
ws.close();

console.log('file'.padEnd(30), 'size'.padEnd(11), 'clear%'.padStart(7), 'opaque%'.padStart(8), 'transl%'.padStart(8), 'fillRatio'.padStart(10), 'meanOpaqueRGB'.padStart(15));
console.log('-'.repeat(96));
for (const r of rows) {
  if (r.error) { console.log(r.file.split('/').slice(-2).join('/').padEnd(30), 'ERROR', r.error); continue; }
  console.log(
    r.file.replace(/\\/g,'/').split('/').slice(-2).join('/').padEnd(30),
    `${r.W}x${r.H}`.padEnd(11),
    (r.clearPct*100).toFixed(1).padStart(7),
    (r.opaquePct*100).toFixed(1).padStart(8),
    (r.translucentPct*100).toFixed(1).padStart(8),
    String(r.fillRatio).padStart(10),
    JSON.stringify(r.meanOpaqueRGB).padStart(15),
  );
}
process.exit(0);