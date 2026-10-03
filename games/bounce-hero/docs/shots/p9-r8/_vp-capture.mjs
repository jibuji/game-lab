#!/usr/bin/env node
// R6 asks for four things and nothing else. The probes are the deliverable; the PNGs only show them.
//   r6.edge   THE TOP-BAR BACKDROP. "How close is the nearest thing just outside a control to the
//             control's own silhouette?" Measured as CIE76 dE*ab between every pixel of a control's
//             outer solid ring and every pixel in the 3..14px band just outside it, on ONE frame. A
//             two-frame diff is illegal here: the world animates, so a diff measures motion, not
//             adjacency. Reports min / p05 / p50 per control and names the single worst crossing.
//   r6.rhythm every adjacent spacing in the top bar: row 1, row 2 AND row-to-row, plus the left inset.
//   r6.groups the two bottom chips as a GROUP: the tight tier inside a chip vs the wide tier between.
//   r6.glyph  the help "?" against the trophy, with the same ink measurement R5 used for the wave
//             plate: natural palette -> the glyph fill box; probe-only white button -> the ink
//             outline box; the ring is (ink - fill) / 2 in CSS px.
// The R5 probe body is carried over VERBATIM so the before/after regression table is one probe, not two.
// R6 also re-runs R4's bossVsRow2 coupling: local/index.html pins the BOSS bar at safeTop+114 with
// !important, and R6 moves the top bar's rows, so that pair is re-measured, not assumed.
//
// P9-R5 evidence helper, extended for round 6. Viewport-controlled UI captures + the R5 and R6 probes, on
// a self-owned Chrome. Derived from docs/shots/p9-r4/_vp-capture.mjs, which already records the traps
// this repo keeps hitting:
//   * own headless Chrome on its own CDP port (parallel agents share :9222 and its stale tabs make
//     Page.captureScreenshot ambiguous)
//   * narrow viewports MUST go through Emulation.setDeviceMetricsOverride (Chrome desktop min window
//     width is 500)
//   * screenshots use fromSurface:true (fromSurface:false returns a frozen blank frame)
//   * every scene retries, and ensureBh() runs before each attempt: Vite full-reloads on ANY watched-file
//     change and other agents are editing files in this repo right now, so `window.__bh` can vanish mid-run
//
// R5 asks for four things and nothing else. The probes are the deliverable; the PNGs only show them.
//   r5.wave   the "1/30" readout as a TYPE SPECIFICATION, per text node: the font family the browser
//             resolved (computed value AND which family actually drew each glyph, by canvas width diff),
//             font-size, font-weight, the ink stroke in px (first text-shadow offset) and in em, the
//             DOM baseline y (zero-height inline-block strut), and the container's box. The four
//             numbers the brief demands — family / size / stroke-width / baseline y — come out of here.
//   r5.ink    PIXEL-measured stroke + cap height. A 4x capture of the plate, analysed twice: once on
//             the natural palette (white fill on the ink plate -> the FILL box) and once on a probe-only
//             inverted backdrop (white plate -> only the dark outline survives -> the OUTLINE box and the
//             per-row outline run widths). Two independent derivations of the same stroke width:
//             k_direct = narrowest dark run, k_derived = (outlineBoxH - fillBoxH) / 2. Probe-only styles
//             are reverted in the same call; nothing ships.
//   r5.occ    "被建筑覆盖的像素占比". The world canvas is WebGL and animates, so a plain before/after
//             screenshot diff is not a measurement (the world moves between the two frames). Instead the
//             plate is repainted with two sentinel colours that no world pixel can produce, the frame is
//             read back, and occluded% = 1 - (sentinel pixels inside the plate's painted area). The
//             classifier is chromatic (r≈b, g≈0) because #vignette sits ABOVE the HUD and multiplies the
//             corner. Backed by a DOM hit-test grid (elementFromPoint, pointer-events forced on).
//   r5.footer the ammo chip + hero HP chip pair: heights, radius/border/shadow, group centring, and the
//             vertical centring of the digits inside each chip.
// R3/R4's assertions (hint strip never overlaps another HUD leaf; currency capsule intact; one control
// size) are kept as regression guards — those wins must not be thrown away this round.
//
// R5 asked for four things; those probes (r5.wave / r5.ink / r5.occ / r5.footer) still run unchanged, as
// regression guards — those wins must not be thrown away this round.
//
// R7 keeps the R5 and R6 probe bodies VERBATIM (they ARE the regression table) and adds:
//   r7.edgeBottom  the same dE edge probe, run on the BOTTOM pair — the two chips the R6 blind read as
//                  dE 0.0 and 6.2. Same band, same masking, same metric; only the clip moves.
//   r7.ring        the adaptive ring itself: the live --ring / resolved border colour per control, the
//                  band L* distribution, and the max-min dE score of BOTH candidates recomputed from the
//                  same frame — so the page's choice is checked against the rule, not trusted.
//   r7.mark        the trophy against the "?" as two MARKS: box, ink coverage and mean luminance inside
//                  their own 48px keys, 4x, on the real frame. "Same visual weight" is a number here
//                  or it is an opinion.
//   r7.center      the bottom pair's GROUP centre against the VIEWPORT centre, all three frame sizes
//                  (the R6 blind charged the right-hand chip 43.5px of offset; this separates the
//                  group's geometry from the group's placement).
//
// Usage:
//   node docs/shots/p9-r7/_vp-capture.mjs --w 2208 --h 968  --tag before-2208 --phase before --scenes start,aim
//   node docs/shots/p9-r7/_vp-capture.mjs --w 2208 --h 968  --tag after-2208  --phase after  --scenes start,aim,boss,lv3,lv8,lv15
//   node docs/shots/p9-r7/_vp-capture.mjs --w 2241 --h 1115 --tag after-2241  --phase after  --scenes start,aim,boss
//   node docs/shots/p9-r7/_vp-capture.mjs --w 390  --h 844  --tag after-phone --phase after  --scenes start,aim,boss
//   ... --adapt-off   pin --ring to the light candidate everywhere: the controlled "before" of target 1
//   ... --scrim-off   hide R6's .topscrim (regression check that the bar still passes without it)
import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { makeA11yStats } from "./_a11y-probe.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = HERE;
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CDP_PORT = process.env.P9_CDP_PORT || "9452"; // own Chrome: never the shared 9222 (nor R5's 9448, R4's 9446)
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function parseArgs(argv) {
  const o = { w: 1280, h: 720, dsf: 1, tag: "shot", phase: "run", scenes: [], probe: false, assert: false, detail: false, level: 1, gate: true };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--w") o.w = +next();
    else if (a === "--h") o.h = +next();
    else if (a === "--dsf") o.dsf = +next();
    else if (a === "--tag") o.tag = next();
    else if (a === "--phase") o.phase = next();
    else if (a === "--level") o.level = +next();
    else if (a === "--scenes") o.scenes = next().split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--probe") o.probe = true;
    else if (a === "--assert") o.assert = true;
    else if (a === "--no-gate") o.gate = false;
    else if (a === "--revert-r5") o.revertR5 = true;
    else if (a === "--revert-r6") o.revertR6 = true;
    else if (a === "--scrim-off") o.scrimOff = true;
    else if (a === "--adapt-off") o.adaptOff = true;
    else if (a === "--detail") o.detail = true;
    else throw new Error("unknown arg " + a);
  }
  return o;
}

