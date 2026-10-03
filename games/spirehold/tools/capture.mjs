/**
 * capture.mjs — deterministic screenshot harness for visual review.
 *
 * Launches an ISOLATED headless Chrome (its own temp profile, separate port)
 * so it never touches the user's everyday browser. Enables hardware GL via
 * ANGLE/D3D11 so post-processing matches what a real player sees.
 *
 * Usage:
 *   node tools/capture.mjs --out shots/ --scene all --w 1600 --h 900
 *
 * Exits non-zero if any scene fails to capture.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
].filter(Boolean);

function findChrome() {
  for (const c of CHROME_CANDIDATES) if (existsSync(c)) return c;
  throw new Error('Chrome not found. Set CHROME_PATH.');
}

/* ---------- args ---------- */
const argv = process.argv.slice(2);
const arg = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const flag = (k) => argv.includes(`--${k}`);

const OUT = resolve(arg('out', 'shots'));
const SCENE = arg('scene', 'all');
const W = parseInt(arg('w', '1600'), 10);
const H = parseInt(arg('h', '900'), 10);
const BASE = arg('url', 'http://127.0.0.1:5173/');
const PORT = parseInt(arg('port', '9333'), 10);
const SETTLE = parseInt(arg('settle', '900'), 10);
const TIMEOUT = parseInt(arg('timeout', '45000'), 10);

// Default ANGLE/D3D11 path is intentionally kept: it is the same backend the
// game uses when the player opens it on Windows, so captures are faithful.
// Forcing --use-angle=gl would render through OpenGL instead and drift.
const GPU_ARGS = [
  '--headless=new',
  '--enable-gpu',
  '--ignore-gpu-blocklist',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-background-networking',
  '--hide-scrollbars',
  '--mute-audio',
  '--force-device-scale-factor=1',
  '--disable-lcd-text',
];

mkdirSync(OUT, { recursive: true });

/* ---------- boot isolated headless chrome ---------- */
const profile = join(process.env.TEMP || '.', `td-capture-profile-${Date.now()}`);
const chrome = spawn(findChrome(), [
  ...GPU_ARGS,
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${PORT}`,
  `--window-size=${W},${H}`,
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

let chromeErr = '';
chrome.stderr.on('data', (d) => { chromeErr += d.toString(); });

async function waitForEndpoint() {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch { /* not up yet */ }
    await sleep(300);
  }
  throw new Error(`Chrome debug endpoint never came up on ${PORT}.\n${chromeErr.slice(-800)}`);
}

function cleanup() {
  try { chrome.kill('SIGKILL'); } catch { /* already gone */ }
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* best effort */ }
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

const version = await waitForEndpoint();
const wsUrl = version.webSocketDebuggerUrl;

console.log(`[capture] chrome ${version.Browser}  ->  ${BASE}`);

/* ---------- minimal CDP client over the browser websocket ---------- */
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id != null && this.pending.has(msg.id)) {
        const { resolve: res, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : res(msg.result);
      } else if (msg.method) {
        (this.listeners.get(msg.method) || []).forEach((fn) => fn(msg.params));
      }
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });
    return new CDP(ws);
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rej(new Error(`CDP timeout: ${method}`));
        }
      }, TIMEOUT);
    });
  }
}

const cdp = await CDP.connect(wsUrl);
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

const send = (m, p = {}) => cdp.send(m, p, sessionId);

/* ---------- console + error surfacing ---------- */
const consoleLines = [];
await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
cdp.on('Runtime.consoleAPICalled', (p) => {
  const text = (p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ');
  consoleLines.push(`[${p.type}] ${text}`);
  if (p.type === 'error' || p.type === 'warning') console.log(`  ! ${text}`);
});
cdp.on('Runtime.exceptionThrown', (p) => {
  const d = p.exceptionDetails;
  consoleLines.push(`[exception] ${d.text} ${d.exception?.description || ''}`);
  console.log(`  !! ${d.text} ${d.exception?.description || ''}`);
});
cdp.on('Log.entryAdded', (p) => {
  consoleLines.push(`[log:${p.entry.level}] ${p.entry.text}`);
  if (p.entry.level === 'error') console.log(`  !! ${p.entry.text}`);
});

/* ---------- navigate ---------- */
await send('Emulation.setDeviceMetricsOverride', {
  width: W, height: H, deviceScaleFactor: 1, mobile: false,
});
await send('Page.navigate', { url: BASE });
await sleep(1200);

/* ---------- wait for the game to signal readiness ---------- */
async function evaluate(expr, awaitPromise = true) {
  const r = await send('Runtime.evaluate', {
    expression: expr, awaitPromise, returnByValue: true, userGesture: true,
  });
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
  }
  return r.result?.value;
}

const booted = await evaluate(`(async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    if (window.__td && window.__td.ready) return true;
    if (window.__tdError) return false;
    await new Promise(r => setTimeout(r, 120));
  }
  return false;
})()`).catch((e) => { console.log('  boot wait failed:', e.message); return false; });

if (!booted) {
  console.log('[capture] FAILED to boot. Console output:');
  consoleLines.forEach((l) => console.log('   ', l));
  process.exitCode = 1;
} else {
  /* ---------- run each requested scene ---------- */
  const scenes = SCENE === 'all' ? await evaluate('window.__td.scenes') : SCENE.split(',');

  for (const scene of scenes) {
    try {
      await evaluate(`window.__td.capture('${scene}')`);
      await sleep(SETTLE);
      const { data } = await send('Page.captureScreenshot', {
        format: 'png', captureBeyondViewport: false, optimizeForSpeed: false,
      });
      const file = join(OUT, `${scene}.png`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      const stats = await evaluate('window.__td.stats ? window.__td.stats() : null');
      console.log(`[capture] ${file}  ${stats ? JSON.stringify(stats) : ''}`);
    } catch (e) {
      console.log(`[capture] scene "${scene}" FAILED: ${e.message}`);
      process.exitCode = 1;
    }
  }

  if (consoleLines.some((l) => l.startsWith('[error]') || l.startsWith('[exception]'))) {
    console.log('[capture] page reported errors — see above');
    process.exitCode = 1;
  }
}

cleanup();
process.exit(process.exitCode || 0);
