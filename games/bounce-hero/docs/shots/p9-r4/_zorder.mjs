// P9-R4 one-off: is the wave readout ever occluded by the world layer?
// elementFromPoint is the decisive test: it returns the topmost element at that pixel, whatever its
// stacking context. If the world canvas wins, the readout is under the world (the lead's R5 item #2).
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
const PORT = "9447", CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const URL_ = process.env.P9_URL || "http://localhost:5174/";
let j = null;
try { j = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {}
if (!j) {
  const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(tmpdir(), "p9r4-zorder")}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--window-size=2338,998", "--force-device-scale-factor=1", "about:blank"],
    { detached: true, stdio: "ignore", windowsHide: true });
  c.unref();
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 250)); try { j = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); if (j) break; } catch {} }
}
let ws, seq = 0; const pend = new Map();
ws = new WebSocket(j.webSocketDebuggerUrl);
await new Promise((res) => ws.addEventListener("open", res));
const send = (method, params = {}, sessionId) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
ws.addEventListener("message", (m) => { const msg = JSON.parse(m.data); if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); } });
const a = await send("Target.createTarget", { url: URL_ });
const sid = (await send("Target.attachToTarget", { targetId: a.result.targetId, flatten: true })).result.sessionId;
await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
const ev = async (e) => (await send("Runtime.evaluate", { expression: `JSON.stringify(${e})`, returnByValue: true, awaitPromise: true }, sid)).result.result.value;
for (const [w, h, tag] of [[2208, 968, "2208"], [2241, 1115, "2241"], [390, 844, "phone"]]) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 }, sid);
  await new Promise((r) => setTimeout(r, 6000));
  await ev("__bh.startLevel(1)");
  await new Promise((r) => setTimeout(r, 1500));
  const r = JSON.parse(await ev(`(() => {
    const wave = document.querySelector('#hud [id^="round-"]');
    const b = wave.getBoundingClientRect();
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    const hits = [];
    for (const [dx, dy] of [[0,0],[-b.width/2+3,0],[b.width/2-3,0],[0,-b.height/2+3],[0,b.height/2-3]]) {
      const el = document.elementFromPoint(Math.round(cx+dx), Math.round(cy+dy));
      hits.push(el ? (el.tagName.toLowerCase() + (el.id ? "#"+el.id : "") + (typeof el.className === "string" && el.className ? "."+el.className.trim().split(/\\s+/)[0] : "")) : "null");
    }
    const hudHost = document.getElementById("hud-host"), app = document.getElementById("app");
    const hz = (e) => { const c = getComputedStyle(e); return { z: c.zIndex, pos: c.position, transform: c.transform === "none" ? "none" : "set" }; };
    return { tag: ${JSON.stringify(tag)}, box: { x:+b.x.toFixed(1), y:+b.y.toFixed(1), w:+b.width.toFixed(1), h:+b.height.toFixed(1) },
      topmostAt5Points: hits, allInHud: hits.every((s) => s.startsWith("div") || s.startsWith("span")),
      hudHost: hz(hudHost), app: hz(app),
      appChildren: [...app.children].map((c) => c.tagName.toLowerCase() + (getComputedStyle(c).zIndex !== "auto" ? "[z=" + getComputedStyle(c).zIndex + "]" : "")) };
  })()`));
  console.log(JSON.stringify(r));
}
await send("Target.closeTarget", { targetId: a.result.targetId });
process.exit(0);