// ---------- browser-level CDP (own instance) ----------
let ws = null, seq = 0;
const pend = new Map();
async function ensureChrome(opt) {
  try {
    const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1500) });
    if (r.ok) return null;
  } catch {}
  const profile = resolve(tmpdir(), `p9r6-chrome-${CDP_PORT}-${opt.w}x${opt.h}`);
  const child = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
    `--window-size=${Math.max(opt.w + 130, 520)},${opt.h + 30}`, "--force-device-scale-factor=1", "about:blank",
  ], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try {
      const r2 = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (r2.ok) return child;
    } catch {}
  }
  throw new Error(`own Chrome did not come up on port ${CDP_PORT}`);
}
async function connect() {
  let url = process.env.CDP_BROWSER_WS;
  if (!url) {
    const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
    const j = await r.json();
    url = j.webSocketDebuggerUrl || `ws://127.0.0.1:${CDP_PORT}/devtools/browser`;
  }
  await new Promise((res, rej) => {
    ws = new WebSocket(url);
    const t = setTimeout(() => rej(new Error("browser WS timeout " + url)), 8000);
    ws.addEventListener("open", () => { clearTimeout(t); res(); });
    ws.addEventListener("error", (e) => { clearTimeout(t); rej(new Error("browser WS error " + (e.message || ""))); });
    ws.addEventListener("message", (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); }
    });
  });
}
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const id = ++seq;
    // 45s, not 20: a 2241x1115 surface shot can stall well past 20s when other agents are hammering
    // the same CPU, and a timeout here reads as a false "wrong tab".
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 45000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
}
async function openGameTab(url, w, h, dsf) {
  const a = await send("Target.createTarget", { url });
  const targetId = a.result.targetId;
  const at = await send("Target.attachToTarget", { targetId, flatten: true });
  const sid = at.result.sessionId;
  await send("Page.enable", {}, sid);
  await send("Runtime.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dsf, mobile: w < 700 }, sid);
  await send("Emulation.setTouchEmulationEnabled", { enabled: w < 700, maxTouchPoints: 5 }, sid).catch(() => {});
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
  await send("Page.bringToFront", {}, sid).catch(() => {});
  return { targetId, sid };
}
async function evalJs(sid, code) {
  const r = await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid);
  if (r.result?.exceptionDetails) throw new Error("eval: " + (r.result.exceptionDetails.text || "") + " " + JSON.stringify(r.result.exceptionDetails.exception?.description || "").slice(0, 300));
  return r.result?.result?.value;
}
const evalJson = async (sid, expr) => {
  const v = await evalJs(sid, `JSON.stringify(${expr})`);
  return v == null ? null : JSON.parse(v);
};
// async twin: the expression's own value must be the promise, or JSON.stringify short-circuits it
const evalJsonAsync = async (sid, expr) => evalJs(sid, expr);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForExpr(sid, expr, timeoutMs = 25000, intervalMs = 250) {
  const t0 = Date.now();
  for (;;) {
    let ok = false;
    try { ok = !!(await evalJs(sid, expr)); } catch { ok = false; }
    if (ok) return true;
    if (Date.now() - t0 > timeoutMs) throw new Error(`waitFor timeout (${timeoutMs}ms): ${expr}`);
    await sleep(intervalMs);
  }
}
async function pollJson(sid, expr, pred, { timeoutMs = 45000, intervalMs = 120, what = expr } = {}) {
  const t0 = Date.now();
  for (;;) {
    let last = null;
    try { last = await evalJson(sid, expr); } catch { last = null; }
    if (pred(last)) return last;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll timeout: ${what} (last=${JSON.stringify(last)?.slice(0, 160)})`);
    await sleep(intervalMs);
  }
}
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");

async function shotOwn(sid, file, expectW, expectH, clip) {
  const params = { format: "png", fromSurface: true };
  if (clip) params.clip = { ...clip, scale: clip.scale ?? 1 };
  const r = await send("Page.captureScreenshot", params, sid);
  const buf = Buffer.from(r.result.data, "base64");
  writeFileSync(file, buf);
  const pngW = buf.readUInt32BE(16), pngH = buf.readUInt32BE(20);
  const dims = { pngW, pngH, expectW, expectH, match: clip ? true : (pngW === expectW && pngH === expectH) };
  if (!dims.match) console.error(`[vp] DIMENSION MISMATCH ${file}: got ${pngW}x${pngH}, expected ${expectW}x${expectH}`);
  return { file, bytes: buf.length, sha: sha(file), ...dims, clip: clip || null };
}

// 2x crops of the four things this round is judged on, plus a 4x crop of the wave plate alone (the only
// crop where a 2px-vs-1.4px ink difference is decidable by eye). dsf is bumped for the crop and restored
// right after, so the CSS viewport never changes. With deviceScaleFactor 2, Page.captureScreenshot
// multiplies the output by dsf * clip.scale, so clip.scale stays 1.
async function detailCrops(sid, tag) {
  const before = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
  const out = [];
  const rectOf = (sel) => `(() => { const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}; })()`;
  const crops = {
    wave: await evalJson(sid, rectOf('#hud [id^="round-"]')),
    keys: await evalJson(sid, rectOf('#hud .rbtn')),
    coin: await evalJson(sid, rectOf("#coinplate")),
    footer: await evalJson(sid, rectOf(".heroplate")),
    plate: await evalJson(sid, rectOf('#hud [id^="round-"]')),
    helpbtn: await evalJson(sid, rectOf("#hud .helpbtn")),
    trophy: await evalJson(sid, rectOf('#hud .rbtn:has(svg[viewBox="0 0 48 48"])')),
    topband: await evalJson(sid, `(() => { const e=document.querySelector('#hud .rbtn'); if(!e) return null;
      const r=e.getBoundingClientRect(); return {x:0,y:0,w:Math.min(innerWidth, 760),h:Math.max(r.bottom+40, 190)}; })()`),
  };
  // the wave crop must also include the key row it sits in, so the strip-vs-plate read is possible
  const firstBtn = await evalJson(sid, rectOf("#hud .rbtn"));
  if (crops.wave && firstBtn) {
    crops.wave.x = Math.min(crops.wave.x, firstBtn.x);
    crops.wave.y = Math.min(crops.wave.y, firstBtn.y);
    crops.wave.right = Math.max(crops.wave.right, firstBtn.right);
    crops.wave.bottom = Math.max(crops.wave.bottom, firstBtn.bottom);
    crops.wave.w = crops.wave.right - crops.wave.x;
    crops.wave.h = crops.wave.bottom - crops.wave.y;
  }
  if (crops.keys && crops.wave) { // one crop holding every round key of both top rows
    const lv = await evalJson(sid, rectOf("#hud .lvchip"));
    const lang = await evalJson(sid, rectOf("#hud .langchip"));
    const xs = [crops.keys, crops.wave, lv, lang].filter(Boolean);
    const x0 = Math.min(...xs.map((r) => r.x)), y0 = Math.min(...xs.map((r) => r.y));
    const x1 = Math.max(...xs.map((r) => r.right)), y1 = Math.max(...xs.map((r) => r.bottom));
    crops.keys = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, right: x1, bottom: y1 };
  }
  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 2, mobile: before.w < 700 }, sid);
  await sleep(300);
  const pad = 20;
  for (const [name, r] of Object.entries(crops)) {
    if (!r || r.w < 2 || r.h < 2) continue;
    if (name === "plate") continue; // 4x below
    const f = resolve(OUT, `${tag}_detail-${name}.png`);
    out.push(await shotOwn(sid, f, 0, 0, {
      x: Math.max(0, Math.round(r.x - pad)), y: Math.max(0, Math.round(r.y - pad)),
      width: Math.round(r.w + pad * 2), height: Math.round(r.h + pad * 2),
    }));
  }
  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 4, mobile: before.w < 700 }, sid);
  await sleep(300);
  if (crops.plate && crops.plate.w > 2) {
    const r = crops.plate, p2 = 6;
    out.push(await shotOwn(sid, resolve(OUT, `${tag}_detail-plate.png`), 0, 0, {
      x: Math.max(0, Math.round(r.x - p2)), y: Math.max(0, Math.round(r.y - p2)),
      width: Math.round(r.w + p2 * 2), height: Math.round(r.h + p2 * 2),
    }));
  }
  // R6: the help key and the trophy key at 4x, side by side is the only way to judge "same stroke weight,
  // same size tier" on two 48px circles.
  for (const name of ["helpbtn", "trophy"]) {
    const r = crops[name];
    if (!r || r.w < 2) continue;
    const p4 = 3;
    out.push(await shotOwn(sid, resolve(OUT, `${tag}_detail-${name}.png`), 0, 0, {
      x: Math.max(0, Math.round(r.x - p4)), y: Math.max(0, Math.round(r.y - p4)),
      width: Math.round(r.w + p4 * 2), height: Math.round(r.h + p4 * 2),
    }));
  }
  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 1, mobile: before.w < 700 }, sid);
  await sleep(300);
  return out;
}

// Vite full-reloads the page whenever ANY watched file changes — and this repo is worked on by several
// agents in parallel, so `window.__bh` can vanish between two scenes of one run. Re-wait instead of
// failing the scene; the reload re-boots the game from scratch (same as a fresh tab).
async function ensureBh(sid, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const ok = await evalJs(sid, "!!(window.__bh && window.__bh.ready)").catch(() => false);
    if (ok) { await sleep(500); return true; }
    await sleep(400);
  }
  throw new Error("window.__bh never came back (page kept reloading — another agent is editing watched files)");
}

// ---------- game driving (real input path through window.__bh) ----------
async function freshRun(sid, level, speed = 1) {
  await ensureBh(sid);
  await evalJson(sid, `__bh.startLevel(${level})`);
  await evalJson(sid, `__bh.setSpeed(${speed})`);
  await sleep(900);
}
const waitPhase = (sid, phases, timeoutMs = 60000) =>
  pollJson(sid, "__bh.state().phase", (v) => phases.includes(v), { timeoutMs, what: `phase in ${phases}` });
async function aimAndFire(sid) {
  const target = await evalJson(sid, "__bh.target()");
  if (!target) throw new Error("no monster to aim at");
  await evalJson(sid, `__bh.aimTo({x:${target.x},z:${target.z}})`);
  const fire = await evalJson(sid, "__bh.fire()");
  if (!fire?.ok) throw new Error("fire failed " + JSON.stringify(fire));
  return { target, fire };
}
async function drive(scene, sid, opt) {
  const note = {};
  switch (scene) {
    case "start": await freshRun(sid, opt.level, 1); await sleep(1100); break;
    case "aim": {
      await freshRun(sid, opt.level, 1);
      const target = await evalJson(sid, "__bh.target()");
      if (!target) throw new Error("no monster");
      note.target = target;
      await evalJson(sid, `__bh.aimTo({x:${target.x},z:${target.z}})`);
      await sleep(800);
      break;
    }
    case "coins": {
      await freshRun(sid, opt.level, 1);
      note.fire = await aimAndFire(sid);
      await pollJson(sid, "({coins:__bh.state().coins})", (v) => v && v.coins > 0, { timeoutMs: 20000, intervalMs: 80, what: "coins>0" });
      await sleep(1600);
      note.settled = await evalJson(sid, "({coins:__bh.state().coins, hud:document.getElementById('coins')?.textContent})");
      break;
    }
    case "hit": {
      await freshRun(sid, opt.level, 1);
      note.fire = await aimAndFire(sid);
      note.hit = await pollJson(sid, "({combo:__bh.state().combo})", (v) => v && v.combo > 0, { timeoutMs: 12000, intervalMs: 60, what: "hit" });
      await sleep(500);
      break;
    }
    case "hintpress": {
      await freshRun(sid, opt.level, 1);
      await sleep(300);
      note.hintBefore = await evalJson(sid, "(() => { const e=document.getElementById('hintpill'); if(!e) return null; const r=e.getBoundingClientRect(); return {y:+r.y.toFixed(1),h:+r.height.toFixed(1),opacity:getComputedStyle(e).opacity}; })()");
      const cx = Math.round(opt.w / 2), cy = Math.round(opt.h * 0.4);
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", clickCount: 1, pointerType: "mouse" }, sid);
      await sleep(520);
      note.hintAfter = await evalJson(sid, "(() => { const e=document.getElementById('hintpill'); if(!e) return null; return {opacity:getComputedStyle(e).opacity, classes:e.className}; })()");
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx, y: cy, button: "left", clickCount: 1, pointerType: "mouse" }, sid);
      await sleep(300);
      break;
    }
    case "boss": {
      await freshRun(sid, opt.level, 1);
      await evalJson(sid, "__bh.setSpeed(8)").catch(() => {});
      // forceWave only moves the round COUNTER. The boss is spawned from inside a wave spawn
      // (game.js:432 — row 0, round % bossEvery === 0), so the board that is already on screen still has
      // to be cleared first. Grind it out at 8x through the real aim/fire path.
      await evalJson(sid, "__bh.forceWave(10)");
      let boss = null, guard = 0;
      while (!boss && guard++ < 80) {
        const st = await evalJson(sid, "__bh.state()").catch(() => null);
        if (!st) { await sleep(300); continue; }
        if (st.boss) { boss = st.boss; break; }
        // Keep the hero alive through the grind. If the run ends the HUD switches to the game-over
        // overlay, which paints OVER the top bar and takes the wave plate and the hero plate with it —
        // and then the occlusion probe and the bottom-chip probe both report "the HUD is not there",
        // which reads like a regression and is not one.
        if (st.hp < st.maxHp) await evalJson(sid, `__bh.setHp(${st.maxHp})`).catch(() => {});
        if (st.phase === "cards") { await evalJson(sid, "__bh.pickCard(0)").catch(() => {}); await sleep(260); continue; }
        if (st.phase === "over" || st.phase === "win") { await evalJson(sid, "__bh.revive()").catch(() => {});
          await evalJson(sid, `__bh.startLevel(${opt.level})`).catch(() => {}); await sleep(400); continue; }
        const t = await evalJson(sid, "__bh.target()").catch(() => null);
        if (!t) { await sleep(300); continue; }
        await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`).catch(() => {});
        await evalJson(sid, "__bh.fire()").catch(() => {});
        await sleep(380);
      }
      note.boss = boss; note.grindSteps = guard;
      if (!boss) throw new Error(`boss never arrived after ${guard} clear-the-board steps at 8x`);
      // local/src/hud.js only re-renders the HUD while it is NOT aiming (`if (!aiming && next !== sig)`).
      // A grind that ends on a pickCard leaves the aim pointer logically down, the HUD frozen, and
      // S.boss set — so the boss plate is in the state and not in the DOM. Release the aim through the
      // same pushInput the fire path uses before measuring anything about the boss plate.
      await evalJson(sid, `__bh.ctx.pushInput("aim", {p:"up", u:0.5, v:0.5, a:innerWidth/innerHeight})`).catch(() => {});
      await pollJson(sid, `!!document.getElementById("hud").querySelector(".bossbar")`, (v) => !!v, { timeoutMs: 8000, intervalMs: 200, what: "bossbar in DOM" }).catch(() => {});
      await sleep(600);
      break;
    }
    case "card": {
      await freshRun(sid, opt.level, 4);
      await evalJson(sid, "__bh.forceWave(3)");
      note.fire = await aimAndFire(sid);
      await waitPhase(sid, ["cards"]);
      await sleep(800);
      break;
    }
    case "help": await freshRun(sid, opt.level, 1); await evalJs(sid, "sendAction('menu',{m:'help'})"); await sleep(500); break;
    // Different levels = different backdrops behind the top bar. The R6 backdrop claim is only worth
    // something if it survives a world that is not "clear sky in the top-left", so the edge probe runs
    // over several of them instead of the one frame that happens to be easy.
    case "lv3": await freshRun(sid, 3, 1); await sleep(1200); break;
    case "lv8": await freshRun(sid, 8, 1); await sleep(1200); break;
    case "lv15": await freshRun(sid, 15, 1); await sleep(1200); break;
    case "paused": await freshRun(sid, opt.level, 1); await evalJs(sid, "sendAction('pause')"); await sleep(500); break;
    // P9-r8 · the menus. Item 2 turned their controls into real <button>s, and a menu is the only place
    // that can be photographed — the ring and the wave readout are both measured in the battle HUD.
    // devOpen is the local build's 0 key (local/src/hud.js), pressed through the real key path so all 20
    // tiles are open rather than one, which is the long tab-order tail item 3 has to survive.
    case "levels": {
      await freshRun(sid, opt.level, 1);
      await send("Input.dispatchKeyEvent", { type: "keyDown", windowsVirtualKeyCode: 48, code: "Digit0", key: "0", text: "0" }, sid);
      await send("Input.dispatchKeyEvent", { type: "keyUp", windowsVirtualKeyCode: 48, code: "Digit0", key: "0" }, sid);
      await sleep(300);
      await evalJs(sid, "sendAction('menu',{m:'levels'})"); await sleep(700);
      break;
    }
    case "board": {
      await freshRun(sid, opt.level, 1);
      await evalJson(sid, "sendAction('menu',{m:'board',tab:'level'})"); await sleep(1400);
      break;
    }
    case "over": {
      await freshRun(sid, opt.level, 1);
      const t = await evalJson(sid, "__bh.target()");
      await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`).catch(() => {});
      await evalJson(sid, "__bh.setHp(1)").catch(() => {});
      await evalJson(sid, "__bh.fire()").catch(() => {});
      await sleep(400);
      await evalJson(sid, "__bh.setHp(0)").catch(() => {});
      await pollJson(sid, "__bh.state().phase", (v) => v === "over", { timeoutMs: 25000, what: "phase over" });
      await sleep(700);
      break;
    }
    default: throw new Error("unknown scene " + scene);
  }
  return note;
}

// ---------- the probe ----------
const PROBE_FN = `window.__p9probe = function(){
  const W = innerWidth, H = innerHeight;
  const r1 = (n) => +(+n).toFixed(1);
  const r2 = (n) => +(+n).toFixed(2);
  const R = (el) => { const r = el.getBoundingClientRect(); return { x:r1(r.x), y:r1(r.y), w:r1(r.width), h:r1(r.height), right:r1(r.right), bottom:r1(r.bottom) }; };
  const vis = (el) => { const cs = getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.02; };
  const desc = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\\s+/).join(".") : "");
  const alphaOf = (c) => { if (!c || c === "transparent") return 0; const m = /rgba?\\(([^)]+)\\)/.exec(c); if (!m) return 1;
    const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return p.length > 3 ? +p[3].toFixed(3) : 1; };
  const root = document.getElementById("hud") || document.body;

  // ================= R3/R4 regression guards =================
  const leaves = [];
  for (const el of root.querySelectorAll("*")) {
    if (el.children.length) continue;
    const t = (el.textContent || "").replace(/\\s+/g, "");
    if (!t || !vis(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.right < 0 || r.top > H || r.left > W) continue;
    leaves.push({ el, tag: el.tagName.toLowerCase(), id: el.id || null, cls: el.className || null, text: t.slice(0, 24), rect: R(el) });
  }
  const topRight = leaves.filter((l) => l.rect.x >= W * 0.75 && l.rect.y >= H * 0)
    .map((l) => ({ tag: l.tag, id: l.id, cls: l.cls, text: l.text, rect: l.rect }));
  const hint = document.getElementById("hintpill");
  const hr = hint ? R(hint) : null;
  const hintOverlaps = [];
  if (hr && vis(hint)) {
    for (const l of leaves) {
      if (l.el === hint || hint.contains(l.el) || l.el.contains(hint)) continue;
      const r = l.rect;
      if (r.w > W * 0.98 && r.h > H * 0.98) continue;
      const ox = Math.min(hr.right, r.right) - Math.max(hr.x, r.x);
      const oy = Math.min(hr.bottom, r.bottom) - Math.max(hr.y, r.y);
      if (ox > 1 && oy > 1) hintOverlaps.push({ tag: l.tag, id: l.id, cls: l.cls, text: l.text, rect: r, overlap: { x:r1(ox), y:r1(oy) } });
    }
  }

  // ================= R5-1: the "1/30" readout as a TYPE SPECIFICATION =================
  // Which font actually drew each glyph, at which weight and size, with how thick an outline, and whether
  // the parts share one baseline. Those numbers ARE the argument the R3 blind lost on.
  const cv = document.createElement("canvas").getContext("2d");
  const CANDIDATES = [["Silkscreen", "Silkscreen, monospace"], ["GeistPixelSquare", "\\"Geist Pixel Square\\", monospace"],
                      ["ui-sans-serif", "ui-sans-serif, system-ui, sans-serif"], ["sans-serif", "sans-serif"]];
  const glyphFont = (ch, cs) => {
    const w = (fam) => { cv.font = cs.fontWeight + " " + cs.fontSize + " " + fam; return cv.measureText(ch).width; };
    const base = w("monospace");
    const hits = [];
    for (const pair of CANDIDATES) { try { if (Math.abs(w(pair[1]) - base) > 0.01) hits.push(pair[0]); } catch {} }
    return hits.length ? hits.join("+") : "generic";
  };
  // our ink strokes are 8-way shadows, so the first shadow's x/y offset IS the stroke width
  const strokePx = (cs) => { const sh = cs.textShadow || "none"; if (sh === "none") return 0;
    const m = /(-?[\\d.]+)px\\s+(-?[\\d.]+)px/.exec(sh); if (!m) return 0;
    return r2(Math.max(Math.abs(+m[1]), Math.abs(+m[2]))); };
  const baselineOf = (el) => { const mk = document.createElement("i");
    mk.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
    el.appendChild(mk); const y = mk.getBoundingClientRect().bottom; mk.remove(); return r2(y); };
  const typeOf = (host, textNode) => {
    const cs = getComputedStyle(host);
    const text = (textNode ? textNode.nodeValue : host.textContent).replace(/\\s+/g, "");
    let tr = null;
    if (textNode) { const rg = document.createRange(); rg.selectNode(textNode); const b = rg.getBoundingClientRect(); tr = { x:r1(b.x), y:r1(b.y), w:r1(b.width), h:r1(b.height), right:r1(b.right), bottom:r1(b.bottom) }; }
    const size = parseFloat(cs.fontSize), sk = strokePx(cs);
    return { el: desc(host), text: text.slice(0, 12), textRect: tr, hostRect: R(host),
      family: cs.fontFamily, weight: cs.fontWeight, style: cs.fontStyle, sizePx: +size.toFixed(2), lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing,
      fontVariantNumeric: cs.fontVariantNumeric, color: cs.color, opacity: cs.opacity,
      strokePx: sk, strokePerEm: +(sk / size).toFixed(4),
      webkitTextStrokeWidth: cs.webkitTextStrokeWidth || null,
      shadowLayers: (cs.textShadow && cs.textShadow !== "none") ? cs.textShadow.split(/,(?![^(]*\\))/).length : 0,
      baselineY: baselineOf(host),
      glyphs: [...new Set(text.replace(/\\s/g, ""))].map((ch) => ch + "=" + glyphFont(ch, cs)) };
  };
  const wave = document.querySelector('#hud [id^="round-"]');
  const waveInfo = wave ? (() => {
    const parts = [];
    (function walk(el) {
      for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) parts.push(typeOf(el, n));
      for (const c of el.children) walk(c);
    })(wave);
    let plate = null;
    for (let el = wave; el && el.id !== "hud"; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (alphaOf(cs.backgroundColor) > 0.01 || (cs.backgroundImage && cs.backgroundImage !== "none")) {
        plate = { el: desc(el), bg: cs.backgroundColor, alpha: alphaOf(cs.backgroundColor), border: cs.border, radius: cs.borderRadius, shadow: cs.boxShadow, padding: cs.padding, rect: R(el) };
        break;
      }
    }
    const wcs = getComputedStyle(wave);
    const bl = parts.map((p) => p.baselineY);
    const uniqFam = [...new Set(parts.map((p) => p.family))];
    const uniqWt = [...new Set(parts.map((p) => p.weight))];
    const uniqSt = [...new Set(parts.map((p) => p.strokePx))];
    const sizes = parts.map((p) => p.sizePx), perEm = parts.map((p) => p.strokePerEm);
    const spread = (a) => a.length > 1 ? +(Math.max(...a) - Math.min(...a)).toFixed(3) : 0;
    return { node: desc(wave), rect: R(wave), parts, plate,
      plateCss: { display: wcs.display, alignItems: wcs.alignItems, justifyContent: wcs.justifyContent, lineHeight: wcs.lineHeight,
                  fontFamily: wcs.fontFamily, fontSize: wcs.fontSize, fontWeight: wcs.fontWeight, letterSpacing: wcs.letterSpacing,
                  fontVariantNumeric: wcs.fontVariantNumeric, whiteSpace: wcs.whiteSpace, height: wcs.height, padding: wcs.padding, boxSizing: wcs.boxSizing,
                  position: wcs.position, zIndex: wcs.zIndex },
      baselines: bl, baselineSpreadPx: spread(bl),
      families: uniqFam, weights: uniqWt, strokePxUniq: uniqSt,
      familyCount: uniqFam.length, weightCount: uniqWt.length, strokePxCount: uniqSt.length,
      sizesPx: sizes, sizeSpreadPx: spread(sizes),
      sizeRatio: sizes.length > 1 ? +(Math.max(...sizes) / Math.min(...sizes)).toFixed(3) : 1,
      strokePxSpread: spread(parts.map((p) => p.strokePx)),
      strokePerEmSpread: spread(perEm),
      strokeRatioMaxMin: perEm.length > 1 ? +(Math.max(...perEm) / Math.max(0.0001, Math.min(...perEm))).toFixed(3) : 1,
      // the same four numbers the brief asks for, side by side
      table: parts.map((p) => ({ text: p.text, family: p.family, glyphs: p.glyphs, weight: p.weight, sizePx: p.sizePx,
        strokePx: p.strokePx, strokePerEm: p.strokePerEm, baselineY: p.baselineY, lineHeight: p.lineHeight, letterSpacing: p.letterSpacing,
        textRect: p.textRect, shadowLayers: p.shadowLayers, webkitTextStrokeWidth: p.webkitTextStrokeWidth })) };
  })() : null;

  // ================= R5-2 backing facts: the stacking chain around the HUD =================
  const zf = (e) => { if (!e) return null; const c = getComputedStyle(e); return { el: desc(e), position: c.position, zIndex: c.zIndex, isolation: c.isolation, transform: c.transform === "none" ? "none" : "set", opacity: c.opacity }; };
  const hostEl = document.getElementById("hud-host"), appEl = document.getElementById("app");
  const canvas = appEl ? appEl.querySelector("canvas") : null;
  const stack = { hudHost: zf(hostEl), app: zf(appEl), canvas: zf(canvas), hud: zf(document.getElementById("hud")),
    appChildren: appEl ? [...appEl.children].map((c) => zf(c)) : [],
    bodyChildren: [...document.body.children].map((c) => zf(c)) };

  // ================= R4-2: round keys + the whole top-left control block (regression) =================
  const ctlOf = (sel) => { const el = root.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { el: desc(el), rect: R(el), outer: r1(r.width), outerH: r1(r.height),
      cssH: cs.height, cssW: cs.width, boxSizing: cs.boxSizing, radius: cs.borderRadius, border: cs.border,
      bgColor: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor), bgImage: cs.backgroundImage === "none" ? "none" : "gradient",
      shadow: cs.boxShadow }; };
  const row2 = [ctlOf(".lvchip"), ctlOf(".langchip"), ...[...root.querySelectorAll(".rbtn")].slice(2).map((el) => {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    return { el: desc(el), rect: R(el), outer: r1(r.width), outerH: r1(r.height), cssH: cs.height, cssW: cs.width, boxSizing: cs.boxSizing,
      radius: cs.borderRadius, border: cs.border, bgColor: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor),
      bgImage: cs.backgroundImage === "none" ? "none" : "gradient", shadow: cs.boxShadow };
  })].filter(Boolean);
  const row1 = [ctlOf(".rbtn"), ctlOf(".rbtn.spd"), ctlOf('#hud [id^="round-"]')].filter(Boolean);
  const keys = [...root.querySelectorAll(".rbtn")].map((el, i) => {
    const cs = getComputedStyle(el);
    const glyph = el.querySelector("svg");
    return { i, el: desc(el), label: (el.textContent || "").trim() || (glyph ? "icon:" + (glyph.getAttribute("viewBox") || "") : "?"),
      ariaLabel: el.getAttribute("aria-label"), role: el.getAttribute("role"), tabindex: el.getAttribute("tabindex"),
      rect: R(el), diameterX: r1(el.getBoundingClientRect().width), diameterY: r1(el.getBoundingClientRect().height),
      cssW: cs.width, cssH: cs.height, minW: cs.minWidth, minH: cs.minHeight, borderBox: cs.boxSizing,
      bgColor: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor), bgImage: cs.backgroundImage === "none" ? "none" : "gradient",
      border: cs.border, borderColor: cs.borderColor, borderRadius: cs.borderRadius, boxShadow: cs.boxShadow,
      glyphBox: glyph ? { w: glyph.getAttribute("width"), h: glyph.getAttribute("height") } : null };
  });
  const dias = keys.map((k) => k.diameterX);
  const paintAlpha = (k) => (k.bgImage === "gradient" ? 1 : k.bgAlpha);
  // the two text-bearing top-bar chips: a role/tabindex/aria census of every control in the bar, so the
  // a11y claim covers all six and not just the four icon keys that the keys[] array already has
  const a11yOf = (el) => ({ el: desc(el), role: el.getAttribute("role"), tabindex: el.getAttribute("tabindex"),
    ariaLabel: el.getAttribute("aria-label"), hasKeydown: el.hasAttribute("onkeydown"), hasOnclick: el.hasAttribute("onclick"),
    text: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 20) });
  const chipA11y = (sel) => { const el = root.querySelector(sel); return el ? a11yOf(el) : null; };
  const topBarA11y = [...root.querySelectorAll(".rbtn, .lvchip, .langchip")].map(a11yOf);
  const waveA11y = (() => { const el = document.querySelector('#hud [id^="round-"]'); if (!el) return null;
    return { role: el.getAttribute("role"), ariaLabel: el.getAttribute("aria-label"),
      innerAriaHidden: [...el.querySelectorAll("*")].map((n) => n.getAttribute("aria-hidden")) }; })();

  // ================= R4-3: currency capsule (regression) =================
  const plateEl = document.getElementById("coinplate"), icon = document.getElementById("coinicon"), num = document.getElementById("coins");
  const textRectOf = (el) => { if (!el) return null;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) {
      const rg = document.createRange(); rg.selectNode(n); const b = rg.getBoundingClientRect();
      return { x:r1(b.x), y:r1(b.y), w:r1(b.width), h:r1(b.height), right:r1(b.right), bottom:r1(b.bottom) };
    } return null; };
  const coin = plateEl ? (() => {
    const cs = getComputedStyle(plateEl), ncs = num ? getComputedStyle(num) : null;
    const ir = icon ? R(icon) : null, nr = num ? R(num) : null, tr = textRectOf(num);
    return { rect: R(plateEl), height: cs.height, padding: cs.padding, gap: cs.gap, bg: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor),
      border: cs.border, radius: cs.borderRadius, shadow: cs.boxShadow,
      icon: ir, num: nr ? { text: (num.textContent || "").trim(), rect: nr, textRect: tr, fontSize: ncs.fontSize, minWidth: ncs.minWidth, textAlign: ncs.textAlign, strokePx: strokePx(ncs) } : null,
      deadInkGapPx: ir && tr ? r1(tr.x - ir.right) : null,
      iconInsideLayout: icon ? (icon.offsetLeft >= 0 && icon.offsetLeft + icon.offsetWidth <= plateEl.offsetWidth + 0.5) : null };
  })() : null;

  // ================= R5-4: bottom capsule pair =================
  const hpEl = document.querySelector(".hpchip"), ballEl = document.querySelector(".ballchip"), heroEl = document.querySelector(".heroplate");
  const chipOf = (el) => { if (!el) return null; const cs = getComputedStyle(el);
    return { el: desc(el), rect: R(el), heightCss: cs.height, heightPx: r1(el.getBoundingClientRect().height), boxSizing: cs.boxSizing,
      padding: cs.padding, bg: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor), border: cs.border, radius: cs.borderRadius, shadow: cs.boxShadow,
      contentH: r1(el.clientHeight) }; };
  // the digits' own line box inside each chip: is the number optically centred, or riding high/low?
  const inkCentre = (sel) => { const el = root.querySelector(sel); if (!el) return null;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    let tr = null;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) { const rg = document.createRange(); rg.selectNode(n); tr = rg.getBoundingClientRect(); break; }
    if (!tr) return null;
    return { fontSize: cs.fontSize, lineHeight: cs.lineHeight, textBox: { y:r1(tr.y), h:r1(tr.height), bottom:r1(tr.bottom) },
      chipCentreY: r1(r.y + r.height / 2), textBoxCentreY: r1(tr.y + tr.height / 2),
      offCentrePx: r1((tr.y + tr.height / 2) - (r.y + r.height / 2)) }; };
  const footer = heroEl ? (() => {
    const hp = chipOf(hpEl), ball = chipOf(ballEl), hcs = getComputedStyle(heroEl);
    const hr2 = heroEl.getBoundingClientRect();
    const anchor = document.querySelector("[data-hero-hp]");
    const anchored = anchor ? anchor.getBoundingClientRect() : null;
    return { group: R(heroEl), alignItems: hcs.alignItems, justifyContent: hcs.justifyContent, gap: hcs.gap,
      hp, ball, heroAnchorRect: anchored ? R(anchor) : null,
      heightDeltaPx: hp && ball ? r2(ball.rect.h - hp.rect.h) : null,
      centerYDeltaPx: hp && ball ? r2((ball.rect.y + ball.rect.h / 2) - (hp.rect.y + hp.rect.h / 2)) : null,
      groupCenterX: r1(hr2.x + hr2.width / 2), heroCenterX: anchored ? r1(anchored.x + anchored.width / 2) : null,
      groupOffCenterPx: anchored ? r2((hr2.x + hr2.width / 2) - (anchored.x + anchored.width / 2)) : null,
      viewportCenterX: r1(W / 2), groupVsViewportPx: r2((hr2.x + hr2.width / 2) - W / 2),
      sameRadius: hp && ball ? hp.radius === ball.radius : null, sameBorder: hp && ball ? hp.border === ball.border : null,
      sameShadow: hp && ball ? hp.shadow === ball.shadow : null, sameBg: hp && ball ? hp.bg === ball.bg : null,
      sameHeightCss: hp && ball ? hp.heightCss === ball.heightCss : null,
      ammoInk: inkCentre(".ballchip .stroke-s"), hpInk: inkCentre(".hpnum") };
  })() : null;

  // ================= R6-1/2/3: rhythm, grouping, glyph, backdrop spec =================
  // R6 census of every adjacent spacing in the top bar, rows AND row gap together. The R5 blind read
  // the benchmark's own 26px gap as an outlier against its 12px rhythm; running the same census on our
  // own bar is the only way to claim we do not have one either.
  const rowKids = (el) => el ? [...el.children].filter((c) => c.getBoundingClientRect().width > 0)
    .map((c) => ({ el: desc(c), rect: R(c) })) : [];
  const gapOf = (a, b) => r2(b.rect.x - a.rect.right);
  const rowA = document.querySelector('#hud [id^="round-"]')?.parentElement ?? null;
  const rowB = root.querySelector(".lvchip")?.parentElement ?? null;
  const barEl = root.querySelector(".topbar");
  const rhythm = (() => {
    if (!rowA || !rowB) return null;
    const a = rowKids(rowA), b = rowKids(rowB);
    if (a.length < 2 || b.length < 2) return null;
    const gA = a.slice(1).map((c, i) => gapOf(a[i], c)), gB = b.slice(1).map((c, i) => gapOf(b[i], c));
    const ra = R(rowA), rb = R(rowB), rowGap = r2(rb.y - ra.bottom);
    const all = [...gA, ...gB, rowGap].map((v) => +v.toFixed(2));
    const uniq = [...new Set(all)].sort((x, y) => x - y);
    const rowCs = getComputedStyle(barEl || rowA);
    return {
      row1Order: a.map((x) => x.el), row2Order: b.map((x) => x.el),
      row1: a.map((x) => x.rect), row2: b.map((x) => x.rect),
      gapsRow1: gA, gapsRow2: gB, rowGapPx: rowGap,
      allAdjacentPx: all, gapTiers: uniq, gapTierCount: uniq.length,
      gapSpreadPx: uniq.length > 1 ? r2(uniq[uniq.length - 1] - uniq[0]) : 0,
      leftInsetPx: r2(ra.x), row1Top: ra.y, row1Bottom: ra.bottom, row2Top: rb.y, row2Bottom: rb.bottom,
      barWrapper: barEl ? desc(barEl) : null, barCssGap: rowCs.gap, barCssDirection: rowCs.flexDirection,
      rowCssGap: getComputedStyle(rowA).gap, coin: (() => { const c = document.getElementById("coinplate");
        return c ? { rect: R(c), topDeltaVsRow1Px: r2(R(c).y - ra.y) } : null; })(),
    };
  })();
  // R6-2 · the bottom pair as a GROUP. Two tiers on purpose: a chip holds its icon against its label at
  // a tight distance, and the two chips sit a wide distance apart, so they read as two controls and not
  // as one ragged composite bar (the R5 blind's complaint about a 7px inter-chip gap).
  // (textRectOf is already defined above, in the currency-capsule section — reused, not re-declared.)
  const groups = (() => {
    const hp = root.querySelector(".hpchip"), bal = root.querySelector(".ballchip"), grp = root.querySelector(".heroplate");
    if (!hp || !bal || !grp) return null;
    const h = hp.getBoundingClientRect(), b = bal.getBoundingClientRect();
    const dot = root.querySelector(".balldot");
    const num = bal.querySelector(".stroke-s") || bal.lastElementChild;
    const dt = dot ? dot.getBoundingClientRect() : null, nt = num ? textRectOf(num) : null;
    const intra = dt && nt ? r2(nt.x - dt.right) : null;
    const inter = r2(h.left - b.right);
    const gcs = getComputedStyle(grp);
    return { interChipPx: inter, intraChipPx: intra, groupCssGap: gcs.gap,
      tierRatio: intra ? +(inter / intra).toFixed(2) : null,
      ball: R(bal), hp: R(hp), group: R(grp),
      groupCenterVsHeroPx: r2((grp.getBoundingClientRect().x + grp.getBoundingClientRect().width / 2)
        - (h.x + h.width / 2)) };
  })();
  // R6-3 · the help glyph. A text "?" is not a vector mark, so the node shape alone is the finding; the
  // pixel measurement of its ink ring is done outside (glyphStats), against the trophy as the reference.
  const glyph = (() => {
    const btn = root.querySelector(".helpbtn"); if (!btn) return null;
    const svg = btn.querySelector("svg");
    const tro = [...root.querySelectorAll(".rbtn")].find((b) => b !== btn && b.querySelector("svg[viewBox='0 0 48 48']"));
    const ts = tro ? tro.querySelector("svg[viewBox='0 0 48 48']") : null;
    return {
      help: { isSvg: !!svg, box: svg ? R(svg) : null, w: svg?.getAttribute("width") ?? null, h: svg?.getAttribute("height") ?? null,
        viewBox: svg?.getAttribute("viewBox") ?? null,
        parts: svg ? [...svg.children].map((n) => n.tagName.toLowerCase() + ":" + (n.getAttribute("stroke-width") || n.getAttribute("r") || n.getAttribute("cy") || "?")) : null,
        legacyTextGlyph: !svg && /\\?/.test(btn.textContent || ""), legacyText: (btn.textContent || "").trim() },
      trophy: ts ? { w: ts.getAttribute("width"), h: ts.getAttribute("height"), viewBox: ts.getAttribute("viewBox"),
        parts: [...ts.children].map((n) => n.tagName.toLowerCase() + ":" + (n.getAttribute("stroke-width") || "-")) } : null,
    };
  })();
  // R6-4 · the backdrop's own spec + the proof that it paints UNDER the controls and UNDER nothing else.
  const scrim = (() => {
    const el = root.querySelector(".topscrim");
    if (!el) return { present: false };
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const rowsBottom = Math.max(rhythm?.row2Bottom ?? 0, rhythm?.row1Bottom ?? 0);
    // a point inside the scrim but outside every control: if it resolves to the scrim, the scrim is
    // painted (and hit-testable) as the first thing in the HUD, i.e. under the controls.
    const probeX = Math.max(4, Math.round(r.right - 24)), probeY = Math.round(r.bottom - 2);
    return { present: true, display: cs.display, rect: R(el), height: cs.height,
      background: cs.backgroundImage, pointerEvents: cs.pointerEvents, zIndex: cs.zIndex, position: cs.position,
      coversControlRows: rowsBottom > 0 ? r2(rowsBottom - r.y) : null,
      rowsInsideScrim: rowsBottom <= r.bottom,
      viewportCoveredPct: r2(100 * (r.width * r.height) / (innerWidth * innerHeight)),
      topmostAtBareCorner: (() => { const e = document.elementFromPoint(probeX, probeY);
        return e ? e.tagName.toLowerCase() + "." + (typeof e.className === "string" ? e.className.trim().split(/\\s+/)[0] : "") : "null"; })(),
      paintOrder: "first child painted = lowest of the HUD's own layers (no z-index), so the world is the only thing under it" };
  })();

  const allCtl = [...row1, ...row2];
  const lvEl = root.querySelector(".lvchip");
  const row2El = lvEl ? lvEl.parentElement : null;
  const rowFit = row2El ? { ...R(row2El), viewportW: W, overflowPx: r1(R(row2El).right - (W - 4)), fitsOnScreen: R(row2El).right <= W - 4 && R(row2El).x >= 0 } : null;
  const row1El = document.querySelector('#hud [id^="round-"]')?.parentElement ?? null;
  const row1Fit = row1El ? { ...R(row1El), viewportW: W, overflowPx: r1(R(row1El).right - (W - 4)), fitsOnScreen: R(row1El).right <= W - 4 && R(row1El).x >= 0 } : null;
  const lvWrap = lvEl ? { w: r1(lvEl.getBoundingClientRect().width), scrollW: lvEl.scrollWidth, clientW: lvEl.clientWidth,
    wrapped: lvEl.scrollWidth > lvEl.clientWidth + 1, nameShown: !!lvEl.querySelector(".lvname") && getComputedStyle(lvEl.querySelector(".lvname")).display !== "none" } : null;
  return {
    viewport: { W, H }, leafTextCount: leaves.length, topRightLeaves: topRight, topRightLeafCount: topRight.length,
    hint: hr ? { rect: hr, visible: vis(hint), text: (hint.textContent || "").trim() } : null,
    hintOverlaps,
    r5: { wave: waveInfo, stack, ink: null, occ: null },
    r6: { rhythm, groups, glyph, scrim, edge: null, glyphInk: null, bossVsRow2: null },
    r4: { keys, row1, row2, ctlHeights: allCtl.map((c) => c.outerH),
          ctlHeightSpreadPx: allCtl.length > 1 ? r2(Math.max(...allCtl.map((c) => c.outerH)) - Math.min(...allCtl.map((c) => c.outerH))) : 0,
          row2HeightSpreadPx: row2.length > 1 ? r2(Math.max(...row2.map((c) => c.outerH)) - Math.min(...row2.map((c) => c.outerH))) : 0,
          keyDiameters: dias, keyDiameterSpreadPx: dias.length > 1 ? r2(Math.max(...dias) - Math.min(...dias)) : 0,
          keyAlphaSpread: keys.length ? r2(Math.max(...keys.map(paintAlpha)) - Math.min(...keys.map(paintAlpha))) : 0,
          keyMinAlpha: keys.length ? +Math.min(...keys.map(paintAlpha)).toFixed(3) : null,
          ctlRadiusUniq: [...new Set(allCtl.map((c) => c.radius))],
          ctlBorderUniq: [...new Set(allCtl.map((c) => c.border))],
          ctlShadowUniq: [...new Set(allCtl.map((c) => c.shadow))],
          coin, footer, backdrop: null, rowFit, row1Fit, lvWrap },
    verdict: {
      coinNumberText: coin?.num?.text ?? null,
      coinNumberVisible: !!coin?.num && vis(document.getElementById("coins")),
      coinFullyOnScreen: !!coin && coin.rect.x >= 0 && coin.rect.right <= W + 0.5 && coin.rect.y >= 0 && coin.rect.bottom <= H + 0.5,
      coinIconInside: coin?.iconInsideLayout ?? null,
      topRightHasLeafText: topRight.length > 0,
      hintVisible: !!hr && vis(hint),
      hintOverlapsCount: hintOverlaps.length,
      waveFontFamilies: waveInfo?.familyCount ?? 0,
      waveWeights: waveInfo?.weightCount ?? 0,
      waveBaselineSpreadPx: waveInfo?.baselineSpreadPx ?? null,
      waveStrokePxSpread: waveInfo?.strokePxSpread ?? null,
      waveStrokeRatio: waveInfo?.strokeRatioMaxMin ?? null,
      waveSizeRatio: waveInfo?.sizeRatio ?? null,
      waveHasPlate: !!waveInfo?.plate,
      wavePlateAlpha: waveInfo?.plate?.alpha ?? null,
      keyDiameterSpreadPx: dias.length > 1 ? r2(Math.max(...dias) - Math.min(...dias)) : 0,
      row2HeightSpreadPx: row2.length > 1 ? r2(Math.max(...row2.map((c) => c.outerH)) - Math.min(...row2.map((c) => c.outerH))) : 0,
      keyMinAlpha: keys.length ? +Math.min(...keys.map(paintAlpha)).toFixed(3) : null,
      footerHeightDeltaPx: footer?.heightDeltaPx ?? null,
      footerOffCenterPx: footer?.groupOffCenterPx ?? null,
      coinDeadInkGapPx: coin?.deadInkGapPx ?? null,
      row2OverflowPx: rowFit?.overflowPx ?? null,
      row1OverflowPx: row1Fit?.overflowPx ?? null,
      lvChipWrapped: lvWrap?.wrapped ?? null,
      helpBtnAriaLabel: root.querySelector(".helpbtn")?.getAttribute("aria-label") ?? null,
      topBarControlsWithoutRole: topBarA11y.filter((c) => c.role !== "button").length,
      topBarControlsWithoutName: topBarA11y.filter((c) => !c.ariaLabel).length,
      topBarControlsNotFocusable: topBarA11y.filter((c) => c.tabindex !== "0").length,
      topBarControlsWithoutKeydown: topBarA11y.filter((c) => !c.hasKeydown).length,
      r6GapTierCount: rhythm?.gapTierCount ?? null,
      r6GapValues: rhythm?.allAdjacentPx ?? null,
      r6GapSpreadPx: rhythm?.gapSpreadPx ?? null,
      r6RowGapPx: rhythm?.rowGapPx ?? null,
      r6Row1Gaps: rhythm?.gapsRow1 ?? null,
      r6Row2Gaps: rhythm?.gapsRow2 ?? null,
      r6ScrimPresent: scrim?.present ?? false,
      r6HelpGlyphIsSvg: glyph?.help?.isSvg ?? null,
      r6HelpGlyphSize: glyph?.help ? [glyph.help.w, glyph.help.h] : null,
      r6FooterInterPx: groups?.interChipPx ?? null,
      r6FooterIntraPx: groups?.intraChipPx ?? null,
      r6FooterTierRatio: groups?.tierRatio ?? null,
    },
    topBarA11y, lvA11y: chipA11y(".lvchip"), langA11y: chipA11y(".langchip"), waveA11y,
  };
};`;

// ---------- pixel read-back helper (defined in the page, then called per capture) ----------
// NB: Runtime's awaitPromise only kicks in when the expression's VALUE is the promise. Wrapping it in
// JSON.stringify() (as evalJson does) stringifies the pending Promise to "{}" and silently yields
// nothing — so this is defined bare and called through evalJsonAsync.
const PX_DEF = `window.__p9px = async function(url, opt){
  const load = async (u) => { const im = new Image(); im.src = u; await im.decode();
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
    return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; };
  const img = await load(url), d = img.d, W = img.w, H = img.h;
  const L = (i) => 0.2126 * d[i] + 0.7152 * d[i+1] + 0.0722 * d[i+2];
  const out = { w: W, h: H, px: W * H };
  if (opt && opt.exact) {                       // exact-colour census (sentinel / plate-fill method)
    const want = new Map(), near = new Map();
    for (const s of opt.exact) { want.set(s, 0); near.set(s, 0); }
    const parsed = opt.exact.map((s) => [s, s.split(",").map(Number)]);
    for (let i = 0; i < d.length; i += 4) {
      const k = d[i] + "," + d[i+1] + "," + d[i+2];
      if (want.has(k)) { want.set(k, want.get(k) + 1); continue; }
      for (const [s, p] of parsed) if (Math.abs(d[i]-p[0]) <= 6 && Math.abs(d[i+1]-p[1]) <= 6 && Math.abs(d[i+2]-p[2]) <= 6) { near.set(s, near.get(s) + 1); break; }
    }
    out.exact = Object.fromEntries(want); out.nearMiss = Object.fromEntries(near);
  }
  if (opt && opt.hue) {                         // vignette-proof classification: #vignette sits ABOVE the
    // HUD (z-index 4 vs 2) and darkens the top-left corner, so exact equality loses ~8% of the plate to a
    // multiply that preserves hue. A magenta pixel is still r≈b, g≈0 after a black radial gradient.
    const want = new Map(); for (const h of opt.hue) want.set(h[0], 0);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g2 = d[i+1], b = d[i+2];
      for (const [name, kind] of opt.hue) {
        const ok = kind === "magenta" ? (Math.abs(r - b) <= 10 && g2 <= 10 && Math.min(r, b) >= 40)
                                      : (Math.abs(g2 - b) <= 10 && r <= 10 && Math.min(g2, b) >= 40);
        if (ok) { want.set(name, want.get(name) + 1); break; }
      }
    }
    out.hue = Object.fromEntries(want);
  }
  if (opt && opt.modal) {                        // top colours inside a sub-rect: what the plate actually painted
    const [x0, y0, x1, y1] = opt.box, hist = new Map();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4;
      const k = d[i] + "," + d[i+1] + "," + d[i+2]; hist.set(k, (hist.get(k) || 0) + 1); }
    out.modal = [...hist.entries()].sort((a, b) => b[1] - a[1]).slice(0, opt.modal).map(([k, n]) => ({ rgb: k, n }));
  }
  if (opt && opt.rows) {                          // per-row classifier census: WHERE the residue sits
    const [x0, y0, x1, y1] = opt.rows, rows = [];
    for (let y = y0; y < y1; y++) { let magenta = 0, cyan = 0, other = 0, dark = 0;
      for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4, r = d[i], g2 = d[i+1], b = d[i+2];
        if (Math.abs(r - b) <= 10 && g2 <= 10 && Math.min(r, b) >= 40) magenta++;
        else if (Math.abs(g2 - b) <= 10 && r <= 10 && Math.min(g2, b) >= 40) cyan++;
        else { other++; if (0.2126*r + 0.7152*g2 + 0.0722*b < 40) dark++; } }
      rows.push({ y, magenta, cyan, other, dark }); }
    out.rows = rows;
  }
  if (opt && opt.box && opt.mode) {              // ink box + horizontal run widths inside a sub-rect
    const [x0, y0, x1, y1] = opt.box;
    const light = opt.mode === "light", thr = opt.thr ?? (light ? 200 : 128);
    // opt.disc keeps the search inside a circle. A round key's bounding RECTANGLE reaches past the key
    // itself, so a rect-only scan folds the world behind the key into the glyph box — measured here as a
    // 43px "glyph" on a 48px key, made of dark building.
    const disc = opt.disc || null;
    const keep = disc ? (x, y) => (x - disc.cx) * (x - disc.cx) + (y - disc.cy) * (y - disc.cy) <= disc.r * disc.r : null;
    let minx = 1e9, miny = 1e9, maxx = -1, maxy = -1, n = 0; const runs = [];
    for (let y = y0; y < y1; y++) { let rs = -1;
      for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4; const hit = light ? (L(i) > thr) : (L(i) < thr);
        if (hit && (!keep || keep(x, y))) { if (rs < 0) rs = x; n++; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; }
        else if (rs >= 0) { runs.push(x - rs); rs = -1; } }
      if (rs >= 0) runs.push(x1 - rs); }
    out.box = n ? { minx, miny, maxx, maxy, w: maxx - minx + 1, h: maxy - miny + 1, px: n } : null;
    if (runs.length) { runs.sort((a, b) => a - b);
      out.runs = { n: runs.length, min: runs[0], p10: runs[Math.floor(runs.length * 0.1)],
        median: runs[Math.floor(runs.length * 0.5)], p90: runs[Math.floor(runs.length * 0.9)], max: runs[runs.length - 1] }; }
  }
  if (opt && opt.diff) {                           // per-pixel change between this capture and a second one
    const b2 = await load(opt.diff);
    if (b2.w !== W || b2.h !== H) { out.diffError = "size mismatch " + W + "x" + H + " vs " + b2.w + "x" + b2.h; return out; }
    const [x0, y0, x1, y1] = opt.box ?? [0, 0, W, H];
    let sum = 0, max = 0, n = 0, changed = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4;
      const dd = Math.abs(d[i] - b2.d[i]) + Math.abs(d[i + 1] - b2.d[i + 1]) + Math.abs(d[i + 2] - b2.d[i + 2]);
      sum += dd; if (dd > max) max = dd; n++; if (dd > 6) changed++; }
    out.diff = { px: n, meanAbsSum: +(sum / n).toFixed(2), maxAbsSum: max, changedPx: changed, changedPct: +(100 * changed / n).toFixed(2) };
  }
  return out;
};

