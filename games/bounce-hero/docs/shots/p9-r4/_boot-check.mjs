// P9-R4 triage: why is the page not booting? prints console + failed requests + the error banner.
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
const PORT = process.env.P9_CDP_PORT || "9450", CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const URL_ = process.env.P9_URL || "http://localhost:5174/";
let j = null;
try { j = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {}
if (!j) {
  const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(tmpdir(), "p9r4-triage2")}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--window-size=2338,998", "--force-device-scale-factor=1", "about:blank"],
    { detached: true, stdio: "ignore", windowsHide: true });
  c.unref();
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 250)); try { j = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); if (j) break; } catch {} }
}
let ws, seq = 0; const pend = new Map();
ws = new WebSocket(j.webSocketDebuggerUrl);
await new Promise((res) => ws.addEventListener("open", res));
const send = (method, params = {}, sessionId) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
ws.addEventListener("message", (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); return; }
  if (msg.method === "Runtime.consoleAPICalled") console.log("[console]", msg.params.type, msg.params.args.map((x) => String(x.value ?? x.description ?? x.type).slice(0, 300)).join(" "));
  else if (msg.method === "Runtime.exceptionThrown") console.log("[exception]", String(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text).slice(0, 400));
  else if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400) console.log("[net]", msg.params.response.status, msg.params.response.url.slice(0, 140));
  else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") console.log("[log]", msg.params.entry.text?.slice(0, 200));
});
const a = await send("Target.createTarget", { url: URL_ });
const sid = (await send("Target.attachToTarget", { targetId: a.result.targetId, flatten: true })).result.sessionId;
await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid); await send("Log.enable", {}, sid); await send("Network.enable", {}, sid);
await new Promise((r) => setTimeout(r, 10000));
const ev = async (e) => JSON.stringify((await send("Runtime.evaluate", { expression: `JSON.stringify(${e})`, returnByValue: true }, sid)).result.result?.value);
console.log("bh:", (await ev("typeof window.__bh")).slice(0, 80));
console.log("err:", (await ev("(document.getElementById('err')||{}).textContent")).slice(0, 300));
await send("Target.closeTarget", { targetId: a.result.targetId });
process.exit(0);
