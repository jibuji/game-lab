// P11-R1 evidence harness — browser plumbing.
//
// Self-owned headless Chrome on its own CDP port. Traps this harness keeps (see docs/logs/P11-r1.md):
//   * own Chrome + own CDP port: parallel agents share :9222 and its stale tabs make Page.captureScreenshot
//     ambiguous. Never touch another agent's tabs.
//   * narrow viewports MUST go through Emulation.setDeviceMetricsOverride (Chrome desktop min window width
//     is 500).
//   * Page.captureScreenshot needs fromSurface:true (fromSurface:false returns a frozen blank frame for
//     background tabs in this Chrome build).
//   * every PNG is checked against the emulated pixel size as a wrong-tab guard.
//   * Vite full-reloads the page when ANY watched file changes and this repo is worked on by several agents
//     in parallel, so window.__bh can vanish between two steps of one run -> ensureBh() re-waits.
import { mkdirSync, writeFileSync, readFileSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const OUT = HERE;
// P12-R2 copy of docs/shots/p12-r1/_lib.mjs (that file is NOT modified). Only deltas, all marked P12-R2:
//   * profile dir / default CDP port are R2's own (9497), so this harness can never attach to another agent's
//     Chrome — 9462/9470 belong to other rounds, 9499 (.chrome-headless-lead) belongs to the lead-peak
//     forensics agent, 9481 is R1's old port. This file NEVER enumerates or kills chrome.exe; it records
//     only the root PID of the instance it spawned, and cleanup is a single Stop-Process -Id <that pid>.
//   * the root PID of the Chrome *this file* spawns is written to chrome-root.pid, because the standing rule is
//     "an agent may only close the process whose PID it recorded itself" — never a table-wide sweep.
export const URL_ = process.env.P12_URL || "http://localhost:5173/"; // the dev server that is already running
export const CDP_PORT = process.env.P12_CDP_PORT || "9497"; // own Chrome: never the shared 9222/9444/9452/9470/9477/9481/9499
const CHROME = process.env.P11_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
export const PROFILE_DIR = resolve(tmpdir(), `p12r2-chrome-${CDP_PORT}`); // single identity used for both spawn and cleanup

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws = null, seq = 0;
const pend = new Map();
const eventHandlers = [];

/** register a handler for CDP notifications (Runtime.consoleAPICalled, Log.entryAdded, ...) */
export function onCdp(fn) { eventHandlers.push(fn); return () => eventHandlers.splice(eventHandlers.indexOf(fn), 1); }

export async function ensureChrome() {
  try {
    const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1500) });
    if (r.ok) return "existing-chrome";
  } catch {}
  const profile = PROFILE_DIR;
  const child = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
    "--window-size=1280,860", "--force-device-scale-factor=1",
    // headless GPU: SwiftShader so WebGL exists without a real GPU. Add --use-gl=angle --use-angle=swiftshader
    // if a build ever comes up context-less.
    "about:blank",
  ], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  // P12: record the root PID *before* anything can go wrong, so cleanup can be a single Stop-Process -Id <pid>.
  mkdirSync(OUT, { recursive: true });
  writeFileSync(resolve(OUT, "chrome-root.pid"), String(child.pid));
  console.log(`[p12] spawned own Chrome root pid=${child.pid} port=${CDP_PORT} profile=${profile}`);
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    try {
      const r2 = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (r2.ok) return "own-chrome";
    } catch {}
  }
  throw new Error(`own Chrome did not come up on port ${CDP_PORT}`);
}

export async function connect(port = CDP_PORT) {
  const r = await fetch(`http://127.0.0.1:${port}/json/version`);
  const j = await r.json();
  const url = j.webSocketDebuggerUrl || `ws://127.0.0.1:${port}/devtools/browser`;
  await new Promise((res, rej) => {
    ws = new WebSocket(url);
    const t = setTimeout(() => rej(new Error("browser WS timeout " + url)), 8000);
    ws.addEventListener("open", () => { clearTimeout(t); res(); });
    ws.addEventListener("error", (e) => { clearTimeout(t); rej(new Error("browser WS error " + (e.message || ""))); });
    ws.addEventListener("message", (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); return; }
      for (const fn of eventHandlers) { try { fn(msg); } catch {} }
    });
  });
  return true;
}

