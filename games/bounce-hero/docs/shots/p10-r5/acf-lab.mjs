// P10-R5 靶② 实验室渲染器：把 lab/audio-lab.mjs 以 blob module 注入 harness 页面，
// 渲 **bar 6~9**（step 96~160，8 s + 1.5 s 尾巴），输出 <tag>-lab.wav。
//
// 为什么能用 blob import：audio.js 自身**不 import 任何模块**，所以
//   const code = <Node 从磁盘读到的源码文本>; const m = await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
// 在页面里能跑。源码从磁盘经 CDP 传入，不落盘到 dev server，也不改 harness.html。
//
// 关键：起手先 `__labAirBed(0, 32)`（和真实渲染里 airBed 在 bar 0 的行为一致），
// 再 `__labStartStep(96)`，于是 8 s 窗口里 bar 6/7/8/9 的内容与整曲渲染逐样本同源。
// 输出 wav 的第 2 个小节 = 全曲的 bar 8。
//
// 用法: node acf-lab.mjs --tag=e1 --port=9417 [--from=6] [--bars=4]
import { writeFileSync, readFileSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const URL_ = "http://localhost:5173/cdn/p10-r3/harness.html";
const SRC = resolve(here, "../../../local/src/audio.js");
const SR = 44100, STEP_T = 0.125;

const args = process.argv.slice(2);
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split("=").slice(1).join("=");
const tag = opt("tag", "lab");
const LAB = resolve(here, opt("lab", "lab/audio-lab.mjs"));
const PORT = parseInt(opt("port", "9417"), 10);
const FROM_BAR = parseInt(opt("from", "6"), 10);
const NBARS = parseInt(opt("bars", "4"), 10);
const TAIL = parseFloat(opt("tail", "1.5"), 10);

const TRACE = join(here, `${tag}-trace.txt`);
writeFileSync(TRACE, "", "utf-8");
const P = (...a) => appendFileSync(TRACE, a.join(" ") + "\n", "utf-8");
const t0 = Date.now();
const T = () => ((Date.now() - t0) / 1000).toFixed(1) + "s";
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

// 自检：变体文件去掉钩子后，必须等于「生成它时那版 audio.js + 已声明的补丁」。
// 无 manifest（lab/audio-lab.mjs，默认路径）时，要求逐位等于当前 audio.js。
const PATCH_RE = /\/\*__LAB_PATCH_START__\*\/[\s\S]*?\/\*__LAB_PATCH_END__\*\/\n/;
const labSrc = readFileSync(LAB, "utf8");
const stripped = labSrc.replace(PATCH_RE, "");
const manifestPath = LAB.replace(/\.mjs$/, ".json");
let manifest = null;
try { manifest = JSON.parse(readFileSync(manifestPath, "utf8")); } catch (e) { /* 无 manifest */ }
const curSha = sha(SRC);
if (manifest) {
  if (manifest.audio_js_sha256 !== curSha) {
    console.error(`FAIL: 变体 ${manifest.variant} 是从 audio.js ${manifest.audio_js_sha256.slice(0, 8)} 生成的，\n` +
      `      但当前 audio.js 已经是 ${curSha.slice(0, 8)} —— 请重新生成变体（node lab-variant.mjs ...）`);
    process.exit(3);
  }
  if (manifest.variant_no_hook_sha256 !== createHash("sha256").update(stripped).digest("hex")) {
    console.error(`FAIL: 变体 ${manifest.variant} 去掉钩子后与 manifest 记录的不一致（文件被手改过？）`);
    process.exit(3);
  }
  console.log(`variant ${manifest.variant}  patches=[${manifest.patches.join(",")}]  audio.js=${curSha.slice(0, 8)} (自检通过)`);
} else {
  if (stripped !== readFileSync(SRC, "utf8")) {
    console.error(`FAIL: ${LAB} 去掉钩子后与 local/src/audio.js 不一致 —— 实验室副本与当前源码不同源，实验结论不可用`);
    process.exit(3);
  }
  console.log("variant <current>  patches=[]  audio.js=" + curSha.slice(0, 8) + " (自检通过)");
}
P("audio.js      =", sha(SRC));
P("lab source    =", sha(LAB), "(自检通过)");

const RENDER = `(async () => {
  const code = window.__LABSRC__;
  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  const m = await import(url);
  URL.revokeObjectURL(url);
  const from = 0, to = ${NBARS} * 2.0, tail = ${TAIL};
  const ac = new OfflineAudioContext(2, Math.ceil(${SR} * (to + tail)), ${SR});
  const e = m.createAudioEngine(ac);
  e.__labAirBed(0, 32);                       // 与整曲渲染一致：bar 0 排空气床
  e.__labStartStep(${FROM_BAR} * 16);         // 整曲第 ${FROM_BAR} 小节 = 本文件的第 0 小节（时间平移，混音是静态的）
  e.offlineBgm(from, to + tail, 1);
  const buf = await ac.startRendering();
  let s = ""; const cs = [buf.getChannelData(0), buf.getChannelData(1)];
  for (let i = 0; i < buf.length; i++) for (let c = 0; c < 2; c++) {
    const v = Math.max(-1, Math.min(1, cs[c][i]));
    const q = (v < 0 ? v * 32768 : v * 32767) | 0;      // 与 harness 的 setInt16 同一截断
    s += String.fromCharCode(q & 0xff, (q >> 8) & 0xff);
  }
  return { b64: btoa(s), n: buf.length, ms: 0 };
})()`;

async function main() {
  const ok = await fetch("http://localhost:5173/").then((r) => r.ok).catch(() => false);
  if (!ok) throw new Error("dev server 5173 未运行");
  const chrome = await launchHeadlessChrome({ port: PORT });
  P("chrome up pid=" + chrome.proc.pid + " port=" + chrome.port, T());
  let cdp;
  try {
    cdp = await openPage(chrome.port, URL_);
    await pollPage(cdp, "!!window.__p10r3?.ready", (v) => v === true, { timeoutMs: 30000 });
    // 源码经 CDP 注入（不落盘到 dev server）
    await cdp.evaluate(`window.__LABSRC__ = ${JSON.stringify(labSrc)}; window.__LABSRC__.length`);
    P("lab source injected, bytes=" + labSrc.length, T());
    P(`render musical bars ${FROM_BAR}..${FROM_BAR + NBARS - 1} (file bar 0..${NBARS - 1}) + ${TAIL}s tail`, T());
    const r = await cdp.evaluate(RENDER);
    P("render returned, frames=" + r.n, T());
    const raw = Buffer.from(r.b64, "base64");
    const bytes = 44 + raw.length;
    const hdr = Buffer.alloc(44);
    hdr.write("RIFF", 0); hdr.writeUInt32LE(bytes - 8, 4); hdr.write("WAVE", 8);
    hdr.write("fmt ", 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22);
    hdr.writeUInt32LE(SR, 24); hdr.writeUInt32LE(SR * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34);
    hdr.write("data", 36); hdr.writeUInt32LE(raw.length, 40);
    writeFileSync(join(here, `${tag}-lab.wav`), Buffer.concat([hdr, raw]));
    P("wrote " + join(here, `${tag}-lab.wav`), T());
    console.log(`${tag}-lab.wav  ${(r.n / SR).toFixed(2)}s  musical bars ${FROM_BAR}..${FROM_BAR + NBARS - 1} (file bar0..${NBARS - 1}, 整曲 bar8 = file bar ${8 - FROM_BAR})  (${T()})`);
  } finally {
    cdp?.close();
    chrome.cleanup();
    P("cleanup done (chrome pid " + chrome.proc.pid + ")", T());
  }
}

main().catch((e) => { console.error("FAIL:", e && e.message); process.exit(1); });
