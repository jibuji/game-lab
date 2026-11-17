#!/usr/bin/env node
/**
 * WebGL context-loss dialog gate (interaction gaps contextlost-recover /
 * contextlost-quit). Boots dist/ headless with locale=zh, then forces REAL
 * context losses via WEBGL_lose_context and drives the dialog through REAL
 * CDP clicks (browser hit-testing, not dispatchEvent):
 *   (1) loseContext with settings open -> recovery dialog keeps focus, loop paused
 *   (2) restoreContext -> webglcontextrestored closes the dialog, pause
 *       cleared, still in match phase (the auto-restore path)
 *   (3) loseContext again + CDP click 恢复画面 -> old view disposed,
 *       __port.renderer is a NEW object, frames render again, pause cleared
 *   (4) loseContext during async rebuild -> recovery retained, settings restored
 *   (5) final loss + CDP click 返回主菜单 -> back to title
 *
 * Usage: node tools/context-loss-probe.mjs [--quality low]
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
const runtimeErrors = [];
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.exceptionThrown") runtimeErrors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text ?? "exception");
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") runtimeErrors.push(m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
});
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

const dialogOpen = `!!document.querySelector(".sf-dialog-scrim:not(.is-leaving) .sf-dialog--context")`;
const dialogTitleOk = `(() => { const e = document.querySelector(".sf-dialog-scrim:not(.is-leaving) .sf-dialog--context .sf-dialog__title"); return !!e && e.textContent.trim() === "画面已中断"; })()`;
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

await send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html?quality=${quality}&skipmenu=1&seed=42&topview=1` });
if (!(await waitFor(`window.__port && window.__port.phase === "match"`, 420000))) {
  die("boot", "never reached match phase");
}

await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
if (!(await waitFor(`!!document.querySelector(".sf-dialog--settings")`, 10000))) die("settings", "settings dialog did not open");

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
await sleep(500);
const stackedFocus = await evaluate(`(() => ({
  context: !!document.activeElement?.closest?.(".sf-dialog--context"),
  settings: !!document.activeElement?.closest?.(".sf-dialog--settings"),
}))()`);
gate("(1c) stacked settings and context dialogs keep recovery focus without recursion",
  stackedFocus.context && !runtimeErrors.some((e) => /Maximum call stack|too much recursion/i.test(e)),
  `focus=${JSON.stringify(stackedFocus)} runtimeErrors=${JSON.stringify(runtimeErrors)}`);
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
if (!(await waitFor(`!document.querySelector(".sf-dialog--settings") && !!document.querySelector(".sf-dialog--context")`, 5000))) {
  die("stacked dialogs", "settings did not close while context recovery stayed open");
}
runtimeErrors.length = 0;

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
await evaluate(`(() => { window.__probeOld = { view: window.__port.view, renderer: window.__port.renderer }; return true; })()`);
const clickedRecover = await clickCenter('.sf-dialog--context [data-ctx-btn="recover"]');
gate("(3a) 恢复画面 button present and clicked", clickedRecover, "CDP click on [data-ctx-btn=recover]");
gate("(3b) dialog closed after 恢复画面",
  await waitFor(`!document.querySelector(".sf-dialog--context")`, 5000), "no .sf-dialog--context in DOM");
gate("(3c) old view disposed, renderer is a NEW object",
  await waitFor(`(() => { const o = window.__probeOld; const v = window.__port.view; return !!o && !!v && v !== o.view && v.isDisposed() === false && o.view.isDisposed() === true && window.__port.renderer !== o.renderer && !!window.__port.renderer; })()`, 240000),
  `view swapped, old isDisposed()=true, __port.renderer identity changed`);
const frames0 = await evaluate(`window.__port.view.frame.frame`).catch(() => -1);
const advanced = await waitFor(`window.__port.view.frame.frame > ${frames0}`, 15000);
const frames1 = await evaluate(`window.__port.view.frame.frame`).catch(() => -1);
gate("(3d) frames render after the rebuild",
  frames0 >= 0 && advanced && frames1 > frames0, `view.frame.frame ${frames0} -> ${frames1}`);
gate("(3e) pause cleared after rebuild, still in match",
  (await waitFor(`window.__port.loop && !window.__port.loop.paused`, 10000)) &&
  (await evaluate("window.__port.phase")) === "match",
  `paused=${await evaluate(paused)} phase=${await evaluate("window.__port.phase")}`);

await evaluate(`window.__port.updateSettings({ cameraShake: false })`);
await evaluate(loseContext);
if (!(await waitFor(dialogTitleOk, 15000))) die("(4) loseContext", "context dialog did not open before rebuild-loss case");
await evaluate(`(() => { window.__probeRebuild = { view: window.__port.view, canvas: document.querySelector(".sf-stage canvas") }; return true; })()`);
if (!(await clickCenter('.sf-dialog--context [data-ctx-btn="recover"]'))) die("(4) recover", "recover button was not clicked");
const replacementCanvas = await waitFor(`(() => { const c = document.querySelector(".sf-stage canvas"); return !!c && c !== window.__probeRebuild.canvas; })()`, 15000);
if (!replacementCanvas) die("(4) rebuild", "replacement canvas never appeared");
await evaluate(`(() => {
  const c = document.querySelector(".sf-stage canvas");
  const gl = c.getContext("webgl2");
  const ext = gl && gl.getExtension("WEBGL_lose_context");
  if (!ext) throw new Error("replacement canvas has no loss extension");
  window.__rebuildLossExt = ext;
  ext.loseContext();
})()`);
const rebuildLossDialog = await waitFor(dialogTitleOk, 240000);
gate("(4a) a second loss during async rebuild keeps a recovery dialog",
  rebuildLossDialog, `dialog=${await evaluate(dialogOpen)}`);
if (!rebuildLossDialog) {
  console.log("RESULT: FAIL");
  cleanup();
  process.exit(1);
}
gate("(4b) context pause is held after a second loss during rebuild",
  await evaluate(paused), `paused=${await evaluate(paused)}`);
try {
  await evaluate(`window.__rebuildLossExt.restoreContext()`);
} catch (err) {
  die("(4c) restoreContext", String(err));
}
gate("(4c) restoring the replacement context closes the dialog and resumes",
  (await waitFor(`!document.querySelector(".sf-dialog--context")`, 15000)) &&
  (await waitFor(`window.__port.loop && !window.__port.loop.paused`, 5000)),
  `paused=${await evaluate(paused)} phase=${await evaluate("window.__port.phase")}`);
gate("(4d) restored candidate keeps top-view and camera-shake settings",
  await evaluate(`window.__port.view.rig.isTopView === true && window.__port.view.rig.shakeEnabled === false`),
  `topView=${await evaluate("window.__port.view.rig.isTopView")} shake=${await evaluate("window.__port.view.rig.shakeEnabled")}`);

// (5) final loss (new canvas) -> 返回主菜单
try {
  await evaluate(loseContext);
} catch (err) {
  die("(4) loseContext", String(err));
}
if (!(await waitFor(dialogTitleOk, 15000))) die("(5a)", "context dialog did not open on the rebuilt canvas");
const clickedQuit = await clickCenter('.sf-dialog--context [data-ctx-btn="quit"]');
gate("(5a) 返回主菜单 button present and clicked", clickedQuit, "CDP click on [data-ctx-btn=quit]");
gate("(5b) app returned to the title screen",
  await waitFor(`window.__port.phase === "menu" && !document.querySelector(".sf-dialog--context")`, 30000),
  `phase=${await evaluate("window.__port.phase")}`);

console.log(failed ? "RESULT: FAIL" : "RESULT: PASS (context-loss dialog gate)");
cleanup();
process.exit(failed);