export function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 30000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
}

/** This harness's Chrome is its own instance (own profile, own port), so every page target in it is ours:
 *  stale tabs from a killed run keep a renderer busy and starve rAF — drop them before a new run. */
export async function dropStaleTabs() {
  const r = await send("Target.getTargets", {}).catch(() => null);
  const n = [];
  for (const t of r?.result?.targetInfos ?? []) {
    if (t.type !== "page") continue;
    n.push(t.targetId);
    await send("Target.closeTarget", { targetId: t.targetId }).catch(() => {});
  }
  await sleep(300);
  return n.length;
}

export async function openGameTab(url, vp) {
  const a = await send("Target.createTarget", { url });
  const targetId = a.result.targetId;
  const at = await send("Target.attachToTarget", { targetId, flatten: true });
  const sid = at.result.sessionId;
  await send("Page.enable", {}, sid);
  await send("Runtime.enable", {}, sid);
  await send("Performance.enable", {}, sid).catch(() => {});
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
  // Install the instrumentation at document-start so it survives Vite's full reloads: a reload mid-run
  // used to leave __p11 undefined and silently void a whole case. Target.createTarget already navigated,
  // so the first document needs one reload to pick the script up.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: INSTRUMENT }, sid);
  await send("Page.reload", {}, sid).catch(() => {});
  await setViewport(sid, vp);
  await send("Page.bringToFront", {}, sid).catch(() => {});
  return { targetId, sid };
}

/** viewport = {w,h,dsf,mobile,touch,screenOrientation} — narrow widths only ever exist through this. */
export async function setViewport(sid, vp) {
  const mobile = vp.mobile ?? vp.w < 700;
  await send("Emulation.setDeviceMetricsOverride", {
    width: vp.w, height: vp.h, deviceScaleFactor: vp.dsf ?? 1, mobile,
    screenOrientation: vp.screenOrientation,
  }, sid);
  await send("Emulation.setTouchEmulationEnabled", { enabled: vp.touch ?? mobile, maxTouchPoints: vp.maxTouchPoints ?? 5 }, sid).catch(() => {});
  return { w: vp.w, h: vp.h, dsf: vp.dsf ?? 1, mobile };
}

export async function evalJs(sid, code) {
  const r = await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid);
  if (r.result?.exceptionDetails) {
    throw new Error("eval: " + (r.result.exceptionDetails.text || "") + " " + JSON.stringify(r.result.exceptionDetails.exception?.description || "").slice(0, 300));
  }
  return r.result?.result?.value;
}
export const evalJson = async (sid, expr) => {
  const v = await evalJs(sid, `JSON.stringify(${expr})`);
  return v == null ? null : JSON.parse(v);
};

