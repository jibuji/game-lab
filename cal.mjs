/**
 * cal.mjs — calibration probe for the ground track.
 *
 * The one question this answers: for a surface where I KNOW the aimed target V
 * (because the bake computed it), what value actually LANDS on the framebuffer?
 * `LOSS` in ground-bake.ts claims to be derived from that ratio. If the claim
 * is stale, every tier moves together and the whole value structure is wrong by
 * a constant.
 *
 * Method: for a chosen world point, project it to screen with the live camera,
 * ask the live bake module what V it aimed at there, read the framebuffer at
 * that screen position, and print measured/aimed. Browser args and the boot
 * handshake mirror tools/capture.mjs exactly, because a probe that renders
 * through a different backend than the captures is a probe that lies.
 */
import { spawn } from 'node:child_process';
import { rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = Number(process.env.CDP ?? 9366);
const URL = process.env.URL || 'http://127.0.0.1:5212/';
const W = 1600, H = 900;

const GPU_ARGS = [
  '--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
  '--hide-scrollbars', '--mute-audio', '--force-device-scale-factor=1', '--disable-lcd-text',
];

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].filter(Boolean).find((c) => existsSync(c));
if (!CHROME) { console.log('CHROME NOT FOUND'); process.exit(1); }

const profile = join(process.env.TEMP || '.', `td-cal-${Date.now()}`);
const chrome = spawn(CHROME, [...GPU_ARGS, `--user-data-dir=${profile}`,
  `--remote-debugging-port=${PORT}`, `--window-size=${W},${H}`, 'about:blank'],
  { stdio: ['ignore', 'pipe', 'pipe'] });
let chromeErr = '';
chrome.stderr.on('data', (d) => { chromeErr += d.toString(); });

function cleanup() { try { chrome.kill('SIGKILL'); } catch {} try { rmSync(profile, { recursive: true, force: true }); } catch {} }
process.on('exit', cleanup);
const bail = (m) => { console.log(m); cleanup(); process.exit(1); };
setTimeout(() => bail('WATCHDOG: cal.mjs budget exceeded'), 170000).unref?.();

let version;
for (let i = 0; i < 80; i++) {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) { version = await r.json(); break; } } catch {}
  await sleep(300);
}
if (!version) bail('CHROME: CDP endpoint never came up\n' + chromeErr.slice(-600));
console.log(`[cal] chrome ${version.Browser} -> ${URL}`);

const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let id = 0; const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id != null && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
});
const send = (method, params = {}, sessionId) => {
  const i = ++id; ws.send(JSON.stringify({ id: i, method, params, sessionId }));
  return new Promise((res, rej) => { pending.set(i, { res, rej }); setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error(`CDP timeout ${method}`)); } }, 45000); });
};

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const s = (m, p = {}) => send(m, p, sessionId);

