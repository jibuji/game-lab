#!/usr/bin/env node
/**
 * Record a trajectory of the ORIGINAL game (recon/original/index.html) via CDP.
 *
 * Boots the original with its own test rig params (?skipmenu=1&auto=1&seed=S),
 * then samples window.__moba.state into a JSONL trajectory until the match is
 * over or --seconds elapse. Output feeds tools/parity-diff.mjs.
 *
 * Usage: node tools/record-original.mjs --seed 42 --hero chijin
 *        --difficulty normal --out traj-original-seed42.jsonl [--seconds 600]
 *        [--sample-ticks 30] [--port 9777]
 *
 * Notes:
 * - On some headless software-GL builds WebGL context creation fails with
 *   powerPreference set (AGENTS.md); the probe injects a getContext wrapper
 *   stripping it. Test-only.
 * - The sample cadence follows SIM TICKS (state.tick), not wall time, so
 *   software-GL slowdown does not distort the trajectory.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import os from "node:os";
import url from "node:url";
import { findChromium } from "./find-chrome.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, "..");
const CHROME = findChromium();

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith("--")) args[process.argv[i].slice(2)] = process.argv[++i];
}
const seed = args.seed ?? "42";
const hero = args.hero ?? "chijin";
const difficulty = args.difficulty ?? "normal";
const noBots = args["no-bots"] === "1" || args["no-bots"] === "true";
const out = args.out ?? `traj-original-s${seed}.jsonl`;
const maxSeconds = Number(args.seconds ?? 660);
const sampleTicks = Number(args["sample-ticks"] ?? 30);
const servePort = Number(args.port ?? 8901);

// --- static server for recon/original -------------------------------------
const root = path.join(GAME, "recon", "original");
const server = http.createServer((req, res) => {
  const rel = req.url.split("?")[0].replace(/\/+$/, "") || "/index.html";
  const file = rel === "/index.html" ? path.join(root, "index.html") : path.join(root, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("nope"); return; }
    res.writeHead(200, { "Content-Type": rel.endsWith(".html") ? "text/html; charset=utf-8" : "application/javascript" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(servePort, "127.0.0.1", r));

// --- launch chrome ----------------------------------------------------------
const PORT = 9500 + Math.floor(Math.random() * 300);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-rec-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + PORT,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1400,900", "about:blank",
], { stdio: "ignore" });
const cleanup = () => { try { chrome.kill(); } catch {} server.close(); };
process.on("exit", cleanup);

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
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (attrs && typeof attrs === "object") { const { powerPreference, ...rest } = attrs; return orig.call(this, type, rest); }
      return orig.call(this, type, attrs);
    };
    // Exact-grid sampler: wrap __moba.state's getter and push a row the first
    // time any code reads a tick where tick % 30 === 0. The sim itself reads
    // state.tick every step, so each multiple of 30 is observed exactly once,
    // wall-clock independent — two recordings of one seed share the grid.
    window.__trajBuf = [];
    const t0 = Date.now();
    const pushRow = (s) => {
      window.__trajBuf.push({
        tick: s.tick, time: s.time, wave: s.wave, nextWaveIn: s.nextWaveIn,
        over: s.over, winner: s.winner,
        heroes: s.heroes.map(h => ({ id: h.id, team: h.team, lane: h.lane, level: h.level,
          xp: h.xp, gold: h.gold, goldEarned: h.goldEarned, kills: h.kills, deaths: h.deaths,
          assists: h.assists, cs: h.cs, hp: h.hp, mana: h.mana, alive: h.alive,
          respawnIn: h.respawnIn, pos: h.pos ? [+h.pos.x.toFixed(3), +h.pos.y.toFixed(3)] : null,
          targetId: h.targetId, items: h.items ? [...h.items] : [] })),
        units: (s.units ?? []).filter(u => u && u.kind && String(u.kind).match(/tower|crystal|base|core/) !== null)
          .map(u => ({ kind: u.kind, team: u.team, hp: u.hp, maxHp: u.maxHp, id: u.id,
            pos: u.pos ? [+u.pos.x.toFixed(3), +u.pos.y.toFixed(3)] : null })),
        minions: (s.units ?? []).filter(u => u && u.kind === "minion")
          .map(u => ({ t: u.team, mt: u.minionType, lane: u.lane,
            x: +u.pos.x.toFixed(2), y: +u.pos.y.toFixed(2), hp: Math.round(u.hp) })),
        monsters: (s.units ?? []).filter(u => u && u.kind === "monster")
          .map(u => ({ mt: u.monsterType, camp: u.campId, hp: Math.round(u.hp),
            x: +u.pos.x.toFixed(2), y: +u.pos.y.toFixed(2) })),
        camps: s.camps, projectiles: s.projectiles ? s.projectiles.length : 0,
        rt: Date.now() - t0,
      });
    };
    const wrap = setInterval(() => {
      const m = window.__moba;
      if (!m || m.__trajWrapped) return;
      const d = Object.getOwnPropertyDescriptor(m, "state");
      if (!d || !d.get) return;
      let last = -1;
      Object.defineProperty(m, "state", {
        get() {
          const s = d.get.call(m);
          if (s && s.heroes && s.tick !== last) {
            last = s.tick;
            if (s.tick % 30 === 0) pushRow(s);
          }
          return s;
        },
      });
      m.__trajWrapped = true;
      clearInterval(wrap);
    }, 30);
  })()`,
});
const gameUrl = `http://127.0.0.1:${servePort}/index.html?skipmenu=1&auto=1&seed=${seed}&hero=${hero}&difficulty=${difficulty}&autobuy=0&speed=8`;
console.log("booting", gameUrl);
await send("Page.navigate", { url: gameUrl });

const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + (r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text));
  return r.result?.result?.value;
};

if (noBots) {
  // Bots are enabled at construction, and post-hoc disabling lands at a
  // load-dependent tick (their first think is at sim t=0.5s), which makes the
  // trajectory non-reproducible. Instead poll for the session object and
  // pause the loop before the first bot think, disable bots, then resume.
  // This runs BEFORE the match-phase wait on purpose: the session appears
  // while the loading screen is still up.
  let disableTick = -1;
  const deadline2 = Date.now() + 120000;
  while (Date.now() < deadline2 && disableTick < 0) {
    const r = await evaluate(`(() => {
      const m = window.__moba; if (!m || !m.session || !m.state || !m.state.heroes) return null;
      const s = m.session;
      if (s.setPause) s.setPause(true);
      const ids = m.state.heroes.map(h => h.id);
      for (const id of ids) m.world.setBotControl(id, false);
      if (s.setPause) s.setPause(false);
      return m.state.tick;
    })()`).catch(() => null);
    if (r !== null && r !== undefined) disableTick = r;
    else await sleep(25);
  }
  if (disableTick < 0) throw new Error("could not disable bots within 120s");
  console.log("bots disabled at tick", disableTick, disableTick <= 2 ? "(before first think — reproducible)" : "(WARNING: bots already acted)");
}

// Wait for match phase + live state.
const deadline = Date.now() + 120000;
let booted = false;
while (Date.now() < deadline) {
  const st = await evaluate(`(() => { const m = window.__moba; if (!m) return "booting"; if (m.phase !== "match" || !m.state || !m.state.heroes) return "phase:" + m.phase; return "ready"; })()`);
  if (st === "ready") { booted = true; break; }
  if (String(st).startsWith("phase:unsupported")) throw new Error("original reports unsupported (WebGL2 missing)");
  await sleep(700);
}
if (!booted) throw new Error("original never reached match phase in 120s");
console.log("match phase reached, sampling…");

// Drain the in-page sampler buffer until the match is over or time runs out.
const stream = fs.createWriteStream(path.join(GAME, out));
let lines = 0;
const t0 = Date.now();
let overSeen = false;
while (Date.now() - t0 < maxSeconds * 1000) {
  const rows = await evaluate(`JSON.stringify(window.__trajBuf.splice(0))`).catch(() => "[]");
  for (const row of JSON.parse(rows || "[]")) {
    stream.write(JSON.stringify(row) + "\n");
    lines++;
    if (row.over) overSeen = true;
  }
  if (overSeen) { console.log("match over"); break; }
  await sleep(500);
}
stream.end();
console.log("wrote", out, lines, "samples in", ((Date.now() - t0) / 1000).toFixed(0) + "s");
cleanup();
process.exit(0);
