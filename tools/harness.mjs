#!/usr/bin/env node
/**
 * Game harness — how a critic agent actually *plays* the game.
 *
 *   node tools/harness.mjs serve                 start the dev server
 *   node tools/harness.mjs shot  <out.png>       load the game and screenshot
 *   node tools/harness.mjs run   <scenario.mjs>  run a scripted play session
 *   node tools/harness.mjs look  <img.png> --prompt "..."
 *   node tools/harness.mjs ask   <img1> [img2 ...] --prompt-file p.md
 *
 * A scenario file default-exports  async (ctx) => {...}  and receives:
 *   page    CDP page (click/move/evaluate/screenshot)
 *   shot    (name) => writes shots/<name>.png and returns the path
 *   state   () => window.ZOO.state()
 *   advance (seconds) => deterministic fast-forward
 *   sleep   (ms)
 *   pickPlant(typeId, col, row)  plants via a REAL click on the packet + cell
 *   say     (text) => console + file log
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { Browser, sleep as cdpSleep, ROOT } from "./cdp.mjs";
import { askVlm } from "./vlm.mjs";
import { acquireBrowserSlot, releaseAllSlots, MAX_BROWSERS } from "./browser-lock.mjs";

const GAME_URL = process.env.ZOO_URL || "http://127.0.0.1:5180/";

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) args[key] = true;
      else {
        args[key] = next;
        i++;
      }
    } else args._.push(a);
  }
  return args;
}

/* ------------------------------------------------------------------ */
/* dev server                                                          */
/* ------------------------------------------------------------------ */
export async function ensureServer(url = GAME_URL) {
  const port = new URL(url).port || "5173";
  try {
    const r = await fetch(url, { method: "HEAD" });
    if (r.ok || r.status === 405) return true;
  } catch {}
  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  const child = spawn(process.execPath, [viteBin, "--port", port, "--strictPort", "--host", "127.0.0.1"], {
    cwd: ROOT,
    stdio: ["ignore", "ignore", "ignore"],
    detached: false,
  });
  child.unref?.();
  for (let i = 0; i < 120; i++) {
    await cdpSleep(300);
    try {
      const r = await fetch(url, { method: "HEAD" });
      if (r.ok || r.status === 405) return true;
    } catch {}
  }
  throw new Error(`dev server did not come up at ${url}`);
}

