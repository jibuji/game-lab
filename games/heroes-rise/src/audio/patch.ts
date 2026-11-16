// Patch builder L1 (994-1136) — THE primitive API the 139 recipes call:
// osc/fm/noise/ring/scatter/filt/gain/drive/pan/lfo/ramp/echo/sub/env/finish,
// with pitch multiplier pm, dur scaling, the Ur frequency clamp and the It
// midi-note helper. Noise loudness compensation per color/filter is AS
// (872-883) over the per-color bandwidth integral Km (867-870).
import { Ud, Nc, ru } from "./kit";
import type { RS, NoiseColor } from "./kit";

export const It = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
export const Ur = (hz: number): number => (hz < 16 ? 16 : hz > 19e3 ? 19e3 : hz);

function Km(color: NoiseColor, lo: number, hi: number): number {
  const a = Math.max(Ud, Math.min(Nc, lo));
  const b = Math.max(a * 1.01, Math.min(Nc, hi));
  if (color === "white") return (b - a) / (Nc - Ud);
  if (color === "pink") return Math.log(b / a) / Math.log(Nc / Ud);
  return (Math.atan(b / ru) - Math.atan(a / ru)) / (Math.atan(Nc / ru) - Math.atan(Ud / ru));
}

// AS (872-883): per-type bandwidth loudness correction, capped at 8.
export function AS(color: NoiseColor, flt: string | undefined, fc: number, q: number): number {
  let band = 1;
  if (flt === "lowpass") band = Km(color, Ud, fc * 1.1);
  else if (flt === "highpass") band = Km(color, fc / 1.1, Nc);
  else if (flt === "bandpass") {
    const w = Math.sqrt(1 + 1 / (4 * q * q));
    const h = 1 / (2 * q);
    band = Km(color, fc * (w - h), fc * (w + h)) * 1.57;
  }
  return Math.min(8, 1 / Math.sqrt(Math.max(0.0156, Math.min(1, band))));
}

export interface EnvOpts {
  g?: number;
  a?: number;
  h?: number;
  d: number;
  lin?: boolean;
}

export interface OscOpts extends EnvOpts {
  w?: string;
  f: number;
  f1?: number;
  ft?: number;
  det?: number;
  to?: AudioNode;
  t?: number;
  vib?: number;
  vr?: number;
  vd?: number;
}

export interface FmOpts extends OscOpts {
  ratio: number;
  idx: number;
  idx1?: number;
  idt?: number;
}

export interface NoiseOpts extends EnvOpts {
  k?: NoiseColor;
  rate?: number;
  flt?: BiquadFilterType;
  fc?: number;
  fc1?: number;
  fct?: number;
  q?: number;
  to?: AudioNode;
  t?: number;
}

export interface RingOpts extends EnvOpts {
  t?: number;
  to?: AudioNode;
}

export interface RecipeVariant {
  label: string;
  v: number;
}

export interface Recipe {
  fn: (p: L1, v: number) => void;
  label: string;
  cat: string;
  bus: "sfx" | "ui";
  loud: number;
  rev: number;
  gap: number;
  poly: number;
  prio: number;
  jitter: number;
  len: number;
  range: number;
  group?: string;
  variants?: RecipeVariant[] | null;
}

// At (1138): recipe wrapper with the shared defaults.
export function At(cat: string, label: string, fn: (p: L1, v: number) => void, over: Partial<Recipe> = {}): Recipe {
  return {
    fn,
    label,
    cat,
    bus: "sfx",
    loud: -20,
    rev: 0.12,
    gap: 0.045,
    poly: 3,
    prio: 1,
    jitter: 0.03,
    len: 0.6,
    range: 26,
    ...over,
  };
}

export class L1 {
  ctx: BaseAudioContext;
  kit: RS;
  out: AudioNode;
  t0: number;
  end: number;
  pm = 1;
  dur = 1;
  tail = 0;

  constructor(kit: RS, out: AudioNode, t0: number) {
    this.kit = kit;
    this.ctx = kit.ctx;
    this.out = out;
    this.t0 = t0;
    this.end = t0;
  }

  rnd(): number {
    return this.kit.rnd();
  }

  rr(a: number, b: number): number {
    return a + (b - a) * this.kit.rnd();
  }

