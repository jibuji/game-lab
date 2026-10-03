/**
 * review.mjs — the critic harness.
 *
 * The whole project hangs off one claim: this game should be indistinguishable
 * from Slay the Spire 2 to someone who plays both. That's a testable claim only
 * if the test is blind. So this tool builds side-by-side sheets — our render on
 * one side, real StS2 reference on the other — with the labels stripped and the
 * order randomised.
 *
 * The critic sub-agent sees only the sheet. It answers "which is better". It
 * never learns which side is which. A verdict of "tie" is a failure: it means
 * we have not earned our place next to the reference.
 *
 *   node tools/review.mjs sheet <name> <ourShot> <refShot>...   build one sheet
 *   node tools/review.mjs contest <ourShot> <refShot>...         batch it
 *   node tools/review.mjs cat <name> <refShot>                   look at a ref
 */
import { spawn } from 'node:child_process';
import { mkdirSync, existsSync, readdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = resolve(process.argv[1], '../..');
const OUT = join(ROOT, 'review/sheets');
const PORT = 9322;

/* Deterministic per-contest shuffle: same inputs → same sheet, so a critic
   re-run sees the same thing it saw last time and verdicts stay comparable. */
function shuffle(items, seed) {
  let h = 2166136261 >>> 0;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  const out = [...items];
  let state = h || 1;
  for (let i = out.length - 1; i > 0; i--) {
    state = (Math.imul(state, 48271) >>> 0) % 2147483647 || 1;
    const j = state % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const PAGE = `<!doctype html><meta charset="utf-8"><title>sheet</title>
<style>
  html,body{margin:0;background:#101014;}
  .sheet{display:flex;gap:18px;padding:18px;align-items:flex-start;}
  .panel{flex:1;display:flex;flex-direction:column;gap:8px;}
  .frame{background:#000;border:1px solid #2a2a32;border-radius:4px;overflow:hidden;
        display:flex;align-items:center;justify-content:center;min-height:200px;}
  .frame img{max-width:100%;max-height:78vh;display:block;}
  .tag{font:600 13px/1 ui-monospace,monospace;color:#9aa0b0;letter-spacing:.16em;
       text-transform:uppercase;text-align:center;padding:2px 0;}
</style>
<body><div class="sheet" id="sheet"></div>
<script>
window.build = async (entries) => {
  const sheet = document.getElementById('sheet');
  sheet.innerHTML = '';
  for (const e of entries) {
    const p = document.createElement('div');
    p.className = 'panel';
    const f = document.createElement('div'); f.className = 'frame';
    const img = document.createElement('img');
    img.src = e.url;
    const t = document.createElement('div'); t.className = 'tag'; t.textContent = e.tag;
    f.appendChild(img); p.appendChild(f); p.appendChild(t);
    sheet.appendChild(p);
  }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return true;
};
document.title = 'ready';
</script>`;

function chromePath() {
  for (const c of [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`].filter(Boolean)) {
    if (existsSync(c)) return c;
  }
  throw new Error('Chrome not found. Set CHROME_PATH.');
}

let server = null;
async function start() {
  if (server) return server;
  const html = join(ROOT, 'tools/.sheet.html');
  writeFileSync(html, PAGE);
  const profile = join(ROOT, 'tools/.sheet-profile');
  const ch = spawn(chromePath(), [
    '--headless=new', `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=2400,1200',
    'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) { server = { ch, html }; return server; } } catch {}
    await sleep(250);
  }
  throw new Error('sheet chrome never came up');
}

async function shoot(entries, outPath) {
  await start();
  const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id); pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id; pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params }));
  });

  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `file:///${server.html.replace(/\\/g, '/')}` });
  await sleep(600);

  const payload = entries.map((e) => ({
    url: 'data:image/png;base64,' + readFileSync(e.path).toString('base64'),
    tag: e.tag,
  }));
  await send('Runtime.evaluate', { expression: `window.build(${JSON.stringify(payload)})`, awaitPromise: true });

  const w = Math.max(entries.length * 900, 1200);
  await send('Emulation.setDeviceMetricsOverride', {
    width: Math.min(w, 3400), height: 1100, deviceScaleFactor: 1, mobile: false,
  });
  await sleep(350);

  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(outPath, Buffer.from(r.data, 'base64'));
  ws.close();
  return outPath;
}

/** Labels are deliberately contentless: A / B, never "ours" or "reference". */
const TAGS = ['A', 'B', 'C', 'D', 'E', 'F'];

async function sheet(name, ours, refs) {
  const all = [{ path: resolve(ours), isOurs: true }, ...refs.map((r) => ({ path: resolve(r), isOurs: false }))];
  const order = shuffle(all.map((_, i) => i), name);
  const entries = order.map((idx, slot) => ({
    path: all[idx].path, tag: TAGS[slot],
  }));
  const out = join(OUT, `${name}.png`);
  await shoot(entries, out);

  const truth = order.map((idx, slot) => ({ tag: TAGS[slot], isOurs: all[idx].isOurs, file: basename(all[idx].path) }));
  writeFileSync(out.replace(/\.png$/, '.key.json'), JSON.stringify(truth, null, 2));
  console.log(`  ${out}`);
  console.log(`  key: ${truth.map((t) => `${t.tag}=${t.isOurs ? 'ours' : 'ref'}`).join(' ')}   <- DO NOT SHOW THE CRITIC`);
  return out;
}

const cmd = process.argv[2];
const a = process.argv.slice(3);

if (cmd === 'sheet') {
  const [name, ours, ...refs] = a;
  if (!ours) throw new Error('usage: review.mjs sheet <name> <ourShot> <refShot>...');
  await sheet(name, ours, refs);
} else if (cmd === 'contest') {
  // contest <ourShot> <refShot>...  -> one sheet per ours/ref pair group
  const ours = a[0];
  const refs = a.slice(1);
  mkdirSync(OUT, { recursive: true });
  const shots = existsSync(ours) && !ours.endsWith('.png')
    ? readdirSync(ours).filter((f) => f.endsWith('.png')).map((f) => join(ours, f))
    : [ours];
  const refshots = refs.length === 1 && existsSync(refs[0]) && !refs[0].endsWith('.png')
    ? readdirSync(refs[0]).filter((f) => f.endsWith('.png')).map((f) => join(refs[0], f))
    : refs;
  for (const s of shots) await sheet(`c-${basename(s, '.png')}`, s, refshots);
} else {
  console.log('usage: review.mjs sheet <name> <ourShot> <refShot>... | contest <shotDir> <refDir>');
}
process.exit(0);