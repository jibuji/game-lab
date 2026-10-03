#!/usr/bin/env node
// docs/shots/p7-r1/_tools/capture-headless.mjs
// P7-R1 取证备用通道：自起独立 headless Chrome（自有调试端口 9333 + 独立 profile），
// 直连其 browser WebSocket 跑 tools/capture.mjs 同款场景（start/aim/volley，走 window.__bh 真实输入路径）。
// 背景：用户 Chrome 的远程调试授权（chrome://inspect#remote-debugging）挡住新建 WS 连接，
// tools/lib/cdp.mjs 的 wake() 无法 bringToFront，标准通道不可用时用本脚本取证。
// 用法： node docs/shots/p7-r1/_tools/capture-headless.mjs --scenes start,aim,volley --out docs/shots/p7-r1/before [--label before]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9333;
const PROFILE = resolve(ROOT, "docs/shots/p7-r1/_tools/.headless-profile");

function parseArgs(argv) {
  const o = { scenes: "start,aim,volley", out: "docs/shots/p7-r1/out", level: 1, w: 2241, h: 1199 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--scenes") o.scenes = next();
    else if (a === "--out") o.out = next();
    else if (a === "--level") o.level = +next();
    else if (a === "--w") o.w = +next();
    else if (a === "--h") o.h = +next();
  }
  return o;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

// ---- 极简 CDP 客户端（browser WS + flatten session）----
function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pend = new Map();
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((res, rej) => {
      const id = ++seq;
      const timer = setTimeout(() => { pend.delete(id); rej(new Error(`CDP timeout: ${method}`)); }, 30000);
      pend.set(id, (msg) => { clearTimeout(timer); msg.error ? rej(new Error(`${method}: ${JSON.stringify(msg.error)}`)) : res(msg.result); });
      ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  return {
    send,
    close: () => { try { ws.close(); } catch {} },
    ready: () => new Promise((res, rej) => {
      if (ws.readyState === 1) return res();
      const t = setTimeout(() => rej(new Error("ws connect timeout " + wsUrl)), 10000);
      ws.addEventListener("open", () => { clearTimeout(t); res(); }, { once: true });
      ws.addEventListener("error", () => { clearTimeout(t); rej(new Error("ws connect error " + wsUrl)); }, { once: true });
    }),
  };
}

async function evalJson(client, sid, expr) {
  const r = await client.send("Runtime.evaluate", { expression: `JSON.stringify(${expr})`, returnByValue: true }, sid);
  const v = r?.result?.value;
  return v == null ? null : JSON.parse(v);
}
const poll = async (client, sid, expr, pred, { timeoutMs = 15000, intervalMs = 100, what = expr } = {}) => {
  const t0 = Date.now();
  for (;;) {
    let last = null;
    try { last = await evalJson(client, sid, expr); } catch {}
    if (pred(last)) return last;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll timeout: ${what} (last=${JSON.stringify(last)?.slice(0, 200)})`);
    await sleep(intervalMs);
  }
};

async function shot(client, sid, file) {
  const r = await client.send("Page.captureScreenshot", { format: "png", fromSurface: true }, sid);
  const buf = Buffer.from(r.data, "base64");
  writeFileSync(file, buf);
  return { file, bytes: buf.length, sha256: sha256(buf) };
}

async function main() {
  const opt = parseArgs(process.argv);
  const outDir = resolve(ROOT, opt.out);
  mkdirSync(outDir, { recursive: true });
  const scenes = opt.scenes.split(",").map((s) => s.trim()).filter(Boolean);

  if (existsSync(PROFILE)) rmSync(PROFILE, { recursive: true, force: true });
  const port = PORT + Math.floor(Math.random() * 200); // 避免和残留实例抢固定端口
  const chrome = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${PROFILE}`,
    `--window-size=${opt.w},${opt.h}`, "--hide-scrollbars", "--force-device-scale-factor=1",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--enable-unsafe-swiftshader", "about:blank",
  ], { stdio: ["ignore", "pipe", "pipe"] });

  // headless 模式不写 DevToolsActivePort，但启动时会在 stdout 打印 "DevTools listening on ws://..."
  let wsUrl;
  try {
    wsUrl = await new Promise((res, rej) => {
      let buf = "";
      const grab = (d) => {
        buf += d.toString();
        const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) res(m[1]);
      };
      chrome.stdout.on("data", grab);
      chrome.stderr.on("data", grab);
      chrome.on("exit", (c) => rej(new Error("chrome exited early: " + c + " | " + buf.slice(-400))));
      setTimeout(() => rej(new Error("no DevTools ws url in 20s | " + buf.slice(-400))), 20000);
    });
  } catch (e) {
    chrome.kill();
    throw e;
  }
  await sleep(500);
  console.log(`[hl-capture] headless chrome up: ${wsUrl}`);

  const client = cdp(wsUrl);
  await client.ready();
  const manifest = [];
  try {
    const { targetId } = await client.send("Target.createTarget", { url: "about:blank" });
    const { sessionId: sid } = await client.send("Target.attachToTarget", { targetId, flatten: true });
    await client.send("Page.enable", {}, sid);
    await client.send("Runtime.enable", {}, sid);
    await client.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
    await client.send("Page.navigate", { url: "http://localhost:5173/" }, sid);
    await poll(client, sid, "!!(window.__bh && window.__bh.ready)", (v) => v, { timeoutMs: 25000, what: "__bh.ready" });

    const ts = stamp();
    for (const scene of scenes) {
      const note = {};
      await evalJson(client, sid, `__bh.startLevel(${opt.level})`);
      await evalJson(client, sid, "__bh.setSpeed(1)");
      await sleep(800);
      if (scene === "aim") {
        const target = await evalJson(client, sid, "__bh.target()");
        note.target = target;
        await evalJson(client, sid, `__bh.aimTo({x:${target.x},z:${target.z}})`);
        await sleep(800);
      } else if (scene === "volley" || scene === "motion") {
        const target = await evalJson(client, sid, "__bh.target()");
        await evalJson(client, sid, `__bh.aimTo({x:${target.x},z:${target.z}})`);
        const fire = await evalJson(client, sid, "__bh.fire()");
        note.fire = fire;
        await poll(client, sid, "__bh.state().flyingBalls", (v) => v > 0, { timeoutMs: 6000, what: "flyingBalls>0" });
        await sleep(200);
      }
      const s = await evalJson(client, sid, "__bh.state()");
      const file = resolve(outDir, `${ts}_${scene}.png`);
      const first = await shot(client, sid, file);
      // 运动证明：同一场景 400ms 后再截一帧，sha 必须不同（除非画面真冻结）
      await sleep(400);
      const file2 = resolve(outDir, `${ts}_${scene}-b.png`);
      const second = await shot(client, sid, file2);
      note.motion = { a: first.sha256.slice(0, 16), b: second.sha256.slice(0, 16), differs: first.sha256 !== second.sha256 };
      manifest.push({ scene, file, bytes: first.bytes, sha256: first.sha256, second: file2, secondSha256: second.sha256, state: { phase: s.phase, round: s.round, hp: s.hp, monsters: s.monsterCount, flyingBalls: s.flyingBalls, combo: s.combo }, note });
      console.log(`[hl-capture] ${scene}: ${file} (${first.bytes}b) motion.differs=${note.motion.differs} phase=${s.phase} round=${s.round}`);
    }
    writeFileSync(resolve(outDir, "manifest.json"), JSON.stringify({ t: new Date().toISOString(), url: "http://localhost:5173/", tool: "capture-headless.mjs", scenes, manifest }, null, 2));
  } finally {
    client.close();
    chrome.kill();
  }
  console.log(`[hl-capture] done -> ${outDir}`);
}
main().catch((e) => { console.error("[hl-capture] fatal:", e); process.exit(1); });
