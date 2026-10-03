#!/usr/bin/env node
// P9-R1 diagnostic probe: open a fresh game tab on our own Chrome and observe it WITHOUT driving it.
// Answers: does a fresh tab stay at wave 1? does the screenshot match the eval state?
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CDP_PORT = process.env.CDP_PORT || 9333;
const URL_ = process.env.P9_URL || "http://localhost:5173/";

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
async function evalJ(sid, expr) {
  const r = await send("Runtime.evaluate", { expression: `JSON.stringify(${expr})`, returnByValue: true }, sid);
  const v = r.result?.result?.value;
  return v == null ? null : JSON.parse(v);
}

const a = await send("Target.createTarget", { url: URL_ });
const targetId = a.result.targetId;
const at = await send("Target.attachToTarget", { targetId, flatten: true });
const sid = at.result.sessionId;
await send("Page.enable", {}, sid);
await send("Runtime.enable", {}, sid);
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }, sid);
console.log("created", targetId, sid);
for (let i = 0; i < 6; i++) {
  await sleep(2000);
  const info = await evalJ(sid, `({t:Math.round(performance.now()), title:document.title, href:location.href, ready:!!(window.__bh&&window.__bh.ready), phase:__bh&&__bh.state().phase, round:__bh&&__bh.state().round, coins:__bh&&__bh.state().coins, skills:__bh&&__bh.state().skills, monsters:__bh&&__bh.state().monsterCount, ls:Object.keys(localStorage), speed:__bh&&__bh.state().speed})`);
  console.log(`[${i}]`, JSON.stringify(info));
  const r = await send("Page.captureScreenshot", { format: "png", fromSurface: false }, sid);
  writeFileSync(resolve(HERE, `_probe_${i}.png`), Buffer.from(r.result.data, "base64"));
}
await send("Target.closeTarget", { targetId }).catch(() => {});
process.exit(0);
