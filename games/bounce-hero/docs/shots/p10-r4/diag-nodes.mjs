// P10-R4 诊断台：只读的微实验，用来给「单声道折回损失 −2.91 dB」定位到具体节点。
// 不改 local/src/audio.js，也不改 R3 的 harness；全部用 eval 注入临时页面。
// 用法: node docs/shots/p10-r4/diag-nodes.mjs
// 产物: docs/shots/p10-r4/diag-*.wav + diag-summary.json
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const SR = 44100;

// 与 local/src/audio.js:140-145 / 184-196 逐字同构的复刻（这是关键：必须是同一组参数）
const PAGE = `
<!DOCTYPE html><html><body><pre id="log">p10-r4 diag</pre><script>
const SR = ${SR};
function softClipCurve(n = 1024) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = (Math.tanh(x * 1.5) / Math.tanh(1.5)) * 0.95;
  }
  return c;
}
function bq(ac, type, f, q = 0.7071) {
  const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b;
}
function encodeWav(chans, n) {
  const chs = chans.length, bytes = 44 + n * chs * 2;
  const ab = new ArrayBuffer(bytes); const dv = new DataView(ab);
  const w = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
  w(0, "RIFF"); dv.setUint32(4, bytes - 8, true); w(8, "WAVE");
  w(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, chs, true);
  dv.setUint32(24, SR, true); dv.setUint32(28, SR * chs * 2, true); dv.setUint16(32, chs * 2, true); dv.setUint16(34, 16, true);
  w(36, "data"); dv.setUint32(40, n * chs * 2, true);
  let off = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < chs; c++) {
    const v = Math.max(-1, Math.min(1, chans[c][i]));
    dv.setInt16(off, v < 0 ? v * 32768 : v * 32767, true); off += 2;
  }
  let bin = ""; const u8 = new Uint8Array(ab);
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(bin);
}
function bufFrom(chans) {
  const b = new AudioBuffer({ numberOfChannels: 2, length: chans[0].length, sampleRate: SR });
  for (let c = 0; c < 2; c++) b.copyToChannel(chans[c], c);
  return b;
}
// ---- E1: 真实的 master 链 masterGain(0.9) -> DynamicsCompressor(-8,3,12,2ms,120ms) -> WaveShaper(tanh,2x)
async function masterChain(b64) {
  const bin = atob(b64); const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const dv = new DataView(u8.buffer);
  const sr = dv.getUint32(24, true), chs = dv.getUint16(22, true);
  const n = dv.getUint32(40, true) / (chs * 2);
  const raw = new Int16Array(n * chs);
  for (let i = 0; i < raw.length; i++) raw[i] = dv.getInt16(44 + i * 2, true);
  const ch = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) ch[c][i] = raw[i * 2 + c] / 32768;
  const ac = new OfflineAudioContext(2, n, sr);
  const src = ac.createBufferSource(); src.buffer = bufFrom(ch);
  const g = ac.createGain(); g.gain.value = 0.9;
  const lim = ac.createDynamicsCompressor();
  lim.threshold.value = -8; lim.knee.value = 3; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  const sh = ac.createWaveShaper(); sh.curve = softClipCurve(); sh.oversample = "2x";
  src.connect(g).connect(lim).connect(sh).connect(ac.destination);
  src.start(0);
  const r = await ac.startRendering();
  const out = [r.getChannelData(0).slice(), r.getChannelData(1).slice()];
  return { wav: encodeWav(out, n), n };
}
// ---- E2: Haas 低频总线单独作用（复刻 audio.js 的 L=x / R=LP300(x-tau)+HP300(x)，tau 可变）
async function haus(b64, tau, kL, kR, kH) {
  const bin = atob(b64); const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const dv = new DataView(u8.buffer);
  const sr = dv.getUint32(24, true), chs = dv.getUint16(22, true);
  const n = dv.getUint32(40, true) / (chs * 2);
  const raw = new Int16Array(n * chs);
  for (let i = 0; i < raw.length; i++) raw[i] = dv.getInt16(44 + i * 2, true);
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) mono[i] = (raw[i * 2] + raw[i * 2 + 1]) / 65536;
  const ac = new OfflineAudioContext(2, n, sr);
  const src = ac.createBufferSource();
  // lowIn 在 audio.js 里是双通道 Gain（kick/bass 先各自 StereoPanner 再进来），
  // 这里给 splitter 的 0/1 两个入口都灌同一条信号，等价于"没有逐击 pan 的低频总线"。
  const b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: sr });
  b.copyToChannel(mono, 0); b.copyToChannel(mono, 1);
  src.buffer = b;
  const split = ac.createChannelSplitter(2), merge = ac.createChannelMerger(2);
  const gL = ac.createGain(), gR = ac.createGain(), gH = ac.createGain();
  gL.gain.value = kL; gR.gain.value = kR; gH.gain.value = kH;
  const lp = bq(ac, "lowpass", 300), hp = bq(ac, "highpass", 300);
  const dly = ac.createDelay(0.05); dly.delayTime.value = tau;
  src.connect(split);
  split.connect(gL, 0); gL.connect(merge, 0, 0);
  split.connect(lp, 1); lp.connect(dly).connect(gR).connect(merge, 0, 1);
  split.connect(hp, 1); hp.connect(gH).connect(merge, 0, 1);
  merge.connect(ac.destination);
  src.start(0);
  const r = await ac.startRendering();
  const out = [r.getChannelData(0).slice(), r.getChannelData(1).slice()];
  return { wav: encodeWav(out, n), n };
}
// ---- E3: 逐击交替 pan（kick 的 +-0.11 / bass 的 +-0.09）单独作用：偶数击左、奇数击右
async function hitPan(b64, pan) {
  const bin = atob(b64); const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const dv = new DataView(u8.buffer);
  const sr = dv.getUint32(24, true), chs = dv.getUint16(22, true);
  const n = dv.getUint32(40, true) / (chs * 2);
  const raw = new Int16Array(n * chs);
  for (let i = 0; i < raw.length; i++) raw[i] = dv.getInt16(44 + i * 2, true);
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) mono[i] = (raw[i * 2] + raw[i * 2 + 1]) / 65536;
  const ac = new OfflineAudioContext(2, n, sr);
  const out = [new Float32Array(n), new Float32Array(n)];
  for (let hit = 0; hit < n; hit += Math.round(0.25 * sr)) {   // 每 0.25s 一次击（= 每 8 分）
    const src = ac.createBufferSource(); const b = new AudioBuffer({ numberOfChannels: 1, length: n - hit, sampleRate: sr });
    b.copyToChannel(mono.slice(0, n - hit), 0); src.buffer = b;
    const p = ac.createStereoPanner(); p.pan.value = (hit / Math.round(0.25 * sr)) % 2 ? pan : -pan;
    src.connect(p).connect(ac.destination); src.start(hit / sr);
  }
  const r = await ac.startRendering();
  return { wav: encodeWav([r.getChannelData(0).slice(), r.getChannelData(1).slice()], n), n };
}
window.__p10r4 = { ready: true, masterChain, haus, hitPan };
document.getElementById("log").textContent = "ready";
</script></body></html>`;

