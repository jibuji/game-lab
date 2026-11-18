/**
 * probe-ring.mjs — issue #132 red/green probe (upgraded tower invisible on board).
 *
 * Drives the live game (vite dev server on 127.0.0.1:5213) in isolated headless
 * Chrome over CDP — same rig as tools/capture.mjs, at 1280x720. It freezes the
 * sim (no enemies, no wave spawn), hides all chrome, shows the warden's placed
 * range ring, then upgrades that tower twice (I->II->III: the only path with a
 * range change on every tier, 3.4 -> 3.6 -> 3.8 — the largest range delta any
 * upgrade in the roster offers) and measures two independent observables:
 *
 *   1. GEOMETRY — the placed ring mesh's RingGeometry.parameters.outerRadius,
 *      read off the live scene graph.
 *   2. PIXELS — a projected crop around the tower, before vs after the paid
 *      upgrade: changed-pixel count and cyan-ring pixel count (accent #7fd4ff
 *      at ring opacity), counted from the saved PNGs, not eyeballed.
 *
 * Usage: node probe-ring.mjs --expect red|green [--out PNG-PREFIX]
 *   red   : asserts the bug shape   — geometry unchanged, crop pixels identical.
 *   green : asserts the fix         — geometry at 3.8, ring pixels grew.
 * Exit 0 = the assertion held; exit 1 = it did not (or the rig failed).
 */
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { decodePng, encodePng } from '../../tools/lib/png.mjs';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
].filter(Boolean);

const argv = process.argv.slice(2);
const arg = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const EXPECT = arg('expect', '');
if (EXPECT !== 'red' && EXPECT !== 'green' && EXPECT !== 'stability') {
  console.error('usage: node probe-ring.mjs --expect red|green|stability [--out PNG-PREFIX]');
  process.exit(2);
}
const PNG_PREFIX = arg('out', `ring-${EXPECT}`);
const W = 1280, H = 720;
const PORT = 9445;
const BASE = arg('url', 'http://127.0.0.1:5213/');
const TIMEOUT = 45000;

