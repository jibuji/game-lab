#!/usr/bin/env node
/**
 * Runtime error dialog gate (G1/G2 parity: error-resume / error-restart).
 * Boots dist/ headless with locale=zh, injects REAL runtime errors (a thrown
 * Error via setTimeout, then an unhandled promise rejection), and drives the
 * dialog through REAL CDP clicks (browser hit-testing, not dispatchEvent):
 *   (1) error  -> dialog opens titled 出了点状况, __port.errors logs it, loop paused
 *   (2) 继续游戏 -> dialog closes, pause key cleared, still in match phase
 *   (3) rejection -> dialog reopens with the new detail; then a crashed render
 *       loop (fatal) appends its detail and HIDES 继续游戏 (restart-only)
 *   (4) 重新开始 -> dialog closes, app returns to the title screen
 *   (5) async view-init failure -> fatal dialog with visible detail + restart
 *
 * Usage: node tools/error-dialog-probe.mjs [--quality low]
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import os from "node:os";
import url from "node:url";
import { createCdpRequest } from "./cdp-request.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, "..");
const CHROME = path.join(os.homedir(), "AppData/Local/ms-playwright/chromium-1148/chrome-win/chrome.exe");
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith("--")) args[process.argv[i].slice(2)] = process.argv[++i];
}
const quality = args.quality ?? "low";

const root = path.join(GAME, "dist");
if (!fs.existsSync(path.join(root, "index.html"))) {
  console.error("GATE FAIL boot: dist/ missing — run npm run build first");
  process.exit(1);
}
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

const CDP = 9800 + Math.floor(Math.random() * 150);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "error-dialog-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + CDP,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1400,900", "about:blank",
], { stdio: "ignore" });
const cleanup = () => { try { chrome.kill(); } catch {} server.close(); try { fs.rmSync(udd, { recursive: true, force: true }); } catch {} };
process.on("exit", cleanup);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function listTargets() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${CDP}/json/list`); if (r.ok) return await r.json(); } catch {}
    await sleep(300);
  }
  throw new Error("devtools never came up");
}
const page = (await listTargets()).find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const send = createCdpRequest(ws);
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
await send("Page.enable");
await send("Runtime.enable");
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    try { localStorage.setItem("gl.locale", "zh"); } catch {}
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (type === "webgl2" && window.__probeFailViewInit) {
        window.__probeViewInitCalls = (window.__probeViewInitCalls ?? 0) + 1;
        if (window.__probeViewInitCalls > 1) throw new Error("probe-async-view-init");
      }
      if (attrs && typeof attrs === "object") { const { powerPreference, ...rest } = attrs; return orig.call(this, type, rest); }
      return orig.call(this, type, attrs);
    };
  })()`,
});

let failed = 0;
const gate = (name, ok, detail) => {
  console.log(`${ok ? "GATE PASS" : "GATE FAIL"} ${name}: ${detail}`);
  if (!ok) failed = 1;
};

const waitFor = async (expression, timeoutMs) => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const v = await evaluate(expression).catch(() => null);
    if (v === true) return true;
    if (Date.now() > deadline) return false;
    await sleep(150);
  }
};

const dialogOpen = `!!document.querySelector(".sf-dialog--error")`;
const dialogTitleOk = `(() => { const e = document.querySelector(".sf-dialog--error .sf-dialog__title"); return !!e && e.textContent.trim() === "出了点状况"; })()`;
const paused = `!!(window.__port && window.__port.loop && window.__port.loop.paused)`;

const clickCenter = async (selector) => {
  const r = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()`);
  if (!r) return false;
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x, y: r.y, button: "left", buttons: 1, clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x, y: r.y, button: "left", buttons: 0, clickCount: 1 });
  return true;
};

await send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html?quality=${quality}&skipmenu=1&seed=42` });
if (!(await waitFor(`window.__port && window.__port.phase === "match"`, 420000))) {
  console.error("GATE FAIL boot: never reached match phase");
  cleanup();
  process.exit(1);
}

await evaluate(`setTimeout(() => { throw new Error("probe-error") }, 0)`);
gate("(1a) thrown error opens dialog titled 出了点状况",
  await waitFor(dialogTitleOk, 10000), "title element check: " + dialogTitleOk);
gate("(1b) __port.errors received the entry",
  await waitFor(`window.__port.errors.some(e => e.includes("probe-error"))`, 5000),
  `errors=${JSON.stringify(await evaluate("window.__port.errors"))}`);
gate("(1c) game paused while the dialog is open",
  await waitFor(paused, 5000), "loop.paused === true");
gate("(1d) thrown error detail is visible",
  await evaluate(`[...document.querySelectorAll(".sf-dialog--error .sf-err-detail")].some(e => e.textContent.includes("probe-error"))`),
  "visible .sf-err-detail contains probe-error");

const clickedResume = await clickCenter('.sf-dialog--error [data-err-btn="resume"]');
gate("(2a) 继续游戏 button present and clicked", clickedResume, "CDP click on [data-err-btn=resume]");
gate("(2b) dialog closed after 继续游戏",
  await waitFor(`!document.querySelector(".sf-dialog--error")`, 5000), "no .sf-dialog--error in DOM");
gate("(2c) pause cleared, still in match",
  (await waitFor(`window.__port.loop && !window.__port.loop.paused`, 5000)) &&
  (await evaluate("window.__port.phase")) === "match",
  `paused=${await evaluate(paused)} phase=${await evaluate("window.__port.phase")}`);

await evaluate(`setTimeout(() => { Promise.reject(new Error("probe-reject")) }, 0)`);
gate("(3a) unhandled rejection reopens the dialog",
  await waitFor(dialogTitleOk, 10000), "title element check again");
gate("(3b) __port.errors received the rejection",
  await waitFor(`window.__port.errors.some(e => e.includes("probe-reject"))`, 5000),
  `errors=${JSON.stringify(await evaluate("window.__port.errors"))}`);
gate("(3c) game paused again",
  await waitFor(paused, 5000), "loop.paused === true");
gate("(3d) rejection detail is visible",
  await evaluate(`[...document.querySelectorAll(".sf-dialog--error .sf-err-detail")].some(e => e.textContent.includes("probe-reject"))`),
  "visible .sf-err-detail contains probe-reject");

// Fatal path: crash the render loop while the dialog is open. frame runs even
// when paused, so the loop's error hook fires, the detail appends, and the
// resume button must disappear (restart is then the only way out).
await evaluate(`window.__port.loop.hooks.frame = () => { throw new Error("probe-fatal") }`);
gate("(3e) fatal loop crash appends detail and hides 继续游戏",
  (await waitFor(`!!document.querySelector('.sf-dialog--error [data-err-btn="restart"]') && !document.querySelector('.sf-dialog--error [data-err-btn="resume"]')`, 5000)) &&
  (await waitFor(`window.__port.errors.some(e => e.includes("probe-fatal"))`, 5000)) &&
  (await evaluate(`!window.__port.loop.running`)),
  `errors=${JSON.stringify(await evaluate("window.__port.errors"))}`);
gate("(3f) fatal detail is visible after appending",
  await evaluate(`[...document.querySelectorAll(".sf-dialog--error .sf-err-detail")].some(e => e.textContent.includes("probe-fatal"))`),
  "visible .sf-err-detail contains probe-fatal");

const clickedRestart = await clickCenter('.sf-dialog--error [data-err-btn="restart"]');
gate("(4a) 重新开始 button present and clicked", clickedRestart, "CDP click on [data-err-btn=restart]");
gate("(4b) dialog closed after 重新开始",
  await waitFor(`!document.querySelector(".sf-dialog--error")`, 5000), "no .sf-dialog--error in DOM");
gate("(4c) app returned to the title screen",
  await waitFor(`window.__port.phase === "menu" && window.__port.session == null`, 30000),
  `phase=${await evaluate("window.__port.phase")}`);

await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__probeFailViewInit = true` });
await send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html?quality=${quality}&skipmenu=1&seed=42` });
gate("(5a) async view-init failure opens the fatal error dialog with detail",
  await waitFor(`(() => ${dialogTitleOk} && [...document.querySelectorAll(".sf-dialog--error .sf-err-detail")].some(e => e.textContent.includes("probe-async-view-init")))()`, 60000),
  `phase=${await evaluate("window.__port && window.__port.phase")} dialog=${await evaluate(dialogOpen)} title=${JSON.stringify(await evaluate("document.querySelector('.sf-dialog--error .sf-dialog__title')?.textContent ?? null"))} details=${JSON.stringify(await evaluate("[...document.querySelectorAll('.sf-dialog--error .sf-err-detail')].map(e => e.textContent)"))} condition=${await evaluate(`(() => ${dialogTitleOk} && [...document.querySelectorAll(".sf-dialog--error .sf-err-detail")].some(e => e.textContent.includes("probe-async-view-init")))()`)})`);
gate("(5b) async view-init failure is logged and restart-only",
  (await evaluate(`window.__port.errors.some(e => e.includes("probe-async-view-init"))`)) &&
  (await evaluate(`!!document.querySelector('.sf-dialog--error [data-err-btn="restart"]') && !document.querySelector('.sf-dialog--error [data-err-btn="resume"]')`)),
  `errors=${JSON.stringify(await evaluate("window.__port.errors"))}`);
const clickedAsyncRestart = await clickCenter('.sf-dialog--error [data-err-btn="restart"]');
gate("(5c) restart recovers from async view-init failure",
  clickedAsyncRestart && (await waitFor(`window.__port.phase === "menu" && window.__port.session == null`, 30000)),
  `phase=${await evaluate("window.__port && window.__port.phase")}`);

console.log(failed ? "RESULT: FAIL" : "RESULT: PASS (error dialog gate)");
cleanup();
process.exit(failed);
