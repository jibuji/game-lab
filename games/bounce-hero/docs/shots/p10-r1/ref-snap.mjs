// P10-R1: 一条龙 —— 开对标品 tab、等游戏 iframe、抓引擎音频 snapshot 与资源清单
// 用法: node docs/shots/p10-r1/ref-snap.mjs
import { writeFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const PROXY = "http://localhost:3456";
const WS_PATH = readFileSync(join(process.env.LOCALAPPDATA, "Google/Chrome/User Data/DevToolsActivePort"), "utf8").trim().split(/\r?\n/)[1];

// 1) 开 tab
const openRes = await (await fetch(PROXY + "/new", { method: "POST", body: "https://www.spawn.co/@buji/bounce-hero/play" })).text();
const tabId = JSON.parse(openRes).targetId;
writeFileSync(join(here, ".ref-target"), tabId);
console.log("tab:", tabId);

// 2) 直连浏览器 WS
const ws = new WebSocket(`ws://127.0.0.1:9222${WS_PATH}`);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws 失败")); });
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
  }
};
const send = (method, params = {}, sessionId) => {
  const i = ++id;
  return new Promise((res, rej) => {
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error("超时 " + method)); } }, 45000);
  });
};

// 3) 等游戏 iframe target 出现
let frame = null;
for (let i = 0; i < 40 && !frame; i++) {
  const ts = await send("Target.getTargets");
  frame = ts.targetInfos.find((t) => t.type === "iframe" && /bigspawn|spawnfile/.test(t.url) && /session|world/.test(t.url))
       ?? ts.targetInfos.find((t) => t.type === "iframe" && /bigspawn|spawnfile/.test(t.url));
  if (!frame) await new Promise((r) => setTimeout(r, 1500));
}
if (!frame) throw new Error("游戏 iframe 未出现");
console.log("frame:", frame.targetId, frame.url.slice(0, 90));

const { sessionId: pageSid } = await send("Target.attachToTarget", { targetId: tabId, flatten: true });
const { sessionId: gameSid } = await send("Target.attachToTarget", { targetId: frame.targetId, flatten: true });
await send("Page.bringToFront", {}, pageSid);
await send("Runtime.enable", {}, gameSid);
await send("Network.enable", {}, gameSid);

const audioReq = [];
ws.addEventListener("message", (m) => {
  const msg = JSON.parse(m.data);
  if (msg.method === "Network.requestWillBeSent") {
    const u = msg.params.request.url;
    if (/\.(mp3|ogg|wav|m4a)(\?|$)/i.test(u) || /audio|music|bgm/i.test(u)) audioReq.push(u);
  }
});

const ev = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, gameSid);
  return r.exceptionDetails ? { err: JSON.stringify(r.exceptionDetails).slice(0, 300) } : r.result?.value;
};

// 4) 等游戏起来 + 真实拖拽瞄准-发射（batch1 验证过的坐标序列）
await new Promise((r) => setTimeout(r, 8000));
const drag = async (tx, ty) => {
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 753, y: 560, button: "left", clickCount: 1 }, pageSid);
  await new Promise((r) => setTimeout(r, 150));
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 745, y: 430, button: "left" }, pageSid);
  await new Promise((r) => setTimeout(r, 150));
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: tx, y: ty, button: "left" }, pageSid);
  await new Promise((r) => setTimeout(r, 300));
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: tx, y: ty, button: "left", clickCount: 1 }, pageSid);
};
for (const [tx, ty] of [[735, 310], [760, 330], [700, 300], [780, 350], [735, 310], [720, 360], [770, 300], [750, 320]]) {
  await drag(tx, ty);
  await new Promise((r) => setTimeout(r, 1700));
}

// 5) 抓 snapshot + 资源
const snap = await ev(`JSON.stringify(window.__spawnCollectAudioDebugSnapshot ? window.__spawnCollectAudioDebugSnapshot() : "no-fn")`);
const body = await ev(`document.body.innerText.slice(0, 300)`);
const audioRes = await ev(`JSON.stringify(performance.getEntriesByType("resource").map(r => r.name).filter(n => /\\\\.(mp3|ogg|wav|m4a)|music|bgm|audio/i.test(n)))`);
const out = { when: new Date().toISOString(), frame: frame.url, snap, body, audioRes, networkAudio: [...new Set(audioReq)] };
writeFileSync(join(here, "ref-snap.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2).slice(0, 3000));
ws.close();
