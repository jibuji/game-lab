#!/usr/bin/env node
// P9-R1 evidence helper — UI-state screenshots at any viewport + motion-proof frame series + scale calibration.
// Lives under docs/shots/p9-r1/ because this round's write surface allows only scripts/ui.js, local/index.html
// and docs/{logs/P9-r1.md,shots/p9-r1/**}.
//
// Fully self-contained over Chrome's browser-level CDP WebSocket (no dependency on the shared web-access
// proxy, which has been flapping under parallel agents): the tab, the viewport emulation, the evals and the
// screenshots all run on ONE attached session, so a screenshot can never come from another agent's tab.
// Every PNG is checked against the emulated viewport size as a wrong-tab guard.
//
// Usage:
//   node docs/shots/p9-r1/_vp-capture.mjs --w 390 --h 844 --tag phone --scenes start,aim,volley,card,boss,gameover,revive,result,help,levels,board,paused
//   node docs/shots/p9-r1/_vp-capture.mjs --w 1280 --h 720 --tag desk --scenes start,help,levels
//   node docs/shots/p9-r1/_vp-capture.mjs --motion --tag motion    (4-frame series during a volley, sha256 manifest)
//   node docs/shots/p9-r1/_vp-capture.mjs --calib --tag calib      (nameplate scale calibration pair)
import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = HERE;
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CDP_PORT = process.env.CDP_PORT || 9333; // default: our OWN Chrome, not the shared 9222
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function parseArgs(argv) {
  const o = { w: 1280, h: 720, dsf: 2, tag: "shot", scenes: [], motion: false, calib: false, level: 1 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--w") o.w = +next();
    else if (a === "--h") o.h = +next();
    else if (a === "--dsf") o.dsf = +next();
    else if (a === "--tag") o.tag = next();
    else if (a === "--level") o.level = +next();
    else if (a === "--scenes") o.scenes = next().split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--motion") o.motion = true;
    else if (a === "--calib") o.calib = true;
    else throw new Error("unknown arg " + a);
  }
  return o;
}

// ---------- browser-level CDP ----------
let ws = null, seq = 0;
const pend = new Map();
// Start our own headless Chrome on CDP_PORT: parallel agents share the 9222 instance and their
// stale tabs/windows make Page.captureScreenshot ambiguous (observed: screenshots of another
// agent's tab). An own instance makes every screenshot unambiguous.
// R2: Emulation.setDeviceMetricsOverride reliably blanks the compositor in headless=new here
// (observed 2026-09-30: identical blank PNGs across game states, fresh instance or not). So the own
// Chrome is started with --window-size = the requested viewport instead (same path that makes
// tools/capture.mjs work), the override is skipped, and touch emulation keeps pointer:coarse true.
async function ensureChrome(opt) {
  try {
    const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1500) });
    if (r.ok) return null; // already running
  } catch {}
  const profile = resolve(tmpdir(), `p9r1-chrome-${CDP_PORT}-${opt.w}x${opt.h}`); // per-size profile: Chrome restores stale window bounds from a reused one
  const child = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
    // pad past Chrome's minimum window (500 wide): the window just hosts the emulated viewport
    `--window-size=${Math.max(opt.w + 130, 520)},${opt.h + 30}`, "--force-device-scale-factor=1", "about:blank",
  ], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try {
      const r2 = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (r2.ok) return child;
    } catch {}
  }
  throw new Error(`own Chrome did not come up on port ${CDP_PORT}`);
}
async function connect() {
  let url = process.env.CDP_BROWSER_WS;
  if (!url) {
    const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
    const j = await r.json();
    url = j.webSocketDebuggerUrl || `ws://127.0.0.1:${CDP_PORT}/devtools/browser`;
  }
  await new Promise((res, rej) => {
    ws = new WebSocket(url);
    const t = setTimeout(() => rej(new Error("browser WS timeout " + url)), 8000);
    ws.addEventListener("open", () => { clearTimeout(t); res(); });
    ws.addEventListener("error", (e) => { clearTimeout(t); rej(new Error("browser WS error " + (e.message || ""))); });
    ws.addEventListener("message", (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); }
    });
  });
}
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 20000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
}

