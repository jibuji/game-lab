// P9-r6 boot check: open the game once and print console errors + failed requests + the #err strip.
// A syntax error in scripts/ui.js does not fail `node --check` — the CSS lives in a JS template string,
// and one stray backtick inside a CSS comment truncates it and white-screens the page with a
// SyntaxError that points at a word in a comment. This is the cheapest way to see that.
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
const PORT = process.env.P9_CDP_PORT || "9452";
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pend = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => { const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 30000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
}
async function boot() {
  const child = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(tmpdir(), "p9r6-chrome-9452-2208x968")}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--window-size=800,500", "--force-device-scale-factor=1", "about:blank"],
    { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  for (let i = 0; i < 40; i++) { await sleep(250);
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) return; } catch {} }
  throw new Error("chrome did not come up");
}
const main = async () => {
  await boot();
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  const logs = [];
  ws.addEventListener("message", (m) => { const j = JSON.parse(m.data);
    if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); }
    if (j.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(j.params.type))
      logs.push("console." + j.params.type + ": " + j.params.args.map((a) => a.value ?? a.description ?? a.type).join(" "));
    if (j.method === "Runtime.exceptionThrown")
      logs.push("EXCEPTION: " + (j.params.exceptionDetails.exception?.description || j.params.exceptionDetails.text)
        + "  @ " + (j.params.exceptionDetails.url || "?") + ":" + (j.params.exceptionDetails.lineNumber ?? "?") + ":" + (j.params.exceptionDetails.columnNumber ?? "?"));
    if (j.method === "Network.loadingFailed") logs.push("REQ FAILED: " + j.params.errorText);
  });
  const t = await send("Target.createTarget", { url: URL_ });
  const sid = (await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid); await send("Network.enable", {}, sid);
  for (let i = 0; i < 40; i++) { await sleep(500);
    const r = await send("Runtime.evaluate", { expression: "({ready:!!(window.__bh&&window.__bh.ready), err:(document.getElementById('err')||{}).textContent, hud:!!document.getElementById('hud')})", returnByValue: true }, sid).catch(() => null);
    if (r?.result?.result?.value?.ready) { console.log("[boot] READY", JSON.stringify(r.result.result.value)); break; }
    if (i === 39) console.log("[boot] NOT READY", JSON.stringify(r?.result?.result?.value ?? null)); }
  console.log(logs.length ? logs.slice(0, 25).join("\n") : "[boot] no console errors");
  await send("Target.closeTarget", { targetId: t.result.targetId }).catch(() => {});
  process.exit(logs.some((l) => l.startsWith("EXCEPTION") || l.startsWith("REQ")) ? 1 : 0);
};
main().catch((e) => { console.error("[boot] fatal:", e); process.exit(1); });
