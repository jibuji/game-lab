#!/usr/bin/env node
/**
 * i18n SMOKE — boot the BUILT game from the hub output tree
 * (site/dist/games/heroes-rise/, i.e. the real /games/heroes-rise/ base)
 * headless, with the locale forced before load, and assert programmatically:
 *
 *   en mode: the title screen and the battle HUD carry NO Chinese text
 *            (sampled via a TreeWalker over visible text nodes; the gold
 *            英雄崛起 logo is the one documented exception — a four-glyph
 *            brand mark that cannot be translated per-character)
 *   zh mode: Chinese is present again
 *   the 中/EN chip in the settings footer switches locale live and persists
 *
 * Screenshots land in --out (default .sim/views-8).
 *
 *   node tools/i18n-smoke.mjs [--dist ../../site/dist] [--out .sim/views-8] [--quality low] [--howto-only]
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
const REPO = path.resolve(GAME, "..", "..");
const CHROME = join(os.homedir(), "AppData/Local/ms-playwright/chromium-1148/chrome-win/chrome.exe");

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (!process.argv[i].startsWith("--")) continue;
  const key = process.argv[i].slice(2);
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith("--")) args[key] = true;
  else { args[key] = next; i++; }
}
const dist = path.resolve(GAME, args.dist ?? "../../site/dist");
const outDir = path.resolve(GAME, args.out ?? ".sim/views-8");
const quality = args.quality ?? "low";
fs.mkdirSync(outDir, { recursive: true });

if (!fs.existsSync(path.join(dist, "games", "heroes-rise", "index.html"))) {
  console.error(`no built game at ${dist}/games/heroes-rise/ — run node site/build.mjs first`);
  process.exit(1);
}

// serve the hub dist root so the game runs at its real /games/heroes-rise/ path
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(dist, rel === "/" || rel.endsWith("/") ? path.join(rel, "index.html") : rel);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("nope"); return; }
    const type = file.endsWith(".html") ? "text/html; charset=utf-8"
      : file.endsWith(".css") ? "text/css" : file.endsWith(".json") ? "application/json"
      : "application/javascript";
    res.writeHead(200, { "Content-Type": type });
    res.end(data);
  });
});
const servePort = Number(args.port ?? 8952);
await new Promise((r) => server.listen(servePort, "127.0.0.1", r));

const PORT = 9960 + Math.floor(Math.random() * 200);
const udd = fs.mkdtempSync(path.join(os.tmpdir(), "i18n-smoke-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=" + PORT,
  "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check",
  "--window-size=1400,900", "about:blank",
], { stdio: "ignore" });
const cleanup = () => { try { chrome.kill(); } catch {} server.close(); };
process.on("exit", cleanup);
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
if (!ws) { console.error("devtools never came up"); process.exit(1); }
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const consoleLogs = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.consoleAPICalled") {
    consoleLogs.push((m.params.args ?? []).map((a) => a.value ?? a.description ?? "").join(" "));
  } else if (m.method === "Runtime.exceptionThrown") {
    consoleLogs.push(`[exception] ${m.params.exceptionDetails?.exception?.description ?? ""}`);
  }
};
const send = createCdpRequest(ws);
await send("Page.enable");
await send("Runtime.enable");
// headless swiftshader cannot create WebGL contexts with tuning attributes
// (see AGENTS.md) — capture-inject.js strips them in the TEST env only
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: fs.readFileSync(path.join(HERE, "capture-inject.js"), "utf8"),
});

const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + (r.result.exceptionDetails.exception?.description ?? ""));
  return r.result?.result?.value;
};
const shot = async (name) => {
  const data = await send("Page.captureScreenshot", { format: "png" });
  const file = path.join(outDir, name);
  fs.writeFileSync(file, Buffer.from(data.result.data, "base64"));
  console.log("saved", file);
};
const results = [];
const gate = (name, ok, detail) => {
  results.push({ name, ok });
  console.log(`GATE ${ok ? "PASS" : "FAIL"} ${name}: ${detail}`);
};
const GAME_URL = `http://127.0.0.1:${servePort}/games/heroes-rise/index.html`;

// Locale is chosen through the SHARED storage key on the game's own origin:
// load once, set the stored choice, reload — no script injection, so every
// later navigation reads exactly what a real player's browser would.

/** every visible text node under root, CJK only, excluding the brand logo */
const CJK_PROBE = `(() => {
  const cjk = /[\\u3000-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff\\ufe30-\\ufe4f\\uff00-\\uffef]/;
  const roots = document.querySelectorAll(".sf-home, .sf-select, .sf-loading, .sf-hud, .sf-dialog, .sf-result, .sf-hud__coach");
  const hits = [];
  const walk = (el) => {
    for (const node of el.childNodes) {
      if (node.nodeType === 3) {
        if (cjk.test(node.nodeValue)) hits.push(node.nodeValue.trim());
      } else if (node.nodeType === 1 && !node.closest(".sf-logo__name") && !node.closest(".sf-lang-chip")) {
        const cs = getComputedStyle(node);
        if (cs.display !== "none" && cs.visibility !== "hidden") walk(node);
      }
    }
  };
  roots.forEach(walk);
  return hits.slice(0, 12);
})()`;

