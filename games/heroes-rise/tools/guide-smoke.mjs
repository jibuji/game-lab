#!/usr/bin/env node
/**
 * guide SMOKE — the static guide of index.html sits in the document flow so
 * that crawlers can read it, and its about button is a fixed chip next to the
 * hub link. Both must leave the game usable on every screen:
 *   (a) desktop title and hero select: the page does not scroll by wheel or
 *       keyboard and no scrollbar narrows the game; a click opens the guide,
 *       Enter and Space do not start a match while it is open, Escape closes it
 *   (b) desktop match: both chips are hidden, no scrollbar, the wheel does not
 *       scroll the page
 *   (c) mobile title (zh, en) and match: no page scroll by touch; the open
 *       guide scrolls inside; the en guide carries no untranslated Chinese
 *   (d) loading screen: the about button is hidden; a guide that is open for
 *       any reason keeps a visible button and closes with one tap, because
 *       touch has no Escape key
 *
 *   node tools/guide-smoke.mjs [--dist ../../site/dist] [--out .sim/guide-smoke] [--quality low]
 *
 * Exit 0 when every gate passes, 2 otherwise. The smoke loads the BUILT page:
 * run `node site/build.mjs` first. It starts an isolated headless Chromium
 * with a temporary profile, never the user's own browser.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { join } from "node:path";
import path from "node:path";
import os from "node:os";
import url from "node:url";
import { createCdpRequest } from "./cdp-request.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, "..");

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (!process.argv[i].startsWith("--")) continue;
  const key = process.argv[i].slice(2);
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith("--")) args[key] = true;
  else { args[key] = next; i++; }
}
const dist = path.resolve(GAME, args.dist ?? "../../site/dist");
const outDir = path.resolve(GAME, args.out ?? ".sim/guide-smoke");
const quality = args.quality ?? "low";
fs.mkdirSync(outDir, { recursive: true });

if (!fs.existsSync(path.join(dist, "games", "heroes-rise", "index.html"))) {
  console.error(`no built game at ${dist}/games/heroes-rise/ — run node site/build.mjs first`);
  process.exit(1);
}

/** CHROME_BIN, or the newest headless Chromium that playwright or puppeteer
 *  keeps on this machine. A pinned build number stops working when the
 *  package updates, so the lookup is by pattern. */
function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const home = os.homedir();
  const patterns = [
    [join(home, "AppData", "Local", "ms-playwright"), "chromium_headless_shell-*", "chrome-headless-shell-win64", "chrome-headless-shell.exe"],
    [join(home, ".cache", "puppeteer"), "chrome-headless-shell", "*", "chrome-headless-shell-win64", "chrome-headless-shell.exe"],
    [join(home, "AppData", "Local", "ms-playwright"), "chromium-*", "chrome-win*", "chrome.exe"],
  ];
  const segment = (pattern) => new RegExp("^" + pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
  const versionKey = (file) => (file.match(/\d+(?:\.\d+)*/g) ?? []).slice(0, 3).map(Number);
  const byVersion = (a, b) => {
    const va = versionKey(a), vb = versionKey(b);
    for (let i = 0; i < 3; i++) { const d = (vb[i] ?? 0) - (va[i] ?? 0); if (d) return d; }
    return 0;
  };
  for (const pattern of patterns) {
    let paths = [pattern[0]];
    for (const seg of pattern.slice(1)) {
      paths = paths.flatMap((dir) => {
        if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return [];
        return fs.readdirSync(dir).filter((name) => seg.includes("*") ? segment(seg).test(name) : name === seg).map((name) => join(dir, name));
      });
    }
    const found = paths.filter((file) => fs.existsSync(file)).sort(byVersion);
    if (found.length) return found[0];
  }
  return null;
}
const CHROME = findChrome();
if (!CHROME) { console.error("no headless Chromium found — set CHROME_BIN"); process.exit(1); }
console.log(`guide-smoke on ${dist}\n            with ${CHROME}`);