/* ------------------------------------------------------------------ */
/* session                                                             */
/* ------------------------------------------------------------------ */
export async function withGame(fn, opts = {}) {
  await ensureServer(opts.url);
  const width = opts.width ?? 1600;
  const height = opts.height ?? 900;
  const slot = await acquireBrowserSlot(opts.label ?? "scenario");
  let browser = null;
  try {
    browser = await Browser.launch({ width, height });
  } catch (err) {
    slot.release();
    throw err;
  }
  const page = await browser.newPage();
  await page.goto(opts.url ?? GAME_URL, { timeoutMs: 30000 });
  await page.waitForFunction("window.__READY__ === true", { timeoutMs: 40000 }).catch(() => {});
  await cdpSleep(500);

  // Report which GL backend we got, so a silent fallback to software is visible.
  const glInfo = await page
    .evaluate(
      `const c=document.createElement('canvas');const g=c.getContext('webgl2');if(!g)return {mode:'none'};` +
        `const d=g.getExtension('WEBGL_debug_renderer_info');const r=d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER);` +
        `return {mode:/swiftshader|software|llvmpipe/i.test(r)?'software':'gpu', renderer:r};`,
    )
    .catch(() => ({ mode: "unknown" }));
  if (glInfo.mode !== "gpu") {
    console.log(`  ! GL backend is "${glInfo.mode}" (${glInfo.renderer ?? ""}) — software rendering is slow`);
  }

  // The game opens on a title screen with a dim overlay, exactly as PvZ does.
  // Anything that wants to look at the BOARD must get past it first, or every
  // screenshot is a darkened title card.
  if (opts.autoStart !== false) {
    const started = await page
      .evaluate("return window.ZOO.startLevel ? window.ZOO.startLevel() : (window.ZOO.game.begin(), {phase:'playing'});")
      .catch(() => null);
    if (started) await cdpSleep(350);
  }

  const logs = [];
  /** Every capture, stamped with whether it was actually a frame of the game. */
  const shots = [];
  /** Every distinct "not a gameplay frame" reason seen this run, for the tally. */
  const _warned = new Set();
  /** ...and which of them have already been explained to the reader. */
  const _explained = new Set();

  /**
   * A file edit under the dev server triggers a full page reload, which wipes
   * `window.ZOO` and silently invalidates any state a scenario was tracking.
   * Every harness call waits for the game to be back before acting, so a long
   * critic run survives a builder landing a change mid-test.
   */
  const ensureReady = async () => {
    for (let i = 0; i < 60; i++) {
      const ok = await page.evaluate("return typeof window.ZOO !== 'undefined' && window.__READY__ === true;").catch(() => false);
      if (ok) return true;
      await cdpSleep(250);
    }
    throw new Error("game never became ready (window.ZOO missing)");
  };

  /**
   * Run game code in the page, waiting for readiness first.
   * Retries once: a dev-server reload can land between the readiness check and
   * the evaluate, which is common while builders are actively editing.
   */
  const run = async (code) => {
    for (let attempt = 0; ; attempt++) {
      await ensureReady();
      try {
        return await page.evaluate(code);
      } catch (err) {
        if (attempt >= 1) throw err;
        await cdpSleep(400);
      }
    }
  };

  /** Reload-safe: a builder landing a change mid-run must not kill the test. */
  const state = () => run("return window.ZOO.state();");
  const advance = (s) => run(`window.ZOO.advance(${s}); return true;`);

  const shot = async (name) => {
    const out = path.isAbsolute(name) ? name : path.join(ROOT, "shots", name);
    await ensureReady().catch(() => {});
    // Did the render loop actually run between the last frame and this one?
    // The comment here used to PROMISE this check and never perform it, which
    // is how three agents, in three different sessions, each ended up holding
    // a flat 6,305-byte "screenshot" of nothing — identical size, identical
    // image — with no warning at all. A dev-server reload racing the capture
    // is the usual cause, and with several agents editing src/ concurrently it
    // is the COMMON cause. If the clock did not move, the page is mid-reload
    // and the compositor is about to hand back an empty buffer.
    const t0 = await page.evaluate("return (window.ZOO && window.ZOO.state) ? window.ZOO.state().elapsed : null;").catch(() => null);
    await page
      .evaluate(
        `new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => { window.__zooFrame = window.ZOO.state().elapsed; r(true); })))`,
      )
      .catch(() => {});
    await cdpSleep(60);
    const loopRan = await page.evaluate("return window.__zooFrame;").catch(() => null);
    const pausedNow = await page.evaluate("return !!(window.ZOO && window.ZOO.loop && window.ZOO.loop.paused);").catch(() => null);
    const loopStalled =
      typeof t0 === "number" && typeof loopRan === "number" && !pausedNow && loopRan <= t0;
    if (loopStalled) {
      console.log(`  ~ ${path.basename(out)}: the render loop did not advance (${t0} -> ${loopRan}); a reload is probably in flight`);
    }

    // ── Refuse to photograph a menu and call it the game ──────────────
    // A screenshot taken with a full-screen overlay up is a dimmed, blurred
    // board behind a title card. It is not a bad frame of the game; it is not
    // a frame OF the game. One such picture, file-named "huge-wall", was used
    // as evidence in a blind comparison against a real PvZ gameplay capture
    // and the judge duly reported our FEEL and COMPOSITION as far worse than
    // they are. The information is cheap to obtain and impossible to recover
    // from the picture afterwards, so it is stamped onto every shot.
    const context = await page
      .evaluate(`(() => {
        const s = window.ZOO?.screenState?.() ?? {};
        const st = window.ZOO?.state?.() ?? {};
        return {
          overlay: !!s.overlayVisible,
          overlayText: (s.overlayText || "").slice(0, 80),
          phase: st.phase ?? null,
          plants: st.plants?.length ?? null,
          zombies: st.zombies?.length ?? null,
          projectiles: st.projectiles ?? null,
        };
      })()`)
      .catch(() => null);

    // ── Refuse to photograph NOTHING ──────────────────────────────────
    // A game-state check cannot catch a blank render: the state is perfectly
    // healthy while the frame is a flat colour. The heuristic is file size,
    // and the margin is enormous rather than marginal — a real 1600x900 frame
    // of this game measured 383 KB to 1.4 MB, while a flat one measured 6,305
    // bytes. A blank frame handed to a vision judge is worse than no frame,
    // because it produces a confident number about nothing. Retake once, then
    // say so loudly rather than quietly shipping it.
    const FLAT_BYTES = 25000;
    let bytes = 0;
    const capture = async () => {
      await page.screenshot(out);
      bytes = fs.existsSync(out) ? fs.statSync(out).size : 0;
    };
    await capture();
    let flat = bytes > 0 && bytes < FLAT_BYTES;
    if (flat) {
      console.log(`  ~ ${path.basename(out)} came back ${bytes} bytes — a flat colour, not a frame. Retaking.`);
      await cdpSleep(400);
      await page
        .evaluate("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))")
        .catch(() => {});
      await cdpSleep(120);
      await capture();
      flat = bytes > 0 && bytes < FLAT_BYTES;
      if (flat) {
        console.log(`  ! ${path.basename(out)} is STILL ${bytes} bytes. Do not use this file — delete it before judging anything.`);
      }
    }

    if (context) {
      const bad = [];
      if (flat) bad.push(`the capture is blank (${bytes} bytes)`);
      if (context.overlay) bad.push(`an overlay is up ("${context.overlayText}")`);
      if (context.phase && context.phase !== "playing") bad.push(`phase is "${context.phase}"`);
      if (context.plants === 0) bad.push("the board is empty");
      // Report each DISTINCT reason once, then a tally. A scenario that takes
      // nine shots of a deliberately empty board was printing the same warning
      // nine times, which trains you to scroll past warnings — and the ones
      // that matter are the ones you stop reading.
      for (const reason of bad) _warned.add(reason);
      if (bad.length) {
        const fresh = bad.filter((r) => !_explained.has(r));
        for (const r of fresh) {
          _explained.add(r);
          console.log(`  ! NOT A GAMEPLAY FRAME — ${r} (this is now suppressed for the rest of the run; see the tally below)`);
          if (r.startsWith("an overlay")) {
            console.log("      Screenshotting a menu and comparing it to gameplay will under-score this");
            console.log("      game's feel and composition for no reason. Dismiss the overlay first:");
            console.log("      window.ZOO.startLevel(null, seed), or await ZOO.screenState().overlayVisible === false.");
          }
          if (r.startsWith("the board is empty")) {
            console.log("      (correct and expected for a scenario that tests with no plants — the warning is about the");
            console.log("       PICTURE not the game; only ab-capture should treat an empty board as fatal)");
          }
        }
      }
      shots.push({ file: out, ...context, bytes, flat, loopStalled: !!loopStalled, gameplay: bad.length === 0, bad });
    }

    logs.push(out);
    return out;
  };
  const say = (t) => {
    console.log(`  · ${t}`);
    logs.push(t);
  };

  /** Plant through real UI: click the seed packet, then click the cell. */
  const pickPlant = async (typeId, col, row, { double = true } = {}) => {
    await ensureReady();
    const packet = await page.evaluate(`
      const el = document.querySelector('.seed-packet[data-id="${typeId}"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width/2, y: r.top + r.height/2 };
    `);
    if (!packet) return { ok: false, reason: `no packet ${typeId}` };
    await page.click(packet.x, packet.y);
    const cell = await run(`return window.ZOO.cellToScreen(${col}, ${row});`);
    await page.click(cell.x, cell.y);
    if (double) await cdpSleep(60);
    return { ok: true };
  };

  const api = {
    page,
    browser,
    shot,
    state,
    advance,
    sleep: cdpSleep,
    pickPlant,
    say,
    cellToScreen: (c, r) => run(`return window.ZOO.cellToScreen(${c}, ${r});`),
    select: (t) => run(`window.ZOO.select(${JSON.stringify(t)}); return true;`),
    spawn: (t, r) => run(`window.ZOO.spawn(${JSON.stringify(t)}, ${r}); return true;`),
    addSun: (n) => run(`window.ZOO.addSun(${n}); return true;`),
    startWave: () => run("window.ZOO.startWave(); return true;"),
    collectSun: () => run("return window.ZOO.collectAllSun();"),
    run,
    errors: () => page.pageErrors.concat(page.consoleLog.filter((c) => c.type === "error").map((c) => c.text)),
    logs,
    shots,
  };

  try {
    const r = await fn(api);
    return r;
  } finally {
    // The console is part of the result, not a side channel. A scenario that
    // passes while the page is throwing once per second has not passed, and
    // the only way anyone ever noticed before was to go looking by hand. Printed
    // unconditionally, at the end of every run, so a critic reading the
    // transcript cannot miss it.
    reportConsole(page);
    // The same is true of the PICTURES. A run can have a clean console, all its
    // assertions green, and nine screenshots that are all the title overlay or
    // all blank — and nothing in the transcript says so unless it is said.
    if (shots.length) {
      const badFrames = shots.filter((s) => !s.gameplay);
      const blank = shots.filter((s) => s.flat).length;
      const stalled = shots.filter((s) => s.loopStalled).length;
      console.log(
        `  REPORT frames: ${shots.length} captured, ${badFrames.length} not gameplay frames` +
          (blank ? `, ${blank} blank` : "") +
          (stalled ? `, ${stalled} taken while the render loop was stalled` : ""),
      );
      for (const r of new Set(badFrames.flatMap((s) => s.bad ?? []))) console.log(`    - ${r}`);
    }
    await browser.close();
    slot.release();
    releaseAllSlots();
  }
}

