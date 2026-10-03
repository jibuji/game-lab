#!/usr/bin/env node
// P4-R2 证据脚本（复用 p4-r1/_seq.mjs，新增 Phase D：干净单波命中序列 seq/hit-NN.png + 逐帧状态清单）
// 产出：
//   timing-probe.json   无干扰 rAF 逐帧采样：dt / ts=ctx.timeScale() / combo/dmg/kills + emit 事件日志
//                       （ts=0 = 顿帧冻结，0<ts<1 = 慢动作 —— 帧时间戳直接证明手感时序真实生效）
//   screencast/*.png    CDP Page.startScreencast 高帧率抓帧：命中/暴击/击杀瞬间前后帧序列（不阻塞渲染线程）
//   seq/hit-NN.png      Phase D：单波单球命中全过程（fire→hit→kill→金币），manifest 带逐帧对齐的游戏状态
//   perf.json           手机视口(390x844, mobile+touch) 逐帧 dt 统计（不掉帧粗测）
//   errors.json         __bh.errors() 采集的 console.error / window.error（要求 0 条）
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJson, evalJs, waitFor, sleep } from "../../../tools/lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");

const INJECT = `(() => {
  if (!window.__bh) return -1;
  window.__emitLog = [];
  window.__clockOff = Date.now() - performance.now();
  const orig = window.__bh.ctx.emit.bind(window.__bh.ctx);
  window.__bh.ctx.emit = (n, p, o) => {
    if (n === "hitstop" || n === "slowMo" || n === "screenShake" || n === "shockwave" || n === "screenFlash")
      window.__emitLog.push({ n, pt: +performance.now().toFixed(1), dur: p?.duration ?? null, scale: p?.scale ?? null, intensity: p?.intensity ?? null, color: p?.color ?? null });
    return orig(n, p, o);
  };
  window.__probe = [];
  let last = performance.now();
  const loop = () => {
    const now = performance.now();
    const s = window.__bh.state();
    window.__probe.push({ t: +now.toFixed(1), dt: +(now - last).toFixed(1), ts: +window.__bh.ctx.timeScale().toFixed(3), combo: s.combo | 0, dmg: Math.round(s.dmg || 0), kills: s.kills | 0, fly: s.flyingBalls | 0 });
    last = now;
    if (window.__probe.length < 1500) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return 1;
})()`;

async function aimAndFire(t) {
  const target = await evalJson(t, "__bh.target()");
  if (!target) throw new Error("no monster to aim at");
  await evalJson(t, `__bh.aimTo({x:${target.x},z:${target.z}})`);
  const fire = await evalJson(t, "__bh.fire()");
  if (!fire?.ok) throw new Error("fire failed: " + JSON.stringify(fire));
  return target;
}

// 连打 n 个 volley：等到 phase 回 aim 就再打（cards 选第 0 张继续）
async function volleyLoop(t, n) {
  for (let v = 0; v < n; v++) {
    for (let i = 0; i < 40; i++) {
      const phase = await evalJson(t, "__bh.state().phase");
      if (phase === "aim") break;
      if (phase === "cards") { await evalJson(t, "__bh.pickCard(0)"); continue; }
      await sleep(120);
    }
    await aimAndFire(t).catch(() => {});
    await sleep(2600);
  }
}

// 浏览器级 WS（多客户端 GUID 端点）：screencast 高帧率抓帧 + 手机视口模拟
function browserWs() {
  const lines = readFileSync(process.env.LOCALAPPDATA + "/Google/Chrome/User Data/DevToolsActivePort", "utf8").trim().split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
  const st = { id: 0, pend: new Map(), frames: [], casting: false };
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && st.pend.has(msg.id)) { st.pend.get(msg.id)(msg); st.pend.delete(msg.id); return; }
    if (msg.method === "Page.screencastFrame" && st.casting) {
      st.frames.push({ pt: Date.now(), meta: msg.params.metadata, data: msg.params.data });
      // ack 必须带上会话上下文，否则 Chrome 发几帧就停
      ws.send(JSON.stringify({ id: ++st.id, method: "Page.screencastFrameAck", params: { sessionId: msg.params.sessionId }, sessionId: msg.sessionId }));
    }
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

