// P10-R1: 对标品 trailer 音轨分析 —— 验证混音里有没有持续 BGM 床
// 用法: node docs/shots/p10-r1/ref-trailer-analysis.mjs <mp4>
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(process.argv[2] ?? join(here, "ref-trailer-v2.mp4"));
const SR = 22050;

const r = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-vn", "-f", "f32le", "-ac", "1", "-ar", String(SR), "-"], { maxBuffer: 512 * 1024 * 1024 });
const buf = r.stdout;
const x = Float32Array.from({ length: Math.floor(buf.length / 4) }, (_, i) => buf.readFloatLE(i * 4));
const n = x.length;

let peak = 0, sum2 = 0;
for (const v of x) { const a = Math.abs(v); if (a > peak) peak = a; sum2 += v * v; }

// 100ms 帧 RMS
const fr = Math.floor(SR * 0.1);
const frames = [];
for (let i = 0; i + fr <= n; i += fr) {
  let s = 0;
  for (let k = 0; k < fr; k++) s += x[i + k] * x[i + k];
  frames.push({ rms: Math.sqrt(s / fr), start: i });
}
const sorted = frames.map((f) => f.rms).sort((a, b) => a - b);
const q = (p) => +(20 * Math.log10(sorted[Math.floor(sorted.length * p)] || 1e-9)).toFixed(1);

// 静段（最安静 25% 帧）的频谱形态：谱平坦度 & 质心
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
  return Float64Array.from({ length: N / 2 }, (_, i) => Math.hypot(re[i], im[i]) + 1e-12);
}
const quiet = frames.filter((f) => f.rms <= sorted[Math.floor(sorted.length * 0.25)]).slice(0, 24);
let flat = 0, cent = 0, den = 0, num = 0;
for (const f of quiet) {
  const m = magSpec(x.slice(f.start, f.start + 8192));
  let lg = 0, ar = 0;
  for (let i = 2; i < m.length; i++) { lg += Math.log(m[i]); ar += m[i]; }
  flat += Math.exp(lg / (m.length - 2)) / (ar / (m.length - 2));
  for (let i = 2; i < m.length; i++) { num += (i * SR / (m.length * 2)) * m[i]; den += m[i]; }
}
flat /= quiet.length;
cent = num / den;

const md = [
  `# P10-R1 对标品 ${basename(file)} 音轨分析`,
  "",
  `时长 ${(n / SR).toFixed(1)}s | 峰值 ${(20 * Math.log10(peak)).toFixed(1)} dBFS | RMS ${(20 * Math.log10(Math.sqrt(sum2 / n))).toFixed(1)} dBFS`,
  "",
  `帧 RMS 分位：p5=${q(0.05)} p25=${q(0.25)} p50=${q(0.5)} p75=${q(0.75)} p95=${q(0.95)} dBFS`,
  "",
  `静段（p25 以下）谱平坦度=${flat.toFixed(3)}（<0.2 偏音调/音乐，>0.5 偏噪声/静音） 静段谱质心=${Math.round(cent)} Hz`,
  "",
  `判读：p50 典型电平 ${q(0.5)} dB；若 p5/p25 也在 -45dB 以上且平坦度低 → 存在持续 BGM 床。`,
  "",
  "1s 能量剖面：" + (() => {
    const out = [];
    for (let s = 0; s < n / SR; s += 1) {
      let e = 0;
      for (let i = Math.floor(s * SR); i < Math.min(n, (s + 1) * SR); i++) e += x[i] * x[i];
      out.push(+(20 * Math.log10(Math.sqrt(e / SR) || 1e-9)).toFixed(1));
    }
    return out.join(" ");
  })(),
  "",
].join("\n");
writeFileSync(join(here, basename(file).replace(/\.[^.]+$/, "") + "-analysis.md"), md);
console.log(md);
