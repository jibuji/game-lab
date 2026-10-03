#!/usr/bin/env node
// P9-r8 · the crop the brief asks for by name: "加第三档后最坏交叉点的 ΔE 与 3× 裁切图".
//
// Two crops of the SAME frame, because they answer different questions:
//   3x  the whole bottom pair, which is the only zoom at which "is this ring washed out" is a judgement
//       anybody can make — a 2px rim is 6 device px at 3x and you can see what it is doing to the chip.
//   8x  the single worst crossing, which is the only zoom at which "can you read the outline here" is.
// Both are read off one frame: a two-frame diff would measure the world's motion, not the adjacency.
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
const PORT = process.env.P9_CDP_PORT || "9459";
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = resolve("docs/shots/p9-r8");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pend = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => { const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 45000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
}
const ev = async (sid, code) => (await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid)).result?.result?.value;
const evJson = async (sid, e) => { const v = await ev(sid, `JSON.stringify(${e})`); return v == null ? null : JSON.parse(v); };

async function boot() {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1200) }); if (r.ok) return; } catch {}
  const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(tmpdir(), "p9r8-zoom")}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--window-size=800,500", "--force-device-scale-factor=1", "about:blank"],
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
async function shot(sid, file, clip) {
  const r = await send("Page.captureScreenshot", { format: "png", fromSurface: true, clip: { ...clip, scale: 1 } }, sid);
  writeFileSync(file, Buffer.from(r.result.data, "base64"));
  return file;
}

const W = +(process.env.P9_W || 2208), H = +(process.env.P9_H || 968);

async function main() {
  mkdirSync(OUT, { recursive: true });
  await boot(); await connect();
  const t = await send("Target.createTarget", { url: URL_ });
  const targetId = t.result.targetId;
  const sid = (await send("Target.attachToTarget", { targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 }, sid);
  await send("Page.bringToFront", {}, sid).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(500); if (await ev(sid, "!!(window.__bh&&window.__bh.ready)").catch(() => false)) break; }
  await ev(sid, "__bh.startLevel(1)");
  await ev(sid, "__bh.setSpeed(8)").catch(() => {});
  await ev(sid, "__bh.forceWave(10)");
  let boss = null, guard = 0;
  while (!boss && guard++ < 80) {
    const st = await evJson(sid, "__bh.state()").catch(() => null);
    if (!st) { await sleep(300); continue; }
    if (st.boss) { boss = st.boss; break; }
    if (st.hp < st.maxHp) await evJson(sid, `__bh.setHp(${st.maxHp})`).catch(() => {});
    if (st.phase === "cards") { await evJson(sid, "__bh.pickCard(0)").catch(() => {}); await sleep(260); continue; }
    if (st.phase === "over" || st.phase === "win") { await evJson(sid, "__bh.revive()").catch(() => {});
      await evJson(sid, "__bh.startLevel(1)").catch(() => {}); await sleep(400); continue; }
    const m = await evJson(sid, "__bh.target()").catch(() => null);
    if (!m) { await sleep(300); continue; }
    await evJson(sid, `__bh.aimTo({x:${m.x},z:${m.z}})`).catch(() => {});
    await evJson(sid, "__bh.fire()").catch(() => {});
    await sleep(380);
  }
  if (!boss) throw new Error("boss never arrived");
  await ev(sid, `__bh.ctx.pushInput("aim", {p:"up", u:0.5, v:0.5, a:innerWidth/innerHeight})`).catch(() => {});
  await sleep(1600);   // long enough for at least two ring samples (400ms apart) to have run

  const info = await evJson(sid, `(() => {
    const ringOf = (s) => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e);
      return { sel: s, border: cs.borderTopColor, w: cs.borderTopWidth, ring: cs.getPropertyValue("--ring").trim() }; };
    const R = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    const p = R("#hud .heroplate"), hp = R("#hud .hpchip"), ball = R("#hud .ballchip");
    return { pair: p, hpchip: hp, ballchip: ball,
             rings: [ringOf("#hud .hpchip"), ringOf("#hud .ballchip"), ringOf("#hud .topbar .rbtn"), ringOf("#hud .langchip")],
             heroWorldX: (() => { try { const o = window.__bh.ctx.getObject(document.querySelector("[data-hero-hp]").dataset.worldAnchor); return o?.feetPosition?.x ?? null; } catch { return null; } })() };
  })()`);
  console.log("[zoom] live rings: " + JSON.stringify(info.rings));
  console.log("[zoom] heroWorldX=" + info.heroWorldX + "  hpchip=" + JSON.stringify(info.hpchip));

  // Controlled pair, same build / same frame / same crops: the ONLY difference is which value --ring
// resolves to. An author !important beats a normal inline custom property, so pinning the two-candidate
// value reproduces exactly what R7 shipped on this frame without rolling a file back.
const PIN = process.env.P9_PIN;
if (PIN) {
  await ev(sid, `(() => { const st = document.createElement("style"); st.id = "p9r8-pin";
    st.textContent = "#hud,#hud *{--ring:var(--plate-ring-dark) !important}";
    document.head.appendChild(st); return 1; })()`);
  await sleep(700);
}
const tag = process.env.P9_TAG || `footer-boss-${W}x${H}`;
if (PIN) console.log("[zoom] PINNED to the two-candidate ring " + PIN + " for the controlled pair");
  for (const [zoom, box, name] of [
    [3, info.pair && { x: info.pair.x - 46, y: info.pair.y - 46, width: info.pair.w + 92, height: info.pair.h + 92 }, "pair"],
    [8, info.hpchip && { x: info.hpchip.x - 22, y: info.hpchip.y - 22, width: info.hpchip.w + 44, height: info.hpchip.h + 44 }, "hpchip"],
  ]) {
    if (!box || box.width < 4) continue;
    await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: zoom, mobile: W < 700 }, sid);
    await sleep(600);
    const f = await shot(sid, resolve(OUT, `zoom-${tag}@${zoom}-${name}.png`), box);
    console.log(`[zoom] ${f}`);
  }
  await send("Target.closeTarget", { targetId }).catch(() => {});
}
main().then(() => process.exit(0)).catch((e) => { console.error("[zoom] fatal:", e); process.exit(1); });
