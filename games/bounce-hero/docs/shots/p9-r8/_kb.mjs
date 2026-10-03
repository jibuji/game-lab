#!/usr/bin/env node
// P9-R8 · menu keyboard accessibility + focus retention, measured with REAL keyboard events.
//
// Two questions, one script, and the order matters: it is run once against the build as it stands
// (the "before" of backlog items B and C) and once after scripts/ui.js is changed. Without the before
// run the probe is just a thing that agrees with whatever is already in the file.
//
//   r8.a11y    every control the player can activate inside a MENU is reachable by Tab, carries an
//              accessible name, and answers Enter and Space. Measured by dispatching Tab/Enter/Space and
//              reading document.activeElement — not by grepping the markup, because a div with
//              tabindex="0" satisfies a grep and still fails the walk if something in between steals
//              focus. The TOP BAR is measured only for reachability: R5/R6 gave it role=button on a div
//              and that pattern is a preserved win this round does not touch, so counting it as a
//              "bare onclick" would fail forever against a decision the lead already made.
//   r8.focus   the HUD is rewritten whole (view.innerHTML = render(...)) on any state tick, which drops
//              DOM focus to <body>. The walk therefore forces a REAL rewrite between every two Tab
//              presses — the same innerHTML assignment local/src/hud.js does, verified by a marker
//              element that can only survive if no rewrite happened — and asserts that focus lands on
//              the same control afterwards. Any <body> in the middle of the sequence is a fail.
//
// The walk starts from the control immediately BEFORE the first menu control in DOM order, because
// sequential focus navigation in Chrome has a starting point: starting from <body> and pressing Tab
// once lands on the document, not on the first tabbable thing, and a probe that cannot tell the
// difference reports every menu as unreachable.
//
// Activation is checked with window.sendAction / window.declineRevive stubbed to recorders, so pressing
// Enter on a level tile cannot actually start that level halfway through the run. What is being tested
// is "does the key dispatch a click that reaches this control's handler", not what the handler does.
//
// Usage:
//   node docs/shots/p9-r8/_kb.mjs --w 2208 --h 968 --tag before-2208
//   node docs/shots/p9-r8/_kb.mjs --w 2208 --h 968 --tag after-2208
//   node docs/shots/p9-r8/_kb.mjs --w 390  --h 844 --tag after-phone
//   ... --no-rerender      the same walk with the forced rewrite switched off (isolates item C from item B)
import { mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = HERE;
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CDP_PORT = process.env.P9_CDP_PORT || "9462"; // own Chrome: never the shared 9222, never R7's 9452
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function parseArgs(argv) {
  const o = { w: 2208, h: 968, dsf: 1, tag: "kb", level: 1, render: true };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--w") o.w = +next();
    else if (a === "--h") o.h = +next();
    else if (a === "--tag") o.tag = next();
    else if (a === "--level") o.level = +next();
    else if (a === "--no-rerender") o.render = false;
    else throw new Error("unknown arg " + a);
  }
  return o;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null, seq = 0;
const pend = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 45000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
}
async function ensureChrome(opt) {
  try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1500) }); if (r.ok) return "existing"; } catch {}
  const profile = resolve(tmpdir(), `p9r8-chrome-${CDP_PORT}-${opt.w}x${opt.h}`);
  const child = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
    `--window-size=${Math.max(opt.w + 130, 520)},${opt.h + 30}`, "--force-device-scale-factor=1", "about:blank"],
    { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  for (let i = 0; i < 40; i++) { await sleep(250);
    try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) return "own"; } catch {} }
  throw new Error("own Chrome did not come up on " + CDP_PORT);
}
async function connect() {
  const r = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).json();
  ws = new WebSocket(r.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } });
}
const evalJs = async (sid, code) => {
  const r = await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid);
  if (r.result?.exceptionDetails) throw new Error("eval: " + (r.result.exceptionDetails.text || "") + " " + JSON.stringify(r.result.exceptionDetails.exception?.description || "").slice(0, 300));
  return r.result?.result?.value;
};
const evalJson = async (sid, expr) => { const v = await evalJs(sid, `JSON.stringify(${expr})`); return v == null ? null : JSON.parse(v); };
async function waitForExpr(sid, expr, timeoutMs = 25000) {
  const t0 = Date.now();
  for (;;) { let ok = false; try { ok = !!(await evalJs(sid, expr)); } catch { ok = false; }
    if (ok) return true; if (Date.now() - t0 > timeoutMs) throw new Error("waitFor timeout: " + expr); await sleep(250); }
}
async function ensureBh(sid, tries = 20) {
  for (let i = 0; i < tries; i++) { const ok = await evalJs(sid, "!!(window.__bh && window.__bh.ready)").catch(() => false);
    if (ok) { await sleep(500); return true; } await sleep(400); }
  throw new Error("window.__bh never came back (page kept reloading — another agent is editing watched files)");
}