/* The decisive occlusion test, and the reason it is not a two-frame diff.
   Three captures of the plate's own rect:
     W = the world alone (HUD hidden)          — the control
     S = the same rect with the plate repainted in two sentinel colours no world pixel can produce
   Compositing is linear, so for a pixel the HUD actually painted:  S = W + t*(P - W)  for some P in
   {magenta, cyan} and 0 <= t <= 1. Fit t by least squares and measure the residual. Three verdicts:
     hud       0.06 <= t, residual <= 10   -> the HUD repainted this pixel; it won
     unchanged t < 0.06                     -> the HUD painted NOTHING here: the world shows through.
                                               This is the occlusion count, and it is exact.
     unstable  residual > 10                -> the world itself moved between W and S (it animates), so the
                                               pixel carries no information. Excluded, and reported: a
                                               two-frame "diff" silently files all of these under "occluded".
   Counting the antialiased pill edge as occlusion was the trap in the first draft of this probe: the
   plate's own curved ends are a symmetric band of blended pixels (see r5.occ.rowCensus) and a hue or
   exact-equality test scores every one of them as "not the HUD". The line fit does not: a 50% blend of
   magenta over the backdrop is exactly t = 0.5 on the line. */
window.__p9seg = async function(urlW, urlS, opt) {
  const load = async (u) => { const im = new Image(); im.src = u; await im.decode();
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
    return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; };
  const A = await load(urlW), B = await load(urlS);
  if (A.w !== B.w || A.h !== B.h) return { error: "size mismatch " + A.w + "x" + A.h + " vs " + B.w + "x" + B.h };
  const P = opt.plate, TOL = opt.tol ?? 10, T0 = opt.t0 ?? 0.06;
  // The interior window: for a pill of w x h with radius r, every pixel with r <= x < w-r and 2 <= y < h-2
  // is inside the shape with no curved boundary anywhere near it, so nothing there can be the plate's own
  // silhouette. Occlusion is measured HERE. The full-plate count is kept beside it and is dominated by the
  // plate's own transparent rounded ends, which are symmetric about the horizontal centre line by
  // construction — see the row census, which comes out mirrored to the pixel.
  const IW = opt.interior ?? [0, 0, A.w, A.h];
  let hud = 0, unchanged = 0, unstable = 0, iHud = 0, iUnchanged = 0, iUnstable = 0, iPx = 0;
  const rows = [];
  for (let y = 0; y < A.h; y++) {
    let rh = 0, rn = 0, ru = 0;
    for (let x = 0; x < A.w; x++) {
      const i = (y * A.w + x) * 4;
      const ar = A.d[i], ag = A.d[i + 1], ab = A.d[i + 2], br = B.d[i], bg = B.d[i + 1], bb = B.d[i + 2];
      let best = 1e9, bestT = 0;
      for (const p of P) {
        const dr = p[0] - ar, dg = p[1] - ag, db = p[2] - ab, den = dr * dr + dg * dg + db * db;
        if (den < 9) continue;                    // backdrop already that colour: no line to fit
        let t = ((br - ar) * dr + (bg - ag) * dg + (bb - ab) * db) / den;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(br - (ar + t * dr), bg - (ag + t * dg), bb - (ab + t * db));
        if (d < best) { best = d; bestT = t; }
      }
      const inside = x >= IW[0] && x < IW[2] && y >= IW[1] && y < IW[3];
      if (inside) iPx++;
      if (best > TOL) { unstable++; ru++; if (inside) iUnstable++; }
      else if (bestT < T0) { unchanged++; rn++; if (inside) iUnchanged++; }
      else { hud++; rh++; if (inside) iHud++; }
    }
    rows.push({ y, hud: rh, unchanged: rn, unstable: ru });
  }
  const px = A.w * A.h, judged = px - unstable, iJudged = iPx - iUnstable;
  return { w: A.w, h: A.h, px, hud, unchanged, unstable, rows, interior: IW, iPx, iHud, iUnchanged, iUnstable,
    occludedPct: judged ? +(100 * unchanged / judged).toFixed(2) : null,
    hudPaintedPct: judged ? +(100 * hud / judged).toFixed(2) : null,
    occludedPct_interior: iJudged ? +(100 * iUnchanged / iJudged).toFixed(2) : null,
    hudPaintedPct_interior: iJudged ? +(100 * iHud / iJudged).toFixed(2) : null,
    interiorJudgedPx: iJudged, interiorUnstablePx: iUnstable,
    residualTol: TOL, t0: T0 };
};`;

/* R6-4 · "控件外缘与相邻世界像素的色相差", and WHY it is not a two-frame diff.
   The world is a WebGL canvas that animates, so subtracting two frames measures how far the scene moved,
   not how close two neighbouring colours are. This reads ONE frame and compares neighbouring pixels:
   for every control, the outer half-pixel of the control's own silhouette (E) is compared against every
   pixel in the 3.5..14px band immediately outside it (O), as CIE76 dE*ab in L*a*b* (D65).
   Two things the first draft of this probe got wrong, both of which read as a perfect score:
     1) the band's inner bound was 3 DEVICE px, but the controls carry a `0 3px 0` hard drop shadow, which
        at dsf 2 is 6 device px tall — so the "world" band was still inside the control's own shadow.
     2) every control in the bar wears the SAME 2px white ring, and the bar's gaps are 8px, so a band that
        is 14px wide reaches straight into the next control's ring. Measuring "control vs control" is not
        the question; the question is "control vs WORLD". So the caller passes a mask of the HUD's own
        content rects and every band pixel that lands on one is dropped (full-bleed layers — #hud itself,
        the aim pad, and the new .topscrim backdrop — are excluded from that mask by design: the backdrop
        is the thing being measured, not a neighbour to hide behind).
   And a third, subtler one: the edge set used to be the outermost HALF PIXEL of the silhouette, which is
   an antialiased blend of the white ring and whatever is behind it. That made a dark backdrop look
   dangerous for the wrong reason — a white ring half-blended into black is a mid grey, and a mid grey
   matches some other edge blend somewhere in the frame. The control's edge is its RING, so the edge set
   is now the 0.6..2.2px band just inside the silhouette, and the "edge colour" is that set's MODAL colour
   rather than each pixel's own: a single antialiased pixel on a rounded cap can sit 50% over the fill and
   would otherwise be compared as if it were the ring. The headline is the SPATIALLY NEAREST world pixel
   per edge pixel, not the best match anywhere in a 14px neighbourhood — "nearest" is the question, and a
   14px search happily reports a match 70px away that says nothing about the silhouette. */
const EDGE_DEF = `window.__p9edge = async function(url, dsf, boxes, hudRects) {
  const im = new Image(); im.src = url; await im.decode();
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, IW = c.width, IH = c.height;
  const lin = new Float64Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const labCache = new Map();
  const lab = (p) => { let v = labCache.get(p); if (v) return v;
    const i = p * 4, r = lin[d[i]], gg = lin[d[i + 1]], b = lin[d[i + 2]];
    const fyy = f(0.2126729 * r + 0.7151522 * gg + 0.0721750 * b);
    v = [116 * fyy - 16, 500 * (f((0.4124564 * r + 0.3575761 * gg + 0.1804375 * b) / 0.95047) - fyy),
         200 * (fyy - f((0.0193339 * r + 0.1191920 * gg + 0.9503041 * b) / 1.08883))];
    labCache.set(p, v); return v; };
  const rgbAt = (p) => { const i = p * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const hueOf = (p) => { const i = p * 4, r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), dl = mx - mn; if (dl < 1e-6) return null;
    let h; if (mx === r) h = ((gg - b) / dl) % 6; else if (mx === gg) h = (b - r) / dl + 2; else h = (r - gg) / dl + 4;
    h *= 60; if (h < 0) h += 360; return Math.round(h); };
  const hueGap = (h1, h2) => { if (h1 == null || h2 == null) return null;
    const dl = Math.abs(h1 - h2) % 360; return dl > 180 ? 360 - dl : dl; };
  const sd = (px, py, hx, hy, r) => { const qx = Math.abs(px) - hx + r, qy = Math.abs(py) - hy + r;
    return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r; };
  // Lab of an arbitrary RGB triple (the ring's modal colour is a bucket average, not a pixel on screen)
  const labOfRgb = (c) => { const R = lin[c[0]], G = lin[c[1]], B = lin[c[2]];
    const fyy = f(0.2126729 * R + 0.7151522 * G + 0.0721750 * B);
    return [116 * fyy - 16, 500 * (f((0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047) - fyy),
            200 * (fyy - f((0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883))]; };
  const CSS_RING_IN = 0.6, CSS_RING_OUT = 2.2, CSS_IN = 3.5, CSS_OUT = 14;
  const RIN = CSS_RING_IN * dsf, ROUT = CSS_RING_OUT * dsf, IN = CSS_IN * dsf, OUT = CSS_OUT * dsf;
  const mask = (hudRects || []).map((r) => ({ x0: r.x * dsf - 1, y0: r.y * dsf - 1, x1: (r.x + r.w) * dsf + 1, y1: (r.y + r.h) * dsf + 1 }));
  const masked = (x, y) => { for (const m of mask) if (x >= m.x0 && x <= m.x1 && y >= m.y0 && y <= m.y1) return true; return false; };
  const out = { dsf, image: { w: IW, h: IH }, ringCssPx: [CSS_RING_IN, CSS_RING_OUT], bandCssPx: [CSS_IN, CSS_OUT],
    hudRectsMasked: mask.length,
    metric: "CIE76 dE*ab (L*a*b*, D65) between a control's own RING COLOUR (the modal colour of the "
      + CSS_RING_IN + ".." + CSS_RING_OUT + "px band just inside its silhouette) and the nearest WORLD pixel in the "
      + CSS_IN + ".." + CSS_OUT + "px band outside it. The key's own 3px drop shadow is excluded by the inner bound and"
      + " every band pixel that lands on another HUD element is dropped. nearMinDE is the headline (spatially nearest);"
      + " minDE additionally reports the best match anywhere in that band, the looser reading.",
    controls: [] };
  let worst = null;
  for (const b of boxes) {
    const x0 = Math.round(b.x * dsf), y0 = Math.round(b.y * dsf);
    const x1 = Math.round((b.x + b.w) * dsf), y1 = Math.round((b.y + b.h) * dsf);
    const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, rr = Math.min(b.radius * dsf, hx, hy);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const E = [], O = [];
    for (let y = Math.max(0, Math.floor(y0 - OUT)); y <= Math.min(IH - 1, Math.ceil(y1 + OUT)); y++)
      for (let x = Math.max(0, Math.floor(x0 - OUT)); x <= Math.min(IW - 1, Math.ceil(x1 + OUT)); x++) {
        const s = sd(x + 0.5 - cx, y + 0.5 - cy, hx, hy, rr);
        if (s < 0 && -s >= RIN && -s <= ROUT) E.push(y * IW + x);
        else if (s >= IN && s <= OUT && !masked(x, y)) O.push(y * IW + x);
      }
    if (!E.length || !O.length) { out.controls.push({ name: b.name, error: "empty ring or band", edgePx: E.length, bandPx: O.length }); continue; }
    // The ring's own colour = the modal colour of the edge band, as the mean of its winning bucket. Taking
    // the mode rather than a single pixel is what keeps one antialiased pixel on a rounded cap (which can
    // sit half over the fill) out of the comparison.
    const bucket = new Map();
    for (const p of E) { const k = (d[p * 4] >> 4) + "," + (d[p * 4 + 1] >> 4) + "," + (d[p * 4 + 2] >> 4);
      const e = bucket.get(k); if (e) { e.n++; e.r += d[p * 4]; e.g += d[p * 4 + 1]; e.b += d[p * 4 + 2]; }
      else bucket.set(k, { n: 1, r: d[p * 4], g: d[p * 4 + 1], b: d[p * 4 + 2] }); }
    let top = null; for (const e of bucket.values()) if (!top || e.n > top.n) top = e;
    const ringRgb = [Math.round(top.r / top.n), Math.round(top.g / top.n), Math.round(top.b / top.n)];
    const ringShare = +(100 * top.n / E.length).toFixed(1);
    const ringL = labOfRgb(ringRgb);
    const de76 = (A, Z) => Math.sqrt((A[0] - Z[0]) * (A[0] - Z[0]) + (A[1] - Z[1]) * (A[1] - Z[1]) + (A[2] - Z[2]) * (A[2] - Z[2]));
    const per = [];
    for (const ep of E) {
      const a = lab(ep), ex = ep % IW, ey = Math.floor(ep / IW);
      let best = 1e9, bo = -1, nd2 = 1e18, no = -1;
      for (const op of O) { const de = de76(a, lab(op)); if (de < best) { best = de; bo = op; }
        const ox = op % IW, oy = Math.floor(op / IW), s2 = (ox - ex) * (ox - ex) + (oy - ey) * (oy - ey);
        if (s2 < nd2) { nd2 = s2; no = op; } }
      per.push({ p: ep, o: bo, de: best, n: no, nDE: de76(ringL, lab(no)), nDistCss: Math.sqrt(nd2) / dsf });
    }
    per.sort((a, b2) => a.de - b2.de);
    const perNear = per.slice().sort((a, b2) => a.nDE - b2.nDE);
    const pick = (k) => +per[Math.min(per.length - 1, Math.floor(per.length * k))].de.toFixed(2);
    const pickNear = (k) => +perNear[Math.min(perNear.length - 1, Math.floor(perNear.length * k))].nDE.toFixed(2);
    const spot = (rec) => { const p = rec.p, o = rec.n;
      return { cssX: +(p % IW / dsf).toFixed(1), cssY: +Math.floor(p / IW / dsf).toFixed(1),
        controlRgb: rgbAt(p), controlHue: hueOf(p),
        neighbourAt: { cssX: +(o % IW / dsf).toFixed(1), cssY: +Math.floor(o / IW / dsf).toFixed(1), rgb: rgbAt(o), hue: hueOf(o),
          distCss: +rec.nDistCss.toFixed(1) },
        hueGapDeg: hueGap(hueOf(p), hueOf(o)),
        rgbL1: Math.abs(d[p * 4] - d[o * 4]) + Math.abs(d[p * 4 + 1] - d[o * 4 + 1]) + Math.abs(d[p * 4 + 2] - d[o * 4 + 2]) }; };
    const rec = { name: b.name, rect: b, edgePx: E.length, worldBandPx: O.length,
      ringRgb, ringModalSharePct: ringShare,
      minDE: +per[0].de.toFixed(2), p05DE: pick(0.05), p50DE: pick(0.5), maxDE: +per[per.length - 1].de.toFixed(2),
      nearestMinDE: +perNear[0].nDE.toFixed(2), nearestP05DE: pickNear(0.05), nearestP50DE: pickNear(0.5),
      nearestAt: spot(perNear[0]),
      worstAt: spot(per[0]), top3: per.slice(0, 3).map(spot),
      shareUnder10: +(100 * per.filter((p) => p.nDE < 10).length / per.length).toFixed(1),
      shareUnder20: +(100 * per.filter((p) => p.nDE < 20).length / per.length).toFixed(1) };
    out.controls.push(rec);
    if (!worst || rec.nearestMinDE < worst.minDE) worst = { control: rec.name, minDE: rec.nearestMinDE, ...rec.nearestAt, bandMinDE: rec.minDE };
  }
  out.worst = worst;
  out.globalMinDE = worst ? worst.minDE : null;
  out.globalBandMinDE = out.controls.reduce((a, c) => (c.error ? a : Math.min(a, c.minDE)), 1e9);
  if (out.globalBandMinDE === 1e9) out.globalBandMinDE = null;
  return out;
};`;

async function pxDefine(sid) { await evalJs(sid, PX_DEF); }
async function edgeDefine(sid) { await evalJs(sid, EDGE_DEF); }
async function seg(sid, urlW, urlS, opt) {
  return await evalJsonAsync(sid, `(async () => { try { return await window.__p9seg(${JSON.stringify(urlW)}, ${JSON.stringify(urlS)}, ${JSON.stringify(opt)}); } catch (e) { return { error: String(e && e.message || e) }; } })()`);
}
async function px(sid, url, opt) {
  return await evalJsonAsync(sid, `(async () => { try { return await window.__p9px(${JSON.stringify(url)}, ${JSON.stringify(opt ?? null)}); } catch (e) { return { error: String(e && e.message || e) }; } })()`);
}
const capture = async (sid, clip) => {
  const r = await send("Page.captureScreenshot", { format: "png", fromSurface: true, clip: { ...clip, scale: 1 } }, sid);
  return "data:image/png;base64," + r.result.data;
};
const clipOf = (r, pad = 0) => ({
  x: Math.max(0, Math.round(r.x - pad)), y: Math.max(0, Math.round(r.y - pad)),
  width: Math.max(2, Math.round(r.w + pad * 2)), height: Math.max(2, Math.round(r.h + pad * 2)),
});

const PLATE = '#hud [id^="round-"]';
// A Vite full-reload (another agent touching a watched file) can wipe the HUD between two evaluates. Left
// unguarded that shows up as a plausible-looking zero: a vanished plate reads as "0% of the sentinel
// survived". So every stage gates on the plate actually being there, and a sentinel that did not take is a
// hard error, not a number.
const plateReady = async (sid, ms = 9000) => {
  try { await waitForExpr(sid, `!!document.querySelector(${JSON.stringify(PLATE)})`, ms, 200); return true; }
  catch { throw new Error("the wave plate vanished mid-probe (page reloaded — another agent is editing watched files)"); }
};

// R5-1 · PIXEL-measured ink weight. Two 4x captures of the plate's text area: natural palette (white
// fill on the ink plate -> the FILL box, i.e. cap height) and a probe-only inverted backdrop (white
// plate -> the white glyph fill merges into it and only the dark outline survives -> the OUTLINE box and
// its run widths). k comes out twice: narrowest dark run, and (outlineH - fillH)/2.
async function inkStats(sid, waveRect, parts) {
  if (!waveRect || !parts?.length) return null;
  await plateReady(sid);
  const before = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
  const pad = 4, x = Math.max(0, Math.round(waveRect.x - pad)), y = Math.max(0, Math.round(waveRect.y - pad));
  const w = Math.max(2, Math.round(waveRect.w + pad * 2)), h = Math.max(2, Math.round(waveRect.h + pad * 2));
  // per-part sub-rects, in CSS px, snapped inside the plate's border box
  const partBoxes = parts.map((p) => {
    const t = p.textRect; if (!t) return null;
    return { text: p.text, x0: Math.max(x + 2, Math.floor(t.x)), y0: Math.max(y + 2, Math.floor(t.y)),
      x1: Math.min(x + w - 2, Math.ceil(t.right)), y1: Math.min(y + h - 2, Math.ceil(t.bottom)) };
  });
  const DSF = 4;
  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: DSF, mobile: before.w < 700 }, sid);
  await sleep(320);
  try {
    await pxDefine(sid);
    await sleep(80);
    const fillUrl = await capture(sid, { x, y, width: w, height: h });
    await evalJs(sid, STYLE_SET(INK_ID, INK_CSS));
    await sleep(260);
    const outlineUrl = await capture(sid, { x, y, width: w, height: h });
    await evalJs(sid, STYLE_CLEAR(INK_ID));
    await sleep(200);
    const toDev = (b, s) => [Math.max(0, Math.round((b.x0 - x) * s)), Math.max(0, Math.round((b.y0 - y) * s)),
      Math.min(w * s, Math.round((b.x1 - x) * s)), Math.min(h * s, Math.round((b.y1 - y) * s))];
    const out = { dsf: DSF, clip: { x, y, w, h }, restoredCss: "stylesheet " + INK_ID + " removed", parts: [] };
    for (const b of partBoxes) {
      if (!b) { out.parts.push(null); continue; }
      const dev = toDev(b, DSF);
      const outline = await px(sid, outlineUrl, { mode: "dark", thr: 128, box: dev });
      // Second pass for the FILL box, bounded by the outline box: the plate's own 82%-white ring is also
      // above the light threshold, so an unbounded light search over the natural capture measures the ring,
      // not the glyph. The outline box (dark on a white plate) contains nothing but the glyph.
      let fill = null;
      if (outline?.box) {
        const inset = [dev[0], Math.max(dev[1], outline.box.miny - 2), dev[2], Math.min(dev[3], outline.box.maxy + 3)];
        fill = await px(sid, fillUrl, { mode: "light", thr: 200, box: inset });
      }
      const fillH = fill?.box?.h ?? null, outH = outline?.box?.h ?? null;
      out.parts.push({
        text: b.text, cssBox: { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 },
        fillBoxH_dev: fillH, fillBoxW_dev: fill?.box?.w ?? null,
        outlineBoxH_dev: outH, outlineBoxW_dev: outline?.box?.w ?? null,
        capHeightCss: fillH == null ? null : +(fillH / DSF).toFixed(2),
        outlineH_css: outH == null ? null : +(outH / DSF).toFixed(2),
        strokeFromBoxCss: (fillH == null || outH == null) ? null : +(((outH - fillH) / 2) / DSF).toFixed(2),
        runWidthsDev: outline?.runs ?? null,
        strokeNarrowestRunCss: outline?.runs ? +(outline.runs.min / DSF).toFixed(2) : null,
        strokeMedianRunCss: outline?.runs ? +(outline.runs.median / DSF).toFixed(2) : null,
        strokeWidestRunCss: outline?.runs ? +(outline.runs.max / DSF).toFixed(2) : null,
      });
    }
    const wholeFill = await px(sid, fillUrl, { mode: "light", thr: 200, box: [0, 0, w * DSF, h * DSF] });
    const wholeOut = await px(sid, outlineUrl, { mode: "dark", thr: 128, box: [0, 0, w * DSF, h * DSF] });
    out.whole = { fillBoxH_dev: wholeFill?.box?.h ?? null, outlineBoxH_dev: wholeOut?.box?.h ?? null };
    return out;
  } catch (e) {
    await evalJs(sid, `(() => { const e = document.querySelector('#hud [id^="round-"]'); if (e) { e.style.cssText = e.getAttribute("data-p9-prev-css") || ""; e.removeAttribute("data-p9-prev-css"); } return 1; })()`).catch(() => {});
    return { error: String(e && e.message || e) };
  } finally {
    await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 1, mobile: before.w < 700 }, sid);
    await sleep(280);
  }
}

// R5-2 · "被建筑覆盖的像素占比". The world canvas is WebGL and animates, so a two-frame screenshot diff
// is not a measurement. Instead the plate is repainted with two sentinel colours no world pixel can
// produce (magenta plate, cyan ink), the frame is read back, and occluded% = 1 - (sentinel pixels inside
// the plate's PAINTED area). Backed by a DOM hit-test grid with pointer-events forced on (the HUD root is
// pointer-events:none, so elementFromPoint would otherwise only ever return the aim pad).
// Both probe overrides below go in as a <style> in document.head, NOT as inline styles on the plate.
// ui.js re-renders the whole HUD (view.innerHTML = render(...)) the moment any state clock ticks — and
// `bit(s.startedAt, 9200)` alone guarantees one re-render 9.2s into a run, which lands squarely inside a
// probe. An inline override silently evaporates at that point and the sentinel capture comes back showing
// the untouched plate: a measurement that reads as "nothing was occluded" because the thing being measured
// was never applied. A stylesheet survives the re-render; the checks that follow prove it took.
const STYLE_SET = (id, css) => `(() => {
  const old = document.getElementById(${JSON.stringify(id)}); if (old) old.remove();
  const s = document.createElement("style"); s.id = ${JSON.stringify(id)}; s.textContent = ${JSON.stringify(css)};
  document.head.appendChild(s);
  return 1; })()`;
const STYLE_CLEAR = (id) => `(() => { const s = document.getElementById(${JSON.stringify(id)}); if (s) { s.remove(); return 1; } return 0; })()`;
const OCC_ID = "p9-r5-occ-sentinel", INK_ID = "p9-r5-ink-invert";
const OCC_CSS = `#hud .waveplate{background:#ff00ff !important;background-image:none !important;border-color:#ff00ff !important;box-shadow:none !important;color:#00ffff !important}
#hud .waveplate span{color:#00ffff !important;text-shadow:none !important;-webkit-text-stroke:0 !important}`;
// the ink outline IS the text-shadow: only the plate inverts, so the white glyph fill merges into the white
// plate and the dark outline stands alone as the only thing left to measure.
const INK_CSS = `#hud .waveplate{background:#ffffff !important;background-image:none !important;border-color:transparent !important;box-shadow:none !important}`;
const OCC_SET = STYLE_SET(OCC_ID, OCC_CSS);
const OCC_CLEAR = STYLE_CLEAR(OCC_ID);

async function occStats(sid, waveRect, parts) {
  if (!waveRect) return null;
  try {
    await plateReady(sid);
    // --- DOM hit-test grid, with the HUD made hit-testable for the duration
    const hit = await evalJson(sid, `(() => {
      const e = document.querySelector('#hud [id^="round-"]'); if (!e) return null;
      const hud = document.getElementById("hud");
      hud.style.pointerEvents = "auto"; for (const n of hud.querySelectorAll("*")) n.style.pointerEvents = "auto";
      const r = e.getBoundingClientRect(), step = 2;
      let inHud = 0, total = 0; const foreign = new Map();
      for (let y = Math.floor(r.top) + 1; y < r.bottom; y += step) for (let x = Math.floor(r.left) + 1; x < r.right; x += step) {
        const el = document.elementFromPoint(x, y); total++;
        if (el && hud.contains(el)) inHud++;
        else { const k = el ? el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") : "null"; foreign.set(k, (foreign.get(k) || 0) + 1); }
      }
      const top = document.elementFromPoint(Math.floor(r.left + r.width / 2), Math.floor(r.top + r.height / 2));
      return { step, total, inHud, inHudPct: total ? +(100 * inHud / total).toFixed(2) : null,
        foreign: Object.fromEntries(foreign),
        centreTopmost: top ? top.tagName.toLowerCase() + (top.id ? "#" + top.id : "") + (typeof top.className === "string" && top.className ? "." + top.className.trim().split(/\\s+/)[0] : "") : "null" };
    })()`);
    await evalJs(sid, OCC_CLEAR);
    // --- sentinel read-back
    await sleep(180);
    // Geometry is read in the SAME evaluate that precedes the capture: at some viewports the emulated
    // pointer:coarse media query re-resolves between the DOM probe and this pass, and a rect measured
    // earlier (48px tall) against a live one (52px) makes the painted-area denominator wrong.
    const geo = await evalJson(sid, `(() => {
      const e = document.querySelector('#hud [id^="round-"]'); if (!e) return null;
      const cs = getComputedStyle(e), r = e.getBoundingClientRect();
      const rr = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.height / 2);
      const vig = document.getElementById("vignette"), fl = document.getElementById("flash");
      const z = (x) => x ? getComputedStyle(x).zIndex : null;
      return { x:r.x, y:r.y, w:r.width, h:r.height, radiusPx: +rr.toFixed(2),
        boxPx: +(r.width * r.height).toFixed(1),
        paintedPx: +(r.width * r.height - rr * rr * (4 - Math.PI)).toFixed(1),
        cornerPx: +(rr * rr * (4 - Math.PI)).toFixed(1),
        vignette: vig ? { zIndex: z(vig), opacity: getComputedStyle(vig).opacity, background: getComputedStyle(vig).background.slice(0, 90) } : null,
        flash: fl ? { zIndex: z(fl), opacity: getComputedStyle(fl).opacity } : null,
        hudHostZ: z(document.getElementById("hud-host")), hudZ: z(document.getElementById("hud")) };
    })()`);
    if (!geo) return { error: "wave plate vanished before the occlusion pass" };
    const clip = clipOf(geo, 0);
    // W: the world alone. Taken immediately before the sentinel so the 240ms between the two captures is
    // the only window in which the animated world can move — and those pixels are reported, not guessed.
    await evalJs(sid, `document.getElementById('hud').style.visibility = 'hidden'`);
    await sleep(140);
    const worldUrl = await capture(sid, clip);
    await evalJs(sid, `document.getElementById('hud').style.visibility = ''`);
    await sleep(100);
    const naturalUrl = await capture(sid, clip);
    await evalJs(sid, OCC_SET);
    await sleep(200);
    const occSetCheck = await evalJson(sid, `(() => {
      const e = document.querySelector('#hud [id^="round-"]');
      if (!e) return { found: false };
      const cs = getComputedStyle(e);
      return { found: true, bg: cs.backgroundColor, borderColor: cs.borderTopColor, inline: e.getAttribute("style"),
        spanColors: [...e.querySelectorAll("span")].map((s) => getComputedStyle(s).color) }; })()`);
    const sentinelUrl = await capture(sid, clip);
    await evalJs(sid, OCC_CLEAR);
    await sleep(200);
    await pxDefine(sid);
    const sent = await px(sid, sentinelUrl, { exact: ["255,0,255", "0,255,255"], hue: [["plate", "magenta"], ["ink", "cyan"]],
      rows: [0, 0, Math.round(clip.width), Math.round(clip.height)] });
    if (!occSetCheck?.found || !/255,\s*0,\s*255/.test(occSetCheck.bg ?? ""))
      throw new Error("sentinel repaint did not take (bg=" + (occSetCheck?.bg ?? "?") + "); the 0% below would be a lie");
    if (sent?.error || !Array.isArray(sent?.rows))
      throw new Error("sentinel read-back failed: " + (sent?.error ?? "no rows (page reloaded mid-read)"));
    const r = Math.max(1, Math.round(geo.radiusPx));
    const segv = await seg(sid, worldUrl, sentinelUrl, { plate: [[255, 0, 255], [0, 255, 255]], tol: 10, t0: 0.06,
      interior: [r, 2, Math.max(r + 1, Math.round(clip.width) - r), Math.max(3, Math.round(clip.height) - 2)] });
    if (segv?.error) throw new Error("occlusion segment fit failed: " + segv.error);
    const nat = await px(sid, naturalUrl, { exact: ["29,35,64", "255,255,255"], modal: 4,
      box: [2, 2, Math.max(4, Math.round(clip.width) - 4), Math.max(4, Math.round(clip.height) - 4)] });
    const total = sent?.px ?? 0;
    const platePx = (sent?.exact?.["255,0,255"] ?? 0) + (sent?.exact?.["0,255,255"] ?? 0);
    const huePx = (sent?.hue?.plate ?? 0) + (sent?.hue?.ink ?? 0);
    const natPlate = (nat?.exact?.["29,35,64"] ?? 0) + (nat?.exact?.["255,255,255"] ?? 0);
    // The plate's border box includes its own transparent rounded corners: a pill of w x h with radius r
    // paints w*h - r^2*(4-pi). Those pixels are the plate's own shape, not occlusion, so the headline
    // number is taken over the painted area only. Clip rounding adds at most a 1px band, reported below.
    const painted = geo.paintedPx;
    if (process.env.P9_DUMP) {
      // the residue the classifier cannot explain is the plate's own antialiased curved ends unless proven
      // otherwise, and "unless proven" is not evidence. Write both probe captures out and look at them.
      for (const [name, url] of [["sentinel", sentinelUrl], ["natural", naturalUrl], ["world", worldUrl]]) {
        writeFileSync(resolve(OUT, `_dump-${process.env.P9_DUMP}-${name}.png`), Buffer.from(url.split(",")[1], "base64"));
      }
    }
    return {
      method: "3-capture line fit: W = world alone, S = plate repainted in sentinels. Compositing is linear, "
        + "so a painted pixel satisfies S = W + t*(P-W); fit t per pixel. t<0.06 => the HUD painted nothing "
        + "there (that is the occlusion count); residual>10 => the world moved between W and S (excluded).",
      clip, totalPx: total, sentinelPx: platePx, huePx,
      // HEADLINE: pixels inside the plate's interior rectangle that the HUD did not repaint, over the
      // interior pixels that could be judged. The interior is the pill minus its own rounded ends.
      occludedPx: segv.iUnchanged, occludedPct: segv.occludedPct_interior,
      interiorPx: segv.iPx, interiorJudgedPx: segv.interiorJudgedPx, interiorWindow: segv.interior,
      hudPaintedPct: segv.hudPaintedPct_interior, unstablePx: segv.iUnstable,
      unstablePct: segv.iPx ? +(100 * segv.iUnstable / segv.iPx).toFixed(2) : null,
      // the same count over the WHOLE plate, which is dominated by the plate's own curved ends
      occludedPct_fullPlate: segv.occludedPct, occludedPx_fullPlate: segv.unchanged,
      fullPlateHudPct: segv.hudPaintedPct, fullPlateUnstablePx: segv.unstable,
      // the same count under a strict exact-colour rule, for comparison: it scores the plate's own
      // antialiased curved ends as occlusion, which is why it is not the headline
      occludedPct_hue: painted ? +(100 * (painted - huePx) / painted).toFixed(2) : null,
      occludedPct_exactOnly: painted ? +(100 * (painted - platePx) / painted).toFixed(2) : null,
      paintedArea: geo, sentinelCensus: sent?.exact ?? null, sentinelNearMiss: sent?.nearMiss ?? null,
      hueCensus: sent?.hue ?? null, sentRaw: sent, occSetCheck, segRaw: segv,
      rowCensus: segv.rows.map((r) => r.unchanged),
      note: "occludedPct is measured inside the plate's interior rectangle (window above), where no curved "
          + "boundary can reach. occludedPct_fullPlate covers the whole border box and is dominated by the plate's "
          + "own transparent rounded ends — its per-row residue (rowCensus) is mirrored top-to-bottom to the pixel, "
          + "which is what a stadium's own silhouette looks like and what world geometry does not. "
          + "occludedPct_hue / occludedPct_exactOnly are earlier, cruder rules kept for the record.",
      crossCheckNaturalPalette: { plateFill_1d2340_px: nat?.exact?.["29,35,64"] ?? null, inkFill_ffffff_px: nat?.exact?.["255,255,255"] ?? null,
        hudPaintedPx: natPlate, hudPaintedPct: nat?.px ? +(100 * natPlate / nat.px).toFixed(2) : null,
        modalColours: nat?.modal ?? null,
        note2: "lower bound: the plate's 2px white ring and its 3px drop shadow are blends, not exact fills. "
             + "modalColours[0] is what the plate fill actually looks like on screen: if it is darker than "
             + "29,35,64 something above the HUD is multiplying it." },
      hitTest: hit,
      // leak guard: the sentinel styles must be gone before the deliverable screenshot is taken, or the
      // next run's PNGs ship a magenta plate. Checked, not assumed.
      afterClear: await evalJson(sid, `(() => { const e = document.querySelector('#hud [id^="round-"]');
        if (!e) return null; const cs = getComputedStyle(e);
        return { bg: cs.backgroundColor, color: cs.color, leftoverStyles: ["p9-r5-occ-sentinel","p9-r5-ink-invert","p9-r5-revert"].filter((i) => document.getElementById(i)),
          spanColors: [...e.querySelectorAll("span")].map((s) => getComputedStyle(s).color),
          spanShadow: [...e.querySelectorAll("span")].map((s) => getComputedStyle(s).textShadow === "none" ? "none" : "set") }; })()`),
      partsRects: (parts || []).map((p) => ({ text: p.text, rect: p.textRect })),
    };
  } catch (e) {
    await evalJs(sid, OCC_CLEAR).catch(() => {});
    return { error: String(e && e.message || e) };
  }
}

// The R4 wave-readout spec, re-injected for a BEFORE capture. P9-R5 changed the metric twice (the occlusion
// classifier went exact-colour -> hue -> line-fit) and a before/after table is worthless unless both sides
// ran the same probe, so the "before" is reconstructed at capture time by overriding the R5 rules with
// their R4 values, rather than by reverting scripts/ui.js on disk: this repo has several agents editing at
// once and a mid-run revert of a shared file is how you ship someone else's half-finished work.
const REVERT_R5 = `(() => {
  if (document.getElementById("p9-r5-revert")) return "already";
  const s = document.createElement("style"); s.id = "p9-r5-revert";
  s.textContent = [
    "#hud-host{z-index:2 !important}",
    "#hud .waveplate{align-items:baseline !important;letter-spacing:-.5px !important}",
    "#hud .waverun{letter-spacing:-.5px !important}",
    "#hud .waveplate .wave-n,#hud .waveplate .wave-s{--ink-w:.075em !important}",
    "#hud .waveplate .wave-n{font-size:32px !important}",
    "#hud .waveplate .wave-s{font-size:19px !important}",
    "#hud .hpnum{display:block !important;line-height:24px !important}",
    "#hud .waveplate{animation:pop .35s ease-out !important}",
  ].join("");
  document.head.appendChild(s);
  return "injected";
})()`;
const UNREVERT_R5 = `(() => { const s = document.getElementById("p9-r5-revert"); if (s) { s.remove(); return "removed"; } return "none"; })()`;

// R6's own "before" switch. R6 changed four things, three of which are pure CSS, so the pre-R6 state can
// be rebuilt at capture time by one stylesheet — scripts/ui.js is a shared file and several agents work in
// this repo at once, so a mid-run revert of the file on disk is how you ship someone else's half-finished
// work. The fourth (the help glyph) is markup, not CSS, so it is NOT covered here: the BEFORE table for
// that one is the BEFORE capture taken before the edit, not a reconstructed frame. Stated, not hidden.
const REVERT_R6 = `(() => {
  if (document.getElementById("p9-r6-revert")) return "already";
  const s = document.createElement("style"); s.id = "p9-r6-revert";
  s.textContent = [
    "#hud .topscrim{display:none !important}",                                        // no backdrop
    "#hud .topbar{top:calc(var(--spawn-safe-area-top, 0px) + 14px) !important;gap:4px !important}", // rows at 14/66
    "#hud .waveplate{margin-left:14px !important}",                                   // the isolated 14
    "#hud .heroplate{gap:6px !important}",                                            // the 6px chip gap
  ].join("");
  document.head.appendChild(s);
  return "injected";
})()`;
const UNREVERT_R6 = `(() => { const s = document.getElementById("p9-r6-revert"); if (s) { s.remove(); return "removed"; } return "none"; })()`;
const SCRIM_ID = "p9-r6-scrim-off";
// The wave plate pops (`pop` starts at scale(.3)) whenever the round changes, and ui.js re-renders the
// whole HUD on any state tick, so a probe can catch the plate at 34.8x14.4 instead of 116x48. That is not
// a small error: at 0.3 the 2px ring is sub-pixel, the plate's own fill becomes the "edge" and the probe
// reports the control's silhouette matching itself at dE 0. The animation is frozen for the edge pass,
// the same way R5's tint probe freezes it, and the box sizes are asserted afterwards.
const FREEZE_ID = "p9-r6-freeze-anim";
const FREEZE_CSS = "#hud .waveplate,#hud .rbtn,#hud .lvchip,#hud .langchip,#hud .coinplate{animation:none !important}";

// R5-2b · does anything ABOVE the HUD actually tint it? #vignette (z-index 4, set by world.js from
// ctx.self.vignette to a dark-red radial gradient on damage) and #flash (z-index 4) both stack over
// #hud-host (z-index 2). At rest both are transparent, so a capture taken in a calm frame measures
// nothing and looks like a clean bill of health. Force the damage state and look again: the plate's
// declared fill rgb(29,35,64) either reaches the screen or it does not.
async function tintStats(sid, clip) {
  const box = [4, 4, Math.max(6, Math.round(clip.width) - 8), Math.max(6, Math.round(clip.height) - 8)];
  const grab = async () => {
    // occStats hides #hud for its world-only control frame. If anything between then and here reloads the
    // page mid-restore the HUD stays hidden and this silently photographs the world instead — which is how a
    // tint run once reported the plate's fill as 113,78,31 (a hazard stripe). Assert the backdrop, restore
    // it, and fail loudly if it is still wrong.
    const vis = await evalJson(sid, `(() => { const h = document.getElementById('hud');
      if (!h) return null; const c = getComputedStyle(h).visibility;
      if (c !== "visible") h.style.visibility = "";
      return { was: c, plate: !!document.querySelector('#hud [id^="round-"]') }; })()`);
    if (!vis) throw new Error("tint probe: #hud is gone (page reloaded)");
    if (vis.was !== "visible") throw new Error("tint probe: #hud was still hidden from the occlusion pass");
    const u = await capture(sid, clip);
    const r = await px(sid, u, { modal: 3, box });
    if (r?.error) throw new Error("tint probe read-back failed: " + r.error);
    return r?.modal ?? null;
  };
  const state = () => evalJson(sid, `(() => { const v = document.getElementById('vignette'), f = document.getElementById('flash');
    const cs = getComputedStyle(v), fs = getComputedStyle(f);
    return { vignetteZ: cs.zIndex, vignetteBg: (cs.backgroundImage || "none").slice(0, 110), vignetteOpacity: cs.opacity,
      flashZ: fs.zIndex, flashBg: (fs.backgroundColor || "none").slice(0, 60), flashOpacity: fs.opacity,
      hudHostZ: getComputedStyle(document.getElementById('hud-host')).zIndex }; })()`);
  await pxDefine(sid);
  // Two controls before the measurement, both learned the hard way:
  //  1) the plate carries `animation: pop .35s` and ui.js re-renders the whole HUD on any state tick, so a
  //     re-render restarts the animation from scale(.3) and the plate's pixels change hugely for reasons that
  //     have nothing to do with the vignette. Kill the animation for the duration.
  //  2) the world keeps animating, so measure the noise floor first: two captures 450ms apart with the
  //     vignette OFF. The tint claim is then "the vignette moves the plate by more than the scene does".
  const TINT_ID = "p9-r5-tint-freeze";
  await evalJs(sid, STYLE_SET(TINT_ID, "#hud .waveplate{animation:none !important}"));
  await sleep(260);
  const idleUrl = await capture(sid, clip);
  await sleep(450);
  const idle2Url = await capture(sid, clip);
  const idle = { modal: await px(sid, idleUrl, { modal: 3, box }), state: await state() };
  const noise = await px(sid, idle2Url, { diff: idleUrl, box });
  const set = await evalJson(sid, "(() => { try { __bh.ctx.self.vignette = 0.6; return 'set'; } catch (e) { return 'no: ' + String(e && e.message || e); } })()");
  await sleep(450);
  const hurtUrl = await capture(sid, clip);
  const hurt = { modal: await px(sid, hurtUrl, { modal: 3, box }), state: await state() };
  // The measurement is a DELTA, not an absolute colour: mean per-pixel |idle - hurt| over the plate's
  // interior. Asking "what colour is the plate now" needs the world behind it to be still and the capture
  // to have landed on the plate; asking "did switching the damage vignette on change a single pixel of it"
  // needs neither, and 0.00 is a much harder number to argue with than a mode.
  const delta = await px(sid, hurtUrl, { diff: idleUrl, box });
  await evalJson(sid, "(() => { try { __bh.ctx.self.vignette = 0; return 1; } catch { return 0; } })()").catch(() => {});
  await sleep(250);
  const restoredUrl = await capture(sid, clip);
  const restored = { modal: await px(sid, restoredUrl, { modal: 3, box }), state: await state() };
  const back = await px(sid, restoredUrl, { diff: idleUrl, box });
  await evalJs(sid, STYLE_CLEAR(TINT_ID));
  return { declaredFill: "29,35,64", setVignette: set, box, idle, hurt, restored,
    plateDelta: delta?.diff ?? null, noiseFloor: noise?.diff ?? null, recoveredDelta: back?.diff ?? null,
    deltaError: delta?.diffError ?? null,
    excessOverNoise: (delta?.diff && noise?.diff) ? +(delta.diff.meanAbsSum - noise.diff.meanAbsSum).toFixed(2) : null };
}

// R6-4 · the backdrop measurement, driver side. One dsf-2 frame of the top band, the control rects read
// in the SAME evaluate that precedes it (a Vite reload can change the layout between the two), then the
// page does the dE work. Geometry at a state the frame does not match is a plausible-looking wrong number.
async function edgeStats(sid) {
  try {
    await waitForExpr(sid, `!!document.querySelector("#hud .topscrim") || !!document.querySelector("#hud .rbtn")`, 9000, 200);
    await evalJs(sid, STYLE_SET(FREEZE_ID, FREEZE_CSS)).catch(() => {});
    await sleep(240);
    const before = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
    const DSF = 2, BAND = Math.min(300, before.h);    const geo = await evalJson(sid, `(() => {
      const R = (e) => { const r = e.getBoundingClientRect(); return { x:+r.x.toFixed(1), y:+r.y.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1) }; };
      const boxes = [];
      const add = (e, name) => { if (!e) return; const r = e.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        const cs = getComputedStyle(e);
        let rad = parseFloat(cs.borderTopLeftRadius) || 0;
        if (/999/.test(cs.borderTopLeftRadius)) rad = Math.min(r.width, r.height) / 2;
        boxes.push({ name, x:r.x, y:r.y, w:r.width, h:r.height, radius:rad }); };
      const hud = document.getElementById("hud");
      add(hud.querySelector(".rbtn:not(.spd)"), "pause");
      add(hud.querySelector(".rbtn.spd"), "speed");
      add(hud.querySelector('[id^="round-"]'), "wavePlate");
      add(hud.querySelector(".lvchip"), "levelChip");
      add(hud.querySelector(".helpbtn"), "helpQuestion");
      add(hud.querySelector(".langchip"), "langChip");
      add(document.getElementById("coinplate"), "coinPlate");
      const scrim = hud.querySelector(".topscrim");
      // The mask of "HUD content" the band must not measure against. Two rules, both learned the hard way:
      // full-bleed layers are left out (that is #hud, the aim pad, and the backdrop itself — masking the
      // backdrop would hide the very thing being measured), and so are the transparent LAYOUT wrappers.
      // .toprow / .topbar paint nothing but they span both rows, so including them blanks every band pixel
      // in the gaps between controls; the result is a probe that reports "the nearest world pixel is 51px
      // away" while a sea of world sits 4px away. Only elements that actually paint are masked.
      const hudRects = [];
      for (const e of hud.querySelectorAll("*")) {
        const r = e.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        if (r.top > ${BAND} + 40 || r.bottom < -40) continue;
        if (r.width >= innerWidth * 0.95) continue;             // #hud / #aimpad / .topscrim
        if (e.classList && e.classList.contains("topscrim")) continue;
        const cs = getComputedStyle(e);
        if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity <= 0.02) continue;
        const bgA = (() => { const m = /rgba?\\(([^)]+)\\)/.exec(cs.backgroundColor); if (!m) return cs.backgroundColor === "transparent" ? 0 : 1;
          const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return p.length > 3 ? p[3] : 1; })();
        const paints = bgA > 0.02 || (cs.backgroundImage && cs.backgroundImage !== "none")
          || (parseFloat(cs.borderTopWidth) || 0) > 0 || (cs.boxShadow && cs.boxShadow !== "none");
        if (!paints) continue;
        hudRects.push({ x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) });
      }
      return { boxes, hudRects, band: ${BAND}, dsf: ${DSF},
        scrim: scrim ? (() => { const cs = getComputedStyle(scrim), r = scrim.getBoundingClientRect();
          return { rect:{x:+r.x.toFixed(1),y:+r.y.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1)}, height: cs.height, bg: cs.backgroundImage.slice(0,240), display: cs.display, zIndex: cs.zIndex }; })() : null };
    })()`);
    if (!geo?.boxes?.length) return { error: "no top-bar boxes found" };
    // A mid-pop plate is 34.8x14.4, not 116x48. Assert the boxes are the size the CSS says they are
    // rather than trusting a frame that happened to land inside an animation.
    const squat = geo.boxes.filter((b) => b.w < 40 || b.h < 40);
    if (squat.length) return { error: `these boxes are smaller than any top-bar control: ${JSON.stringify(squat)}; the frame landed inside an animation`, geo };
    await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: DSF, mobile: before.w < 700 }, sid);
    await sleep(360);
    await edgeDefine(sid);
    const url = await capture(sid, { x: 0, y: 0, width: before.w, height: BAND });
    const res = await evalJsonAsync(sid, `(async () => { try {
      if (!window.__p9edge) return { error: "probe not defined" };
      return await window.__p9edge(${JSON.stringify(url)}, ${DSF}, ${JSON.stringify(geo.boxes)}, ${JSON.stringify(geo.hudRects)});
    } catch (e) { return { error: String(e && e.message || e) }; } })()`);
    if (res?.error === "probe not defined") {
      // Vite reloaded the page between defining the probe and reading the frame (parallel agents are
      // editing watched files); define it again and redo the read on the same geometry.
      await edgeDefine(sid);
      const retry = await evalJsonAsync(sid, `(async () => { try {
        if (!window.__p9edge) return { error: "probe still not defined after re-inject" };
        return await window.__p9edge(${JSON.stringify(url)}, ${DSF}, ${JSON.stringify(geo.boxes)}, ${JSON.stringify(geo.hudRects)});
      } catch (e) { return { error: String(e && e.message || e) }; } })()`);
      if (!retry?.error) return { ...retry, clip: { x: 0, y: 0, w: before.w, h: BAND }, scrimSpec: geo.scrim, hudRects: geo.hudRects, retriedAfterReload: true };
    }
    if (res?.error) return { error: res.error, geo };
    return { ...res, clip: { x: 0, y: 0, w: before.w, h: BAND }, scrimSpec: geo.scrim, hudRects: geo.hudRects };
  } catch (e) {
    return { error: String(e && e.message || e) };
  } finally {
    await evalJs(sid, STYLE_CLEAR(FREEZE_ID)).catch(() => {});
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})").catch(() => null);
    if (v) await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: 1, mobile: v.w < 700 }, sid).catch(() => {});
    await sleep(260);
  }
}