function summarize(probe) {
  const zeros = probe.filter((p) => p.ts === 0), slows = probe.filter((p) => p.ts > 0 && p.ts < 0.999);
  let maxZeroRun = 0, maxSlowRun = 0, run = 0;
  for (const p of probe) { if (p.ts === 0) { run += p.dt; maxZeroRun = Math.max(maxZeroRun, run); } else run = 0; }
  run = 0;
  for (const p of probe) { if (p.ts > 0 && p.ts < 0.999) { run += p.dt; maxSlowRun = Math.max(maxSlowRun, run); } else run = 0; }
  const dts = probe.map((p) => p.dt).filter((d) => d > 0).sort((a, b) => a - b);
  const avg = dts.reduce((a, b) => a + b, 0) / Math.max(1, dts.length);
  return {
    frames: probe.length,
    hitstopFrames: zeros.length, slowmoFrames: slows.length,
    maxHitstopRunMs: +maxZeroRun.toFixed(0), maxSlowmoRunMs: +maxSlowRun.toFixed(0),
    avgFrameMs: +avg.toFixed(2), p95FrameMs: dts[Math.floor(dts.length * 0.95)] ?? null, maxFrameMs: dts[dts.length - 1] ?? null,
    estFps: +(1000 / avg).toFixed(1),
  };
}

