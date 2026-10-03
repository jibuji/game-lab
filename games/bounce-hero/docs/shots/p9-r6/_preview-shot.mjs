// P9-r6 scratch tool: screenshot one local file:// page on a self-owned headless Chrome.
// Used only to eyeball the candidate help "?" glyph before it is written into scripts/ui.js.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.P9R6_CDP || "9462";
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const file = process.argv[2];
const out = process.argv[3] || resolve(HERE, "_glyph.png");
const W = +(process.argv[4] || 760), H = +(process.argv[5] || 900);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pend = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 30000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
}
async function boot() {
  const child = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${resolve(tmpdir(), "p9r6-preview")}`, "--no-first-run", "--no-default-browser-check",
    "--hide-scrollbars", `--window-size=${W + 40},${H + 40}`, "--force-device-scale-factor=2", "about:blank"],
    { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) return; } catch {}
  }
  throw new Error("chrome did not come up on " + PORT);
}
async function main() {
  await boot();
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } });
  const t = await send("Target.createTarget", { url: pathToFileURL(resolve(file)).href });
  const sid = (await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false }, sid);
  await sleep(1200);
  const r = await send("Page.captureScreenshot", { format: "png", fromSurface: true }, sid);
  const buf = Buffer.from(r.result.data, "base64");
  writeFileSync(out, buf);
  console.log(`[preview] ${out} ${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)} ${buf.length}B`);
  await send("Target.closeTarget", { targetId: t.result.targetId }).catch(() => {});
  process.exit(0);
}
main().catch((e) => { console.error("[preview] fatal:", e); process.exit(1); });