// R6-3 · the help "?"'s ink ring, measured the way R5 measured the wave plate's: natural palette gives the
// glyph's FILL box, a probe-only white button makes the fill merge into the button and leaves only the ink
// OUTLINE standing, and the ring is (outline - fill) / 2. The trophy is measured through the same pipe so
// "same stroke weight as the other round keys' icon" is a number and not an assertion.
const GLYPH_ID = "p9-r6-glyph-invert";
const glyphStats = async (sid) => {
  try {
    await waitForExpr(sid, `!!document.querySelector("#hud .helpbtn")`, 9000, 200);
    const before = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
    const DSF = 4, pad = 5;
    const targets = await evalJson(sid, `(() => {
      const hud = document.getElementById("hud");
      const help = hud.querySelector(".helpbtn");
      const tro = [...hud.querySelectorAll(".rbtn")].find((b) => b !== help && b.querySelector("svg[viewBox='0 0 48 48']"));
      return [["helpQuestion", help], ["trophy", tro]].filter(([, e]) => e).map(([n, e]) => {
        const r = e.getBoundingClientRect();
        return { name: n, x: r.x, y: r.y, w: r.width, h: r.height,
          svg: (() => { const s = e.querySelector("svg"); return s ? { w: s.getAttribute("width"), h: s.getAttribute("height"), viewBox: s.getAttribute("viewBox") } : null; })(),
          isTextGlyph: !e.querySelector("svg"), text: (e.textContent || "").trim().slice(0, 8) };
      });
    })()`);
    // The FILL scan needs a per-glyph light threshold, and one number cannot serve both: on the gold help
    // key the white core sits on a gold plate (plate L* is 168..212, core 255), so 235 separates them; on
    // the navy trophy key the cup is #ffd23f (L* 209) and the base #f0a300 (L* 168), so both need 150.
    // Picking one number for both either swallows the plate (help) or finds nothing (trophy).
    const lightThr = { helpQuestion: 235, trophy: 150 };
    await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: DSF, mobile: before.w < 700 }, sid);
    await sleep(360);
    await pxDefine(sid);
    const out = { dsf: DSF, lightThresholds: lightThr, targets: [] };
    for (const t of targets) {
      const x = Math.max(0, Math.round(t.x - pad)), y = Math.max(0, Math.round(t.y - pad));
      const w = Math.max(2, Math.round(t.w + pad * 2)), h = Math.max(2, Math.round(t.h + pad * 2));
      // scan only INSIDE the key, and only inside a disc: a round key's bounding RECTANGLE reaches past
      // the key itself, so a rect-only scan folds the world behind the key into the glyph box. (Measured:
      // a 43px "glyph" on a 48px key, made of dark building.) The disc clears the 2px ring: 48/2 - 2 - 1.5.
      const disc = { cx: Math.round((t.x + t.w / 2 - x) * DSF), cy: Math.round((t.y + t.h / 2 - y) * DSF), r: 19.5 * DSF };
      const dev = [0, 0, w * DSF, h * DSF];
      const natUrl = await capture(sid, { x, y, width: w, height: h });
      if (process.env.P9_DUMP) writeFileSync(resolve(OUT, `_dump-${process.env.P9_DUMP}-${t.name}-natural.png`), Buffer.from(natUrl.split(",")[1], "base64"));
      await evalJs(sid, STYLE_SET(GLYPH_ID, `#hud .rbtn{background:#ffffff !important;background-image:none !important;border-color:#ffffff !important;box-shadow:none !important}`));
      await sleep(240);
      const inkUrl = await capture(sid, { x, y, width: w, height: h });
      if (process.env.P9_DUMP) writeFileSync(resolve(OUT, `_dump-${process.env.P9_DUMP}-${t.name}-ink.png`), Buffer.from(inkUrl.split(",")[1], "base64"));
      // R5's lesson, applied here: an override that silently failed turns the read-back into a confident
      // wrong number. Read the key's own computed background back and fail loudly if it is still gold/navy.
      const applied = await evalJson(sid, `(() => { const e = document.getElementById("hud").querySelector(".helpbtn");
        const cs = getComputedStyle(e); return { bg: cs.backgroundColor, img: cs.backgroundImage.slice(0, 40), style: !!document.getElementById(${JSON.stringify(GLYPH_ID)}) }; })()`).catch(() => null);
      await evalJs(sid, STYLE_CLEAR(GLYPH_ID));
      await sleep(200);
      if (applied && !/255,\s*255,\s*255/.test(applied.bg ?? ""))
        return { error: `the white-key override did not take (bg=${applied.bg}, img=${applied.img}); the ink boxes below would be the untouched key`, applied };
      const ink = await px(sid, inkUrl, { mode: "dark", thr: 128, box: dev, disc });
      if (!ink?.box || ink.box.h > h * DSF * 0.8)
        return { error: `ink box ${JSON.stringify(ink?.box)} fills the whole scan window ${JSON.stringify(dev)}; the scan is not bounded to the glyph`, applied };
      let fill = null;
      if (ink?.box) {
        const ins = [ink.box.minx, Math.max(0, ink.box.miny - 2), ink.box.maxx + 1, Math.min(h * DSF, ink.box.maxy + 3)];
        fill = await px(sid, natUrl, { mode: "light", thr: lightThr[t.name] ?? 200, box: ins, disc });
      }
      const ih = ink?.box?.h ?? null, fh = fill?.box?.h ?? null;
      out.targets.push({ name: t.name, svg: t.svg, isTextGlyph: t.isTextGlyph, legacyText: t.isTextGlyph ? t.text : null,
        clip: { x, y, w, h },
        inkBoxDev: ink?.box ?? null, fillBoxDev: fill?.box ?? null,
        inkBoxCssH: ih == null ? null : +(ih / DSF).toFixed(2), inkBoxCssW: ink?.box ? +(ink.box.w / DSF).toFixed(2) : null,
        fillBoxCssH: fh == null ? null : +(fh / DSF).toFixed(2), fillBoxCssW: fill?.box ? +(fill.box.w / DSF).toFixed(2) : null,
        ringCssH: (ih == null || fh == null) ? null : +(((ih - fh) / 2) / DSF).toFixed(2),
        ringCssW: (ink?.box && fill?.box) ? +(((ink.box.w - fill.box.w) / 2) / DSF).toFixed(2) : null,
        inkRunWidths: ink?.runs ?? null });
    }
    out.leaked = await evalJson(sid, `!!document.getElementById(${JSON.stringify(GLYPH_ID)})`);
    return out;
  } catch (e) {
    await evalJs(sid, STYLE_CLEAR(GLYPH_ID)).catch(() => {});
    return { error: String(e && e.message || e) };
  } finally {
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})").catch(() => null);
    if (v) await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: 1, mobile: v.w < 700 }, sid).catch(() => {});
    await sleep(260);
  }
};

