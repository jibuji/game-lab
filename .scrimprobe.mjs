/**
 * .scrimprobe.mjs - measure the pile scrim's alpha profile off the live canvas.
 *
 * The composited screenshot cannot answer this question: the scrim sits on
 * textured terrain, so "how transparent is the plate at its bottom edge" is
 * swamped by the ground's own noise. The pile canvas is a 2D context with its
 * alpha channel intact, so reading IT is exact.
 *
 * Reaches the canvas through __td.debug.scene -> the pile mesh's
 * material.map.image, because Hud.piles is private and main.ts is off limits.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
].filter(Boolean).find(existsSync);
const PORT = parseInt(process.argv[2] ?? '9420', 10);
const URL = process.argv[3] ?? 'http://127.0.0.1:5214/';
const profile = mkdtempSync(join(tmpdir(), 'scrimprobe-'));
const flags = ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  '--force-device-scale-factor=1', '--window-size=1600,900', 'about:blank'];
if (process.env.CHROME_CAPTURE_NO_SANDBOX) flags.unshift('--no-sandbox');
const ch = spawn(CHROME, flags, { stdio: 'ignore' });

for (let i = 0; i < 120; i++) {
  try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {}
  await sleep(250);
}
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${URL}`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
await new Promise((r) => { ws.onopen = r; });
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const p = pending.get(msg.id); pending.delete(msg.id);
    msg.error ? p.rej(new Error(JSON.stringify(msg.error))) : p.res(msg.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id; pending.set(i, { res, rej });
  ws.send(JSON.stringify({ id: i, method, params }));
});
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: URL });
await sleep(3000);

const expr = `(async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 25000 && !(window.__td && window.__td.ready)) await new Promise(r => setTimeout(r, 120));
  await window.__td.chrome(true);
  await new Promise(r => setTimeout(r, 700));
  const canvases = [];
  const st = window.__td.debug.stage;
  for (const k of Object.keys(st)) {
    const sc = st[k];
    if (!sc || !sc.isScene) continue;
    sc.traverse((o) => {
      const m = o.material;
      const map = Array.isArray(m) ? m[0] && m[0].map : m && m.map;
      const im = map && map.image;
      if (!im || typeof im.getContext !== 'function') return;
      canvases.push({ w: im.width, h: im.height, c: im });
    });
  }
  const piles = canvases.filter(c => c.w === 232 && c.h === 370);
  const p0 = piles[0].c;
  if (!piles.length) return { err: 'no pile canvases', found: canvases.map(c => c.w + 'x' + c.h) };
  // Whole-map alpha profile: max alpha per row, plus the leftmost and
  // rightmost inked column per row. That shows the plate's true shape without
  // having to guess which column avoids the card.
  const g = p0.getContext('2d', { willReadFrequently: true });
  const img = g.getImageData(0, 0, p0.width, p0.height).data;
  const rows = [];
  for (let y = 0; y < p0.height; y++) {
    let mx = 0, x0 = -1, x1 = -1;
    for (let x = 0; x < p0.width; x++) {
      const a = img[(y * p0.width + x) * 4 + 3];
      if (a > mx) mx = a;
      if (a > 8) { if (x0 < 0) x0 = x; x1 = x; }
    }
    rows.push([y, mx, x0, x1]);
  }
  return { out: [{ w: p0.width, h: p0.height, rows }] };

})()`;
const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
const v = r.result?.value;
if (!v || v.err || !v.out) { console.error('probe failed:', JSON.stringify(v || r).slice(0, 800)); ch.kill(); process.exit(1); }
for (const p of v.out) {
  console.log('pile canvas ' + p.w + 'x' + p.h);
  for (const [y, mx, x0, x1] of p.rows) {
    if (mx !== (p.rows[y-1] ? p.rows[y-1][1] : -1) || x0 !== (p.rows[y-1] ? p.rows[y-1][2] : -1)) {
      console.log('  y=' + String(y).padStart(3) + '  maxA=' + String(mx).padStart(3) + '  ink x=' + x0 + '..' + x1);
    }
  }
}
ch.kill(); try { rmSync(profile, { recursive: true, force: true }); } catch {}
