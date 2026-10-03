// P10-R1: 对标品网络请求捕获（自起 headless Chrome，不碰用户浏览器）
// 目的：(1) 对标品运行时到底加载哪些音频资产（BGM 有无的决定性证据）(2) 全部资源清单
// 用法: node docs/shots/p10-r1/ref-network.mjs
import { launchHeadlessChrome, CDP, pollPage } from "./cdp-lite.mjs";
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const REF_URL = "https://www.spawn.co/@buji/bounce-hero/play";

const chrome = await launchHeadlessChrome({ port: 9334 });
try {
  const list = await (await fetch(`http://127.0.0.1:${chrome.port}/json/list`)).json();
  const target = list.find((t) => t.type === "page");
  const cdp = await new CDP(target.webSocketDebuggerUrl).connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");

  const audio = [];
  const all = [];
  cdp.onEvent = (msg) => {
    if (msg.method === "Network.requestWillBeSent") {
      const u = msg.params.request.url;
      all.push(u);
      if (/\.(mp3|ogg|wav|m4a|aac|flac)(\?|$)/i.test(u)) audio.push({ url: u, t: msg.params.timestamp });
    }
  };

  await cdp.send("Page.navigate", { url: REF_URL }).catch((e) => console.log("navigate:", e.message, "（继续等加载）"));
  // 等游戏 iframe 载入
  await new Promise((r) => setTimeout(r, 12000));
  // 真实点击页面中部解锁音频/开始游戏（坐标与 batch1 一致的玩法区）
  for (const [x, y] of [[753, 560], [753, 430], [735, 310], [753, 560]]) {
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    await new Promise((r) => setTimeout(r, 2500));
  }
  await new Promise((r) => setTimeout(r, 8000));

  const out = {
    when: new Date().toISOString(),
    audioRequests: [...new Set(audio.map((a) => a.url))],
    audioEvents: audio.map((a) => ({ url: a.url.split("/").pop(), t: +a.t.toFixed(2) })),
    resourceCount: all.length,
    audioCount: audio.length,
    otherNotable: [...new Set(all)].filter((u) => /music|bgm|theme|ambient|loop/i.test(u)),
  };
  writeFileSync(join(here, "ref-network.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2).slice(0, 3000));
  cdp.close();
} finally {
  chrome.cleanup();
}
