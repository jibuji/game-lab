#!/usr/bin/env node
// 命中反馈「特写取证」：在目标怪身上连发 SPARK / SPARK_CRIT（走生产事件通道 ctx.emit），
// 立刻用 Page.captureScreenshot 的 clip+scale 抓命中点特写（2.4x），同时留同帧全图。
// DSL 文本不是抄的：页面里 fetch 生产 game.js（/@fs/...）现取现解析，脚本与运行时的字面量逐字相同。
//
// 产出：
//   zoom/full-hit-NN.png / full-crit-NN.png    命中瞬间全帧
//   zoom/zoom-hit-NN.png / zoom-crit-NN.png    命中点特写（clip 560x340 @2.4x）
//   zoom/manifest.json                         模式/命中点屏幕坐标/活体粒子数/字节数
//   zoom/errors.json                           本轮控制台报错
import { mkdirSync, writeFileSync, statSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJson, evalJs, waitFor, sleep } from "../../../tools/lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const OUT = resolve(HERE, "zoom");
mkdirSync(OUT, { recursive: true });
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const GAME_URL = "/@fs/" + resolve(ROOT, "scripts/game.js").replaceAll("\\", "/");

// 浏览器级 WS：clip 截图要直连 CDP（proxy 的 /screenshot 不支持 clip）
function browserWs() {
  const lines = readFileSync(process.env.LOCALAPPDATA + "/Google/Chrome/User Data/DevToolsActivePort", "utf8").trim().split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
  const st = { id: 0, pend: new Map() };
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && st.pend.has(msg.id)) { st.pend.get(msg.id)(msg); st.pend.delete(msg.id); }
  };
  st.send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++st.id;
    st.pend.set(i, (msg) => msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result));
    ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params }));
    setTimeout(() => { if (st.pend.has(i)) { st.pend.delete(i); rej(new Error("timeout " + method)); } }, 8000);
  });
  st.ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws error")); });
  st.close = () => { try { ws.close(); } catch {} };
  return st;
}

async function grab(bws, sid, file, clip) {
  const r = await bws.send("Page.captureScreenshot", clip ? { format: "png", clip } : { format: "png" }, sid);
  writeFileSync(file, Buffer.from(r.data, "base64"));
  return statSync(file).size;
}

