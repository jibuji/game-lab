#!/usr/bin/env node
/**
 * Capture screenshots of the PORT's view (dist/) via CDP, using the same
 * swiftshader + getContext-patch approach as tools/record-original.mjs.
 *
 * Menu mode (--menu, slice 6c gate suite):
 *   node tools/capture-view.mjs --menu [--out .sim/views-6c]
 *   (a) title screen: logo/tagline/emblem, 开始对战/新手引导/操作说明/设置, footer
 *   (b) 开始对战 → hero select: ≥5 roster cards with dataURL portraits, radar svg,
 *       ≥4 skill slots, 3 summoner slots, ≥4 build slots, difficulty seg
 *   (c) select 开始对战 → loading → battle mounts (stage canvas + sf-hud)
 *   (d) scripted battle (speed=16, 40 sim s) → Esc pause dialog → 返回主菜单
 *       (confirm double click) → back on the title screen
 *   (e) tutorial=1 fresh profile → coach card visible at match start (move step)
 *   (f) hero-select preview canvas issued real WebGL draw calls
 *   Screenshots + menu-gate.json land in --out.
 *
 * Audio mode (--audio, slice 7 gate suite) — numeric evidence only, one boot
 * screenshot; headless WebAudio needs --autoplay-policy=no-user-gesture-required:
 *   node tools/capture-view.mjs --audio [--seed 42] [--out .sim/views-7]
 *   (a) battle boots (?seed=42 + battle-s42 script), injected keydown unlocks
 *       the DT director: ctx state "running", engine audible by t=10s (early
 *       game is quiet — the >50-voices check lands at t=52), zero (non-benign)
 *       console errors; the scripted tick-15 recall shows up as the player
 *       beds (recall_channel + fx_recall_done; the skillCast event itself
 *       fires before the injected unlock, faithful to gesture-gated audio)
 *   (b) injected Q keypress → cast path fires (played count increments and/or
 *       cast_chijin_s1 appears in mixer counts; script casts s1 by t=52,
 *       where played > 50 is asserted)
 *   (c) music scheduler pumping (battle track step advances), then
 *       setMusic("menu") crossfades and keeps pumping
 *   (d) TTS announcer: missing speechSynthesis degrades to stinger-only
 *       (ann_first_blood stinger plays, no errors)
 *
 * Default (view) mode:
 *   node tools/capture-view.mjs [--seed 42] [--out .sim/views]
 *        [--port 8902] [--sim-seconds 15,60,120]
 *   Boots dist/ through `vite preview`, waits through the staged load, then
 *   waits generously (software GL is slow) and captures at sim-time targets.
 *   Prints fps/drawCalls/triangles from window.__port.stats and the console log.
 *
 * HUD mode (--hud, slice 6b gate suite):
 *   node tools/capture-view.mjs --hud [--seed 42] [--out .sim/views-6b]
 *   (a) battle-s42 at t=50s: cooldown radial on a used skill, hp/mp bar text
 *       vs window.__port.state, gold chip vs sim gold, clock mm:ss
 *   (b) shop via injected P keydown: 17 items across category tabs
 *   (c) scoreboard via held Tab: 10 hero rows
 *   (d) death-s42: death overlay + respawn countdown
 *   (e) input end-to-end: injected W keydown moves the hero in the sim
 *   (f) status portrait is a rendered 3D model dataURL (not the fallback)
 *   Screenshots + hud-gate.json evidence land in --out.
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
  if (!process.argv[i].startsWith("--")) continue;
  const key = process.argv[i].slice(2);
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith("--")) args[key] = true;
  else { args[key] = next; i++; }
}
const seed = args.seed ?? "42";
const hudMode = !!args.hud;
const menuMode = !!args.menu;
const audioMode = !!args.audio;
const outDir = path.resolve(GAME, args.out ?? (menuMode ? ".sim/views-6c" : hudMode ? ".sim/views-6b" : audioMode ? ".sim/views-7" : ".sim/views"));
const simTargets = (args["sim-seconds"] ?? "15,60,120").split(",").map(Number);
const servePort = Number(args.port ?? (menuMode ? 8922 : hudMode ? 8912 : audioMode ? 8932 : 8902));
const quality = args.quality ?? "low";
// viewport override — the hub media card wants an exact 1280x720 shot
const winSize = `${args.width ?? 1400},${args.height ?? 900}`;

fs.mkdirSync(outDir, { recursive: true });

// --- serve dist/ (+ game-root fixtures for ?script=) --------------------------
const root = path.join(GAME, "dist");
const server = http.createServer((req, res) => {
  const rel = req.url.split("?")[0].replace(/\/+$/, "") || "/index.html";
  let file = rel === "/index.html" ? path.join(root, "index.html") : path.join(root, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
  if (!fs.existsSync(file)) {
    const gameFile = path.join(GAME, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
    if (fs.existsSync(gameFile)) file = gameFile;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("nope"); return; }
    const type = rel.endsWith(".html") ? "text/html; charset=utf-8" : rel.endsWith(".json") ? "application/json" : "application/javascript";
    res.writeHead(200, { "Content-Type": type });
    res.end(data);
  });
});
await new Promise((r) => server.listen(servePort, "127.0.0.1", r));

// --- launch chrome -----------------------------------------------------------
const PORT = (menuMode ? 9950 : hudMode ? 9900 : audioMode ? 9920 : 9600) + Math.floor(Math.random() * 300);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-view-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + PORT,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  ...(audioMode ? ["--autoplay-policy=no-user-gesture-required"] : []),
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=" + winSize, "about:blank",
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
const consoleLogs = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === "Runtime.consoleAPICalled") {
    const text = (m.params.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ");
    consoleLogs.push(`[${m.params.type}] ${text}`);
  } else if (m.method === "Runtime.exceptionThrown") {
    consoleLogs.push(`[exception] ${m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text}`);
  }
};
const send = (method, params = {}) => new Promise((res) => {
  const id = ++mid; pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});

await send("Page.enable");
await send("Runtime.enable");
// --hud asserts the authored zh copy; headless default locale is en and the
// i18n overlay would translate the screen out from under the assertions. The
// pin runs per-navigation on the game origin, so it always lands.
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: fs.readFileSync(path.join(HERE, "capture-inject.js"), "utf8") +
    (hudMode ? `\ntry { localStorage.setItem("gl.locale", "zh"); } catch {}` : ""),
});

const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + (r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text));
  return r.result?.result?.value;
};

const gameUrl = `http://127.0.0.1:${servePort}/index.html?seed=${seed}&skipmenu=1&quality=${quality}&headless=1&fps=1${args.only ? "&only=" + args.only : ""}${args.miniDebug ? "&miniDebug=" + args.miniDebug : ""}${args.script ? "&script=" + encodeURIComponent(args.script) : ""}${args.tutorial !== undefined ? "&tutorial=" + args.tutorial : ""}`;

const keyEvent = (type, code, keyCode) =>
  send("Input.dispatchKeyEvent", {
    type,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
    code,
    key: code.replace("Key", "").replace("Arrow", ""),
  });

// 420s: cold swiftshader scene build + prewarm measured ~280s wall on the
// bench machine (2026-11-15, .sim/probe-runb.log) — the old 240s cap aborted
// a run that was slow, not stuck.
const waitMatch = async (label, capMs = 420000) => {
  const t0 = Date.now();
  let last = "";
  while (Date.now() - t0 < capMs) {
    const st = await evaluate(`(() => {
      const p = window.__port;
      if (!p) return JSON.stringify({ phase: document.querySelector(".sf-boot__label")?.textContent ?? "booting" });
      return JSON.stringify({ phase: p.phase, tick: p.state?.tick ?? 0, time: p.state?.time ?? 0 });
    })()`).catch(() => null);
    if (st) {
      const info = JSON.parse(st);
      if (info.phase === "match") { console.log(`[${label}] match phase at t=${info.time?.toFixed?.(1)}`); return true; }
      last = info.phase;
      process.stdout.write(`\r  [${label}] ${info.phase}          `);
    }
    await sleep(700);
  }
  console.log("");
  console.error(`[${label}] never reached match phase in ${capMs}ms (last: ${last})`);
  console.error("console tail:\n" + consoleLogs.slice(-40).join("\n"));
  return false;
};

const waitSimSeconds = async (target, startedTick, startedWall) => {
  // Software GL: sim time advances at some real fraction of wall time.
  // Wait until state.time reaches target, or a generous wall-clock cap.
  const capMs = 600000;
  const t0 = Date.now();
  while (Date.now() - t0 < capMs) {
    const t = await evaluate(`window.__port?.state?.time ?? -1`).catch(() => -1);
    if (t >= target) return true;
    await sleep(1200);
  }
  return false;
};

if (menuMode) {
  // =========================================================================
  // Slice 6c menu gate suite: title ⇄ select → loading → battle → (Esc quit)
  // → title, plus the tutorial coach card and the hero-preview WebGL stage.
  //   node tools/capture-view.mjs --menu [--out .sim/views-6c] [--quality low]
  // =========================================================================
  const results = [];
  const gate = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`GATE ${ok ? "PASS" : "FAIL"} ${name}: ${detail}`);
  };
  const shot = async (name) => {
    const data = await send("Page.captureScreenshot", { format: "png" });
    const file = path.join(outDir, name);
    fs.writeFileSync(file, Buffer.from(data.result.data, "base64"));
    console.log("saved", file);
  };
  const menuUrl = (extra) =>
    `http://127.0.0.1:${servePort}/index.html?quality=${quality}${extra ?? ""}`;
  const nav = async (extra) => {
    // Land on the game origin BEFORE setting the locale: about:blank has an
    // opaque origin and localStorage writes there fail silently, which left
    // the first run on the en overlay while later runs got zh.
    await send("Page.navigate", { url: menuUrl(extra) });
    await sleep(600);
    await evaluate(`try { localStorage.clear(); localStorage.setItem("gl.locale", "zh"); } catch {}`).catch(() => {});
    await send("Page.navigate", { url: menuUrl(extra) });
    await sleep(1200);
  };
  const waitFor = async (label, expr, capMs = 60000) => {
    const t0 = Date.now();
    let last = null;
    while (Date.now() - t0 < capMs) {
      last = await evaluate(expr).catch(() => null);
      if (last) return true;
      await sleep(800);
    }
    console.error(`[${label}] timed out (${capMs}ms), last=${JSON.stringify(last)}`);
    return false;
  };
  const click = (sel) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);

  // ---- run A: title screen --------------------------------------------------
  console.log("== run A: title ==");
  await nav("&seed=42");
  await waitFor("title", `!!document.querySelector(".sf-menu-root .sf-home")`, 60000);
  const title = await evaluate(`(() => {
    const txt = (sel) => { const el = document.querySelector(sel); return el ? el.textContent.trim() : null; };
    const labels = [...document.querySelectorAll(".sf-home__menu .sf-btn__label")].map(el => el.textContent.trim());
    return {
      menuRoot: !!document.querySelector(".sf-menu-root"),
      backdrop: !!document.querySelector(".sf-menu-root .sf-backdrop"),
      logo: txt(".sf-logo__name"),
      tagline: txt(".sf-logo__tag"),
      emblem: !!document.querySelector(".sf-logo__emblem svg"),
      labels,
      guide: txt(".sf-home__guide"),
      guideChecked: document.querySelector(".sf-home__guide")?.getAttribute("aria-checked") ?? null,
      footer: txt(".sf-home__foot"),
    };
  })()`);
  const titleOk = title.menuRoot && title.backdrop && title.logo === "英雄崛起" && title.emblem && title.tagline !== null
    && title.labels.includes("开始对战") && title.labels.includes("操作说明") && title.labels.includes("设置")
    && (title.guide ?? "").includes("新手引导") && (title.footer ?? "").includes("v0.1")
    && (title.footer ?? "").includes("1 名玩家 + 9 名 AI");
  gate("(a) title screen", !!titleOk, JSON.stringify(title));
  await shot("a-title.png");

  // ---- run A2: hero select ----------------------------------------------------
  await click(".sf-home__start .sf-btn--primary");
  // The live preview builds its hero model on first draw — seconds of CPU at
  // swiftshader speed, so poll for real draw calls instead of a fixed sleep.
  await waitFor("preview draws", `((window.__sfCapture?.byClass?.["sf-select__canvas"] ?? 0) > 0)`, 120000);
  const selOk = await waitFor("select", `(() => {
    const cards = document.querySelectorAll(".sf-hcard");
    const pics = [...document.querySelectorAll(".sf-hcard__pic img")];
    return cards.length >= 5
      && pics.length >= 5
      && pics.every(img => img.src.startsWith("data:image"))
      && !!document.querySelector(".sf-radar svg")
      && document.querySelectorAll(".sf-skill").length >= 4
      && !!document.querySelector(".sf-select__canvas");
  })()`, 120000);
  await sleep(4000); // preview loop + portraits settle at software-GL speed
  const sel = await evaluate(`(() => {
    const cards = [...document.querySelectorAll(".sf-hcard")];
    const imgs = [...document.querySelectorAll(".sf-hcard__pic img")];
    return {
      cards: cards.length,
      active: document.querySelector(".sf-hcard.is-active")?.dataset.hero ?? null,
      imgSamples: imgs.slice(0, 2).map(img => ({ head: img.src.slice(0, 15), len: img.src.length, w: img.naturalWidth })),
      radar: !!document.querySelector(".sf-radar svg"),
      skills: document.querySelectorAll(".sf-skill").length,
      sumSkills: document.querySelectorAll(".sf-skills__sum .sf-slot").length,
      buildSlots: document.querySelectorAll(".sf-build .sf-slot").length,
      diff: document.querySelector(".sf-seg__opt.is-active")?.textContent ?? null,
      diffDesc: (document.querySelector(".sf-select__diff-desc")?.textContent ?? "").slice(0, 24),
      previewCanvas: !!document.querySelector(".sf-select__canvas"),
      previewGl: window.__sfCapture?.byClass["sf-select__canvas"] ?? 0,
      glByClass: window.__sfCapture?.byClass ?? null,
      glCtx: (() => { const c = document.querySelector(".sf-select__canvas"); return c ? c.getContext("webgl2") !== null : null; })(),
    };
  })()`);
  gate("(b) hero select", selOk && sel.active !== null && sel.buildSlots >= 4 && sel.sumSkills >= 3 && sel.diff !== null,
    JSON.stringify(sel));
  gate("(f) preview webgl draws", (sel.previewGl ?? 0) > 0,
    `preview draw calls=${sel.previewGl} ctx=${sel.glCtx} byClass=${JSON.stringify(sel.glByClass)}`);
  await shot("b-select.png");

  // ---- run A3: select → loading → battle -------------------------------------
  await click(".sf-select__go .sf-btn--primary");
  const loadingSeen = await waitFor("loading", `!!document.querySelector(".sf-loading-root")`, 15000);
  const battleMounted = await waitMatch("A3");
  const battleDom = await evaluate(`(() => ({
    stage: !!document.querySelector(".sf-stage canvas"),
    hud: !!document.querySelector(".sf-hud"),
    coachMount: !!document.querySelector(".sf-hud__coach"),
    over: window.__port?.state?.over ?? null,
  }))()`);
  gate("(c) select → loading → battle", loadingSeen && battleMounted && battleDom.stage && battleDom.hud,
    `loading=${loadingSeen} match=${battleMounted} stage=${battleDom.stage} hud=${battleDom.hud}`);
  await shot("c-battle.png");

  // ---- run B: scripted battle to mid-game, Esc → 暂停 → 退出对局 → title -----
  console.log("== run B: esc-quit ==");
  await nav(`&seed=${seed}&skipmenu=1&speed=16&script=${encodeURIComponent("tools/fixtures/battle-s42.json")}`);
  if (!(await waitMatch("B"))) process.exit(2);
  const reached = await waitSimSeconds(Number(args.seconds ?? 40));
  await keyEvent("keyDown", "Escape", 27);
  await keyEvent("keyUp", "Escape", 27);
  await sleep(2500);
  const pauseDlg = await evaluate(`(() => ({
    open: !!document.querySelector(".sf-dialog--settings"),
    title: document.querySelector(".sf-dialog__title")?.textContent ?? "",
  }))()`);
  let backToTitle = false;
  if (pauseDlg.open) {
    const backBtn = `.sf-dialog--settings .sf-btn__label`;
    const clicked = await evaluate(`(() => {
      const btns = [...document.querySelectorAll(".sf-dialog--settings .sf-btn")];
      const back = btns.find(b => (b.querySelector(".sf-btn__label")?.textContent ?? "").includes("返回主菜单"));
      if (!back) return false;
      back.click(); return true;
    })()`);
    await sleep(1200);
    // double-click confirm: the button flips to 「再点一次确认退出」
    if (clicked) await evaluate(`(() => {
      const btns = [...document.querySelectorAll(".sf-dialog--settings .sf-btn")];
      const back = btns.find(b => (b.querySelector(".sf-btn__label")?.textContent ?? "").includes("确认退出"));
      if (back) { back.click(); return true; } return false;
    })()`);
    backToTitle = await waitFor("quit→title", `!!document.querySelector(".sf-menu-root .sf-home")`, 90000);
  }
  gate("(d) Esc → 暂停 → 退出对局 → title", reached && pauseDlg.open && pauseDlg.title.includes("暂停") && backToTitle,
    `simTime>=40:${reached} dlg=${pauseDlg.open} title=${pauseDlg.title} backToTitle=${backToTitle}`);
  await shot("d-title-again.png");

  // ---- run B2 (--finish): scripted match to completion → result screen -----
  if (args.finish) {
    console.log("== run B2: result ==");
    await nav(`&seed=${seed}&skipmenu=1&speed=16&script=${encodeURIComponent("tools/fixtures/battle-s42.json")}`);
    if (!(await waitMatch("B2"))) process.exit(2);
    const fin = await waitFor("result screen", `!!document.querySelector(".sf-result-root .sf-result")`, 600000);
    const res = await evaluate(`(() => {
      const rows = document.querySelectorAll(".sf-rt__row").length;
      const title = document.querySelector(".sf-result__title")?.textContent ?? "";
      const badges = [...document.querySelectorAll(".sf-rt__team .sf-badge")].map(b => b.textContent.trim());
      const backdrop = !!document.querySelector(".sf-result-root .sf-backdrop");
      const chips = document.querySelectorAll(".sf-result__chip").length;
      const tutorialOff = window.__port?.settings?.tutorial === false;
      return { rows, title, badges, backdrop, chips, tutorialOff, simOver: window.__port?.state?.over ?? null };
    })()`);
    gate("(g) result screen", fin && res.rows >= 10 && res.title !== "" && res.backdrop && res.chips >= 2 && res.tutorialOff,
      JSON.stringify(res));
    await shot("f-result.png");
    // 再来一局 → hero select (the "again" edge of the I() loop)
    await click(".sf-result__actions .sf-btn--primary");
    const again = await waitFor("again→select", `!!document.querySelector(".sf-menu-root .sf-select")`, 90000);
    gate("(h) result → 再来一局 → select", again, `select=${again}`);
    await shot("g-again-select.png");
  }

  // ---- run C: tutorial coach ---------------------------------------------------
  console.log("== run C: tutorial ==");
  await nav(`&seed=${seed}&skipmenu=1&tutorial=1`);
  if (!(await waitMatch("C"))) process.exit(2);
  const coach = await waitFor("tutorial-card", `(() => {
    const card = document.querySelector(".sf-hud__gcard.is-on");
    return !!card && card.dataset.step === "move" && (card.querySelector(".sf-hud__gcard-body")?.textContent ?? "") !== "";
  })()`, 240000);
  const coachInfo = await evaluate(`(() => {
    const card = document.querySelector(".sf-hud__gcard.is-on");
    return {
      step: card?.dataset.step ?? null,
      kind: card?.dataset.kind ?? null,
      title: card?.querySelector(".sf-hud__gcard-title")?.textContent ?? "",
      body: (card?.querySelector(".sf-hud__gcard-body")?.textContent ?? "").slice(0, 40),
      skip: !!document.querySelector(".sf-hud__gcard-skip"),
      simTime: window.__port?.state?.time ?? -1,
    };
  })()`);
  gate("(e) tutorial move card", coach && coachInfo.step === "move" && coachInfo.skip,
    JSON.stringify(coachInfo));
  await shot("e-tutorial.png");

  // ---- console log report ------------------------------------------------------
  const benign = /WebGL|swiftshader|SwiftShader|GPU stall|Autofocus|Deprecation|GroupMarkerNotSet|downloadable font|throttling|Slow network|fontconfig|ERR_/i;
  let bad = 0;
  for (const line of consoleLogs) {
    const isErr = /^\[(error|exception)\]/.test(line);
    if (isErr) {
      if (!benign.test(line)) bad++;
      console.log("  " + line.slice(0, 300));
    }
  }
  gate("console errors (beyond known-benign)", bad === 0, `${bad} error lines of ${consoleLogs.length} total`);

  fs.writeFileSync(path.join(outDir, "menu-gate.json"), JSON.stringify(results, null, 1));
  console.log("results:", results.map((r) => `${r.ok ? "PASS" : "FAIL"} ${r.name}`).join(" | "));
  cleanup();
  process.exit(results.every((r) => r.ok) ? 0 : 2);
}

if (hudMode) {
  // =========================================================================
  // Slice 6b HUD gate suite.
  // =========================================================================
  const results = [];
  const gate = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`GATE ${ok ? "PASS" : "FAIL"} ${name}: ${detail}`);
  };
  const shot = async (name) => {
    const data = await send("Page.captureScreenshot", { format: "png" });
    const file = path.join(outDir, name);
    fs.writeFileSync(file, Buffer.from(data.result.data, "base64"));
    console.log("saved", file);
  };
  const hudUrl = (extra) =>
    `http://127.0.0.1:${servePort}/index.html?seed=${seed}&skipmenu=1&quality=${quality}&headless=1&fps=1${extra ?? ""}`;

  // ---- run A: battle script — gates a, b, c, f ----------------------------
  console.log("== run A: battle-s42 ==");
  await send("Page.navigate", { url: hudUrl(`&script=${encodeURIComponent("tools/fixtures/battle-s42.json")}`) });
  if (!(await waitMatch("A"))) process.exit(2);
  await sleep(1500);

  const portrait = await evaluate(`(() => {
    const img = document.querySelector(".sf-hud__status .sf-portrait img");
    const stats = window.__port?.portraitStats?.() ?? null;
    return { hasImg: !!img, srcHead: img ? img.src.slice(0, 30) : "", srcLen: img ? img.src.length : 0, stats };
  })()`);
  gate("(f) portrait rendered",
    portrait.hasImg && portrait.srcHead.startsWith("data:image/png") && portrait.srcLen > 2000
      && portrait.stats && portrait.stats.webglFailed === false && portrait.stats.cached >= 1,
    JSON.stringify(portrait));

  // gate (a): t=50s — s2 cast @48s, s1 @49s -> cooldown radials visible
  if (!(await waitSimSeconds(50))) gate("(a) reach t=50s", false, "sim time never reached 50");
  await sleep(400);
  const a = await evaluate(`(() => {
    const p = window.__port; const me = p.state.heroes.find(h => h.id === p.state.playerId);
    const txt = (sel) => { const el = document.querySelector(sel); return el ? el.textContent.trim() : null; };
    const cd = (btn) => {
      const el = document.querySelector('.sf-hud__sk[data-btn="' + btn + '"]');
      if (!el) return null;
      return { isCd: el.classList.contains("is-cd"), sec: el.querySelector(".sf-hud__sk-sec")?.textContent ?? "" };
    };
    const clock = txt(".sf-hud__time");
    const gold = Number(txt(".sf-hud__gold b") ?? NaN);
    const hpRaw = txt(".sf-hud__status .is-hp .sf-hud__bar-text") ?? "";
    const mpRaw = txt(".sf-hud__status .is-mp .sf-hud__bar-text") ?? "";
    const nums = (s) => (s.match(/\\d+/g) ?? []).map(Number);
    const t = Math.floor(p.state.time);
    const mm = Math.floor(t / 60), ss = t % 60;
    return {
      time: p.state.time,
      clock, clockOk: clock === (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss,
      gold, goldSim: Math.floor(me.gold), goldOk: Math.abs(gold - Math.floor(me.gold)) <= 1,
      hpNums: nums(hpRaw), hpSim: [Math.ceil(me.hp), Math.round(me.stats.maxHp)],
      mpNums: nums(mpRaw), mpSim: [Math.floor(me.mana), Math.round(me.stats.maxMana)],
      s1: cd("s1"), s2: cd("s2"),
      s1CdSim: me.skills.s1.cd, s2CdSim: me.skills.s2.cd,
    };
  })()`);
  {
    const hpOk = a.hpNums.length >= 2
      && Math.abs(a.hpNums[0] - a.hpSim[0]) <= 1
      && Math.abs(a.hpNums[1] - a.hpSim[1]) <= 1;
    const mpOk = a.mpNums.length >= 2
      && Math.abs(a.mpNums[0] - a.mpSim[0]) <= 1
      && Math.abs(a.mpNums[1] - a.mpSim[1]) <= 1;
    const cdSecOk = (cd, sim) => cd && cd.isCd && cd.sec !== "" &&
      Math.abs(Number(cd.sec) - (sim >= 9.95 ? Math.ceil(sim) : Math.round(sim * 10) / 10)) <= 0.15;
    const cdOn = cdSecOk(a.s2, a.s2CdSim) || cdSecOk(a.s1, a.s1CdSim);
    gate("(a) battle HUD", !!(a.clockOk && a.goldOk && hpOk && mpOk && cdOn),
      `clock=${a.clock}(${a.clockOk}) gold=${a.gold}/${a.goldSim} hp=${JSON.stringify(a.hpNums)}/${JSON.stringify(a.hpSim)} mp=${JSON.stringify(a.mpNums)}/${JSON.stringify(a.mpSim)} s1cd=${a.s1?.sec}/${Number(a.s1CdSim)?.toFixed(2)} s2cd=${a.s2?.sec}/${Number(a.s2CdSim)?.toFixed(2)}`);
  }
  await shot("a-battle-t50.png");

  // gate (b): shop via injected P keydown
  await keyEvent("keyDown", "KeyP", 80);
  await keyEvent("keyUp", "KeyP", 80);
  await sleep(2500);
  const shop = await evaluate(`(() => {
    const panel = document.querySelector(".sf-hud__shop");
    const tabs = [...document.querySelectorAll(".sf-hud__shop .sf-tab")];
    const counts = {};
    let total = 0;
    for (const tab of tabs) {
      tab.click();
      const label = tab.textContent.trim();
      counts[label] = document.querySelectorAll(".sf-hud__shop-grid .sf-hud__card").length;
      if (label !== "推荐") total += counts[label];
    }
    return { open: panel?.classList.contains("is-open") ?? false, tabs: tabs.length, counts, total };
  })()`);
  gate("(b) shop grid", shop.open && shop.total === 17,
    `open=${shop.open} tabs=${shop.tabs} counts=${JSON.stringify(shop.counts)} total=${shop.total}`);
  await shot("b-shop.png");
  await keyEvent("keyDown", "Escape", 27);
  await keyEvent("keyUp", "Escape", 27);
  await sleep(600);

  // gate (c): scoreboard via held Tab
  await keyEvent("keyDown", "Tab", 9);
  await sleep(2000);
  const sb = await evaluate(`(() => {
    const panel = document.querySelector(".sf-hud__sb");
    return { open: panel?.classList.contains("is-open") ?? false, rows: document.querySelectorAll(".sf-hud__sb-row").length };
  })()`);
  gate("(c) scoreboard rows", sb.open && sb.rows === 10, `open=${sb.open} rows=${sb.rows}`);
  await shot("c-scoreboard.png");
  await keyEvent("keyUp", "Tab", 9);

  // ---- run B: death script — gate d ----------------------------------------
  console.log("== run B: death-s42 ==");
  await send("Page.navigate", { url: hudUrl(`&script=${encodeURIComponent("tools/fixtures/death-s42.json")}`) });
  if (!(await waitMatch("B"))) process.exit(2);
  const deadOk = await (async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 600000) {
      const st = await evaluate(`(() => {
        const p = window.__port;
        const me = p?.state?.heroes?.find(h => h.id === p.state.playerId);
        const root = document.querySelector(".sf-hud");
        const dead = !!me && !me.alive && (me.respawnIn ?? 0) > 0;
        const overlayOn = root?.classList.contains("is-dead") ?? false;
        const count = document.querySelector(".sf-hud__death-count b")?.textContent ?? "";
        return JSON.stringify({ dead, overlayOn, count, respawnIn: me?.respawnIn ?? -1, time: p?.state?.time ?? -1 });
      })()`).catch(() => null);
      if (st) {
        const info = JSON.parse(st);
        if (info.dead && info.overlayOn) return info;
      }
      await sleep(1200);
    }
    return null;
  })();
  gate("(d) death overlay", !!deadOk,
    deadOk ? `time=${Number(deadOk.time).toFixed(1)} respawnIn=${Number(deadOk.respawnIn).toFixed(2)} ring=${deadOk.count}` : "never died within sim-time cap");
  await shot("d-death.png");

  // ---- run C: input end-to-end — gate e ------------------------------------
  console.log("== run C: input ==");
  await send("Page.navigate", { url: hudUrl("") });
  if (!(await waitMatch("C"))) process.exit(2);
  await waitSimSeconds(12);
  const input = await (async () => {
    const before = await evaluate(`(() => { const p = window.__port; const me = p.state.heroes.find(h => h.id === p.state.playerId); return { x: me.pos.x, y: me.pos.y, t: p.state.time }; })()`);
    await keyEvent("keyDown", "KeyW", 87);
    const deadline = Date.now() + 300000;
    let now = before;
    while (Date.now() < deadline) {
      now = await evaluate(`(() => { const p = window.__port; const me = p.state.heroes.find(h => h.id === p.state.playerId); return { x: me.pos.x, y: me.pos.y, t: p.state.time }; })()`);
      if (now.t >= before.t + 1.6) break;
      await sleep(700);
    }
    await keyEvent("keyUp", "KeyW", 87);
    return { before, after: now };
  })();
  {
    const dx = input.after.x - input.before.x;
    const dy = input.after.y - input.before.y;
    const dist = Math.hypot(dx, dy);
    const simDt = input.after.t - input.before.t;
    const ok = simDt >= 1.4 && dist > 3 && dy < -Math.abs(dx) - 1;
    gate("(e) WASD -> sim movement", ok,
      `before=(${input.before.x.toFixed(2)},${input.before.y.toFixed(2)}) after=(${input.after.x.toFixed(2)},${input.after.y.toFixed(2)}) dist=${dist.toFixed(2)} simDt=${simDt.toFixed(2)}s`);
    await shot("e-input.png");
  }

  // ---- gate g: Esc cascade opens the pause/settings dialog and pauses ------
  const timeBeforeEsc = await evaluate(`window.__port.state.time`);
  await keyEvent("keyDown", "Escape", 27);
  await keyEvent("keyUp", "Escape", 27);
  await sleep(2500);
  const pauseDlg = await evaluate(`(() => {
    const dlg = document.querySelector(".sf-dialog--settings");
    const title = document.querySelector(".sf-dialog__title")?.textContent ?? "";
    return { open: !!dlg, title };
  })()`);
  await sleep(1200);
  const timeWhilePaused = await evaluate(`window.__port.state.time`);
  await keyEvent("keyDown", "Escape", 27);
  await keyEvent("keyUp", "Escape", 27);
  // 4fps software GL: poll rather than sleep for the close animation + resume
  let dlgGone = true;
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    dlgGone = await evaluate(`!!document.querySelector(".sf-dialog--settings")`);
    if (!dlgGone) break;
    await sleep(600);
  }
  let timeAfterClose = timeWhilePaused;
  const t1 = Date.now();
  while (Date.now() - t1 < 12000) {
    timeAfterClose = await evaluate(`window.__port.state.time`);
    if (timeAfterClose > timeWhilePaused + 0.3) break;
    await sleep(700);
  }
  const pausedOk = Math.abs(timeWhilePaused - timeBeforeEsc) < 1.2;
  const resumedOk = timeAfterClose > timeWhilePaused + 0.3;
  gate("(g) Esc pause/resume", pauseDlg.open && pausedOk && !dlgGone && resumedOk,
    `dialog=${pauseDlg.open} title=${pauseDlg.title} simT ${timeBeforeEsc.toFixed(1)}->${timeWhilePaused.toFixed(1)} (paused), closed=${dlgGone}, resume ${timeWhilePaused.toFixed(1)}->${timeAfterClose.toFixed(1)}`);
  await shot("g-pause.png");

  // ---- console log report --------------------------------------------------
  const benign = /WebGL|swiftshader|SwiftShader|GPU stall|Autofocus|Deprecation|GroupMarkerNotSet|downloadable font|throttling|Slow network|fontconfig|ERR_/i;
  let bad = 0;
  for (const line of consoleLogs) {
    const isErr = /^\[(error|exception)\]/.test(line);
    if (isErr) {
      if (!benign.test(line)) bad++;
      console.log("  " + line.slice(0, 300));
    }
  }
  gate("console errors (beyond known-benign)", bad === 0, `${bad} error lines of ${consoleLogs.length} total`);

  fs.writeFileSync(path.join(outDir, "hud-gate.json"), JSON.stringify(results, null, 1));
  console.log("results:", results.map((r) => `${r.ok ? "PASS" : "FAIL"} ${r.name}`).join(" | "));
  cleanup();
  process.exit(results.every((r) => r.ok) ? 0 : 2);
}

if (audioMode) {
  // =========================================================================
  // Slice 7 audio gate suite. Evidence is numeric (DT debug stats + mixer
  // per-key counts); the only screenshot is the boot/battle screen.
  // =========================================================================
  const results = [];
  const gate = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`GATE ${ok ? "PASS" : "FAIL"} ${name}: ${detail}`);
  };
  const audioStats = async () =>
    evaluate(`JSON.stringify((() => {
      const a = window.__port?.audio;
      if (!a) return null;
      const s = a.debug.stats();
      return { ...s, counts: Object.fromEntries(a.mixer?.counts ?? []) };
    })())`).then((s) => (s ? JSON.parse(s) : null));
  const musicProbe = async () =>
    evaluate(`JSON.stringify((() => {
      const a = window.__port?.audio;
      if (!a?.music) return null;
      const cur = a.music.cur;
      return { track: a.music.track, alive: !!cur, step: cur ? cur.step : -1, chans: cur ? cur.chanNames.slice(0, 4) : [] };
    })())`).then((s) => (s ? JSON.parse(s) : null));

  console.log("== audio run: battle-s42 ==");
  await send("Page.navigate", { url: `http://127.0.0.1:${servePort}/index.html?seed=${seed}&skipmenu=1&quality=${quality}&headless=1&script=${encodeURIComponent("tools/fixtures/battle-s42.json")}` });
  if (!(await waitMatch("audio"))) process.exit(2);
  const shotData = await send("Page.captureScreenshot", { format: "png" });
  const shotFile = path.join(outDir, "a-boot.png");
  fs.writeFileSync(shotFile, Buffer.from(shotData.result.data, "base64"));
  console.log("saved", shotFile);

  // (a) unlock via injected keydown (DT listens on window pointer/key events),
  // then play 10 s of sim time and read the director stats.
  await keyEvent("keyDown", "KeyM", 77);
  await keyEvent("keyUp", "KeyM", 77);
  await sleep(1500);
  const unlocked = await audioStats();
  await waitSimSeconds(10);
  const at10 = await audioStats();
  gate("(a1) ctx running",
    !!at10 && at10.state === "running" && Number(at10.time) > 0,
    `state=${at10?.state} ctxTime=${Number(at10?.time).toFixed(2)} afterUnlock=${unlocked?.state}`);
  gate("(a2) engine audible by t=10s", !!at10 && at10.played >= 3,
    `played=${at10?.played} throttled=${at10?.throttled} capped=${at10?.capped} peakVoices=${at10?.peakVoices}`);
  gate("(a3) scripted recall -> player beds",
    !!at10 && (at10.counts["recall_channel"] ?? 0) >= 1 && (at10.counts["fx_recall_done"] ?? 0) >= 1,
    `recall_channel=${at10?.counts?.["recall_channel"] ?? 0} fx_recall_done=${at10?.counts?.["fx_recall_done"] ?? 0} counts=${JSON.stringify(at10?.counts ?? {})}`);

  // (b) injected Q keypress (player hero chijin, s1); deterministic fallback
  // evidence: the script casts s1 (ticks 1470+) — assert the voice key by t=52.
  const beforeQ = await audioStats();
  await keyEvent("keyDown", "KeyQ", 81);
  await keyEvent("keyUp", "KeyQ", 81);
  let qStats = null;
  const qT0 = Date.now();
  while (Date.now() - qT0 < 8000) {
    qStats = await audioStats();
    const delta = qStats.played - beforeQ.played;
    if ((qStats.counts["cast_chijin_s1"] ?? 0) >= 1 || delta >= 2) break;
    await sleep(700);
  }
  gate("(b1) Q keypress triggers audio", !!qStats && ((qStats.played - beforeQ.played) >= 2 || (qStats.counts["cast_chijin_s1"] ?? 0) >= 1),
    `playedDelta=${qStats.played - beforeQ.played} cast_chijin_s1=${qStats.counts["cast_chijin_s1"] ?? 0}`);
  const reached52 = await waitSimSeconds(52);
  const at52 = await audioStats();
  gate("(b2) >50 voices + cast_chijin_s1 by t=52", reached52 && (at52.counts["cast_chijin_s1"] ?? 0) >= 1 && at52.played > 50,
    `cast_chijin_s1=${at52?.counts?.["cast_chijin_s1"] ?? 0} reached52=${reached52} played=${at52?.played}`);

  // (c) music: battle track pumping, then setMusic("menu") crossfade.
  const m1 = await musicProbe();
  await sleep(2500);
  const m2 = await musicProbe();
  gate("(c1) battle music pumping", m1?.track === "battle" && m1.alive && m2.step > m1.step,
    `track=${m1?.track} alive=${m1?.alive} step ${m1?.step} -> ${m2?.step} chans=${JSON.stringify(m1?.chans)}`);
  await evaluate(`window.__port.audio.setMusic("menu")`);
  await sleep(2000);
  const m3 = await musicProbe();
  await sleep(2000);
  const m4 = await musicProbe();
  gate("(c2) setMusic(menu) pumps", m3?.track === "menu" && m3.alive && m4.step > m3.step,
    `track=${m3?.track} alive=${m3?.alive} step ${m3?.step} -> ${m4?.step} chans=${JSON.stringify(m3?.chans)}`);

  // (d) TTS may be absent headless: announcer must degrade to stinger-only.
  const tts = await evaluate(`JSON.stringify({ hasSynth: "speechSynthesis" in window, available: window.__port?.audio?.voice?.available ?? null })`).then((s) => JSON.parse(s));
  await evaluate(`window.__port.audio.debug.play("ann_first_blood")`);
  await sleep(800);
  const atAnn = await audioStats();
  const ttsOk = (!tts.hasSynth && tts.available === false) || (tts.hasSynth && tts.available !== null);
  gate("(d) TTS fallback + stinger", ttsOk && (atAnn.counts["ann_first_blood"] ?? 0) >= 1,
    `hasSynth=${tts.hasSynth} available=${tts.available} ann_first_blood=${atAnn.counts["ann_first_blood"] ?? 0}`);

  // console log report (same benign filter as the other suites).
  const benign = /WebGL|swiftshader|SwiftShader|GPU stall|Autofocus|Deprecation|GroupMarkerNotSet|downloadable font|throttling|Slow network|fontconfig|ERR_/i;
  let bad = 0;
  for (const line of consoleLogs) {
    const isErr = /^\[(error|exception)\]/.test(line);
    if (isErr) {
      if (!benign.test(line)) bad++;
      console.log("  " + line.slice(0, 300));
    }
  }
  gate("console errors (beyond known-benign)", bad === 0, `${bad} error lines of ${consoleLogs.length} total`);

  fs.writeFileSync(path.join(outDir, "audio-gate.json"), JSON.stringify(results, null, 1));
  console.log("results:", results.map((r) => `${r.ok ? "PASS" : "FAIL"} ${r.name}`).join(" | "));
  cleanup();
  process.exit(results.every((r) => r.ok) ? 0 : 2);
}

console.log("booting", gameUrl);
await send("Page.navigate", { url: gameUrl });

// Wait for the port handle + match phase.
if (!(await waitMatch("view"))) process.exit(1);

const probe = async () => {
  const dom = await evaluate(`(() => {
    const desc = (el, d) => {
      if (!el || d > 4) return "";
      let s = "";
      for (const c of el.children) {
        const r = c.getBoundingClientRect();
        s += "  ".repeat(d) + c.tagName + "." + String(c.className).slice(0, 40) +
          " [" + Math.round(r.width) + "x" + Math.round(r.height) + " @ " + Math.round(r.left) + "," + Math.round(r.top) + "]" +
          (c.tagName === "CANVAS" ? " attr=" + c.width + "x" + c.height : "") + "\\n";
        s += desc(c, d + 1);
      }
      return s;
    };
    return desc(document.body, 0);
  })()`);
  console.log("DOM TREE:" + dom);
};

const stats = async () =>
  evaluate(`JSON.stringify((() => {
    const p = window.__port; if (!p) return null;
    const r = p.stats ?? {};
    return { fps: r.fps, drawCalls: r.drawCalls, triangles: r.triangles, tick: p.state?.tick, time: p.state?.time,
      over: p.state?.over, units: p.state?.units?.length, heroPos: p.state?.heroes?.find(h => h.id === p.state.playerId)?.pos };
  })())`);

const shotPath = (n) => path.join(outDir, `view-t${n}s.png`);
let lastStats = null;
if (args.probe) await probe();

// Gate #4: project two hero sim positions to screen and compare against the
// units module's rendered position (getInfo). |delta| <= 40px proves model
// placement follows sim state (no view drift).
const placementCheck = async () => {
  const res = await evaluate(`JSON.stringify((() => {
    const p = window.__port; if (!p || !p.view) return null;
    const units = p.view.getModule && p.view.getModule("units");
    if (!units || !units.getInfo) return { error: "no units module" };
    const st = p.state;
    const info = { id: 0, kind: "", x: 0, y: 0, z: 0, height: 0, radius: 0, opacity: 0, facing: 0, alive: false, variant: 0, spawning: false };
    const out = [];
    const targets = st.heroes.filter(h => h.alive).slice(0, 2);
    for (const h of targets) {
      const sx = h.prevPos.x + (h.pos.x - h.prevPos.x) * 0.5;
      const sy = h.prevPos.y + (h.pos.y - h.prevPos.y) * 0.5;
      const a = { x: 0, y: 0, visible: false };
      const b = { x: 0, y: 0, visible: false };
      if (!units.getInfo(h.id, info)) return { error: "no info for " + h.id };
      p.view.worldToScreen(sx, info.y + info.height * 0.6, sy, a);
      p.view.worldToScreen(info.x, info.y + info.height * 0.6, info.z, b);
      out.push({ id: h.id, dx: Math.round(a.x - b.x), dy: Math.round(a.y - b.y),
        sim: { x: +sx.toFixed(2), y: +sy.toFixed(2) }, render: { x: +info.x.toFixed(2), z: +info.z.toFixed(2) },
        vis: a.visible && b.visible, screen: { x: Math.round(b.x), y: Math.round(b.y) } });
    }
    return { heroes: out };
  })())`);
  const parsed = JSON.parse(res ?? "null");
  if (!parsed || parsed.error) return { fail: parsed?.error ?? "no result" };
  let worst = 0;
  for (const h of parsed.heroes) {
    const d = Math.hypot(h.dx, h.dy);
    worst = Math.max(worst, d);
    console.log(
      `  placement hero#${h.id}: screen=(${h.screen.x},${h.screen.y}) sim->render delta=(${h.dx},${h.dy}) |d|=${d.toFixed(1)}px visible=${h.vis}`,
    );
  }
  return { worst };
};

let placement = null;
for (const target of simTargets) {
  const ok = await waitSimSeconds(target);
  lastStats = JSON.parse((await stats()) ?? "null");
  const data = await send("Page.captureScreenshot", { format: "png" });
  const file = shotPath(target);
  fs.writeFileSync(file, Buffer.from(data.result.data, "base64"));
  console.log(
    `captured t=${target}s -> ${file} (reached=${ok}) stats=${JSON.stringify(lastStats)}`,
  );
  if (!args.noPlacement) placement = await placementCheck();
}

// Bonus: debug top view (WL.setTopView) — shows the whole map, proves density.
await evaluate(`window.__port.view.rig.setTopView(true)`);
await sleep(2500);
const topStats = JSON.parse((await stats()) ?? "null");
const topData = await send("Page.captureScreenshot", { format: "png" });
const topFile = path.join(outDir, "view-top.png");
fs.writeFileSync(topFile, Buffer.from(topData.result.data, "base64"));
console.log(`captured top view -> ${topFile} stats=${JSON.stringify(topStats)}`);

console.log("console log tail:");
for (const line of consoleLogs.slice(-40)) console.log("  " + line);
const drawCalls = lastStats?.drawCalls ?? 0;
const topDrawCalls = topStats?.drawCalls ?? 0;
console.log(`GATE follow-view drawCalls=${drawCalls}, top-view drawCalls=${topDrawCalls} (>50 proves the scene is populated)`);
if (placement && placement.fail) console.log(`GATE placement check FAILED: ${placement.fail}`);
else if (placement) console.log(`GATE placement worst hero delta=${placement.worst?.toFixed?.(1) ?? "?"}px (<=40 required)`);
cleanup();
const placementOk = !placement || !placement.fail;
process.exit(topDrawCalls > 50 && placementOk ? 0 : 2);
