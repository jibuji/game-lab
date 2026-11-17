#!/usr/bin/env node
/**
 * Paired screenshot probe for VISUAL parity vs the original.
 *
 * Captures the ORIGINAL (recon/original/index.html) or the PORT (dist/) at
 * matched states — same seed, same sim tick — so scene pairs can be eyeballed
 * or pixel-diffed. Static-serves the right root, boots headless chromium
 * (swiftshader + getContext powerPreference strip, same as record-original),
 * polls the sim state, pauses on target, shoots.
 *
 * Usage:
 *   node tools/view-parity.mjs --side orig --mode title
 *   node tools/view-parity.mjs --side port --mode select --out .sim/vp
 *   node tools/view-parity.mjs --side orig --mode battle --times 20,75,150,300
 *   node tools/view-parity.mjs --side port --mode battle --times 20 --speed 1
 *   node tools/view-parity.mjs --side orig --mode result  (full auto match -> result screen)
 *   node tools/view-parity.mjs --side port --mode shop --times 1200 (P key at tick)
 *   node tools/view-parity.mjs --side orig --mode touch   (mobile emu, first target sim time)
 *
 * Writes <out>/<side>-<mode>[-tNNN].png + <side>-<mode>.json evidence rows.
 * API: original -> __moba (session.setPause), port -> __port (loop.setPaused).
 * Both sides get localStorage gl.locale=zh so the port renders zh like the
 * original (the original is zh-only).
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
  if (!process.argv[i].startsWith("--")) continue;
  const key = process.argv[i].slice(2);
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith("--")) args[key] = true;
  else { args[key] = next; i++; }
}

const side = args.side; // "orig" | "port"
if (side !== "orig" && side !== "port") {
  console.error("usage: view-parity.mjs --side orig|port [--mode title|select|battle] [--times 20,75] [--seed 42] [--speed 8] [--quality high] [--out .sim/vp] [--serve 8970]");
  process.exit(2);
}
const mode = args.mode ?? "battle";
const modes = new Set(["title", "select", "battle", "shop", "touch", "death", "result"]);
if (!modes.has(mode)) {
  console.error(`unsupported mode: ${mode}`);
  process.exit(2);
}
const mobile = mode === "touch";
const times = String(args.times ?? "20,75,150,300").split(",").map(Number);
const seed = args.seed ?? "42";
const hero = args.hero ?? "chijin";
const difficulty = args.difficulty ?? "normal";
const speed = args.speed ?? "8";
const quality = args.quality ?? "high";
const outDir = path.resolve(GAME, args.out ?? ".sim/vp");
const servePort = Number(args.serve ?? (side === "orig" ? 8970 : 8971));
fs.mkdirSync(outDir, { recursive: true });

// --- static server ----------------------------------------------------------
const root = side === "orig" ? path.join(GAME, "recon", "original") : path.join(GAME, "dist");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const rel = req.url.split("?")[0].replace(/\/+$/, "") || "/index.html";
  const file = rel === "/index.html" ? path.join(root, "index.html") : path.join(root, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("nope"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(servePort, "127.0.0.1", r));

// --- chrome -----------------------------------------------------------------
const PORT = 9600 + Math.floor(Math.random() * 300);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-vp-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + PORT,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1400,900", "--hide-scrollbars", "about:blank",
], { stdio: "ignore" });
const killChrome = () => { try { chrome.kill(); } catch {} server.close(); };
const removeProfile = () => { try { fs.rmSync(udd, { recursive: true, force: true }); } catch {} };
const cleanup = async (exitCode) => {
  killChrome();
  if (chrome.exitCode === null && chrome.signalCode === null) {
    await Promise.race([
      new Promise((resolve) => chrome.once("exit", resolve)),
      sleep(5000),
    ]);
  }
  removeProfile();
  if (exitCode !== undefined) process.exit(exitCode);
};
process.on("exit", () => { killChrome(); removeProfile(); });
const die = async (message) => {
  console.error(message);
  await cleanup(1);
};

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
const send = createCdpRequest(ws);
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) return { __err: r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text };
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
await send("Emulation.setDeviceMetricsOverride", mobile
  ? { width: 844, height: 390, deviceScaleFactor: 2, mobile: true }
  : { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
if (mobile) {
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
}

// side-specific hooks --------------------------------------------------------
const A = side === "orig"
  ? {
      ready: `(() => { const m = window.__moba; if (!m) return "boot"; if (m.phase === "match" && m.state && m.state.heroes) return "match"; return m.phase || "boot"; })()`,
      simT: `(() => { const m = window.__moba; if (!m || !m.state) return null; const h = m.state.heroes.find(x => x.id === m.state.playerId) || m.state.heroes[0]; return { t: m.state.time, tick: m.state.tick, over: !!m.state.over, alive: h && h.alive, gold: h && h.gold, goldE: h && h.goldEarned, items: h && h.items }; })()`,
      pause: `(() => { const m = window.__moba; const w = m && m.world; if (w && w.__vpOriginalStep) { w.step = w.__vpOriginalStep; delete w.__vpOriginalStep; } const s = m && m.session; if (s && s.setPause) { s.setPause("probe", true); return true; } return false; })()`,
      resume: `(() => { const s = window.__moba && window.__moba.session; if (s && s.setPause) { s.setPause("probe", false); return true; } return false; })()`,
    }
  : {
      ready: `(() => { const m = window.__port; if (!m) return "boot"; if (m.phase === "match" && m.state && m.state.heroes) return "match"; return m.phase || "boot"; })()`,
      simT: `(() => { const m = window.__port; if (!m || !m.state) return null; const h = m.state.heroes.find(x => x.id === m.state.playerId) || m.state.heroes[0]; return { t: m.state.time, tick: m.state.tick, over: !!m.state.over, alive: h && h.alive, gold: h && h.gold, goldE: h && h.goldEarned, items: h && h.items }; })()`,
      pause: `(() => { const m = window.__port; const w = m && m.world; if (w && w.__vpOriginalStep) { w.step = w.__vpOriginalStep; delete w.__vpOriginalStep; } const l = m && m.loop; if (l && l.setPaused) { l.setPaused(true); return true; } return false; })()`,
      resume: `(() => { const l = window.__port && window.__port.loop; if (l && l.setPaused) { l.setPaused(false); return true; } return false; })()`,
    };

const armTick = (target) => `(() => {
  const m = window.__moba ?? window.__port;
  if (!m || !m.world || !m.state) return "missing";
  const w = m.world;
  if (m.state.tick > ${target}) return "overshot";
  if (w.__vpOriginalStep) return "busy";
  const original = w.step.bind(w);
  w.__vpOriginalStep = original;
  w.step = () => {
    if (m.state.tick >= ${target} || m.state.over) return;
    original();
  };
  return "armed";
})()`;

async function pauseAtTarget(T) {
  const target = Math.round(T * 30);
  const armed = await evaluate(armTick(target));
  if (armed === "overshot") await die(`sim already passed target tick ${target}`);
  if (armed !== "armed") await die(`cannot arm target tick ${target}: ${armed}`);
  const deadline = Date.now() + Math.max(120000, T * 4000);
  for (;;) {
    const st = await evaluate(A.simT);
    if (st && !st.__err && (st.tick === target || st.over)) {
      if (!(await evaluate(A.pause))) await die(`cannot pause at target tick ${target}`);
      const aligned = await evaluate(A.simT);
      if (!aligned || (!aligned.over && aligned.tick !== target)) await die(`capture alignment failed at target tick ${target}`);
      return aligned;
    }
    if (st && !st.__err && st.tick > target) await die(`sim passed target tick ${target} to ${st.tick}`);
    if (Date.now() > deadline) await die(`sim never reached target tick ${target}`);
    await sleep(300);
  }
}

// Present a fresh frame synchronously so the capture never lands in the
// cleared-buffer window (no preserveDrawingBuffer; ~1fps under swiftshader).
const paintOnce = `(() => { const m = window.__port || window.__moba; const R = m && m.renderer; if (R && R.renderer && R.scene && R.rig) { R.renderer.render(R.scene, R.rig.camera); return true; } return false; })()`;

async function shot(name) {
  await evaluate(paintOnce);
  const data = await send("Page.captureScreenshot", { format: "png" });
  const file = path.join(outDir, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(data.result.data, "base64"));
  return file;
}

const evidence = [];
async function shotAt(label, extraWait = 0) {
  if (extraWait) await sleep(extraWait);
  const st = await evaluate(A.simT);
  const file = await shot(`${side}-${mode}-${label}`);
  evidence.push({ label, state: st, file: path.basename(file) });
  console.log("shot", label, JSON.stringify(st));
}

const base = `http://127.0.0.1:${servePort}/index.html`;

if (mode === "title") {
  await send("Page.navigate", { url: base });
  // title screen is DOM+canvas; wait for the start button text to exist
  const deadline = Date.now() + 120000;
  for (;;) {
    const ok = await evaluate(`(() => /开始对战|START/i.test(document.body.innerText))()`);
    if (ok === true) break;
    if (Date.now() > deadline) await die("title never appeared");
    await sleep(700);
  }
  await sleep(2500); // let the backdrop/portrait idle work settle
  await shotAt("title");
} else if (mode === "select") {
  await send("Page.navigate", { url: base });
  const deadline = Date.now() + 120000;
  for (;;) {
    const ok = await evaluate(`(() => { const els = [...document.querySelectorAll("button, a, div, span")].filter(e => e.childElementCount <= 2 && /开始对战/.test(e.textContent)); if (!els.length) return false; els[els.length-1].click(); return true; })()`);
    if (ok === true) break;
    if (Date.now() > deadline) { console.error("start button never found"); process.exit(1); }
    await sleep(700);
  }
  await sleep(3500); // select screen mounts + portraits render
  await shotAt("select");
} else if (mode === "result" || mode === "shop" || mode === "touch" || mode === "death" || mode === "battle") {
  // battle-family modes all boot straight into the match
  const q = `skipmenu=1&auto=1&seed=${seed}&hero=${hero}&difficulty=${difficulty}&speed=${mode === "result" || mode === "death" ? "32" : speed}&quality=${quality}`;
  await send("Page.navigate", { url: `${base}?${q}` });
  const deadline = Date.now() + 480000;
  for (;;) {
    const st = await evaluate(A.ready);
    if (st === "match") break;
    if (Date.now() > deadline) { console.error("never reached match phase, last:", st); process.exit(1); }
    await sleep(1000);
  }
  console.log("match phase; sampling targets", times.join(","));

  if (mode === "result") {
    // wait for the match to end (speed=32 bots finish in ~20-40min sim), then
    // let the end-of-match sequence (banners -> result screen) play out
    const endDeadline = Date.now() + 60 * 60 * 1000;
    let overAt = 0;
    for (;;) {
      const st = await evaluate(A.simT);
      if (st && st.over) { overAt = st.t; break; }
      if (Date.now() > endDeadline) { console.error("match never ended"); process.exit(1); }
      await sleep(2000);
    }
    console.log("match over at sim t=" + overAt + "; waiting for result screen");
    const resDeadline = Date.now() + 120000;
    for (;;) {
      const has = await evaluate(`!!document.querySelector(".sf-result")`);
      if (has === true) break;
      if (Date.now() > resDeadline) await die("result screen never appeared");
      await sleep(1500);
    }
    await sleep(3000);
    await shotAt("result");
  } else if (mode === "shop") {
    const T = times[0] ?? 1200;
    await pauseAtTarget(T);
    await sleep(800);
    // open the shop with the P key (both games bind it)
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", { type, key: "p", code: "KeyP", windowsVirtualKeyCode: 80, text: "p" });
    }
    await sleep(1500);
    await shotAt(`shop-t${T}`);
  } else if (mode === "death") {
    // poll fast for player death; the respawn overlay lasts many sim-sec
    const endDeadline = Date.now() + 60 * 60 * 1000;
    for (;;) {
      const st = await evaluate(A.simT);
      if (st && !st.__err && (st.alive === false || st.over)) break;
      if (Date.now() > endDeadline) { console.error("player never died"); process.exit(1); }
      await sleep(200);
    }
    await evaluate(A.pause);
    await sleep(600); // overlay is already up; just settle the frozen frame
    await shotAt("death");
  } else if (mode === "touch") {
    const T = times[0] ?? 40;
    await pauseAtTarget(T);
    await sleep(1200);
    await shotAt(`touch-t${T}`);
  } else {
    for (const T of times) {
      await pauseAtTarget(T);
      await sleep(1200); // one quiet frame + HUD settle
      await shotAt(`t${T}`);
      await evaluate(A.resume);
      const st = await evaluate(A.simT);
      if (st && st.over) break;
    }
  }
}

fs.writeFileSync(path.join(outDir, `${side}-${mode}.json`), JSON.stringify(evidence, null, 1));
await cleanup(0);