const waitFor = async (label, expr, capMs = 120000) => {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < capMs) {
    last = await evaluate(expr).catch(() => null);
    if (last) return true;
    await sleep(800);
  }
  console.error(`[${label}] timed out, last=${JSON.stringify(last)}`);
  return false;
};

// ---- run A: en title screen -------------------------------------------------
await send("Page.navigate", { url: GAME_URL + "?quality=" + quality });
await sleep(2500);
await evaluate(`try { localStorage.setItem("gl.locale", "en"); } catch {}`);
await send("Page.navigate", { url: GAME_URL + "?quality=" + quality });
await waitFor("en title", `!!document.querySelector(".sf-home") && document.querySelector(".sf-home .sf-btn__label")`);
await sleep(1500);
const titleEn = await evaluate(`(() => ({
  locale: document.documentElement.dataset.locale,
  lang: document.documentElement.lang,
  labels: [...document.querySelectorAll(".sf-home .sf-btn__label")].map((e) => e.textContent.trim()),
  guide: document.querySelector(".sf-home__guide")?.textContent.trim() ?? "",
  footer: document.querySelector(".sf-home__foot")?.textContent.trim() ?? "",
  cjk: ${CJK_PROBE},
}))()`);
gate("(a) en title screen",
  titleEn.locale === "en" && titleEn.labels.includes("Start match") && titleEn.labels.includes("Settings")
    && titleEn.guide.startsWith("Tutorial") && titleEn.footer.includes("1 player + 9 AI") && titleEn.cjk.length === 0,
  `labels=${JSON.stringify(titleEn.labels)} guide=${titleEn.guide} footer=${titleEn.footer} cjk=${JSON.stringify(titleEn.cjk)}`);
await shot("a-title-en.png");

await evaluate(`[...document.querySelectorAll(".sf-home .sf-btn")].find((b) => b.textContent.includes("How to play")).click()`);
await waitFor("en how-to", `!!document.querySelector(".sf-howto .sf-howto__list")`);
await sleep(800);
const howtoEn = await evaluate(`(() => {
  const row = (tone) => document.querySelector('.sf-howto__dot[data-tone="' + tone + '"]')?.closest("li")?.textContent ?? "";
  return { move: row("move"), attack: row("atk") };
})()`);
gate("(a2) en how-to preserves target-language whitespace",
  howtoEn.move.includes("W A S D or the arrow keys; right-click the ground to move")
    && howtoEn.attack.includes("Space / J auto-selects a target; left- or right-click an enemy to attack it"),
  `move=${JSON.stringify(howtoEn.move)} attack=${JSON.stringify(howtoEn.attack)}`);
// win tab: monster spawn rows must keep a separator between "at" and the time
// (issue #176: "first spawn at2:00" when the en value lacks its trailing space)
// NOTE: these two reads go through raw `send` on purpose — the evaluate()
// wrapper above resolves some mid-suite calls as undefined on this chrome
// build (root cause not chased; raw send is deterministic).
const clickedRaw = await send("Runtime.evaluate", { expression: `(() => { const b = [...document.querySelectorAll(".sf-tab")].find((e) => ["How to win", "怎么赢"].includes(e.textContent.trim())); if (!b) return "no-tab"; b.click(); return "clicked"; })()`, returnByValue: true });
const clicked = { v: clickedRaw?.result?.result?.value };
await sleep(1000);
const spawnEn = await send("Runtime.evaluate", { expression: `(() => { const lis = [...document.querySelectorAll(".sf-howto .sf-howto__list li")].map((e) => e.textContent); return JSON.stringify(lis.filter((t) => t.includes("first spawn at"))); })()`, returnByValue: true });
const spawnRows = (() => { try { return JSON.parse(spawnEn?.result?.result?.value ?? "[]"); } catch { return []; } })();
gate("(a3) en how-to win tab keeps the spawn-time separator",
  spawnRows.length === 2 && spawnRows.every((t) => /first spawn at \d/.test(t)),
  `click=${JSON.stringify(clicked.v)} spawn=${JSON.stringify(spawnRows)}`);
