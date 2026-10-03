#!/usr/bin/env node
// 独立 timing 探针：验证「30fps 是窗口遮挡节流还是 fx 改动回退」。
// 对照 _seq.mjs Phase A，但先把浏览器窗口恢复 normal + 置前（occlusion 会把 rAF 压到 30fps 并让 screencast 攒帧）。
import { writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJson, evalJs, waitFor, sleep } from "../../../tools/lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";

const INJECT = `(() => {
  if (!window.__bh) return -1;
  window.__emitLog = [];
  const orig = window.__bh.ctx.emit.bind(window.__bh.ctx);
  window.__bh.ctx.emit = (n, p, o) => { if (n === "hitstop") window.__emitLog.push(n); return orig(n, p, o); };
  window.__probe = [];
  let last = performance.now();
  const loop = () => {
    const now = performance.now();
    window.__probe.push({ t: +now.toFixed(1), dt: +(now - last).toFixed(1), ts: +window.__bh.ctx.timeScale().toFixed(3) });
    last = now;
    if (window.__probe.length < 1200) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return 1;
})()`;

function browserWs() {
  const lines = readFileSync(process.env.LOCALAPPDATA + "/Google/Chrome/User Data/DevToolsActivePort", "utf8").trim().split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
  const st = { id: 0, pend: new Map() };
  ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && st.pend.has(msg.id)) { st.pend.get(msg.id)(msg); st.pend.delete(msg.id); } };
  st.send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++st.id;
    st.pend.set(i, (msg) => msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result));
    ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params }));
    setTimeout(() => { if (st.pend.has(i)) { st.pend.delete(i); rej(new Error("timeout " + method)); } }, 8000);
  });
  st.ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws error")); });
  st.close = () => { try { ws.close(); } catch {} };
  return st;
}

function summarize(probe) {
  const dts = probe.map((p) => p.dt).filter((d) => d > 0).sort((a, b) => a - b);
  const avg = dts.reduce((a, b) => a + b, 0) / Math.max(1, dts.length);
  return { frames: probe.length, avgFrameMs: +avg.toFixed(2), p95FrameMs: dts[Math.floor(dts.length * 0.95)] ?? null, maxFrameMs: dts[dts.length - 1] ?? null, estFps: +(1000 / avg).toFixed(1) };
}

async function volleyLoop(t, n) {
  for (let v = 0; v < n; v++) {
    for (let i = 0; i < 40; i++) {
      const phase = await evalJson(t, "__bh.state().phase");
      if (phase === "aim") break;
      if (phase === "cards") { await evalJson(t, "__bh.pickCard(0)"); continue; }
      await sleep(120);
    }
    const target = await evalJson(t, "__bh.target()");
    if (target) {
      await evalJson(t, `__bh.aimTo({x:${target.x},z:${target.z}})`);
      await evalJson(t, "__bh.fire()").catch(() => {});
    }
    await sleep(2600);
  }
}

async function main() {
  let ok = false;
  const t = await openTab(URL);
  const bws = browserWs();
  try {
    await bws.ready;
    const a = await bws.send("Target.attachToTarget", { targetId: t, flatten: true });
    const sid = a.sessionId;
    // 窗口恢复 normal + 置前：occluded/minimized 窗口 rAF 被 Chrome 节流（30fps 甚至 1fps），帧还会攒批
    try {
      const w = await bws.send("Browser.getWindowForTarget", { targetId: t });
      await bws.send("Browser.setWindowBounds", { windowId: w.windowId, bounds: { windowState: "normal" } });
      await bws.send("Browser.setWindowBounds", { windowId: w.windowId, bounds: { windowState: "minimized" } }).catch(() => {});
      await bws.send("Browser.setWindowBounds", { windowId: w.windowId, bounds: { windowState: "normal" } });
      console.log("[probe] window restored to normal, windowId =", w.windowId);
    } catch (e) { console.log("[probe] window restore skipped:", String(e)); }
    await bws.send("Page.bringToFront", {}, sid).catch(() => {});
    await bws.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
    await waitFor(t, "!!(window.__bh && window.__bh.ready)", 20000, 250);
    const boot = await evalJson(t, `(() => { try { return { ok: !!__bh.startLevel(1), errDiv: (document.getElementById('err')?.textContent || '').slice(0, 400) }; } catch (e) { return { err: String(e?.stack || e).slice(0, 800), errDiv: (document.getElementById('err')?.textContent || '').slice(0, 400) }; } })()`);
    if (boot.err || !boot.ok) { console.error("[probe] startLevel failed:", JSON.stringify(boot)); throw new Error("startLevel failed"); }
    await evalJson(t, "__bh.setSpeed(1)");
    await evalJson(t, "__bh.forceWave(5)");
    await sleep(600);
    await evalJs(t, INJECT);
    await volleyLoop(t, 5);
    await sleep(1200);
    const probe = await evalJson(t, "window.__probe");
    const emit = await evalJson(t, "window.__emitLog");
    const summary = summarize(probe);
    writeFileSync(resolve(HERE, "probe-window-fix.json"), JSON.stringify({ note: "窗口 normal+置前后的纯 timing 探针", ...summary, hitstops: emit.length, probe: probe.map((p) => p.dt) }, null, 2));
    console.log("[probe]", JSON.stringify(summary), "hitstops:", emit.length);
    ok = true;
  } catch (e) {
    console.error("[probe] fatal:", e);
  } finally {
    bws.close();
    await closeTab(t).catch(() => {});
    process.exit(ok ? 0 : 1); // 显式退出防残留句柄挂住；失败带非零码，不吞错
  }
}
main().catch((e) => { console.error("[probe] fatal:", e); process.exit(1); });
