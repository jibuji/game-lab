// P10-R1: SFX 响度/质感分析
// 解码：ffmpeg → f32le 单声道 22050Hz；指标：Node 自算（peak/RMS/crest/谱质心/时长/静音头尾）
// 用法: node docs/shots/p10-r1/analyze-sfx.mjs [dir]
// 输出: docs/shots/p10-r1/sfx-analysis.md + sfx-analysis.json
import { spawnSync } from "node:child_process";
import { readdirSync, writeFileSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] ?? join(here, "../../..", "local/public/cdn/moodboard-toon-vibrant"));
const SR = 22050;

function decode(p) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", p, "-f", "f32le", "-ac", "1", "-ar", String(SR), "-"], { maxBuffer: 256 * 1024 * 1024 });
  const buf = r.stdout;
  const n = Math.floor(buf.length / 4);
  return Float32Array.from({ length: n }, (_, i) => buf.readFloatLE(i * 4));
}

// 基-2 FFT（就地，幅度谱）
function magSpectrum(x) {
  const n = 1 << Math.floor(Math.log2(x.length));
  const re = Float64Array.from(x.slice(0, n)), im = new Float64Array(n);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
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
  const m = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) m[i] = Math.hypot(re[i], im[i]);
  return m;
}

function analyze(samples) {
  const n = samples.length;
  let peak = 0, sum2 = 0;
  for (const v of samples) { const a = Math.abs(v); if (a > peak) peak = a; sum2 += v * v; }
  const rms = Math.sqrt(sum2 / n);
  // 谱质心：4 个重叠帧平均
  let cNum = 0, cDen = 0;
  const frames = 4;
  for (let f = 0; f < frames; f++) {
    const start = Math.floor((n * f) / frames);
    const m = magSpectrum(samples.slice(start, start + Math.min(8192, n - start)));
    for (let i = 1; i < m.length; i++) {
      const fr = (i * SR) / (m.length * 2);
      cNum += fr * m[i]; cDen += m[i];
    }
  }
  const centroid = cDen > 0 ? cNum / cDen : 0;
  // 起音/衰减：到峰值 10% 的时间 & 从峰值降到 -40dB 的时间
  let pi = 0;
  for (let i = 0; i < n; i++) if (Math.abs(samples[i]) === peak) { pi = i; break; }
  const thr10 = peak * 0.1, thr40 = peak * 0.01;
  let atk = pi;
  while (atk > 0 && Math.abs(samples[atk]) < thr10) atk--;
  let dec = pi;
  while (dec < n - 1 && Math.abs(samples[dec]) > thr40) dec++;
  return {
    peakDb: +(20 * Math.log10(peak || 1e-9)).toFixed(1),
    rmsDb: +(20 * Math.log10(rms || 1e-9)).toFixed(1),
    crestDb: +(20 * Math.log10(peak / (rms || 1e-9))).toFixed(1),
    centroidHz: Math.round(centroid),
    attackMs: Math.round((pi - atk) / SR * 1000),
    decayMs: Math.round((dec - atk) / SR * 1000),
    durS: +(n / SR).toFixed(2),
  };
}

const files = readdirSync(dir).filter((f) => f.endsWith(".mp3")).sort();
const rows = [];
for (const f of files) {
  const p = join(dir, f);
  const a = analyze(decode(p));
  rows.push({ name: f.replace(/^sfx-/, "").replace(/\.mp3$/, ""), kb: +(statSync(p).size / 1024).toFixed(0), ...a });
}
rows.sort((a, b) => b.rmsDb - a.rmsDb);

const md = [
  "# P10-R1 现状：32 个 SFX 响度/质感分析",
  "",
  `分析时间：${new Date().toISOString()}  |  源目录：${dir.replace(/\\/g, "/")}  |  解码：ffmpeg→f32le mono 22050Hz，Node 自算`,
  "",
  "| clip 名 | 时长 s | 峰值 dBFS | RMS dBFS | Crest dB | 谱质心 Hz | 起音 ms | 衰减 ms | KB |",
  "|---|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.name} | ${r.durS} | ${r.peakDb} | ${r.rmsDb} | ${r.crestDb} | ${r.centroidHz} | ${r.attackMs} | ${r.decayMs} | ${r.kb} |`),
  "",
  `RMS 跨度：${rows[rows.length - 1].rmsDb} ~ ${rows[0].rmsDb} dB（${(rows[0].rmsDb - rows[rows.length - 1].rmsDb).toFixed(1)} dB 级差）`,
  "",
].join("\n");

writeFileSync(join(here, "sfx-analysis.md"), md);
writeFileSync(join(here, "sfx-analysis.json"), JSON.stringify(rows, null, 2));
console.log(md);
