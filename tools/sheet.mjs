/**
 * sheet.mjs — a contact sheet of images over a checkerboard.
 *
 * Reviewing 26 alpha matted sprites one 1024px read at a time is both slow and
 * misleading: a read tool shows the PNG on whatever background it likes, so a
 * broken matte can look fine. Compositing them all onto one checkerboard, with
 * the checker at a value close to the board's, is the only way to see what a
 * matte actually does when it lands in the scene — which is also the only
 * question that matters.
 *
 *   node tools/sheet.mjs out.png --cols 7 --cell 190 a.png b.png c.png
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
].filter(Boolean).find((p) => existsSync(p));
if (!CHROME) { console.error('sheet: no Chrome.'); process.exit(1); }

const argv = process.argv.slice(2);
const out = argv[0];
if (!out) { console.error('usage: node tools/sheet.mjs <out.png> [--cols N] [--cell PX] [--label-on] <img...>'); process.exit(1); }
const num = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? parseInt(argv[i + 1], 10) : d; };
const cols = num('--cols', 6);
const cell = num('--cell', 200);
const label = argv.includes('--label-on');

const files = argv.slice(1)
  .filter((a, i) => !a.startsWith('--') && !/^\d+$/.test(a))
  .filter((a) => /\.(png|jpg|jpeg)$/i.test(a))
  .map((f) => resolve(f));

if (!files.length) { console.error('sheet: no input images'); process.exit(1); }

const PORT = 9358;
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + resolve('tools/.sheet2-profile'),
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  '--force-device-scale-factor=1', '--window-size=1000,800', 'about:blank',
], { stdio: 'ignore' });
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch { /* gone */ } });

for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) break; } catch {}
  await sleep(200);
}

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

const imgs = files.map((f) => ({ name: basename(f), url: 'data:image/' + (f.toLowerCase().endsWith('.jpg') || f.toLowerCase().endsWith('.jpeg') ? 'jpeg' : 'png') + ';base64,' + readFileSync(f).toString('base64') }));

const expr = `(async () => {
  const items = ${JSON.stringify(imgs)};
  const COLS = ${cols}, CELL = ${cell}, LABEL = ${label};
  await Promise.all(items.map(it => new Promise(res => { const i = new Image(); i.onload = i.onerror = res; i.src = it.url; it.img = i; })));
  const rows = Math.ceil(items.length / COLS);
  const LBL = LABEL ? 20 : 0;
  const W = COLS * CELL, H = rows * (CELL + LBL);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');

  g.fillStyle = '#2a2a2e'; g.fillRect(0, 0, W, H);
  items.forEach((it, k) => {
    const cx = (k % COLS) * CELL, cy = Math.floor(k / COLS) * (CELL + LBL);
    // checkerboard — the value is deliberately close to the battlefield's
    // shadowed grass, because that is where the sprite actually lands
    const S = 10;
    for (let y = 0; y < CELL; y += S) for (let x = 0; x < CELL; x += S) {
      g.fillStyle = ((x / S + y / S) % 2) ? '#565a52' : '#3d4139';
      g.fillRect(cx + x, cy + y, S, S);
    }
    const im = it.img;
    if (!im || !im.naturalWidth) return;
    const sc = Math.min((CELL - 8) / im.naturalWidth, (CELL - 8) / im.naturalHeight);
    const w = im.naturalWidth * sc, h = im.naturalHeight * sc;
    g.drawImage(im, cx + (CELL - w) / 2, cy + (CELL - h) / 2, w, h);
    if (LABEL) {
      g.fillStyle = '#111'; g.fillRect(cx, cy + CELL, CELL, LBL);
      g.fillStyle = '#ddd'; g.font = '11px monospace';
      g.fillText(it.name, cx + 4, cy + CELL + 14);
    }
  });
  return c.toDataURL('image/png').split(',')[1];
})()`;

const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
if (r.exceptionDetails) { console.error('sheet failed:', JSON.stringify(r.exceptionDetails).slice(0, 600)); process.exit(1); }
mkdirSync(dirname(resolve(out)), { recursive: true });
writeFileSync(resolve(out), Buffer.from(r.result.value, 'base64'));
ws.close();
console.log(`sheet: ${out}  (${files.length} images, ${cols} cols)`);
process.exit(0);