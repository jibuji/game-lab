// h01 作为逐样本白噪声源的品质自检（改 makeImpulseResponse 之前先验一遍）
function h01(a, b) {
  let x = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
const SR = 44100, N = SR * 2;
const w = [];
for (let i = 0; i < N; i++) w.push(h01(Math.round((i / SR) * 48000), 1301) * 2 - 1);
const mean = w.reduce((a, b) => a + b, 0) / N;
const sd = Math.sqrt(w.reduce((a, b) => a + b * b, 0) / N);
console.log("N=%d  mean=%+.5f (sd of mean=%.5f)  sd=%.5f  min=%+.4f max=%+.4f",
  N, mean, 1 / Math.sqrt(N), sd, Math.min(...w), Math.max(...w));
// 直方图（16 桶）
const hist = new Array(16).fill(0);
for (const v of w) hist[Math.min(15, Math.max(0, Math.floor((v + 1) / 2 * 16)))]++;
console.log("hist16:", hist.map((c) => (c / N * 100).toFixed(2)).join(" "), "(理想 6.25)");
// 自相关
const m = mean;
let e0 = 0; for (const v of w) e0 += (v - m) ** 2;
const ac = [];
for (let L = 1; L <= 5; L++) { let s = 0; for (let i = 0; i < N - L; i++) s += (w[i] - m) * (w[i + L] - m); ac.push(s / e0); }
console.log("autocorr lag1..5:", ac.map((v) => v.toFixed(4)).join(" "), "(白噪声期望 0)");
// 一阶低通（IR 里那步 lp += 0.32*(x-lp)）之后的谱形：应当比白噪声更暗、单调
let lp = 0; const y = new Float64Array(N);
for (let i = 0; i < N; i++) { lp += 0.32 * (w[i] - lp); y[i] = lp; }
const bands = [[0, 200], [200, 1000], [1000, 4000], [4000, 8000], [8000, 16000], [16000, 22050]];
console.log("一阶低通后各频带 RMS dB（相对全带）:");
for (const [lo, hi] of bands) {
  let s = 0, c = 0;
  for (let i = 0; i < N; i++) { const f = i * SR / N; if (f >= lo && f < hi) { s += y[i] * y[i]; c++; } }
  console.log("  %6d-%-6d Hz : %7.2f dB", lo, hi, 10 * Math.log10(s / (N * 0.11)));
}
// 同种子重复性
const w2 = []; for (let i = 0; i < 1000; i++) w2.push(h01(Math.round((i / SR) * 48000), 1301) * 2 - 1);
let diff = 0; for (let i = 0; i < 1000; i++) diff += Math.abs(w[i] - w2[i]);
console.log("同种子两次生成 max 差 =", diff);
// 不同通道种子不相关
let s2 = 0; for (let i = 0; i < N; i++) s2 += w[i] * (h01(Math.round((i / SR) * 48000), 1302) * 2 - 1);
let e2 = 0; for (let i = 0; i < N; i++) { const v = h01(Math.round((i / SR) * 48000), 1302) * 2 - 1; e2 += v * v; }
console.log("ch0/ch1 corr =", (s2 / Math.sqrt(e0 * e2)).toFixed(4));
