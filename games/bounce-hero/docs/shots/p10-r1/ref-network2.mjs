// P10-R1: 对标品真实运行时音频请求捕获（第二条 CDP 连接直连用户 Chrome 的调试端口）
// Network 域事件来自浏览器进程，跨域 iframe 的请求也可见 —— BGM 有无的决定性证据
// 用法: node docs/shots/p10-r1/ref-network2.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const PROXY = "http://localhost:3456";
const targetId = readFileSync(join(here, ".ref-target"), "utf8").trim();
const PORT = 9222;

// 从 DevToolsActivePort 拿 wsPath
const wsPath = readFileSync(join(process.env.LOCALAPPDATA, "Google/Chrome/User Data/DevToolsActivePort"), "utf8").trim().split(/\r?\n/)[1];
const browserWs = `ws://127.0.0.1:${PORT}${wsPath}`;

const ws = new WebSocket(browserWs);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws 连接失败")); });
let id = 0;
const pending = new Map();
const audio = [], all = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
  } else if (msg.method === "Network.requestWillBeSent") {
    const u = msg.params.request.url;
    all.push(u);
    if (/\.(mp3|ogg|wav|m4a|aac|flac)(\?|$)/i.test(u) || /audio|music|bgm/i.test(u)) {
      audio.push({ url: u, type: u.split(".").pop().split("?")[0], frame: msg.params.frameId?.slice(0, 8), t: +msg.params.timestamp.toFixed(2) });
    }
  }
};
function send(method, params = {}, sessionId) {
  const i = ++id;
  return new Promise((res, rej) => {
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error("超时 " + method)); } }, 30000);
  });
}

const targets = await send("Target.getTargets");
console.log("targets:", targets.targetInfos.map((t) => `${t.type}:${t.targetId.slice(0, 8)}:${t.url.slice(0, 60)}`).join("\n"));
const page = targets.targetInfos.find((t) => t.targetId === targetId) ?? targets.targetInfos.find((t) => t.url.includes("bounce-hero"));
if (!page) throw new Error("找不到游戏 tab");
const { sessionId } = await send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
console.log("attached", sessionId.slice(0, 8), page.url.slice(0, 70));

await send("Network.enable", {}, sessionId);
await send("Page.enable", {}, sessionId);
await send("Page.bringToFront", {}, sessionId);

// 真实鼠标：点击游戏区开始/发射（与 batch1 坐标一致）
const clicks = [[753, 560], [735, 310], [753, 560], [735, 310], [753, 560]];
for (const [x, y] of clicks) {
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }, sessionId);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }, sessionId);
  await new Promise((r) => setTimeout(r, 2600));
}
await new Promise((r) => setTimeout(r, 6000));

const out = {
  when: new Date().toISOString(),
  page: page.url,
  audioCount: audio.length,
  uniqueAudio: [...new Set(audio.map((a) => a.url))],
  audioEvents: audio.map((a) => ({ url: a.url.split("/").pop(), frame: a.frame })),
  allCount: all.length,
  notable: [...new Set(all)].filter((u) => /music|bgm|theme|ambient|loop/i.test(u)),
};
writeFileSync(join(here, "ref-network2.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2).slice(0, 2500));
ws.close();
