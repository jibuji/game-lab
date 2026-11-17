#!/usr/bin/env node
/**
 * Regression probe for #140: in a normal match the 9 AI heroes must be
 * bot-driven and leave spawn, the player hero must not be bot-driven, and
 * ?auto=1 keeps all 10 bot-driven.
 *
 * Usage: node tools/nobots-probe.mjs --tag red|green
 * Writes review/issue-fix-2026-11-17/nobots-probe-<tag>.jsonl; exit 1 on any FAIL.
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
const tag = args.tag ?? "run";
const outDir = path.join(GAME, "review", "issue-fix-2026-11-17");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `nobots-probe-${tag}.jsonl`);

const root = path.join(GAME, "dist");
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
const servePort = server.address().port;

const CDP_PORT = 9800 + Math.floor(Math.random() * 150);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "nobots-probe-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + CDP_PORT,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1400,900", "about:blank",
], { stdio: "ignore" });
const cleanup = () => { try { chrome.kill(); } catch {} server.close(); try { fs.rmSync(udd, { recursive: true, force: true }); } catch {} };
process.on("exit", cleanup);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function listTargets() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`); if (r.ok) return await r.json(); } catch {}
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
  source: `(() => { const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (attrs && typeof attrs === "object") { const { powerPreference, ...rest } = attrs; return orig.call(this, type, rest); }
      return orig.call(this, type, attrs);
    }; })()`,
});

const SNAP_JS = `(() => {
  const s = window.__port && window.__port.state;
  if (!s) return null;
  return JSON.stringify({
    tick: s.tick,
    heroes: s.heroes.map((h) => ({
      id: h.id, isPlayer: !!h.isPlayer, bot: !!(h.h && h.h.controller),
      alive: !!h.alive, x: h.pos ? +h.pos.x.toFixed(2) : null, y: h.pos ? +h.pos.y.toFixed(2) : null,
    })),
  });
})()`;
const MATCHED_JS = `(() => {
  const p = window.__port;
  return p && p.phase === "match" && p.state && p.state.tick >= 45 ? 1 : 0;
})()`;

const lines = [];
const record = (row) => {
  lines.push(JSON.stringify(row));
  console.log(row.assert ? `${row.pass ? "PASS" : "FAIL"} ${row.assert}: ${row.detail}` : JSON.stringify(row));
};

async function runMatch(auto) {
  const q = `skipmenu=1&seed=42&difficulty=normal&speed=2&quality=low${auto ? "&auto=1" : ""}`;
  const u = `http://127.0.0.1:${servePort}/index.html?${q}`;
  await send("Page.navigate", { url: u });
  const deadline = Date.now() + 240000;
  for (;;) {
    const st = await evaluate(MATCHED_JS);
    if (st === 1) break;
    if (Date.now() > deadline) throw new Error(`never reached match (auto=${auto})`);
    await sleep(500);
  }
  const snap0 = JSON.parse(await evaluate(SNAP_JS));
  const t0 = Date.now();
  await sleep(7000);
  const snap1 = JSON.parse(await evaluate(SNAP_JS));
  return { snap0, snap1, url: u, wallMs: Date.now() - t0 };
}

const disp = (a, b) => (a.x === null || b.x === null ? -1 : Math.hypot(b.x - a.x, b.y - a.y));

try {
  const n = await runMatch(false);
  record({ match: "normal", url: n.url, tick0: n.snap0.tick, tick1: n.snap1.tick, wallMs: n.wallMs, heroes0: n.snap0.heroes.length });
  const players = n.snap1.heroes.filter((h) => h.isPlayer);
  const bots = n.snap1.heroes.filter((h) => !h.isPlayer);
  const byId = (snap) => new Map(snap.heroes.map((h) => [h.id, h]));
  const s0 = byId(n.snap0);
  record({ assert: "A1 normal: exactly one player hero", pass: players.length === 1, detail: `players=${players.length}` });
  record({
    assert: "A2 normal: all 9 non-player heroes bot-driven",
    pass: bots.length === 9 && bots.every((h) => h.bot && s0.get(h.id)?.bot),
    detail: `bots=${bots.length} drivenT0=${bots.filter((h) => s0.get(h.id)?.bot).length} drivenT1=${bots.filter((h) => h.bot).length}`,
  });
  const p0 = s0.get(players[0]?.id);
  record({
    assert: "A3 normal: player hero not bot-driven",
    pass: players.length === 1 && !players[0].bot && p0 && !p0.bot,
    detail: `player botT0=${p0?.bot} botT1=${players[0]?.bot}`,
  });
  const moves = bots.map((h) => ({ id: h.id, d: +disp(s0.get(h.id), h).toFixed(2) }));
  const minMove = Math.min(...moves.map((m) => m.d));
  record({
    assert: "A4 normal: every AI hero left spawn (displacement > 1)",
    pass: moves.every((m) => m.d > 1),
    detail: `min=${minMove} moves=${JSON.stringify(moves)}`,
  });
  const pDisp = players.length === 1 && p0 ? +disp(p0, players[0]).toFixed(2) : -1;
  record({ assert: "A5 normal: player idle displacement (evidence only)", pass: true, detail: `playerDisp=${pDisp}` });

  const a = await runMatch(true);
  record({ match: "auto", url: a.url, tick0: a.snap0.tick, tick1: a.snap1.tick, wallMs: a.wallMs, heroes0: a.snap0.heroes.length });
  const a0 = byId(a.snap0);
  const all = a.snap1.heroes;
  record({
    assert: "B1 auto: all 10 heroes bot-driven",
    pass: all.length === 10 && all.every((h) => h.bot && a0.get(h.id)?.bot),
    detail: `heroes=${all.length} drivenT0=${all.filter((h) => a0.get(h.id)?.bot).length} drivenT1=${all.filter((h) => h.bot).length}`,
  });
  const aMoves = all.map((h) => ({ id: h.id, d: +disp(a0.get(h.id), h).toFixed(2) }));
  const aMin = Math.min(...aMoves.map((m) => m.d));
  record({
    assert: "B2 auto: every hero left spawn (displacement > 1)",
    pass: aMoves.every((m) => m.d > 1),
    detail: `min=${aMin} moves=${JSON.stringify(aMoves)}`,
  });

  const fails = lines.filter((l) => l.includes('"pass":false')).length;
  const blob = { tag, servePort, cdpPort: CDP_PORT, verdict: fails === 0 ? "PASS" : "FAIL", failing: fails };
  record(blob);
  fs.writeFileSync(outFile, lines.join("\n") + "\n");
  console.log(`evidence written: ${outFile}`);
  process.exitCode = fails === 0 ? 0 : 1;
} catch (err) {
  record({ tag, verdict: "ERROR", error: String(err && err.message || err) });
  fs.writeFileSync(outFile, lines.join("\n") + "\n");
  process.exitCode = 1;
} finally {
  ws.close();
  cleanup();
  process.exit(process.exitCode ?? 0);
}
