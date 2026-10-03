// P10-R1: 本地游戏真玩一局 + 实时混音/帧时序采样（headless Chrome，window.__bh 真实输入路径）
// 用法: node docs/shots/p10-r1/live-test.mjs [--seconds 45]
// 产物: docs/shots/p10-r1/live-test.json
import { launchHeadlessChrome, openPage, pollPage, CDP } from "./cdp-lite.mjs";
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SECS = parseInt((process.argv.find((a) => a.startsWith("--seconds=")) ?? "").split("=")[1] ?? "45", 10);

// 页面脚本执行前注入：接管 destination（分析器 tap）+ 帧时序采样
const TAP_SCRIPT = `(() => {
  const orig = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "destination");
  const taps = new Map();
  const startTap = (t) => {
    t.samples = []; t.t0 = performance.now();
    clearInterval(t.timer);
    t.timer = setInterval(() => {
      const td = new Float32Array(t.an.fftSize);
      t.an.getFloatTimeDomainData(td);
      let peak = 0, sum2 = 0;
      for (let i = 0; i < td.length; i++) { const a = Math.abs(td[i]); if (a > peak) peak = a; sum2 += td[i] * td[i]; }
      t.samples.push({ t: +(performance.now() - t.t0).toFixed(0), rms: +(20 * Math.log10(Math.sqrt(sum2 / td.length) || 1e-9)).toFixed(1), peak: +(20 * Math.log10(peak || 1e-9)).toFixed(1) });
    }, 100);
  };
  Object.defineProperty(BaseAudioContext.prototype, "destination", {
    get() {
      if (!taps.has(this)) {
        const real = orig.get.call(this);
        const mix = this.createGain();
        const an = this.createAnalyser();
        an.fftSize = 2048; an.smoothingTimeConstant = 0.3;
        mix.connect(real); mix.connect(an);
        const t = { mix, an, real, samples: [], t0: performance.now(), timer: null };
        taps.set(this, t);
        startTap(t);
      }
      return taps.get(this).mix;
    },
    configurable: true,
  });
  window.__lt = {
    taps,
    start() {
      for (const t of taps.values()) startTap(t);
      window.__frames = [];
      let last = performance.now();
      const tick = () => { const now = performance.now(); window.__frames.push(+(now - last).toFixed(1)); last = now; if (window.__frames.length < 6000) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      return "sampling";
    },
    stop() {
      const out = [];
      for (const t of taps.values()) { clearInterval(t.timer); out.push(t.samples); }
      return out;
    },
  };
})();`;

const chrome = await launchHeadlessChrome({ port: 9335 });
let cdp;
try {
  // 先注入仪表到“文档创建前”，保证在页面任何脚本（含 audio.js 单例初始化）之前生效
  const wsUrl = (await (await fetch(`http://127.0.0.1:${chrome.port}/json/list`)).json()).find((t) => t.type === "page").webSocketDebuggerUrl;
  cdp = await new CDP(wsUrl).connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: TAP_SCRIPT });
  await cdp.send("Page.navigate", { url: "http://localhost:5173/" });
  await pollPage(cdp, "!!window.__bh && window.__bh.ready", (v) => v === true, { timeoutMs: 20000 });

  // 装 destination tap + 帧时序采样（在第一次输入解锁音频之前）
  await cdp.evaluate(`window.__lt.start()`);
  await cdp.evaluate("window.__lt.start()");
  await cdp.evaluate("window.__bh.startLevel(1)");
  await cdp.evaluate("window.__bh.setSpeed(3)");

  // 用 __bh.demoStep 走真实输入循环打一局
  const t0 = Date.now();
  const actions = [];
  while (Date.now() - t0 < SECS * 1000) {
    const st = await cdp.evaluate("JSON.stringify({s: window.__bh.state(), a: window.__bh.demoStep({revive: true})})").catch(() => null);
    if (st) {
      const { s, a } = JSON.parse(st);
      actions.push({ phase: s.phase, action: a?.action ?? a, combo: s.combo, kills: s.kills, flying: s.flyingBalls });
    }
    await new Promise((r) => setTimeout(r, 900));
  }

  const samples = await cdp.evaluate("JSON.stringify(window.__lt.stop())");
  const frames = await cdp.evaluate("JSON.stringify(window.__frames)");
  // 用 app 实际加载的 audio.js URL（可能带 ?t=）取单例 stats
  const audioStats = await cdp.evaluate(`(() => {
    const u = performance.getEntriesByType("resource").map(r => r.name).find(n => n.includes("/src/audio.js"));
    return u ? import(u).then(m => JSON.stringify(m.audioStats())) : "null";
  })()`);
  const errors = await cdp.evaluate("JSON.stringify(window.__bh.errors())");
  const state = await cdp.evaluate("JSON.stringify(window.__bh.state())");

  const s = JSON.parse(samples)[0] ?? [];
  const fr = JSON.parse(frames);
  const rmsVals = s.map((x) => x.rms).filter((v) => v > -120).sort((a, b) => a - b);
  const frSorted = [...fr].sort((a, b) => a - b);
  const out = {
    when: new Date().toISOString(),
    seconds: SECS,
    audioStats: JSON.parse(audioStats ?? "null"),
    mix: {
      samples: s.length,
      rmsP10: rmsVals[Math.floor(rmsVals.length * 0.1)],
      rmsP50: rmsVals[Math.floor(rmsVals.length * 0.5)],
      rmsP90: rmsVals[Math.floor(rmsVals.length * 0.9)],
      rmsMax: rmsVals[rmsVals.length - 1],
      peakMax: Math.max(...s.map((x) => x.peak)),
      clippedSamples: s.filter((x) => x.peak >= -0.05).length,
    },
    frames: {
      n: fr.length,
      p50: frSorted[Math.floor(frSorted.length * 0.5)],
      p95: frSorted[Math.floor(frSorted.length * 0.95)],
      max: frSorted[frSorted.length - 1],
      over32ms: frSorted.filter((v) => v > 32).length,
    },
    errors: JSON.parse(errors ?? "[]"),
    finalState: JSON.parse(state ?? "null"),
    actions: actions.slice(-15),
  };
  writeFileSync(join(here, "live-test.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify({ ...out, actions: out.actions.slice(-6) }, null, 2).slice(0, 2600));
} finally {
  cdp?.close();
  chrome.cleanup();
}
