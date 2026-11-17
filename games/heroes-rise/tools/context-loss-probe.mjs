#!/usr/bin/env node
/**
 * WebGL context-loss dialog gate (interaction gaps contextlost-recover /
 * contextlost-quit). Boots dist/ headless with locale=zh, then forces REAL
 * context losses via WEBGL_lose_context and drives the dialog through REAL
 * CDP clicks (browser hit-testing, not dispatchEvent):
 *   (1) loseContext  -> dialog opens titled 画面已中断, loop paused
 *   (2) restoreContext -> webglcontextrestored closes the dialog, pause
 *       cleared, still in match phase (the auto-restore path)
 *   (3) loseContext again + CDP click 恢复画面 -> old view disposed,
 *       __port.renderer is a NEW object, frames render again, pause cleared
 *   (4) loseContext a third time + CDP click 返回主菜单 -> back to title
 *
 * Usage: node tools/context-loss-probe.mjs [--quality low]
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
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "context-loss-"));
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
const die = (name, detail) => {
  console.error(`GATE FAIL ${name}: ${detail}`);
  console.error("RESULT: FAIL");
  cleanup();
  process.exit(1);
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

const dialogOpen = `!!document.querySelector(".sf-dialog--context")`;
const dialogTitleOk = `(() => { const e = document.querySelector(".sf-dialog--context .sf-dialog__title"); return !!e && e.textContent.trim() === "画面已中断"; })()`;
const paused = `!!(window.__port && window.__port.loop && window.__port.loop.paused)`;
// A real loss on the live stage canvas. Each call re-queries the canvas: the
// rebuild replaces it, so a cached element would target the dead one.
const loseContext = `(() => {
  const c = document.querySelector(".sf-stage canvas");
  if (!c) throw new Error("no .sf-stage canvas found");
  const kind = c.getContext("webgl2") ? "webgl2" : "webgl";
  const gl = c.getContext(kind);
  if (!gl) throw new Error("stage canvas has no " + kind + " context");
  const ext = gl.getExtension("WEBGL_lose_context");
  if (!ext) throw new Error("WEBGL_lose_context returned null on " + kind + " (swiftshader refused)");
  window.__loseExt = ext;
  ext.loseContext();
  return kind;
})()`;

const clickCenter = async (selector) => {
  const r = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()`);
  if (!r) return false;
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x, y: r.y, button: "left", buttons: 1, clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x, y: r.y, button: "left", buttons: 0, clickCount: 1 });
  return true;
};

await send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html?quality=${quality}&skipmenu=1&seed=42` });
if (!(await waitFor(`window.__port && window.__port.phase === "match"`, 420000))) {
  die("boot", "never reached match phase");
}

// (1) context lost -> dialog + pause
let lostKind;
try {
  lostKind = await evaluate(loseContext);
} catch (err) {
  die("(1) loseContext", String(err));
}
gate("(1a) loseContext forced a real loss",
  await waitFor(dialogTitleOk, 15000), `WEBGL_lose_context on ${lostKind}, title === 画面已中断`);
gate("(1b) game paused while the dialog is open",
  await waitFor(paused, 5000), "loop.paused === true");

// (2) restore -> auto-close, resume, still in match
try {
  await evaluate(`window.__loseExt.restoreContext()`);
} catch (err) {
  die("(2) restoreContext", String(err));
}
gate("(2a) webglcontextrestored closed the dialog",
  await waitFor(`!document.querySelector(".sf-dialog--context")`, 15000), "no .sf-dialog--context in DOM");
gate("(2b) pause cleared, still in match",
  (await waitFor(`window.__port.loop && !window.__port.loop.paused`, 5000)) &&
  (await evaluate("window.__port.phase")) === "match",
  `paused=${await evaluate(paused)} phase=${await evaluate("window.__port.phase")}`);

// (3) second loss -> 恢复画面 rebuilds the view
try {
  await evaluate(loseContext);
} catch (err) {
  die("(3) loseContext", String(err));
}
if (!(await waitFor(dialogTitleOk, 15000))) die("(3a)", "context dialog did not reopen after the second loss");
await evaluate(`window.__probeOld = { view: window.__port.view, renderer: window.__port.renderer }`);
const clickedRecover = await clickCenter('.sf-dialog--context [data-ctx-btn="recover"]');
gate("(3a) 恢复画面 button present and clicked", clickedRecover, "CDP click on [data-ctx-btn=recover]");
gate("(3b) dialog closed after 恢复画面",
  await waitFor(`!document.querySelector(".sf-dialog--context")`, 5000), "no .sf-dialog--context in DOM");
gate("(3c) old view disposed, renderer is a NEW object",
  await waitFor(`(() => { const o = window.__probeOld; const v = window.__port.view; return !!o && !!v && v !== o.view && v.isDisposed() === false && o.view.isDisposed() === true && window.__port.renderer !== o.renderer && !!window.__port.renderer; })()`, 240000),
  `view swapped, old isDisposed()=true, __port.renderer identity changed`);
const frames0 = await evaluate(`window.__port.view.frame.frame`).catch(() => -1);
await sleep(800);
const frames1 = await evaluate(`window.__port.view.frame.frame`).catch(() => -1);
gate("(3d) frames render after the rebuild",
  frames0 >= 0 && frames1 > frames0, `view.frame.frame ${frames0} -> ${frames1}`);
gate("(3e) pause cleared after rebuild, still in match",
  (await waitFor(`window.__port.loop && !window.__port.loop.paused`, 10000)) &&
  (await evaluate("window.__port.phase")) === "match",
  `paused=${await evaluate(paused)} phase=${await evaluate("window.__port.phase")}`);

// (4) third loss (new canvas) -> 返回主菜单
try {
  await evaluate(loseContext);
} catch (err) {
  die("(4) loseContext", String(err));
}
if (!(await waitFor(dialogTitleOk, 15000))) die("(4a)", "context dialog did not open on the rebuilt canvas");
const clickedQuit = await clickCenter('.sf-dialog--context [data-ctx-btn="quit"]');
gate("(4a) 返回主菜单 button present and clicked", clickedQuit, "CDP click on [data-ctx-btn=quit]");
gate("(4b) app returned to the title screen",
  await waitFor(`window.__port.phase === "menu" && !document.querySelector(".sf-dialog--context")`, 30000),
  `phase=${await evaluate("window.__port.phase")}`);

console.log(failed ? "RESULT: FAIL" : "RESULT: PASS (context-loss dialog gate)");
cleanup();
process.exit(failed);
