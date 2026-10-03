#!/usr/bin/env node
// P9-R8 · dump the REAL footer ring band, so the third ring tier is chosen by pixels and not by taste.
//
// R7 closed on: "boss scene, HP chip, dE 9.31 / 9.66; on the same batch of band pixels the light candidate
// scores 3.32 and the dark one 5.47, so no single 2px colour lives there; the only fix is a third,
// mid-lightness candidate — and that one reads washed out in a 3x crop." R7 rejected the third tier on
// sight and left the decision to the next round. This script is the half of that decision that is not
// taste: it takes the band EXACTLY as ui.js samples it (3.5..10 CSS px outside the chip silhouette,
// every pixel that lands on another HUD control dropped) and writes the raw sRGB triples to disk, so the
// candidate search runs offline on the frame's own pixels and the same band can be re-scored for any
// number of candidates without going back to the browser.
//
// It is a screenshot read, not a two-frame diff: the band is read out of ONE frame, because the world
// animates and a diff would measure motion.
//
// Usage: node docs/shots/p9-r8/_ring-band.mjs --scene boss --w 2208 --h 968 --tag boss-2208
import { mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CDP_PORT = process.env.P9_CDP_PORT || "9472"; // own Chrome again: 9462 is _kb, 9452 is R7's
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function parseArgs(argv) {
  const o = { w: 2208, h: 968, dsf: 2, scene: "boss", tag: "boss-2208", level: 1, shots: 3 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--w") o.w = +next(); else if (a === "--h") o.h = +next();
    else if (a === "--scene") o.scene = next(); else if (a === "--tag") o.tag = next();
    else if (a === "--level") o.level = +next(); else if (a === "--shots") o.shots = +next();
    else throw new Error("unknown arg " + a);
  }
  return o;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null, seq = 0; const pend = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => { const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 45000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
}
async function boot(opt) {
  try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1500) }); if (r.ok) return; } catch {}
  const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${resolve(tmpdir(), "p9r8-ring-" + opt.w + "x" + opt.h)}`, "--no-first-run", "--no-default-browser-check",
    "--hide-scrollbars", `--window-size=${Math.max(opt.w + 130, 520)},${opt.h + 30}`, "--force-device-scale-factor=1", "about:blank"],
    { detached: true, stdio: "ignore", windowsHide: true });
  c.unref();
  for (let i = 0; i < 40; i++) { await sleep(250);
    try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) return; } catch {} }
  throw new Error("chrome did not come up");
}
async function connect() {
  const j = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).json();
  ws = new WebSocket(j.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (m) => { const x = JSON.parse(m.data); if (x.id && pend.has(x.id)) { pend.get(x.id)(x); pend.delete(x.id); } });
}
const evalJs = async (sid, code) => {
  const r = await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid);
  if (r.result?.exceptionDetails) throw new Error("eval: " + (r.result.exceptionDetails.text || "") + " " + JSON.stringify(r.result.exceptionDetails.exception?.description || "").slice(0, 300));
  return r.result?.result?.value;
};
const evalJson = async (sid, e) => { const v = await evalJs(sid, `JSON.stringify(${e})`); return v == null ? null : JSON.parse(v); };
async function ensureBh(sid, tries = 25) {
  for (let i = 0; i < tries; i++) { if (await evalJs(sid, "!!(window.__bh && window.__bh.ready)").catch(() => false)) { await sleep(500); return; } await sleep(400); }
  throw new Error("window.__bh never came back");
}

// the band, byte for byte the band: ui.js ringSample() uses RING_IN 3.5 / RING_OUT 10 CSS px, signed
// distance to a rounded box of radius min(w,h)/2, and drops anything landing on another HUD control's
// box. Only thing added here: pixels are KEPT instead of being reduced to a mean.
const BAND_DEF = `window.__p9band = async function(url, dsf, boxes, mask) {
  const im = new Image(); im.src = url; await im.decode();
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, IW = c.width, IH = c.height;
  const IN = 3.5 * dsf, OUT = 10 * dsf;
  const sd = (px, py, hx, hy, r) => { const qx = Math.abs(px)-hx+r, qy = Math.abs(py)-hy+r;
    return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r; };
  const out = [];
  for (const b of boxes) {
    const hx = b.w*dsf/2, hy = b.h*dsf/2, rr = Math.min(b.radius*dsf, hx, hy);
    const cx = (b.x + b.w/2)*dsf, cy = (b.y + b.h/2)*dsf;
    const px = [];
    for (let y = Math.max(0, Math.floor(cy-hy-OUT)); y <= Math.min(IH-1, Math.ceil(cy+hy+OUT)); y++)
      for (let x = Math.max(0, Math.floor(cx-hx-OUT)); x <= Math.min(IW-1, Math.ceil(cx+hx+OUT)); x++) {
        let blocked = false;
        for (const m of mask) {
          if (m.x === b.x && m.y === b.y) continue;
          if (x+0.5 >= m.x*dsf-1 && x+0.5 <= (m.x+m.w)*dsf+1 && y+0.5 >= m.y*dsf-1 && y+0.5 <= (m.y+m.h)*dsf+1) { blocked = true; break; }
        }
        if (blocked) continue;
        const s = sd(x+0.5-cx, y+0.5-cy, hx, hy, rr);
        if (s < IN || s > OUT) continue;
        const k = (y*IW+x)*4;
        // the DISTANCE is stored with the colour on purpose: the acceptance metric (R6/R7 nearestMinDE)
        // pairs each ring pixel with the SPATIALLY NEAREST band pixel, so it only ever looks at the ~1px
        // shell right outside the rim, while the sampler's own band is 6.5px deep. Those are two different
        // questions and a rule tuned on one of them says nothing about the other — so both are kept.
        px.push([d[k], d[k+1], d[k+2], +((s/dsf).toFixed(2))]);
      }
    out.push({ name: b.name, n: px.length, px });
  }
  return out;
};`;

// The chip silhouettes and the "painted HUD" mask, straight out of the page. One copy, used at every dsf
// and every frame: two copies of this expression is how a mask and a box drift apart and the probe starts
// measuring its own crop.
const GEO2 = `(() => {
  const R = (e) => { const r = e.getBoundingClientRect(); let rad = parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0;
    if (/999/.test(getComputedStyle(e).borderTopLeftRadius)) rad = Math.min(r.width, r.height)/2;
    return { x:+r.x.toFixed(2), y:+r.y.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2), radius:+rad.toFixed(2) }; };
  const boxes = [];
  for (const sel of ["#hud .ballchip", "#hud .hpchip"]) for (const e of document.querySelectorAll(sel)) { const r = R(e); if (r.w > 4) { r.name = sel; r.sel = sel; boxes.push(r); } }
  const mask = [];
  for (const e of document.querySelectorAll("#hud *")) {
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (r.width >= innerWidth*0.95) continue;
    if (e.classList && e.classList.contains("topscrim")) continue;
    const cs = getComputedStyle(e);
    if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity <= 0.02) continue;
    const paints = (cs.backgroundColor && cs.backgroundColor !== "transparent") || (cs.backgroundImage && cs.backgroundImage !== "none")
      || (parseFloat(cs.borderTopWidth) || 0) > 0 || (cs.boxShadow && cs.boxShadow !== "none");
    if (!paints) continue;
    mask.push({ x:+r.x.toFixed(2), y:+r.y.toFixed(2), w:+r.width.toFixed(2), h:+r.height.toFixed(2) });
  }
  return { boxes, mask };
})()`;

async function main() {
  const opt = parseArgs(process.argv);
  mkdirSync(HERE, { recursive: true });
  await boot(opt); await connect();
  const a = await send("Target.createTarget", { url: URL_ });
  const targetId = a.result.targetId;
  const sid = (await send("Target.attachToTarget", { targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: opt.w, height: opt.h, deviceScaleFactor: 1, mobile: opt.w < 700 }, sid);
  await send("Page.bringToFront", {}, sid).catch(() => {});
  const out = { t: new Date().toISOString(), viewport: { w: opt.w, h: opt.h }, scene: opt.scene, bandCssPx: [3.5, 10], dsf: opt.dsf, chips: [] };
  try {
    await ensureBh(sid);
    await evalJson(sid, `__bh.startLevel(${opt.level})`);
    await sleep(1200);
    if (opt.scene === "boss") {
      await evalJson(sid, "__bh.setSpeed(8)").catch(() => {});
      await evalJson(sid, "__bh.forceWave(10)");
      let boss = null, guard = 0;
      while (!boss && guard++ < 80) {
        const st = await evalJson(sid, "__bh.state()").catch(() => null);
        if (!st) { await sleep(300); continue; }
        if (st.boss) { boss = st.boss; break; }
        if (st.hp < st.maxHp) await evalJson(sid, `__bh.setHp(${st.maxHp})`).catch(() => {});
        if (st.phase === "cards") { await evalJson(sid, "__bh.pickCard(0)").catch(() => {}); await sleep(260); continue; }
        if (st.phase === "over" || st.phase === "win") { await evalJson(sid, "__bh.revive()").catch(() => {});
          await evalJson(sid, `__bh.startLevel(${opt.level})`).catch(() => {}); await sleep(400); continue; }
        const t = await evalJson(sid, "__bh.target()").catch(() => null);
        if (!t) { await sleep(300); continue; }
        await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`).catch(() => {});
        await evalJson(sid, "__bh.fire()").catch(() => {});
        await sleep(380);
      }
      if (!boss) throw new Error("boss never arrived");
      await evalJson(sid, `__bh.ctx.pushInput("aim", {p:"up", u:0.5, v:0.5, a:innerWidth/innerHeight})`).catch(() => {});
      await sleep(1200);
    }
    const DSF = opt.dsf;
    await send("Emulation.setDeviceMetricsOverride", { width: opt.w, height: opt.h, deviceScaleFactor: DSF, mobile: opt.w < 700 }, sid);
    await sleep(500);
    // re-read the boxes at the new dsf: CSS px do not move, but the round-trip through getBoundingClientRect
    // is what the probe and ui.js both read, so the clip and the boxes must come from the same frame.
    const geo2 = await evalJson(sid, GEO2);
    const xs = geo2.boxes, x0 = Math.max(0, Math.floor(Math.min(...xs.map((b) => b.x)) - 20));
    const y0 = Math.max(0, Math.floor(Math.min(...xs.map((b) => b.y)) - 20));
    const x1 = Math.min(opt.w, Math.ceil(Math.max(...xs.map((b) => b.x + b.w)) + 20));
    const y1 = Math.min(opt.h, Math.ceil(Math.max(...xs.map((b) => b.y + b.h)) + 20));
    const clip = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    await evalJs(sid, BAND_DEF);
    const shift = (r) => ({ ...r, x: +(r.x - x0).toFixed(2), y: +(r.y - y0).toFixed(2) });
    // SEVERAL frames, not one. The road under the chips is a grey CONTINUUM, so which single tone lands in
    // the 3.5..10px band depends on exactly where the hero and the board markings are on that frame — and
    // a single frame is how a candidate gets chosen for a frame it will never meet again. Each band is
    // read out of ONE frame (a two-frame diff would measure the world's motion, not the adjacency).
    out.frames = [];
    for (let k = 0; k < opt.shots; k++) {
      if (k) await sleep(900);
      const g = await evalJson(sid, GEO2);
      if (!g?.boxes?.length) break;
      const cx0 = Math.max(0, Math.floor(Math.min(...g.boxes.map((b) => b.x)) - 20));
      const cy0 = Math.max(0, Math.floor(Math.min(...g.boxes.map((b) => b.y)) - 20));
      const cx1 = Math.min(opt.w, Math.ceil(Math.max(...g.boxes.map((b) => b.x + b.w)) + 20));
      const cy1 = Math.min(opt.h, Math.ceil(Math.max(...g.boxes.map((b) => b.y + b.h)) + 20));
      const cl = { x: cx0, y: cy0, width: cx1 - cx0, height: cy1 - cy0 };
      const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true, clip: { ...cl, scale: 1 } }, sid);
      const url = "data:image/png;base64," + shot.result.data;
      const sh = (r) => ({ ...r, x: +(r.x - cx0).toFixed(2), y: +(r.y - cy0).toFixed(2) });
      const res = await evalJs(sid, `window.__p9band(${JSON.stringify(url)}, ${DSF}, ${JSON.stringify(g.boxes.map(sh))}, ${JSON.stringify(g.mask.map(sh))})`);
      out.frames.push({ k, clip: cl, boxes: g.boxes, chips: res, n: res.reduce((a, c) => a + c.n, 0) });
    }
    out.chips = out.frames[0].chips;   // first frame kept flat for readers that only want the headline
    out.clip = out.frames[0].clip; out.boxes = out.frames[0].boxes;
    out.totalPx = out.frames.reduce((a, f) => a + f.n, 0);
    console.log(`[band] ${opt.tag}: ${out.frames.length} frame(s), ${out.totalPx} band pixels total, per frame ${out.frames.map((f) => f.n).join("/")}`);
  } finally {
    writeFileSync(resolve(HERE, `band-${opt.tag}.json`), JSON.stringify(out));
    await send("Target.closeTarget", { targetId }).catch(() => {});
  }
  process.exit(out.totalPx > 0 ? 0 : 1);
}
main().catch((e) => { console.error("[band] fatal:", e); process.exit(1); });
