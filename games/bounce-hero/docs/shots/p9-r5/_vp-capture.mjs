#!/usr/bin/env node
// P9-R5 evidence helper — viewport-controlled UI captures + the four R5 probes, on a self-owned Chrome.
// Derived from docs/shots/p9-r4/_vp-capture.mjs, which already records the traps this repo keeps hitting:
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
// Usage:
//   node docs/shots/p9-r5/_vp-capture.mjs --w 2208 --h 968  --tag before-2208 --phase before --scenes start,aim
//   node docs/shots/p9-r5/_vp-capture.mjs --w 2241 --h 1115 --tag before-2241 --phase before --scenes start,aim
//   node docs/shots/p9-r5/_vp-capture.mjs --w 390  --h 844  --tag before-phone --phase before --scenes start,aim
import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = HERE;
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CDP_PORT = process.env.P9_CDP_PORT || "9448"; // own Chrome: never the shared 9222 (nor R4's 9446, R3's 9444)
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
  const profile = resolve(tmpdir(), `p9r5-chrome-${CDP_PORT}-${opt.w}x${opt.h}`);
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
      await evalJson(sid, "__bh.forceWave(10)");
      note.st = await pollJson(sid, "({b:!!__bh.state().boss, phase:__bh.state().phase})", (v) => v && (v.b || v.phase === "cards"), { timeoutMs: 25000, intervalMs: 200, what: "boss/card" });
      await sleep(500);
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
    case "paused": await freshRun(sid, opt.level, 1); await evalJs(sid, "sendAction('pause')"); await sleep(400); break;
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
                  position: wcs.position, zIndex: wcs.zIndex,
                  animationName: wcs.animationName, animationDuration: wcs.animationDuration,
                  inlineStyle: wave.getAttribute("style") || "" },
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
    let minx = 1e9, miny = 1e9, maxx = -1, maxy = -1, n = 0; const runs = [];
    for (let y = y0; y < y1; y++) { let rs = -1;
      for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4; const hit = light ? (L(i) > thr) : (L(i) < thr);
        if (hit) { if (rs < 0) rs = x; n++; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; }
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

async function pxDefine(sid) { await evalJs(sid, PX_DEF); }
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
    // Does a HUD re-render restart the plate's pop? ui.js rewrites the whole block on any state tick, so a
    // CSS animation on the element replays every time. Reading animation-name once cannot tell "never
    // settles" from "the page reloaded a moment ago and this is the first render after boot" — so force two
    // re-renders (speed 1 -> 2 -> 1, which changes the HUD's state clock) with no reload in between and read
    // it again. After the fix that second read is "none"; before it, it is "pop".
    const animOf = () => evalJson(sid, `(() => { const e = document.querySelector('#hud [id^="round-"]');
      if (!e) return null; const cs = getComputedStyle(e); return { name: cs.animationName, inline: e.getAttribute("style") || "" }; })()`);
    const settleBefore = await animOf();
    await evalJson(sid, "__bh.setSpeed(2)").catch(() => {});
    await sleep(420);
    const settleMid = await animOf();
    await evalJson(sid, "__bh.setSpeed(1)").catch(() => {});
    await sleep(420);
    const settleAfter = await animOf();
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
      hitTest: hit, settle: { before: settleBefore, afterSpeedToggle: settleMid, afterSecondToggle: settleAfter },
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

async function probe(sid) {
  await evalJs(sid, PROBE_FN);
  return await evalJson(sid, "window.__p9probe()");
}

function summarise(p) {
  const r5 = p.r5 ?? {}, w = r5.wave;
  const t = (w?.table ?? []).map((x) => `${x.text}:${x.sizePx}px/k${x.strokePx}/b${x.baselineY}`).join(" ");
  return `wave[fam=${p.verdict.waveFontFamilies} wt=${p.verdict.waveWeights} baseSpread=${p.verdict.waveBaselineSpreadPx} kSpread=${p.verdict.waveStrokePxSpread} sizeRatio=${p.verdict.waveSizeRatio} | ${t}]` +
    ` occ[interior=${r5.occ?.occludedPct ?? "?"}% fullPlate=${r5.occ?.occludedPct_fullPlate ?? "?"}% hit=${r5.occ?.hitTest?.inHudPct ?? "?"}% tintD=${r5.tint?.excessOverNoise ?? "?"}]` +
    ` keys[diaSpread=${p.verdict.keyDiameterSpreadPx} row2Spread=${p.verdict.row2HeightSpreadPx} minAlpha=${p.verdict.keyMinAlpha}]` +
    ` coin[deadInk=${p.verdict.coinDeadInkGapPx} inside=${p.verdict.coinIconInside}]` +
    ` footer[dH=${p.verdict.footerHeightDeltaPx} offCtr=${p.verdict.footerOffCenterPx}]` +
    ` fit[r1overflow=${p.verdict.row1OverflowPx} r2overflow=${p.verdict.row2OverflowPx} lvWrap=${p.verdict.lvChipWrapped}]` +
    ` guard[overlaps=${p.verdict.hintOverlapsCount}]`;
}

// R5 acceptance gate. Every line is a number the brief asked for; a non-zero exit means the round did
// not land. Kept explicit rather than clever so the failure message names the metric.
const GATE = (p) => {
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
  // the wave readout must be able to sit still. A CSS animation left on it replays on every HUD re-render
  // (ui.js rewrites the whole block on any state tick), so before this round's fix the "1/30" re-popped
  // several times a second. Reading animation-name once cannot separate "never settles" from "the page
  // reloaded a moment ago", so this reads it again after forcing two re-renders with no reload.
  const settle = p.r5?.occ?.settle;
  if (settle?.afterSecondToggle?.name && settle.afterSecondToggle.name !== "none") {
    f.push(`the wave plate re-pops on every HUD re-render: animation-name is "${settle.afterSecondToggle.name}" `
        + `after two forced re-renders (inline: ${settle.afterSecondToggle.inline})`);
  }
  return f;
};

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
          const note = await drive(scene, tab.sid, opt);
          const st = await evalJson(tab.sid, "({phase:__bh.state().phase, round:__bh.state().round, hp:__bh.state().hp, coins:__bh.state().coins, monsters:__bh.state().monsterCount, menu:__bh.state().menu})");
          const p = await probe(tab.sid);
          const wr = p.r5?.wave?.rect ?? null;
          p.r5.ink = await inkStats(tab.sid, wr, p.r5?.wave?.parts ?? []).catch((e) => ({ error: String(e.message || e) }));
          p.r5.occ = await occStats(tab.sid, wr, p.r5?.wave?.parts ?? []).catch((e) => ({ error: String(e.message || e) }));
        p.r5.tint = p.r5?.occ?.clip ? await tintStats(tab.sid, p.r5.occ.clip).catch((e) => ({ error: String(e.message || e) })) : null;
          manifest.probes.push({ scene, attempt, ...p });
          const f = resolve(OUT, `${opt.tag}_${scene}.png`);
          manifest.shots.push({ scene, attempt, ...(await shotOwn(tab.sid, f, opt.w * opt.dsf, opt.h * opt.dsf)), state: st, note });
          if (opt.detail) manifest.shots.push(...(await detailCrops(tab.sid, `${opt.tag}_${scene}`)).map((d) => ({ scene, detail: true, ...d })));
          const g = GATE(p);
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
    writeFileSync(resolve(OUT, `run-${opt.tag}.json`), JSON.stringify(manifest, null, 2));
    appendFileSync(resolve(OUT, "runs.jsonl"), JSON.stringify({ t: new Date().toISOString(), phase: opt.phase, tag: opt.tag, ...manifest }) + "\n");
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
  }
  const failed = manifest.shots.filter((s) => s.error).length;
  const dimBad = manifest.shots.filter((s) => s.match === false).length;
  const gateBad = opt.gate ? manifest.gate.length : 0;
  for (const p of manifest.probes) console.log(`[vp] ${opt.phase}/${p.scene}: ${summarise(p)}`);
  for (const g of manifest.gate) console.error(`[vp] GATE ${g.scene}: ${g.failures.join("; ")}`);
  console.log(`[vp] done: ${manifest.shots.length - failed} shot(s), ${failed} failed, ${dimBad} wrong-tab suspect(s), gate=${gateBad} failing scene(s), consoleErrors=${JSON.stringify(manifest.consoleErrors)} -> ${OUT}`);
  process.exit(failed || dimBad || gateBad ? 1 : 0);
}
main().catch((e) => { console.error("[vp] fatal:", e); process.exit(1); });
