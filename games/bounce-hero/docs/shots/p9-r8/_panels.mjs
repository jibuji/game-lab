#!/usr/bin/env node
// P9-r8 · the menu pass. Two things the battle sweep cannot do, because its settle() deliberately closes
// any open menu (R6's rule: measure the HUD, not a panel painted over it):
//   1 · the a11y probe against a real menu, so the gate's "no bare <div onclick> in the menu" line is
//       checked where a menu exists rather than trivially satisfied in the battle HUD.
//   2 · a 2x crop of each panel, because a menu is a layout as much as it is a control set and two of
//       this round's edits (the <button> reset, the card row) are only judgeable by eye.
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { makeA11yStats } from "./_a11y-probe.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const PORT = process.env.P9_CDP_PORT || "9462";
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const W = +(process.env.P9_W || 2208), H = +(process.env.P9_H || 968);
const TAG = process.env.P9_TAG || `menus-${W}x${H}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pend = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => { const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 45000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
}
const evalJs = async (sid, code) => {
  const r = await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid);
  if (r.result?.exceptionDetails) throw new Error("eval: " + (r.result.exceptionDetails.text || ""));
  return r.result?.result?.value;
};
const evalJson = async (sid, e) => { const v = await evalJs(sid, `JSON.stringify(${e})`); return v == null ? null : JSON.parse(v); };
async function boot() {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1200) }); if (r.ok) return; } catch {}
  const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(tmpdir(), "p9r8-panels-" + W + "x" + H)}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--window-size=${Math.max(W + 130, 520)},${H + 30}`, "about:blank"],
    { detached: true, stdio: "ignore", windowsHide: true });
  c.unref();
  for (let i = 0; i < 40; i++) { await sleep(250);
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) return; } catch {} }
  throw new Error("chrome did not come up");
}
async function connect() {
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } });
}
async function ensureBh(sid) {
  for (let i = 0; i < 25; i++) { if (await evalJs(sid, "!!(window.__bh && window.__bh.ready)").catch(() => false)) { await sleep(400); return; } await sleep(400); }
  throw new Error("__bh never came back");
}

const MENUS = {
  levels: async (sid) => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", windowsVirtualKeyCode: 48, code: "Digit0", key: "0", text: "0" }, sid);
    await send("Input.dispatchKeyEvent", { type: "keyUp", windowsVirtualKeyCode: 48, code: "Digit0", key: "0" }, sid);
    await sleep(300);
    await evalJs(sid, "sendAction('menu',{m:'levels'})"); await sleep(700);
  },
  board: async (sid) => { await evalJson(sid, "sendAction('menu',{m:'board',tab:'level'})"); await sleep(1400); },
  help: async (sid) => { await evalJs(sid, "sendAction('menu',{m:'help'})"); await sleep(700); },
  paused: async (sid) => { await evalJs(sid, "sendAction('pause')"); await sleep(600); },
  cards: async (sid) => {
    await evalJson(sid, "__bh.setSpeed(4)"); await evalJson(sid, "__bh.forceWave(3)");
    const t = await evalJson(sid, "__bh.target()");
    await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`);
    await evalJson(sid, "__bh.fire()").catch(() => {});
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) { if (await evalJson(sid, "__bh.state().phase") === "cards") break; await sleep(250); }
    await sleep(700);
  },
  over: async (sid) => {
    const t = await evalJson(sid, "__bh.target()");
    await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`).catch(() => {});
    await evalJson(sid, "__bh.setHp(1)").catch(() => {});
    await evalJson(sid, "__bh.fire()").catch(() => {});
    await sleep(400);
    await evalJson(sid, "__bh.setHp(0)").catch(() => {});
    const t0 = Date.now();
    while (Date.now() - t0 < 25000) { if (await evalJson(sid, "__bh.state().phase") === "over") break; await sleep(250); }
    await sleep(700);
  },
};

