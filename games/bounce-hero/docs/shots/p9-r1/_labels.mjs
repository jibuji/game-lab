#!/usr/bin/env node
// Label-tidy diagnostic: dump every nameplate's geometry + the tidy pass's decisions on a live tab.
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CDP_PORT = process.env.CDP_PORT || 9333;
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
  return r.result?.result?.value == null ? null : JSON.parse(r.result.result.value);
}

const a = await send("Target.createTarget", { url: process.env.P9_URL || "http://localhost:5173/" });
const targetId = a.result.targetId;
const at = await send("Target.attachToTarget", { targetId, flatten: true });
const sid = at.result.sessionId;
await send("Page.enable", {}, sid);
await send("Runtime.enable", {}, sid);
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }, sid);
await sleep(3500);
const dump = await evalJ(sid, `(() => {
  const c = __bh.ctx, asp = innerWidth / Math.max(1, innerHeight);
  const rows = [];
  for (const o of c.objects.values()) {
    if (!o.vector || !o.parent) continue;
    const m = c.getObject(o.parent);
    if (!m) continue;
    const wp = { x: m.feetPosition.x + o.feetPosition.x, y: m.feetPosition.y + o.feetPosition.y, z: m.feetPosition.z + o.feetPosition.z };
    const a0 = __bh.worldToScreen(wp);
    rows.push({ id: o.id, vis: o.visible, scale: o.scale, tidy: o._tidy, mz: +m.feetPosition.z.toFixed(2), wz: +wp.z.toFixed(2), u: +(a0.u*innerWidth).toFixed(1), v: +(a0.v*innerHeight).toFixed(1), t: o.state && o.state.t });
  }
  return rows;
})()`);
console.log("labels:", JSON.stringify(dump, null, 1));
// overlay DOM crosshairs at each label anchor + the monster's own projected feet, then screenshot:
// this shows unambiguously where the tidy pass THINKS the plates are vs where they render.
await evalJ(sid, `(() => {
  const c = __bh.ctx, asp = innerWidth / Math.max(1, innerHeight);
  document.querySelectorAll('.p9dbg').forEach(e => e.remove());
  const mk = (x, y, txt, color) => { const d = document.createElement('div'); d.className = 'p9dbg'; d.style.cssText = 'position:fixed;z-index:9999;pointer-events:none;left:' + (x-8) + 'px;top:' + (y-8) + 'px;width:16px;height:16px;border-radius:50%;border:3px solid ' + color + ';font:11px monospace;color:' + color; d.textContent = txt; document.body.appendChild(d); };
  for (const o of c.objects.values()) {
    if (!o.vector || !o.parent) continue;
    const m = c.getObject(o.parent); if (!m) continue;
    const wp = { x: m.feetPosition.x + o.feetPosition.x, y: m.feetPosition.y + o.feetPosition.y, z: m.feetPosition.z + o.feetPosition.z };
    const p = __bh.worldToScreen(wp);
    mk(p.u * innerWidth, p.v * innerHeight, 'L', 'red');
    const q = __bh.worldToScreen(m.feetPosition);
    mk(q.u * innerWidth, q.v * innerHeight, 'M', 'lime');
  }
  return true;
})()`);
await sleep(300);
const r = await send("Page.captureScreenshot", { format: "png" }, sid);
writeFileSync(resolve(HERE, `_labels_overlay.png`), Buffer.from(r.result.data, "base64"));
await send("Target.closeTarget", { targetId }).catch(() => {});
process.exit(0);