/**
 * Print every console error, warning and uncaught exception the page produced,
 * plus a one-line verdict the suite greps for.
 *
 * `REPORT console: clean` / `REPORT console: N error(s), M warning(s)` is the
 * contract. Three.js in particular is chatty about recoverable things, so
 * warnings are reported but only errors fail the gate.
 */
function reportConsole(page) {
  const errors = page.pageErrors.slice();
  const logged = page.consoleLog.filter((c) => c.type === "error" || c.type === "warning");
  const noise = page.consoleLog.filter((c) => c.type !== "error" && c.type !== "warning");
  const total = errors.length + logged.filter((c) => c.type === "error").length;

  for (const e of errors.slice(0, 12)) console.log(`  ! uncaught  ${e.split("\n")[0]}`);
  for (const c of logged.filter((c) => c.type === "error").slice(0, 12)) console.log(`  ! console.error  ${c.text.slice(0, 300)}`);
  for (const c of logged.filter((c) => c.type === "warning").slice(0, 8)) console.log(`  ~ console.warn   ${c.text.slice(0, 300)}`);
  if (noise.length) console.log(`  · console: ${noise.length} non-error message(s) (info/log/debug)`);
  console.log(
    `  REPORT console: ${total ? `${total} error(s)` : "clean"}, ` +
      `${logged.filter((c) => c.type === "warning").length} warning(s), ${page.requestFailures?.length ?? 0} request failure(s)`,
  );
  return { errors: total, warnings: logged.filter((c) => c.type === "warning").length };
}

