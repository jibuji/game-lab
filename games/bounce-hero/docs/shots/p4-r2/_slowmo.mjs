#!/usr/bin/env node
// 三连杀慢动作取证：密集怪阵 + 多球齐射，逼出 0.55s 内的第 3 次击杀（kill() 的 killChain>=2 分支），
// 逐帧记录 ctx.timeScale() 与 hitstop/slowMo 的 emit —— ts=0 是顿帧冻结、0<ts<1 是慢动作，
// 两段时序都由帧时间戳直接证明，不靠"看代码觉得对"。
//
// 产出：docs/shots/p4-r2/slowmo.json（summary + 事件分级 + 慢动作窗口逐帧轨迹）
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, sleep } from "../../../tools/lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "slowmo.json");

function browserWs() {
  const lines = readFileSync(process.env.LOCALAPPDATA + "/Google/Chrome/User Data/DevToolsActivePort", "utf8").trim().split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
  const st = { id: 0, pend: new Map() };
  ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && st.pend.has(msg.id)) { st.pend.get(msg.id)(msg); st.pend.delete(msg.id); } };
  st.send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++st.id;
    st.pend.set(i, (msg) => msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result));
    ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params }));
    setTimeout(() => { if (st.pend.has(i)) { st.pend.delete(i); rej(new Error("timeout " + method)); } }, 10000);
  });
  st.ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws error")); });
  st.close = () => { try { ws.close(); } catch {} };
  return st;
}

async function main() {
  let ok = false;
  const t = await openTab("http://localhost:5173/");
  const bws = browserWs();
  try {
    await bws.ready;
    const a = await bws.send("Target.attachToTarget", { targetId: t, flatten: true });
    const sid = a.sessionId;
    await bws.send("Page.bringToFront", {}, sid).catch(() => {});
    await bws.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
    await bws.send("Page.enable", {}, sid).catch(() => {});
    await bws.send("Runtime.enable", {}, sid).catch(() => {});
    const raw = (expression) => bws.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sid);
    const ev = async (expression) => (await raw(expression)).result?.value;
    const evJson = async (expr) => { const v = await raw(`JSON.stringify(${expr})`); if (v.exceptionDetails) throw new Error("page: " + JSON.stringify(v.exceptionDetails).slice(0, 300)); return v.result?.value == null ? null : JSON.parse(v.result.value); };
    const waitFor = async (expr, ms = 25000, iv = 250) => { const t0 = Date.now(); for (;;) { const v = await raw(expr); if (!v.exceptionDetails && v.result?.value) return true; if (Date.now() - t0 > ms) throw new Error("waitFor timeout: " + expr); await sleep(iv); } };

    await waitFor("!!(window.__bh && window.__bh.ready)");
    await ev(`(() => {
      window.__ev = []; window.__probe = [];
      const orig = __bh.ctx.emit.bind(__bh.ctx);
      __bh.ctx.emit = (n, p) => { if (["hitstop","slowMo","screenShake","shockwave","screenFlash"].includes(n)) window.__ev.push({ n, pt: +performance.now().toFixed(1), dur: p?.duration ?? null, scale: p?.scale ?? null, intensity: p?.intensity ?? null, color: p?.color ?? null }); return orig(n, p); };
      let last = performance.now();
      const loop = () => { const now = performance.now(); const s = __bh.state();
        window.__probe.push({ t: +now.toFixed(1), dt: +(now - last).toFixed(1), ts: +__bh.ctx.timeScale().toFixed(3), kills: s.kills | 0, combo: s.combo | 0, dmg: Math.round(s.dmg || 0) });
        last = now; if (window.__probe.length < 4000) requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      return 1;
    })()`);
    await evJson("__bh.startLevel(1)");
    await evJson("__bh.setSpeed(1)");
    await evJson("__bh.forceWave(6)");   // 怪多、球多 → 0.55s 内三次击杀容易凑齐
    await sleep(1200);

    const volley = async () => {
      const s = await evJson("__bh.state()");
      if (s.phase === "cards") { await evJson("__bh.pickCard(0)"); return true; }
      if (s.phase !== "aim") return false;
      const t2 = await evJson("__bh.target()");
      if (!t2) return false;
      await evJson(`__bh.aimTo({x:${t2.x},z:${t2.z}})`);
      await evJson("__bh.fire()");
      return true;
    };
    const t0 = Date.now();
    let volleys = 0;
    while (Date.now() - t0 < 60000) {
      for (let i = 0; i < 60; i++) { const s = await evJson("__bh.state().phase"); if (s === "aim" || s === "cards") break; await sleep(90); }
      if (await volley()) { volleys++; await sleep(1500); } else await sleep(300);
    }

    const probe = await evJson("window.__probe");
    const evs = await evJson("window.__ev");
    const errs = await evJson("__bh.errors()");
    const tiers = {};
    for (const e of evs) if (e.n === "hitstop") tiers[e.dur] = (tiers[e.dur] || 0) + 1;
    const slows = evs.filter((e) => e.n === "slowMo");
    // 慢动作窗口：每段 slowMo 前后各 700ms 的逐帧轨迹
    const windows = slows.map((s) => {
      const from = s.pt - 700, to = s.pt + 900;
      const fr = probe.filter((p) => p.t >= from && p.t <= to);
      let run = 0, maxRun = 0;
      for (const p of fr) { if (p.ts > 0 && p.ts < 0.999) { run += p.dt; maxRun = Math.max(maxRun, run); } else run = 0; }
      return { pt: s.pt, scale: s.scale, dur: s.dur, slowFrames: fr.filter((p) => p.ts > 0 && p.ts < 0.999).length, maxSlowRunMs: +maxRun.toFixed(0), trace: fr };
    });
    const zeroFrames = probe.filter((p) => p.ts === 0);
    let run = 0, maxHit = 0;
    for (const p of probe) { if (p.ts === 0) { run += p.dt; maxHit = Math.max(maxHit, run); } else run = 0; }
    const dts = probe.map((p) => p.dt).filter((d) => d > 0 && d < 1000).sort((x, y) => x - y);
    const out = {
      note: "三连杀慢动作 + 顿帧分级取证：wave6 密集怪阵多球齐射，rAF 逐帧记 dt / ts=ctx.timeScale()，emit 拦 hitstop/slowMo。ts=0 顿帧冻结，0<ts<1 慢动作。",
      volleys,
      summary: { frames: probe.length, hitstopFrames: zeroFrames.length, maxHitstopRunMs: +maxHit.toFixed(0), hitstopTiers: tiers, slowmoEvents: slows.length, avgFrameMs: +(dts.reduce((a, b) => a + b, 0) / dts.length).toFixed(1), p95FrameMs: dts[Math.floor(dts.length * 0.95)], maxKills: Math.max(...probe.map((p) => p.kills)) },
      slowMoWindows: windows,
      emitLog: evs,
      consoleErrors: errs.length,
    };
    writeFileSync(OUT, JSON.stringify(out, null, 2));
    console.log("[slowmo]", JSON.stringify(out.summary), "windows:", windows.length, "errors:", errs.length);
    ok = slows.length > 0;
  } catch (e) {
    console.error("[slowmo] fatal:", String(e).slice(0, 1500));
  } finally {
    bws.close();
    await closeTab(t).catch(() => {});
    process.exit(ok ? 0 : 1);
  }
}
main().catch((e) => { console.error("[slowmo] fatal:", e); process.exit(1); });
