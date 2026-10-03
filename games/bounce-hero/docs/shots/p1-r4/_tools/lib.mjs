// P1-R2 取证脚手架（浏览器基建）—— 自带 headless Chrome + 独立 CDP 端口，不碰别的 agent 的 tab。
// 沿用 P11-r1 测具里已经踩过的坑（见 docs/shots/p11-r1/_lib.mjs 的头注释）：
//   * 窄视口必须走 Emulation.setDeviceMetricsOverride（Chrome 桌面最小窗宽 500）；
//   * Page.captureScreenshot 必须 fromSurface:true；
//   * 每张 PNG 都按模拟像素尺寸校验（防拍错 tab）；
//   * 仓库多人并行改文件、Vite 会整页 reload，window.__bh 可能中途消失 -> 每次用之前重新 ensure。
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const SHOTS = resolve(HERE, "..");
export const URL_ = process.env.P1_URL || "http://localhost:5173/";
export const CDP_PORT = process.env.P1_CDP_PORT || "9481";
const CHROME = process.env.P1_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws = null, seq = 0;
const pend = new Map();

export async function ensureChrome() {
  try {
    const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1500) });
    if (r.ok) return "existing-chrome";
  } catch {}
  const profile = resolve(tmpdir(), `p1r4-chrome-${CDP_PORT}`);
  const child = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
    "--window-size=1280,860", "--force-device-scale-factor=1", "about:blank",
  ], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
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
      if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); }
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

/** 收工：关掉 WebSocket，否则 Node 的事件循环一直被它撑着，脚本跑完不退（会占住 .out 文件）。 */
export async function bye(code = 0) {
  try { ws?.close(); } catch {}
  ws = null;
  setTimeout(() => process.exit(code), 60);
}

export async function dropStaleTabs() {
  const r = await send("Target.getTargets", {}).catch(() => null);
  let n = 0;
  for (const t of r?.result?.targetInfos ?? []) {
    if (t.type !== "page") continue;
    n++;
    await send("Target.closeTarget", { targetId: t.targetId }).catch(() => {});
  }
  await sleep(300);
  return n;
}

export async function openGameTab(url, vp) {
  const a = await send("Target.createTarget", { url });
  const targetId = a.result.targetId;
  const at = await send("Target.attachToTarget", { targetId, flatten: true });
  const sid = at.result.sessionId;
  await send("Page.enable", {}, sid);
  await send("Runtime.enable", {}, sid);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
  await send("Page.addScriptToEvaluateOnNewDocument", { source: INSTRUMENT }, sid);
  await send("Page.reload", {}, sid).catch(() => {});
  await setViewport(sid, vp);
  await send("Page.bringToFront", {}, sid).catch(() => {});
  return { targetId, sid };
}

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
  if (r.result?.exceptionDetails) throw new Error("eval: " + (r.result.exceptionDetails.text || "") + " " + JSON.stringify(r.result.exceptionDetails.exception?.description || "").slice(0, 400));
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
  let last = null;
  for (;;) {
    try { last = await evalJson(sid, expr); } catch { last = null; }
    if (pred(last)) return last;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll timeout: ${what} (last=${JSON.stringify(last)?.slice(0, 200)})`);
    await sleep(intervalMs);
  }
}

export async function ensureBh(sid, tries = 25) {
  for (let i = 0; i < tries; i++) {
    const ok = await evalJs(sid, "!!(window.__bh && window.__bh.ready)").catch(() => false);
    if (ok) { await sleep(400); return true; }
    await sleep(400);
  }
  throw new Error("window.__bh never came back (page keeps reloading — another agent is editing)");
}

/** 开局等页面 ready：仓库多人并行改文件，Vite 会整页 reload，第一次等不到就再等（不是失败）。 */
export async function boot(sid, tries = 8) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { await waitForExpr(sid, "!!(window.__bh && window.__bh.ready)", 12000, 250); return true; } catch (e) { last = e; await sleep(800); }
  }
  const err = await evalJs(sid, "document.getElementById('err')?.textContent?.slice(0,600) || ''").catch(() => "");
  throw new Error(`page never became ready: ${last?.message} | #err=${err}`);
}

const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
export async function shot(sid, file, expectW, expectH, clip) {
  mkdirSync(dirname(file), { recursive: true });
  const params = { format: "png", fromSurface: true };
  if (clip) params.clip = { ...clip, scale: clip.scale ?? 1 };
  const r = await send("Page.captureScreenshot", params, sid);
  const buf = Buffer.from(r.result.data, "base64");
  writeFileSync(file, buf);
  const pngW = buf.readUInt32BE(16), pngH = buf.readUInt32BE(20);
  const match = clip ? true : (pngW === expectW && pngH === expectH);
  if (!match) console.error(`[p1r4] DIMENSION MISMATCH ${file}: got ${pngW}x${pngH}, expected ${expectW}x${expectH}`);
  return { file: resolve(file), bytes: buf.length, sha: sha(file), pngW, pngH, expectW, expectH, match };
}