async function main() {
  const t = await openTab(URL);
  const bws = browserWs();
  const errors = { phases: {} };
  try {
    await bws.ready;
    // 不用 tools/lib/cdp.mjs 的 wake()：它的错误回调引用了未定义的 BROWSER_WS（cdp.mjs:142），
    // 连接在 run 中途一旦出错就整个进程崩掉；这里用自己的浏览器 WS 做同样的置前
    const front = async () => {
      await bws.send("Page.bringToFront", {}, sid).catch(() => {});
      await bws.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
    };
    const a = await bws.send("Target.attachToTarget", { targetId: t, flatten: true });
    const sid = a.sessionId;
    await front();
    await waitFor(t, "!!(window.__bh && window.__bh.ready)", 20000, 250);

    // ---------- Phase A：时间戳采样（无截图干扰），forceWave(5) 多球连撞 ----------
    await evalJson(t, "__bh.startLevel(1)");
    await evalJson(t, "__bh.setSpeed(1)");
    await evalJson(t, "__bh.forceWave(5)");
    await sleep(600);
    await evalJs(t, INJECT);
    await volleyLoop(t, 5);
    await sleep(1500);
    const probe = await evalJson(t, "window.__probe");
    const emitLog = await evalJson(t, "window.__emitLog");
    const clockOff = await evalJson(t, "window.__clockOff");
    writeFileSync(resolve(HERE, "timing-probe.json"), JSON.stringify({
      note: "rAF 逐帧采样（无截图干扰）。ts=ctx.timeScale()：0=顿帧冻结，0<ts<1=慢动作，1=正常；dt=帧间隔(墙钟ms)。emitLog=ctx.emit 拦截的反馈事件（pt=页面时钟，+clockOff=墙钟ms）。",
      clockOff, summary: summarize(probe), probe, emitLog,
    }, null, 2));
    errors.phases.A = (await evalJson(t, "__bh.errors()")).length;
    console.log("[seq] timing:", JSON.stringify(summarize(probe)), "emit:", emitLog.length);

    // ---------- Phase B：screencast 高帧率抓帧（命中/暴击/击杀瞬间） ----------
    mkdirSync(resolve(HERE, "screencast"), { recursive: true });
    await evalJson(t, "__bh.startLevel(1)");
    await evalJson(t, "__bh.setSpeed(1)");
    await evalJson(t, "__bh.forceWave(5)");
    await sleep(600);
    await evalJs(t, INJECT);
    await bws.send("Page.enable", {}, sid);
    bws.casting = true;
    await bws.send("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: 1280, maxHeight: 1280 }, sid);
    await volleyLoop(t, 5);
    await sleep(800);
    await bws.send("Page.stopScreencast", {}, sid);
    bws.casting = false;
    const frames = bws.frames.slice(0, 120);
    const manifest = [];
    frames.forEach((f, i) => {
      const file = resolve(HERE, "screencast", `sc-${String(i).padStart(3, "0")}.png`);
      writeFileSync(file, Buffer.from(f.data, "base64"));
      manifest.push({ i, wallMs: f.pt, meta: f.meta, file: rel(file) });
    });
    const emitB = await evalJson(t, "window.__emitLog");
    writeFileSync(resolve(HERE, "screencast", "manifest.json"), JSON.stringify({ frames: manifest, emitLog: emitB }, null, 2));
    console.log("[seq] screencast frames:", frames.length, "emit:", emitB.length);

    // ---------- Phase C：手机视口 390x844 粗测 ----------
    await bws.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sid);
    await bws.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sid);
    await evalJs(t, "location.reload()");
    await sleep(2500);
    await front();
    await waitFor(t, "!!(window.__bh && window.__bh.ready)", 20000, 250);
    await evalJson(t, "__bh.startLevel(1)");
    await evalJson(t, "__bh.setSpeed(2)");
    await evalJson(t, "__bh.forceWave(5)");
    await sleep(500);
    await evalJs(t, INJECT);
    await volleyLoop(t, 4);
    await sleep(1200);
    const probeM = await evalJson(t, "window.__probe");
    const emitM = await evalJson(t, "window.__emitLog");
    const vw = await evalJson(t, "({w:innerWidth,h:innerHeight,coarse:matchMedia('(pointer: coarse)').matches})");
    writeFileSync(resolve(HERE, "perf.json"), JSON.stringify({
      note: "手机视口粗测：CDP Emulation 390x844 mobile+touch 后整页 reload，含命中反馈全链路逐帧 dt 统计",
      viewport: vw, summary: summarize(probeM), emitCount: emitM.length, sample: probeM.slice(0, 260),
    }, null, 2));
    console.log("[seq] mobile", JSON.stringify(vw), JSON.stringify(summarize(probeM)));
    errors.phases.C = (await evalJson(t, "__bh.errors()")).length;
    await bws.send("Emulation.clearDeviceMetricsOverride", {}, sid).catch(() => {});
    await evalJs(t, "location.reload()");
    await sleep(2200);
    await waitFor(t, "!!(window.__bh && window.__bh.ready)", 20000, 250);

    // ---------- Phase D：干净单波命中序列（fire→hit→kill→金币），帧状态对齐 ----------
    await evalJson(t, "__bh.startLevel(1)");
    await evalJson(t, "__bh.setSpeed(1)");
    await evalJson(t, "__bh.forceWave(1)");
    await sleep(800);
    await evalJs(t, INJECT);
    const target = await evalJson(t, "__bh.target()");
    const clockOffD = await evalJson(t, "window.__clockOff");
    await bws.send("Page.enable", {}, sid);
    bws.frames.length = 0;
    bws.casting = true;
    await bws.send("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: 1280, maxHeight: 1280 }, sid);
    await aimAndFire(t).catch(() => {});
    await sleep(3600);
    await bws.send("Page.stopScreencast", {}, sid);
    bws.casting = false;
    const probeD = await evalJson(t, "window.__probe");
    const emitD = await evalJson(t, "window.__emitLog");
    mkdirSync(resolve(HERE, "seq"), { recursive: true });
    const dFrames = bws.frames.slice(0, 26);
    const near = (wall) => probeD.reduce((best, p) => (Math.abs(p.t + clockOffD - wall) < Math.abs(best.t + clockOffD - wall) ? p : best), probeD[0] ?? {});
    const dManifest = [];
    let hitIdx = -1;
    dFrames.forEach((f, i) => {
      const st = near(f.pt);
      const file = resolve(HERE, "seq", `hit-${String(i).padStart(2, "0")}.png`);
      writeFileSync(file, Buffer.from(f.data, "base64"));
      if (hitIdx < 0 && st.dmg > 0) hitIdx = i;
      dManifest.push({ i, wallMs: f.pt, state: { phase: st.phase, combo: st.combo, dmg: st.dmg, kills: st.kills, fly: st.fly, ts: st.ts }, file: rel(file) });
    });
    writeFileSync(resolve(HERE, "seq", "manifest.json"), JSON.stringify({
      note: "Phase D：wave1 单球瞄准最近怪的完整命中过程；state=dmg/combo/kills 与帧按墙钟对齐（hit 帧 = dmg 首次>0 的帧）；ts=0 的帧是顿帧",
      target, hitFrame: hitIdx, emitLog: emitD, frames: dManifest,
    }, null, 2));
    errors.phases.D = (await evalJson(t, "__bh.errors()")).length;
    console.log("[seq] seq frames:", dFrames.length, "hitFrame:", hitIdx, "emit:", emitD.length);

    // ---------- errors：控制台 0 报错取证 ----------
    const errList = await evalJson(t, "__bh.errors()");
    writeFileSync(resolve(HERE, "errors.json"), JSON.stringify({ phases: errors.phases, total: errList.length, list: errList }, null, 2));
    console.log("[seq] console errors:", errList.length);
  } catch (e) {
    // 原来只有 finally 里的 process.exit(0)，异常被静默吞掉（Phase B 挂掉却只看到 Phase A 的一行日志）
    console.error("[seq] FATAL:", String(e && e.stack || e).slice(0, 1500));
    process.exitCode = 2;
  } finally {
    bws.close();
    await closeTab(t);
    process.exit(process.exitCode || 0); // 显式退出，防残留句柄挂住
  }
}
main().catch((e) => { console.error("[seq] fatal:", e); process.exit(1); });
