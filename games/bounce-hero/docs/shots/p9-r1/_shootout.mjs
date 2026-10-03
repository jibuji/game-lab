#!/usr/bin/env node
// Capture-mode shootout: which CDP screenshot mode reflects THIS tab's actual DOM state?
// Background: Page.captureScreenshot (both fromSurface variants) has been returning a stale frame
// that belongs to another agent's game tab (byte-identical PNGs across fresh tabs). This opens a
// fresh, undriven game tab (eval says: wave 1 / coins 0) and tries every capture mode; the correct
// mode must produce a frame that is NOT the known-stale hash.
import { writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CDP_PORT = process.env.CDP_PORT || 9333;
const STALE = "6967438b775bf1a22d35ad995ff07b2bd721b85e835e1fd6d89c39f693dd40d6";

let ws = null, seq = 0;
const pend = new Map();
const j = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).json();
await new Promise((res, rej) => {
  ws = new WebSocket(j.webSocketDebuggerUrl);
  ws.addEventListener("open", res);
  ws.addEventListener("error", () => rej(new Error("ws error")));
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); }
    if (msg.method === "Page.screencastFrame") {
      const f = msg.params.data;
      if (!globalThis.__frames) globalThis.__frames = [];
      globalThis.__frames.push({ f, meta: msg.params.metadata, sessionId: msg.sessionId });
      send("Page.screencastFrameAck", { sessionId: msg.params.sessionId }, msg.sessionId).catch(() => {});
    }
  });
});
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("timeout " + method)); }, 20000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (b) => createHash("sha256").update(b).digest("hex");

const a = await send("Target.createTarget", { url: process.env.P9_URL || "http://localhost:5173/" });
const targetId = a.result.targetId;
const at = await send("Target.attachToTarget", { targetId, flatten: true });
const sid = at.result.sessionId;
await send("Page.enable", {}, sid);
await send("Runtime.enable", {}, sid);
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }, sid);
await sleep(3500);
const st = await send("Runtime.evaluate", { expression: "JSON.stringify({round:__bh.state().round,phase:__bh.state().phase,coins:__bh.state().coins})", returnByValue: true }, sid);
console.log("eval state:", st.result.result.value);

const modes = [
  ["default", { format: "png" }],
  ["beyondViewport", { format: "png", captureBeyondViewport: true }],
  ["fromSurface-true", { format: "png", fromSurface: true }],
  ["clip", { format: "png", clip: { x: 0, y: 0, width: 1280, height: 720, scale: 1 } }],
];
for (const [name, params] of modes) {
  try {
    const r = await send("Page.captureScreenshot", params, sid);
    const buf = Buffer.from(r.result.data, "base64");
    const h = sha(buf);
    writeFileSync(resolve(HERE, `_shootout_${name}.png`), buf);
    console.log(`${name}: ${h.slice(0, 16)} ${h === STALE ? "<-- STALE CACHE" : "<-- DIFFERS"}`);
  } catch (e) { console.log(`${name}: ERROR ${e.message}`); }
}
// screencast mode
globalThis.__frames = [];
await send("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: 1280, maxHeight: 720 }, sid);
await sleep(1500);
await send("Page.stopScreencast", {}, sid);
const fr = globalThis.__frames;
console.log("screencast frames:", fr.length);
if (fr.length) {
  const buf = Buffer.from(fr[fr.length - 1].f, "base64");
  const h = sha(buf);
  writeFileSync(resolve(HERE, `_shootout_screencast.png`), buf);
  console.log(`screencast: ${h.slice(0, 16)} ${h === STALE ? "<-- STALE CACHE" : "<-- DIFFERS"}`);
}
await send("Target.closeTarget", { targetId }).catch(() => {});
process.exit(0);
