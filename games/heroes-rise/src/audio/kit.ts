// Shared DSP assets (RS 884-993): deterministic PRNG (imul-based, seed
// 5370206, reseedable), cached noise buffers (white/pink/brown via the exact
// per-color LCG seeds + Paul Kellet pink filter + leaky brown integrator,
// 2.5 s, RMS-normalized to ES=.5, 20 ms loop crossfade), tanh WaveShaper
// curves (1024 points, cached per 0.1 amount step), 40-partial PeriodicWaves
// (softsaw/softsq/glass/reed/string + the default bell-ish shape), and the
// 2-channel reverb impulse (2.4 s, early taps L/R verbatim).
export const ES = 0.5;
export const Ud = 20;
export const Nc = 2e4;
export const ru = 140;

export type NoiseColor = "white" | "pink" | "brown";

export class RS {
  ctx: BaseAudioContext;
  canPan: boolean;
  noises = new Map<string, AudioBuffer>();
  curves = new Map<number, Float32Array<ArrayBuffer>>();
  waves = new Map<string, PeriodicWave>();
  seed: number;

  constructor(ctx: BaseAudioContext, seed = 5370206) {
    this.ctx = ctx;
    this.seed = seed >>> 0;
    this.canPan = typeof ctx.createStereoPanner === "function";
  }

  rnd(): number {
    this.seed = (this.seed + 1831565813) >>> 0;
    let t = this.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  reseed(u32: number): void {
    this.seed = u32 >>> 0;
  }

  noise(color: NoiseColor): AudioBuffer {
    let buf = this.noises.get(color);
    if (buf) return buf;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 2.5);
    buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let lcg = color === "white" ? 19088743 : color === "pink" ? 38177486 : 20281789;
    const next = (): number => ((lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0), lcg / 2147483648 - 1);
    if (color === "white") {
      for (let i = 0; i < len; i++) data[i] = next();
    } else if (color === "pink") {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = next();
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.16;
        b6 = w * 0.115926;
      }
    } else {
      let last = 0, out = 0, prev = 0;
      for (let i = 0; i < len; i++) {
        last = (last + 0.02 * next()) / 1.02;
        out = 0.996 * (out + last - prev);
        prev = last;
        data[i] = out;
      }
    }
    const fade = Math.floor(sr * 0.02);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      data[i] = data[i] * k + data[len - fade + i] * (1 - k);
    }
    let sum = 0;
    for (let i = 0; i < len; i++) sum += data[i] * data[i];
    const norm = ES / Math.sqrt(sum / len);
    for (let i = 0; i < len; i++) data[i] *= norm;
    this.noises.set(color, buf);
    return buf;
  }

  curve(amount: number): Float32Array<ArrayBuffer> {
    const key = Math.round(amount * 10);
    let cached = this.curves.get(key);
    if (cached) return cached;
    const n = 1024;
    cached = new Float32Array(n);
    const k = Math.max(0.1, key / 10);
    const top = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = ((i / (n - 1)) * 2 - 1);
      cached[i] = Math.tanh(k * x) / top;
    }
    this.curves.set(key, cached);
    return cached;
  }

  wave(shape: string): PeriodicWave {
    let cached = this.waves.get(shape);
    if (cached) return cached;
    const partials = 40;
    const real = new Float32Array(partials + 1);
    const imag = new Float32Array(partials + 1);
    const glass = [0, 1, 0.3, 0.09, 0.04, 0.015];
    const reed = [0, 1, 0.12, 0.55, 0.08, 0.3, 0.05, 0.14, 0.03, 0.06];
    for (let l = 1; l <= partials; l++) {
      if (shape === "softsaw") imag[l] = (l % 2 ? 1 : -1) / Math.pow(l, 1.45);
      else if (shape === "softsq") imag[l] = l % 2 ? 1 / Math.pow(l, 1.35) : 0;
      else if (shape === "glass") imag[l] = glass[l] ?? 0;
      else if (shape === "reed") imag[l] = reed[l] ?? 0;
      else if (shape === "string") imag[l] = Math.sin(l * Math.PI * 0.13) / Math.pow(l, 1.2);
      else imag[l] = (Math.sin(l * Math.PI * 0.29) / Math.pow(l, 0.85)) * (l % 2 ? 1 : 0.5);
    }
    cached = this.ctx.createPeriodicWave(real, imag);
    this.waves.set(shape, cached);
    return cached;
  }

  impulse(dur: number, decay: number): AudioBuffer {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * dur);
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lcg = ch === 0 ? 165902235 : 133474241;
      const next = (): number => ((lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0), lcg / 2147483648 - 1);
      let leak = 0;
      const pre = Math.floor(sr * 0.012);
      for (let i = pre; i < len; i++) {
        const t = i / sr;
        const g = 0.55 - 0.42 * Math.min(1, t / (dur * 0.7));
        leak += (next() - leak) * g;
        const fadeIn = Math.min(1, (i - pre) / (sr * 0.02));
        data[i] = leak * Math.exp((-6.91 * t) / decay) * fadeIn;
      }
      (ch === 0 ? [0.011, 0.019, 0.027, 0.041, 0.057] : [0.013, 0.021, 0.031, 0.037, 0.061]).forEach((tap, i) => {
        data[Math.floor(tap * sr)] += (i % 2 ? -0.5 : 0.6) / (1 + i * 0.5);
      });
      let sum = 0;
      for (let i = 0; i < len; i++) sum += data[i] * data[i];
      const norm = 1 / Math.sqrt(sum || 1);
      for (let i = 0; i < len; i++) data[i] *= norm;
    }
    return buf;
  }
}
