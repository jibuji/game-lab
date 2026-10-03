/**
 * meter.mjs — an objective read on a screenshot.
 *
 * Eyeballing a PNG lies: a dark, low-contrast, muddy frame and a dark,
 * deliberately-lit frame can both "look fine" to the person who just spent
 * three hours on the lighting. This measures the things that actually decide
 * whether a frame reads as finished, and prints them as a table so two frames
 * can be compared without either one being held in anyone's head.
 *
 * Decoding PNG/JPEG without a dependency: we shell out to Chrome headless and
 * read the canvas back, same trick tools/capture.mjs uses. That is a real
 * decoder and it is already a dependency of the project.
 *
 * Usage:
 *   node tools/meter.mjs shots/*.png
 *   node tools/meter.mjs --json shots/*.png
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

if (!CHROME) {
  console.error('meter: no Chrome found. Set CHROME_PATH.');
  process.exit(1);
}

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const files = argv.filter((a) => !a.startsWith('--')).map((f) => resolve(f));
if (!files.length) {
  console.error('usage: node tools/meter.mjs [--json] <image...>');
  process.exit(1);
}

const PORT = 9355;
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + resolve('tools/.meter-profile'),
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  '--force-device-scale-factor=1', '--window-size=800,600', 'about:blank',
], { stdio: 'ignore' });

function cleanup() {
  try { chrome.kill('SIGKILL'); } catch { /* already gone */ }
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

async function endpoint() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return r.json();
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('chrome debug endpoint never came up');
}

const version = await endpoint();

async function measure(files) {
  const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : res(msg.result);
    }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    pending.set(n, { resolve: res, reject: rej });
    ws.send(JSON.stringify({ id: n, method, params }));
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(200);

  const out = [];
  for (const file of files) {
    const b64 = readFileSync(file).toString('base64');
    const expr = `(async () => {
      const img = new Image();
      img.src = 'data:image/png;base64,${b64}';
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;

      const n = d.length / 4;
      let sumL = 0, sumL2 = 0, sumS = 0;
      const hist = new Array(16).fill(0);
      let dark = 0, blown = 0, coloured = 0, nearNeutral = 0;
      // Edge energy: sum of |luma(x+1) - luma(x)| over a downsampled grid.
      // A frame with real texture has thousands; a flat wash has near zero.
      const W = c.width, H = c.height;
      const luma = new Float32Array(W * H);
      for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        const r = d[i] / 255, gg = d[i+1] / 255, b = d[i+2] / 255;
        const L = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
        luma[p] = L;
        sumL += L; sumL2 += L * L;
        const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
        const s = mx === 0 ? 0 : (mx - mn) / mx;
        sumS += s;
        hist[Math.min(15, Math.floor(L * 16))]++;
        if (L < 0.06) dark++;
        if (L > 0.96) blown++;
        if (s > 0.30) coloured++; else if (s < 0.08) nearNeutral++;
      }
      let edge = 0, edgeN = 0;
      for (let y = 1; y < H - 1; y += 2) {
        for (let x = 1; x < W - 1; x += 2) {
          const i = y * W + x;
          edge += Math.abs(luma[i+1] - luma[i-1]) + Math.abs(luma[i+W] - luma[i-W]);
          edgeN++;
        }
      }
      const mean = sumL / n;
      const std = Math.sqrt(Math.max(0, sumL2 / n - mean * mean));
      // Coverage of the midtones: a frame that lives entirely in the bottom
      // two buckets is crushed; one that lives in buckets 12-15 is blown.
      const inMid = (hist[3] + hist[4] + hist[5] + hist[6] + hist[7] + hist[8] + hist[9] + hist[10] + hist[11]) / n;
      const shadowMass = (hist[0] + hist[1] + hist[2]) / n;
      const highMass = (hist[12] + hist[13] + hist[14] + hist[15]) / n;
      // Entropy of the histogram: how much of the tonal range is actually used.
      let Hh = 0;
      for (const h of hist) { if (h > 0) { const p = h / n; Hh -= p * Math.log2(p); } }
      return {
        w: W, h: H,
        meanL: +mean.toFixed(4),
        stdL: +std.toFixed(4),
        contrast: +(std / Math.max(1e-6, mean + 0.02)).toFixed(3),
        meanSat: +(sumS / n).toFixed(4),
        colouredPct: +(coloured / n).toFixed(4),
        neutralPct: +(nearNeutral / n).toFixed(4),
        darkPct: +(dark / n).toFixed(4),
        blownPct: +(blown / n).toFixed(4),
        shadowMass: +shadowMass.toFixed(4),
        highMass: +highMass.toFixed(4),
        midMass: +inMid.toFixed(4),
        histEntropy: +Hh.toFixed(3),
        edgeEnergy: +(edge / edgeN / 100).toFixed(4),
        hist,
      };
    })()`;
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) { out.push({ file, error: r.exceptionDetails.text }); continue; }
    out.push({ file, ...r.result.value });
  }
  ws.close();
  return out;
}

const rows = await measure(files);
cleanup();

if (asJson) {
  console.log(JSON.stringify(rows, null, 1));
} else {
  const head = ['file', 'meanL', 'stdL', 'contrast', 'meanSat', 'col%', 'dark%', 'blown%', 'mid%', 'entropy', 'edge'];
  const fmt = (v, w) => String(v).padStart(w);
  console.log(head.map((h, i) => (i === 0 ? h.padEnd(34) : h.padStart(i === 1 || i === 2 ? 7 : 9))).join(' '));
  console.log('-'.repeat(120));
  for (const r of rows) {
    if (r.error) { console.log(r.file.slice(-34).padEnd(34), 'ERROR', r.error); continue; }
    console.log([
      r.file.replace(/\\/g, '/').split('/').slice(-2).join('/').padEnd(34),
      fmt(r.meanL, 7), fmt(r.stdL, 7), fmt(r.contrast, 9), fmt(r.meanSat, 9),
      fmt((r.colouredPct * 100).toFixed(1), 9), fmt((r.darkPct * 100).toFixed(1), 9),
      fmt((r.blownPct * 100).toFixed(1), 9), fmt((r.midMass * 100).toFixed(1), 9),
      fmt(r.histEntropy, 9), fmt(r.edgeEnergy, 9),
    ].join(' '));
  }
}
process.exit(0);