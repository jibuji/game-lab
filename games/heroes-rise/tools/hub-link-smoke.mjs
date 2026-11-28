#!/usr/bin/env node
/**
 * hub-link SMOKE — issue #186
 *
 *   node tools/hub-link-smoke.mjs [--dist ../../site/dist] [--out .sim/views-186] [--quality low]
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { join } from "node:path";
import path from "node:path";
import os from "node:os";
import url from "node:url";
import { createCdpRequest } from "./cdp-request.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, "..");
const CHROME = join(os.homedir(), "AppData/Local/ms-playwright/chromium-1148/chrome-win/chrome.exe");

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (!process.argv[i].startsWith("--")) continue;
  const key = process.argv[i].slice(2);
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith("--")) args[key] = true;
  else { args[key] = next; i++; }
}
const dist = path.resolve(GAME, args.dist ?? "../../site/dist");
const outDir = path.resolve(GAME, args.out ?? ".sim/views-186");
const quality = args.quality ?? "low";
fs.mkdirSync(outDir, { recursive: true });

if (!fs.existsSync(path.join(dist, "games", "heroes-rise", "index.html"))) {
  console.error(`no built game at ${dist}/games/heroes-rise/ — run node site/build.mjs first`);
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(dist, rel === "/" || rel.endsWith("/") ? path.join(rel, "index.html") : rel);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("nope"); return; }
    const type = file.endsWith(".html") ? "text/html; charset=utf-8"
      : file.endsWith(".css") ? "text/css" : file.endsWith(".json") ? "application/json"
      : file.endsWith(".js") || file.endsWith(".mjs") ? "text/javascript" : "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    res.end(data);
  });
});
const servePort = Number(args.port ?? 8953);
await new Promise((r) => server.listen(servePort, "127.0.0.1", r));

const PORT = 9960 + Math.floor(Math.random() * 200);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "hub-link-smoke-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + PORT,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1400,900", "about:blank",
], { stdio: "ignore" });
const cleanup = () => { try { chrome.kill(); } catch {} server.close(); };
process.on("exit", cleanup);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws = null;
for (let i = 0; i < 80 && !ws; i++) {
  await sleep(300);
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    if (!r.ok) continue;
    const page = (await r.json()).find((t) => t.type === "page");
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {}
}
if (!ws) { console.error("devtools never came up"); process.exit(1); }
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const send = createCdpRequest(ws);
await send("Page.enable");
await send("Runtime.enable");
// headless swiftshader cannot create WebGL contexts with tuning attributes
// (see AGENTS.md) — capture-inject.js strips them in the TEST env only
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: fs.readFileSync(path.join(HERE, "capture-inject.js"), "utf8"),
});

const results = [];
const gate = (name, ok, detail) => {
  results.push({ name, ok });
  console.log(`GATE ${ok ? "PASS" : "FAIL"} ${name}: ${detail}`);
};
const GAME_URL = `http://127.0.0.1:${servePort}/games/heroes-rise/index.html`;

const waitFor = async (label, expr, capMs = 300000) => {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < capMs) {
    last = await send("Runtime.evaluate", { expression: expr, returnByValue: true })
      .then((r) => r?.result?.result?.value).catch(() => null);
    if (last) return true;
    await sleep(800);
  }
  console.error(`[${label}] timed out, last=${JSON.stringify(last)}`);
  return false;
};
const evalRaw = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + (r.result.exceptionDetails.exception?.description ?? ""));
  return r.result?.result?.value;
};

const openGame = async (query, loc) => {
  await send("Page.navigate", { url: GAME_URL + "?quality=" + quality });
  await sleep(2500);
  await evalRaw(`try { localStorage.setItem("gl.locale", ${JSON.stringify(loc)}); } catch {}`);
  await send("Page.navigate", { url: GAME_URL + "?quality=" + quality + (query ? "&" + query : "") });
};

await openGame("skipmenu=1&seed=42", "en");
if (!(await waitFor("match", `window.__port && window.__port.phase === "match" && !!document.querySelector(".sf-hud")`))) process.exit(2);
await sleep(2000);
const inMatch = await evalRaw(`(() => {
  const link = document.body.querySelector(":scope > a");
  return { link: link ? getComputedStyle(link).display : "gone", hud: !!document.querySelector(".sf-hud") };
})()`);
gate("(a) hub link hidden during a match",
  inMatch.hud && inMatch.link === "none",
  `hud=${inMatch.hud} link=${JSON.stringify(inMatch.link)}`);

await evalRaw(`(() => {
  window.__hubLog = [];
  const rec = () => {
    const link = document.body.querySelector(":scope > a");
    window.__hubLog.push({
      t: Math.round(performance.now()),
      home: !!document.querySelector(".sf-home"),
      hud: !!document.querySelector(".sf-hud"),
      select: !!document.querySelector(".sf-select"),
      loading: !!document.querySelector(".sf-loading"),
      link: link ? getComputedStyle(link).display : "gone",
    });
  };
  const app = document.getElementById("app");
  new MutationObserver(rec).observe(app, { childList: true, subtree: true });
  rec();
  return "installed";
})()`);
const quitThroughHudSettingsConfirm = () => evalRaw(`(() => {
  window.__port.session.hud.openSettings();
  const btn = [...document.querySelectorAll("button")].find((b) => {
    const t = b.textContent ?? "";
    return t.includes("Back to menu") || t.includes("返回主菜单");
  });
  if (!btn) return "no-quit-btn";
  btn.click();
  btn.click();
  return "quit-clicked";
})()`);
await quitThroughHudSettingsConfirm();
// dispose fires at 1.1s + 2 rAF + idle(timeout 1.5s); swiftshader stretches
// the rAF legs, so allow plenty before reading the timeline
await sleep(8000);
const log = await evalRaw(`JSON.stringify(window.__hubLog ?? [])`).then((s) => { try { return JSON.parse(s); } catch { return []; } });
const firstHome = log.find((e) => e.home);
const hudGoneAt = (() => {
  for (let i = log.length - 1; i >= 0; i--) if (log[i].hud) return log[i];
  return null;
})();
gate("(b) hub link visible at the first .sf-home after quit",
  !!firstHome && firstHome.link === "block",
  `firstHome=${JSON.stringify(firstHome)} hudLingers=${hudGoneAt ? "yes" : "no"} entries=${log.length}`);
console.log(`  timeline: firstHome.t=${firstHome?.t} hudLast.t=${hudGoneAt?.t} window=${firstHome && hudGoneAt ? Math.max(0, (hudGoneAt.t ?? 0) - (firstHome.t ?? 0)) : "?"}ms`);
await evalRaw(`try { localStorage.removeItem("gl.locale"); } catch {}`);

await evalRaw(`[...document.querySelectorAll(".sf-home .sf-btn")].find((b) => b.textContent.includes("Start match"))?.click()`);
if (!(await waitFor("select", `!!document.querySelector(".sf-select")`))) process.exit(2);
const firstSelect = await evalRaw(`window.__hubLog?.find((e) => e.select)`);
gate("(c) hub link hidden at the first .sf-select",
  !!firstSelect && firstSelect.link === "none",
  `firstSelect=${JSON.stringify(firstSelect)}`);
await sleep(1200);
const inSelect = await evalRaw(`(() => {
  const link = document.body.querySelector(":scope > a");
  return { link: link ? getComputedStyle(link).display : "gone", select: !!document.querySelector(".sf-select"), hud: !!document.querySelector(".sf-hud") };
})()`);
gate("(d) hub link hidden on the settled hero-select screen",
  inSelect.select && inSelect.link === "none",
  `select=${inSelect.select} hud=${inSelect.hud} link=${JSON.stringify(inSelect.link)}`);

const mark = await evalRaw("window.__hubLog.length");
await evalRaw(`[...document.querySelectorAll(".sf-select button, .sf-select [role=button]")].find((b) => /Start match|开始对战/.test(b.textContent || ""))?.click()`);
const reachedLoading = await waitFor("loading", `!!document.querySelector(".sf-loading")`, 30000);
const onLoading = await evalRaw(`(() => {
  const link = document.body.querySelector(":scope > a");
  return { loading: !!document.querySelector(".sf-loading"), link: link ? getComputedStyle(link).display : "gone" };
})()`);
gate("(e) hub link hidden on the loading screen",
  reachedLoading && onLoading.loading && onLoading.link === "none",
  `loading=${onLoading.loading} link=${JSON.stringify(onLoading.link)}`);
const sinceMark = await evalRaw(`JSON.stringify(window.__hubLog.slice(${mark}))`).then((s) => { try { return JSON.parse(s); } catch { return []; } });
const shown = sinceMark.filter((e) => (e.select || e.loading) && e.link !== "none").length;
gate("(f) hub link never shows while hero select or the loading screen is mounted",
  shown === 0,
  `entries=${sinceMark.length} shownWhileSelectOrLoading=${shown}`);

fs.writeFileSync(path.join(outDir, "hub-link-smoke.json"), JSON.stringify(results, null, 1));
console.log("results:", results.map((r) => `${r.ok ? "PASS" : "FAIL"} ${r.name}`).join(" | "));
cleanup();
process.exit(results.every((r) => r.ok) ? 0 : 2);
