// M/S 矩阵语义自测：node docs/shots/p10-r3/probe-ms.mjs
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";
const chrome = await launchHeadlessChrome({ port: 9371 });
try {
  const cdp = await openPage(chrome.port, "http://localhost:5173/cdn/p10-r3/harness.html");
  await pollPage(cdp, "!!window.__p10r3?.ready", (v) => v === true, { timeoutMs: 20000 });
  console.log(JSON.stringify(await cdp.evaluate("window.__p10r3.probeMS()"), null, 1));
  cdp.close();
} finally { chrome.cleanup(); }
