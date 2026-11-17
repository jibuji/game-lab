#!/usr/bin/env node
/**
 * Minimap pointer regression gate (VP2 class: wiring that screenshot parity
 * cannot see). The port once shipped a minimap whose div lacked
 * sf-hud__mini + data-hud-hit, so hud CSS never gave it pointer-events and
 * every input fell through to the world canvas while screenshots looked fine.
 *
 * Boots dist/ headless, then drives REAL CDP mouse events (browser hit-testing
 * decides the target, not dispatchEvent) and asserts:
 *   (a) .sf-hud__mini exists inside .sf-hud, carries data-hud-hit, computes
 *       to pointer-events:auto, and elementFromPoint hits inside it
 *   (b) right-click -> sim.command(playerId, moveTo) with the screen-projected
 *       map pos (computed from the same canvas rect the handler uses)
 *   (c) left-hold -> is-peek class + camera rig peek engaged, peek follows a
 *       drag, release clears both
 *
 * Usage: node tools/minimap-input.mjs [--quality low]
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
const quality = args.quality ?? "low";

const root = path.join(GAME, "dist");
if (!fs.existsSync(path.join(root, "index.html"))) {
  console.error("dist/ missing — run npm run build first");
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
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "minimap-input-"));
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
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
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
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (attrs && typeof attrs === "object") { const { powerPreference, ...rest } = attrs; return orig.call(this, type, rest); }
      return orig.call(this, type, attrs);
    };
  })()`,
});

await send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html?quality=${quality}&skipmenu=1&seed=42` });
const deadline = Date.now() + 420000;
for (;;) {
  const st = await evaluate(`window.__port && window.__port.phase === "match" ? 1 : 0`).catch(() => 0);
  if (st === 1) break;
  if (Date.now() > deadline) { console.error("GATE FAIL boot: never reached match phase"); process.exit(1); }
  await sleep(500);
}

// Wait until the minimap is mounted and laid out, then wrap sim.command.
const probe = await (async () => {
  for (let i = 0; i < 60; i++) {
    const v = await evaluate(`(() => {
      const el = document.querySelector(".sf-hud__mini");
      const canvas = el && el.querySelector("canvas");
      if (!el || !canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10) return null;
      const bound = window.__port.state.map.bound;
      const world = window.__port.world;
      if (!world || typeof world.command !== "function") return null;
      if (!world.__probeWired) {
        world.__probeLog = [];
        const orig = world.command.bind(world);
        world.command = (id, cmd) => { world.__probeLog.push({ id, cmd }); return orig(id, cmd); };
        world.__probeWired = true;
      }
      const hud = el.closest(".sf-hud");
      return {
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        bound,
        hasAttr: el.hasAttribute("data-hud-hit"),
        inHud: !!hud,
        pointerEvents: getComputedStyle(el).pointerEvents,
        playerId: window.__port.state.playerId,
      };
    })()`).catch(() => null);
    if (v) return v;
    await sleep(500);
  }
  console.error("GATE FAIL boot: .sf-hud__mini never mounted/laid out (no class = VP2 class regression: input dead, chrome fallback)");
  process.exit(1);
})();

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const s = probe.bound + 3;
const project = (px, py) => ({
  x: clamp(((px - probe.rect.left) / Math.max(1, probe.rect.width)) * 2 * s - s, -probe.bound, probe.bound),
  y: clamp(((py - probe.rect.top) / Math.max(1, probe.rect.height)) * 2 * s - s, -probe.bound, probe.bound),
});
const hitTest = await evaluate(`(() => {
  const el = document.querySelector(".sf-hud__mini");
  const r = el.getBoundingClientRect();
  const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
  const hit = document.elementFromPoint(cx, cy);
  return { cx, cy, hitMini: !!hit && (hit === el || el.contains(hit)), hitTag: hit ? hit.tagName + "." + hit.className : null };
})()`);
const R = probe.rect;
const p1 = { x: Math.round(R.left + R.width * 0.72), y: Math.round(R.top + R.height * 0.28) };
const p2 = { x: Math.round(R.left + R.width * 0.3), y: Math.round(R.top + R.height * 0.7) };
const p3 = { x: Math.round(R.left + R.width * 0.55), y: Math.round(R.top + R.height * 0.45) };

let failed = 0;
const gate = (name, ok, detail) => {
  console.log(`${ok ? "GATE PASS" : "GATE FAIL"} ${name}: ${detail}`);
  if (!ok) failed = 1;
};

gate("(a) minimap wired into hud pointer layer",
  probe.inHud && probe.hasAttr && probe.pointerEvents === "auto" && hitTest.hitMini,
  `inHud=${probe.inHud} data-hud-hit=${probe.hasAttr} pointerEvents=${probe.pointerEvents} elementFromPoint=${hitTest.hitTag} hitInside=${hitTest.hitMini}`);

// (b) right-click -> moveTo at the projected point. Real CDP event: the
// browser hit-tests through hud CSS, which is exactly what died in VP2.
await evaluate("window.__port.world.__probeLog.length = 0");
await send("Input.dispatchMouseEvent", { type: "mousePressed", x: p1.x, y: p1.y, button: "right", buttons: 2, clickCount: 1 });
await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p1.x, y: p1.y, button: "right", buttons: 0, clickCount: 1 });
await sleep(200);
const cmdLog = await evaluate("window.__port.world.__probeLog");
const exp = project(p1.x, p1.y);
const moveTo = (cmdLog ?? []).filter((e) => e.cmd && e.cmd.type === "moveTo")[0];
const posOk = moveTo && Math.abs(moveTo.cmd.pos.x - exp.x) < 0.75 && Math.abs(moveTo.cmd.pos.y - exp.y) < 0.75;
gate("(b) right-click -> moveTo at projected map pos",
  !!moveTo && moveTo.id === probe.playerId && posOk,
  `cmds=${JSON.stringify(cmdLog ?? [])} expected≈(${exp.x.toFixed(2)},${exp.y.toFixed(2)}) playerId=${probe.playerId}`);

// (c) left-hold peek: press -> is-peek + rig.peek at p2; drag -> peek at p3;
// release -> both cleared.
await send("Input.dispatchMouseEvent", { type: "mousePressed", x: p2.x, y: p2.y, button: "left", buttons: 1, clickCount: 1 });
await sleep(150);
const peek1 = await evaluate(`(() => {
  const el = document.querySelector(".sf-hud__mini");
  const p = window.__port.view.rig.peek;
  return { isPeek: el.classList.contains("is-peek"), peek: p ? { x: p.x, z: p.z } : null };
})()`);
const exp2 = project(p2.x, p2.y);
const peek1Ok = peek1.isPeek && peek1.peek && Math.abs(peek1.peek.x - exp2.x) < 0.75 && Math.abs(peek1.peek.z - exp2.y) < 0.75;
gate("(c1) left-hold -> is-peek + camera peek engaged",
  peek1Ok,
  `isPeek=${peek1.isPeek} peek=${JSON.stringify(peek1.peek)} expected≈(${exp2.x.toFixed(2)},${exp2.y.toFixed(2)})`);

await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p3.x, y: p3.y, button: "left", buttons: 1 });
await sleep(150);
const peek2 = await evaluate(`window.__port.view.rig.peek ? { x: window.__port.view.rig.peek.x, z: window.__port.view.rig.peek.z } : null`);
const exp3 = project(p3.x, p3.y);
const peek2Ok = peek2 && Math.abs(peek2.x - exp3.x) < 0.75 && Math.abs(peek2.z - exp3.y) < 0.75;
gate("(c2) drag while held -> peek follows",
  peek2Ok,
  `peek=${JSON.stringify(peek2)} expected≈(${exp3.x.toFixed(2)},${exp3.y.toFixed(2)})`);

await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p3.x, y: p3.y, button: "left", buttons: 0, clickCount: 1 });
await sleep(150);
const peek3 = await evaluate(`(() => {
  const el = document.querySelector(".sf-hud__mini");
  const p = window.__port.view.rig.peek;
  return { isPeek: el.classList.contains("is-peek"), peek: !!p };
})()`);
gate("(c3) release -> peek cleared",
  !peek3.isPeek && !peek3.peek,
  `isPeek=${peek3.isPeek} peekHeld=${peek3.peek}`);

console.log(failed ? "RESULT: FAIL" : "RESULT: PASS (minimap pointer gate)");
cleanup();
process.exit(failed);
