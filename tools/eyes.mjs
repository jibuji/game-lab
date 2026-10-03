/**
 * eyes.mjs - render an image as a coarse colour grid in the terminal.
 *
 * The chrome work is a judgement about how a reference LOOKS, and this agent
 * cannot view images directly. So this prints the picture as text: a block
 * character per cell, chosen from a small ramp keyed on luminance, plus the
 * hue bucket as a letter. That is enough to see where the bar is, how tall it
 * is, what sits on it, and how many type tiers there are.
 *
 *   node tools/eyes.mjs reference/sts2-1.jpg --cols 96 --rows 40
 *   node tools/eyes.mjs shots/chrome/chrome.png --crop 0,0,1600,120 --cols 120 --rows 20
 */
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const file = argv.find((a) => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--cols'
  && argv[argv.indexOf(a) - 1] !== '--rows' && argv[argv.indexOf(a) - 1] !== '--crop'
  && argv[argv.indexOf(a) - 1] !== '--port');
if (!file) { console.error('usage: node tools/eyes.mjs <image> [--cols N] [--rows N] [--crop x,y,w,h]'); process.exit(2); }
const COLS = parseInt(arg('cols', '96'), 10);
const ROWS = parseInt(arg('rows', '40'), 10);
const CROP = arg('crop', '0,0,0,0').split(',').map(Number);

function chromePath() {
  for (const c of [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`].filter(Boolean)) {
    if (existsSync(c)) return c;
  }
  throw new Error('Chrome not found. Set CHROME_PATH.');
}

const PORT = parseInt(arg('port', '9356'), 10);
const profile = mkdtempSync(join(tmpdir(), 'eyes-'));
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

const abs = resolve(file);
if (!existsSync(abs)) { console.error('missing: ' + abs); process.exit(2); }
const kind = /\.jpe?g$/i.test(abs) ? 'jpeg' : 'png';
const dataUrl = `data:image/${kind};base64,` + readFileSync(abs).toString('base64');

const grid = await evaluate(`(async () => {
  const img = new Image();
  img.src = ${JSON.stringify(dataUrl)};
  await img.decode();
  const W0 = img.naturalWidth, H0 = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = W0; c.height = H0;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, W0, H0).data;
  const crop = ${JSON.stringify(CROP)};
  const cx = crop[2] ? crop[0] : 0, cy = crop[2] ? crop[1] : 0;
  const cw = crop[2] ? crop[2] : W0, ch = crop[3] ? crop[3] : H0;
  const COLS = ${COLS}, ROWS = ${ROWS};
  const out = { W0, H0, cx, cy, cw, ch, rows: [] };
  const ramp = ' .:-=+*#%@';
  for (let ry = 0; ry < ROWS; ry++) {
    let line = '', hues = '', hexes = '';
    const y0 = cy + Math.floor(ry * ch / ROWS), y1 = cy + Math.floor((ry+1) * ch / ROWS);
    for (let rx = 0; rx < COLS; rx++) {
      const x0 = cx + Math.floor(rx * cw / COLS), x1 = cx + Math.floor((rx+1) * cw / COLS);
      // average the cell
      let R=0,G=0,B=0,A=0,n=0;
      for (let y=y0; y<Math.max(y0+1,y1); y+=Math.max(1,Math.floor((y1-y0)/4))) {
        for (let x=x0; x<Math.max(x0+1,x1); x+=Math.max(1,Math.floor((x1-x0)/4))) {
          const i=(y*W0+x)*4; R+=d[i]; G+=d[i+1]; B+=d[i+2]; A+=d[i+3]; n++;
        }
      }
      R/=n; G/=n; B/=n; A/=n;
      const L = (0.2126*R + 0.7152*G + 0.0722*B)/255;
      const mx = Math.max(R,G,B), mn = Math.min(R,G,B);
      const sat = mx===0?0:(mx-mn)/mx;
      let h=0;
      if (mx!==mn) {
        const dd=mx-mn;
        if (mx===R) h=((G-B)/dd)%6; else if (mx===G) h=(B-R)/dd+2; else h=(R-G)/dd+4;
        h=((h*60)+360)%360;
      }
      line += ramp[Math.min(9, Math.floor(L*10))];
      // hue letter: r=warm/red o=orange y=yellow g=green c=cyan b=blue p=purple m=magenta n=neutral(low sat)
      let hl;
      if (sat < 0.14) hl = (L>0.55?'W':L>0.3?'-':'.');
      else if (h<15||h>=345) hl='r';
      else if (h<45) hl='o';
      else if (h<70) hl='y';
      else if (h<160) hl='g';
      else if (h<200) hl='c';
      else if (h<260) hl='b';
      else if (h<300) hl='p';
      else hl='m';
      hues += hl;
      const hx = v=>Math.round(v).toString(16).padStart(2,'0');
      hexes += (rx%6===0 ? (hx(R)+hx(G)+hx(B)) : '   ');
    }
    out.rows.push({ ramp: line, hue: hues, hex: hexes });
  }
  return out;
})()`);

try { chrome.kill('SIGKILL'); } catch {}
console.log(`${file}  ${grid.W0}x${grid.H0}  crop=${grid.cx},${grid.cy} ${grid.cw}x${grid.ch}  cell=${(grid.cw/grid.rows.length).toFixed(0)}px wide`);
console.log('  LUMINANCE'.padEnd(12) + 'HUE BUCKETS'.padEnd(COLS+2) + 'HEX every 6 cells');
for (const r of grid.rows) {
  console.log('  ' + r.ramp + '  ' + r.hue + ' ' + r.hex);
}
