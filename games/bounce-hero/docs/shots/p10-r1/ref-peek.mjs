// P10-R1: 只读探查当前浏览器里带 grant 的对标品游戏会话（BGM 判断最后证据）
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const WS_PATH = readFileSync(join(process.env.LOCALAPPDATA, "Google/Chrome/User Data/DevToolsActivePort"), "utf8").trim().split(/\r?\n/)[1];
const ws = new WebSocket(`ws://127.0.0.1:9222${WS_PATH}`);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("fail")); });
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
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error("timeout " + method)); } }, 30000);
  });
};
const ts = await send("Target.getTargets");
for (const t of ts.targetInfos.filter((t) => /session|spawn|bigspawn/i.test(t.url))) {
  console.log("target:", t.type, t.targetId.slice(0, 8), t.url.slice(0, 110));
}
const game = ts.targetInfos.find((t) => /bigspawn\.net\/session\/world/.test(t.url))
  ?? ts.targetInfos.find((t) => /session\/attach/.test(t.url));
if (game) {
  const { sessionId } = await send("Target.attachToTarget", { targetId: game.targetId, flatten: true });
  const ev = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sessionId);
    return r.exceptionDetails ? (r.exceptionDetails.exception?.description ?? "err") : r.result?.value;
  };
  console.log("url:", game.url.slice(0, 120));
  console.log("snap:", String(await ev(`JSON.stringify(window.__spawnCollectAudioDebugSnapshot ? window.__spawnCollectAudioDebugSnapshot() : "no-fn")`)).slice(0, 900));
  console.log("audioRes:", await ev(`JSON.stringify(performance.getEntriesByType("resource").map(r => r.name).filter(n => /mp3|music|bgm|audio/i.test(n)))`));
} else {
  console.log("没有可用的对标品会话 target");
}
ws.close();