// ---------- keys: real Input events, never element.focus() ----------
const VK = { Tab: 9, Enter: 13, Space: 32, Digit0: 48 };
const KEYOF = { Tab: "Tab", Enter: "Enter", Space: " ", Digit0: "0" };
async function key(sid, name) {
  const base = { modifiers: 0, windowsVirtualKeyCode: VK[name], nativeVirtualKeyCode: VK[name],
                 code: name === "Tab" ? "Tab" : name === "Enter" ? "Enter" : name === "Digit0" ? "Digit0" : "Space" };
  if (name === "Tab") {
    await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base, key: "Tab" }, sid);
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...base, key: "Tab" }, sid);
  } else {
    const text = name === "Enter" ? "\r" : name === "Digit0" ? "0" : " ";
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...base, key: KEYOF[name], text, unmodifiedText: text }, sid);
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...base, key: KEYOF[name] }, sid);
  }
  await sleep(80);
}

// ---------- the in-page part ----------
// ONE definition of "focusable", used both to build the expected order and to read the answer back, so
// the walk cannot pass by disagreeing with itself about what the tab ring contains. The element list is
// cached on the side because the answer has to be read AFTER a rewrite, when any query built before it
// is pointing at detached nodes.
const FOCUS_DEF = `window.__p9kb = {
  sel: 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])',
  _els: [],
  label(e) {
    const cls = (e.getAttribute("class") || "").trim();
    return e.dataset.k || e.id || cls || e.tagName.toLowerCase();
  },
  zone(e) {
    return (e.closest("#hud .topbar") || e.closest("#hud #coinplate")) ? "topbar" : "menu";
  },
  list() {
    const out = []; this._els = [];
    for (const e of document.querySelectorAll("#hud " + this.sel)) {
      if (e.disabled) continue;
      if (e.getClientRects().length === 0) continue;
      const cs = getComputedStyle(e);
      if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity <= 0.05) continue;
      this._els.push(e);
      out.push({ label: this.label(e), tag: e.tagName.toLowerCase(), zone: this.zone(e),
        role: e.getAttribute("role") || (e.tagName === "BUTTON" ? "button(UA)" : null),
        name: (e.getAttribute("aria-label") || e.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 46),
        tabindex: e.getAttribute("tabindex"), onclick: !!e.getAttribute("onclick"),
        ariaDisabled: e.getAttribute("aria-disabled") });
    }
    return out;
  },
  focusIdx(i) { const e = this._els[i]; if (!e) return null; e.focus({ preventScroll: true }); return this.label(e); },
  active() {
    const a = document.activeElement;
    if (!a || a === document.body) return { label: "BODY", tag: "body" };
    if (a === document.documentElement) return { label: "HTML", tag: "html" };
    return { label: this.label(a), tag: a.tagName.toLowerCase(), id: a.id || null,
             role: a.getAttribute("role") || (a.tagName === "BUTTON" ? "button(UA)" : null),
             connected: a.isConnected };
  },
  // what an audit finds: a bare div/span with an inline onclick and no role. Full-bleed dismiss scrims
  // are excluded — they are not controls, and ui.js marks them aria-hidden so that is stated, not guessed.
  bareClickables() {
    const out = [];
    for (const e of document.querySelectorAll("#hud div[onclick], #hud span[onclick]")) {
      if (e.getClientRects().length === 0) continue;
      if (e.getAttribute("aria-hidden") === "true") continue;
      const r = e.getBoundingClientRect();
      if (r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) continue;
      out.push({ label: this.label(e), cls: (e.getAttribute("class") || "").trim(), zone: this.zone(e),
                 w: +r.width.toFixed(0), h: +r.height.toFixed(0), role: e.getAttribute("role"),
                 name: e.getAttribute("aria-label") });
    }
    return out;
  },
  // force the real rewrite local/src/hud.js does. The marker is the proof: it is appended to #hud, then a
  // field that IS in clocks() changes and sync() runs; if the marker is still there, no rewrite happened
  // and the walk would be measuring nothing.
  rerender() {
    const hud = document.getElementById("hud");
    if (!hud) return { rewrote: false, why: "no #hud" };
    const m = document.createElement("span"); m.id = "__kb_marker"; hud.appendChild(m);
    const S = window.__bh.ctx.self.state;
    const before = JSON.stringify([S.coins, S.hp, S.round, S.combo]);
    S.coins = Math.round(S.coins ?? 0) + 1;
    window.__bh.hud.sync();
    if (window.__p9kb.undo) window.__p9kb.undo();
    const rewrote = !document.getElementById("__kb_marker");
    return { rewrote, coins: S.coins, before, after: JSON.stringify([S.coins, S.hp, S.round, S.combo]) };
  },
  undo() { const S = window.__bh.ctx.self.state; S.coins = Math.max(0, Math.round(S.coins ?? 0) - 1); },
  // activation is observed at the boundary the control actually reaches: the global action entry points
  // local/src/hud.js installs. Stubbed, not spied on, so a stray click cannot drive the game.
  stub() {
    if (this._orig) return "already";
    this._orig = { sendAction: window.sendAction, declineRevive: window.declineRevive };
    this._log = [];
    window.sendAction = (name, data) => { this._log.push("sendAction:" + name); };
    window.declineRevive = () => { this._log.push("declineRevive"); };
    this.on = true;
    document.addEventListener("click", (e) => { if (this.on) this._log.push("click:" + this.label(e.target.closest(this.sel) || e.target)); }, true);
    return "stubbed";
  },
  unstub() { if (!this._orig) return "none"; window.sendAction = this._orig.sendAction; window.declineRevive = this._orig.declineRevive; this._orig = null; this.on = false; return "restored"; },
  take() { const l = this._log || []; this._log = []; return l; }
};`;