const profile = join(process.env.TEMP || '.', `td-probe132-${Date.now()}`);
const chrome = spawn(CHROME_CANDIDATES.find((c) => existsSync(c)), [
  '--headless=new', '--enable-gpu', '--ignore-gpu-blocklist',
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--disable-background-networking', '--hide-scrollbars', '--mute-audio',
  '--force-device-scale-factor=1', '--disable-lcd-text',
  process.env.CHROME_CAPTURE_NO_SANDBOX === '1' ? '--no-sandbox' : '',
  process.env.CHROME_CAPTURE_NO_SANDBOX === '1' ? '--disable-gpu-sandbox' : '',
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${PORT}`,
  `--window-size=${W},${H}`,
  'about:blank',
].filter(Boolean), { stdio: ['ignore', 'pipe', 'pipe'] });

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

/* ---------- CDP client: same minimal shape as capture.mjs ---------- */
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

const version = await waitForEndpoint();
console.log(`[probe] chrome ${version.Browser} -> ${BASE}`);
const cdp = await CDP.connect(version.webSocketDebuggerUrl);
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
const send = (m, p = {}) => cdp.send(m, p, sessionId);

const consoleLines = [];
await send('Runtime.enable');
await send('Page.enable');
cdp.on('Runtime.consoleAPICalled', (p) => {
  const text = (p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ');
  consoleLines.push(`[${p.type}] ${text}`);
  if (p.type === 'error') console.log(`  ! ${text}`);
});
cdp.on('Runtime.exceptionThrown', (p) => {
  const d = p.exceptionDetails;
  consoleLines.push(`[exception] ${d.text} ${d.exception?.description || ''}`);
  console.log(`  !! ${d.text} ${d.exception?.description || ''}`);
});

await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: BASE });
await sleep(1200);

async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
  }
  return r.result?.value;
}

/* ---------- boot: wait for the harness, then for the unit rebuild pass ---------- */
const booted = await evaluate(`(async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    if (window.__td && window.__td.ready) return true;
    if (window.__tdError) return false;
    await new Promise(r => setTimeout(r, 120));
  }
  return false;
})()`);
if (!booted) {
  console.log('[probe] FAILED to boot. Console output:');
  consoleLines.forEach((l) => console.log('   ', l));
  process.exit(1);
}
// The tower nodes are torn down and remade once sprites finish loading
// (battlefield.rebuildUnits). The ring this probe measures has to be the
// post-rebuild one, so wait until the fallback set has been re-evaluated —
// but the painted PNGs are not in this repo (they live on OSS), so a missing
// asset keeps `fallbacks` non-empty forever. Cap the wait; the ring is
// geometry and does not need the art.
const spritesSettled = await evaluate(`(async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 3000) {
    const bf = window.__td.debug.battlefield;
    if (bf && bf.fallbacks.length === 0) return true;
    await new Promise(r => setTimeout(r, 200));
  }
  return false;
})()`);
console.log(`[probe] sprites settled (fallbackUnits empty): ${spritesSettled}`);
await sleep(400);

/* ---------- freeze the sim, hide chrome, show the warden's ring, frame it ---------- */
const setup = await evaluate(`(() => {
  const d = window.__td.debug;
  let w = null;
  for (const t of d.combat.state.towers.values()) if (t.spec.id === 'warden') w = t;
  if (!w) return { error: 'no warden on the board' };
  // Freeze: no wave spawns (the wave's spawn schedule lives outside the
  // enemies map — clearing it alone leaves the queue draining), no enemies,
  // no firing. spawnQueue is TS-private, a runtime field: the probe reads
  // and drains it directly. interWaveTimer pinned so the cleared board never
  // summons the next wave mid-measurement.
  d.combat.state.enemies.clear();
  d.combat.spawnQueue.length = 0;
  d.combat.state.interWaveTimer = 1e9;
  window.__td.chrome(false);
  document.getElementById('ui').style.visibility = 'hidden';
  // Same write showRange does for a selected tower; the probe needs the ring
  // visible to count its pixels.
  d.battlefield.showRange(w.id);
  // Distance 14, not 11: the camera's fov is 34, so the visible height at the
  // target plane is ~0.61*d world units. The ring this tower can reach after
  // its upgrades is 3.8 units across (~7.2 vertical at this pitch); at 11 the
  // grown ring's top arc leaves the frame and the pixel count loses the very
  // arc that proves the fix.
  window.__td.rig({ yaw: 0.2, pitch: 1.25, distance: 14, target: [w.x, 0, w.z] });
  d.stage.rig.snap();
  // Freeze the rig entirely: update() runs every frame even for a snapped
  // camera, and any sub-pixel drift it applies would smear every high-contrast
  // edge in the crop and drown the ring measurement in noise.
  d.stage.rig.enabled = false;
  return { id: w.id, x: w.x, z: w.z, level: w.level, range: w.spec.range };
})()`);
if (setup.error) { console.log(`[probe] setup failed: ${setup.error}`); process.exit(1); }
console.log(`[probe] warden ${setup.id} at (${setup.x},${setup.z}) level=${setup.level} range=${setup.range}`);
await sleep(600);

/* ---------- locate the placed ring mesh + project its crop ---------- */
function ringReadExpr() {
  return `(() => {
  const d = window.__td.debug;
  const w = [...d.combat.state.towers.values()].find(t => t.spec.id === 'warden');
  const V = d.scene.position.constructor;
  const v = new V();
  let ring = null;
  d.scene.traverse((o) => {
    if (ring || !o.isMesh) return;
    if (o.geometry?.type !== 'RingGeometry') return;
    o.parent.getWorldPosition(v);
    if (Math.hypot(v.x - w.x, v.z - w.z) < 0.05) ring = o;
  });
  if (!ring) return { error: 'placed ring mesh not found in scene' };
  const cam = d.stage.camera;
  const proj = (x, y, z) => {
    const p = new V(x, y, z).project(cam);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight };
  };
  const gp = ring.geometry.parameters;
  // Crop: the projected ring bbox sized from the LARGEST range this tower's
  // upgrade chain can reach, plus margin — sized from the current radius the
  // after-capture would outgrow it (the ring is the thing that moves) and the
  // new outer arc would fall outside the counted area. Both captures use the
  // same box, so a diff inside it is only what the upgrade changed.
  const maxRange = Math.max(w.spec.range, ...(w.spec.upgrades ?? []).map(u => u.modifiers.range ?? w.spec.range));
  const R = maxRange + 0.45;
  const pts = [proj(w.x - R, 0, w.z), proj(w.x + R, 0, w.z), proj(w.x, 0, w.z - R), proj(w.x, 0, w.z + R), proj(w.x, 0, w.z)];
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const box = {
    x0: Math.max(0, Math.floor(Math.min(...xs))),
    x1: Math.min(innerWidth - 1, Math.ceil(Math.max(...xs))),
    y0: Math.max(0, Math.floor(Math.min(...ys))),
    y1: Math.min(innerHeight - 1, Math.ceil(Math.max(...ys))),
  };
  return {
    box, towerScreen: pts[4],
    ring: { inner: gp.innerRadius, outer: gp.outerRadius, thetaSegs: gp.thetaSegments,
            verts: ring.geometry.attributes.position.count,
            visible: ring.visible, opacity: ring.material.opacity },
  };
})()`;
}
const beforeRead = await evaluate(ringReadExpr());
if (beforeRead.error) { console.log(`[probe] ${beforeRead.error}`); process.exit(1); }
console.log(`[probe] BEFORE ring: outer=${beforeRead.ring.outer} inner=${beforeRead.ring.inner} verts=${beforeRead.ring.verts} opacity=${beforeRead.ring.opacity} crop=[${beforeRead.box.x0},${beforeRead.box.y0}..${beforeRead.box.x1},${beforeRead.box.y1}]`);

/* ---------- noise floor: two quiet frames, nothing changed between them ---------- */
// The before/after diff is only meaningful against what two UNCHANGED frames
// already differ by (post chain, antialiasing, any residual sim motion).
await sleep(500);
const stabA = await capturePng(resolve(`${PNG_PREFIX}-stab-a.png`));
await sleep(500);
const stabB = await capturePng(resolve(`${PNG_PREFIX}-stab-b.png`));
const stab = analyze(stabA.file, stabB.file, beforeRead.box, beforeRead.towerScreen, resolve(`${PNG_PREFIX}-diff.png`));
console.log(`[probe] NOISE FLOOR (two quiet frames): changed=${stab.changed} changedOutsideDisc=${stab.changedOutsideDisc} cyan ${stab.cyanBefore}->${stab.cyanAfter} bbox=${JSON.stringify(stab.bbox)} hist(d>10/20/40/80)=${JSON.stringify(stab.hist)} samples=${JSON.stringify(stab.samples)}`);
if (EXPECT === 'stability') process.exit(0);

/* ---------- screenshot, verified non-flat ---------- */
async function capturePng(file) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const buf = Buffer.from(data, 'base64');
    const img = decodePng(buf);
    // Flatness guard, same intent as capture.mjs: a blank frame is not evidence.
    let sum = 0, sum2 = 0, n = img.width * img.height;
    for (let i = 0; i < n; i++) {
      const l = (img.data[i * 4] * 0.299 + img.data[i * 4 + 1] * 0.587 + img.data[i * 4 + 2] * 0.114);
      sum += l; sum2 += l * l;
    }
    const mean = sum / n;
    const sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
    writeFileSync(file, buf);
    if (sd > 2.0) return { file, mean: mean.toFixed(1), sd: sd.toFixed(1), w: img.width, h: img.height };
    console.log(`[probe] frame came back flat (sd=${sd.toFixed(2)}) — re-taking (${attempt})`);
    await sleep(400);
  }
  throw new Error('screenshot stayed flat after 3 attempts');
}

const beforePng = await capturePng(resolve(`${PNG_PREFIX}-before.png`));
console.log(`[probe] saved ${beforePng.file} (${beforePng.w}x${beforePng.h}, meanL=${beforePng.mean} sd=${beforePng.sd})`);

/* ---------- the paid upgrade: the exact call the popover makes ---------- */
const upg = await evaluate(`(() => {
  const d = window.__td.debug;
  const w = [...d.combat.state.towers.values()].find(t => t.spec.id === 'warden');
  const before = { level: w.level, range: w.spec.range };
  const r1 = d.controller.upgradeTower(w.id);
  const r2 = d.controller.upgradeTower(w.id);
  const t = d.combat.state.towers.get(w.id);
  d.stage.rig.snap();
  return { before, r1, r2, after: { level: t.level, range: t.spec.range } };
})()`);
console.log(`[probe] upgradeTower: ${JSON.stringify(upg)}`);
if (!upg.r1 || !upg.r2) { console.log('[probe] upgrades refused — rig cannot afford the path it must drive'); process.exit(1); }
await sleep(500);

const afterRead = await evaluate(ringReadExpr());
if (afterRead.error) { console.log(`[probe] ${afterRead.error}`); process.exit(1); }
console.log(`[probe] AFTER  ring: outer=${afterRead.ring.outer} inner=${afterRead.ring.inner} verts=${afterRead.ring.verts} opacity=${afterRead.ring.opacity}`);
const afterPng = await capturePng(resolve(`${PNG_PREFIX}-after.png`));
console.log(`[probe] saved ${afterPng.file} (${afterPng.w}x${afterPng.h}, meanL=${afterPng.mean} sd=${afterPng.sd})`);

/* ---------- pixel analysis: cropped, counted ---------- */
function analyze(pa, pb, box, tower, diffFile) {
  const A = decodePng(readFileSync(pa));
  const B = decodePng(readFileSync(pb));
  let changed = 0, changedOutsideDisc = 0, cyanBefore = 0, cyanAfter = 0;
  let bx0 = 1e9, bx1 = -1, by0 = 1e9, by1 = -1;
  // The plinth's emissive accent band and the muzzle crown sit within ~45px of
  // the tower centre; both are identical before/after, so the cyan count
  // excludes that disc to measure the range ring alone.
  const discR2 = 45 * 45;
  const diff = diffFile ? Buffer.from(A.data) : null;
  const samples = [];
  for (let y = box.y0; y <= box.y1; y++) {
    for (let x = box.x0; x <= box.x1; x++) {
      const i = (y * A.width + x) * 4;
      const r = A.data[i], g = A.data[i + 1], b = A.data[i + 2];
      const r2 = B.data[i], g2 = B.data[i + 1], b2 = B.data[i + 2];
      const dx = x - tower.x, dy = y - tower.y;
      const outsideDisc = dx * dx + dy * dy > discR2;
      const cyanA = (b - r) > 25 && (g - r) > 12;
      const cyanB = (b2 - r2) > 25 && (g2 - r2) > 12;
      if (outsideDisc) {
        if (cyanA) cyanBefore++;
        if (cyanB) cyanAfter++;
      }
      const dmax = Math.max(Math.abs(r - r2), Math.abs(g - g2), Math.abs(b - b2));
      if (dmax > 10) {
        changed++;
        if (outsideDisc) changedOutsideDisc++;
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
        if (diff) { diff[i] = 255; diff[i + 1] = 0; diff[i + 2] = 0; diff[i + 3] = 255; }
      }
      // Strong deltas are real motion, not pipeline jitter — mark them cyan so
      // the two classes are separable in the diff image.
      if (diff && dmax > 40) {
        diff[i] = 0; diff[i + 1] = 255; diff[i + 2] = 255; diff[i + 3] = 255;
        if (samples.length < 6) samples.push({ x, y, a: [r, g, b], b: [r2, g2, b2], d: dmax });
      }
    }
  }
  if (diffFile) writeFileSync(diffFile, encodePng(A.width, A.height, diff));
  const hist = { 11: 0, 21: 0, 41: 0, 81: 0 };
  for (let y = box.y0; y <= box.y1; y++) {
    for (let x = box.x0; x <= box.x1; x++) {
      const i = (y * A.width + x) * 4;
      const dmax = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]));
      if (dmax > 80) hist[81]++;
      else if (dmax > 40) hist[41]++;
      else if (dmax > 20) hist[21]++;
      else if (dmax > 10) hist[11]++;
    }
  }
  return { changed, changedOutsideDisc, cyanBefore, cyanAfter, bbox: [bx0, by0, bx1, by1], hist, samples };
}
const pixels = analyze(beforePng.file, afterPng.file, beforeRead.box, beforeRead.towerScreen, resolve(`${PNG_PREFIX}-diff.png`));
console.log(`[probe] PIXELS crop-diff: changed=${pixels.changed} changedOutsideDisc=${pixels.changedOutsideDisc} cyanBefore=${pixels.cyanBefore} cyanAfter=${pixels.cyanAfter} cyanDelta=${pixels.cyanAfter - pixels.cyanBefore}`);

/* ---------- red/green verdict ---------- */
const geoBefore = beforeRead.ring.outer;
const geoAfter = afterRead.ring.outer;
let pass;
if (EXPECT === 'red') {
  // Bug shape: the player paid, the spec moved, the board did not.
  pass = geoBefore === geoAfter && pixels.changed < 10 && pixels.cyanAfter === pixels.cyanBefore;
  console.log(`[probe] RED verdict: pass=${pass} (geometry ${geoBefore}->${geoAfter}, changed=${pixels.changed}, cyan ${pixels.cyanBefore}->${pixels.cyanAfter})`);
} else {
  // Fix shape: geometry follows the paid spec, the ring visibly grows.
  const expected = upg.after.range;
  pass = geoAfter === expected && geoBefore !== geoAfter
      && pixels.changed > 30 && pixels.cyanAfter > pixels.cyanBefore + 20;
  console.log(`[probe] GREEN verdict: pass=${pass} (geometry ${geoBefore}->${geoAfter}, expected ${expected}; changed=${pixels.changed}, cyan ${pixels.cyanBefore}->${pixels.cyanAfter})`);
}
process.exit(pass ? 0 : 1);