// serve the hub dist root so the game runs at its real /games/heroes-rise/ path
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml" };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]);
  let file = path.join(dist, rel);
  if (rel.endsWith("/")) file = path.join(file, "index.html");
  if (!file.startsWith(dist)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("nope"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const GAME_URL = `http://127.0.0.1:${server.address().port}/games/heroes-rise/index.html`;

const PORT = 9700 + Math.floor(Math.random() * 200);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "guide-smoke-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + PORT,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--autoplay-policy=no-user-gesture-required",
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1280,720", "about:blank",
], { stdio: "ignore" });
// stop what this script started and remove the temporary profile before the process ends
const finish = async (code) => {
  server.close();
  try { chrome.kill(); } catch {}
  await new Promise((r) => { const t = setTimeout(r, 3000); chrome.once("exit", () => { clearTimeout(t); r(); }); });
  try { fs.rmSync(udd, { recursive: true, force: true }); } catch {}
  process.exit(code);
};
process.on("exit", () => { try { chrome.kill(); } catch {} server.close(); });
process.on("SIGINT", () => { finish(130); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws = null;
for (let i = 0; i < 80 && !ws; i++) {
  await sleep(300);
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    if (!r.ok) continue;
    const page = (await r.json()).find((t) => t.type === "page");
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {}
}
if (!ws) { console.error("devtools never came up"); await finish(1); }
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const send = createCdpRequest(ws);
await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
// keep the run offline-stable: the built page carries the AdSense loader
await send("Network.setBlockedURLs", { urls: ["*googlesyndication.com/*", "*doubleclick.net/*"] });
// headless swiftshader cannot create WebGL contexts with tuning attributes
// (see AGENTS.md) — capture-inject.js strips them in the TEST env only
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: fs.readFileSync(path.join(HERE, "capture-inject.js"), "utf8"),
});

const pageErrs = [];
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.exceptionThrown") {
    const d = m.params.exceptionDetails;
    pageErrs.push(d?.exception?.description?.split("\n")[0] ?? d?.text ?? "exception");
  }
});

const ev = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    const d = r.result.exceptionDetails;
    throw new Error("eval failed: " + (d.exception?.description ?? JSON.stringify(d).slice(0, 300)));
  }
  return r.result?.result?.value;
};
const waitFor = async (label, expr, capMs) => {
  const t0 = Date.now();
  while (Date.now() - t0 < capMs) {
    if (await ev(expr).catch(() => false)) return true;
    await sleep(500);
  }
  console.error(`[${label}] timed out after ${capMs}ms`);
  return false;
};