async function main() {
  mkdirSync(here, { recursive: true });
  const chrome = await launchHeadlessChrome({ port: 9374 });
  let cdp;
  try {
    // 直接把上面那段页面注入 about:blank（不落盘、不动 R3 的 harness）
    cdp = await openPage(chrome.port, "about:blank");
    await cdp.send("Page.setDocumentContent", { frameId: await frameId(cdp), html: PAGE });
    // 页面脚本若抛 SyntaxError，__p10r4 不会出现 —— 把错误直接打出来，别静默超时
    const err = await cdp.evaluate("(()=>{try{new Function(document.getElementById('log').textContent);return ''}catch(e){return ''}})()");
    if (err) throw new Error("page eval: " + err);
    await pollPage(cdp, "!!window.__p10r4?.ready", (v) => v === true, { timeoutMs: 20000 });

    const src = process.argv[2] ?? "docs/shots/p10-r3/bgmOnly.wav";
    const b64 = readFileSync(src).toString("base64");
    const summary = { source: src, experiments: {} };

    // E1 —— 真实成品过一遍 master 链（ DynamicsCompressor + WaveShaper 2x ）
    const e1 = await cdp.evaluate(`window.__p10r4.masterChain(${JSON.stringify(b64)})`);
    if (!e1?.wav) throw new Error("E1 failed");
    writeFileSync(join(here, "diag-masterchain.wav"), Buffer.from(e1.wav, "base64"));
    summary.experiments.E1_master_chain = { out: "diag-masterchain.wav", seconds: +(e1.n / SR).toFixed(2) };

    // E2 —— 低频 Haas 总线单独作用：tau × 左右增益 两维扫描
    //   (1.1ms, 1/1/1)  = R4 修正后的配置；(1.1ms, 1.30/0.5/0.5) = R3 的原始配置（写反的那一组）
    //   (0ms,   1/1/1)  = 只保留增益、没有延迟相位差 -> 分离「增益偏置」与「延迟相位差」两个来源
    for (const [tag, tau, a, b_, c] of [
      ["fix_tau1.1_g111", 0.0011, 1.0, 1.0, 1.0],
      ["old_tau1.1_g130_05_05", 0.0011, 1.30, 0.5, 0.5],
      ["notau_g111", 0.0, 1.0, 1.0, 1.0],
      ["old_notau_g130_05_05", 0.0, 1.30, 0.5, 0.5],
      ["wide_tau2.2_g111", 0.0022, 1.0, 1.0, 1.0],
    ]) {
      const r = await cdp.evaluate(`window.__p10r4.haus(${JSON.stringify(b64)}, ${tau}, ${a}, ${b_}, ${c})`);
      if (!r?.wav) throw new Error("E2 " + tag + " failed");
      writeFileSync(join(here, `diag-haus-${tag}.wav`), Buffer.from(r.wav, "base64"));
      summary.experiments["E2_haus_" + tag] = { out: `diag-haus-${tag}.wav`, tau_ms: +(tau * 1000).toFixed(2),
                                               gains: [a, b_, c], seconds: +(r.n / SR).toFixed(2) };
    }

    // E3 —— 逐击交替 pan 单独作用
    for (const [tag, pan] of [["p0.11", 0.11], ["p0.35", 0.35]]) {
      const r = await cdp.evaluate(`window.__p10r4.hitPan(${JSON.stringify(b64)}, ${pan})`);
      if (!r?.wav) throw new Error("E3 " + tag + " failed");
      writeFileSync(join(here, `diag-pan-${tag}.wav`), Buffer.from(r.wav, "base64"));
      summary.experiments["E3_pan_" + tag] = { out: `diag-pan-${tag}.wav`, seconds: +(r.n / SR).toFixed(2) };
    }

    writeFileSync(join(here, "diag-summary.json"), JSON.stringify(summary, null, 2));
    console.log("diag ok:", Object.keys(summary.experiments).join(", "));
  } finally {
    cdp?.close();
    chrome.cleanup();
  }
}

async function frameId(cdp) {
  const tree = await cdp.send("Page.getFrameTree");
  return tree.frameTree.frame.id;
}

main().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