await s('Runtime.enable'); await s('Log.enable'); await s('Page.enable');
await s('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await s('Page.navigate', { url: URL });
await sleep(1200);

async function ev(expr, awaitPromise = true) {
  const r = await s('Runtime.evaluate', { expression: expr, awaitPromise, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) return JSON.stringify({ err: r.exceptionDetails.text, d: r.exceptionDetails.exception?.description });
  return r.result?.value;
}

const booted = JSON.parse(await ev(`(async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    if (window.__td && window.__td.ready) return JSON.stringify({ ok: true });
    if (window.__tdError) return JSON.stringify({ ok: false, err: window.__tdError });
    await new Promise(r => setTimeout(r, 150));
  }
  return JSON.stringify({ ok: false, err: 'timeout' });
})()`));
if (!booted.ok) bail('BOOT FAILED: ' + booted.err);
console.log('[cal] booted');
await sleep(2500);

console.log('live __dbg:', await ev('typeof window.__dbg === "undefined" ? "(removed — the debug hook was a leftover, not a feature)" : JSON.stringify(window.__dbg)'));
console.log('rig orbit  :', await ev('JSON.stringify(window.__td.debug.stage.rig.getOrbit())'));
console.log('stage keys:', await ev('Object.keys(window.__td.debug.stage).join(",")'));
console.log('rig keys  :', await ev('Object.keys(window.__td.debug.stage.rig).join(",")'));
console.log('floor mat :', await ev(`(() => {
  const s = window.__td.debug.stage; let f = null;
  s.scene.traverse(o => { if (o.isMesh && o.material && o.material.vertexColors && o.geometry.type === 'PlaneGeometry') f = o; });
  if (!f) return 'floor not found';
  const g = f.geometry; const col = g.getAttribute('color');
  let mn = 1e9, mx = -1e9, sum = 0;
  for (let i = 0; i < col.count; i++) { const v = col.getX(i); mn = Math.min(mn, v); mx = Math.max(mx, v); sum += v; }
  return JSON.stringify({
    name: f.name || '(anon)', visible: f.visible,
    vertexColor_min: Math.round(mn*1000)/1000, vertexColor_max: Math.round(mx*1000)/1000,
    vertexColor_mean: Math.round((sum/col.count)*1000)/1000,
    matColor: f.material.color.getHexString(), hasMap: !!f.material.map,
    mapMeanDebug: window.__dbg.mapMean,
  });
})()`, false));

/* The whole calibration in one round trip: project world points, ask the live
   bake what it aimed at, read back what landed. */
const out = JSON.parse(await ev(`(async () => {
  const b = await import('${URL}src/render/ground-bake.ts');
  const scene = window.__td.debug.scene;
  const stage = window.__td.debug.stage;
  let cam = stage.camera || null;
  if (!cam && stage.rig) cam = stage.rig.camera || null;
  if (!cam) {
    for (const k of Object.keys(stage)) { const v = stage[k]; if (v && v.isCamera) { cam = v; break; } }
  }
  if (!cam) return JSON.stringify({ ok: false, why: 'no camera handle on stage', keys: Object.keys(stage).join(',') });
  cam.updateMatrixWorld(true);

  const W = 1600, H = 900;
  const project = (x, y, z) => {
    const m = cam.projectionMatrix.elements, v = cam.matrixWorldInverse.elements;
    // world -> view
    const vx = v[0]*x + v[4]*y + v[8]*z + v[12];
    const vy = v[1]*x + v[5]*y + v[9]*z + v[13];
    const vz = v[2]*x + v[6]*y + v[10]*z + v[14];
    // view -> clip
    const cx = m[0]*vx + m[4]*vy + m[8]*vz + m[12];
    const cy = m[1]*vx + m[5]*vy + m[9]*vz + m[13];
    const cw = m[3]*vx + m[7]*vy + m[11]*vz + m[15];
    if (cw <= 0) return null;
    return { fx: (cx/cw * 0.5 + 0.5), fy: (cy/cw * 0.5 + 0.5) };
  };

  /* Bare floor only: OUTSIDE the board footprint (|x|>8.5 or |z-0.4|>6.2), so
     the sample patch cannot contain the road, the buildable plots or a unit.
     Measuring inside the board measures those instead, which is how the first
     pass of this probe came back with a mean of 7.3x against a true 2.4x. */
  const pts = [];
  for (const z of [9, 6, -6, -9]) {
    for (const x of [-11, -9, 9, 11]) {
      const aim = b.bakeFloorV(x, z);
      const p = project(x, 0, z);
      if (!p) { pts.push({ x, z, aim, note: 'behind camera' }); continue; }
      const px = p.fx, py = 1 - p.fy;              // probe() takes GL coords, y up
      const q = window.__td.probe(px, py, 0.012, 0.012);
      const V = Math.max(q.r, q.g, q.b);
      pts.push({ x, z, aim: Math.round(aim * 10) / 10, landed: Math.round(V * 10) / 10, ratio: Math.round((V / Math.max(aim, 0.5)) * 100) / 100 });
    }
  }
  return JSON.stringify({ ok: true, camPos: [cam.matrixWorld.elements[12], cam.matrixWorld.elements[13], cam.matrixWorld.elements[14]].map(v => Math.round(v * 100) / 100), pts });
})()`));

if (!out.ok) { console.log('CALIB FAILED:', out); cleanup(); process.exit(1); }
console.log(`\ncamera world position: ${JSON.stringify(out.camPos)}`);
console.log('\nworld        aimed V   landed V   landed/aimed');
for (const p of out.pts) {
  console.log(
    `x=${String(p.x).padStart(3)} z=${String(p.z).padStart(3)}   ${String(p.aim).padStart(7)}   ${String(p.landed ?? '-').padStart(8)}   ${String(p.ratio ?? p.note).padStart(6)}`
  );
}
const rs = out.pts.filter((p) => p.ratio);
if (rs.length) {
  const mean = rs.reduce((a, p) => a + p.ratio, 0) / rs.length;
  console.log(`\nmean landed/aimed = ${mean.toFixed(2)}x   ->  if this is ~1 the rig is honest;` +
    ` if >1 every surface is landing brighter than it was aimed, and LOSS is stale.`);
  console.log(`implied LOSS.open = ${(1 / mean).toFixed(3)}  (currently 1.0)`);
}

/* Second table: the board interior at PAD-TOP height (y=0.07).
   The buildable plots cover most of the board, so the median landed V of a
   dense sample here IS the pad value — which is what TIER.pad is aiming at
   and what the subject-tier share is made of. */
const board = JSON.parse(await ev(`(() => {
  const stage = window.__td.debug.stage;
  let cam = stage.camera || (stage.rig && stage.rig.camera);
  if (!cam) return JSON.stringify({ ok: false });
  cam.updateMatrixWorld(true);
  const m = cam.projectionMatrix.elements, v = cam.matrixWorldInverse.elements;
  const W = 1600, H = 900;
  const project = (x, y, z) => {
    const vx = v[0]*x + v[4]*y + v[8]*z + v[12];
    const vy = v[1]*x + v[5]*y + v[9]*z + v[13];
    const vz = v[2]*x + v[6]*y + v[10]*z + v[14];
    const cx = m[0]*vx + m[4]*vy + m[8]*vz + m[12];
    const cy = m[1]*vx + m[5]*vy + m[9]*vz + m[13];
    const cw = m[3]*vx + m[7]*vy + m[11]*vz + m[15];
    if (cw <= 0) return null;
    return { fx: cx/cw*0.5 + 0.5, fy: cy/cw*0.5 + 0.5 };
  };
  const vals = [];
  for (let z = -5.4; z <= 5.4; z += 0.45) {
    for (let x = -7.4; x <= 6.4; x += 0.45) {
      const p = project(x, 0.07, z);
      if (!p) continue;
      if (p.fx < 0.05 || p.fx > 0.95 || p.fy < 0.05 || p.fy > 0.95) continue;
      const q = window.__td.probe(1 - p.fx, 1 - p.fy, 0.004, 0.004);
      vals.push(Math.max(q.r, q.g, q.b));
    }
  }
  vals.sort((a, b) => a - b);
  const pc = (f) => Math.round(vals[Math.floor(vals.length * f)] * 10) / 10;
  const band = (lo, hi) => vals.filter(x => x >= lo && x < hi).length / vals.length * 100;
  return JSON.stringify({
    ok: true, n: vals.length,
    p10: pc(0.10), p25: pc(0.25), median: pc(0.50), p75: pc(0.75), p90: pc(0.90), max: pc(0.995),
    pct_ground: Math.round(band(0, 20) * 10) / 10,
    pct_mid: Math.round(band(20, 40) * 10) / 10,
    pct_subject: Math.round(band(40, 70) * 10) / 10,
  });
})()`));
console.log('\n--- BOARD INTERIOR at pad height (pads aim for V44 = subject) ---');
if (!board.ok) console.log('  (no camera)');
else {
  console.log(`  n=${board.n}  p10=${board.p10}  p25=${board.p25}  median=${board.median}  p75=${board.p75}  p90=${board.p90}  p99=${board.max}`);
  console.log(`  share: ground(V<20)=${board.pct_ground}%  mid=${board.pct_mid}%  subject=${board.pct_subject}%`);
  console.log(`  -> median ${board.median} vs aimed 44  => the plots land ${(44/Math.max(board.median,0.5)).toFixed(2)}x DARKER than aimed`);
}

cleanup();
process.exit(0);