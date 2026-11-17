#!/usr/bin/env node
/**
 * Why does i18n-smoke (e) still see zh banner text in an en battle?
 * Boots the port with locale=en, samples the match-start banner text every
 * 500ms for 15s, and reports whether/when the overlay swaps it to English.
 *
 * Usage: node tools/banner-probe.mjs [--quality low]
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import os from "node:os";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, "..");
const CHROME = path.join(os.homedir(), "AppData/Local/ms-playwright/chromium-1148/chrome-win/chrome.exe");
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith("--")) args[process.argv[i].slice(2)] = process.argv[++i];
}
const quality = args.quality ?? "low";

const root = path.join(GAME, "dist");
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(root, rel === "/" ? "index.html" : rel);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(file);
    res.writeHead(200, { "Content-Type": ext === ".html" ? "text/html; charset=utf-8" : ext === ".js" ? "text/javascript" : "application/octet-stream" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const PORT = 9800 + Math.floor(Math.random() * 150);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "banner-probe-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + PORT,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1400,900", "about:blank",
], { stdio: "ignore" });
const cleanup = () => { try { chrome.kill(); } catch {} server.close(); try { fs.rmSync(udd, { recursive: true, force: true }); } catch {} };
process.on("exit", cleanup);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function listTargets() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); if (r.ok) return await r.json(); } catch {}
    await sleep(300);
  }
  throw new Error("devtools never came up");
}
const page = (await listTargets()).find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let mid = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
const send = (method, params = {}) => new Promise((res) => {
  const id = ++mid; pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text };
  return r.result?.result?.value;
};
await send("Page.enable");
await send("Runtime.enable");
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    try { localStorage.setItem("gl.locale", "en"); } catch {}
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (attrs && typeof attrs === "object") { const { powerPreference, ...rest } = attrs; return orig.call(this, type, rest); }
      return orig.call(this, type, attrs);
    };
  })()`,
});

const url0 = `http://127.0.0.1:${port}/index.html?quality=${quality}&skipmenu=1&seed=42`;
await send("Page.navigate", { url: url0 });
const deadline = Date.now() + 300000;
for (;;) {
  const st = await evaluate(`window.__port && window.__port.phase === "match" ? 1 : 0`);
  if (st === 1) break;
  if (Date.now() > deadline) { console.error("never reached match"); process.exit(1); }
  await sleep(500);
}
console.log("match phase; sampling banner every 500ms for 18s");
const t0 = Date.now();
let firstEn = null;
while (Date.now() - t0 < 18000) {
  const snap = await evaluate(`(() => {
    const titles = [...document.querySelectorAll(".sf-hud__banner-title")].map(e => e.textContent);
    const subs = [...document.querySelectorAll(".sf-hud__banner-sub")].map(e => e.textContent);
    return JSON.stringify({ tick: window.__port.state.tick, locale: document.documentElement.dataset.locale, titles, subs });
  })()`);
  const el = Date.now() - t0;
  console.log(`+${String(el).padStart(5)}ms`, snap);
  if (firstEn === null && snap && !/[\u4e00-\u9fff]/.test(snap) && snap.includes("The battle begins")) firstEn = el;
  await sleep(500);
}
console.log(firstEn === null ? "RESULT: banner never translated within 18s" : `RESULT: banner translated at +${firstEn}ms`);
cleanup();
process.exit(0);
