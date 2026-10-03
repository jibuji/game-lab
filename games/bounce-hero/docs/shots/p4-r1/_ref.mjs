#!/usr/bin/env node
// P4-R1 对标品实拍（docs/shots/p4-r1/** 写入面）：进 spawn.co 的 bounce-hero，
// 用真实鼠标拖拽-松手玩几下，screencast 抓帧到 ref-hits/，供命中反馈对比。
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJs, sleep, screenshot } from "../../../tools/lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const URL = "https://www.spawn.co/@buji/bounce-hero/play";

function browserWs() {
  const lines = readFileSync(process.env.LOCALAPPDATA + "/Google/Chrome/User Data/DevToolsActivePort", "utf8").trim().split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
  const st = { id: 0, pend: new Map(), frames: [], casting: false };
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && st.pend.has(msg.id)) { st.pend.get(msg.id)(msg); st.pend.delete(msg.id); return; }
    if (msg.method === "Page.screencastFrame" && st.casting) {
      st.frames.push({ pt: Date.now(), data: msg.params.data });
      ws.send(JSON.stringify({ id: ++st.id, method: "Page.screencastFrameAck", params: { sessionId: msg.params.sessionId }, sessionId: msg.sessionId }));
    }
  };
  st.send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++st.id;
    st.pend.set(i, (msg) => msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result));
    ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params }));
    setTimeout(() => { if (st.pend.has(i)) { st.pend.delete(i); rej(new Error("timeout " + method)); } }, 10000);
  });
  st.ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws error")); });
  st.close = () => { try { ws.close(); } catch {} };
  return st;
}

async function main() {
  mkdirSync(resolve(HERE, "ref-hits"), { recursive: true });
  const t = await openTab(URL);
  const bws = browserWs();
  try {
    await bws.ready;
    const a = await bws.send("Target.attachToTarget", { targetId: t, flatten: true });
    const sid = a.sessionId;
    await bws.send("Page.bringToFront", {}, sid).catch(() => {});
    await bws.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
    await bws.send("Page.enable", {}, sid);
    await sleep(9000); // 加载 + 游戏内 iframe 起来
    const probe = await screenshot(t, resolve(HERE, "ref-hits", "_layout.png"));
    console.log("[ref] layout:", rel(probe.file));

    // 游戏画布大概率铺满视口中部；从下往上拖 = 瞄准发射（对标品同款操作）
    const vp = await evalJs(t, "({w:innerWidth,h:innerHeight})");
    const w = vp.w ?? 1280, h = vp.h ?? 800;
    bws.casting = true;
    await bws.send("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: 1280, maxHeight: 1280 }, sid);
    for (let shot = 0; shot < 6; shot++) {
      const x0 = w * (0.35 + 0.3 * ((shot % 3) / 2)), y0 = h * 0.82, x1 = x0 + (shot % 2 ? 60 : -60), y1 = h * 0.35;
      await bws.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x0, y: y0, button: "left", clickCount: 1 }, sid);
      for (let k = 1; k <= 6; k++) await bws.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x0 + (x1 - x0) * k / 6, y: y0 + (y1 - y0) * k / 6, button: "left" }, sid);
      await bws.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x1, y: y1, button: "left", clickCount: 1 }, sid);
      await sleep(1500);
    }
    await bws.send("Page.stopScreencast", {}, sid);
    bws.casting = false;
    const manifest = [];
    bws.frames.slice(0, 150).forEach((f, i) => {
      const file = resolve(HERE, "ref-hits", `ref-${String(i).padStart(3, "0")}.png`);
      writeFileSync(file, Buffer.from(f.data, "base64"));
      manifest.push({ i, wallMs: f.pt, file: rel(file) });
    });
    writeFileSync(resolve(HERE, "ref-hits", "manifest.json"), JSON.stringify({ url: URL, frames: manifest }, null, 2));
    console.log("[ref] frames:", manifest.length);
  } finally {
    bws.close();
    await closeTab(t);
    process.exit(0);
  }
}
main().catch((e) => { console.error("[ref] fatal:", e); process.exit(1); });
