#!/usr/bin/env node
/**
 * Boot-failure gate (parity: initfail-reload / webgl-unsupported-recheck).
 * Boots dist/ headless with locale=zh, sabotaging the boot path via
 * Page.addScriptToEvaluateOnNewDocument BEFORE navigation, then drives the
 * dialogs through REAL CDP clicks (browser hit-testing, not dispatchEvent):
 *   Case A (init fail): document.addEventListener("visibilitychange") throws.
 *     The audio director's constructor (last statement of boot()'s init try)
 *     is the only visibilitychange registration in the boot path — settings
 *     init cannot throw (its storage helpers try/catch everything), so the
 *     throw deterministically lands inside the moved try block.
 *     (A1) page dialog titled 启动失败, error detail shown, 重新载入 button
 *     (A2) __port never exposed (the loop never starts)
 *     (A3) clicking 重新载入 reloads: marker wiped, dialog back on the new document
 *   Case B (no WebGL2): canvas.getContext("webgl2") returns null while a
 *     page-context flag is active. The tool clears the flag before the
 *     recheck click — modeling the user fixing their browser in place, the
 *     original's recheck path (same document, no reload).
 *     (B1) phase "unsupported"; dialog 无法启动英雄崛起 with the 3-item list + 重新检测
 *     (B2) after release + 重新检测: dialog closed, app boots to the title (menu)
 *
 * Usage: node tools/boot-fail-probe.mjs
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

const CDP = 9950 + Math.floor(Math.random() * 150);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "boot-fail-"));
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
const consoleErrors = [];
ws.addEventListener("message", (ev) => {
  try {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
      consoleErrors.push(m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    }
  } catch {}
});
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

const clickCenter = async (selector) => {
  const r = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()`);
  if (!r) return false;
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x, y: r.y, button: "left", buttons: 1, clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x, y: r.y, button: "left", buttons: 0, clickCount: 1 });
  return true;
};

const bootTitle = `(() => { const e = document.querySelector(".sf-dialog--boot .sf-dialog__title"); return e ? e.textContent.trim() : null; })()`;
const pageUrl = `http://127.0.0.1:${port}/index.html?quality=low`;

/* ---------------- Case A: init fail -> 启动失败 page ---------------- */

const scriptA = await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    try { localStorage.setItem("gl.locale", "zh"); } catch {}
    const orig = Document.prototype.addEventListener;
    Document.prototype.addEventListener = function (type) {
      if (type === "visibilitychange") throw new Error("probe-no-visibility-listener");
      return orig.apply(this, arguments);
    };
  })()`,
});

await send("Page.navigate", { url: pageUrl });

gate("(A1) init throw shows the 启动失败 page with detail + 重新载入",
  await waitFor(`(() => { const btn = document.querySelector('.sf-dialog--boot [data-boot-btn="reload"]'); const pre = document.querySelector(".sf-dialog--boot .sf-err-detail"); return ${bootTitle} === "启动失败" && !!btn && btn.textContent.trim() === "重新载入" && !!pre && pre.textContent.includes("probe-no-visibility-listener"); })()`, 30000),
  `title=${JSON.stringify(await evaluate(bootTitle).catch(() => null))}`);
gate("(A2) __port never exposed — the loop never started",
  (await waitFor(`window.__portReady === true && typeof window.__port === "undefined"`, 10000)) &&
  (await evaluate("typeof window.__port")) === "undefined",
  `typeof __port=${await evaluate("typeof window.__port")} __portReady=${await evaluate("window.__portReady === true")}`);
gate("(A3a) the init failure reached console.error",
  consoleErrors.some((e) => e.includes("init failed") && e.includes("probe-no-visibility-listener")),
  `console errors=${JSON.stringify(consoleErrors.slice(0, 3))}`);

await evaluate(`window.__probeReloadMarker = 1`);
const clickedReload = await clickCenter('.sf-dialog--boot [data-boot-btn="reload"]');
gate("(A3b) clicking 重新载入 reloads the page",
  clickedReload &&
  (await waitFor(`typeof window.__probeReloadMarker === "undefined"`, 15000)) &&
  (await waitFor(`(function(){ return ${bootTitle} === "启动失败" })()`, 15000)),
  "marker wiped on the new document and the fail page is back");

// send() resolves with the whole CDP message; the script handle lives at
// .result.identifier. Sending .identifier fails deserialization and the
// removal silently no-ops (the sabotage then re-runs on every navigation).
await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: scriptA.result.identifier });
consoleErrors.length = 0;

/* ---------------- Case B: no WebGL2 -> unsupported page ---------------- */

const scriptB = await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    try { localStorage.setItem("gl.locale", "zh"); } catch {}
    window.__probeNoWebgl2 = { active: true };
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type) {
      if (type === "webgl2" && window.__probeNoWebgl2.active) return null;
      return orig.apply(this, arguments);
    };
  })()`,
});

await send("Page.navigate", { url: pageUrl });

const expectedList = JSON.stringify([
  "把浏览器更新到最新版本(Chrome、Edge、Safari 15 以上、Firefox 均可)",
  "在浏览器设置里开启「硬件加速」后重启浏览器",
  "关闭省电模式，或换一台设备再试",
]);
gate("(B1) no WebGL2 → phase unsupported, 无法启动英雄崛起 page with the 3-item list + 重新检测",
  (await waitFor(`window.__port && window.__port.phase === "unsupported"`, 30000)) &&
  (await waitFor(`(function(){ return ${bootTitle} === "无法启动英雄崛起" })()`, 10000)) &&
  (await evaluate(`(() => { const items = JSON.stringify(Array.from(document.querySelectorAll(".sf-dialog--boot .sf-boot-list li")).map(li => li.textContent.trim())); const btn = document.querySelector('.sf-dialog--boot [data-boot-btn="recheck"]'); return items === ${JSON.stringify(expectedList)} && !!btn && btn.textContent.trim() === "重新检测"; })()`)),
  `phase=${await evaluate("window.__port && window.__port.phase").catch(() => null)} title=${JSON.stringify(await evaluate(bootTitle).catch(() => null))}`);

await evaluate(`window.__probeNoWebgl2.active = false`);
const clickedRecheck = await clickCenter('.sf-dialog--boot [data-boot-btn="recheck"]');
gate("(B2) released probe + 重新检测 boots the app to the title",
  clickedRecheck &&
  (await waitFor(`!document.querySelector(".sf-dialog--boot")`, 10000)) &&
  (await waitFor(`window.__port && window.__port.phase === "menu"`, 60000)),
  `phase=${await evaluate("window.__port && window.__port.phase").catch(() => null)} dialogOpen=${await evaluate("!!document.querySelector('.sf-dialog--boot')")}`);

await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: scriptB.result.identifier });

console.log(failed ? "RESULT: FAIL" : "RESULT: PASS (boot-fail gate)");
cleanup();
process.exit(failed);
