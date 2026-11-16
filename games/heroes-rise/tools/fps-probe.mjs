#!/usr/bin/env node
/**
 * Real-GPU fps probe (hillclimb H5): headless chrome on the machine GPU,
 * auto match at speed=1, sample __port.renderer.stats once a second for
 * --seconds N after the first rendered battle frame. adaptiveResolution is
 * off under webdriver so resScale stays 1 — fps numbers are honest.
 *
 * Usage: node tools/fps-probe.mjs [--seconds 30] [--quality high]
 *        SWIFTSHADER=1 node tools/fps-probe.mjs   (software GL contrast run)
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
const seconds = Number(args.seconds ?? 30);
const quality = args.quality ?? "high";
const only = args.only ?? "port";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve(root) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split("?")[0]);
      const file = path.join(root, rel === "/" ? "index.html" : rel);
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); res.end(); return; }
        const ext = path.extname(file);
        res.writeHead(200, { "Content-Type": ext === ".html" ? "text/html; charset=utf-8" : ext === ".js" ? "text/javascript" : ext === ".css" ? "text/css" : "application/octet-stream" });
        res.end(data);
      });
    });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, port: srv.address().port }));
  });
}

async function probe({ kind, url, api }) {
  const PORT = 9700 + Math.floor(Math.random() * 250);
  const udd = fs.mkdtempSync(path.join(os.tmpdir(), "fpsprobe-"));
  const chrome = spawn(CHROME, [
    "--headless=new", "--remote-debugging-port=" + PORT,
    ...(process.env.SWIFTSHADER ? ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] : []),
    "--autoplay-policy=no-user-gesture-required",
    "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
    "--window-size=1400,900", "about:blank",
  ], { stdio: "ignore" });
  const cleanup = () => {
    try { chrome.kill(); } catch {}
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
    const consoleErrs = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
      else if (m.method === "Runtime.exceptionThrown") consoleErrs.push(m.params.exceptionDetails?.exception?.description?.split("\n")[0] ?? m.params.exceptionDetails?.text);
    };
    const send = (method, params = {}) => new Promise((res) => {
      const id = ++mid; pending.set(id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });
    await send("Page.enable");
    await send("Runtime.enable");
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
    await send("Page.navigate", { url });
    // wait for battle phase (first rendered frames behind us)
    const battleExpr = kind === "port"
      ? `(function(){const p=window.__port;return p&&p.state&&p.state.heroes&&p.state.tick>30?1:null})()`
      : `(function(){const m=window.__moba;return m&&m.phase==="match"&&m.state&&m.state.heroes&&m.state.tick>30?1:null})()`;
    const deadline = Date.now() + 120000;
    while (!(await poll(battleExpr))) {
      if (Date.now() > deadline) { ws.close(); return { kind, error: "no battle within 120s", consoleErrs }; }
      if (consoleErrs.length) { ws.close(); return { kind, error: `page exception: ${consoleErrs[0]}`, consoleErrs }; }
      await sleep(200);
    }
    const gl = await poll(`(function(){const e=${api==='window.__port'?'window.__port && window.__port.renderer':null};const r=e&&e.renderer;const g=r&&r.getContext?r.getContext():null;if(!g)return null;const d=g.getExtension("WEBGL_debug_renderer_info");return d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)})()`);
    const samples = [];
    for (let s = 0; s < seconds; s++) {
      await sleep(1000);
      const v = await poll(`JSON.stringify((function(){const p=${api};if(!p)return null;const st=p.stats;return {fps:st.fps,calls:st.drawCalls,tris:st.triangles,res:${api === "window.__port" ? "p.renderer?p.renderer.resScale:null" : "null"},tick:p.state?p.state.tick:null,t:p.state?p.state.time:null,gpu:st.gpu||null}})())`);
      if (v) samples.push(JSON.parse(v));
    }
    ws.close();
    return { kind, gl, samples, consoleErrs };
  } finally {
    cleanup();
  }
}

const targets = [];
if (only !== "port") {
  const { srv, port } = await serve(path.join(GAME, "recon", "original"));
  targets.push({ kind: "original", url: `http://127.0.0.1:${port}/index.html?skipmenu=1&auto=1&seed=42&difficulty=normal&speed=1&gpuTimings=1`, api: "window.__moba", srv });
}
if (only !== "original") {
  const { srv, port } = await serve(path.join(GAME, "dist"));
  targets.push({ kind: "port", url: `http://127.0.0.1:${port}/?skipmenu=1&auto=1&seed=42&difficulty=normal&speed=1&gpuTimings=1&quality=${quality}`, api: "window.__port", srv });
}

for (const t of targets) {
  const r = await probe(t);
  if (r.error) { console.log(t.kind, "ERROR", r.error); t.srv.close(); continue; }
  const fps = r.samples.map((s) => s.fps).filter((x) => x > 0);
  const med = (a) => a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null;
  const last = r.samples[r.samples.length - 1];
  console.log(t.kind, "GL:", r.gl);
  console.log(t.kind, "fps median", med(fps), "min", Math.min(...fps), "last", last?.fps, "| drawCalls", last?.calls, "tris", last?.tris, "resScale", last?.res, "| tick", last?.tick, "simT", last?.t);
  const gpu = last?.gpu;
  if (gpu) console.log(t.kind, "gpu timings:", JSON.stringify(gpu));
  if (r.consoleErrs?.length) console.log(t.kind, "page exceptions:", r.consoleErrs.slice(0, 3));
  console.log(t.kind, "samples:", r.samples.map((s) => s.fps).join(","));
  t.srv.close();
}
process.exit(0);