// R4-11 / R6 · local/index.html pins .bossbar at safeTop+114 (!important, for <=1150px wide OR <=520px
// tall) while ui.js puts the second control row at topPad+52. R6 moves that row, so the pair is measured
// again rather than assumed: force wave 10, wait for the boss, and report the vertical overlap of the two
// boxes (0 = flush, which is the state R4 shipped and R6 must not make worse).
const bossStats = async (sid) => {
  try {
    await evalJson(sid, "__bh.forceWave(10)").catch(() => {});
    const has = await pollJson(sid, "({b:!!__bh.state().boss, phase:__bh.state().phase})", (v) => v && (v.b || v.phase === "cards"), { timeoutMs: 25000, intervalMs: 200, what: "boss or cards" }).catch(() => null);
    if (!has?.b) return { skipped: "boss did not spawn (phase=" + has?.phase + ")" };
    const g = await evalJson(sid, `(() => {
      const hud = document.getElementById("hud"), b = hud.querySelector(".bossbar"), lv = hud.querySelector(".lvchip");
      if (!b || !lv) return { missing: [!b && "bossbar", !lv && "lvchip"].filter(Boolean),
        hudChildren: [...hud.children].map((c) => c.className || c.id || c.tagName).slice(0, 20),
        stateBoss: JSON.stringify(__bh.state().boss), phase: __bh.state().phase, round: __bh.state().round };
      const row = lv.parentElement, br = b.getBoundingClientRect(), rr = row.getBoundingClientRect();
      const overlapX = Math.min(br.right, rr.right) - Math.max(br.left, rr.left);
      const overlapY = Math.min(br.bottom, rr.bottom) - Math.max(br.top, rr.top);
      return { bossTop: +br.top.toFixed(1), bossBottom: +br.bottom.toFixed(1), bossLeft: +br.left.toFixed(1), bossRight: +br.right.toFixed(1),
        rowTop: +rr.top.toFixed(1), rowBottom: +rr.bottom.toFixed(1), rowRight: +rr.right.toFixed(1),
        overlapY: +overlapY.toFixed(1), overlapX: +overlapX.toFixed(1),
        cssTop: getComputedStyle(b).top, media720: matchMedia("(max-width:720px)").matches,
        media1150: matchMedia("(max-width:1150px), (max-height:520px)").matches };
    })()`);
    if (g && g.missing) {
      // ui.js rewrites the whole HUD on any tick; a one-frame gap between "S.boss exists" and "the boss
      // plate is in the DOM" is normal. Wait it out instead of reporting a missing element.
      let ok = null;
      for (let i = 0; i < 20 && !ok; i++) { await sleep(250); ok = await evalJson(sid, `(() => { const h=document.getElementById("hud");
        return !!(h.querySelector(".bossbar") && h.querySelector(".lvchip")); })()`); }
      if (!ok) return { error: "boss bar never reached the DOM", detail: g };
      return await evalJson(sid, `(() => {
        const hud = document.getElementById("hud"), b = hud.querySelector(".bossbar"), lv = hud.querySelector(".lvchip");
        const row = lv.parentElement, br = b.getBoundingClientRect(), rr = row.getBoundingClientRect();
        return { bossTop: +br.top.toFixed(1), bossBottom: +br.bottom.toFixed(1), bossLeft: +br.left.toFixed(1), bossRight: +br.right.toFixed(1),
          rowTop: +rr.top.toFixed(1), rowBottom: +rr.bottom.toFixed(1), rowRight: +rr.right.toFixed(1),
          overlapY: +(Math.min(br.bottom, rr.bottom) - Math.max(br.top, rr.top)).toFixed(1),
          overlapX: +(Math.min(br.right, rr.right) - Math.max(br.left, rr.left)).toFixed(1),
          cssTop: getComputedStyle(b).top, media720: matchMedia("(max-width:720px)").matches,
          media1150: matchMedia("(max-width:1150px), (max-height:520px)").matches };
      })()`);
    }
    return g ?? { error: "boss bar / level chip missing" };
  } catch (e) { return { error: String(e && e.message || e) }; }
};