// ---------- per-tab session ----------
async function openGameTab(url, w, h, dsf, emu = true) {
  const a = await send("Target.createTarget", { url });
  const targetId = a.result.targetId;
  const at = await send("Target.attachToTarget", { targetId, flatten: true });
  const sid = at.result.sessionId;
  await send("Page.enable", {}, sid);
  await send("Runtime.enable", {}, sid);
  if (emu) await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dsf, mobile: w < 700 }, sid);
  await send("Emulation.setTouchEmulationEnabled", { enabled: emu && w < 700, maxTouchPoints: 5 }, sid).catch(() => {}); // pointer:coarse without touching the compositor
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
  await send("Page.bringToFront", {}, sid).catch(() => {});
  return { targetId, sid };
}
async function evalJs(sid, code) {
  const r = await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid);
  if (r.result?.exceptionDetails) throw new Error("eval: " + (r.result.exceptionDetails.text || "") + " " + JSON.stringify(r.result.exceptionDetails.exception?.description || "").slice(0, 300));
  return r.result?.result?.value;
}
const evalJson = async (sid, expr) => {
  const v = await evalJs(sid, `JSON.stringify(${expr})`);
  return v == null ? null : JSON.parse(v);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForExpr(sid, expr, timeoutMs = 20000, intervalMs = 250) {
  const t0 = Date.now();
  for (;;) {
    let ok = false;
    try { ok = !!(await evalJs(sid, expr)); } catch { ok = false; }
    if (ok) return true;
    if (Date.now() - t0 > timeoutMs) throw new Error(`waitFor timeout (${timeoutMs}ms): ${expr}`);
    await sleep(intervalMs);
  }
}
async function pollJson(sid, expr, pred, { timeoutMs = 45000, intervalMs = 120, what = expr } = {}) {
  const t0 = Date.now();
  for (;;) {
    let last = null;
    try { last = await evalJson(sid, expr); } catch { last = null; }
    if (pred(last)) return last;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll timeout: ${what} (last=${JSON.stringify(last)?.slice(0, 160)})`);
    await sleep(intervalMs);
  }
}
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");

// Own-session screenshot + wrong-tab guard (PNG IHDR vs emulated viewport).
// R2: fromSurface:false returns a frozen blank frame for background tabs in this Chrome build
// (identical blank PNG across game states/instances), so capture the browser surface instead.
async function shotOwn(sid, file, expectW, expectH) {
  const r = await send("Page.captureScreenshot", { format: "png", fromSurface: true }, sid);
  const buf = Buffer.from(r.result.data, "base64");
  writeFileSync(file, buf);
  const pngW = buf.readUInt32BE(16), pngH = buf.readUInt32BE(20);
  const dims = { pngW, pngH, expectW, expectH, match: pngW === expectW && pngH === expectH };
  if (!dims.match) console.error(`[vp] DIMENSION MISMATCH ${file}: got ${pngW}x${pngH}, expected ${expectW}x${expectH} (surface shot; crop afterwards if the page rect matches)`);
  return { file, bytes: buf.length, sha: sha(file), ...dims };
}

// ---------- game driving (real input paths through window.__bh / sendAction) ----------
async function freshRun(sid, level, speed = 1) {
  await evalJson(sid, `__bh.startLevel(${level})`);
  await evalJson(sid, `__bh.setSpeed(${speed})`);
  await sleep(700);
}
const waitPhase = (sid, phases, timeoutMs = 45000) =>
  pollJson(sid, "__bh.state().phase", (v) => phases.includes(v), { timeoutMs, what: `phase in ${phases}` });
async function aimAndFire(sid) {
  const target = await evalJson(sid, "__bh.target()");
  if (!target) throw new Error("no monster to aim at");
  await evalJson(sid, `__bh.aimTo({x:${target.x},z:${target.z}})`);
  const fire = await evalJson(sid, "__bh.fire()");
  if (!fire?.ok) throw new Error("fire failed " + JSON.stringify(fire));
  return { target, fire };
}

async function drive(scene, sid, opt) {
  const note = {};
  switch (scene) {
    case "wall": { // regression: pin the hero to the far-left lane — the status plate (wider than the hero) must clamp on screen
      await freshRun(sid, opt.level, 1);
      note.moved = await evalJson(sid, `(() => { let h = null; for (const o of __bh.ctx.objects.values()) if (o.sprite && !o.parent && !o.vector) h = o; if (!h) return false; h.feetPosition.x = -3; return { x: h.feetPosition.x }; })()`);
      await sleep(700);
      break;
    }
    case "start": await freshRun(sid, opt.level, 1); await sleep(1100); break;
    case "aim": {
      await freshRun(sid, opt.level, 1);
      const target = await evalJson(sid, "__bh.target()");
      if (!target) throw new Error("no monster");
      note.target = target;
      await evalJson(sid, `__bh.aimTo({x:${target.x},z:${target.z}})`);
      await sleep(800);
      break;
    }
    case "volley": {
      await freshRun(sid, opt.level, 1);
      note.fire = await aimAndFire(sid);
      await pollJson(sid, "__bh.state().flyingBalls", (v) => v > 0, { timeoutMs: 5000, intervalMs: 80, what: "flying" });
      await sleep(200);
      break;
    }
    case "hit": {
      await freshRun(sid, opt.level, 1);
      note.fire = await aimAndFire(sid);
      note.hit = await pollJson(sid, "({combo:__bh.state().combo})", (v) => v && v.combo > 0, { timeoutMs: 10000, intervalMs: 60, what: "hit" });
      break;
    }
    case "card": {
      await freshRun(sid, opt.level, 4);
      await evalJson(sid, "__bh.forceWave(3)");
      note.fire = await aimAndFire(sid);
      await waitPhase(sid, ["cards"], 60000);
      await sleep(800);
      break;
    }
    case "boss": {
      await freshRun(sid, opt.level, 4);
      let boss = null;
      for (let attempt = 1; attempt <= 4 && !boss; attempt++) {
        await evalJson(sid, "__bh.forceWave(9)");
        if ((await evalJson(sid, "__bh.state()")).boss) { boss = true; break; }
        await aimAndFire(sid).catch(() => {});
        await waitPhase(sid, ["aim", "cards", "over", "win"], 60000).catch(() => {});
        const s = await evalJson(sid, "__bh.state()");
        if (s.phase === "cards") { await evalJson(sid, "__bh.demoStep()"); await sleep(300); }
        if ((await evalJson(sid, "__bh.state()")).boss) boss = true;
        note.attempt = attempt;
      }
      if (!boss) throw new Error("no boss in 4 attempts");
      note.boss = await evalJson(sid, "__bh.state().boss");
      await evalJson(sid, "__bh.setSpeed(1)");
      await sleep(2400); // boss landing + banner
      break;
    }
    case "revive": {
      await freshRun(sid, opt.level, 4);
      await evalJson(sid, "__bh.setHp(0)");
      await aimAndFire(sid);
      await pollJson(sid, "(__bh.setHp(0), __bh.state().phase)", (v) => v === "over", { timeoutMs: 60000, intervalMs: 100, what: "over" });
      await evalJson(sid, "__bh.setSpeed(1)");
      await sleep(700);
      break;
    }
    case "result": {
      await drive("revive", sid, opt);
      await evalJs(sid, "window.declineRevive()");
      await sleep(600);
      break;
    }
    case "help": await freshRun(sid, opt.level, 1); await evalJs(sid, "sendAction('menu',{m:'help'})"); await sleep(500); break;
    case "levels": await freshRun(sid, opt.level, 1); await evalJs(sid, "sendAction('menu',{m:'levels'})"); await sleep(500); break;
    case "board": await freshRun(sid, opt.level, 1); await evalJs(sid, "sendAction('menu',{m:'board',tab:'level'})"); await sleep(900); break;
    case "paused": await freshRun(sid, opt.level, 1); await evalJs(sid, "sendAction('pause')"); await sleep(400); break;
    default: throw new Error("unknown scene " + scene);
  }
  return note;
}

async function main() {
  const opt = parseArgs(process.argv);
  mkdirSync(OUT, { recursive: true });
  const chrome = await ensureChrome(opt);
  const chromeSrc = chrome ? `own-chrome:${CDP_PORT}` : `existing-chrome:${CDP_PORT}`;
  console.log(`[vp] browser: ${chromeSrc}`);
  await connect();
  // Always emulate the requested viewport (Playwright-proven path); the own window just hosts it.
  const emu = true;
  const tab = await openGameTab(URL_, opt.w, opt.h, opt.dsf, emu);
  await waitForExpr(tab.sid, "document.readyState !== 'loading'", 20000);
  await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 20000);
  const manifest = { t: new Date().toISOString(), chrome: chromeSrc, viewport: { w: opt.w, h: opt.h, dsf: opt.dsf }, tag: opt.tag, shots: [] };

  try {
    if (opt.calib) {
      await freshRun(tab.sid, 1, 1);
      await sleep(600);
      const info = await evalJson(tab.sid, `(() => { const c=__bh.ctx; const out=[]; for (const o of c.objects.values()) { if (o.vector && o.parent) { const m=c.getObject(o.parent); out.push({id:o.id, scale:o.scale, fp:{...o.feetPosition}, mScale:m&&m.scale, mfp:m&&{...m.feetPosition}}); } } return out.slice(0,4); })()`);
      const pxm = await evalJson(tab.sid, `(() => { const p1=__bh.worldToScreen({x:-1,y:0,z:-4.5}), p2=__bh.worldToScreen({x:0,y:0,z:-4.5}); return (p2.u-p1.u)*innerWidth; })()`);
      console.log("[calib] labels:", JSON.stringify(info));
      console.log("[calib] px per 1.0m:", pxm);
      manifest.calib = { labels: info, pxPerMeter: pxm };
      let f = resolve(OUT, `${opt.tag}_calib_scale1.png`);
      manifest.shots.push(await shotOwn(tab.sid, f, opt.w * opt.dsf, opt.h * opt.dsf));
      await evalJson(tab.sid, `(() => { const c=__bh.ctx; for (const o of c.objects.values()) if (o.vector && o.parent) o.scale=4; return true; })()`);
      await sleep(500);
      f = resolve(OUT, `${opt.tag}_calib_scale4.png`);
      manifest.shots.push(await shotOwn(tab.sid, f, opt.w * opt.dsf, opt.h * opt.dsf));
    } else if (opt.motion) {
      await freshRun(tab.sid, opt.level, 1);
      await aimAndFire(tab.sid);
      await pollJson(tab.sid, "__bh.state().flyingBalls", (v) => v > 0, { timeoutMs: 5000, intervalMs: 80, what: "flying" });
      for (let i = 0; i < 4; i++) {
        const st = await evalJson(tab.sid, "({t:__bh.state().t, flying:__bh.state().flyingBalls, combo:__bh.state().combo, coins:__bh.state().coins})");
        const f = resolve(OUT, `${opt.tag}_frame${i}.png`);
        manifest.shots.push({ ...(await shotOwn(tab.sid, f, opt.w * opt.dsf, opt.h * opt.dsf)), state: st });
        await sleep(650);
      }
    } else {
      for (const scene of opt.scenes) {
        try {
          await send("Page.bringToFront", {}, tab.sid).catch(() => {});
          const note = await drive(scene, tab.sid, opt);
          const st = await evalJson(tab.sid, "({phase:__bh.state().phase, round:__bh.state().round, hp:__bh.state().hp, monsters:__bh.state().monsterCount, boss:__bh.state().boss, menu:__bh.state().menu, cards:__bh.state().cards})");
          const f = resolve(OUT, `${opt.tag}_${scene}.png`);
          manifest.shots.push({ scene, ...(await shotOwn(tab.sid, f, opt.w * opt.dsf, opt.h * opt.dsf)), state: st, note });
          console.log(`[vp] ${scene}: ${f} phase=${st.phase} round=${st.round}`);
        } catch (e) {
          manifest.shots.push({ scene, error: e.message });
          console.error(`[vp] ${scene} FAILED: ${e.message}`);
        }
      }
    }
  } finally {
    manifest.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    writeFileSync(resolve(OUT, `run-${opt.tag}.json`), JSON.stringify(manifest, null, 2));
    appendFileSync(resolve(OUT, "runs.jsonl"), JSON.stringify({ t: new Date().toISOString(), tag: opt.tag, ...manifest }) + "\n");
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
  }
  const failed = manifest.shots.filter((s) => s.error).length;
  const dimBad = manifest.shots.filter((s) => s.match === false).length;
  console.log(`[vp] done: ${manifest.shots.length - failed} shot(s), ${failed} failed, ${dimBad} wrong-tab suspect(s) -> ${OUT}`);
  process.exit(failed || dimBad ? 1 : 0);
}
main().catch((e) => { console.error("[vp] fatal:", e); process.exit(1); });
