// P10-R1: 深挖 —— playSound 到 playClip 之间到底断在哪
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const chrome = await launchHeadlessChrome({ port: 9339 });
try {
  const cdp = await openPage(chrome.port, "http://localhost:5173/");
  await pollPage(cdp, "!!window.__bh && window.__bh.ready", (v) => v === true, { timeoutMs: 20000 });

  // 收集异常
  await cdp.evaluate(`(() => {
    window.__errs = [];
    window.addEventListener("error", (e) => window.__errs.push("error: " + e.message + " @ " + e.filename));
    window.addEventListener("unhandledrejection", (e) => window.__errs.push("reject: " + String(e.reason)));
    window.__acN = 0;
    const AC = window.AudioContext;
    const wrapped = function (...a) { window.__acN++; return new AC(...a); };
    wrapped.prototype = AC.prototype;
    window.AudioContext = wrapped;
  })()`);

  await cdp.evaluate("window.__bh.startLevel(1)");
  await cdp.evaluate("window.__bh.fire()");
  await new Promise((r) => setTimeout(r, 3000));

  console.log("acN after fire:", await cdp.evaluate("window.__acN"));
  console.log("errs:", await cdp.evaluate("JSON.stringify(window.__errs)"));
  console.log("audio.js fetches:", await cdp.evaluate(`JSON.stringify(performance.getEntriesByType("resource").map(r => r.name).filter(n => n.includes("audio")))`));
  console.log("manual playClip:", await cdp.evaluate(`import("/src/audio.js").then(m => { m.playClip("/cdn/moodboard-toon-vibrant/sfx-coin-collect-jingle.mp3", {volume: 1}); return "called"; })`));
  await new Promise((r) => setTimeout(r, 1500));
  console.log("acN after manual:", await cdp.evaluate("window.__acN"));
  console.log("stats:", await cdp.evaluate(`import("/src/audio.js").then(m => JSON.stringify(m.audioStats()))`));
  cdp.close();
} finally {
  chrome.cleanup();
}