// whole pane must be free of zh residue in en (catches dead-key drift: node
// texts the dictionary misses stay zh — issue #176's real root cause class)
const cjkPane = await send("Runtime.evaluate", { expression: `(() => {
  const cjk = /[\\u3000-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff\\ufe30-\\ufe4f\\uff00-\\uffef]/;
  const root = document.querySelector(".sf-howto");
  if (!root) return "no-pane";
  const hits = [];
  const walk = (el) => { for (const n of el.childNodes) {
    if (n.nodeType === 3 && cjk.test(n.nodeValue ?? "")) hits.push(n.nodeValue.trim().slice(0, 40));
    else if (n.nodeType === 1 && !["SCRIPT", "STYLE", "CODE", "PRE"].includes(n.nodeName)) walk(n);
  } };
  walk(root);
  return JSON.stringify(hits.slice(0, 6));
})()`, returnByValue: true });
const cjkParsed = JSON.parse((cjkPane?.result?.result?.value ?? "[]"));
const cjkHits = Array.isArray(cjkParsed) ? cjkParsed : [String(cjkParsed)];
gate("(a4) en how-to pane has no zh residue",
  cjkHits.length === 0,
  `cjk=${JSON.stringify(cjkHits)}`);
const instructionEn = await send("Runtime.evaluate", { expression: `(async () => {
  const click = async (label) => {
    [...document.querySelectorAll(".sf-tab")].find((e) => e.textContent.trim() === label)?.click();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  };
  const skillRow = () => document.querySelector('.sf-howto__dot[data-tone="skill"]')?.closest("li")?.textContent ?? "";
  await click("Mouse & keyboard");
  const keys = skillRow();
  await click("Touch");
  const touch = skillRow();
  await click("How to win");
  const win = [...document.querySelectorAll(".sf-howto .sf-howto__list li")].find((e) => e.textContent.includes("Three lanes"))?.textContent ?? "";
  return JSON.stringify({ keys, touch, win });
})()`, returnByValue: true, awaitPromise: true });
const instructionRows = (() => { try { return JSON.parse(instructionEn?.result?.result?.value ?? "{}"); } catch { return {}; } })();
gate("(a5) en how-to instruction fragments join cleanly",
  instructionRows.keys?.includes("Esc / right-click Cancel")
    && instructionRows.touch?.includes("Hold in place for the skill description")
    && instructionRows.win?.includes("base turret in order; a base turret")
    && !instructionRows.win?.includes("base turret ;"),
  `keys=${JSON.stringify(instructionRows.keys)} touch=${JSON.stringify(instructionRows.touch)} win=${JSON.stringify(instructionRows.win)}`);
if (args["howto-only"]) {
  console.log("results:", results.map((r) => `${r.ok ? "PASS" : "FAIL"} ${r.name}`).join(" | "));
  cleanup();
  process.exit(results.every((r) => r.ok) ? 0 : 2);
}
await evaluate(`document.querySelector(".sf-dialog-scrim .sf-iconbtn")?.click()`);
await sleep(300);

// ---- run B: en settings panel + chip, live toggle to zh ---------------------
await evaluate(`[...document.querySelectorAll(".sf-home .sf-btn")].find((b) => b.textContent.includes("Settings")).click()`);
await waitFor("en settings", `!!document.querySelector(".sf-dialog--settings .sf-settings")`);
// the chip injects on the same rAF pass that translates the fresh dialog;
// under swiftshader one frame can take ~1s, so poll instead of a fixed sleep
await waitFor("en chip", `!!document.querySelector(".sf-settings__foot .sf-lang-chip [data-l='en']")`);
await sleep(300);
const chipEn = await evaluate(`(() => {
  const chip = document.querySelector(".sf-settings__foot .sf-lang-chip");
  const pressed = chip?.querySelector('[data-l="en"]')?.getAttribute("aria-pressed");
  const cjk = ${CJK_PROBE};
  return { present: !!chip, pressed, cjk };
})()`);
gate("(b) en settings + chip pressed", chipEn.present && chipEn.pressed === "true" && chipEn.cjk.length === 0,
  `chip=${chipEn.present} pressed=${chipEn.pressed} cjk=${JSON.stringify(chipEn.cjk)}`);
await shot("b-settings-en.png");