async function main() {
  let ok = false;
  const t = await openTab(URL);
  const bws = browserWs();
  const manifest = [];
  try {
    await bws.ready;
    const a = await bws.send("Target.attachToTarget", { targetId: t, flatten: true });
    const sid = a.sessionId;
    await bws.send("Page.bringToFront", {}, sid).catch(() => {});
    await bws.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
    await bws.send("Page.enable", {}, sid).catch(() => {});
    await bws.send("Runtime.enable", {}, sid).catch(() => {});
    // 全部页面求值走本会话的 Runtime.evaluate：CDP proxy 的 /eval 在「另开浏览器 WS 附着 + clip 截图」
    // 组合下会间歇性报 "No target with given id found"，自建会话没有这个问题
    const evRaw = (expression) => bws.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sid);
    const ev = async (expression) => (await evRaw(expression)).result?.value;
    const evJson = async (expr) => { const v = await evRaw(`JSON.stringify(${expr})`); if (v.exceptionDetails) throw new Error("page: " + JSON.stringify(v.exceptionDetails).slice(0, 300)); return v.result?.value == null ? null : JSON.parse(v.result.value); };
    const waitForExpr = async (expr, timeoutMs = 25000, iv = 250) => { const t0 = Date.now(); for (;;) { const v = await evRaw(expr); if (!v.exceptionDetails && v.result?.value) return true; if (Date.now() - t0 > timeoutMs) throw new Error("waitFor timeout: " + expr + " last=" + JSON.stringify(v).slice(0, 200)); await sleep(iv); } };

    // 置前后合成器可能重建渲染进程把页面刷一遍：等到 __bh 出现后再连等 600ms 确认稳定
    await waitForExpr("!!(window.__bh && window.__bh.ready)");
    await sleep(600);
    await waitForExpr("!!(window.__bh && window.__bh.ready)");
    const boot = await evJson(`(() => { try { return { ok: !!__bh.startLevel(1) }; } catch (e) { return { err: String(e?.stack || e).slice(0, 500) }; } })()`);
    if (!boot.ok) throw new Error("startLevel failed: " + boot.err);

    // 从生产源现取 SPARK / SPARK_CRIT 字面量（不抄，避免脚本与运行时漂移）
    // BT 用 fromCharCode(96) 拼，避免在本文件里嵌套反引号；fetch 是异步的，起 Promise 再轮询
    await ev(`(() => {
      window.__dslDone = false; window.__dslErr = null;
      fetch(${JSON.stringify(GAME_URL)}).then((r) => r.text()).then((src) => {
        const BT = String.fromCharCode(96);
        const grab = (name) => { const p = "const " + name + " = "; const i = src.indexOf(p + BT); if (i < 0) return null; const j = src.indexOf(BT, i + p.length + 1); return src.slice(i + p.length + 1, j); };
        const spark = grab("SPARK"); if (spark == null) throw new Error("SPARK not found");
        const head = "const SPARK_CRIT = SPARK + ";
        const i = src.indexOf(head + BT), j = src.indexOf(BT, i + head.length + 1);
        window.__SPARK = spark;
        window.__SPARK_CRIT = spark + src.slice(i + head.length + 1, j);
        window.__dslLen = { spark: window.__SPARK.length, crit: window.__SPARK_CRIT.length };
        window.__dslDone = true;
      }).catch((e) => { window.__dslErr = String(e); window.__dslDone = true; });
      return 1;
    })()`);
    for (let i = 0; i < 60 && !(await ev("window.__dslDone")); i++) await sleep(150);
    const got = await evJson("({ done: window.__dslDone, err: window.__dslErr, len: window.__dslLen })");
    if (!got?.done || got.err) throw new Error("dsl fetch failed: " + JSON.stringify(got));
    console.log("[zoom] dsl from production source:", JSON.stringify(got));
    await evJson("__bh.setSpeed(1)");
    await sleep(700);
    const tgt = await evJson("__bh.target()");
    if (!tgt) throw new Error("no monster");
    await evJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`).catch(() => {}); // 卡在 aim，世界不推进
    await ev(`(() => { __bh.__zt = ${JSON.stringify({ x: tgt.x, z: tgt.z })}; return 1; })()`);
    const sc = await evJson(`(() => { const s = __bh.worldToScreen({x:__bh.__zt.x, z:__bh.__zt.z}); return {u:s.u, v:s.v, w:innerWidth, h:innerHeight}; })()`);
    const px = Math.round(sc.u * sc.w), py = Math.round(sc.v * sc.h);
    const clip = { x: Math.max(0, Math.min(sc.w - 560, px - 280)), y: Math.max(0, Math.min(sc.h - 340, py - 200)), width: 560, height: 340, scale: 2.4 };
    console.log("[zoom] target", JSON.stringify(tgt), "screen", px, py, "clip", JSON.stringify(clip));

    const arm = (crit) => ev(`(() => {
      const ctx = __bh.ctx, p = { x: __bh.__zt.x, y: 0.55, z: __bh.__zt.z };
      const n = { x: 0, y: 0, z: 1 }, c = { x: 0.5, y: 0.92, z: 0.4 };
      const script = ${crit} ? window.__SPARK_CRIT : window.__SPARK;
      const once = () => {
        ctx.emit("fx", { position: p, script, params: { n, c } });
        ctx.emit("shockwave", { position: { x: p.x, y: 0.35, z: p.z }, speed: 9, thickness: 0.5, intensity: ${crit ? "0.55" : "0.22"} });
      };
      clearInterval(__bh.__burstT); once();
      __bh.__burstT = setInterval(once, 110);  // 截图往返 > 特效寿命：连发保证窗口内必有活体粒子
      setTimeout(() => clearInterval(__bh.__burstT), 2600);
      return 1;
    })()`);

    let n = 0;
    for (const crit of [false, true, false, true]) {
      await arm(crit);
      await sleep(60 + Math.random() * 160);
      const stats = await evJson("window.__fx ? __fx.stats() : null");
      const tag = crit ? "crit" : "hit";
      const zf = resolve(OUT, `zoom-${tag}-${String(n).padStart(2, "0")}.png`);
      const ff = resolve(OUT, `full-${tag}-${String(n).padStart(2, "0")}.png`);
      const zb = await grab(bws, sid, zf, clip);
      const fb = await grab(bws, sid, ff, null);
      manifest.push({ i: n, kind: crit ? "crit" : "normal", clip, screen: { x: px, y: py }, fxStats: stats, zoom: rel(zf), full: rel(ff), zoomBytes: zb, fullBytes: fb });
      console.log("[zoom]", tag, n, "fxStats", JSON.stringify(stats), "zoomBytes", zb, "fullBytes", fb);
      n++;
      await sleep(1500);
    }
    writeFileSync(resolve(OUT, "manifest.json"), JSON.stringify({
      note: "命中反馈特写：走生产事件通道 ctx.emit(SPARK|SPARK_CRIT)+shockwave 连发；DSL 由页面 fetch 生产 scripts/game.js 现取（无拷贝漂移）；Page.captureScreenshot clip @2.4x。",
      gameUrl: GAME_URL, target: tgt, manifest,
    }, null, 2));
    const errs = await evJson("__bh.errors()");
    writeFileSync(resolve(OUT, "errors.json"), JSON.stringify({ total: errs.length, list: errs }, null, 2));
    console.log("[zoom] console errors:", errs.length);
    ok = manifest.length >= 4;
  } catch (e) {
    console.error("[zoom] fatal:", String(e).slice(0, 2000));
  } finally {
    bws.close();
    await closeTab(t).catch(() => {});
    process.exit(ok ? 0 : 1);
  }
}
main().catch((e) => { console.error("[zoom] fatal:", e); process.exit(1); });
