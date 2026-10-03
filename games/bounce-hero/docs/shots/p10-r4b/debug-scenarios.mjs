// 一次性诊断（同步写文件，避免 stdout 缓冲）：
// 逐行记录「起 chrome -> 打开页面 -> 读 scenarios -> 渲染 loop」每一步的结果与耗时。
import { writeFileSync } from "node:fs";
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const LOG = new URL("./debug-scenarios.txt", import.meta.url).pathname.replace(/^\//, "").replace(/\//g, "\\\\");
let log = "";
const say = (...a) => { const s = a.join(" "); log += s + "\n"; writeFileSync(LOG, log, "utf-8"); };
const t0 = Date.now();
const T = () => ((Date.now() - t0) / 1000).toFixed(1) + "s";

const URL_ = "http://localhost:5173/cdn/p10-r3/harness.html";

async function main() {
  say("start", T());
  const chrome = await launchHeadlessChrome({ port: 9367 });
  say("chrome up on", chrome.port, T());
  let cdp;
  try {
    cdp = await openPage(chrome.port, URL_);
    say("page opened", T());
    const ready = await pollPage(cdp, "!!window.__p10r3?.ready", (v) => v === true, { timeoutMs: 30000 });
    say("ready =", JSON.stringify(ready), T());
    const sc = await cdp.evaluate("window.__p10r3.scenarios");
    say("scenarios =", JSON.stringify(sc), "| isArray =", Array.isArray(sc), "| len =", sc && sc.length, T());
    const pagelog = await cdp.evaluate("document.getElementById('log').textContent");
    say("page log =", JSON.stringify(pagelog), T());
  } catch (e) {
    say("ERROR:", e.message, T());
    throw e;
  } finally {
    cdp?.close();
    chrome.cleanup();
    say("cleaned up", T());
  }
}

main().catch((e) => { say("FAIL:", e.message); process.exit(1); });