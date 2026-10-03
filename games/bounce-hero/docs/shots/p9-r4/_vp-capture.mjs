#!/usr/bin/env node
// P9-R4 evidence helper — viewport-controlled UI captures + the four refinement probes, on a self-owned
// Chrome. Copied from docs/shots/p9-r3/_vp-capture.mjs, which (with p9-r2) already records the traps:
//   * own headless Chrome on its own CDP port (parallel agents share :9222 and its stale tabs make
//     Page.captureScreenshot ambiguous)
//   * narrow viewports MUST go through Emulation.setDeviceMetricsOverride (Chrome desktop min window
//     width is 500)
//   * screenshots use fromSurface:true (fromSurface:false returns a frozen blank frame)
//   * every PNG is checked against the emulated pixel size as a wrong-tab guard
//   * ensureBh() before every scene: Vite full-reloads on ANY watched-file change, and other agents are
//     editing files in this repo right now, so `window.__bh` can vanish mid-run
//
// R4 additions over R3 (the probe is the deliverable — the shots only show it):
//   r4.wave      the "1/30" readout: per-part font family / weight / size / stroke px / stroke-per-em
//                (the typographic metric) / exact baseline y / which font actually rendered each glyph,
//                plus the backing plate's fill alpha
//   r4.keys      every round key: diameter, css box, background alpha, border, radius, shadow
//   r4.coin      currency capsule: box model, the dead gap between the icon and the digits
//   r4.footer    the ammo chip + hero HP chip pair: heights, radius/border/shadow, group centring
// R3's two assertions (hint strip never overlaps another HUD leaf; currency capsule intact) are kept as
// regression guards, because those are the wins this round must not throw away.
//
// Usage:
//   node docs/shots/p9-r4/_vp-capture.mjs --w 2208 --h 968  --tag before-2208 --phase before --scenes start,aim --detail
//   node docs/shots/p9-r4/_vp-capture.mjs --w 2241 --h 1115 --tag before-2241 --phase before --scenes start,aim
//   node docs/shots/p9-r4/_vp-capture.mjs --w 390  --h 844  --tag before-phone --phase before --scenes start,aim
import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = HERE;
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CDP_PORT = process.env.P9_CDP_PORT || "9446"; // own Chrome: never the shared 9222 (and not R3's 9444)
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function parseArgs(argv) {
  const o = { w: 1280, h: 720, dsf: 1, tag: "shot", phase: "run", scenes: [], probe: false, assert: false, detail: false, level: 1 };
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
  const profile = resolve(tmpdir(), `p9r4-chrome-${CDP_PORT}-${opt.w}x${opt.h}`);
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

// 2x crops of the four things this round is judged on. dsf is bumped for the crop and restored right
// after, so the CSS viewport never changes. NOTE: with deviceScaleFactor 2, Page.captureScreenshot
// multiplies the output by dsf * clip.scale, so clip.scale stays 1 for a 2x crop.
async function detailCrops(sid, tag) {
  const before = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
  const out = [];
  const rectOf = (sel) => `(() => { const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}; })()`;
  const crops = {
    wave: await evalJson(sid, rectOf('#hud [id^="round-"]')),
    keys: await evalJson(sid, rectOf('#hud .rbtn')),
    coin: await evalJson(sid, rectOf("#coinplate")),
    footer: await evalJson(sid, rectOf(".heroplate")),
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
    const f = resolve(OUT, `${tag}_detail-${name}.png`);
    out.push(await shotOwn(sid, f, 0, 0, {
      x: Math.max(0, Math.round(r.x - pad)), y: Math.max(0, Math.round(r.y - pad)),
      width: Math.round(r.w + pad * 2), height: Math.round(r.h + pad * 2),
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
    case "wall": {
      await freshRun(sid, opt.level, 1);
      note.moved = await evalJson(sid, `(() => { let h = null; for (const o of __bh.ctx.objects.values()) if (o.sprite && !o.parent && !o.vector) h = o; if (!h) return false; h.feetPosition.x = -3; return { x: h.feetPosition.x }; })()`);
      await sleep(900);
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
      // wave 10 puts the BOSS bar in the free top-centre strip; it is the only HUD element that can
      // reach down into the top-left control block, so the two must be measured against each other
      await freshRun(sid, opt.level, 4);
      await evalJson(sid, "__bh.forceWave(9)");
      await aimAndFire(sid).catch(() => {});
      await waitPhase(sid, ["aim", "cards", "over", "win"], 60000).catch(() => {});
      if ((await evalJson(sid, "__bh.state().phase")) === "cards") { await evalJson(sid, "sendAction('pick',{i:0})"); await waitPhase(sid, ["aim"]); }
      await pollJson(sid, "__bh.state().boss", (v) => !!v, { timeoutMs: 30000, intervalMs: 150, what: "boss alive" });
      await sleep(700);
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

// ---------- the probe: R3's two assertions (kept as regression guards) + R4's four refinements ----------
const PROBE_FN = `window.__p9probe = function(){
  const W = innerWidth, H = innerHeight;
  const r1 = (n) => +(+n).toFixed(1);
  const R = (el) => { const r = el.getBoundingClientRect(); return { x:r1(r.x), y:r1(r.y), w:r1(r.width), h:r1(r.height), right:r1(r.right), bottom:r1(r.bottom) }; };
  const vis = (el) => { const cs = getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.02; };
  const desc = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\\s+/).join(".") : "");
  const alphaOf = (c) => { if (!c || c === "transparent") return 0; const m = /rgba?\\(([^)]+)\\)/.exec(c); if (!m) return 1;
    const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return p.length > 3 ? +p[3].toFixed(3) : 1; };
  const root = document.getElementById("hud") || document.body;

  // ================= R3 regression guards =================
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
      if (ox > 1 && oy > 1) hintOverlaps.push({ tag: l.tag, id: l.id, cls: l.cls, text: l.text, rect: r, overlap: { x: r1(ox), y: r1(oy) } });
    }
  }

  // ================= R4-1: the "1/30" wave readout =================
  // Which font actually drew each glyph, at which weight and size, with how thick a stroke relative to
  // the type, and whether the two parts share one baseline. Those four numbers are the whole argument.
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
    return +Math.max(Math.abs(+m[1]), Math.abs(+m[2])).toFixed(2); };
  const baselineOf = (el) => { const mk = document.createElement("i");
    mk.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
    el.appendChild(mk); const y = mk.getBoundingClientRect().bottom; mk.remove(); return r1(y); };
  const typeOf = (host, textNode) => {
    const cs = getComputedStyle(host);
    const text = (textNode ? textNode.nodeValue : host.textContent).replace(/\\s+/g, "");
    let tr = null;
    if (textNode) { const rg = document.createRange(); rg.selectNode(textNode); const b = rg.getBoundingClientRect(); tr = { x:r1(b.x), y:r1(b.y), w:r1(b.width), h:r1(b.height), right:r1(b.right), bottom:r1(b.bottom) }; }
    const size = parseFloat(cs.fontSize), sk = strokePx(cs);
    return { el: desc(host), text: text.slice(0, 12), textRect: tr, hostRect: R(host),
      family: cs.fontFamily, weight: cs.fontWeight, sizePx: +size.toFixed(1), lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing,
      color: cs.color, opacity: cs.opacity, strokePx: sk, strokePerEm: +(sk / size).toFixed(4),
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
    // the nearest ancestor that actually paints a background behind the readout
    let plate = null;
    for (let el = wave; el && el.id !== "hud"; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (alphaOf(cs.backgroundColor) > 0.01 || (cs.backgroundImage && cs.backgroundImage !== "none")) {
        plate = { el: desc(el), bg: cs.backgroundColor, alpha: alphaOf(cs.backgroundColor), border: cs.border, radius: cs.borderRadius, shadow: cs.boxShadow, padding: cs.padding, rect: R(el) };
        break;
      }
    }
    const bl = parts.map((p) => p.baselineY);
    const uniqFam = [...new Set(parts.map((p) => p.family))];
    const uniqWt = [...new Set(parts.map((p) => p.weight))];
    const perEm = parts.map((p) => p.strokePerEm);
    return { node: desc(wave), rect: R(wave), parts, plate,
      baselines: bl, baselineSpreadPx: bl.length > 1 ? +(Math.max(...bl) - Math.min(...bl)).toFixed(2) : 0,
      families: uniqFam, weights: uniqWt,
      familyCount: uniqFam.length, weightCount: uniqWt.length,
      strokePerEmSpread: perEm.length > 1 ? +(Math.max(...perEm) - Math.min(...perEm)).toFixed(4) : 0,
      strokeRatioMaxMin: perEm.length > 1 ? +(Math.max(...perEm) / Math.max(0.0001, Math.min(...perEm))).toFixed(3) : 1 };
  })() : null;

  // ================= R4-2: round keys + the whole top-left control block =================
  // The critic read "three diameters in one row". The round keys measure identical, so the three sizes
  // are really lvchip / round key / langchip sharing row 2 — measure the row, not just the circles.
  const ctlOf = (sel) => { const el = root.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { el: desc(el), rect: R(el), outer: r1(el.getBoundingClientRect().width), outerH: r1(r.height),
      cssH: cs.height, cssW: cs.width, boxSizing: cs.boxSizing, radius: cs.borderRadius, border: cs.border,
      bgColor: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor), bgImage: cs.backgroundImage === "none" ? "none" : "gradient",
      shadow: cs.boxShadow }; };
  const row2 = [ctlOf(".lvchip"), ctlOf(".langchip"), ...[...root.querySelectorAll(".rbtn")].slice(2).map((el) => {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    return { el: desc(el), rect: R(el), outer: r1(r.width), outerH: r1(r.height), cssH: cs.height, cssW: cs.width, boxSizing: cs.boxSizing,
      radius: cs.borderRadius, border: cs.border, bgColor: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor),
      bgImage: cs.backgroundImage === "none" ? "none" : "gradient", shadow: cs.boxShadow };
  })].filter(Boolean);
  const row1 = [ctlOf(".rbtn"), ctlOf(".rbtn.spd"), ctlOf("#hud [id^='round-']")].filter(Boolean);
  const keys = [...root.querySelectorAll(".rbtn")].map((el, i) => {
    const cs = getComputedStyle(el);
    const glyph = el.querySelector("svg");
    return { i, el: desc(el), label: (el.textContent || "").trim() || (glyph ? "icon:" + (glyph.getAttribute("viewBox") || "") : "?"),
      rect: R(el), diameterX: r1(el.getBoundingClientRect().width), diameterY: r1(el.getBoundingClientRect().height),
      cssW: cs.width, cssH: cs.height, minW: cs.minWidth, minH: cs.minHeight, borderBox: cs.boxSizing,
      bgColor: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor), bgImage: cs.backgroundImage === "none" ? "none" : "gradient",
      border: cs.border, borderColor: cs.borderColor, borderRadius: cs.borderRadius, boxShadow: cs.boxShadow,
      glyphBox: glyph ? { w: glyph.getAttribute("width"), h: glyph.getAttribute("height") } : null };
  });
  const dias = keys.map((k) => k.diameterX);
  // a gradient fill is opaque even though background-color is transparent — judge opacity on the painted fill
  const paintAlpha = (k) => (k.bgImage === "gradient" ? 1 : k.bgAlpha);

  // ================= R4-3: currency capsule =================
  const plateEl = document.getElementById("coinplate"), icon = document.getElementById("coinicon"), num = document.getElementById("coins");
  const textRectOf = (el) => { if (!el) return null;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) {
      const rg = document.createRange(); rg.selectNode(n); const b = rg.getBoundingClientRect();
      return { x:r1(b.x), y:r1(b.y), w:r1(b.width), h:r1(b.height), right:r1(b.right), bottom:r1(b.bottom) };
    } return null; };
  const coin = plateEl ? (() => {
    const cs = getComputedStyle(plateEl), ics = icon ? getComputedStyle(icon) : null, ncs = num ? getComputedStyle(num) : null;
    const ir = icon ? R(icon) : null, nr = num ? R(num) : null, tr = textRectOf(num);
    const pr = R(plateEl);
    return { rect: pr, height: cs.height, padding: cs.padding, gap: cs.gap, alignItems: cs.alignItems, justifyContent: cs.justifyContent,
      bg: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor), border: cs.border, radius: cs.borderRadius, shadow: cs.boxShadow,
      icon: ir ? { rect: ir, w: ics.width, h: ics.height } : null,
      num: nr ? { text: (num.textContent || "").trim(), rect: nr, textRect: tr, fontSize: ncs.fontSize, minWidth: ncs.minWidth, textAlign: ncs.textAlign, letterSpacing: ncs.letterSpacing, strokePx: strokePx(ncs) } : null,
      // the two slack numbers: box air between icon and number box, and air inside the number box
      deadGapPx: ir && nr ? r1(nr.x - ir.right) : null,
      deadInkGapPx: ir && tr ? r1(tr.x - ir.right) : null,
      deadInNumPx: nr && tr ? r1(nr.right - tr.right) : null,
      fillRatio: ir && nr ? +((pr.w) / (ir.w + tr.w)).toFixed(2) : null,
      // layout box, not the painted rect: the coin bump animation (Web Animations composite, so
      // overlapping landings multiply) inflates getBoundingClientRect mid-flight and would read as a
      // badge hanging out of the pill. offsetWidth is the box the layout actually reserves.
      iconLayout: { w: icon?.offsetWidth, h: icon?.offsetHeight, leftInPlate: icon ? +(icon.offsetLeft - (plateEl.offsetLeft || 0)).toFixed(1) : null },
      iconScaleNow: ir ? +(ir.w / Math.max(1, icon.offsetWidth)).toFixed(2) : null,
      iconInside: ir ? (ir.x >= pr.x - 0.5 && ir.right <= pr.right + 0.5) : null,
      iconInsideLayout: icon ? (icon.offsetLeft >= 0 && icon.offsetLeft + icon.offsetWidth <= plateEl.offsetWidth + 0.5) : null };
  })() : null;

  // ================= R4-4: bottom capsule pair =================
  const hpEl = document.querySelector(".hpchip"), ballEl = document.querySelector(".ballchip"), heroEl = document.querySelector(".heroplate");
  const chipOf = (el) => { if (!el) return null; const cs = getComputedStyle(el);
    return { el: desc(el), rect: R(el), heightCss: cs.height, heightPx: r1(el.getBoundingClientRect().height), boxSizing: cs.boxSizing,
      padding: cs.padding, bg: cs.backgroundColor, bgAlpha: alphaOf(cs.backgroundColor), border: cs.border, radius: cs.borderRadius, shadow: cs.boxShadow,
      contentH: r1(el.clientHeight) }; };
  const footer = heroEl ? (() => {
    const hp = chipOf(hpEl), ball = chipOf(ballEl), hcs = getComputedStyle(heroEl);
    const hr2 = heroEl.getBoundingClientRect();
    const anchored = document.querySelector("[data-hero-hp]")?.getBoundingClientRect() ?? null;
    return { group: R(heroEl), alignItems: hcs.alignItems, justifyContent: hcs.justifyContent, gap: hcs.gap,
      hp, ball, heroAnchorRect: anchored ? R(document.querySelector("[data-hero-hp]")) : null,
      heightDeltaPx: hp && ball ? +(ball.rect.h - hp.rect.h).toFixed(2) : null,
      centerYDeltaPx: hp && ball ? +((ball.rect.y + ball.rect.h / 2) - (hp.rect.y + hp.rect.h / 2)).toFixed(2) : null,
      groupCenterX: r1(hr2.x + hr2.width / 2), heroCenterX: anchored ? r1(anchored.x + anchored.width / 2) : null,
      groupOffCenterPx: anchored ? +((hr2.x + hr2.width / 2) - (anchored.x + anchored.width / 2)).toFixed(2) : null,
      sameRadius: hp && ball ? hp.radius === ball.radius : null, sameBorder: hp && ball ? hp.border === ball.border : null,
      sameShadow: hp && ball ? hp.shadow === ball.shadow : null, sameBg: hp && ball ? hp.bg === ball.bg : null };
  })() : null;

  // NOTE: the world canvas is WebGL without preserveDrawingBuffer, so a drawImage read-back comes back
  // black. The backdrop is sampled from a real Page.captureScreenshot instead (see backdropStats in
  // Node): screenshot the wave rect with the HUD hidden, then hand the PNG back to the page and
  // histogram it there. That is the actual painted world the readout used to sit on.
  const backdrop = null;

  const allCtl = [...row1, ...row2];
  // does the second control row actually FIT the viewport, and does the level chip wrap its text?
  const lvEl = root.querySelector(".lvchip");
  const row2El = lvEl ? lvEl.parentElement : null;
  const rowFit = row2El ? { ...R(row2El), viewportW: W, overflowPx: r1(R(row2El).right - (W - 4)), fitsOnScreen: R(row2El).right <= W - 4 && R(row2El).x >= 0 } : null;
  const lvWrap = lvEl ? { w: r1(lvEl.getBoundingClientRect().width), scrollW: lvEl.scrollWidth, clientW: lvEl.clientWidth,
    wrapped: lvEl.scrollWidth > lvEl.clientWidth + 1, nameShown: !!lvEl.querySelector(".lvname") && getComputedStyle(lvEl.querySelector(".lvname")).display !== "none" } : null;
  // the BOSS bar is the one top-bar element that reaches down into the control block's column
  const bossEl = root.querySelector(".bossbar");
  const bossVsRow2 = (bossEl && row2El) ? (() => {
    const b = R(bossEl), r2 = R(row2El);
    const ox = Math.min(b.right, r2.right) - Math.max(b.x, r2.x), oy = Math.min(b.bottom, r2.bottom) - Math.max(b.y, r2.y);
    return { boss: b, row2: r2, overlapX: r1(ox), overlapY: r1(oy), collides: ox > 1 && oy > 1 };
  })() : null;
  return {
    viewport: { W, H }, leafTextCount: leaves.length, topRightLeaves: topRight, topRightLeafCount: topRight.length,
    hint: hr ? { rect: hr, visible: vis(hint), text: (hint.textContent || "").trim() } : null,
    hintOverlaps,
    r4: { wave: waveInfo, keys, row1, row2, ctlHeights: allCtl.map((c) => c.outerH),
          ctlHeightSpreadPx: allCtl.length > 1 ? +(Math.max(...allCtl.map((c) => c.outerH)) - Math.min(...allCtl.map((c) => c.outerH))).toFixed(2) : 0,
          row2HeightSpreadPx: row2.length > 1 ? +(Math.max(...row2.map((c) => c.outerH)) - Math.min(...row2.map((c) => c.outerH))).toFixed(2) : 0,
          keyDiameters: dias, keyDiameterSpreadPx: dias.length > 1 ? +(Math.max(...dias) - Math.min(...dias)).toFixed(2) : 0,
          keyAlphaSpread: keys.length ? +(Math.max(...keys.map(paintAlpha)) - Math.min(...keys.map(paintAlpha))).toFixed(3) : 0,
          keyMinAlpha: keys.length ? +Math.min(...keys.map(paintAlpha)).toFixed(3) : null,
          ctlMinAlpha: allCtl.length ? +Math.min(...allCtl.map(paintAlpha)).toFixed(3) : null,
          ctlRadiusUniq: [...new Set(allCtl.map((c) => c.radius))],
          ctlBorderUniq: [...new Set(allCtl.map((c) => c.border))],
          ctlShadowUniq: [...new Set(allCtl.map((c) => c.shadow))],
          coin, footer, backdrop, rowFit, lvWrap, bossVsRow2 },
    verdict: {
      coinNumberText: coin?.num?.text ?? null,
      coinNumberVisible: !!coin?.num && vis(document.getElementById("coins")),
      coinFullyOnScreen: !!coin && coin.rect.x >= 0 && coin.rect.right <= W + 0.5 && coin.rect.y >= 0 && coin.rect.bottom <= H + 0.5,
      coinIconInside: coin?.iconInsideLayout ?? coin?.iconInside ?? null,
      topRightHasLeafText: topRight.length > 0,
      hintVisible: !!hr && vis(hint),
      hintOverlapsCount: hintOverlaps.length,
      waveFontFamilies: waveInfo?.familyCount ?? 0,
      waveBaselineSpreadPx: waveInfo?.baselineSpreadPx ?? null,
      waveStrokeRatio: waveInfo?.strokeRatioMaxMin ?? null,
      waveHasPlate: !!waveInfo?.plate,
      wavePlateAlpha: waveInfo?.plate?.alpha ?? null,
      keyDiameterSpreadPx: dias.length > 1 ? +(Math.max(...dias) - Math.min(...dias)).toFixed(2) : 0,
      row2HeightSpreadPx: row2.length > 1 ? +(Math.max(...row2.map((c) => c.outerH)) - Math.min(...row2.map((c) => c.outerH))).toFixed(2) : 0,
      keyMinAlpha: keys.length ? +Math.min(...keys.map(paintAlpha)).toFixed(3) : null,
      footerHeightDeltaPx: footer?.heightDeltaPx ?? null,
      coinDeadInkGapPx: coin?.deadInkGapPx ?? null,
      row2OverflowPx: rowFit?.overflowPx ?? null,
      lvChipWrapped: lvWrap?.wrapped ?? null,
      bossRow2Collides: bossVsRow2?.collides ?? null,
      bossRow2OverlapY: bossVsRow2?.overlapY ?? null,
    },
  };
};`;

// Screenshot a rect with the HUD hidden (the bare world the wave readout sits on) and again with it on
// (what the player actually sees), then histogram both inside the page.
async function backdropStats(sid, rect) {
  if (!rect || rect.w < 2 || rect.h < 2) return null;
  const x = Math.max(0, Math.round(rect.x)), y = Math.max(0, Math.round(rect.y));
  const w = Math.max(2, Math.round(rect.w)), h = Math.max(2, Math.round(rect.h));
  const HIST = `(async (url) => { const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const lums = []; let yellow = 0, bright = 0, dark = 0;
    for (let i = 0; i < d.length; i += 4) { const r = d[i], gg = d[i + 1], b = d[i + 2];
      const L = 0.2126 * r + 0.7152 * gg + 0.0722 * b; lums.push(L);
      if (r > 150 && gg > 110 && b < 120) yellow++; if (L > 235) bright++; if (L < 60) dark++; }
    lums.sort((a, b) => a - b); const n = lums.length || 1; const q = (p) => +lums[Math.min(n - 1, Math.floor(n * p))].toFixed(1);
    return { px: n, w: img.width, h: img.height, p05: q(0.05), p25: q(0.25), p50: q(0.5), p75: q(0.75), p95: q(0.95),
      yellowPct: +((100 * yellow) / n).toFixed(1), nearWhitePct: +((100 * bright) / n).toFixed(1), nearBlackPct: +((100 * dark) / n).toFixed(1),
      spread: +(q(0.95) - q(0.05)).toFixed(1) }; })`;
  const grab = async (hide) => {
    if (hide) await evalJs(sid, "document.getElementById('hud').style.visibility='hidden'");
    await sleep(120);
    const r = await send("Page.captureScreenshot", { format: "png", fromSurface: true, clip: { x, y, width: w, height: h, scale: 1 } }, sid);
    if (hide) await evalJs(sid, "document.getElementById('hud').style.visibility=''");
    await sleep(120);
    // NB: Runtime's awaitPromise only kicks in when the expression's VALUE is the promise. Wrapping it
    // in JSON.stringify() (as evalJson does) stringifies the pending Promise to "{}" and silently
    // yields an empty histogram — so the async histogram is evaluated bare and awaited by the protocol.
    return await evalJsonAsync(sid, `(async () => { try { return await (${HIST})(${JSON.stringify("data:image/png;base64," + r.result.data)}); } catch (e) { return { error: String(e && e.message || e) }; } })()`);
  };
  const [world, composited] = [await grab(true), await grab(false)];
  return { rect: { x, y, w, h }, world, composited };
}

async function probe(sid) {
  await evalJs(sid, PROBE_FN);
  return await evalJson(sid, "window.__p9probe()");
}

function summarise(p) {
  const r = p.r4 ?? {};
  return `wave[fam=${p.verdict.waveFontFamilies} strokeRatio=${p.verdict.waveStrokeRatio} plate=${p.verdict.waveHasPlate}/${p.verdict.wavePlateAlpha}]` +
    ` keys[diaSpread=${p.verdict.keyDiameterSpreadPx} row2Spread=${p.verdict.row2HeightSpreadPx} minAlpha=${p.verdict.keyMinAlpha}]` +
    ` coin[w=${r.coin?.rect?.w} deadInk=${p.verdict.coinDeadInkGapPx}]` +
    ` footer[dH=${p.verdict.footerHeightDeltaPx}]` +
    ` fit[overflow=${p.verdict.row2OverflowPx} lvWrap=${p.verdict.lvChipWrapped}]` +
    ` boss[hit=${p.verdict.bossRow2Collides} dy=${p.verdict.bossRow2OverlapY}]` +
    ` guard[overlaps=${p.verdict.hintOverlapsCount} coin=${p.verdict.coinNumberText} inside=${p.verdict.coinIconInside}]`;
}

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
  const manifest = { t: new Date().toISOString(), phase: opt.phase, chrome: chromeSrc, viewport: { w: opt.w, h: opt.h, dsf: opt.dsf }, tag: opt.tag, shots: [], probes: [] };

  try {
    if (opt.assert) {
      for (const scene of ["start", "aim", "hit"]) {
        await send("Page.bringToFront", {}, tab.sid).catch(() => {});
        await drive(scene, tab.sid, opt);
        manifest.probes.push({ scene, ...(await probe(tab.sid)) });
        manifest.probes[manifest.probes.length - 1].r4.backdrop = await backdropStats(tab.sid, manifest.probes[manifest.probes.length - 1].r4.wave?.rect).catch((e) => ({ error: String(e.message || e) }));
      }
    } else {
      for (const scene of opt.scenes) {
        try {
          await send("Page.bringToFront", {}, tab.sid).catch(() => {});
          await ensureBh(tab.sid);
          const note = await drive(scene, tab.sid, opt);
          const st = await evalJson(tab.sid, "({phase:__bh.state().phase, round:__bh.state().round, hp:__bh.state().hp, coins:__bh.state().coins, monsters:__bh.state().monsterCount, menu:__bh.state().menu})");
          const p = await probe(tab.sid);
          // the world under the wave readout, then the composited result — the "does the background
          // fight the number" measurement, taken from real screenshots rather than the DOM
          try { p.r4.backdrop = await backdropStats(tab.sid, p.r4.wave?.rect); } catch (e) { p.r4.backdrop = { error: String(e.message || e) }; }
          manifest.probes.push({ scene, ...p });
          const f = resolve(OUT, `${opt.tag}_${scene}.png`);
          manifest.shots.push({ scene, ...(await shotOwn(tab.sid, f, opt.w * opt.dsf, opt.h * opt.dsf)), state: st, note });
          if (opt.detail) manifest.shots.push(...(await detailCrops(tab.sid, `${opt.tag}_${scene}`)).map((d) => ({ scene, detail: true, ...d })));
          console.log(`[vp] ${scene}: ${f} phase=${st.phase} | ${summarise(p)}`);
        } catch (e) {
          manifest.shots.push({ scene, error: e.message });
          console.error(`[vp] ${scene} FAILED: ${e.message}`);
        }
      }
    }
  } finally {
    manifest.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    writeFileSync(resolve(OUT, `run-${opt.tag}.json`), JSON.stringify(manifest, null, 2));
    appendFileSync(resolve(OUT, "runs.jsonl"), JSON.stringify({ t: new Date().toISOString(), phase: opt.phase, tag: opt.tag, ...manifest }) + "\n");
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
  }
  const failed = manifest.shots.filter((s) => s.error).length;
  const dimBad = manifest.shots.filter((s) => s.match === false).length;
  for (const p of manifest.probes) console.log(`[vp] ${opt.phase}/${p.scene}: ${summarise(p)}`);
  console.log(`[vp] done: ${manifest.shots.length - failed} shot(s), ${failed} failed, ${dimBad} wrong-tab suspect(s), consoleErrors=${JSON.stringify(manifest.consoleErrors)} -> ${OUT}`);
  process.exit(failed || dimBad ? 1 : 0);
}
main().catch((e) => { console.error("[vp] fatal:", e); process.exit(1); });