// ---------- the walk ----------
async function walk(sid, opt, scene) {
  const all = await evalJson(sid, "window.__p9kb.list()");
  const firstMenu = all.findIndex((c) => c.zone === "menu");
  if (firstMenu < 0) return { scene, error: "no focusable control found inside the menu" };
  const targets = all.slice(firstMenu);
  // park the sequential-focus starting point on the control just before the first menu control
  if (firstMenu > 0) await evalJson(sid, `window.__p9kb.focusIdx(${firstMenu - 1})`);
  else await evalJs(sid, "document.activeElement && document.activeElement.blur && document.activeElement.blur()");
  await sleep(140);
  const stops = [];
  let rewrites = 0, missedRewrites = 0;
  for (let i = 0; i < targets.length; i++) {
    await key(sid, "Tab");
    if (opt.render) {
      const r = await evalJson(sid, "window.__p9kb.rerender()");
      if (r?.rewrote) rewrites++; else missedRewrites++;
    }
    const a = await evalJson(sid, "window.__p9kb.active()");
    stops.push({ i, want: targets[i].label, got: a.label, gotTag: a.tag, role: a.role, connected: a.connected, ok: a.label === targets[i].label });
  }
  if (opt.render) await evalJson(sid, "window.__p9kb.undo()");
  return {
    scene, all, targets: targets.length, stops, rewrites, missedRewrites,
    bodyStops: stops.filter((s) => s.got === "BODY" || s.got === "HTML").map((s) => s.i),
    mismatches: stops.filter((s) => !s.ok).map((s) => `stop ${s.i}: want ${s.want}, got ${s.got}`),
    reachable: stops.filter((s) => s.ok).length, of: targets.length,
    nameless: targets.filter((c) => !c.name).map((c) => c.label),
    notKeyboard: targets.filter((c) => c.tag !== "button" && !c.role).map((c) => `${c.label}(${c.tag})`),
  };
}

