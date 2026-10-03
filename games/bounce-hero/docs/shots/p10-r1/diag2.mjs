// P10-R1: 定位 playSound 触发与 audio.js 实例关系
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const chrome = await launchHeadlessChrome({ port: 9338 });
try {
  const cdp = await openPage(chrome.port, "http://localhost:5173/");
  await pollPage(cdp, "!!window.__bh && window.__bh.ready", (v) => v === true, { timeoutMs: 20000 });

  // 包一层 ctx.emit 计数 playSound；同时计 AudioContext 构造
  await cdp.evaluate(`(() => {
    window.__sndN = 0; window.__sndNames = {};
    const ctx = window.__bh.ctx;
    const orig = ctx.emit;
    ctx.emit = function (name, payload) {
      if (name === "playSound" && payload?.clip) {
        window.__sndN++;
        const k = String(payload.clip).split("/").pop();
        window.__sndNames[k] = (window.__sndNames[k] ?? 0) + 1;
      }
      return orig.call(this, name, payload);
    };
    window.__acN = 0;
    const AC = window.AudioContext;
    const wrapped = function (...a) { window.__acN++; return new AC(...a); };
    wrapped.prototype = AC.prototype;
    window.AudioContext = wrapped;
    return "wrapped";
  })()`);

  await cdp.evaluate("window.__bh.startLevel(1)");
  await cdp.evaluate("window.__bh.setSpeed(3)");
  for (let i = 0; i < 10; i++) {
    await cdp.evaluate("window.__bh.demoStep({revive: true})").catch(() => {});
    await new Promise((r) => setTimeout(r, 1200));
  }
  const out = await cdp.evaluate(`JSON.stringify({
    sndN: window.__sndN,
    names: window.__sndNames,
    acN: window.__acN,
    modStats: null,
  })`);
  const stats = await cdp.evaluate(`import("/src/audio.js").then(m => JSON.stringify(m.audioStats()))`);
  console.log(out);
  console.log("dynamic-import stats:", stats);
  cdp.close();
} finally {
  chrome.cleanup();
}