export async function waitForExpr(sid, expr, timeoutMs = 30000, intervalMs = 250) {
  const t0 = Date.now();
  for (;;) {
    let ok = false;
    try { ok = !!(await evalJs(sid, expr)); } catch { ok = false; }
    if (ok) return true;
    if (Date.now() - t0 > timeoutMs) throw new Error(`waitFor timeout (${timeoutMs}ms): ${expr}`);
    await sleep(intervalMs);
  }
}
export async function pollJson(sid, expr, pred, { timeoutMs = 45000, intervalMs = 120, what = expr } = {}) {
  const t0 = Date.now();
  for (;;) {
    let last = null;
    try { last = await evalJson(sid, expr); } catch { last = null; }
    if (pred(last)) return last;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll timeout: ${what} (last=${JSON.stringify(last)?.slice(0, 160)})`);
    await sleep(intervalMs);
  }
}

/** Vite full-reloads on ANY watched-file change and several agents edit this repo in parallel:
 *  window.__bh can vanish between two steps of one run. Re-wait instead of failing the step. */
export async function ensureBh(sid, tries = 25) {
  for (let i = 0; i < tries; i++) {
    const ok = await evalJs(sid, "!!(window.__bh && window.__bh.ready)").catch(() => false);
    if (ok) { await sleep(400); return true; }
    await sleep(400);
  }
  throw new Error("window.__bh never came back (page kept reloading — another agent is editing watched files)");
}

const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");

export async function shot(sid, file, expectW, expectH, clip) {
  mkdirSync(dirname(file), { recursive: true });
  const params = { format: "png", fromSurface: true }; // fromSurface:false -> frozen frame on background tabs
  if (clip) params.clip = { ...clip, scale: clip.scale ?? 1 };
  const r = await send("Page.captureScreenshot", params, sid);
  const buf = Buffer.from(r.result.data, "base64");
  writeFileSync(file, buf);
  const pngW = buf.readUInt32BE(16), pngH = buf.readUInt32BE(20);
  const match = clip ? true : (pngW === expectW && pngH === expectH);
  if (!match) console.error(`[p11] DIMENSION MISMATCH ${file}: got ${pngW}x${pngH}, expected ${expectW}x${expectH}`);
  return { file, bytes: buf.length, sha: sha(file), pngW, pngH, expectW, expectH, match };
}

export async function heapUsage(sid) {
  const r = await send("Runtime.getHeapUsage", {}, sid);
  return r.result;
}
export async function collectGarbage(sid) {
  await send("HeapProfiler.enable", {}, sid).catch(() => {});
  await send("HeapProfiler.collectGarbage", {}, sid).catch(() => {});
}
export async function perfMetrics(sid) {
  const r = await send("Performance.getMetrics", {}, sid).catch(() => null);
  if (!r) return null;
  const o = {};
  for (const m of r.result.metrics) o[m.name] = m.value;
  return o;
}

// ---------- in-page instrumentation ----------
// One rAF loop that records raw frame timestamps while armed; a recorder for every DOM pointer/touch
// event that reaches the page; and a wrapper on ctx.pushInput so we can see EXACTLY which inputs the game
// received (a direct window.aimDown() call would never reach the pad's listener — the P9-r3 lesson).
export const INSTRUMENT = `
window.__p11 = window.__p11 || {};
(function(){
  const P = window.__p11;
  P.frames = []; P.rec = []; P.inputs = []; P.armed = false;
  // Chrome may fire several rAF callbacks inside one frame (same timestamp) when it catches up; keeping
  // the duplicate would show up as 0 ms frame times and fake the percentiles, so keep distinct stamps only.
  (function loop(t){ const P2 = window.__p11; if (P2.armed && (P2.frames.length === 0 || t !== P2.frames[P2.frames.length - 1])) P2.frames.push(t); requestAnimationFrame(loop); })(performance.now());
  const rec = (kind, e) => P.rec.push({ t: +performance.now().toFixed(1), kind,
    id: e.pointerId ?? e.changedTouches?.[0]?.identifier ?? (e.touches?.[0]?.identifier ?? null),
    primary: e.isPrimary ?? null, ptype: e.pointerType ?? (e.type.startsWith("touch") ? "touch" : "?"),
    x: Math.round(e.clientX ?? e.changedTouches?.[0]?.clientX ?? e.touches?.[0]?.clientX ?? -1),
    y: Math.round(e.clientY ?? e.changedTouches?.[0]?.clientY ?? e.touches?.[0]?.clientY ?? -1),
    target: (e.target && (e.target.id || e.target.tagName)) || null });
  for (const k of ["pointerdown","pointermove","pointerup","pointercancel","touchstart","touchmove","touchend","touchcancel"]) {
    document.addEventListener(k, (e) => rec(k, e), true); // capture: sees the event even if something stops it later
  }
  P.arm = () => { P.frames = []; P.rec = []; P.inputs = []; P.armed = true; };
  P.disarm = () => { P.armed = false; };
  P.push = (n, d) => {
    const o = __bh.ctx.pushInput;
    if (o.__p11wrapped) return;
    o.__p11wrapped = true;
    const w = (name, data) => { try { P.inputs.push({ t: +performance.now().toFixed(1), n: name, p: (data && data.p) ?? null,
      u: data && typeof data.u === "number" ? +data.u.toFixed(5) : null,
      v: data && typeof data.v === "number" ? +data.v.toFixed(5) : null }); } catch {} return o(name, data); };
    __bh.ctx.pushInput = w; w.__p11wrapped = true;
  };
  // HUD geometry snapshot: every leaf box that carries pixels, so overlap / safe-area claims are measured,
  // not eyeballed.
  P.hud = () => {
    const W = innerWidth, H = innerHeight;
    const R = (el) => { const r = el.getBoundingClientRect(); return { x:+r.x.toFixed(1), y:+r.y.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1), right:+r.right.toFixed(1), bottom:+r.bottom.toFixed(1) }; };
    const vis = (el) => { const cs = getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.02; };
    const root = document.getElementById("hud") || document.body;
    const items = [];
    for (const el of root.querySelectorAll("*")) {
      if (el.children.length) continue;
      const t = (el.textContent || "").replace(/\\s+/g, "");
      if (!t && !el.querySelector("svg,img,canvas,.coin,.balldot")) continue;
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.bottom < 0 || r.right < 0 || r.top > H || r.left > W) continue;
      if (r.width > W * 0.98 && r.height > H * 0.98) continue; // full-screen scrim / aim pad
      items.push({ tag: el.tagName.toLowerCase(), id: el.id || null, cls: typeof el.className === "string" ? el.className : null, text: t.slice(0, 20), rect: R(el) });
    }
    const cs = getComputedStyle(document.documentElement);
    const px = (n) => parseFloat(cs.getPropertyValue(n)) || 0;
    const cv = document.querySelector("#app canvas");
    const hero = document.querySelector("[data-hero-hp]");
    return { viewport: { W, H, dpr: devicePixelRatio, innerW: innerWidth, innerH: innerHeight },
      safe: { top: px("--spawn-safe-area-top"), bottom: px("--spawn-safe-area-bottom"), right: px("--spawn-chrome-reservation-right-inset") },
      orientation: W >= H ? "landscape" : "portrait",
      canvas: cv ? { attrW: cv.width, attrH: cv.height, cssW: +cv.getBoundingClientRect().width.toFixed(1), cssH: +cv.getBoundingClientRect().height.toFixed(1),
        bufferAspect: +(cv.width / cv.height).toFixed(4), cssAspect: +(cv.getBoundingClientRect().width / cv.getBoundingClientRect().height).toFixed(4) } : null,
      cameraAspect: __bh.ctx.world.camera.aspect,
      coarse: matchMedia("(pointer: coarse)").matches,
      items, hero: hero ? R(hero) : null };
  };
  P.safeRect = () => { const cs = getComputedStyle(document.documentElement);
    const n = (x) => parseFloat(cs.getPropertyValue(x)) || 0;
    const t = n("--spawn-safe-area-top"), b = n("--spawn-safe-area-bottom"), r = n("--spawn-chrome-reservation-right-inset");
    return { x: r, y: t, w: innerWidth - r, h: innerHeight - t - b }; };
})();`;

// A visible overlay of the simulated notch / home indicator so a screenshot alone shows the safe area.
export function overlayCss(top, bottom, right) {
  return `