  // env (1011): attack/hold/decay; the default decay is a setTargetAtTime
  // d/5 exponential tail cut at the 0.674% point plus an 8 ms fade.
  env(param: AudioParam, e: EnvOpts, s: number): number {
    const g = e.g ?? 1;
    const a = Math.max(0.001, e.a ?? 0.002);
    const h = e.h !== undefined && e.h > 0 ? e.h : 0;
    const d = Math.max(0.004, e.d);
    param.setValueAtTime(0, s);
    param.linearRampToValueAtTime(g, s + a);
    const holdEnd = s + a + h;
    if (h > 0) param.setValueAtTime(g, holdEnd);
    if (e.lin) {
      param.linearRampToValueAtTime(0, holdEnd + d);
      return holdEnd + d;
    }
    param.setTargetAtTime(0, holdEnd, d / 5);
    param.setValueAtTime(g * 0.00674, holdEnd + d);
    param.linearRampToValueAtTime(0, holdEnd + d + 0.008);
    return holdEnd + d + 0.008;
  }

  setWave(osc: OscillatorNode, w: string | undefined): void {
    if (!w || w === "sine") return;
    if (w === "square" || w === "sawtooth" || w === "triangle") osc.type = w;
    else osc.setPeriodicWave(this.kit.wave(w));
  }

  total(e: EnvOpts): number {
    return Math.max(0.001, e.a ?? 0.002) + (e.h ?? 0) + e.d;
  }