/* ------------------------------------------------------------------ */
/* CLI                                                                 */
/*                                                                     */
/* Guarded. Importing this module for `withGame` or `GAME_URL` must not */
/* run the command line — that is how a scenario or a tool ends up     */
/* printing the help text, or worse, launching a browser, as a side    */
/* effect of an import. See CONTRACTS.md gotcha 23.                     */
/* ------------------------------------------------------------------ */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
const cmd = process.argv[2];
const args = parseArgs(process.argv.slice(3));

if (cmd === "serve") {
  await ensureServer();
  console.log(`dev server ready at ${GAME_URL}`);
} else if (cmd === "shot") {
  const out = args._[0] || "shots/latest.png";
  // Accept both --w/--h and --width/--height; the short form is what everyone
  // actually types and silently ignoring it produced duplicate screenshots.
  const width = Number(args.w ?? args.width) || 1600;
  const height = Number(args.h ?? args.height) || 900;
  const r = await withGame(
    async ({ shot, state, errors }) => {
      const p = await shot(out);
      const s = await state();
      console.log(JSON.stringify({ shot: p, viewport: `${width}x${height}`, state: s, errors: errors() }, null, 2));
    },
    { width, height, url: args.url, autoStart: !args.title },
  );
  process.exit(r ? 0 : 0);
} else if (cmd === "run") {
  const file = args._[0];
  if (!file) {
    console.error("usage: node tools/harness.mjs run <scenario.mjs>");
    process.exit(1);
  }
  const mod = await import(pathToFileURL(path.resolve(ROOT, file)).href);
  const fn = mod.default;
  if (typeof fn !== "function") {
    console.error("scenario must default-export a function");
    process.exit(1);
  }
  await withGame(fn, {
    width: Number(args.w ?? args.width) || 1600,
    height: Number(args.h ?? args.height) || 900,
    url: args.url,
    // A scenario drives its own flow (a HUD test needs the title screen), so
    // do not auto-start for it.
    autoStart: false,
  });
  process.exit(0);
} else if (cmd === "look" || cmd === "ask") {
  let prompt = args.prompt || "";
  if (args["prompt-file"]) prompt = fs.readFileSync(args["prompt-file"], "utf8");
  const images = args._.map((f) => path.resolve(ROOT, f));
  if (!prompt || !images.length) {
    console.error('usage: node tools/harness.mjs look <img...> --prompt "..." [--model m]');
    process.exit(1);
  }
  const { text, model } = await askVlm(images, prompt, { model: args.model });
  console.log(text);
  console.error(`\n[${model}]`);
  process.exit(0);
} else {
  console.log(`harness commands:
  serve                                    start the dev server
  shot <out.png> [--w 1600 --h 900]        load the game and screenshot
  run <scenario.mjs> [--w --h --url]        run a scripted play session
  look <img...> --prompt "..." [--model m] ask a vision model about screenshots

  browsers are capped at ${MAX_BROWSERS} concurrent (ZOO_MAX_BROWSERS); callers queue.
  pass --w 1280 --h 720 while iterating to cut software-render cost ~35%.`);
}
}