// The cheap half of the same coupling check, runnable in every scene: the boss bar is only in the DOM
// while a boss is alive, so instead of forcing a wave everywhere, drop a probe-only element that carries
// the SAME class into the same parent and read the rule the cascade actually resolved. That is the number
// local/index.html's !important and ui.js's media query negotiate.
const bossStatsIdle = async (sid) => {
  try {
    return await evalJson(sid, `(() => {
      const hud = document.getElementById("hud"); if (!hud) return { error: "no #hud" };
      const probe = document.createElement("div");
      probe.className = "bossbar"; probe.setAttribute("data-p9-bossprobe", "");
      probe.style.cssText = "left:50%;width:min(58vw,440px);height:40px;pointer-events:none";
      hud.appendChild(probe);
      const cs = getComputedStyle(probe), topPx = parseFloat(cs.top);
      const lv = hud.querySelector(".lvchip");
      const rr = lv ? lv.parentElement.getBoundingClientRect() : null;
      const pr = probe.getBoundingClientRect();
      const out = { probeTopCss: cs.top, probeTopPx: Number.isFinite(topPx) ? +topPx.toFixed(1) : null,
        rowBottom: rr ? +rr.bottom.toFixed(1) : null, rowRight: rr ? +rr.right.toFixed(1) : null,
        rowLeft: rr ? +rr.left.toFixed(1) : null,
        bossLeft: +pr.left.toFixed(1), bossRight: +pr.right.toFixed(1),
        overlapX: rr ? +(Math.min(pr.right, rr.right) - Math.max(pr.left, rr.left)).toFixed(1) : null,
        overlapY: rr && Number.isFinite(topPx) ? +(rr.bottom - topPx).toFixed(1) : null,
        media1150: matchMedia("(max-width:1150px), (max-height:520px)").matches,
        media720: matchMedia("(max-width:720px)").matches,
        note: "the boss bar is only in the DOM while a boss is alive; this reads the resolved rule instead" };
      probe.remove();
      return out;
    })()`);
  } catch (e) { return { error: String(e && e.message || e) }; }
};

// A scene has to be measured while the plain battle HUD is on screen. Two overlays hide it: the card
// pick (`absolute inset-0 background:#0b1030b0`, painted OVER the top bar, which both darkens the wave
// plate and unmounts the ammo chip) and the game-over card. drive() can leave either one up — a boss
// grind ends on a card prompt about as often as not — and the probes then honestly report "the HUD is
// not there", which is a true statement about the wrong frame.
const settle = async (sid, tries = 14) => {
  for (let i = 0; i < tries; i++) {
    const st = await evalJson(sid, "__bh.state()").catch(() => null);
    if (!st) { await sleep(300); continue; }
    if (st.phase === "cards" && st.cards) { await evalJson(sid, "__bh.pickCard(0)").catch(() => {}); await sleep(300); continue; }
    if (st.phase === "over") { await evalJson(sid, "__bh.revive()").catch(() => {}); await sleep(400); continue; }
    if (st.menu) { await evalJson(sid, "sendAction('menu',{m:null})").catch(() => {}); await sleep(300); continue; }
    if (["aim", "fire", "step"].includes(st.phase)) return { settled: st.phase, tries: i + 1 };
    await sleep(300);
  }
  const st = await evalJson(sid, "__bh.state()").catch(() => null);
  return { settled: null, stuckIn: st?.phase ?? "?", menu: st?.menu ?? null };
};

// A boss waves a rain of orbs and a ram at you, and the probes take ~10s of wall clock after the scene
// is driven. If the hero dies inside that window the HUD switches to the game-over overlay, which paints
// OVER the top bar and unmounts the hero plate — and then the occlusion probe and the bottom-chip probe
// both report "the HUD is not there", which reads like a regression and is not one. Held only for the
// duration of one scene, and only in the debug state the debug hook already owns.
const keepAlive = (sid, on) => (on
  ? evalJs(sid, "(() => { if (window.__p9alive) clearInterval(window.__p9alive);"
    + " window.__p9alive = setInterval(() => { try { const S = __bh.ctx.self.state;"
    + " if (S.phase === 'over') __bh.revive();"
    + " if ((S.hp ?? 0) < (S.maxHp ?? 0)) S.hp = S.maxHp; } catch {} }, 150); return 1; })()")
  : evalJs(sid, "(() => { if (window.__p9alive) { clearInterval(window.__p9alive); window.__p9alive = null; return 1; } return 0; })()")
).catch(() => {});

// ================= P9-r7 probes =================
// Target 1/4: the adaptive ring. The page picks a ring per group; this probe reads what it picked and
// then, FROM THE SAME FRAME, recomputes the rule — band L* distribution and the max-min dE of both
// candidates — so the choice is verified against the rule instead of trusted. It is deliberately a
// second implementation of the same maths: if ui.js and this disagree, the disagreement is the finding.
const RING_DEF = `window.__p9ring = async function(url, dsf, boxes, hudRects, cands) {
  const im = new Image(); im.src = url; await im.decode();
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, IW = c.width, IH = c.height;
  const lin = new Float64Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const labTri = (r, gg, b) => { const y = f(0.2126729*r + 0.7151522*gg + 0.0721750*b);
    return [116*y-16, 500*(f((0.4124564*r+0.3575761*gg+0.1804375*b)/0.95047)-y),
            200*(y-f((0.0193339*r+0.1191920*gg+0.9503041*b)/1.08883))]; };
  const lab = (i) => labTri(lin[d[i]], lin[d[i+1]], lin[d[i+2]]);
  const labRgb = (v) => labTri(lin[v[0]], lin[v[1]], lin[v[2]]);
  const de = (A, B) => Math.sqrt((A[0]-B[0])*(A[0]-B[0]) + (A[1]-B[1])*(A[1]-B[1]) + (A[2]-B[2])*(A[2]-B[2]));
  const IN = 3.5 * dsf, OUT = 14 * dsf;
  const sd = (px, py, hx, hy, r) => { const qx = Math.abs(px)-hx+r, qy = Math.abs(py)-hy+r;
    return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r; };
  const mask = (hudRects || []).map((r) => ({ x0: r.x*dsf-1, y0: r.y*dsf-1, x1: (r.x+r.w)*dsf+1, y1: (r.y+r.h)*dsf+1 }));
  const masked = (x, y) => { for (const m of mask) if (x >= m.x0 && x <= m.x1 && y >= m.y0 && y <= m.y1) return true; return false; };
  const L = [];
  for (const b of boxes) {
    const hx = b.w * dsf / 2, hy = b.h * dsf / 2, rr = Math.min(b.radius * dsf, hx, hy);
    const cx = (b.x + b.w / 2) * dsf, cy = (b.y + b.h / 2) * dsf;
    for (let y = Math.max(0, Math.floor(cy - hy - OUT)); y <= Math.min(IH - 1, Math.ceil(cy + hy + OUT)); y++)
      for (let x = Math.max(0, Math.floor(cx - hx - OUT)); x <= Math.min(IW - 1, Math.ceil(cx + hx + OUT)); x++) {
        if (masked(x, y)) continue;
        const s = sd(x + 0.5 - cx, y + 0.5 - cy, hx, hy, rr);
        if (s < IN || s > OUT) continue;
        L.push(lab((y * IW + x) * 4));
      }
  }
  if (L.length < 40) return { error: "band too small: " + L.length + " px" };
  let sumL = 0, minL = 1e9, maxL = -1e9;
  for (const z of L) { sumL += z[0]; if (z[0] < minL) minL = z[0]; if (z[0] > maxL) maxL = z[0]; }
  const sorted = L.map((z) => z[0]).sort((a, b) => a - b);
  const pct = (q) => +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(1);
  const score = cands.map((cc) => { const cl = labRgb(cc.rgb); let mn = 1e9;
    for (const z of L) { const v = de(cl, z); if (v < mn) mn = v; } return +mn.toFixed(2); });
  return { bandPx: L.length, meanL: +(sumL / L.length).toFixed(1), minL: +minL.toFixed(1), maxL: +maxL.toFixed(1),
    p05L: pct(0.05), p50L: pct(0.5), p95L: pct(0.95), score, bandCssPx: [3.5, 14],
    metric: "worst (min) CIE76 dE over every band pixel, per candidate ring; the rule keeps the larger one" };
};`;

// Target 3: the trophy against the "?" as two MARKS, in one shared currency: pixels of the mark, and how
// far each of them sits from its own key's face. "Visual weight" has to be a number or it is an opinion,
// and the number has to be polarity-neutral — a gold mark on an ink key and an ink mark on a gold key
// cannot be compared on raw brightness, only on AREA x CONTRAST against the surface each one sits on.
// The face is the key's MODAL colour over the whole key, not a per-row estimate: the help key carries a
// vertical gold gradient, and a per-row edge-column estimate measured 73% "mark" on a mark that is really
// about 15% of its box, which is how the first version of this probe managed to be confidently wrong.
const MARK_DEF = `window.__p9mark = async function(url, dsf, mark, key) {
  const im = new Image(); im.src = url; await im.decode();
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, IW = c.width, IH = c.height;
  const lin = new Float64Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const labTri = (r, gg, b) => { const y = f(0.2126729*r + 0.7151522*gg + 0.0721750*b);
    return [116*y-16, 500*(f((0.4124564*r+0.3575761*gg+0.1804375*b)/0.95047)-y),
            200*(y-f((0.0193339*r+0.1191920*gg+0.9503041*b)/1.08883))]; };
  const de = (A, B) => Math.sqrt((A[0]-B[0])*(A[0]-B[0]) + (A[1]-B[1])*(A[1]-B[1]) + (A[2]-B[2])*(A[2]-B[2]));
  const P = (x, y) => { const k = (y * IW + x) * 4; return labTri(lin[d[k]], lin[d[k+1]], lin[d[k+2]]); };
  // the key's face = the modal colour of the whole key box
  const kw = Math.min(IW, Math.round(key.w * dsf)), kh = Math.min(IH, Math.round(key.h * dsf));
  const acc = new Map();
  for (let y = 0; y < kh; y += 2) for (let x = 0; x < kw; x += 2) {
    const k = (y * IW + x) * 4, bk = (d[k] >> 4) + "," + (d[k+1] >> 4) + "," + (d[k+2] >> 4);
    const e = acc.get(bk); if (e) { e.n++; e.r += d[k]; e.g += d[k+1]; e.b += d[k+2]; } else acc.set(bk, { n: 1, r: d[k], g: d[k+1], b: d[k+2] });
  }
  let face = null; for (const e of acc.values()) if (!face || e.n > face.n) face = e;
  const mx0 = Math.max(0, Math.round(mark.x * dsf)), my0 = Math.max(0, Math.round(mark.y * dsf));
  const mw = Math.min(IW - mx0, Math.round(mark.w * dsf)), mh = Math.min(IH - my0, Math.round(mark.h * dsf));
  if (mw < 2 || mh < 2) return { error: "mark box too small: " + mw + "x" + mh };
  if (!face) return { error: "key face not found" };
  const faceRgb = [Math.round(face.r / face.n), Math.round(face.g / face.n), Math.round(face.b / face.n)];
  const faceLab = labTri(lin[faceRgb[0]], lin[faceRgb[1]], lin[faceRgb[2]]);
  let n = 0, sumD = 0, sumL = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) {
    const z = P(mx0 + i, my0 + j);
    const v = de(z, faceLab);
    if (v < 15) continue;
    n++; sumD += v; sumL += z[0];
    if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
  }
  if (!n) return { error: "no mark pixels found" };
  const area = mw * mh;
  const coverage = 100 * n / area;
  // A mark never fills its own box: the two round-key marks measure 19.1% and 18.1%. A reading near 100%
  // means the CROP does not contain the key — it caught the backdrop. That happened once (2241 boss) and
  // the probe returned a perfectly confident, perfectly wrong number, so the crop is now checked.
  if (coverage > 60) return { error: "the crop does not contain the key (mark covers " + coverage.toFixed(1) + "% of its own box; a mark here is 18-20%)",
    faceRgb, coveragePct: +coverage.toFixed(1), markPx: n };
  return { faceRgb, faceSharePct: +(100 * face.n / (kw * kh / 4)).toFixed(1),
    markBoxCssPx: { w: +((x1 - x0 + 1) / dsf).toFixed(2), h: +((y1 - y0 + 1) / dsf).toFixed(2) },
    markPx: n, coveragePct: +coverage.toFixed(1), meanLstar: +(sumL / n).toFixed(1),
    meanContrastDE: +(sumD / n).toFixed(1),
    weight: +((coverage * (sumD / n)) / 100).toFixed(3),
    note: "mark = pixels >=15 dE from the key's modal face; weight = coverage x mean contrast" };
};`;

// --adapt-off: the controlled "before" of target 1. Same build, same frame, same probe — the only
// variable is which value --ring resolves to. An author !important beats a normal inline custom
// property, so this pins the light candidate everywhere the page's own decision would have chosen dark.
const ADAPT_ID = "p9-r7-adapt-off";
const ADAPT_CSS = "#hud,#hud *{--ring:var(--plate-ring) !important}";

const ringStats = async (sid) => {
  try {
    const live = await evalJson(sid, `(() => {
      const hud = document.getElementById("hud");
      if (!hud) return { error: "no #hud" };
      const one = (el) => { if (!el) return null; const cs = getComputedStyle(el);
        return { cls: el.className || el.id, border: cs.borderTopColor, w: cs.borderTopWidth,
                 ring: cs.getPropertyValue("--ring").trim() }; };
      const q = (s) => [...hud.querySelectorAll(s)].map(one);
      return { topbar: q(".topbar .rbtn, .topbar .waveplate, .topbar .lvchip, .topbar .langchip"),
               coin: one(document.getElementById("coinplate")),
               footer: q(".ballchip, .hpchip") };
    })()`);
    return { live };
  } catch (e) { return { error: String(e && e.message || e) }; }
};

