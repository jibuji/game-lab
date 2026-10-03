#!/usr/bin/env node
// A/B 定位帧率开销：idle（空场不开火） vs 开火全特效 vs 拦截 fx 事件（无粒子、其余反馈照常）
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJson, evalJs, waitFor, sleep } from "../../../tools/lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";

const PROBE_START = `(() => {
  window.__probe = [];
  let last = performance.now();
  const loop = () => {
    const now = performance.now();
    window.__probe.push(now - last);
    last = now;
    if (window.__probe.length < 400) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return 1;
})()`;

async function evalJsonS(target, expr) {
  try { return await evalJson(target, expr); } catch { const v = await evalJs(target, expr); return typeof v === "string" ? JSON.parse(v) : v; }
}

function stats(dts) {
  const xs = dts.filter((d) => d > 0 && d < 1000).sort((a, b) => a - b);
  const avg = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  return { n: xs.length, avg: +avg.toFixed(2), p50: xs[Math.floor(xs.length * 0.5)]?.toFixed(1), p95: xs[Math.floor(xs.length * 0.95)]?.toFixed(1), fps: +(1000 / avg).toFixed(1) };
}

async function volleyLoop(t, n) {
  for (let v = 0; v < n; v++) {
    for (let i = 0; i < 40; i++) {
      const phase = await evalJsonS(t, "__bh.state().phase");
      if (phase === "aim") break;
      if (phase === "cards") { await evalJsonS(t, "__bh.pickCard(0)"); continue; }
      await sleep(120);
    }
    const target = await evalJsonS(t, "__bh.target()");
    if (target) {
      await evalJson(t, `__bh.aimTo({x:${target.x},z:${target.z}})`);
      await evalJsonS(t, "__bh.fire()").catch(() => {});
    }
    await sleep(2400);
  }
}

async function main() {
  let ok = false;
  const t = await openTab(URL);
  const out = {};
  try {
    await waitFor(t, "!!(window.__bh && window.__bh.ready)", 20000, 250);
    const boot = await evalJson(t, `(() => { try { return { ok: !!__bh.startLevel(1) }; } catch (e) { return { err: String(e?.stack || e).slice(0, 500) }; } })()`);
    if (!boot.ok) throw new Error("startLevel failed: " + boot.err);
    await evalJsonS(t, "__bh.setSpeed(1)");
    await evalJsonS(t, "__bh.forceWave(5)");

    // A. idle：空场不开火（摆好怪，纯渲染基线）
    await sleep(700);
    await evalJs(t, PROBE_START);
    await sleep(4000);
    out.idle = stats(await evalJsonS(t, "window.__probe"));

    // B. 开火全特效
    await evalJs(t, PROBE_START);
    await volleyLoop(t, 3);
    await sleep(600);
    out.volleyFx = stats(await evalJsonS(t, "window.__probe"));

    // C. 拦截 fx 粒子事件（顿帧/震屏/数字照常，只有粒子没了）
    await evalJsonS(t, "__bh.startLevel(1)");
    await sleep(500);
    await evalJs(t, `(() => { const orig = __bh.ctx.emit.bind(__bh.ctx); __bh.ctx.emit = (n, p, o) => (n === "fx" ? null : orig(n, p, o)); return 1; })()`);
    await evalJs(t, PROBE_START);
    await volleyLoop(t, 3);
    await sleep(600);
    out.volleyNoFx = stats(await evalJsonS(t, "window.__probe"));

    console.log("[ab]", JSON.stringify(out, null, 1));
    ok = true;
  } catch (e) {
    console.error("[ab] fatal:", e);
  } finally {
    await closeTab(t).catch(() => {});
    process.exit(ok ? 0 : 1);
  }
}
main().catch((e) => { console.error("[ab] fatal:", e); process.exit(1); });