// issue #187 probes: a latin key-cap attr ("R") and a single-letter unit ("s")
// must survive the en -> zh flip untouched (an en->zh reverse map turns them
// into 右 / 秒), and a real dialog attr must roundtrip zh -> en -> zh verbatim.
const probeEnRaw = await send("Runtime.evaluate", { expression: `(() => {
  let p = document.getElementById("sf-i18n-attr-probe");
  if (!p) {
    p = document.createElement("div");
    p.id = "sf-i18n-attr-probe";
    p.style.display = "none";
    p.title = "R";
    p.setAttribute("aria-label", "s");
    document.body.appendChild(p);
  }
  const close = document.querySelector('.sf-dialog--settings [aria-label="Close"]');
  return JSON.stringify({ close: close?.getAttribute("aria-label") ?? "no-close-btn" });
})()`, returnByValue: true });
const probeEn = (() => { try { return JSON.parse(probeEnRaw?.result?.result?.value ?? "{}"); } catch { return {}; } })();

// flip to zh through the chip
await evaluate(`document.querySelector('.sf-settings__foot .sf-lang-chip [data-l="zh"]').click()`);
await sleep(900);
const chipZh = await evaluate(`(() => ({
  locale: document.documentElement.dataset.locale,
  zhPressed: document.querySelector('.sf-settings__foot .sf-lang-chip [data-l="zh"]')?.getAttribute("aria-pressed"),
  headings: [...document.querySelectorAll(".sf-dialog--settings .sf-heading")].map((e) => e.textContent.trim()),
  stored: localStorage.getItem("gl.locale"),
}))()`);
gate("(c) chip flips to zh live + persists",
  chipZh.locale === "zh" && chipZh.zhPressed === "true" && chipZh.stored === "zh"
    && chipZh.headings.includes("对战辅助") && chipZh.headings.includes("画面") && chipZh.headings.includes("声音"),
  `locale=${chipZh.locale} headings=${JSON.stringify(chipZh.headings)} stored=${chipZh.stored}`);
await shot("c-settings-zh.png");

const probeZhRaw = await send("Runtime.evaluate", { expression: `(() => {
  const p = document.getElementById("sf-i18n-attr-probe");
  const close = document.querySelector('.sf-dialog--settings [aria-label="关闭"]');
  return JSON.stringify({
    title: p?.getAttribute("title") ?? "gone",
    aria: p?.getAttribute("aria-label") ?? "gone",
    close: close?.getAttribute("aria-label") ?? "no-close-btn",
  });
})()`, returnByValue: true });
const probeZh = (() => { try { return JSON.parse(probeZhRaw?.result?.result?.value ?? "{}"); } catch { return {}; } })();
gate("(c2) latin attrs survive the zh flip (no en->zh reverse poison)",
  probeZh.title === "R" && probeZh.aria === "s",
  `title=${JSON.stringify(probeZh.title)} aria=${JSON.stringify(probeZh.aria)}`);
gate("(c3) dialog attr roundtrips zh -> en -> zh",
  probeEn.close === "Close" && probeZh.close === "关闭",
  `en=${JSON.stringify(probeEn.close)} zh=${JSON.stringify(probeZh.close)}`);

const BATTLE_ARIA_PROBE = `(() => ({
  attack: document.querySelector('[data-btn="attack"]')?.getAttribute("aria-label") ?? null,
  heal: document.querySelector('[data-btn="heal"]')?.getAttribute("aria-label") ?? null,
}))()`;

// ---- run D: zh battle, en reload, then live chip restore to zh ---------------
await send("Page.navigate", { url: GAME_URL + `?quality=${quality}&skipmenu=1&seed=42` });
if (!(await waitFor("zh battle", `window.__port && window.__port.phase === "match"`, 420000))) process.exit(2);
await sleep(3000);
const battleZh = await evaluate(`(() => ({ cjk: ${CJK_PROBE}, locale: document.documentElement.dataset.locale }))()`);
gate("(d) zh battle shows Chinese", battleZh.locale === "zh" && battleZh.cjk.length > 0,
  `locale=${battleZh.locale} cjkSample=${JSON.stringify(battleZh.cjk.slice(0, 4))}`);
const battleAriaZh = await evaluate(BATTLE_ARIA_PROBE);
await shot("d-battle-zh.png");

