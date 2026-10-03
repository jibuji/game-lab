// P10-R1: 对标品（spawn.co bounce-hero）混音分析驱动 — 经 web-access CDP proxy
// 用法: node docs/shots/p10-r1/ref-analysis.mjs <open|probe|tap|sample|idle|close> [args]
const PROXY = "http://localhost:3456";
const REF_URL = "https://www.spawn.co/@buji/bounce-hero/play";

async function api(path, body, method) {
  const r = await fetch(PROXY + path, body !== undefined ? { method: method ?? "POST", body } : {});
  return r.text();
}

function saveTarget(id) { writeFileSync(TARGET_FILE, id); }
function loadTarget() { return readFileSync(TARGET_FILE, "utf8").trim(); }

import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const TARGET_FILE = join(here, ".ref-target");

const cmd = process.argv[2];

if (cmd === "open") {
  const t = await api("/new", REF_URL);
  console.log("open ->", t.slice(0, 300));
  let tid = null;
  try {
    const j = JSON.parse(t);
    tid = j.targetId ?? j.id ?? j.target ?? null;
  } catch (e) {}
  if (!tid) {
    const list = JSON.parse(await api("/targets", undefined, "GET"));
    const hit = Array.isArray(list) ? list.find((x) => x.url?.includes("bounce-hero")) : null;
    tid = hit ? (hit.id ?? hit.targetId ?? hit.target) : null;
  }
  if (tid) { saveTarget(tid); console.log("target saved:", tid); }
  else console.log("未找到 targetId");
}

if (cmd === "probe") {
  const id = loadTarget();
  const expr = `(() => {
    const res = performance.getEntriesByType("resource").map(r => r.name).filter(n => /\\.(mp3|ogg|wav|m4a|aac|flac)/i.test(n));
    const audioEls = [...document.querySelectorAll("audio,video")].map(a => ({tag: a.tagName, src: a.currentSrc || a.src, loop: a.loop, paused: a.paused, vol: a.volume}));
    const frames = [...document.querySelectorAll("iframe")].map(f => f.src);
    return {
      title: document.title,
      url: location.href,
      frames,
      audioEls,
      audioAssets: [...new Set(res)],
      allResCount: performance.getEntriesByType("resource").length,
      hasAC: typeof window.AudioContext !== "undefined",
      globals: Object.keys(window).filter(k => /audio|sound|music|bgm|game|phaser|pixi/i.test(k)).slice(0, 40),
    };
  })()`;
  const r = await api(`/eval?target=${id}`, expr);
  console.log(r);
}

if (cmd === "tap") {
  // 在任何音频启动前接管 destination：全部混音经 mixBus，可分析可录音
  const id = loadTarget();
  const expr = `(() => {
    if (window.__tap) return "already";
    const orig = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "destination");
    const taps = new Map();
    Object.defineProperty(BaseAudioContext.prototype, "destination", {
      get() {
        if (!taps.has(this)) {
          const real = orig.get.call(this);
          const mix = this.createGain();
          const an = this.createAnalyser();
          an.fftSize = 2048;
          an.smoothingTimeConstant = 0.5;
          mix.connect(real);
          mix.connect(an);
          taps.set(this, { mix, an, real, samples: [], t0: performance.now() });
        }
        return taps.get(this).mix;
      },
      configurable: true,
    });
    window.__tap = taps;
    window.__tapStart = (ms = 20000) => {
      for (const [ctx, t] of taps) {
        t.samples = [];
        t.timer = setInterval(() => {
          const f = new Float32Array(t.an.frequencyBinCount);
          t.an.getFloatFrequencyData(f);
          const td = new Float32Array(t.an.fftSize);
          t.an.getFloatTimeDomainData(td);
          let peak = 0, sum2 = 0;
          for (let i = 0; i < td.length; i++) { const a = Math.abs(td[i]); if (a > peak) peak = a; sum2 += td[i] * td[i]; }
          const sr = ctx.sampleRate, bin = sr / t.an.fftSize;
          const bands = [0,0,0,0,0,0];
          const ranges = [[20,120],[120,500],[500,2000],[2000,5000],[5000,10000],[10000,20000]];
          for (let b = 0; b < 6; b++) {
            let s = 0, n = 0;
            for (let i = Math.floor(ranges[b][0]/bin); i < Math.min(f.length, Math.ceil(ranges[b][1]/bin)); i++) { s += Math.pow(10, f[i]/20); n++; }
            bands[b] = n ? +(20*Math.log10(s/n || 1e-9)).toFixed(1) : -99;
          }
          t.samples.push({ t: +(performance.now() - t.t0).toFixed(0), rms: +(20*Math.log10(Math.sqrt(sum2/td.length) || 1e-9)).toFixed(1), peak: +(20*Math.log10(peak || 1e-9)).toFixed(1), bands });
        }, 100);
      }
      return "sampling";
    };
    window.__tapStop = () => {
      const out = [];
      for (const [ctx, t] of taps) {
        clearInterval(t.timer);
        out.push({ sr: ctx.sampleRate, state: ctx.state, n: t.samples.length, samples: t.samples });
      }
      return out;
    };
    return "tap installed";
  })()`;
  console.log(await api(`/eval?target=${id}`, expr));
}

if (cmd === "click") {
  const id = loadTarget();
  console.log(await api(`/clickAt?target=${id}`, process.argv[3] ?? "canvas,body,button,div"));
}

if (cmd === "sample") {
  const id = loadTarget();
  console.log(await api(`/eval?target=${id}`, `window.__tapStart(${process.argv[3] ?? 20000})`));
}

if (cmd === "stop") {
  const id = loadTarget();
  const r = await api(`/eval?target=${id}`, "window.__tapStop()");
  writeFileSync(join(here, "ref-samples.json"), r);
  console.log("saved ref-samples.json bytes=", r.length);
  try {
    const arr = JSON.parse(r);
    for (const ctx of arr) {
      const s = ctx.samples;
      const rms = s.map((x) => x.rms).filter((v) => v > -90);
      rms.sort((a, b) => a - b);
      console.log(`ctx sr=${ctx.sr} state=${ctx.state} n=${s.length} rms p10=${rms[Math.floor(rms.length*0.1)]} p50=${rms[Math.floor(rms.length*0.5)]} p90=${rms[Math.floor(rms.length*0.9)]} max=${rms[rms.length-1]}`);
    }
  } catch (e) { console.log("parse note:", e.message); }
}

if (cmd === "eval") {
  const id = loadTarget();
  console.log(await api(`/eval?target=${id}`, readFileSync(process.argv[3], "utf8")));
}

if (cmd === "close") {
  const id = loadTarget();
  console.log(await api(`/close?target=${id}`));
}