// ---------- 真事件输入（P9-r3 的教训：函数直调不会走 pad 的监听器） ----------
export async function mouse(sid, type, x, y, button = "left") {
  await send("Input.dispatchMouseEvent", {
    type, x, y, button: type === "mouseMoved" ? "none" : button,
    buttons: type === "mouseReleased" ? 0 : 1, clickCount: type === "mouseMoved" ? 0 : 1, pointerType: "mouse",
  }, sid);
}
export async function touch(sid, type, pts) {
  await send("Input.dispatchTouchEvent", { type, touchPoints: pts }, sid);
}
export async function dragMouse(sid, from, to, steps = 10, stepMs = 16) {
  await mouse(sid, "mousePressed", from.x, from.y);
  for (let i = 1; i <= steps; i++) {
    await mouse(sid, "mouseMoved", from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
    await sleep(stepMs);
  }
  await mouse(sid, "mouseReleased", to.x, to.y);
}
export async function dragTouch(sid, from, to, steps = 10, stepMs = 16) {
  const pt = (x, y) => ({ x, y, radiusX: 6, radiusY: 6, force: 1, id: 1 });
  await touch(sid, "touchStart", [pt(from.x, from.y)]);
  for (let i = 1; i <= steps; i++) {
    await touch(sid, "touchMove", [pt(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)]);
    await sleep(stepMs);
  }
  await touch(sid, "touchEnd", []);
}

// ---------- 页面内探针 ----------
export const INSTRUMENT = `
window.__p1 = window.__p1 || {};
(function(){
  const P = window.__p1;
  P.inputs = []; P.errors = []; P.ptr = null;
  addEventListener("error", (e) => P.errors.push({ t: +performance.now().toFixed(1), msg: String(e.message) }));
  const ptr = (e) => { const t = e.changedTouches?.[0] || e.touches?.[0] || e;
    P.ptrN = (P.ptrN || 0) + 1;
    P.ptr = { t: +performance.now().toFixed(1), x: t.clientX ?? null, y: t.clientY ?? null, type: e.type }; };
  for (const k of ["pointerdown", "pointermove", "pointerup"]) addEventListener(k, ptr, true);
  P.push = () => {
    const o = __bh.ctx.pushInput;
    if (o.__p1wrapped) return true;
    const w = (name, data) => { try { P.inputs.push({ t: +performance.now().toFixed(1), n: name, p: (data && data.p) ?? null,
      u: data && typeof data.u === "number" ? +data.u.toFixed(5) : null,
      v: data && typeof data.v === "number" ? +data.v.toFixed(5) : null }); } catch {} return o(name, data); };
    o.__p1wrapped = true; __bh.ctx.pushInput = w; w.__p1wrapped = true; return true;
  };
  P.clearInputs = () => { P.inputs.length = 0; };
})();`;

export function saveJson(name, obj) {
  mkdirSync(SHOTS, { recursive: true });
  const f = resolve(SHOTS, name);
  writeFileSync(f, JSON.stringify(obj, null, 2));
  return f;
}

export async function freshRun(sid, level = 1, speed = 1) {
  await ensureBh(sid);
  for (let i = 0; i < 6; i++) {
    const ok = await evalJs(sid, "(() => { try { if (!window.__p1) return false; __p1.push(); return !!(window.__bh && __bh.ready && __bh.ctx.pushInput.__p1wrapped); } catch { return false; } })()").catch(() => false);
    if (ok) break;
    await ensureBh(sid);
    await sleep(400);
    if (i === 5) throw new Error("instrumentation never became live (page keeps reloading)");
  }
  await evalJson(sid, `__bh.startLevel(${level})`);
  await evalJson(sid, `__bh.setSpeed(${speed})`);
  await sleep(900);
  return true;
}
export const waitPhase = (sid, phases, timeoutMs = 60000) => pollJson(sid, "__bh.state().phase", (v) => phases.includes(v), { timeoutMs, what: `phase in ${phases}` });
export const SAFE_CARDS = ["heal", "vigor", "strong", "power", "multi", "crit", "rocket", "burn", "pierce", "freeze", "blast", "chain", "poison"];
export async function toAim(sid) {
  for (let k = 0; k < 14; k++) {
    let ph;
    try { ph = await evalJson(sid, "__bh.state().phase"); } catch { await sleep(300); continue; }
    if (ph === "aim") return true;
    if (ph === "over" || ph === "win") { await evalJson(sid, "__bh.startLevel(1)"); await sleep(1000); continue; }
    if (ph === "cards") {
      const s = await evalJson(sid, "__bh.state()");
      let best = 0, rank = 1e9;
      (s.cards || []).forEach((c, i) => { const r = SAFE_CARDS.indexOf(c); if (r >= 0 && r < rank) { rank = r; best = i; } });
      await evalJson(sid, `__bh.pickCard(${best})`); await sleep(260); continue;
    }
    await sleep(300);
  }
  return false;
}
export const consoleErrors = (sid) => evalJson(sid, "(__bh.errors ? __bh.errors() : []).map(e => ({ kind: e.kind, msg: String(e.msg).split('\\n')[0] }))").catch(() => null);
