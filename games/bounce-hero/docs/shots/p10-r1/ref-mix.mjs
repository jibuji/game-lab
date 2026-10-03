// P10-R1: 直接 attach 到对标品游戏 iframe 的世界做混音分析
// - 资源清单（BGM 有无）+ destination tap + 真实输入 + 分析采样
// 用法: node docs/shots/p10-r1/ref-mix.mjs <probe|tap|play|sample|stop>
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const WS_PATH = readFileSync(join(process.env.LOCALAPPDATA, "Google/Chrome/User Data/DevToolsActivePort"), "utf8").trim().split(/\r?\n/)[1];
const targetId = readFileSync(join(here, ".ref-target"), "utf8").trim();

const ws = new WebSocket(`ws://127.0.0.1:9222${WS_PATH}`);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws 连接失败")); });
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
function send(method, params = {}, sessionId) {
  const i = ++id;
  return new Promise((res, rej) => {
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error("超时 " + method)); } }, 45000);
  });
}

const targets = await send("Target.getTargets");
const page = targets.targetInfos.find((t) => t.targetId === targetId);
const frame = targets.targetInfos.find((t) => t.type === "iframe" && t.url.includes("bigspawn.net/session"));
if (!frame) throw new Error("游戏 iframe target 不在");
const { sessionId: pageSid } = await send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
const { sessionId: gameSid } = await send("Target.attachToTarget", { targetId: frame.targetId, flatten: true });
await send("Page.bringToFront", {}, pageSid);
await send("Runtime.enable", {}, gameSid);

async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, gameSid);
  if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails).slice(0, 300) };
  return r.result?.value;
}

const cmd = process.argv[2] ?? "probe";

if (cmd === "probe") {
  console.log(JSON.stringify(await ev(`(() => ({
    url: location.href,
    ready: document.readyState,
    body: document.body.innerHTML.slice(0, 400),
    audioRes: performance.getEntriesByType("resource").map(r => r.name).filter(n => /\\.(mp3|ogg|wav|m4a)|music|bgm|audio/i.test(n)),
    resCount: performance.getEntriesByType("resource").length,
    globals: Object.keys(window).filter(k => /audio|sound|music|bgm|ctx|game|world|engine/i.test(k)).slice(0, 30),
  }))()`), null, 2));
}

if (cmd === "tap") {
  console.log(JSON.stringify(await ev(`(() => {
    if (window.__tap) return "already";
    const orig = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "destination");
    const taps = new Map();
    Object.defineProperty(BaseAudioContext.prototype, "destination", {
      get() {
        if (!taps.has(this)) {
          const real = orig.get.call(this);
          const mix = this.createGain();
          const an = this.createAnalyser();
          an.fftSize = 2048; an.smoothingTimeConstant = 0.4;
          mix.connect(real); mix.connect(an);
          taps.set(this, { mix, an, real, samples: [], t0: performance.now(), timer: null });
        }
        return taps.get(this).mix;
      },
      configurable: true,
    });
    window.__tap = taps;
    window.__tapStart = () => {
      for (const [ctx, t] of taps) {
        t.samples = []; t.t0 = performance.now();
        clearInterval(t.timer);
        t.timer = setInterval(() => {
          const f = new Float32Array(t.an.frequencyBinCount);
          t.an.getFloatFrequencyData(f);
          const td = new Float32Array(t.an.fftSize);
          t.an.getFloatTimeDomainData(td);
          let peak = 0, sum2 = 0;
          for (let i = 0; i < td.length; i++) { const a = Math.abs(td[i]); if (a > peak) peak = a; sum2 += td[i] * td[i]; }
          t.samples.push({ t: +(performance.now() - t.t0).toFixed(0), rms: +(20*Math.log10(Math.sqrt(sum2/td.length) || 1e-9)).toFixed(1), peak: +(20*Math.log10(peak || 1e-9)).toFixed(1) });
        }, 100);
      }
      return taps.size + " ctx sampling";
    };
    window.__tapStop = () => {
      const out = [];
      for (const [ctx, t] of taps) {
        clearInterval(t.timer);
        out.push({ sr: ctx.sampleRate, state: ctx.state, n: t.samples.length, samples: t.samples });
      }
      return out;
    };
    return "tap installed (注意：只对安装后新建的连接生效)";
  })()`), null, 2));
}

if (cmd === "play") {
  // 真实鼠标拖拽瞄准 + 发射（batch1 验证过的坐标），游戏内会触发 sound()
  const seq = [
    ["mousePressed", 753, 560], ["mouseMoved", 745, 430], ["mouseMoved", 735, 310], ["mouseReleased", 735, 310],
    ["mousePressed", 753, 560], ["mouseMoved", 760, 420], ["mouseReleased", 760, 420],
    ["mousePressed", 753, 560], ["mouseMoved", 720, 380], ["mouseReleased", 720, 380],
    ["mousePressed", 753, 560], ["mouseMoved", 780, 360], ["mouseReleased", 780, 360],
    ["mousePressed", 753, 560], ["mouseMoved", 700, 340], ["mouseReleased", 700, 340],
    ["mousePressed", 753, 560], ["mouseMoved", 770, 300], ["mouseReleased", 770, 300],
    ["mousePressed", 753, 560], ["mouseMoved", 735, 310], ["mouseReleased", 735, 310],
    ["mousePressed", 753, 560], ["mouseMoved", 750, 350], ["mouseReleased", 750, 350],
    ["mousePressed", 753, 560], ["mouseMoved", 740, 300], ["mouseReleased", 740, 300],
    ["mousePressed", 753, 560], ["mouseMoved", 760, 320], ["mouseReleased", 760, 320],
  ];
  for (const [type, x, y] of seq) {
    await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }, pageSid);
    await new Promise((r) => setTimeout(r, type === "mouseMoved" ? 180 : 1600));
  }
  console.log("played", seq.length, "events");
}

if (cmd === "sample") console.log(JSON.stringify(await ev("window.__tapStart()")));
if (cmd === "stop") {
  const r = await ev("window.__tapStop()");
  writeFileSync(join(here, "ref-mix-samples.json"), JSON.stringify(r, null, 1));
  for (const c of r ?? []) {
    const rms = c.samples.map((s) => s.rms).filter((v) => v > -120).sort((a, b) => a - b);
    if (!rms.length) { console.log(`ctx sr=${c.sr} state=${c.state} n=0`); continue; }
    console.log(`ctx sr=${c.sr} state=${c.state} n=${rms.length} rms p10=${rms[Math.floor(rms.length * 0.1)]} p50=${rms[Math.floor(rms.length * 0.5)]} p90=${rms[Math.floor(rms.length * 0.9)]} max=${rms[rms.length - 1]}`);
  }
}
if (cmd === "snap") {
  console.log(JSON.stringify(await ev(`JSON.stringify(window.__spawnCollectAudioDebugSnapshot ? window.__spawnCollectAudioDebugSnapshot() : "no-fn", null, 1)`), null, 2));
}

if (cmd === "res") {
  console.log(JSON.stringify(await ev(`performance.getEntriesByType("resource").map(r => r.name).filter(n => /\\.(mp3|ogg|wav|m4a)|music|bgm/i.test(n))`), null, 2));
}
ws.close();