async function main() {
  mkdirSync(HERE, { recursive: true });
  await boot(); await connect();
  const t = await send("Target.createTarget", { url: URL_ });
  const targetId = t.result.targetId;
  const sid = (await send("Target.attachToTarget", { targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 }, sid);
  await send("Page.bringToFront", {}, sid).catch(() => {});
  const a11y = makeA11yStats(evalJson);
  const report = { t: new Date().toISOString(), tag: TAG, viewport: { w: W, h: H }, scenes: [], fail: [], shots: [] };
  try {
    for (const scene of Object.keys(MENUS)) {
      await ensureBh(sid);
      await evalJson(sid, "(() => { sendAction('menu',{m:null}); sendAction('pause'); return 1; })()").catch(() => {});
      await evalJson(sid, "__bh.startLevel(1)"); await evalJson(sid, "__bh.setSpeed(1)"); await sleep(800);
      try {
        await MENUS[scene](sid);
        const a = await a11y(sid);
        // the panel crop, at 2x, and only the panel: the rest of the frame is measured elsewhere
        // The clip is clamped to the viewport AND to positive numbers: CDP answers a negative or null
        // height with "mandatory field missing", which reads like a protocol bug and is really a crop
        // arithmetic one. Coerced at the edge so the failure cannot come back as NaN.
        // width/height, not w/h: Page.captureScreenshot's clip is a named-parameter struct and answers a
        // missing field with "mandatory field missing" rather than naming the field that is wrong.
        const box = await evalJson(sid, `(() => { const e = document.querySelector("#hud [data-modal]") || document.querySelector("#hud .panel"); if (!e) return null;
          const b = e.getBoundingClientRect();
          const pad = 18;
          const x = Math.max(0, Math.min(Math.round(b.x) - pad, innerWidth - 8));
          const y = Math.max(0, Math.min(Math.round(b.y) - pad, innerHeight - 8));
          return { x: x, y: y, width: Math.max(8, Math.min(Math.round(b.width) + pad * 2, innerWidth - x)),
                   height: Math.max(8, Math.min(Math.round(b.height) + pad * 2, innerHeight - y)) }; })()`);
        if (box && box.width > 8) {
          await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: W < 700 }, sid);
          await sleep(400);
          const r = await send("Page.captureScreenshot", { format: "png", fromSurface: true, clip: { ...box, scale: 1 } }, sid);
          const f = resolve(HERE, `${TAG}_${scene}_panel.png`);
          writeFileSync(f, Buffer.from(r.result.data, "base64"));
          report.shots.push({ scene, file: f, box });
          await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 }, sid);
          await sleep(300);
        } else report.shots.push({ scene, skipped: "no [data-modal] in the DOM" });
        const menu = a.controls.filter((c) => c.zone === "menu");
        report.scenes.push({ scene, a11y: a, panelShot: !!box });
        if (a.error) report.fail.push(`${scene}: a11y probe: ${a.error}`);
        else {
          if (a.bare.length) report.fail.push(`${scene}: ${a.bare.length} bare div/span onclick: ${a.bare.map((b) => b.cls).join(", ")}`);
          if (a.nameless.length) report.fail.push(`${scene}: nameless: ${a.nameless.join(", ")}`);
          if (a.unfocus.length) report.fail.push(`${scene}: not focusable: ${a.unfocus.map((u) => u.k).join(", ")}`);
          if (a.menuControls === 0) report.fail.push(`${scene}: no menu control carries a data-k — the menu is still a mouse-only room`);
        }
        console.log(`[panels] ${scene}: ${a.controlCount} controls (${a.menuControls} menu, ${a.topbarControls} topbar), ${a.realButtons} real <button>, bare ${a.bare.length}, panel ${box ? "shot" : "none"}`);
      } catch (e) {
        report.scenes.push({ scene, error: String(e && e.message || e) });
        report.fail.push(`${scene}: ${e && e.message || e}`);
      }
    }
    report.consoleErrors = await evalJson(sid, "__bh.errors()").catch(() => null);
  } finally {
    writeFileSync(resolve(HERE, `panels-${TAG}.json`), JSON.stringify(report, null, 2));
    await send("Target.closeTarget", { targetId }).catch(() => {});
  }
  for (const f of report.fail) console.error("[panels] FAIL: " + f);
  console.log(`[panels] done: ${report.fail.length} failure(s), consoleErrors=${JSON.stringify(report.consoleErrors)}`);
  process.exit(report.fail.length ? 1 : 0);
}
main().catch((e) => { console.error("[panels] fatal:", e); process.exit(1); });