// Enter and Space must dispatch a click that reaches the control's action.
async function activation(sid, scene, limit = 40) {
  const all = await evalJson(sid, "window.__p9kb.list()");
  const menu = all.map((c, i) => ({ ...c, i })).filter((c) => c.zone === "menu");
  await evalJs(sid, "window.__p9kb.stub()");
  const out = [];
  for (const c of menu.slice(0, limit)) {
    const got = await evalJson(sid, `window.__p9kb.focusIdx(${c.i})`);
    if (got !== c.label) { out.push({ label: c.label, key: "-", fired: false, why: "could not focus by index" }); continue; }
    for (const k of ["Enter", "Space"]) {
      await evalJs(sid, "window.__p9kb.take()");
      await key(sid, k);
      const log = await evalJson(sid, "window.__p9kb.take()");
      const acted = (log || []).filter((x) => !x.startsWith("click:"));
      out.push({ label: c.label, key: k, fired: acted.length > 0, log: log || [] });
    }
  }
  const restored = await evalJson(sid, "window.__p9kb.unstub()");
  return { scene, checks: out, silent: out.filter((o) => !o.fired), stubRestored: restored };
}

// ---------- scenes ----------
const MENUS = {
  levels: async (sid) => { await evalJs(sid, "sendAction('menu',{m:'levels'})"); await sleep(600); },
  board: async (sid) => { await evalJson(sid, "sendAction('menu',{m:'board',tab:'level'})"); await sleep(1100); },
  help: async (sid) => { await evalJs(sid, "sendAction('menu',{m:'help'})"); await sleep(600); },
  paused: async (sid) => { await evalJs(sid, "sendAction('pause')"); await sleep(500); },
  cards: async (sid) => {
    await evalJson(sid, "__bh.setSpeed(4)");
    await evalJson(sid, "__bh.forceWave(3)");
    const t = await evalJson(sid, "__bh.target()");
    await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`);
    await evalJson(sid, "__bh.fire()").catch(() => {});
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) { const p = await evalJson(sid, "__bh.state().phase"); if (p === "cards") break; await sleep(250); }
    await sleep(600);
  },
  over: async (sid) => {
    // gameOver is reached from the wave-advance step (game.js:1380), so the run has to actually take a
    // shot: dropping hp to 0 while the game sits in the aim phase never gets there, and the scene
    // silently measures an empty menu.
    const t = await evalJson(sid, "__bh.target()");
    await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`).catch(() => {});
    await evalJson(sid, "__bh.setHp(1)").catch(() => {});
    await evalJson(sid, "__bh.fire()").catch(() => {});
    await sleep(400);
    await evalJson(sid, "__bh.setHp(0)").catch(() => {});
    const t0 = Date.now();
    while (Date.now() - t0 < 25000) { const p = await evalJson(sid, "__bh.state().phase"); if (p === "over") break; await sleep(250); }
    await sleep(600);
  },
};
const close = (sid) => evalJson(sid, "(() => { sendAction('menu',{m:''}); sendAction('pause'); return 1; })()").catch(() => {});

