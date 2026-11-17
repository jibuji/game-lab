#!/usr/bin/env node
/**
 * Resize-wiring gate (interaction gap resize-rebuild + tab-visible-clock).
 * Boots dist/ headless into a match, then resizes the viewport via CDP
 * Emulation.setDeviceMetricsOverride (a real window resize, not dispatchEvent)
 * and asserts the match renderer follows:
 *   (1) boot to phase "match"
 *   (2) override 1400x900 -> 1000x700: canvas backing store === new CSS size
 *       x dpr, engine viewport matches, frames kept rendering (the flag was
 *       consumed and a fresh render happened at the new size)
 *   (3) clear the override: viewport and backing store resize back
 *   (4) visibilitychange resets the loop clock, observable as a frame with
 *       dt === 0 right after the dispatch (steady-state dt > 0)
 *   (5) match still healthy afterwards
 *   (6) resize consumed during async view rebuild reaches the replacement view
 *
 * Usage: node tools/resize-probe.mjs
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

const CDP = 10250 + Math.floor(Math.random() * 150);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "resize-probe-"));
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
const consoleErrors = [];
ws.addEventListener("message", (ev) => {
  try {
    const m = JSON.parse(ev.data);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
      consoleErrors.push(m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    }
  } catch {}
});
const send = createCdpRequest(ws);
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
await send("Page.enable");
await send("Runtime.enable");
// Same shim as the other match-booting probes: under headless swiftshader a
// getContext carrying powerPreference fails on this machine, and the page
// only strips it when it knows it is headless (?headless / webdriver).
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => true });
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

const clickCenter = async (selector) => {
  const r = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()`);
  if (!r) return false;
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x, y: r.y, button: "left", buttons: 1, clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x, y: r.y, button: "left", buttons: 0, clickCount: 1 });
  return true;
};

const loseContext = `(() => {
  const c = document.querySelector(".sf-stage canvas");
  const gl = c && c.getContext("webgl2");
  const ext = gl && gl.getExtension("WEBGL_lose_context");
  if (!ext) throw new Error("stage canvas has no loss extension");
  ext.loseContext();
})()`;

const snapshot = `(() => {
  const c = document.querySelector(".sf-stage canvas");
  const vp = window.__port.renderer.viewport;
  const r = c.getBoundingClientRect();
  return { canvasW: c.width, canvasH: c.height, cssW: Math.round(r.width), cssH: Math.round(r.height),
           vpW: vp.width, vpH: vp.height, dpr: vp.dpr,
           frames: window.__port.loop.frames, renderFrames: window.__port.view.frame.frame,
           engineFrames: window.__port.renderer.frame,
           drawCalls: window.__port.stats.drawCalls, innerW: window.innerWidth, innerH: window.innerHeight };
})()`;

await send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html?quality=low&skipmenu=1&seed=42` });
if (!(await waitFor(`window.__port && window.__port.phase === "match"`, 420000))) {
  die("boot", "never reached match phase");
}
gate("(1) boot to match phase", true, "phase === match");

const base = await evaluate(snapshot);
gate("(1a) baseline viewport covers the window content area",
  base.vpW === base.innerW && base.vpH === base.innerH && base.canvasW === Math.round(base.vpW * base.dpr) &&
  Math.abs(base.innerW - 1400) <= 20 && Math.abs(base.innerH - 900) <= 100,
  JSON.stringify(base));

/* ---------------- (2) override to 1000x700 ---------------- */
const frames0 = await evaluate(`window.__port.loop.frames`);
await send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 700, deviceScaleFactor: 1, mobile: false });
await waitFor(`(() => { const vp = window.__port.renderer && window.__port.renderer.viewport; return !!vp && vp.width === 1000 && vp.height === 700; })()`, 15000);
const resized = await evaluate(snapshot);
const renderedAfterResize = await waitFor(`window.__port.view.frame.frame > ${resized.renderFrames} && window.__port.renderer.frame > ${resized.engineFrames}`, 15000);
const small = await evaluate(snapshot);
gate("(2a) viewport followed the resize to 1000x700",
  small.vpW === 1000 && small.vpH === 700 && small.innerW === 1000,
  JSON.stringify(small));
gate("(2b) canvas backing store === new CSS size x dpr",
  small.canvasW === Math.round(small.vpW * small.dpr) && small.canvasH === Math.round(small.vpH * small.dpr) &&
  small.cssW === 1000 && small.cssH === 700 && small.canvasW !== base.canvasW,
  `backing ${small.canvasW}x${small.canvasH} = ${Math.round(small.vpW * small.dpr)}x${Math.round(small.vpH * small.dpr)}, css ${small.cssW}x${small.cssH}, dpr ${small.dpr}`);
