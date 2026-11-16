#!/usr/bin/env node
/**
 * Boot-time benchmark: ORIGINAL (recon/original, static serve) vs PORT
 * (vite preview of dist/), identical headless environment, N cold runs each.
 *
 * Milestones (measured in-page from navigationStart, ms):
 *   load       — window load event
 *   booted     — game script reports boot (original: __mobaBooted, port: __portReady)
 *   title      — title screen start button present & visible
 *   battle     — match phase, first rendered frame (renderer info drawCalls > 0)
 *
 * Usage:
 *   node tools/boot-bench.mjs --runs 5 --out .sim/hillclimb/boot-baseline.tsv
 *   [--only original|port] [--battle 1|0]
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
const runs = Number(args.runs ?? 5);
const out = args.out ?? ".sim/hillclimb/boot-bench.tsv";
const only = args.only ?? "both";
const withBattle = args.battle !== "0";

fs.mkdirSync(path.join(GAME, ".sim", "hillclimb"), { recursive: true });

// --- static server for recon/original ---------------------------------------
const origRoot = path.join(GAME, "recon", "original");
let server = null;
let origPort = 0;
async function ensureOrigServer() {
  if (server) return origPort;
  server = http.createServer((req, res) => {
    const rel = req.url.split("?")[0].replace(/\/+$/, "") || "/index.html";
    const file = rel === "/index.html" ? path.join(origRoot, "index.html") : path.join(origRoot, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "Content-Type": rel.endsWith(".html") ? "text/html; charset=utf-8" : "application/javascript" });
      res.end(data);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  origPort = server.address().port;
  return origPort;
}

// --- static server for the port dist (vite preview's pipe is flaky headless) --
let preview = null;
let prevPort = 0;
async function ensurePreview() {
  if (preview) return prevPort;
  const root = path.join(GAME, "dist");
  preview = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split("?")[0]);
    const file = path.join(root, rel === "/" ? "index.html" : rel);
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      const ext = path.extname(file);
      res.writeHead(200, { "Content-Type": ext === ".html" ? "text/html; charset=utf-8" : ext === ".js" ? "text/javascript" : ext === ".css" ? "text/css" : "application/octet-stream" });
      res.end(data);
    });
  });
  await new Promise((r) => preview.listen(0, "127.0.0.1", r));
  prevPort = preview.address().port;
  return prevPort;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function benchOnce({ kind, url, marker }) {
  const PORT = 9700 + Math.floor(Math.random() * 250);
  const udd = fs.mkdtempSync(path.join(os.tmpdir(), "bootbench-"));
  // t0 covers chrome startup in both modes so the paired delta stays honest;
  // headful APP windows start loading before the CDP handshake completes.
  const t0 = Date.now();
  const chrome = spawn(process.env.CHROME_BIN ?? CHROME, [
    // HEADFUL=1 measures with a real OS window (the user-representative path);
    // default stays headless for CI-class runs. Headful windows throttle rAF
    // when occluded, which freezes the paint-driven milestones, so the mode
    // also disables the backgrounding throttles. The page opens through an
    // --app window, which grabs the foreground: document stays visible, and
    // the original's sim (it pauses on document.hidden) keeps running. The
    // playwright headful build also fails GL program validation (1282) and
    // loses the context — set CHROME_BIN to the system Chrome for HEADFUL=1.
    ...(process.env.HEADFUL ? [
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--disable-background-timer-throttling",
    ] : []),
    ...(process.env.HEADFUL ? [] : ["--headless=new"]), "--remote-debugging-port=" + PORT,
    // --gl flags omitted: use the machine's real GPU (ANGLE) by default;
    // SWIFTSHADER=1 env switches to software GL for the legacy rig.
    ...(process.env.SWIFTSHADER ? ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] : []),
    "--autoplay-policy=no-user-gesture-required",
    "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
    "--window-size=1400,900", "--window-position=60,60",
    ...(process.env.HEADFUL ? [`--app=${url}`] : ["about:blank"]),
  ], { stdio: "ignore" });
  const cleanup = () => {
    try { chrome.kill(); } catch {}
    // Chrome may still hold the profile dir briefly after kill (Windows);
    // the OS temp sweep owns the leftovers.
    try { fs.rmSync(udd, { recursive: true, force: true }); } catch {}
  };
  try {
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
      const id = ++mid; pending.set(id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });
    await send("Page.enable");
    await send("Runtime.enable");
    // strip powerPreference for software GL (test env only)
    await send("Page.addScriptToEvaluateOnNewDocument", {
      source: `(() => { const o = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (t, a) {
          if (a && typeof a === "object") { const { powerPreference, ...rest } = a; return o.call(this, t, rest); }
          return o.call(this, t, a); }; })()`,
    });
    if (!process.env.HEADFUL) await send("Page.navigate", { url });
    // poll milestones
    const poll = async (expr) => {
      const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true }).catch(() => null);
      return r?.result?.result?.value;
    };
    let booted = null, title = null, battle = null, load = null;
    const MARK = marker;
    const deadline = Date.now() + 180000;
    while (Date.now() < deadline && (battle === null || !battle)) {
      if (load === null) { const v = await poll("performance.timing.loadEventStart > 0 ? performance.timing.loadEventStart - performance.timing.navigationStart : null"); if (v) load = v; }
      if (booted === null) { const v = await poll(MARK.booted); if (v) booted = Date.now() - t0; }
      if (title === null) { const v = await poll(MARK.title); if (v) title = Date.now() - t0; }
      battle = await poll(MARK.battle);
      if (battle) battle = Date.now() - t0;
      await sleep(120);
    }
    ws.close();
    return { load, booted, title, battle };
  } finally {
    cleanup();
  }
}

const ORIG_MARK = {
  booted: `window.__mobaBooted === true ? 1 : null`,
  title: `(function(){const b=[...document.querySelectorAll('button,div,a,span')].find(e=>e.textContent.trim()==='开始对战');return b&&b.offsetParent?1:null})()`,
  battle: `(function(){const m=window.__moba;return m&&m.phase==="match"&&m.state&&m.state.heroes&&m.state.tick>30?1:null})()`,
};
const PORT_MARK = {
  booted: `window.__portReady === true ? 1 : null`,
  title: `(function(){const b=[...document.querySelectorAll('button,div,a,span')].find(e=>e.textContent.trim()==='开始对战');return b&&b.offsetParent?1:null})()`,
  battle: `(function(){const p=window.__port;return p&&p.state&&p.state.heroes&&p.state.tick>30?1:null})()`,
};

const rows = [];
const mode = args.mode ?? "battle";
// --extra "&only=terrain&nohud=1": bisect levers passed through to the URL.
const extra = args.extra ?? "";
const q = (mode === "title" ? "?seed=42&difficulty=normal" : "?skipmenu=1&auto=1&seed=42&difficulty=normal&speed=8") + extra;
const targets = [];
if (only !== "port") {
  const p = await ensureOrigServer();
  targets.push({ kind: "original", url: `http://127.0.0.1:${p}/index.html${q}`, marker: ORIG_MARK });
}
if (only !== "original") {
  const p = await ensurePreview();
  targets.push({ kind: "port", url: `http://127.0.0.1:${p}/${q}`, marker: PORT_MARK });
}

for (const t of targets) {
  for (let i = 0; i < runs; i++) {
    const r = await benchOnce(t);
    rows.push({ kind: t.kind, run: i + 1, ...r });
    console.log(t.kind, `run${i + 1}`, JSON.stringify(r));
  }
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const summary = {};
for (const kind of new Set(rows.map((r) => r.kind))) {
  const rs = rows.filter((r) => r.kind === kind);
  summary[kind] = {
    load: median(rs.map((r) => r.load).filter(Boolean)),
    booted: median(rs.map((r) => r.booted).filter(Boolean)),
    title: median(rs.map((r) => r.title).filter(Boolean)),
    battle: median(rs.map((r) => r.battle).filter(Boolean)),
  };
}
console.log("SUMMARY(median ms)", JSON.stringify(summary));

fs.appendFileSync(
  path.join(GAME, out),
  `# ${new Date().toISOString()} runs=${runs}\n` +
  rows.map((r) => [r.kind, r.run, r.load ?? "", r.booted ?? "", r.title ?? "", r.battle ?? ""].join("\t")).join("\n") + "\n" +
  Object.entries(summary).map(([k, v]) => `SUMMARY\t${k}\tload=${v.load}\tbooted=${v.booted}\ttitle=${v.title}\tbattle=${v.battle}`).join("\n") + "\n",
);

if (server) server.close();
if (preview) preview.close();
process.exit(0);