window.__p11ov = window.__p11ov || null;
(function(){
  const old = document.getElementById("p11-safe-overlay"); if (old) old.remove();
  if (!(${top} || ${bottom} || ${right})) { window.__p11ov = null; return; }
  const d = document.createElement("div"); d.id = "p11-safe-overlay";
  d.style.cssText = "position:fixed;inset:0;z-index:9998;pointer-events:none";
  // red hatch = the unsafe strip (notch / rounded corners / home indicator)
  d.innerHTML =
    '<div style="position:absolute;left:0;right:0;top:0;height:${top}px;background:repeating-linear-gradient(45deg,rgba(255,0,60,.30) 0 6px,rgba(255,0,60,.10) 6px 12px);border-bottom:2px solid rgba(255,0,60,.85)"></div>' +
    '<div style="position:absolute;left:0;right:0;bottom:0;height:${bottom}px;background:repeating-linear-gradient(45deg,rgba(255,0,60,.30) 0 6px,rgba(255,0,60,.10) 6px 12px);border-top:2px solid rgba(255,0,60,.85)"></div>' +
    '<div style="position:absolute;right:0;top:0;bottom:0;width:${right}px;background:repeating-linear-gradient(45deg,rgba(255,0,60,.30) 0 6px,rgba(255,0,60,.10) 6px 12px);border-left:2px solid rgba(255,0,60,.85)"></div>' +
    '<div style="position:absolute;left:${right}px;top:${top}px;right:0;bottom:${bottom}px;border:2px dashed rgba(0,200,80,.9)"></div>';
  document.body.appendChild(d);
  window.__p11ov = { top:${top}, bottom:${bottom}, right:${right} };
})();`;
}

export function saveJson(name, obj) {
  mkdirSync(OUT, { recursive: true });
  const f = resolve(OUT, name);
  writeFileSync(f, JSON.stringify(obj, null, 2));
  return f;
}
export function appendJsonl(name, obj) {
  mkdirSync(OUT, { recursive: true });
  appendFileSync(resolve(OUT, name), JSON.stringify(obj) + "\n");
}

// ---------- game driving (real input path through window.__bh) ----------
export async function freshRun(sid, level = 1, speed = 1) {
  await ensureBh(sid);
  // re-arm the instrumentation + the pushInput wrapper, and PROVE both are live: another agent editing a
  // watched file can reload the page between two statements, which silently voids a whole case otherwise.
  for (let i = 0; i < 6; i++) {
    const ok = await evalJs(sid, `(() => { try { if (!window.__p11) return false;
      __p11.push();
      return !!(window.__bh && window.__bh.ready && __bh.ctx.pushInput.__p11wrapped && typeof __p11.arm === "function");
    } catch { return false; } })()`).catch(() => false);
    if (ok) break;
    await ensureBh(sid);
    await sleep(400);
    if (i === 5) throw new Error("instrumentation never became live (page keeps reloading)");
  }
  await evalJson(sid, `__bh.startLevel(${level})`);
  await evalJson(sid, `__bh.setSpeed(${speed})`);
  await sleep(900);
}
export const waitPhase = (sid, phases, timeoutMs = 60000) =>
  pollJson(sid, "__bh.state().phase", (v) => phases.includes(v), { timeoutMs, what: `phase in ${phases}` });
export async function aimAndFire(sid) {
  const target = await evalJson(sid, "__bh.target()");
  if (!target) throw new Error("no monster to aim at");
  await evalJson(sid, `__bh.aimTo({x:${target.x},z:${target.z}})`);
  const fire = await evalJson(sid, "__bh.fire()");
  if (!fire?.ok) throw new Error("fire failed " + JSON.stringify(fire));
  return { target, fire };
}

// ---------- frame statistics ----------
export function statsOf(frames) {
  const d = [];
  for (let i = 1; i < frames.length; i++) d.push(frames[i] - frames[i - 1]);
  if (!d.length) return null;
  const sorted = [...d].sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
  const mean = d.reduce((a, b) => a + b, 0) / d.length;
  return {
    n: d.length,
    spanS: +((frames[frames.length - 1] - frames[0]) / 1000).toFixed(2),
    meanMs: +mean.toFixed(2), fpsMean: +(1000 / mean).toFixed(1),
    p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), p99: +q(0.99).toFixed(2), max: +Math.max(...d).toFixed(2),
    longOver50: d.filter((x) => x > 50).length, longOver33: d.filter((x) => x > 33.4).length,
    longOver50Pct: +(100 * d.filter((x) => x > 50).length / d.length).toFixed(2),
    longOver33Pct: +(100 * d.filter((x) => x > 33.4).length / d.length).toFixed(2),
  };
}