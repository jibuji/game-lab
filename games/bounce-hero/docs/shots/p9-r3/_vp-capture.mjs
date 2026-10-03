#!/usr/bin/env node
// P9-R3 evidence helper — viewport-controlled UI captures + DOM assertions (currency capsule / hint-vs-HUD
// overlap) on a self-owned Chrome. Derived from docs/shots/p9-r2/_vp-capture.mjs (that file's own header
// records the traps this one keeps):
//   * own headless Chrome on its own CDP port (parallel agents share :9222 and its stale tabs make
//     Page.captureScreenshot ambiguous)
//   * narrow viewports MUST go through Emulation.setDeviceMetricsOverride (Chrome desktop min window
//     width is 500) — the window is only a host, padded past that minimum
//   * screenshots use fromSurface:true (fromSurface:false returns a frozen blank frame for background
//     tabs in this Chrome build)
//   * every PNG is checked against the emulated pixel size as a wrong-tab guard
//
// R3 additions:
//   --probe      dump the HUD inventory + run the two assertions (coin capsule visible, hint never
//                overlaps another HUD chip) at the current viewport; result lands in run-<tag>.json
//   --assert     probe only, no screenshots
//
// Usage:
//   node docs/shots/p9-r3/_vp-capture.mjs --w 2208 --h 968 --dsf 1 --tag w2208 --scenes start,aim
//   node docs/shots/p9-r3/_vp-capture.mjs --w 2241 --h 1115 --dsf 1 --tag w2241 --scenes start,aim
//   node docs/shots/p9-r3/_vp-capture.mjs --w 390  --h 844  --dsf 1 --tag phone --scenes start,aim
//   node docs/shots/p9-r3/_vp-capture.mjs --w 2241 --h 1115 --tag probe2241 --assert
import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = HERE;
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CDP_PORT = process.env.P9_CDP_PORT || "9444"; // own Chrome: never the shared 9222
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function parseArgs(argv) {
  const o = { w: 1280, h: 720, dsf: 1, tag: "shot", scenes: [], motion: false, probe: false, assert: false, detail: false, level: 1 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--w") o.w = +next();
    else if (a === "--h") o.h = +next();
    else if (a === "--dsf") o.dsf = +next();
    else if (a === "--tag") o.tag = next();
    else if (a === "--level") o.level = +next();
    else if (a === "--scenes") o.scenes = next().split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--motion") o.motion = true;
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
  const profile = resolve(tmpdir(), `p9r3-chrome-${CDP_PORT}-${opt.w}x${opt.h}`);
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
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 20000);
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
  if (clip) params.clip = { ...clip, scale: clip.scale ?? 1 }; // caller sets dsf for higher-resolution crops
  const r = await send("Page.captureScreenshot", params, sid);
  const buf = Buffer.from(r.result.data, "base64");
  writeFileSync(file, buf);
  const pngW = buf.readUInt32BE(16), pngH = buf.readUInt32BE(20);
  const dims = { pngW, pngH, expectW, expectH, match: clip ? true : (pngW === expectW && pngH === expectH) };
  if (!dims.match) console.error(`[vp] DIMENSION MISMATCH ${file}: got ${pngW}x${pngH}, expected ${expectW}x${expectH}`);
  return { file, bytes: buf.length, sha: sha(file), ...dims, clip: clip || null };
}