// one ring pass over a clip: the live values plus the rule recomputed from the pixels
const ringBand = async (sid, boxes, clip, dsf) => {
  await evalJs(sid, RING_DEF).catch(() => {});
  const url = await capture(sid, clip);
  // the clip does not start at (0,0): the in-page probe indexes the IMAGE it is handed
  const shift = (r) => ({ ...r, x: +(r.x - clip.x).toFixed(2), y: +(r.y - clip.y).toFixed(2) });
  return await evalJsonAsync(sid, `(async () => { try {
    if (!window.__p9ring) return { error: "ring probe not defined" };
    return await window.__p9ring(${JSON.stringify(url)}, ${dsf}, ${JSON.stringify(boxes.map(shift))}, ${JSON.stringify((clip.hudRects || []).map(shift))}, ${JSON.stringify(RING_CANDS)});
  } catch (e) { return { error: String(e && e.message || e) }; } })()`);
};
// the two candidates ui.js may resolve --ring to, as the sRGB they actually PAINT. The light one is
// rgba(255,255,255,.82) composited on --plate #1d2340 -> rgb(215,216,221) (L* 86.45); the dark one is
// opaque #2b3663 (L* 23.82). Kept as literals here on purpose: this is the probe's own copy of the
// rule's constants, so a change in ui.js shows up as a disagreement instead of being mirrored.
const RING_CANDS = [{ name: "light", rgb: [215, 216, 221] }, { name: "dark", rgb: [46, 51, 112] },
                  { name: "gold", rgb: [192, 138, 46] }];

// boxes + the "painted HUD" mask, over a window of the screen. Same two rules R6 learned the hard way:
// full-bleed layers and transparent layout wrappers are NOT masked in (masking the layout wrappers
// blanks the gaps between controls; masking a full-bleed layer hides the thing being measured).
const hudGeometry = (sid, selectors, win) => evalJson(sid, `(() => {
  const R = (e) => { const r = e.getBoundingClientRect(); return { x:+r.x.toFixed(2), y:+r.y.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2) }; };
  const boxes = [];
  for (const sel of ${JSON.stringify(selectors)}) for (const e of document.querySelectorAll(sel)) {
    const r = e.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) continue;
    if (${win ? "r.bottom < " + win.y0 + " || r.top > " + win.y1 : "false"}) continue;
    const cs = getComputedStyle(e);
    let rad = parseFloat(cs.borderTopLeftRadius) || 0;
    if (/999/.test(cs.borderTopLeftRadius)) rad = Math.min(r.width, r.height) / 2;
    boxes.push({ name: sel, x:+r.x.toFixed(2), y:+r.y.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2), radius:rad });
  }
  const hudRects = [];
  const hud = document.getElementById("hud");
  for (const e of hud.querySelectorAll("*")) {
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.bottom < ${win ? win.y0 : 0} || r.top > ${win ? win.y1 : "innerHeight"}) continue;
    if (r.width >= innerWidth * 0.95) continue;
    if (e.classList && e.classList.contains("topscrim")) continue;
    const cs = getComputedStyle(e);
    if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity <= 0.02) continue;
    const bgA = (() => { const m = /rgba?\\(([^)]+)\\)/.exec(cs.backgroundColor); if (!m) return cs.backgroundColor === "transparent" ? 0 : 1;
      const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return p.length > 3 ? p[3] : 1; })();
    const paints = bgA > 0.02 || (cs.backgroundImage && cs.backgroundImage !== "none")
      || (parseFloat(cs.borderTopWidth) || 0) > 0 || (cs.boxShadow && cs.boxShadow !== "none");
    if (!paints) continue;
    hudRects.push({ x:+r.x.toFixed(2), y:+r.y.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2) });
  }
  return { boxes, hudRects };
})()`);

const clipAround = (boxes, pad, vw, vh) => {
  const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)), y1 = Math.max(...boxes.map((b) => b.y + b.h));
  const x = Math.max(0, Math.floor(x0 - pad)), y = Math.max(0, Math.floor(y0 - pad));
  return { x, y, width: Math.min(vw - x, Math.ceil(x1 - x0 + pad * 2)), height: Math.min(vh - y, Math.ceil(y1 - y0 + pad * 2)) };
};

// Target 1/4 headline: the SAME dE edge probe R6 used, pointed at the bottom pair.
// R6 clipped from (0,0), so image coordinates and viewport coordinates were the same thing. This clip
// does not start at the origin, so every box and every mask rect is translated into the clip's own
// coordinate space first — R6's probe indexes the image it is handed, not the page.
const edgeStatsBottom = async (sid) => {
  try {
    const vp = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
    const geo = await hudGeometry(sid, ["#hud .ballchip", "#hud .hpchip"], { y0: vp.h * 0.4, y1: vp.h });
    if (!geo?.boxes?.length) return { error: "no bottom chips in the DOM" };
    const DSF = 2;
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
    await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: DSF, mobile: v.w < 700 }, sid);
    await sleep(380);
    const clip = clipAround(geo.boxes, 22, v.w, v.h);
    const url = await capture(sid, clip);
    const shift = (r) => ({ ...r, x: +(r.x - clip.x).toFixed(2), y: +(r.y - clip.y).toFixed(2) });
    await evalJs(sid, EDGE_DEF);
    const res = await evalJsonAsync(sid, `(async () => { try {
      if (!window.__p9edge) return { error: "probe not defined" };
      return await window.__p9edge(${JSON.stringify(url)}, ${DSF}, ${JSON.stringify(geo.boxes.map(shift))}, ${JSON.stringify((geo.hudRects || []).map(shift))});
    } catch (e) { return { error: String(e && e.message || e) }; } })()`);
    return { ...res, clip, geo, dsf: DSF };
  } catch (e) { return { error: String(e && e.message || e) }; }
  finally {
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})").catch(() => null);
    if (v) await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: 1, mobile: v.w < 700 }, sid).catch(() => {});
    await sleep(260);
  }
};

// Target 2: the bottom pair's GROUP centre against the VIEWPORT centre, and the decomposition that
// says whether an offset is the group's placement or just where the right-hand member sits inside it.
const centerStats = async (sid) => evalJson(sid, `(() => {
  const plate = document.querySelector("#hud .heroplate");
  if (!plate) return { error: "no hero plate" };
  const pr = plate.getBoundingClientRect();
  const one = (sel) => { const e = document.querySelector(sel); if (!e) return null;
    const r = e.getBoundingClientRect(); return { cls: sel, x:+r.x.toFixed(2), w:+r.width.toFixed(2), cx:+(r.x + r.width/2).toFixed(2) }; };
  const anchor = document.querySelector("[data-hero-hp]");
  const ar = anchor?.getBoundingClientRect();
  let heroX = null, heroZ = null;
  try { const o = window.__bh?.ctx?.getObject(anchor?.dataset?.worldAnchor);
        heroX = o?.feetPosition?.x ?? null; heroZ = o?.feetPosition?.z ?? null; } catch {}
  return { viewportCx: +(innerWidth/2).toFixed(2), viewportW: innerWidth,
    group: { x:+pr.x.toFixed(2), w:+pr.width.toFixed(2), cx:+(pr.x + pr.width/2).toFixed(2) },
    groupOffBy: +((pr.x + pr.width/2) - innerWidth/2).toFixed(2),
    chips: [one("#hud .ballchip"), one("#hud .hpchip")],
    anchorCx: ar ? +(ar.x + ar.width/2).toFixed(2) : null,
    rightMemberOffset: (() => { const hp = one("#hud .hpchip"); return hp ? +(hp.cx - innerWidth/2).toFixed(2) : null; })(),
    heroWorldX: heroX == null ? null : +Number(heroX).toFixed(3), heroWorldZ: heroZ == null ? null : +Number(heroZ).toFixed(3),
    heroOnCentreColumn: heroX == null ? null : Math.abs(heroX) < 0.01,
    note: "groupOffBy is the acceptance number; rightMemberOffset is the right-hand chip's own cx and is "
        + "half the pair's geometry, not an offset of the pair. heroWorldX says whether the HERO is on the "
        + "board's centre column: the camera's eye and target are both at x = 0, so world x 0 projects to "
        + "exactly innerWidth/2 at every depth, and an offset with heroWorldX != 0 is the hero's, not the pair's" };
})()`).catch((e) => ({ error: String(e && e.message || e) }));

// Target 3: the two marks, 4x, on the real frame.
const markStats = async (sid) => {
  try {
    const DSF = 4;
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
    const spec = await evalJson(sid, `(() => {
      const trophy = document.querySelectorAll("#hud .rbtn")[2] || null;
      const help = document.querySelector("#hud .helpbtn");
      const out = [];
      const push = (name, key) => { const s = key?.querySelector("svg"); if (!s) return;
        const r = s.getBoundingClientRect(), kr = key.getBoundingClientRect();
        out.push({ name,
          key: { x:+kr.x.toFixed(2), y:+kr.y.toFixed(2), w:+kr.width.toFixed(2), h:+kr.height.toFixed(2) },
          mark: { x:+(r.x-kr.x).toFixed(2), y:+(r.y-kr.y).toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2) },
          markPage: { x:+r.x.toFixed(2), y:+r.y.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2) } }); };
      push("trophy", trophy); push("help", help);
      return out;
    })()`);
    if (!spec?.length) return { error: "mark boxes not found" };
    await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: DSF, mobile: v.w < 700 }, sid);
    await sleep(380);
    // re-read the geometry at the crop's dsf: a HUD re-render between the two reads can leave the box
    // pointing at a spot the key is no longer in, and the capture then photographs the backdrop.
    const spec2 = await evalJson(sid, `(() => {
      const trophy = document.querySelectorAll("#hud .rbtn")[2] || null;
      const help = document.querySelector("#hud .helpbtn");
      const out = [];
      const push = (name, key) => { const s = key?.querySelector("svg"); if (!s) return;
        const r = s.getBoundingClientRect(), kr = key.getBoundingClientRect();
        out.push({ name,
          key: { x:+kr.x.toFixed(2), y:+kr.y.toFixed(2), w:+kr.width.toFixed(2), h:+kr.height.toFixed(2) },
          mark: { x:+(r.x-kr.x).toFixed(2), y:+(r.y-kr.y).toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2) },
          markPage: { x:+r.x.toFixed(2), y:+r.y.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2) } }); };
      push("trophy", trophy); push("help", help);
      return out;
    })()`);
    if (!spec2?.length) return { error: "mark boxes gone at dsf " + DSF };
    await evalJs(sid, MARK_DEF);
    const out = [];
    for (const m of spec2) {
      // the crop is the KEY, so BOTH boxes are handed over in crop coordinates: the mark's offset inside
      // the key, and the key itself at (0,0). Passing the key's page coordinates instead puts the face
      // columns off the image and the probe reports "no face columns" — which is what it did once.
      const url = await capture(sid, { x: m.key.x, y: m.key.y, width: m.key.w, height: m.key.h });
      const localKey = { x: 0, y: 0, w: m.key.w, h: m.key.h };
      const r = await evalJsonAsync(sid, `(async () => { try {
        if (!window.__p9mark) return { error: "mark probe not defined" };
        return await window.__p9mark(${JSON.stringify(url)}, ${DSF}, ${JSON.stringify(m.mark)}, ${JSON.stringify(localKey)});
      } catch (e) { return { error: String(e && e.message || e) }; } })()`);
      out.push({ name: m.name, keyCssPx: m.key, markCssPx: m.mark, ...r });
    }
    return { dsf: DSF, marks: out };
  } catch (e) { return { error: String(e && e.message || e) }; }
  finally {
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})").catch(() => null);
    if (v) await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: 1, mobile: v.w < 700 }, sid).catch(() => {});
    await sleep(260);
  }
};

// the adaptive ring's own decision, recomputed on the top band and the bottom band
const ringRule = async (sid) => {
  try {
    const DSF = 2;
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
    await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: DSF, mobile: v.w < 700 }, sid);
    await sleep(380);
    const top = await hudGeometry(sid, ["#hud .topbar .rbtn", "#hud .topbar .waveplate", "#hud .topbar .lvchip", "#hud .topbar .langchip"], { y0: 0, y1: v.h * 0.35 });
    const bot = await hudGeometry(sid, ["#hud .ballchip", "#hud .hpchip"], { y0: v.h * 0.4, y1: v.h });
    const out = {};
    if (top?.boxes?.length) out.topbar = await ringBand(sid, top.boxes, { ...clipAround(top.boxes, 18, v.w, v.h), hudRects: top.hudRects }, DSF);
    if (bot?.boxes?.length) out.footer = await ringBand(sid, bot.boxes, { ...clipAround(bot.boxes, 18, v.w, v.h), hudRects: bot.hudRects }, DSF);
    return { dsf: DSF, ...out };
  } catch (e) { return { error: String(e && e.message || e) }; }
  finally {
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})").catch(() => null);
    if (v) await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: 1, mobile: v.w < 700 }, sid).catch(() => {});
    await sleep(260);
  }
};

// Target 5, measured the way the critic measured it: the white glyph's own height, not the font-size.
// The 2px ink is drawn OUTSIDE the glyph in the plate's own colour, so it drops out of the mark mask
// and what is left is exactly what a reader sees as "1" and "/30". The brief's acceptance is the
// font-size ratio, which r5.wave already reports; this is the same fact in the unit the review used.
const waveGlyph = async (sid) => {
  try {
    const DSF = 4;
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
    const spec = await evalJson(sid, `(() => {
      const plate = document.querySelector("#hud .waveplate");
      if (!plate) return null;
      const pr = plate.getBoundingClientRect();
      // A span's client rect is the FONT's ascent+descent, not the line box, so it is taller than the
      // text and runs into the plate's 2px ring. Clipped to the plate's padding box, or the mask counts
      // the ring as "glyph" and the measured ink height comes back 37px for a 32px digit.
      const pad = { l: pr.left + 3, t: pr.top + 3, r: pr.right - 3, b: pr.bottom - 3 };
      const out = [];
      for (const [name, sel] of [["n", "#hud .wave-n"], ["s", "#hud .wave-s"]]) {
        const e = plate.querySelector(sel); if (!e) continue;
        const r = e.getBoundingClientRect();
        const l = Math.max(r.left, pad.l), tp = Math.max(r.top, pad.t);
        const rr = Math.min(r.right, pad.r), bt = Math.min(r.bottom, pad.b);
        if (rr - l < 2 || bt - tp < 2) continue;
        out.push({ name, x:+(l-pr.x).toFixed(2), y:+(tp-pr.y).toFixed(2), w:+(rr-l).toFixed(2), h:+(bt-tp).toFixed(2),
                   rawCssPx: { x:+r.x.toFixed(2), y:+r.y.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2) } });
      }
      return out.length ? { parts: out, plate: { x:0, y:0, w:+pr.width.toFixed(2), h:+pr.height.toFixed(2) }, platePage: { x:+pr.x.toFixed(2), y:+pr.y.toFixed(2), w:+pr.width.toFixed(2), h:+pr.height.toFixed(2) } } : null;
    })()`);
    if (!spec?.parts?.length) return { error: "wave parts not found" };
    await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: DSF, mobile: v.w < 700 }, sid);
    await sleep(380);
    await evalJs(sid, MARK_DEF);
    const out = [];
    for (const m of spec.parts) {
      const url = await capture(sid, { x: spec.platePage.x, y: spec.platePage.y, width: spec.platePage.w, height: spec.platePage.h });
      const r = await evalJsonAsync(sid, `(async () => { try {
        if (!window.__p9mark) return { error: "mark probe not defined" };
        return await window.__p9mark(${JSON.stringify(url)}, ${DSF}, ${JSON.stringify(m)}, ${JSON.stringify(spec.plate)});
      } catch (e) { return { error: String(e && e.message || e) }; } })()`);
      out.push({ name: m.name, fontBoxCssPx: { w: m.w, h: m.h }, rawCssPx: m.rawCssPx, ...r });
    }
    const n = out.find((x) => x.name === "n"), s = out.find((x) => x.name === "s");
    const ratio = n?.markBoxCssPx?.h && s?.markBoxCssPx?.h ? +(n.markBoxCssPx.h / s.markBoxCssPx.h).toFixed(2) : null;
    return { dsf: DSF, parts: out, inkHeightRatio: ratio, note: "white-glyph heights at 4x; the 2px ink is the plate colour and is excluded by the mask" };
  } catch (e) { return { error: String(e && e.message || e) }; }
  finally {
    const v = await evalJson(sid, "({w:innerWidth,h:innerHeight})").catch(() => null);
    if (v) await send("Emulation.setDeviceMetricsOverride", { width: v.w, height: v.h, deviceScaleFactor: 1, mobile: v.w < 700 }, sid).catch(() => {});
    await sleep(260);
  }
};

// P9-r8 · a 2x crop of the open panel. A menu is a layout as much as it is a control set, and two of
// this round's edits (the <button> reset and the card row) can only be judged by eye.
async function panelShot(sid, tag) {
  const before = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
  const r = await evalJson(sid, `(() => { const e = document.querySelector("#hud [data-modal]") || document.querySelector("#hud .phead");
    if (!e) return null; const b = e.getBoundingClientRect();
    return {x:Math.max(0,b.x-16),y:Math.max(0,b.y-16),w:Math.min(innerWidth-Math.max(0,b.x-16), b.width+32),h:Math.min(innerHeight-Math.max(0,b.y-16), b.height+32)}; })()`);
  if (!r || r.w < 8 || r.h < 8) return { skipped: "no panel in the DOM" };
  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 2, mobile: before.w < 700 }, sid);
  await sleep(350);
  const out = await shotOwn(sid, resolve(OUT, `${tag}_panel.png`), 0, 0, { ...r, scale: 1 });
  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 1, mobile: before.w < 700 }, sid);
  await sleep(300);
  return out;
}

// P9-r8 · the menu a11y probe. Three questions, all asked of the LIVE DOM rather than of the markup,
// because a grep cannot tell a control that a screen reader can reach from one that is only painted:
//   bare      a div/span with an inline onclick, visible, outside the top bar. The top bar is excluded
//             ON PURPOSE: R5/R6 gave it role=button on a div and that is a preserved win this round
//             does not re-open. A full-bleed dismiss layer is excluded because it is not a control,
//             and ui.js marks it aria-hidden so that is stated rather than inferred from its size.
//   nameless  a [data-k] control with no accessible name.
//   unfocus   a [data-k] control that is not in the tab ring (tabIndex < 0, or a bare div with no
//             tabindex at all — the R5 disease).
const a11yStats = makeA11yStats(evalJson);

async function probe(sid) {
  await evalJs(sid, PROBE_FN);
  return await evalJson(sid, "window.__p9probe()");
}

function summarise(p) {
  const r5 = p.r5 ?? {}, w = r5.wave, r6 = p.r6 ?? {};
  const t = (w?.table ?? []).map((x) => `${x.text}:${x.sizePx}px/k${x.strokePx}/b${x.baselineY}`).join(" ");
  return `wave[fam=${p.verdict.waveFontFamilies} wt=${p.verdict.waveWeights} baseSpread=${p.verdict.waveBaselineSpreadPx} kSpread=${p.verdict.waveStrokePxSpread} sizeRatio=${p.verdict.waveSizeRatio} | ${t}]` +
    ` occ[interior=${r5.occ?.occludedPct ?? "?"}% fullPlate=${r5.occ?.occludedPct_fullPlate ?? "?"}% hit=${r5.occ?.hitTest?.inHudPct ?? "?"}% tintD=${r5.tint?.excessOverNoise ?? "?"}]` +
    ` keys[diaSpread=${p.verdict.keyDiameterSpreadPx} row2Spread=${p.verdict.row2HeightSpreadPx} minAlpha=${p.verdict.keyMinAlpha}]` +
    ` coin[deadInk=${p.verdict.coinDeadInkGapPx} inside=${p.verdict.coinIconInside}]` +
    ` footer[dH=${p.verdict.footerHeightDeltaPx} offCtr=${p.verdict.footerOffCenterPx}]` +
    ` fit[r1overflow=${p.verdict.row1OverflowPx} r2overflow=${p.verdict.row2OverflowPx} lvWrap=${p.verdict.lvChipWrapped}]` +
    ` guard[overlaps=${p.verdict.hintOverlapsCount}]` +
    ` R6[edgeMinDE=${r6.edge?.globalMinDE ?? "?"} worst=${r6.edge?.worst?.control ?? "?"} scrim=${p.verdict.r6ScrimPresent ? "on" : "off"}` +
    ` tiers=${p.verdict.r6GapTierCount}[${(p.verdict.r6GapValues ?? []).join("/")}] rowGap=${p.verdict.r6RowGapPx}` +
    ` chipGap=${p.verdict.r6FooterInterPx}/${p.verdict.r6FooterIntraPx}=${p.verdict.r6FooterTierRatio}` +
    ` qmark=${p.verdict.r6HelpGlyphIsSvg ? "svg" + JSON.stringify(p.verdict.r6HelpGlyphSize) : "TEXT"}` +
    ` bossOverlap=${r6.bossVsRow2?.overlapY ?? "-"}]` +
    ` R7[footDE=${(p.r7?.edgeBottom?.controls ?? []).map((c) => `${c.name}:${c.nearestMinDE ?? c.error}`).join("/") ?? "?"}` +
    ` langDE=${(p.r6?.edge?.controls ?? []).find((c) => c.name === "langChip")?.nearestMinDE ?? "?"}` +
    ` ring=${JSON.stringify((p.r7?.ring?.live?.footer ?? []).map((x) => x.border))}` +
    ` bandL=[${(p.r7?.ring?.rule?.footer?.meanL ?? "?")}/${(p.r7?.ring?.rule?.topbar?.meanL ?? "?")}]` +
    ` score=[${JSON.stringify(p.r7?.ring?.rule?.footer?.score)}/${JSON.stringify(p.r7?.ring?.rule?.topbar?.score)}]` +
    ` off=${p.r7?.center?.groupOffBy ?? "?"}(hero x=${p.r7?.center?.heroWorldX ?? "?"})` +
    ` mark=${(p.r7?.mark?.marks ?? []).map((m) => `${m.name}:box${m.markBoxCssPx?.w}x${m.markBoxCssPx?.h}/cov${m.coveragePct}/L${m.meanLstar}/dE${m.meanContrastDE}`).join(" ")}` +
    ` waveRatio=${p.verdict.waveSizeRatio} inkRatio=${p.r7?.waveGlyph?.inkHeightRatio ?? "?"}` +
    ` R8[ring=${(p.r7?.ring?.live?.footer ?? []).map((x) => x.border).join("+")} a11y={ctl:${p.r8?.a11y?.controlCount ?? "?"} btn:${p.r8?.a11y?.realButtons ?? "?"} bare:${p.r8?.a11y?.bare?.length ?? "?"}}]`;
}

