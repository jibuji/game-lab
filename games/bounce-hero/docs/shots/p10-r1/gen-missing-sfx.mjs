// P10-R1: 生成 game.js 引用但 cdn 缺失的两个命中音（合成 PCM → ffmpeg mp3）
// 产物: local/public/cdn/moodboard-toon-vibrant/sfx-ball-hit-block-thwack.mp3
//       local/public/cdn/moodboard-toon-vibrant/sfx-crit-hit-smack.mp3
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../../..", "local/public/cdn/moodboard-toon-vibrant");
const SR = 44100;

function synth(spec) {
  const len = Math.floor(SR * spec.dur);
  const d = new Float32Array(len);
  let ph = 0;
  // body：指数下滑音高的正弦（打击“肉感”）
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const f = spec.bodyEnd + (spec.bodyHz - spec.bodyEnd) * Math.exp(-t / spec.bodyDur);
    ph += (2 * Math.PI * f) / SR;
    d[i] += Math.sin(ph) * Math.exp(-t / (spec.bodyDur * 1.35)) * 0.8 * spec.bodyAmt;
  }
  // 二次 body（轻共鸣）
  let ph2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    ph2 += (2 * Math.PI * spec.body2) / SR;
    d[i] += Math.sin(ph2) * Math.exp(-t / (spec.body2Dur)) * 0.28 * spec.bodyAmt;
  }
  // 噪声瞬态（“啪”）
  let lp = 0;
  const nLen = Math.floor(SR * spec.noiseDur);
  for (let i = 0; i < nLen && i < len; i++) {
    const t = i / SR;
    const w = Math.random() * 2 - 1;
    lp += spec.noiseHp * (w - lp);
    d[i] += lp * Math.exp(-t / (spec.noiseDur * 0.32)) * spec.noiseAmt;
  }
  // 高频 click
  const cLen = Math.floor(SR * 0.006);
  for (let i = 0; i < cLen && i < len; i++) d[i] += spec.click * (Math.random() * 2 - 1) * (1 - i / cLen);
  // 尾部淡出 + 归一到 -1 dBFS
  let peak = 0;
  for (const v of d) peak = Math.max(peak, Math.abs(v));
  const g = Math.pow(10, -1 / 20) / (peak || 1);
  const fade = Math.floor(SR * 0.008);
  for (let i = 0; i < len; i++) {
    let v = d[i] * g;
    if (i > len - fade) v *= (len - i) / fade;
    d[i] = v;
  }
  return d;
}

function writeWav(path, d) {
  const buf = Buffer.alloc(44 + d.length * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + d.length * 2, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(d.length * 2, 40);
  for (let i = 0; i < d.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, d[i])) * 32767), 44 + i * 2);
  writeFileSync(path, buf);
}

const SPECS = {
  "sfx-ball-hit-block-thwack": {
    // 击中方块：干、脆、中低频厚一点
    dur: 0.18, bodyHz: 260, bodyEnd: 110, bodyDur: 0.05, bodyAmt: 1,
    body2: 180, body2Dur: 0.05, noiseDur: 0.05, noiseHp: 0.32, noiseAmt: 1.0, click: 0.45,
  },
  "sfx-crit-hit-smack": {
    // 暴击：更重、更长、带一点爆炸尾巴
    dur: 0.26, bodyHz: 170, bodyEnd: 58, bodyDur: 0.1, bodyAmt: 1.15,
    body2: 90, body2Dur: 0.12, noiseDur: 0.085, noiseHp: 0.5, noiseAmt: 1.35, click: 0.85,
  },
};

mkdirSync(outDir, { recursive: true });
for (const [name, spec] of Object.entries(SPECS)) {
  const wav = join(here, name + ".wav");
  const mp3 = join(outDir, name + ".mp3");
  writeWav(wav, synth(spec));
  const r = spawnSync("ffmpeg", ["-hide_banner", "-y", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "160k", mp3], { encoding: "utf8" });
  console.log(name, r.status === 0 ? "OK" : "FAIL", r.stderr?.slice(-200));
}
