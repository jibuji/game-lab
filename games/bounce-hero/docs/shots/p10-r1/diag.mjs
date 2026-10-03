// P10-R1: 音频模块单例诊断
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const chrome = await launchHeadlessChrome({ port: 9337 });
try {
  const cdp = await openPage(chrome.port, "http://localhost:5173/");
  await pollPage(cdp, "!!window.__bh && window.__bh.ready", (v) => v === true, { timeoutMs: 20000 });
  await cdp.evaluate("window.__bh.startLevel(1)");
  await cdp.evaluate("window.__bh.fire()");
  await new Promise((r) => setTimeout(r, 4000));
  const diag = await cdp.evaluate(`import("/src/audio.js").then(m => JSON.stringify({ stats: m.audioStats(), keys: Object.keys(m) }))`);
  console.log("module:", diag);
  // 直接看页面里有没有 AudioContext 实例被建出来
  console.log("probe:", await cdp.evaluate(`JSON.stringify({
    acCtor: typeof window.AudioContext,
    anyCtx: (() => { let n = 0; const orig = window.AudioContext; window.AudioContext = function(...a) { n++; window.__acMade = n; return new orig(...a); }; window.AudioContext.prototype = orig.prototype; setTimeout(() => {}, 0); return "patched"; })(),
  })`));
  console.log("errors:", await cdp.evaluate("JSON.stringify(window.__bh.errors())"));
  cdp.close();
} finally { chrome.cleanup();
}