// R5/R6 acceptance gate. Every line is a number the brief asked for; a non-zero exit means the round did
// not land. Kept explicit rather than clever so the failure message names the metric.
const GATE = (p, phase = "after") => {
  const f = [];
  const v = p.verdict ?? {};
  if (v.waveFontFamilies > 1) f.push(`wave font families = ${v.waveFontFamilies} (want 1)`);
  if (v.waveWeights > 1) f.push(`wave font weights = ${v.waveWeights} (want 1)`);
  if ((v.waveBaselineSpreadPx ?? 1) > 0.5) f.push(`wave baseline spread = ${v.waveBaselineSpreadPx}px (want 0)`);
  if ((v.waveStrokePxSpread ?? 1) > 0.01) f.push(`wave ink stroke spread = ${v.waveStrokePxSpread}px (want 0)`);
  if (!v.waveHasPlate) f.push("wave readout has no plate");
  const occ = p.r5?.occ?.occludedPct;
  if (occ == null) f.push("occlusion not measured");
  else if (occ > 0.5) f.push(`wave plate occluded by the world = ${occ}% (want 0)`);
  const ac = p.r5?.occ?.afterClear;
  if (ac && (ac.bg !== "rgb(29, 35, 64)" || ac.spanColors.some((c) => c !== "rgb(255, 255, 255)")
      || ac.leftoverStyles.includes("p9-r5-occ-sentinel") || ac.leftoverStyles.includes("p9-r5-ink-invert"))) {
    f.push(`probe leaked its override into the deliverable shots: bg=${ac.bg} spans=${ac.spanColors} styles=${ac.leftoverStyles}`);
  }
  const hit = p.r5?.occ?.hitTest?.inHudPct;
  if (hit != null && hit < 99.99) f.push(`hit-test grid: only ${hit}% of the plate resolves to the HUD`);
  const geo = p.r5?.occ?.paintedArea;
  const tint = p.r5?.tint;
  const d = tint?.plateDelta, nz = tint?.noiseFloor;
  const excess = tint?.excessOverNoise;
  if (tint && !tint.error && d && (excess == null || excess > 3)) {
    f.push(`the damage vignette repaints the HUD: mean per-pixel change ${d.meanAbsSum}/765 over the plate's `
        + `interior (max ${d.maxAbsSum}, ${d.changedPct}% of pixels changed, noise floor `
        + `${nz?.meanAbsSum ?? "?"}, excess ${excess ?? "?"}; vignette z-index ${tint.hurt?.state?.vignetteZ} `
        + `vs #hud-host ${tint.hurt?.state?.hudHostZ})`);
  }
  if ((v.footerHeightDeltaPx ?? 1) > 0.5) f.push(`bottom chip height delta = ${v.footerHeightDeltaPx}px (want 0)`);
  if (Math.abs(v.footerOffCenterPx ?? 99) > 0.5) f.push(`bottom chip group off the hero anchor by ${v.footerOffCenterPx}px (want 0)`);
  if ((v.hintOverlapsCount ?? 0) > 0) f.push(`R3 regression: hint strip overlaps ${v.hintOverlapsCount} HUD leaf/leaves`);
  if (v.coinIconInside === false) f.push("R3 regression: currency coin icon hangs out of its capsule");
  if (v.coinNumberVisible === false) f.push("R3 regression: currency number not visible");
  if ((v.row1OverflowPx ?? -1) > 0.5) f.push(`top row overflows the viewport by ${v.row1OverflowPx}px`);
  if ((v.row2OverflowPx ?? -1) > 0.5) f.push(`second control row overflows the viewport by ${v.row2OverflowPx}px`);
  if (v.lvChipWrapped) f.push("level chip wraps its text");
  if (v.topBarControlsWithoutRole) f.push(`${v.topBarControlsWithoutRole} top-bar control(s) have no role="button"`);
  if (v.topBarControlsWithoutName) f.push(`${v.topBarControlsWithoutName} top-bar control(s) have no accessible name`);
  if (v.topBarControlsNotFocusable) f.push(`${v.topBarControlsNotFocusable} top-bar control(s) are not keyboard focusable`);
  if (v.topBarControlsWithoutKeydown) f.push(`${v.topBarControlsWithoutKeydown} top-bar control(s) have no Enter/Space handler`);
  // the wave readout must be able to sit still: a CSS animation left on it replays on every HUD re-render,
  // which is what made the first rounds of evidence photos catch it mid-pop at 30% opacity
  const anim = p.r5?.wave?.plateCss?.animation;
  if (anim && /(^|[^n])none/.test(anim) === false && anim !== "none" && !/pop/.test(anim)) {
    f.push(`wave plate carries an unexpected animation: ${anim}`);
  }
  // ---- R6. The "before" phase runs the same regression lines but must not be judged on R6's own targets,
  // or a before run could never pass by definition.
  const b = p.r6?.bossVsRow2;
  // A vertical overlap only matters where the two boxes also overlap horizontally: at 2208x968 the boss
  // plate is centred (x 884..1324) while the control row ends near x 390, so they share y and never a
  // pixel. R4's table reported "clearance" there and "0" on the phone, which is the same distinction.
  if (b && typeof b.overlapY === "number" && b.overlapY > 0.5 && (b.overlapX ?? 0) > 0.5)
    f.push(`BOSS bar overlaps the second control row: ${b.overlapX}x${b.overlapY}px`
      + ` (boss top ${b.bossTop ?? b.probeTopPx}, row bottom ${b.rowBottom}, css ${b.cssTop ?? b.probeTopCss})`);
  if (phase === "after") {
    const v6 = p.verdict ?? {};
    if (!v6.r6ScrimPresent) f.push("R6: the top bar has no backdrop element (.topscrim)");
    const edge = p.r6?.edge;
    if (!edge || edge.error) f.push("R6: edge-distance probe did not run: " + (edge?.error ?? "missing"));
    if (v6.r6GapTierCount > 1) f.push(`R6: top bar still has ${v6.r6GapTierCount} gap tiers ${JSON.stringify(v6.r6GapValues)} (want 1)`);
    if ((v6.r6RowGapPx ?? 0) < 6) f.push(`R6: row-to-row gap is ${v6.r6RowGapPx}px (want >= 6, R4 shipped 4)`);
    if (!v6.r6HelpGlyphIsSvg) f.push("R6: the help key's '?' is still a text glyph, not a vector mark");
    const ratio = v6.r6FooterTierRatio;
    if (ratio == null || ratio < 2) f.push(`R6: bottom chips have no grouping — inter ${v6.r6FooterInterPx}px vs intra ${v6.r6FooterIntraPx}px (ratio ${ratio}, want >= 2)`);
    // ================= P9-r7 acceptance =================
    // 1 · the two bottom chips' ring against the road: dE >= 18 each (the benchmark's own bottom bar
    //     measured 57.5..68.6, so 18 is a floor, not a target).
    const eb = p.r7?.edgeBottom;
    if (!eb || eb.error) f.push("R7: the bottom edge probe did not run: " + (eb?.error ?? "missing"));
    else for (const c of eb.controls) {
      if (c.error) { f.push(`R7: bottom chip ${c.name}: ${c.error}`); continue; }
      if ((c.nearestMinDE ?? 0) < 18) f.push(`R7: bottom chip ${c.name} ring is dE ${c.nearestMinDE} from the road (want >= 18; it was 0.0 and 6.2 in R6)`);
    }
    // 2 · the pair's group centre against the viewport centre. Refined the same way R6 refined its
    //     bossVsRow2 line, and for the same reason: the raw number is only a defect when the pair is
    //     supposed to be centred. The pair is world-anchored to the hero, and the hero is a game object
    //     that can be pushed off the board's centre column. So the line fires when the pair is off-centre
    //     WHILE the hero is on the centre column (heroWorldX = 0, which projects to exactly the viewport
    //     centre at every depth because the camera's eye and target are both at x = 0). When the hero is
    //     off-column the number is reported and not failed on, and the message says which case it is.
    const ct = p.r7?.center;
    if (!ct || ct.error) f.push("R7: the footer centring probe did not run: " + (ct?.error ?? "missing"));
    else if (ct.heroOnCentreColumn === true && Math.abs(ct.groupOffBy) > 2)
      f.push(`R7: the hero is on the centre column (world x 0) but the bottom pair's group centre is ${ct.groupOffBy}px off the viewport centre (want <= 2)`);
    else if (ct.heroOnCentreColumn === null)
      f.push(`R7: the bottom pair's group centre is ${ct.groupOffBy}px off the viewport centre and the hero's world x could not be read — unresolved, not passed`);
    // 4 · the language chip: dE >= 25 against whatever it lands on.
    const lang = (p.r6?.edge?.controls ?? []).find((c) => c.name === "langChip");
    if (!lang) f.push("R7: the language chip is missing from the top-bar edge probe");
    else if ((lang.nearestMinDE ?? 0) < 25) f.push(`R7: language chip ring is dE ${lang.nearestMinDE} from its background (want >= 25; it was 18.4 in R6)`);
    // 5 · the wave readout: a visible size step AND one stroke weight.
    if ((v.waveSizeRatio ?? 0) < 1.5) f.push(`R7: wave size ratio is ${v.waveSizeRatio}:1 (want >= 1.5:1; the benchmark's is 2.33 and was called better)`);
    const ir = p.r7?.waveGlyph?.inkHeightRatio;
    if (ir != null && ir < 1.4) f.push(`R7: the wave readout's measured ink heights are only ${ir}:1 (want >= 1.4 by eye — the R6 frame measured 1.33)`);
    if ((v.waveStrokePxSpread ?? 9) > 0.15) f.push(`R7: wave stroke difference is ${v.waveStrokePxSpread}px (want <= 0.15 — R4/R5's equal-ink win)`);
    // ================= P9-r8 acceptance =================
    // The bottom-chip line above is the one that was failing: it is written as dE >= 18 per chip per
    // scene, and R8's third ring tier is what makes the boss frame clear it. Nothing about that line
    // was relaxed to get here — if the tier had not worked it would still be failing.
    //
    // 6 · the menu is reachable by keyboard and stays reachable across a HUD rebuild (items 2 and 3).
    //     The DEPTH of item 3 — that focus survives an innerHTML rewrite — is measured with real key
    //     events in docs/shots/p9-r8/_kb.mjs, because it needs a Tab between two state changes and a
    //     single-frame probe cannot press a key. What is checked here is the static half: every control
    //     the menu owns is focusable and named, and nothing in it is still a bare <div onclick>.
    const a11 = p.r8?.a11y;
    if (!a11 || a11.error) f.push("R8: the a11y probe did not run: " + (a11?.error ?? "missing"));
    else {
      if (a11.bare.length) f.push(`R8: ${a11.bare.length} bare <div/span onclick> control(s) left in the menu: ${a11.bare.map((b) => b.cls).join(", ")}`);
      if (a11.nameless.length) f.push(`R8: ${a11.nameless.length} control(s) with no accessible name: ${a11.nameless.join(", ")}`);
      if (a11.unfocus.length) f.push(`R8: ${a11.unfocus.length} control(s) not in the tab ring: ${a11.unfocus.map((u) => u.k).join(", ")}`);
    }

    // 3 · the trophy against the "?". The brief asks for the same visual WEIGHT in size and brightness,
    //     and those are the two legs that get gated. The composite coverage x contrast is reported but not
    //     gated, because it is polarity-blind in the wrong direction: a filled silhouette and a stroked
    //     mark of the same box carry different ink by construction, so the composite would penalise the
    //     very property this round is fixing (a trophy that dissolves into the key). Both legs, measured.
    //     A leg that could not be MEASURED is a failure, not a pass: the 2241 boss frame once cropped the
    //     backdrop instead of the key and reported a confident 99.3% coverage, and MARK_DEF now refuses
    //     to return a number for that case.
    const marks = p.r7?.mark?.marks ?? [];
    if (!marks.length) f.push("R7: the mark probe did not run: " + (p.r7?.mark?.error ?? "missing"));
    else if (marks.some((m) => m.error)) f.push("R7: the mark probe could not measure: " + marks.filter((m) => m.error).map((m) => `${m.name}: ${m.error}`).join("; "));
    else {
      const tr = marks.find((m) => m.name === "trophy"), hp = marks.find((m) => m.name === "help");
      if (!tr?.markBoxCssPx || !hp?.markBoxCssPx) f.push("R7: the mark probe returned no box for the trophy or the '?'");
      else {
        const dw = Math.abs(tr.markCssPx.w - hp.markCssPx.w), dh = Math.abs(tr.markCssPx.h - hp.markCssPx.h);
        if (dw > 0.5 || dh > 0.5) f.push(`R7: the two round-key marks are not the same size: ${tr.markCssPx.w}x${tr.markCssPx.h} vs ${hp.markCssPx.w}x${hp.markCssPx.h}`);
        const ratio = Math.max(tr.markBoxCssPx.w, hp.markBoxCssPx.w) / Math.min(tr.markBoxCssPx.w, hp.markBoxCssPx.w);
        const hRatio = Math.max(tr.markBoxCssPx.h, hp.markBoxCssPx.h) / Math.min(tr.markBoxCssPx.h, hp.markBoxCssPx.h);
        if (ratio > 1.2 || hRatio > 1.2) f.push(`R7: trophy mark box is ${ratio.toFixed(2)}x wider / ${hRatio.toFixed(2)}x taller than the '?' (want both <= 1.2)`);
        const c = tr.meanContrastDE / hp.meanContrastDE;
        if (c < 0.85 || c > 1.18) f.push(`R7: trophy reads ${c.toFixed(2)}x the '?'s contrast against its own key (${tr.meanContrastDE}/${hp.meanContrastDE}) — want 0.85..1.18`);
      }
    }
  }
  return f;
};

// the scenes whose subject is a panel rather than the battlefield; only these get the 2x panel crop
const PANEL_SCENES = new Set(["levels", "board", "card", "cards", "over", "paused", "help", "start", "aim", "boss"]);

async function main() {
  const opt = parseArgs(process.argv);
  mkdirSync(OUT, { recursive: true });
  const chrome = await ensureChrome(opt);
  const chromeSrc = chrome ? `own-chrome:${CDP_PORT}` : `existing-chrome:${CDP_PORT}`;
  console.log(`[vp] browser: ${chromeSrc} viewport=${opt.w}x${opt.h}@${opt.dsf} phase=${opt.phase}`);
  await connect();
  const tab = await openGameTab(URL_, opt.w, opt.h, opt.dsf);
  await waitForExpr(tab.sid, "document.readyState !== 'loading'");
  await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)");
  const manifest = { t: new Date().toISOString(), phase: opt.phase, chrome: chromeSrc, viewport: { w: opt.w, h: opt.h, dsf: opt.dsf }, tag: opt.tag, shots: [], probes: [], gate: [] };

  try {
    const scenes = opt.scenes.length ? opt.scenes : ["start", "aim"];
    for (const scene of scenes) {
      // Other agents are editing watched files in this repo right now, so Vite full-reloads the page
      // mid-scene and window.__bh disappears between two evaluates. Retry the whole scene rather than
      // reporting a false failure — the reload re-boots the game, which is the same as a fresh tab.
      let done = false, lastErr = null;
      for (let attempt = 1; attempt <= 4 && !done; attempt++) {
        try {
          await send("Page.bringToFront", {}, tab.sid).catch(() => {});
          await ensureBh(tab.sid);
          if (opt.revertR5) {
            await evalJs(tab.sid, REVERT_R5);
            await sleep(250);
            await evalJson(tab.sid, "__bh.startLevel(1)").catch(() => {});
            await sleep(500);
          }
          if (opt.revertR6) {
            await evalJs(tab.sid, REVERT_R6);
            await sleep(250);
            await evalJson(tab.sid, "__bh.startLevel(1)").catch(() => {});
            await sleep(500);
          }
          // --scrim-off hides ONLY the new backdrop. The edge probe's before/after then differs by exactly
          // one thing on one build, which is the only way the dE numbers mean "the backdrop did this" and
          // not "the two runs happened to look at different parts of an animated level".
          if (opt.scrimOff) { await evalJs(tab.sid, STYLE_SET(SCRIM_ID, "#hud .topscrim{display:none !important}")); await sleep(300); }
          // --adapt-off pins --ring to the light candidate: the same build, the same frame, the same
          // probe, with the ONLY difference being the rule under test. That is the controlled pair the
          // brief asks for; a before/after taken from two different runs would also carry two different
          // animated worlds and would prove nothing.
          if (opt.adaptOff) { await evalJs(tab.sid, STYLE_SET(ADAPT_ID, ADAPT_CSS)); await sleep(300); }
          const note = await drive(scene, tab.sid, opt);
          const settled = await settle(tab.sid);
          if (!settled.settled) throw new Error(`scene never settled into the battle HUD (stuck in ${settled.stuckIn}, menu ${settled.menu})`);
          note.settled = settled;
          await keepAlive(tab.sid, true);
          const st = await evalJson(tab.sid, "({phase:__bh.state().phase, round:__bh.state().round, hp:__bh.state().hp, coins:__bh.state().coins, monsters:__bh.state().monsterCount, menu:__bh.state().menu, level:__bh.state().level})");
          const p = await probe(tab.sid);
          const wr = p.r5?.wave?.rect ?? null;
          p.r5.ink = await inkStats(tab.sid, wr, p.r5?.wave?.parts ?? []).catch((e) => ({ error: String(e.message || e) }));
          p.r5.occ = await occStats(tab.sid, wr, p.r5?.wave?.parts ?? []).catch((e) => ({ error: String(e.message || e) }));
        p.r5.tint = p.r5?.occ?.clip ? await tintStats(tab.sid, p.r5.occ.clip).catch((e) => ({ error: String(e.message || e) })) : null;
          p.r6.edge = await edgeStats(tab.sid);
          p.r6.glyphInk = await glyphStats(tab.sid);
          p.r6.bossVsRow2 = scene === "boss" ? await bossStats(tab.sid) : await bossStatsIdle(tab.sid);
          // ---- P9-r7. Order matters: edgeStatsBottom and edgeStats both restore dsf 1, and ringRule /
          // markStats each bump dsf themselves and restore it, so each one is self-contained.
          p.r7 = p.r7 || {};
          p.r7.edgeBottom = await edgeStatsBottom(tab.sid);
          p.r7.ring = { ...(await ringStats(tab.sid)), rule: await ringRule(tab.sid) };
          p.r7.mark = await markStats(tab.sid);
          p.r7.waveGlyph = await waveGlyph(tab.sid);
          p.r7.center = await centerStats(tab.sid);
          p.r8 = { a11y: await a11yStats(tab.sid) };
          manifest.probes.push({ scene, attempt, ...p });
          const f = resolve(OUT, `${opt.tag}_${scene}.png`);
          manifest.shots.push({ scene, attempt, ...(await shotOwn(tab.sid, f, opt.w * opt.dsf, opt.h * opt.dsf)), state: st, note });
          if (opt.detail) manifest.shots.push(...(await detailCrops(tab.sid, `${opt.tag}_${scene}`)).map((d) => ({ scene, detail: true, ...d })));
          if (PANEL_SCENES.has(scene)) {
            const ps = await panelShot(tab.sid, `${opt.tag}_${scene}`);
            if (ps && !ps.skipped) manifest.shots.push({ scene, panel: true, ...ps });
          }
          const g = GATE(p, opt.phase);
          await keepAlive(tab.sid, false);
          if (g.length) manifest.gate.push({ scene, failures: g });
          console.log(`[vp] ${scene}: ${f} phase=${st.phase} | ${summarise(p)}${g.length ? "\n[vp]   GATE FAIL: " + g.join("; ") : ""}`);
          done = true;
        } catch (e) {
          lastErr = e; done = false;
          console.error(`[vp] ${scene} attempt ${attempt} failed: ${e.message}`);
          await sleep(1500);
        }
      }
      if (!done) {
        manifest.shots.push({ scene, error: String(lastErr && lastErr.message || lastErr) });
        manifest.gate.push({ scene, failures: ["scene threw: " + String(lastErr && lastErr.message || lastErr)] });
        console.error(`[vp] ${scene} FAILED after retries: ${lastErr && lastErr.message}`);
      }
    }
  } finally {
    manifest.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    if (opt.revertR5) manifest.revertR5CleanedUp = await evalJs(tab.sid, UNREVERT_R5).catch(() => "cleanup failed");
    if (opt.revertR6) manifest.revertR6CleanedUp = await evalJs(tab.sid, UNREVERT_R6).catch(() => "cleanup failed");
    manifest.scrimOffIntentional = !!opt.scrimOff;
    manifest.adaptOffIntentional = !!opt.adaptOff;
    // A probe override that survived into the deliverable frames would make every PNG after it a lie.
    manifest.leftoverProbeStyles = await evalJson(tab.sid,
      `["p9-r5-occ-sentinel","p9-r5-ink-invert","p9-r5-revert","p9-r5-tint-freeze","p9-r6-revert","p9-r6-glyph-invert","p9-r6-scrim-off","p9-r6-freeze-anim","p9-r7-adapt-off","data-p9-bossprobe"]
        .filter((id) => id.startsWith("p9") ? !!document.getElementById(id) : !!document.querySelector("[" + id + "]"))`).catch(() => null);
    writeFileSync(resolve(OUT, `run-${opt.tag}.json`), JSON.stringify(manifest, null, 2));
    appendFileSync(resolve(OUT, "runs.jsonl"), JSON.stringify({ t: new Date().toISOString(), phase: opt.phase, tag: opt.tag, ...manifest }) + "\n");
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
  }
  const failed = manifest.shots.filter((s) => s.error).length;
  const dimBad = manifest.shots.filter((s) => s.match === false).length;
  const gateBad = opt.gate ? manifest.gate.length : 0;
  const errN = Array.isArray(manifest.consoleErrors) ? manifest.consoleErrors.length : -1;
  const leakAll = Array.isArray(manifest.leftoverProbeStyles) ? manifest.leftoverProbeStyles : [];
  // --scrim-off deliberately keeps one override alive for the whole run; it is the variable under test.
  const leakN = leakAll.filter((id) => !((opt.scrimOff && id === "p9-r6-scrim-off") || (opt.adaptOff && id === "p9-r7-adapt-off"))).length;
  for (const p of manifest.probes) console.log(`[vp] ${opt.phase}/${p.scene}: ${summarise(p)}`);
  for (const g of manifest.gate) console.error(`[vp] GATE ${g.scene}: ${g.failures.join("; ")}`);
  if (leakN) console.error(`[vp] LEAK: probe overrides still in the page: ${JSON.stringify(leakAll)}`);
  console.log(`[vp] done: ${manifest.shots.length - failed} shot(s), ${failed} failed, ${dimBad} wrong-tab suspect(s), gate=${gateBad} failing scene(s), consoleErrors=${JSON.stringify(manifest.consoleErrors)} -> ${OUT}`);
  process.exit(failed || dimBad || gateBad || errN > 0 || leakN ? 1 : 0);
}
main().catch((e) => { console.error("[vp] fatal:", e); process.exit(1); });