// stored choice is zh; a fresh page (no before-load script override beyond it) boots zh —
// now flip the STORED choice back to en and reload to prove persistence end to end
await evaluate(`try { localStorage.setItem("gl.locale", "en"); } catch {}`);
await send("Page.navigate", { url: GAME_URL + `?quality=${quality}&skipmenu=1&seed=42` });
if (!(await waitFor("en battle", `window.__port && window.__port.phase === "match"`, 420000))) process.exit(2);
// The battle banner mounts zh and the overlay's rAF pass swaps it to English
// (banner-probe: mount tick 6, swap tick 12). Under swiftshader (~1 fps) that
// swap lands seconds late, so a single time-sample reads the transient. Poll
// for the settled state instead: a banner seen in zh must later be seen in
// English or the gate fails; a pass with no banner at all needs tick >= 20.
const CJK_ANY = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]/;
const t0 = Date.now();
let battleEn = null;
let bannerZh = false;
let bannerEn = false;
while (Date.now() - t0 < 15000) {
  battleEn = await evaluate(`(() => ({
    cjk: ${CJK_PROBE},
    locale: document.documentElement.dataset.locale,
    tick: window.__port.state?.tick ?? -1,
    banner: [...document.querySelectorAll(".sf-hud__banner-title, .sf-hud__banner-sub")].map((e) => e.textContent).join(" "),
  }))()`).catch(() => null);
  if (!battleEn) continue;
  if (battleEn.banner) {
    if (CJK_ANY.test(battleEn.banner)) bannerZh = true;
    else bannerEn = true;
  }
  const settled = bannerEn || (!bannerZh && battleEn.tick >= 20);
  if (battleEn.locale === "en" && battleEn.cjk.length === 0 && settled) break;
  await sleep(500);
}
battleEn ??= { cjk: ["<evaluate-failed>"], locale: "n/a", tick: -1 };
gate("(e) en battle fully English (persisted choice)",
  battleEn.locale === "en" && battleEn.cjk.length === 0 && (bannerEn || (!bannerZh && battleEn.tick >= 20)),
  `locale=${battleEn.locale} waitedMs=${Date.now() - t0} bannerEn=${bannerEn} bannerZh=${bannerZh} tick=${battleEn.tick} cjk=${JSON.stringify(battleEn.cjk)}`);
const battleAriaEn = await evaluate(BATTLE_ARIA_PROBE);
await shot("e-battle-en.png");

// known zh strings must be absent from the whole battle DOM
const zhAbsent = await evaluate(`(() => {
  const text = document.body.innerText;
  return ["阵亡", "商店", "战况", "回城中", "秒后复活"].filter((s) => text.includes(s));
})()`);
gate("(f) known zh strings absent in en battle", zhAbsent.length === 0, JSON.stringify(zhAbsent));

await evaluate(`document.querySelector(".sf-hud__tr .sf-iconbtn:last-child")?.click()`);
await waitFor("en battle settings", `!!document.querySelector(".sf-settings__foot .sf-lang-chip [data-l='zh']")`);
await evaluate(`document.querySelector('.sf-settings__foot .sf-lang-chip [data-l="zh"]').click()`);
await sleep(900);
await evaluate(`document.querySelector(".sf-dialog-scrim .sf-iconbtn")?.click()`);
await sleep(300);
const battleAriaZhAfter = await evaluate(BATTLE_ARIA_PROBE);
gate("(g) real HUD aria labels roundtrip zh -> en -> zh",
  battleAriaZh?.attack === "普通攻击" && battleAriaZh?.heal === "疗伤"
    && battleAriaEn?.attack === "Basic attack" && battleAriaEn?.heal === "Heal"
    && battleAriaZhAfter?.attack === "普通攻击" && battleAriaZhAfter?.heal === "疗伤",
  `zh=${JSON.stringify(battleAriaZh)} en=${JSON.stringify(battleAriaEn)} zhAfter=${JSON.stringify(battleAriaZhAfter)}`);

const benign = /WebGL|swiftshader|SwiftShader|GPU stall|Autofocus|Deprecation|GroupMarkerNotSet|downloadable font|throttling|Slow network|fontconfig|ERR_/i;
let bad = 0;
for (const line of consoleLogs) {
  if (/^\[exception\]/.test(line) && !benign.test(line)) { bad++; console.log("  " + line.slice(0, 240)); }
}
gate("console exceptions (beyond known-benign)", bad === 0, `${bad} of ${consoleLogs.length} lines`);

fs.writeFileSync(path.join(outDir, "i18n-smoke.json"), JSON.stringify(results, null, 1));
console.log("results:", results.map((r) => `${r.ok ? "PASS" : "FAIL"} ${r.name}`).join(" | "));
cleanup();
process.exit(results.every((r) => r.ok) ? 0 : 2);
