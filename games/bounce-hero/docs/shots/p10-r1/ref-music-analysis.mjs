// P10-R1: 对标品 music.mp3 气质分析（响度/BPM/调性）
// 用法: node docs/shots/p10-r1/ref-music-analysis.mjs [mp3]
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(process.argv[2] ?? join(here, "ref-music.mp3"));
const SR = 22050;

function decode(p, ar) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", p, "-f", "f32le", "-ac", "1", "-ar", String(ar), "-"], { maxBuffer: 512 * 1024 * 1024 });
  const buf = r.stdout;
  return Float32Array.from({ length: Math.floor(buf.length / 4) }, (_, i) => buf.readFloatLE(i * 4));
}

const x = decode(file, SR);
const n = x.length;

// 响度
let peak = 0, sum2 = 0;
for (const v of x) { const a = Math.abs(v); if (a > peak) peak = a; sum2 += v * v; }
const rms = Math.sqrt(sum2 / n);

// onset 包络（10ms 帧能量差分）
const hop = Math.floor(SR * 0.01);
const env = [];
for (let i = 0; i + hop <= n; i += hop) {
  let s = 0;
  for (let k = 0; k < hop; k++) s += x[i + k] * x[i + k];
  env.push(Math.sqrt(s / hop));
}
const onset = env.map((v, i) => Math.max(0, v - (env[i - 1] ?? v)));

// 自相关找拍周期（60-200 BPM）
const fps = 100;
let bestBpm = 0, bestScore = -1;
for (let bpm = 60; bpm <= 200; bpm += 0.25) {
  const lag = Math.round((60 / bpm) * fps);
  let s = 0, n2 = 0;
  for (let i = 0; i + lag < onset.length; i++) { s += onset[i] * onset[i + lag]; n2++; }
  const sc = s / n2;
  if (sc > bestScore) { bestScore = sc; bestBpm = bpm; }
}

// 调性：20s 处取 32k 样本做 FFT，最强分音映射 pitch class
function magSpec(seg) {
  const N = 1 << Math.floor(Math.log2(seg.length));
  const re = Float64Array.from(seg.slice(0, N)), im = new Float64Array(N);
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < N; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
  return { m: Float64Array.from({ length: N / 2 }, (_, i) => Math.hypot(re[i], im[i])), binHz: SR / N };
}
const { m, binHz } = magSpec(x.slice(Math.floor(SR * 20), Math.floor(SR * 20) + 32768));
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const chroma = new Array(12).fill(0);
for (let i = 2; i < m.length; i++) {
  const f = i * binHz;
  if (f < 55 || f > 2500) continue;
  const midi = 69 + 12 * Math.log2(f / 440);
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  chroma[pc] += m[i];
}
const order = chroma.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
// major/minor：看第三音相对主音的位置
const tonic = order[0][1];
const third = (tonic + (chroma[(tonic + 4) % 12] > chroma[(tonic + 3) % 12] ? 4 : 3)) % 12;
const quality = chroma[(tonic + 4) % 12] > chroma[(tonic + 3) % 12] ? "major" : "minor";

// 段落能量剖面（1s）
const prof = [];
for (let s = 0; s < n / SR; s += 1) {
  let e = 0;
  for (let i = Math.floor(s * SR); i < Math.min(n, (s + 1) * SR); i++) e += x[i] * x[i];
  prof.push(+(20 * Math.log10(Math.sqrt(e / SR) || 1e-9)).toFixed(1));
}

const md = [
  "# P10-R1 对标品 music.mp3 气质分析",
  "",
  `文件：${file.replace(/\\/g, "/")}  |  时长 ${(n / SR).toFixed(1)}s  |  分析时间 ${new Date().toISOString()}`,
  "",
  `| 峰值 dBFS | RMS dBFS | 估计 BPM | 主音 | 调性 |`,
  `|---|---|---|---|---|`,
  `| ${(20 * Math.log10(peak)).toFixed(1)} | ${(20 * Math.log10(rms)).toFixed(1)} | ${bestBpm.toFixed(2)} | ${NAMES[tonic]} | ${quality} |`,
  "",
  `pitch class 能量排序：${order.slice(0, 5).map(([v, i]) => NAMES[i]).join(" > ")}`,
  "",
  "1s 能量剖面（dB）：" + prof.join(" "),
  "",
].join("\n");
writeFileSync(join(here, "ref-music-analysis.md"), md);
console.log(md);