// 2× detail crops of the two things this round is judged on: the currency capsule and the footer lane.
// dsf is bumped for the crop and restored right after, so the CSS viewport never changes.
async function detailCrops(sid, tag) {
  const before = await evalJson(sid, "({w:innerWidth,h:innerHeight})");
  const out = [];
  const rectOf = (sel) => `(() => { const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}; })()`;
  const coin = await evalJson(sid, rectOf("#coinplate"));
  const hint = await evalJson(sid, rectOf("#hintdock"));
  const hero = await evalJson(sid, rectOf("[data-hero-hp]"));
  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 2, mobile: before.w < 700 }, sid);
  await sleep(250);
  // NOTE: with deviceScaleFactor 2, Page.captureScreenshot multiplies the output by dsf * clip.scale
  // (measured: 2208 CSS px -> 8832 px at dsf 2 + scale 2), so clip.scale stays 1 for a 2x crop.
  const pad = 18;
  if (coin) {
    const f = resolve(OUT, `${tag}_detail-coin.png`);
    out.push(await shotOwn(sid, f, 0, 0, { x: Math.max(0, coin.x - pad), y: Math.max(0, coin.y - pad), width: coin.w + pad * 2, height: coin.h + pad * 2 }));
  }
  if (hero || hint) {
    const top = Math.max(0, Math.min(hero?.y ?? hint.y, hint?.y ?? hero.y) - pad);
    const f = resolve(OUT, `${tag}_detail-footer.png`);
    out.push(await shotOwn(sid, f, 0, 0, { x: 0, y: top, width: before.w, height: Math.max(4, Math.min(before.h - top, (hint ? hint.bottom : hero.bottom) - top + pad)) }));
  }
  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 1, mobile: before.w < 700 }, sid);
  await sleep(250);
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
  await sleep(800);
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
    case "coins": { // proof the counter renders a REAL number, not just the "0" initial state
      await freshRun(sid, opt.level, 1);
      note.fire = await aimAndFire(sid);
      note.hit = await pollJson(sid, "({combo:__bh.state().combo, coins:__bh.state().coins})", (v) => v && v.coins > 0, { timeoutMs: 20000, intervalMs: 80, what: "coins>0" });
      await sleep(1500); // let every flying coin land so `shown` catches up to the real total
      note.settled = await evalJson(sid, "({coins:__bh.state().coins, hud:document.getElementById('coins')?.textContent})");
      break;
    }
    case "wall": { // regression: pin the hero to the far-left lane — the wide status plate must clamp on screen
      await freshRun(sid, opt.level, 1);
      note.moved = await evalJson(sid, `(() => { let h = null; for (const o of __bh.ctx.objects.values()) if (o.sprite && !o.parent && !o.vector) h = o; if (!h) return false; h.feetPosition.x = -3; return { x: h.feetPosition.x }; })()`);
      await sleep(800);
      break;
    }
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
    case "hintpress": { // the tutorial strip's own contract: the first real press anywhere dismisses it
      await freshRun(sid, opt.level, 1);
      await sleep(300);
      note.hintBefore = await evalJson(sid, "(() => { const e=document.getElementById('hintpill'); if(!e) return null; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return {x:+r.x.toFixed(1),y:+r.y.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1),opacity:cs.opacity,classes:e.className}; })()");
      // a REAL pointerdown through the input pipeline (a direct window.aimDown() call would never
      // reach the container listener that owns the dismissal)
      const cx = Math.round(opt.w / 2), cy = Math.round(opt.h * 0.4);
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", clickCount: 1, pointerType: "mouse" }, sid);
      await sleep(120);
      note.hintMid = await evalJson(sid, "(() => { const e=document.getElementById('hintpill'); if(!e) return null; return {opacity:getComputedStyle(e).opacity, classes:e.className}; })()");
      await sleep(400);
      note.hintAfter = await evalJson(sid, "(() => { const e=document.getElementById('hintpill'); if(!e) return null; return {opacity:getComputedStyle(e).opacity, classes:e.className}; })()");
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx, y: cy, button: "left", clickCount: 1, pointerType: "mouse" }, sid);
      await sleep(300);
      break;
    }
    case "volley": {
      await freshRun(sid, opt.level, 1);
      note.fire = await aimAndFire(sid);
      await pollJson(sid, "__bh.state().flyingBalls", (v) => v > 0, { timeoutMs: 5000, intervalMs: 80, what: "flying" });
      await sleep(220);
      break;
    }
    case "hit": {
      await freshRun(sid, opt.level, 1);
      note.fire = await aimAndFire(sid);
      note.hit = await pollJson(sid, "({combo:__bh.state().combo})", (v) => v && v.combo > 0, { timeoutMs: 12000, intervalMs: 60, what: "hit" });
      await sleep(400); // let the coin burst land so the counter has a real number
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

// ---------- R3 DOM probe: the two assertions this round is judged on ----------
// Runs entirely in the page: leaf text elements in the top-right 25% quadrant (the currency capsule's
// home) and the tutorial strip's rect vs every other on-screen HUD rect.
const PROBE_FN = `window.__p9probe = function(){
  const W = innerWidth, H = innerHeight;
  const R = (el) => { const r = el.getBoundingClientRect(); return { x:+r.x.toFixed(1), y:+r.y.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1), right:+r.right.toFixed(1), bottom:+r.bottom.toFixed(1) }; };
  const vis = (el) => { const cs = getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.02; };
  const root = document.getElementById("hud") || document.body;
  // --- leaf text elements: no element children, non-whitespace text, on screen and actually visible
  const leaves = [];
  for (const el of root.querySelectorAll("*")) {
    if (el.children.length) continue;
    const t = (el.textContent || "").replace(/\\s+/g, "");
    if (!t) continue;
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.bottom < 0 || r.right < 0 || r.top > H || r.left > W) continue;
    leaves.push({ tag: el.tagName.toLowerCase(), id: el.id || null, cls: el.className || null, text: t.slice(0, 24), rect: R(el) });
  }
  const q = (fx, fy) => leaves.filter((l) => l.rect.x >= W * fx && l.rect.y >= H * fy);
  const topRight = q(0.75, 0);
  // --- the currency capsule itself
  const plate = document.getElementById("coinplate");
  const num = document.getElementById("coins");
  const icon = document.getElementById("coinicon");
  const coin = plate && plate.closest ? plate : null;
  const inView = (r) => r && r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.right <= W + 0.5 && r.bottom <= H + 0.5;
  const coinInfo = coin ? {
    rect: R(coin), visible: vis(coin), fullyOnScreen: inView(R(coin)),
    icon: icon ? { rect: R(icon), visible: vis(icon) } : null,
    num: num ? { text: (num.textContent || "").trim(), rect: R(num), visible: vis(num), fullyOnScreen: inView(R(num)), color: getComputedStyle(num).color, fontSize: getComputedStyle(num).fontSize } : null,
  } : null;
  // --- tutorial strip vs every other HUD rect
  const hint = document.getElementById("hintpill");
  const hr = hint ? R(hint) : null;
  const overlaps = [];
  if (hr && vis(hint)) {
    for (const el of root.querySelectorAll("*")) {
      if (el === hint || hint.contains(el) || el.contains(hint)) continue;
      if (el.children.length) continue;               // only leaf boxes compete for pixels
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.width > W * 0.98 && r.height > H * 0.98) continue; // full-screen scrim / aim pad
      const ox = Math.min(hr.right, r.right) - Math.max(hr.x, r.x);
      const oy = Math.min(hr.bottom, r.bottom) - Math.max(hr.y, r.y);
      if (ox > 1 && oy > 1) overlaps.push({ tag: el.tagName.toLowerCase(), id: el.id || null, cls: el.className || null, text: (el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 24), rect: R(el), overlap: { x: +ox.toFixed(1), y: +oy.toFixed(1) } });
    }
  }
  // --- the hero status plate rect (the thing the tutorial strip must not sit on)
  const hero = document.querySelector("[data-hero-hp]");
  return {
    viewport: { W, H },
    leafTextCount: leaves.length,
    topRightLeaves: topRight,
    topRightLeafCount: topRight.length,
    coin: coinInfo,
    hint: hr ? { rect: hr, visible: vis(hint), text: (hint.textContent || "").trim() } : null,
    heroPlate: hero ? { rect: R(hero), visible: vis(hero) } : null,
    hintOverlaps: overlaps,
    verdict: {
      coinCapsulePresent: !!coin,
      coinNumberText: coinInfo?.num?.text ?? null,
      coinNumberVisible: !!coinInfo?.num?.visible && !!coinInfo?.num?.fullyOnScreen,
      coinFullyOnScreen: !!coinInfo?.fullyOnScreen,
      topRightHasLeafText: topRight.length > 0,
      hintVisible: !!hr && vis(hint),
      hintOverlapsCount: overlaps.length,
    },
  };
};`;

async function probe(sid) {
  await evalJs(sid, PROBE_FN);
  return await evalJson(sid, "window.__p9probe()");
}

async function main() {
  const opt = parseArgs(process.argv);
  mkdirSync(OUT, { recursive: true });
  const chrome = await ensureChrome(opt);
  const chromeSrc = chrome ? `own-chrome:${CDP_PORT}` : `existing-chrome:${CDP_PORT}`;
  console.log(`[vp] browser: ${chromeSrc} viewport=${opt.w}x${opt.h}@${opt.dsf}`);
  await connect();
  const tab = await openGameTab(URL_, opt.w, opt.h, opt.dsf);
  await waitForExpr(tab.sid, "document.readyState !== 'loading'");
  await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)");
  const manifest = { t: new Date().toISOString(), chrome: chromeSrc, viewport: { w: opt.w, h: opt.h, dsf: opt.dsf }, tag: opt.tag, shots: [], probes: [] };

  try {
    if (opt.assert) {
      // probe in the two states the round is judged on: fresh aim phase (hint up) and after a volley
      await drive("start", tab.sid, opt);
      manifest.probes.push({ scene: "start", ...(await probe(tab.sid)) });
      await drive("aim", tab.sid, opt);
      manifest.probes.push({ scene: "aim", ...(await probe(tab.sid)) });
      await drive("hit", tab.sid, opt);
      manifest.probes.push({ scene: "hit", ...(await probe(tab.sid)) });
    } else {
      for (const scene of opt.scenes) {
        try {
          await send("Page.bringToFront", {}, tab.sid).catch(() => {});
          await ensureBh(tab.sid);
          const note = await drive(scene, tab.sid, opt);
          const st = await evalJson(tab.sid, "({phase:__bh.state().phase, round:__bh.state().round, hp:__bh.state().hp, coins:__bh.state().coins, monsters:__bh.state().monsterCount, menu:__bh.state().menu, cards:__bh.state().cards})");
          const p = await probe(tab.sid);
          manifest.probes.push({ scene, ...p });
          const f = resolve(OUT, `${opt.tag}_${scene}.png`);
          manifest.shots.push({ scene, ...(await shotOwn(tab.sid, f, opt.w * opt.dsf, opt.h * opt.dsf)), state: st, note });
          if (opt.detail) manifest.shots.push(...(await detailCrops(tab.sid, `${opt.tag}_${scene}`)).map((d) => ({ scene, detail: true, ...d })));
          console.log(`[vp] ${scene}: ${f} phase=${st.phase} coins=${st.coins} | coin#${JSON.stringify(p.verdict.coinNumberText)} vis=${p.verdict.coinNumberVisible} | hintVisible=${p.verdict.hintVisible} overlaps=${p.verdict.hintOverlapsCount} | topRightLeaves=${p.verdict.topRightHasLeafText}`);
        } catch (e) {
          manifest.shots.push({ scene, error: e.message });
          console.error(`[vp] ${scene} FAILED: ${e.message}`);
        }
      }
    }
  } finally {
    manifest.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    writeFileSync(resolve(OUT, `run-${opt.tag}.json`), JSON.stringify(manifest, null, 2));
    appendFileSync(resolve(OUT, "runs.jsonl"), JSON.stringify({ t: new Date().toISOString(), tag: opt.tag, ...manifest }) + "\n");
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
  }
  const failed = manifest.shots.filter((s) => s.error).length;
  const dimBad = manifest.shots.filter((s) => s.match === false).length;
  for (const p of manifest.probes) console.log(`[vp] assert ${p.scene}: coin=${p.verdict.coinNumberText} vis=${p.verdict.coinNumberVisible} topRight=${p.verdict.topRightHasLeafText} hint=${p.verdict.hintVisible} overlaps=${p.verdict.hintOverlapsCount}`);
  console.log(`[vp] done: ${manifest.shots.length - failed} shot(s), ${failed} failed, ${dimBad} wrong-tab suspect(s) -> ${OUT}`);
  process.exit(failed || dimBad ? 1 : 0);
}
main().catch((e) => { console.error("[vp] fatal:", e); process.exit(1); });
