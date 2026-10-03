#!/usr/bin/env node
// P9-r7 one-off: save a 3x crop around the bottom chip pair so the ring's crossings can be looked at,
// not just scored. Same self-owned Chrome, same Emulation path as the evidence run.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
const PORT = process.env.P9_CDP_PORT || "9458";
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = resolve("docs/shots/p9-r7");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pend = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => { const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 30000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
}
const ev = async (sid, code) => (await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid)).result?.result?.value;
const main = async () => {
  try { await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1200) }); } catch {
    const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(tmpdir(), "p9r7-zoom")}`,
      "--no-first-run", "--hide-scrollbars", "--window-size=800,500", "--force-device-scale-factor=1", "about:blank"],
      { detached: true, stdio: "ignore", windowsHide: true });
    c.unref();
    for (let i = 0; i < 40; i++) { await sleep(250); try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) break; } catch {} }
  }
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } });
  const t = await send("Target.createTarget", { url: URL_ });
  const sid = (await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
  const W = +(process.env.P9_W || 2208), H = +(process.env.P9_H || 968), DSF = +(process.env.P9_DSF || 3);
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DSF, mobile: W < 700 }, sid);
  for (let i = 0; i < 40; i++) { await sleep(500); if (await ev(sid, "!!(window.__bh&&window.__bh.ready)").catch(() => false)) break; }
  await ev(sid, "__bh.startLevel(1)"); await sleep(3000);
  const what = process.env.P9_WHAT || "footer";
  const box = await ev(sid, `(() => {
    if (${JSON.stringify(what)} === "crossing") return { x: 1185, y: 872, w: 70, h: 56 };
    const R = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    if (${JSON.stringify(what)} === "marks") { const t = R("#hud .rbtn:nth-of-type(2)") || R("#hud .lvchip"); const h = R("#hud .helpbtn");
      if (!h) return null; return { x: (t ? t.x : h.x) - 8, y: h.y - 8, w: (h.x + h.w + 8) - (t ? t.x - 8 : h.x - 8), h: h.h + 16 }; }
    if (${JSON.stringify(what)} === "footer") { const p = R("#hud .heroplate"); return p && { x: p.x - 40, y: p.y - 40, w: p.w + 80, h: p.h + 80 }; }
    if (${JSON.stringify(what)} === "topbar") { const a = R("#hud .toprow"); const b = R("#hud .coinplate");
      return { x: 0, y: 0, w: Math.min(innerWidth, (b ? b.x + b.w : 400) + 20), h: (a ? a.y + a.h : 120) + 26 }; }
    return R("#hud .waveplate");
  })()`);
  const tag = `${what}-${W}x${H}@${DSF}`;
  const r = await send("Page.captureScreenshot", { format: "png", fromSurface: true, clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 } }, sid);
  const f = resolve(OUT, `zoom-${tag}.png`);
  writeFileSync(f, Buffer.from(r.result.data, "base64"));
  console.log("wrote", f, JSON.stringify(box));
  await send("Target.closeTarget", { targetId: t.result.targetId }).catch(() => {});
  process.exit(0);
};
main().catch((e) => { console.error(e); process.exit(1); });