const results = [];
const gate = (name, ok, detail) => {
  results.push({ name, ok });
  console.log(`GATE ${ok ? "PASS" : "FAIL"} ${name}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
};
const KEYS = { Enter: ["Enter", "Enter", 13, "\r"], Space: [" ", "Space", 32, " "], Escape: ["Escape", "Escape", 27, ""],
  PageDown: ["PageDown", "PageDown", 34, ""], End: ["End", "End", 35, ""], ArrowDown: ["ArrowDown", "ArrowDown", 40, ""] };
const press = async (name) => {
  const [k, code, vk, text] = KEYS[name];
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
    ...(text ? { text, unmodifiedText: text } : {}) });
  await sleep(40);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(350);
};
const click = async (x, y) => {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await sleep(60);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await sleep(450);
};
const touchTap = async (x, y) => {
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 0 }] });
  await sleep(60);
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(450);
};
// the finger moves from y0 to y1; a move up scrolls the content down
const touchDrag = async (x, y0, y1, steps = 10) => {
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0, id: 0 }] });
  for (let i = 1; i <= steps; i++) {
    await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 + (y1 - y0) * i / steps, id: 0 }] });
    await sleep(16);
  }
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(700);
};
const pageScrollY = () => ev("Math.round(window.scrollY)");
/** A real wheel step at (x, y). Falls back to a synthesized gesture when the
 *  wheel event alone does not reach the compositor. */
const scrollWheel = async (x, y, dy) => {
  const before = await pageScrollY();
  await send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: dy });
  await sleep(800);
  let after = await pageScrollY();
  if (after === before) {
    for (const distance of [-dy, dy]) {
      await send("Input.synthesizeScrollGesture", { x, y, xDistance: 0, yDistance: distance, gestureSourceType: "mouse", speed: 4000 }).catch(() => null);
      await sleep(700);
      const a2 = await pageScrollY();
      if (a2 !== after) { after = a2; break; }
    }
  }
  return { before, after };
};
const appWidth = () => ev(`Math.round(document.getElementById("app").getBoundingClientRect().width)`);
const viewport = () => ev(`JSON.stringify({ w: window.innerWidth, h: window.innerHeight, scrollH: document.scrollingElement.scrollHeight })`).then((s) => JSON.parse(s));
const rectOf = async (expr) => JSON.parse(await ev(`(() => { const e = ${expr}; if (!e) return "null"; const q = e.getBoundingClientRect(); return JSON.stringify([Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]); })()`));
const mid = (r) => ({ x: Math.round(r[0] + r[2] / 2), y: Math.round(r[1] + r[3] / 2) });
const topmostAt = (x, y) => ev(`(() => { const e = document.elementFromPoint(${x}, ${y}); return e ? (e.id || e.tagName) : null; })()`);
const guide = () => ev(`JSON.stringify({
  open: document.getElementById("game-guide").classList.contains("open"),
  cardScrollTop: Math.round(document.getElementById("game-guide").scrollTop),
  cardRect: (() => { const q = document.getElementById("game-guide").getBoundingClientRect(); return [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]; })(),
  inert: document.getElementById("app").inert,
  active: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null,
  expanded: document.getElementById("seo-about").getAttribute("aria-expanded"),
  about: getComputedStyle(document.getElementById("seo-about")).display,
  aboutRect: (() => { const q = document.getElementById("seo-about").getBoundingClientRect(); return [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]; })(),
  hub: getComputedStyle(document.body.querySelector(":scope > a")).display,
  home: !!document.querySelector(".sf-home"), select: !!document.querySelector(".sf-select"),
})`).then((s) => JSON.parse(s));
const openOnly = (g) => ({ open: g.open, inert: g.inert, about: g.about, aboutRect: g.aboutRect });
const CJK = "[\\u3000-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff\\ufe30-\\ufe4f\\uff00-\\uffef]";
/** Chinese left in the open guide. The en dictionary's own description string
 *  is bilingual by design ("Heroes Rise (英雄崛起): ..."), so it is expected. */
const unexpectedChinese = () => ev(`(() => {
  const re = new RegExp("${CJK}");
  const out = [];
  const w = document.createTreeWalker(document.getElementById("game-guide"), NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (re.test(n.nodeValue) && !n.nodeValue.includes("Heroes Rise (英雄崛起): an original browser")) out.push(n.nodeValue.trim().slice(0, 40)); }
  return JSON.stringify(out);
})()`).then((s) => JSON.parse(s));
const setViewport = async (kind) => {
  if (kind === "mobile") {
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  } else {
    await send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await send("Emulation.clearDeviceMetricsOverride");
  }
};
// locale lives in localStorage, which is per origin: land on the origin first, set it, then load
const openGame = async (query, loc) => {
  await send("Page.navigate", { url: GAME_URL + "?quality=" + quality });
  await sleep(2500);
  await ev(`localStorage.setItem("gl.locale", ${JSON.stringify(loc)}); "ok"`);
  await send("Page.navigate", { url: GAME_URL + "?quality=" + quality + (query ? "&" + query : "") });
};
const atTitle = () => waitFor("title", `!!document.querySelector(".sf-home")`, 240000);
const IN_MATCH = `!!(window.__port && window.__port.phase === "match") && !!document.querySelector(".sf-hud")`;
const shot = async (name) => {
  const r = await send("Page.captureScreenshot", { format: "png" });
  if (r.result?.data) fs.writeFileSync(path.join(outDir, name), Buffer.from(r.result.data, "base64"));
};
const noException = (label, since) => {
  const errs = pageErrs.slice(since);
  gate(`${label}: no page exception`, errs.length === 0, { count: errs.length, first: errs.slice(0, 3) });
};
const titleChips = async (label) => {
  const about = await rectOf(`document.getElementById("seo-about")`);
  const hub = await rectOf(`document.body.querySelector(":scope > a")`);
  const { x, y } = mid(about);
  const topmost = await topmostAt(x, y);
  gate(`${label}: about button and hub link are visible`, about[2] > 0 && about[3] > 0 && hub[2] > 0, { about, hub });
  gate(`${label}: about button does not overlap the hub link`, about[0] >= hub[0] + hub[2] || hub[0] >= about[0] + about[2], { about, hub });
  gate(`${label}: about button is the top element at its center`, topmost === "seo-about", { topmost });
  return about;
};
/** The guide card is in the document flow: the root scroller must stay locked,
 *  or the game slides up and a scrollbar narrows it. */
const pageLocked = async (label) => {
  const vp = await viewport();
  const appW = await appWidth();
  gate(`${label}: document height equals the viewport height`, vp.scrollH === vp.h, vp);
  gate(`${label}: the game area spans the viewport width`, appW === vp.w, { appW, innerWidth: vp.w });
};

// ---- (a) desktop: title and hero select ---------------------------------------
{
  const e0 = pageErrs.length;
  await setViewport("desktop");
  await openGame("", "zh");
  if (!(await atTitle())) { gate("(a) reached the title screen", false, {}); await finish(2); }
  await sleep(2500);
  const about = await titleChips("(a) title");
  await pageLocked("(a) title");
  const w = await scrollWheel(640, 360, 300);
  gate("(a) title: the page does not scroll by wheel", w.after === 0, w);
  await ev("window.scrollTo(0, 0); 0");
  await ev("document.activeElement && document.activeElement.blur(); 0");
  for (const k of ["PageDown", "End", "ArrowDown"]) await press(k);
  const keyScrollY = await pageScrollY();
  gate("(a) title: the page does not scroll by keyboard", keyScrollY === 0, { scrollY: keyScrollY });
  const c = mid(about);
  await click(c.x, c.y);
  let g = await guide();
  gate("(a) a click opens the guide, marks it expanded, makes the game inert, focuses the card", g.open && g.expanded === "true" && g.inert && g.active === "game-guide", openOnly(g));
  const vp = await viewport();
  gate("(a) the open guide covers the viewport", g.cardRect.join() === [0, 0, vp.w, vp.h].join(), { cardRect: g.cardRect, viewport: vp });
  await shot("a-guide-open-desktop.png");
  await press("Enter");
  await press("Space");
  g = await guide();
  gate("(a) guide open: Enter and Space do not start a match", g.open && g.home && !g.select, { open: g.open, home: g.home, select: g.select });
  // positive control: the same wheel does reach the guide's own scroller
  await ev(`document.getElementById("game-guide").scrollTop = 0; 0`);
  await sleep(150);
  await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 640, y: 400, deltaX: 0, deltaY: 300 });
  await sleep(800);
  g = await guide();
  const innerPageY = await pageScrollY();
  gate("(a) the open guide scrolls by wheel while the page stays at 0", g.cardScrollTop > 0 && innerPageY === 0, { cardScrollTop: g.cardScrollTop, pageScrollY: innerPageY });
  await press("Escape");
  g = await guide();
  gate("(a) Escape closes the guide, gives the game back, focuses the button", !g.open && !g.inert && g.active === "seo-about", openOnly(g));
  await ev("document.activeElement && document.activeElement.blur(); 0");
  await press("Enter");
  const left = await waitFor("select", `!!document.querySelector(".sf-select")`, 60000);
  gate("(a) guide closed: Enter leaves the title for hero select (the key path works)", left, {});
  await sleep(2500);
  g = await guide();
  gate("(a) hero select: about button and hub link are hidden", g.about === "none" && g.hub === "none", { about: g.about, hub: g.hub });
  await pageLocked("(a) hero select");
  const w2 = await scrollWheel(640, 360, 300);
  gate("(a) hero select: the page does not scroll by wheel", w2.after === 0, w2);
  noException("(a)", e0);
}

// ---- (b) desktop: in a match ----------------------------------------------------
{
  const e0 = pageErrs.length;
  await openGame("skipmenu=1&seed=42", "zh");
  if (!(await waitFor("match", IN_MATCH, 300000))) { gate("(b) reached a match", false, {}); await finish(2); }
  await sleep(11000); // let the start countdown finish
  const g = await guide();
  gate("(b) match: about button and hub link are hidden", g.about === "none" && g.hub === "none", { about: g.about, hub: g.hub });
  await pageLocked("(b) match");
  const afters = [];
  for (const [x, y] of [[400, 300], [640, 360], [900, 500], [200, 650]]) afters.push((await scrollWheel(x, y, 300)).after);
  gate("(b) match: the page does not scroll by wheel at four points", afters.every((v) => v === 0), { afters });
  noException("(b)", e0);
}

// ---- (c) mobile: title (zh, en), then a match (zh) ------------------------------
await setViewport("mobile");
for (const loc of ["zh", "en"]) {
  const e0 = pageErrs.length;
  await openGame("", loc);
  if (!(await atTitle())) { gate(`(c) ${loc}: reached the title screen`, false, {}); continue; }
  await sleep(2500);
  const about = await titleChips(`(c) ${loc} title`);
  await pageLocked(`(c) ${loc} title`);
  await touchDrag(195, 620, 260);
  const swipeY = await pageScrollY();
  gate(`(c) ${loc} title: the page does not scroll by touch`, swipeY === 0, { scrollY: swipeY });
  const c = mid(about);
  await touchTap(c.x, c.y);
  let g = await guide();
  gate(`(c) ${loc}: a tap opens the guide`, g.open, openOnly(g));
  if (loc === "en") {
    let left = await unexpectedChinese();
    for (let i = 0; i < 60 && left.length; i++) { await sleep(500); left = await unexpectedChinese(); }
    gate("(c) en: no untranslated Chinese in the open guide", left.length === 0, { left });
  }
  await touchDrag(195, 640, 220);
  g = await guide();
  const pageY = await pageScrollY();
  // positive control: the same swipe does reach the guide's own scroller
  gate(`(c) ${loc}: the open guide scrolls by touch while the page stays at 0`, g.cardScrollTop > 0 && pageY === 0, { cardScrollTop: g.cardScrollTop, pageScrollY: pageY });
  noException(`(c) ${loc}`, e0);
}
{
  const e0 = pageErrs.length;
  await openGame("skipmenu=1&seed=42", "zh");
  if (await waitFor("mobile match", IN_MATCH, 300000)) {
    await sleep(11000);
    await touchDrag(195, 500, 200);
    const matchSwipeY = await pageScrollY();
    gate("(c) mobile match: the page does not scroll by touch", matchSwipeY === 0, { scrollY: matchSwipeY });
    noException("(c) mobile match", e0);
  } else gate("(c) reached a mobile match", false, {});
}

// ---- (d) loading screen and closability (desktop, mobile) ----------------------
const CONFIRM = `[...document.querySelectorAll(".sf-select button, .sf-select [role=button]")].find((b) => (b.textContent || "").includes("开始对战"))`;
const START = `[...document.querySelectorAll(".sf-home button")].find((b) => (b.textContent || "").includes("开始对战"))`;
for (const kind of ["desktop", "mobile"]) {
  const e0 = pageErrs.length;
  const tap = kind === "mobile" ? touchTap : click;
  await setViewport(kind);
  await openGame("", "zh");
  if (!(await atTitle())) { gate(`(d) ${kind}: reached the title screen`, false, {}); continue; }
  await sleep(1500);
  if (kind === "mobile") { const s = mid(await rectOf(START)); await touchTap(s.x, s.y); }
  else { await ev("document.activeElement && document.activeElement.blur(); 0"); await press("Enter"); }
  if (!(await waitFor("select", `!!document.querySelector(".sf-select")`, 60000))) { gate(`(d) ${kind}: reached the hero-select screen`, false, {}); continue; }
  await sleep(2500);
  // page-side timeline: the chip state at every #app mutation from here to the match
  await ev(`(() => {
    window.__glTl = [];
    const rec = () => {
      const b = document.getElementById("seo-about"), g = document.getElementById("game-guide");
      window.__glTl.push({ loading: !!document.querySelector(".sf-loading"), open: g.classList.contains("open"), about: b ? getComputedStyle(b).display : "gone" });
    };
    new MutationObserver(rec).observe(document.getElementById("app"), { childList: true, subtree: true, attributes: true });
    rec();
    return 1;
  })()`);
  const confirm = mid(await rectOf(CONFIRM));
  await tap(confirm.x, confirm.y);
  if (!(await waitFor("loading", `!!document.querySelector(".sf-loading")`, 30000))) { gate(`(d) ${kind}: reached the loading screen`, false, {}); continue; }
  await sleep(500);
  let g = await guide();
  gate(`(d) ${kind} loading screen: the about button is hidden`, g.about === "none", openOnly(g));
  // the place where the button sits on the title screen
  await tap(188, 22);
  g = await guide();
  gate(`(d) ${kind} loading screen: a tap at the button's place does not open the guide`, !g.open, openOnly(g));
  if (!(await guide()).open) await ev(`document.getElementById("seo-about").click(); 1`);
  g = await guide();
  gate(`(d) ${kind}: a guide opened on the loading screen keeps a visible button`, g.open && g.about !== "none", openOnly(g));
  if (!(await waitFor("match under the guide", IN_MATCH, 240000))) { gate(`(d) ${kind}: the match started under the open guide`, false, {}); continue; }
  await sleep(3000);
  g = await guide();
  gate(`(d) ${kind} match under the open guide: the button is still visible`, g.open && g.about !== "none", openOnly(g));
  await shot(`d-guide-over-match-${kind}.png`);
  const b = mid(g.aboutRect);
  await tap(b.x, b.y);
  g = await guide();
  gate(`(d) ${kind}: one tap on the button closes the guide over the match`, !g.open && !g.inert, openOnly(g));
  const tl = JSON.parse(await ev(`JSON.stringify(window.__glTl ?? [])`));
  const shownClosed = tl.filter((e) => e.loading && e.about !== "none" && !e.open).length;
  gate(`(d) ${kind}: the about button never shows on the loading screen while the guide is closed`, shownClosed === 0, { timelineEntries: tl.length, shownWhileClosed: shownClosed });
  noException(`(d) ${kind}`, e0);
}
await setViewport("desktop");

fs.writeFileSync(path.join(outDir, "guide-smoke.json"), JSON.stringify(results, null, 1));
console.log(`results: ${results.filter((r) => r.ok).length}/${results.length} gates pass — ${path.relative(GAME, outDir)}`);
await finish(results.every((r) => r.ok) ? 0 : 2);
