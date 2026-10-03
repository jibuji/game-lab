// P10-R1: 深挖 2 —— app 的 ?t= 模块实例 + pushInput/emit 直接调用
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const chrome = await launchHeadlessChrome({ port: 9340 });
try {
  const cdp = await openPage(chrome.port, "http://localhost:5173/");
  await pollPage(cdp, "!!window.__bh && window.__bh.ready", (v) => v === true, { timeoutMs: 20000 });

  await cdp.evaluate(`(() => {
    window.__log = [];
    window.__acN = 0;
    const AC = window.AudioContext;
    const wrapped = function (...a) { window.__acN++; window.__log.push("new AudioContext"); return new AC(...a); };
    wrapped.prototype = AC.prototype;
    window.AudioContext = wrapped;
    const ctx = window.__bh.ctx;
    const origPush = ctx.pushInput;
    ctx.pushInput = function (...a) { window.__log.push("pushInput " + a[0]); return origPush.apply(this, a); };
    const origEmit = ctx.emit;
    ctx.emit = function (n, p) { if (n === "playSound") window.__log.push("emit playSound " + (p?.clip ?? "")); return origEmit.call(this, n, p); };
  })()`);

  // 1) 直接调 pushInput
  await cdp.evaluate(`window.__bh.ctx.pushInput("aim", { a: 0 })`);
  await new Promise((r) => setTimeout(r, 600));
  console.log("after pushInput:", await cdp.evaluate("JSON.stringify({acN: window.__acN, log: window.__log})"));

  // 2) 直接调 emit playSound
  await cdp.evaluate(`window.__bh.ctx.emit("playSound", { clip: "/cdn/moodboard-toon-vibrant/sfx-coin-collect-jingle.mp3", volume: 1 })`);
  await new Promise((r) => setTimeout(r, 600));
  console.log("after emit:", await cdp.evaluate("JSON.stringify({acN: window.__acN, log: window.__log})"));

  // 3) app 的 ?t= 实例状态
  console.log("app-module stats:", await cdp.evaluate(`import("/src/audio.js?t=1790762176263").then(m => JSON.stringify(m.audioStats())).catch(e => "import fail: " + e.message)`));
  console.log("resource:", await cdp.evaluate(`JSON.stringify(performance.getEntriesByType("resource").map(r => r.name).filter(n => n.includes("audio")))`));
  cdp.close();
} finally {
  chrome.cleanup();
}
