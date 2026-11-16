// Minimal CDP probe: launch chromium headless, load a URL, wait, dump text + screenshot.
// Usage: node probe.mjs <url> <outPrefix> [waitMs] [clickSelectorsJson] [evalJs]
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const [, , url, prefix = "shot", waitMs = "6000", clicksJson = "[]", evalJs = "", keysJson = "[]"] = process.argv;
const CHROME = path.join(os.homedir(), "AppData/Local/ms-playwright/chromium-1148/chrome-win/chrome.exe");
const PORT = 9321 + Math.floor(Math.random() * 500);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-"));

const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + PORT,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1400,900", "--hide-scrollbars", "about:blank",
], { stdio: "ignore" });
process.on("exit", () => { try { chrome.kill(); } catch {} });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForJson(ep, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}${ep}`); if (r.ok) return await r.json(); } catch {}
    await sleep(300);
  }
  throw new Error("devtools endpoint never came up: " + ep);
}

const targets = await waitForJson("/json/list");
let page = targets.find((t) => t.type === "page");
if (!page) {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" });
  page = await r.json();
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
const send = (method, params = {}) => new Promise((res) => {
  const mid = ++id;
  pending.set(mid, res);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

await send("Page.enable");
await send("Runtime.enable");
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => { const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (attrs && typeof attrs === "object") { const { powerPreference, ...rest } = attrs; return orig.call(this, type, rest); }
      return orig.call(this, type, attrs);
    }; })()`,
});
await send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url });
await sleep(2500);

for (const k of JSON.parse(keysJson)) {
  const base = { key: k.key, code: k.code ?? k.key, windowsVirtualKeyCode: k.vk ?? (k.key.length === 1 ? k.key.toUpperCase().charCodeAt(0) : 0), text: k.key.length === 1 ? k.key : undefined };
  await send("Input.dispatchKeyEvent", { type: "keyDown", ...base });
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  await sleep(400);
}

for (const c of JSON.parse(clicksJson)) {
  if (typeof c === "number") { continue; }
  const opt = { x: c.x, y: c.y, button: "left", clickCount: 1 };
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...opt });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...opt });
  await sleep(1200);
}

await sleep(Number(waitMs));

if (evalJs) {
  const r = await send("Runtime.evaluate", { expression: evalJs, returnByValue: true, awaitPromise: true });
  console.log("EVAL>>>", JSON.stringify(r.result?.result?.value ?? r, null, 1).slice(0, 8000));
}

const text = await send("Runtime.evaluate", { expression: "document.body.innerText", returnByValue: true });
fs.writeFileSync(`${prefix}.txt`, String(text.result?.result?.value ?? ""));
console.log("TEXT>>>", String(text.result?.result?.value ?? "").slice(0, 2500));

const shot = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync(`${prefix}.png`, Buffer.from(shot.result.data, "base64"));
console.log("saved", `${prefix}.png`, `${prefix}.txt`, "port", PORT);
ws.close();
chrome.kill();
process.exit(0);
