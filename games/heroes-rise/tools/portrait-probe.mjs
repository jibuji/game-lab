#!/usr/bin/env node
/**
 * Portrait-generation cost probe (hillclimb H2): real-GPU headless chrome,
 * boot to the TITLE screen (no skipmenu), click 开始对战, then measure:
 *   t_select   — title click → first .sf-hcard mounted (select screen up)
 *   t_firstImg — click → first real dataURL portrait <img> in a card
 *   t_allFive  — click → all 5 hero portraits cached (__port.portraitStats)
 *   longtasks  — PerformanceObserver longtask durations during the window
 * If t_allFive is small and off every measured boot axis, the H2 "renderer
 * churn" hypothesis is dead on cost grounds — portraits render one per idle
 * callback on a SHARED renderer (dh), cached in j1, context released once
 * by z8() after the last portrait.
 *
 * Usage: node tools/portrait-probe.mjs [--quality high]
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
const quality = args.quality ?? "high";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(GAME, "dist", rel === "/" ? "index.html" : rel);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(file);
    res.writeHead(200, { "Content-Type": ext === ".html" ? "text/html; charset=utf-8" : ext === ".js" ? "text/javascript" : ext === ".css" ? "text/css" : "application/octet-stream" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const PORT = 9800 + Math.floor(Math.random() * 150);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "pprobe-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + PORT,
  ...(process.env.SWIFTSHADER ? ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] : []),
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1400,900", "about:blank",
], { stdio: "ignore" });
const cleanup = () => { try { chrome.kill(); } catch {} try { fs.rmSync(udd, { recursive: true, force: true }); } catch {} server.close(); };
process.on("exit", cleanup);

for (let i = 0; i < 60; i++) {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); if (r.ok) break; } catch {}
  await sleep(250);
}
const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let mid = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
const send = (method, params = {}) => new Promise((res) => {
  const id = ++mid; pending.set(id, res); ws.send(JSON.stringify({ id, method, params }));
});
await send("Page.enable");
await send("Runtime.enable");
// headless WebGL: strip powerPreference (test-env patch only, per AGENTS.md)
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => { const o = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, a) {
      if (a && typeof a === "object") { const { powerPreference, ...rest } = a; return o.call(this, t, rest); }
      return o.call(this, t, a); }; })()`,
});
const poll = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true }).catch(() => null);
  return r?.result?.result?.value;
};

await send("Page.navigate", { url: `http://127.0.0.1:${port}/?seed=42&quality=${quality}` });

// wait for the title screen (not just __portReady — the menu host mounts async)
const deadline0 = Date.now() + 90000;
while (!(await poll(`!!document.querySelector(".sf-menu-root .sf-home")`))) {
  if (Date.now() > deadline0) { console.log("ERROR: title never mounted"); process.exit(1); }
  await sleep(250);
}
console.log("title mounted");

// longtask observer before the click so the whole select transition is covered
await poll(`window.__lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push(Math.round(e.duration))}).observe({entryTypes:["longtask"]}),1`);

const t0 = Date.now();
const clicked = await poll(`(() => { const b = document.querySelector(".sf-home__start .sf-btn--primary"); if (!b) return false; b.click(); return true; })()`);
if (!clicked) { console.log("ERROR: start button not found"); process.exit(1); }

let tSelect = null, tFirstImg = null, tAll = null, lastStats = null;
const deadline = Date.now() + 120000;
while (Date.now() < deadline) {
  const s = await poll(`JSON.stringify({
    card: !!document.querySelector(".sf-hcard"),
    imgs: [...document.querySelectorAll(".sf-hcard__pic img")].filter(i => i.src.startsWith("data:image")).length,
    canvas: !!document.querySelector(".sf-select__canvas"),
    stats: window.__port ? window.__port.portraitStats() : null
  })`);
  if (s) {
    const v = JSON.parse(s);
    if (!tSelect && v.card) tSelect = Date.now() - t0;
    if (!tFirstImg && v.imgs > 0) tFirstImg = Date.now() - t0;
    if (v.stats && v.stats.cached >= 5) { tAll = Date.now() - t0; lastStats = v.stats; break; }
    lastStats = v.stats;
  }
  await sleep(25);
}

const lt = (await poll(`JSON.stringify(window.__lt||[])`)) ?? "[]";
console.log(JSON.stringify({
  t_select_ms: tSelect,
  t_first_portrait_img_ms: tFirstImg,
  t_all_5_cached_ms: tAll,
  portraitStats: lastStats,
  longtasks_ms: JSON.parse(lt),
}, null, 1));
process.exit(0);