gate("(2c) the resize re-rendered (frames advanced, draw calls live)",
  small.frames > frames0 && renderedAfterResize &&
  small.renderFrames > resized.renderFrames && small.engineFrames > resized.engineFrames && small.drawCalls > 0,
  `loop.frames ${frames0} -> ${small.frames}, renderFrames ${resized.renderFrames} -> ${small.renderFrames}, engineFrames ${resized.engineFrames} -> ${small.engineFrames}, drawCalls ${small.drawCalls}`);

/* ---------------- (3) clear the override ---------------- */
await send("Emulation.clearDeviceMetricsOverride");
await waitFor(`(() => { const vp = window.__port.renderer && window.__port.renderer.viewport; return !!vp && vp.width === ${base.vpW} && vp.height === ${base.vpH}; })()`, 15000);
await sleep(400);
const back = await evaluate(snapshot);
gate("(3) removing the override resized back to the original window",
  back.vpW === base.vpW && back.vpH === base.vpH && back.canvasW === Math.round(back.vpW * back.dpr) && back.canvasW === base.canvasW,
  JSON.stringify(back));

/* ---------------- (4) visibilitychange resets the loop clock ---------------- */
const vis = await evaluate(`(async () => {
  const loop = window.__port.loop;
  const dtBefore = loop.info.dt;
  const framesBefore = loop.frames;
  document.dispatchEvent(new Event("visibilitychange"));
  let resetSeen = false;
  const t0 = performance.now();
  while (!resetSeen && performance.now() - t0 < 5000) {
    await new Promise((r) => requestAnimationFrame(r));
    if (loop.frames > framesBefore && loop.info.dt === 0) resetSeen = true;
  }
  return { dtBefore, resetSeen, framesAdvanced: loop.frames > framesBefore };
})()`);
gate("(4) visibilitychange reset the loop clock (next frame dt === 0)",
  vis.resetSeen && vis.framesAdvanced && vis.dtBefore > 0,
  JSON.stringify(vis));

const health = await evaluate(`(() => ({ phase: window.__port.phase, running: window.__port.loop.running, errors: window.__port.errors.length }))()`);
gate("(5) match still healthy after the resize cycle",
  health.phase === "match" && health.running === true && health.errors === 0,
  JSON.stringify(health) + (consoleErrors.length ? ` consoleErrors=${JSON.stringify(consoleErrors.slice(0, 3))}` : " (no console errors)"));

await send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html?quality=low&skipmenu=1&seed=42&only=terrain` });
if (!(await waitFor(`window.__port && window.__port.phase === "match"`, 420000))) die("rebuild boot", "never reached match phase");
await evaluate(loseContext);
if (!(await waitFor(`!!document.querySelector(".sf-dialog--context")`, 15000))) die("rebuild loss", "context dialog did not open");
await evaluate(`(() => { window.__resizeRebuild = { view: window.__port.view, canvas: document.querySelector(".sf-stage canvas") }; return true; })()`);
if (!(await clickCenter('.sf-dialog--context [data-ctx-btn="recover"]'))) die("rebuild recover", "recover button was not clicked");
const rebuildCanvas = await waitFor(`(() => { const c = document.querySelector(".sf-stage canvas"); return !!c && c !== window.__resizeRebuild.canvas; })()`, 15000);
if (!rebuildCanvas) die("rebuild canvas", "replacement canvas never appeared");
const rebuildFrames0 = await evaluate(`window.__port.loop.frames`);
await send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 700, deviceScaleFactor: 1, mobile: false });
const consumed = await waitFor(`window.__port.loop.frames >= ${rebuildFrames0 + 2} && window.__port.view === window.__resizeRebuild.view`, 15000);
gate("(6a) resize is consumed while the rebuild has no installed view", consumed, `loop.frames ${rebuildFrames0} -> ${await evaluate("window.__port.loop.frames")}`);
if (!consumed) {
  console.log("RESULT: FAIL");
  cleanup();
  process.exit(1);
}
const rebuilt = await waitFor(`window.__port.view !== window.__resizeRebuild.view && !window.__port.loop.paused`, 240000);
gate("(6b) replacement view installs after the consumed resize", rebuilt, `paused=${await evaluate("window.__port.loop.paused")}`);
const resizedRebuild = await waitFor(`window.__port.renderer.viewport.width === 1000 && window.__port.renderer.viewport.height === 700`, 15000);
const rebuildSmall = await evaluate(snapshot);
gate("(6c) consumed resize reaches the replacement viewport", resizedRebuild, JSON.stringify(rebuildSmall));
gate("(6d) replacement backing store matches the consumed resize and DPR",
  rebuildSmall.canvasW === Math.round(rebuildSmall.vpW * rebuildSmall.dpr) && rebuildSmall.canvasH === Math.round(rebuildSmall.vpH * rebuildSmall.dpr) &&
  rebuildSmall.cssW === 1000 && rebuildSmall.cssH === 700,
  JSON.stringify(rebuildSmall));

console.log(failed ? "RESULT: FAIL" : "RESULT: PASS (resize gate)");
cleanup();
process.exit(failed);