  osc(t: OscOpts): OscillatorNode {
    const ctx = this.ctx;
    const s = this.t0 + (t.t ?? 0);
    const osc = ctx.createOscillator();
    this.setWave(osc, t.w);
    osc.frequency.setValueAtTime(Ur(t.f * this.pm), s);
    if (t.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(Ur(t.f1 * this.pm), s + (t.ft ?? this.total(t)));
    if (t.det) osc.detune.setValueAtTime(t.det, s);
    const gain = ctx.createGain();
    const stop = this.env(gain.gain, t, s) + 0.005;
    if (t.vib) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = t.vr ?? 5.5;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, s + (t.vd ?? 0.12));
      depth.gain.linearRampToValueAtTime(t.vib, s + (t.vd ?? 0.12) + 0.15);
      lfo.connect(depth);
      depth.connect(osc.detune);
      lfo.start(s);
      lfo.stop(stop);
    }
    osc.connect(gain);
    gain.connect(t.to ?? this.out);
    osc.start(s);
    osc.stop(stop);
    if (stop > this.end) this.end = stop;
    return osc;
  }

  fm(t: FmOpts): OscillatorNode {
    const ctx = this.ctx;
    const s = this.t0 + (t.t ?? 0);
    const carrier = this.osc(t);
    const dur = this.total(t);
    const base = Ur(t.f * this.pm);
    const mod = ctx.createOscillator();
    mod.frequency.setValueAtTime(Ur(base * t.ratio), s);
    if (t.f1 !== undefined) mod.frequency.exponentialRampToValueAtTime(Ur(t.f1 * this.pm * t.ratio), s + (t.ft ?? dur));
    const depth = ctx.createGain();
    const modHz = base * t.ratio;
    depth.gain.setValueAtTime(Math.max(0.01, t.idx * modHz), s);
    if (t.idx1 !== undefined) depth.gain.exponentialRampToValueAtTime(Math.max(0.01, t.idx1 * modHz), s + (t.idt ?? dur));
    mod.connect(depth);
    depth.connect(carrier.frequency);
    mod.start(s);
    mod.stop(s + dur + 0.02);
    return carrier;
  }

  noise(t: NoiseOpts): AudioBufferSourceNode {
    const ctx = this.ctx;
    const s = this.t0 + (t.t ?? 0);
    const buf = this.kit.noise(t.k ?? "white");
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    if (t.rate) src.playbackRate.value = t.rate;
    const gain = ctx.createGain();
    const color = t.k ?? "white";
    const fc = t.fc ?? 1e3;
    const fcMid = t.fc1 !== undefined ? Math.sqrt(fc * t.fc1) : fc;
    const comp = AS(color, t.flt, fcMid, t.q ?? 0.8);
    const stop = this.env(gain.gain, { ...t, g: (t.g ?? 1) * comp }, s) + 0.005;
    if (t.flt) {
      const flt = ctx.createBiquadFilter();
      flt.type = t.flt;
      flt.Q.value = t.q ?? 0.8;
      flt.frequency.setValueAtTime(Ur(fc * this.pm), s);
      if (t.fc1 !== undefined) flt.frequency.exponentialRampToValueAtTime(Ur(t.fc1 * this.pm), s + (t.fct ?? this.total(t)));
      src.connect(flt);
      flt.connect(gain);
    } else src.connect(gain);
    gain.connect(t.to ?? this.out);
    src.start(s, this.kit.rnd() * (buf.duration - 0.3));
    src.stop(stop);
    if (stop > this.end) this.end = stop;
    return src;
  }

  ring(base: number, ratios: number[], s: RingOpts): void {
    const g = s.g ?? 1;
    for (let i = 0; i < ratios.length; i++) {
      this.osc({
        ...s,
        f: base * ratios[i],
        d: s.d / (1 + i * 0.45),
        g: g / (1 + i * 0.7),
      });
    }
  }

  scatter(count: number, t0: number, spread: number, fn: (t: number, i: number) => void): void {
    for (let i = 0; i < count; i++) fn(t0 + this.kit.rnd() * spread, i);
  }

  filt(type: BiquadFilterType, freq: number, q = 0.8, dest?: AudioNode): BiquadFilterNode {
    const node = this.ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = Ur(freq * this.pm);
    node.Q.value = q;
    node.connect(dest ?? this.out);
    return node;
  }

  gain(v: number, dest?: AudioNode): GainNode {
    const node = this.ctx.createGain();
    node.gain.value = v;
    node.connect(dest ?? this.out);
    return node;
  }

  drive(amount: number, dest?: AudioNode): WaveShaperNode {
    const node = this.ctx.createWaveShaper();
    node.curve = this.kit.curve(amount);
    node.connect(dest ?? this.out);
    return node;
  }

  pan(v: number, dest?: AudioNode): AudioNode {
    if (!this.kit.canPan) return this.gain(1, dest);
    const node = this.ctx.createStereoPanner();
    node.pan.value = v;
    node.connect(dest ?? this.out);
    return node;
  }

  ramp(param: AudioParam, pairs: [number, number][], exp = true): void {
    for (let i = 0; i < pairs.length; i++) {
      const at = this.t0 + pairs[i][0];
      const v = pairs[i][1];
      if (i === 0) param.setValueAtTime(v, at);
      else if (exp && v > 0 && pairs[i - 1][1] > 0) param.exponentialRampToValueAtTime(v, at);
      else param.linearRampToValueAtTime(v, at);
    }
  }

  lfo(dest: AudioParam, freq: number, depth: number, at: number, dur: number, f1?: number): void {
    const ctx = this.ctx;
    const s = this.t0 + at;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(freq, s);
    if (f1 !== undefined) osc.frequency.linearRampToValueAtTime(f1, s + dur);
    const gain = ctx.createGain();
    gain.gain.value = depth;
    osc.connect(gain);
    gain.connect(dest);
    osc.start(s);
    osc.stop(s + dur + 0.05);
  }

  echo(delay: number, fb: number, mix: number, tail: number, dest?: AudioNode): GainNode {
    const ctx = this.ctx;
    const send = ctx.createGain();
    const dl = ctx.createDelay(Math.max(0.05, delay * 1.5));
    dl.delayTime.value = delay;
    const loop = ctx.createGain();
    loop.gain.value = fb;
    const wet = ctx.createGain();
    wet.gain.value = mix;
    send.connect(dest ?? this.out);
    send.connect(dl);
    dl.connect(loop);
    loop.connect(dl);
    dl.connect(wet);
    wet.connect(dest ?? this.out);
    if (tail > this.tail) this.tail = tail;
    return send;
  }

  sub(mix: number, fn: (p: L1) => void): void {
    const p = new L1(this.kit, this.gain(mix), this.t0);
    p.pm = this.pm;
    p.dur = this.dur;
    fn(p);
    p.finish();
    if (p.end > this.end) this.end = p.end;
  }

  finish(): void {
    this.end += this.tail;
    this.tail = 0;
  }
}
