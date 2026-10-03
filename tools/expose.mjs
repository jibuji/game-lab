/**
 * expose.mjs — measure a screenshot instead of squinting at it.
 *
 * Reports the luminance histogram and the share of pixels crushed or washed.
 * A scene that reads as "washed out" is usually one number: mass piled up
 * between 160 and 223, which is fog with nothing to occlude it.
 *
 *   node tools/expose.mjs shots/m1/battle.png
 */
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, resolve, basename, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const file = resolve(process.argv[2] ?? 'shots/battle.png');
const PORT = 9366;
const b64 = readFileSync(file).toString('base64');

const PAGE = `<!doctype html><meta charset="utf-8"><canvas id="c"></canvas>
<script>
window.go = async (data) => {
  const img = new Image();
  await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = 'data:image/png;base64,' + data; });
  const c = document.getElementById('c');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const hist = new Array(16).fill(0);
  let sum = 0, n = 0, maxL = 0, sat = 0;
  for (let i = 0; i < d.length; i += 4) {
    const L = 0.2126 * d[i] + 0.7152 * d[i+1] + 0.0722 * d[i+2];
    hist[Math.min(15, (L / 16) | 0)]++;
    sum += L; n++;
    if (L > maxL) maxL = L;
    const mx = Math.max(d[i], d[i+1], d[i+2]), mn = Math.min(d[i], d[i+1], d[i+2]);
    sat += mx > 0 ? (mx - mn) / mx : 0;
  }
  return {
    w: c.width, h: c.height, mean: sum / n, max: maxL, sat: sat / n,
    hist: hist.map((v) => +(v / n * 100).toFixed(1)),
  };
};
document.title = 'ready';
</script>`;

function chromePath() {
  for (const c of [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  ].filter(Boolean)) if (existsSync(c)) return c;
  throw new Error('Chrome not found. Set CHROME_PATH.');
}

const htmlPath = join(ROOT(), 'tools/.expose.html');
const profile = join(ROOT(), 'tools/.expose-profile');
writeFileSync(htmlPath, PAGE);
try { rmSync(profile, { recursive: true, force: true }); } catch {}

function ROOT() { return resolve(process.argv[1], '../..'); }

const ch = spawn(chromePath(), [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check',
  '--window-size=1400,1000', 'about:blank',
], { stdio: 'ignore' });

for (let i = 0; i < 60; i++) {
  try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {}
  await sleep(250);
}

const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
await new Promise((r) => { ws.onopen = r; });
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) p.rej(new Error(JSON.stringify(m.error))); else p.res(m.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id;
  pending.set(i, { res, rej });
  ws.send(JSON.stringify({ id: i, method, params }));
});

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: 'file:///' + htmlPath.split(sep).join('/') });
await sleep(700);

const r = await send('Runtime.evaluate', {
  expression: `window.go(${JSON.stringify(b64)})`,
  awaitPromise: true,
  returnByValue: true,
});

const s = r.result?.value;
if (!s) { console.error('probe failed', JSON.stringify(r).slice(0, 300)); process.exit(1); }

console.log(`\n  ${basename(file)}  ${s.w}x${s.h}`);
console.log(`  mean luminance   ${s.mean.toFixed(1)} / 255`);
console.log(`  peak luminance   ${s.max.toFixed(0)}`);
console.log(`  mean saturation  ${(s.sat * 100).toFixed(1)}%`);

console.log(`\n  luminance histogram, 0→255 in 16 bins (% of pixels)`);
const maxPct = Math.max(...s.hist, 1);
for (let i = 0; i < 16; i++) {
  const bar = '#'.repeat(Math.round((s.hist[i] / maxPct) * 36));
  const lo = String(i * 16).padStart(3);
  const hi = String(i * 16 + 15).padStart(3);
  console.log(`   ${lo}-${hi} ${String(s.hist[i]).padStart(5)}%  ${bar}`);
}

const crushed = s.hist.slice(0, 2).reduce((a, b) => a + b, 0);
const washed = s.hist.slice(10, 14).reduce((a, b) => a + b, 0);
const mids = s.hist.slice(5, 11).reduce((a, b) => a + b, 0);
console.log(`\n  crushed  (<32)   ${crushed.toFixed(1)}%   want some: pure black is dead frame`);
console.log(`  midtones (80-191) ${mids.toFixed(1)}%   want most: this is where the picture lives`);
console.log(`  washed  (160-223) ${washed.toFixed(1)}%   high here is fog with nothing occluding it`);
console.log();

ws.close();
ch.kill('SIGKILL');
try { rmSync(profile, { recursive: true, force: true }); } catch {}
process.exit(0);