async function main() {
  const opt = parseArgs(process.argv);
  mkdirSync(OUT, { recursive: true });
  const chrome = await ensureChrome(opt);
  await connect();
  const a = await send("Target.createTarget", { url: URL_ });
  const targetId = a.result.targetId;
  const sid = (await send("Target.attachToTarget", { targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: opt.w, height: opt.h, deviceScaleFactor: opt.dsf, mobile: opt.w < 700 }, sid);
  await send("Emulation.setTouchEmulationEnabled", { enabled: opt.w < 700, maxTouchPoints: 5 }, sid).catch(() => {});
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
  await send("Page.bringToFront", {}, sid).catch(() => {});

  const report = { t: new Date().toISOString(), tag: opt.tag, viewport: { w: opt.w, h: opt.h },
                   rerenderEachTab: opt.render, chrome, scenes: [], fail: [] };
  try {
    await waitForExpr(sid, "document.readyState !== 'loading'");
    await waitForExpr(sid, "!!(window.__bh && window.__bh.ready)");
    await evalJs(sid, FOCUS_DEF);
    for (const scene of Object.keys(MENUS)) {
      await ensureBh(sid);
      await evalJs(sid, FOCUS_DEF).catch(() => {});
      await close(sid);
      await evalJson(sid, `__bh.startLevel(${opt.level})`);
      await evalJson(sid, "__bh.setSpeed(1)");
      await sleep(800);
      // the 0 key is the local build's devOpen switch (local/src/hud.js) — 20 open tiles instead of one,
      // so the walk has a long tail to lose focus in the middle of
      await key(sid, "Digit0").catch(() => {});
      let rec = { scene };
      try {
        await MENUS[scene](sid);
        const st = await evalJson(sid, "({phase:__bh.state().phase,menu:__bh.state().menu,paused:__bh.state().paused,hp:__bh.state().hp})");
        const bareAll = await evalJson(sid, "window.__p9kb.bareClickables()");
        const bare = bareAll.filter((b) => b.zone === "menu");
        const w = await walk(sid, opt, scene);
        const act = await activation(sid, scene);
        rec = { ...rec, state: st, bareTopbar: bareAll.filter((b) => b.zone === "topbar").map((b) => b.label), bareMenu: bare, ...w,
                activation: { checks: act.checks.length, silent: act.silent, stubRestored: act.stubRestored, detail: act.checks } };
        if (w.error) report.fail.push(`${scene}: ${w.error}`);
        else {
          if (w.missedRewrites) report.fail.push(`${scene}: the forced rewrite did not happen at ${w.missedRewrites} stop(s) — the walk proved nothing there`);
          if (w.mismatches.length) report.fail.push(`${scene}: tab order — ${w.mismatches.slice(0, 8).join("; ")}`);
          if (w.bodyStops.length) report.fail.push(`${scene}: focus fell to <body> at Tab stop(s) ${w.bodyStops.slice(0, 10).join(",")}`);
          if (w.reachable < w.of) report.fail.push(`${scene}: only ${w.reachable}/${w.of} menu controls reachable by Tab`);
          if (w.nameless.length) report.fail.push(`${scene}: ${w.nameless.length} menu control(s) with no accessible name: ${w.nameless.slice(0, 6).join(", ")}`);
        }
        if (act.silent.length) report.fail.push(`${scene}: ${act.silent.length} key activation(s) did nothing (${act.silent.slice(0, 6).map((s) => s.label + "/" + s.key).join(", ")})`);
        if (act.stubRestored !== "restored") report.fail.push(`${scene}: the action stub was not restored (${act.stubRestored})`);
        if (bare.length) report.fail.push(`${scene}: ${bare.length} bare div/span onclick control(s) in the menu: ${bare.map((b) => b.cls || b.label).join(", ")}`);
        console.log(`[kb] ${scene}: tab ${w.reachable ?? 0}/${w.of ?? 0} menu controls, rewrites ${w.rewrites ?? 0}, body stops ${JSON.stringify((w.bodyStops ?? []).slice(0, 8))}, silent keys ${act.silent.length}, bare onclick(menu) ${bare.length}, bare onclick(topbar) ${bareAll.length - bare.length}${w.error ? "  [" + w.error + "]" : ""}`);
      } catch (e) {
        rec = { scene, error: String(e && e.message || e) };
        report.fail.push(`${scene}: ${rec.error}`);
        console.error(`[kb] ${scene} FAILED: ${rec.error}`);
      }
      report.scenes.push(rec);
    }
    report.consoleErrors = await evalJson(sid, "__bh.errors()").catch(() => null);
  } finally {
    writeFileSync(resolve(OUT, `kb-${opt.tag}.json`), JSON.stringify(report, null, 2));
    await send("Target.closeTarget", { targetId }).catch(() => {});
  }
  const errN = Array.isArray(report.consoleErrors) ? report.consoleErrors.length : -1;
  for (const f of report.fail) console.error("[kb] FAIL: " + f);
  console.log(`[kb] done: ${report.fail.length} failure(s), consoleErrors=${JSON.stringify(report.consoleErrors)} -> ${OUT}`);
  process.exit(report.fail.length || errN > 0 ? 1 : 0);
}
main().catch((e) => { console.error("[kb] fatal:", e); process.exit(1); });
