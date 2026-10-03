/**
 * SYNTH — the audio engine's substrate. Oscillator + noise + filter + envelope,
 * and nothing else.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Why this file exists in this shape
 *
 * No audio file ships in this repo, and it never will: a sample is a binary we
 * cannot diff, cannot tune, and cannot regenerate. Everything below is
 * synthesis, which means every sound in the game is a *decision* recorded in
 * source — the envelope is readable, the filter sweep is readable, and changing
 * "the crit feels too thin" is a one-character edit rather than a re-record.
 *
 * The graph is deliberately shallow:
 *
 *     voice ──▶ bus(sfx|music|ui) ──▶ tone ──▶ softClip ──▶ limiter ──▶ out
 *
 * `tone` is the anti-fatigue stage (a high shelf, plus a gentle low-pass), the
 * limiter is what makes 40 towers firing at once a mix instead of a click, and
 * the buses exist so a big moment can duck the small stuff without touching it.
 *
 * It is written against `BaseAudioContext` so the identical code path renders
 * live playback (AudioContext) and headless verification (OfflineAudioContext).
 * A verifier that re-implements the synth is verifying itself.
 */

import { Rng } from '../core/rng';

/* ------------------------------------------------------------------ *
 * Buses
 * ------------------------------------------------------------------ */

export type Bus = 'sfx' | 'music' | 'ui';

/**
 * Mix levels, as LINEAR gains. These are the numbers that decide whether the
 * game sounds expensive or cheap, so they live in one place and are named for
 * what they are for rather than what they measure:
 *
 *  - `MASTER` is deliberately low. StS's audio sits *under* the game. A mix at
 *    unity is a mix the player notices.
 *  - `SFX` is well under `UI`: card and board transients repeat dozens of times
 *    a minute, and hovering a menu is a continuous stream of them.
 *  - `MUSIC` exists as a bus even though this track ships no loop, because the
 *    wiring contract is: one bus per source class, gain-controlled, never
 *    per-voice volume juggling.
 */
export const MIX = {
  /**
   * Deliberately low, and this is the number `tools/audioscan.mjs` pins.
   *
   * StS's audio sits *under* the game. A single card draw peaking above
   * -10 dBFS is a mix the player notices and then stops hearing, which is the
   * fatigue the thirty-second horizon is about. It was at 0.42 while
   * `softCurve` was quietly adding 7 dB on top; with that fixed it is 0.19.
   */
  MASTER: 0.19,
  SFX: 0.62,
  UI: 0.5,
  MUSIC: 0.46,
  /** Ceiling on simultaneously sounding voices. Beyond this the oldest goes. */
  MAX_VOICES: 26,
} as const;

/* ------------------------------------------------------------------ *
 * Envelopes
 * ------------------------------------------------------------------ */

/**
 * A four-stage envelope. Times are seconds, levels linear.
 *
 * `s` is a sustain *ratio* of the peak rather than an absolute level, so a
 * recipe can double its gain without restating the shape.
 */
export interface Envelope {
  /** Attack. The shortest value here is 1.5ms: a click is an attack of zero. */
  a: number;
  /** Decay from peak to sustain. */
  d: number;
  /** Sustain ratio, 0..1. */
  s: number;
  /** Release from sustain to silence. */
  r: number;
  /** Peak linear gain. */
  peak: number;
}

/** Named shapes, so a voice table reads as intent rather than as arithmetic. */
export const ENV = {
  /** Blunt. Cards, taps, anything the player caused. */
  hit: (peak: number): Envelope => ({ a: 0.0015, d: 0.035, s: 0, r: 0.05, peak }),
  /** Body then air. Impacts that need weight without a long tail. */
  thud: (peak: number): Envelope => ({ a: 0.004, d: 0.09, s: 0.08, r: 0.12, peak }),
  /** Fast attack, long tail. Anything with a resonant body. */
  ring: (peak: number): Envelope => ({ a: 0.006, d: 0.16, s: 0.28, r: 0.34, peak }),
  /** Sustained, bowed in. Horns, drones, boss phases. */
  swell: (peak: number): Envelope => ({ a: 0.22, d: 0.3, s: 0.72, r: 0.5, peak }),
  /** Two-stage. Stings with a hit under a held chord. */
  sting: (peak: number): Envelope => ({ a: 0.008, d: 0.12, s: 0.6, r: 0.7, peak }),
} as const;

/* ------------------------------------------------------------------ *
 * Synth
 * ------------------------------------------------------------------ */

export interface SynthOptions {
  /** Live or offline. Both are `BaseAudioContext`. */
  ctx: BaseAudioContext;
  /** Where the master chain lands. `ctx.destination` when playing. */
  out: AudioNode;
}

export class Synth {
  readonly ctx: BaseAudioContext;
  readonly out: AudioNode;

  /** Pre-limiter gain. Everything audible passes through here. */
  readonly master: GainNode;
  /** WaveShaper that rounds peaks instead of clipping them. */
  readonly softClip: WaveShaperNode;
  /** DynamicsCompressor used purely as a brickwall. */
  readonly limiter: DynamicsCompressorNode;

  private readonly busNodes = new Map<Bus, GainNode>();
  /** Anti-harshness. One high shelf and one low-pass, in parallel. */
  private readonly sfxTone: BiquadFilterNode;
  private readonly sfxLowpass: BiquadFilterNode;

  /** Live voices, newest last. Bounded by MIX.MAX_VOICES. */
  private live: { end: number; kill: () => void }[] = [];
  /** ctx.currentTime of the last scheduled duck, so they stack sanely. */
  private duckUntil = 0;

  /**
   * Reduced-motion mode for the audio layer.
   *
   * "Motion" in audio is pitch glide and pan sweep — the swoop. Under
   * `prefers-reduced-motion` both are held constant, which leaves the timbral
   * identity of every voice intact and removes the one thing that reads as a
   * moving object. Set once by the engine; never flipped mid-voice.
   */
  still = false;

  constructor(opts: SynthOptions) {
    this.ctx = opts.ctx;
    this.out = opts.out;

    this.master = this.ctx.createGain();
    this.master.gain.value = MIX.MASTER;

    // tanh-ish. A soft knee on transients is the difference between "loud" and
    // "clipped", and clipping is the single fastest way to make a game feel
    // like it was made on a laptop speaker in 2009.
    this.softClip = this.ctx.createWaveShaper();
    this.softClip.curve = softCurve(2.2);
    this.softClip.oversample = '4x';

    this.limiter = this.ctx.createDynamicsCompressor();
    /* Not a brickwall, and it is not pretending to be one: measured in this
       browser, these settings only take 0.9 to 0.815. It is here to take the
       edge off a dense moment so the soft clipper bends rather than bites.
       The actual no-clip guarantee is `softCurve`'s 1/k ceiling. */
    this.limiter.threshold.value = -10;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.18;

    this.sfxTone = this.ctx.createBiquadFilter();
    this.sfxTone.type = 'highshelf';
    this.sfxTone.frequency.value = 7200;
    this.sfxTone.gain.value = -4.5;

    this.sfxLowpass = this.ctx.createBiquadFilter();
    this.sfxLowpass.type = 'lowpass';
    this.sfxLowpass.frequency.value = 15000;
    this.sfxLowpass.Q.value = 0.4;

    for (const b of ['sfx', 'ui', 'music'] as const) {
      const g = this.ctx.createGain();
      g.gain.value = b === 'music' ? MIX.MUSIC : b === 'ui' ? MIX.UI : MIX.SFX;
      g.connect(this.master);
      this.busNodes.set(b, g);
    }
    // Only the game-world bus gets the tone stage. UI ticks are the one thing
    // that should stay crisp — they are the player's confirmation that the
    // game heard them.
    this.busNodes.get('sfx')!.connect(this.sfxTone);
    this.sfxTone.connect(this.sfxLowpass);
    this.sfxLowpass.connect(this.master);

    this.master.connect(this.softClip);
    this.softClip.connect(this.limiter);
    this.limiter.connect(this.out);
  }

  bus(name: Bus): AudioNode {
    return this.busNodes.get(name)!;
  }

  /** Master level, 0..1. Mute is a separate flag so the slider keeps its value. */
  setMaster(level: number): void {
    this.master.gain.setTargetAtTime(clamp01(level) * MIX.MASTER, this.ctx.currentTime, 0.02);
  }

  setBus(name: Bus, level: number): void {
    const base = name === 'music' ? MIX.MUSIC : name === 'ui' ? MIX.UI : MIX.SFX;
    const node = this.busNodes.get(name)!;
    node.gain.setTargetAtTime(clamp01(level) * base, this.ctx.currentTime, 0.02);
  }

  /** Current linear gain of a bus — read by the settings screen and the scan. */
  busGain(name: Bus): number {
    return this.busNodes.get(name)!.gain.value;
  }

  /**
   * Pull the game world down under a big moment, then bring it back.
   *
   * This is the mix rule, not a voice. A boss phase that plays *over* the same
   * level as a card tap is not bigger; it is just louder in a different place.
   * Ducking is what makes the sting read as an event.
   */
  duck(now: number, ms: number, depth = 0.55): void {
    const g = this.busNodes.get('sfx')!.gain;
    const floor = MIX.SFX * (1 - clamp01(depth));
    const back = Math.max(now, this.duckUntil);
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(floor, now + 0.06);
    g.setValueAtTime(floor, back + ms / 1000);
    g.linearRampToValueAtTime(MIX.SFX, back + ms / 1000 + 0.28);
    this.duckUntil = back + ms / 1000 + 0.28;
  }

  /**
   * Register a voice with the engine's budget.
   *
   * Forty towers firing on the same frame is not forty sounds, it is one
   * sound forty times, and the sum clips. The budget caps concurrent voices and
   * drops the oldest rather than stealing a note that is mid-attack — a stolen
   * attack is a click.
   */
  private claim(end: number, kill: () => void): void {
    this.live.push({ end, kill });
    while (this.live.length > MIX.MAX_VOICES) {
      const oldest = this.live.shift();
      oldest?.kill();
    }
  }

  /** Retire finished voices. Called once per frame by the engine. */
  sweep(now: number): void {
    if (this.live.length === 0) return;
    this.live = this.live.filter((v) => v.end > now);
  }

  get liveVoices(): number {
    return this.live.length;
  }

  /**
   * Open a voice. `when` is an absolute context time; `rng` is the jitter
   * source, and it is passed in rather than pulled from a global so the
   * headless scan of a voice is bit-identical between runs.
   */
  voice(bus: Bus, when: number, rng: Rng): Voice {
    return new Voice(this, bus, when, rng, (end, kill) => this.claim(end, kill));
  }
}

/* ------------------------------------------------------------------ *
 * Voice
 * ------------------------------------------------------------------ */

/** A single scheduled sound. Every generator returns nodes wired to be played. */
export class Voice {
  /** The synth this voice belongs to. */
  readonly s: Synth;
  /** Which bus it rides. */
  readonly bus: Bus;
  /** Absolute context time the voice starts at. */
  readonly t0: number;
  /** Deterministic jitter source. */
  readonly rng: Rng;

  /** Parallel reverb sends, opened by `room()`. */
  private readonly sends: { input: GainNode; conv: ConvolverNode }[] = [];

  constructor(
    synth: Synth,
    bus: Bus,
    t0: number,
    rng: Rng,
    claim: (end: number, kill: () => void) => void,
  ) {
    this.s = synth;
    this.bus = bus;
    this.t0 = t0;
    this.rng = rng;
    this.claimFn = claim;
  }

  private readonly claimFn: (end: number, kill: () => void) => void;

  get ctx(): BaseAudioContext {
    return this.s.ctx;
  }

  get dest(): AudioNode {
    return this.s.bus(this.bus);
  }

  /* --- generators ------------------------------------------------- */

  osc(type: OscillatorType, freq: number, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(8, freq), this.t0);
    if (detune !== 0) o.detune.setValueAtTime(detune, this.t0);
    return o;
  }

  /**
   * Seeded white noise, looped for `seconds`.
   *
   * Seeded, not `Math.random`, for two reasons: a capture that renders a
   * different waveform every run cannot be diffed against the last one, and a
   * noise voice built from an unseeded RNG cannot be asserted on.
   *
   * It deliberately does NOT start the node, for the same reason `osc()` does
   * not: `run()` owns the lifecycle. Starting here as well meant every voice
   * built on `noiseBurst` threw `InvalidStateError: cannot call start more
   * than once` — which is every paper, impact, thump and wave drum in the kit,
   * including `cardDraw`, the most repeated sound in the game. It threw on the
   * first frame of the first sound and nothing else in the build noticed,
   * because nothing listened to it. `tools/audioscan.mjs` did, in one run.
   */
  noise(seconds: number, kind: 'white' | 'pink' = 'white'): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(this.ctx, seconds, kind, this.rng.int(1, 0x7ffffff));
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = seconds;
    return src;
  }

  gain(level = 1): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = level;
    return g;
  }

  filter(type: BiquadFilterType, freq: number, q = 1): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(Math.max(20, freq), this.t0);
    f.Q.setValueAtTime(q, this.t0);
    return f;
  }

  panner(pan: number): StereoPannerNode {
    const p = this.ctx.createStereoPanner();
    p.pan.setValueAtTime(clamp(pan, -1, 1), this.t0);
    return p;
  }

  /** Soft saturation — grit for impacts without adding energy. */
  shaper(amount: number): WaveShaperNode {
    const w = this.ctx.createWaveShaper();
    w.curve = softCurve(amount);
    w.oversample = '2x';
    return w;
  }

  /** Convolve against a synthesised exponential-decay tail. */
  room(seconds: number, mix: number): void {
    const conv = this.ctx.createConvolver();
    conv.buffer = impulseBuffer(this.ctx, seconds, this.rng.int(1, 0x7ffffff));
    const send = this.ctx.createGain();
    send.gain.value = Math.max(0, Math.min(0.9, mix));
    conv.connect(send).connect(this.s.bus(this.bus));
    this.sends.push({ input: send, conv });
  }

  /**
   * Send a finished chain to the bus AND to every room open on this voice.
   *
   * Order matters: `room()` must be called before the generators that should
   * feed it, because the send list is read at schedule time.
   */
  private emit(node: AudioNode): void {
    node.connect(this.dest);
    for (const s of this.sends) node.connect(s.input);
  }

  /* --- shaping ---------------------------------------------------- */

  /** Linear attack / exponential-ish decay. Never legalises a zero exponent. */
  env(param: AudioParam, e: Envelope): number {
    const a = Math.max(0.0005, e.a);
    const d = Math.max(0.005, e.d);
    const r = Math.max(0.01, e.r);
    const s = clamp01(e.s) * e.peak;
    param.setValueAtTime(0.0001, this.t0);
    param.linearRampToValueAtTime(e.peak, this.t0 + a);
    param.exponentialRampToValueAtTime(Math.max(0.0002, s), this.t0 + a + d);
    param.setValueAtTime(Math.max(0.0002, s), this.t0 + a + d + r);
    param.linearRampToValueAtTime(0, this.t0 + a + d + r + 0.008);
    return this.t0 + a + d + r + 0.008;
  }

  /** Exponential glide on a frequency param. `to` must be > 0. */
  glide(param: AudioParam, to: number, at: number): void {
    if (this.s.still) {
      // Hold the start value rather than jumping to the target: a held filter
      // still sounds like the voice, whereas a flattened glide sounds broken.
      return;
    }
    param.exponentialRampToValueAtTime(Math.max(8, to), at);
  }

  linear(param: AudioParam, to: number, at: number): void {
    param.linearRampToValueAtTime(to, at);
  }

  /**
   * Schedule a source and return the time it has fully released.
   *
   * The `stop` is placed a beat past the envelope's end rather than exactly on
   * it: stopping an oscillator at the same instant its gain reaches zero still
   * produces a one-sample discontinuity on some platforms.
   */
  run(src: AudioScheduledSourceNode, end: number): number {
    src.start(this.t0);
    src.stop(end + 0.02);
    this.claimFn(end, () => {
      try { src.stop(this.t0); } catch { /* already stopped */ }
    });
    return end;
  }

  /** The 80% case: one oscillator, one envelope, straight to the bus. */
  blip(o: {
    type: OscillatorType;
    freq: number;
    /** Exponential glide target, reached at `glideAt` (absolute time). */
    to?: number;
    glideAt?: number;
    detune?: number;
    env: Envelope;
    /** Optional filter swept alongside the envelope. */
    filter?: { type: BiquadFilterType; freq: number; to?: number; q?: number };
    pan?: number;
    /** Extra saturation, 1 = clean. */
    grit?: number;
  }): number {
    const osc = this.osc(o.type, o.freq, o.detune ?? jitter(this.rng, 9));
    if (o.to !== undefined) this.glide(osc.frequency, o.to, o.glideAt ?? this.t0 + o.env.d);
    const g = this.gain(1);
    const end = this.env(g.gain, o.env);

    let head: AudioNode = osc;
    if (o.grit && o.grit > 1.01) {
      const w = this.shaper(o.grit);
      osc.connect(w);
      head = w;
    }
    let tail: AudioNode = g;
    if (o.filter) {
      const f = this.filter(o.filter.type, o.filter.freq, o.filter.q ?? 1);
      if (o.filter.to !== undefined) this.glide(f.frequency, o.filter.to, o.glideAt ?? end);
      head.connect(f);
      tail = f;
    }
    if (o.pan && !this.s.still) {
      const p = this.panner(o.pan);
      tail.connect(p);
      tail = p;
    }
    head.connect(g);
    this.emit(tail);
    return this.run(osc, end);
  }

  /**
   * A filtered noise burst. The paper/card/impact half of the kit.
   *
   * `q` and the sweep direction do most of the work: a downward sweep is a
   * thump, an upward sweep is a swish, and they are the same generator.
   */
  noiseBurst(o: {
    env: Envelope;
    filter: { type: BiquadFilterType; freq: number; to?: number; q?: number };
    pan?: number;
    grit?: number;
    kind?: 'white' | 'pink';
  }): number {
    const src = this.noise(Math.max(0.15, o.env.a + o.env.d + o.env.r + 0.1), o.kind ?? 'white');
    const f = this.filter(o.filter.type, o.filter.freq, o.filter.q ?? 1);
    if (o.filter.to !== undefined) {
      this.glide(f.frequency, o.filter.to, this.t0 + o.env.a + o.env.d);
    }
    const g = this.gain(1);
    const end = this.env(g.gain, o.env);

    let head: AudioNode = src;
    if (o.grit && o.grit > 1.01) {
      const w = this.shaper(o.grit);
      src.connect(w);
      head = w;
    }
    head.connect(f);
    f.connect(g);
    let out: AudioNode = g;
    if (o.pan && !this.s.still) {
      const p = this.panner(o.pan);
      g.connect(p);
      out = p;
    }
    this.emit(out);
    return this.run(src, end);
  }

  /**
   * A short pitched burst of `n` harmonics, `spread` cents apart, each lower
   * than the last by `tilt`.
   *
   * Detuning every partial against the fundamental is what turns a beep into
   * something that reads as an *object* — a bell, a struck bar, a wound. Two
   * sawtooths a semitone apart is just a chorus.
   */
  cluster(o: {
    base: number;
    /** Partial count. Ignored when `ratios` is given. */
    partials?: number;
    type: OscillatorType;
    /** Detune of partial i, cents. Signed per index. */
    spread?: number;
    env: Envelope;
    pan?: number;
    /** Per-partial level falloff. 1 = flat spectrum. */
    tilt?: number;
    /** Ratios instead of integers, for bell/inharmonic partials. */
    ratios?: readonly number[];
  }): number {
    const spreadCents = o.spread ?? 14;
    const tilt = o.tilt ?? 1.6;
    const ratios = o.ratios ?? Array.from({ length: o.partials ?? 4 }, (_, i) => i + 1);
    let end = this.t0;
    for (let i = 0; i < ratios.length; i++) {
      const level = 1 / Math.pow(i + 1, tilt);
      const e: Envelope = { ...o.env, peak: o.env.peak * level };
      const osc = this.osc(o.type, o.base * ratios[i]!, i * spreadCents);
      const g = this.gain(1);
      const at = this.env(g.gain, e);
      osc.connect(g);
      this.emit(o.pan && !this.s.still ? (() => {
        const p = this.panner(o.pan! * (1 - i * 0.06));
        g.connect(p);
        return p;
      })() : g);
      end = Math.max(end, this.run(osc, at));
    }
    return end;
  }
}

/* ------------------------------------------------------------------ *
 * Buffers
 * ------------------------------------------------------------------ */

const bufferCache = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

/**
 * White noise, or a cheap pink approximation (Voss-McCartney-lite).
 *
 * Pink matters more than it sounds like it should: white noise at these levels
 * is 3 kHz of hiss, which is exactly the frequency band the ear flags as
 * "digital". Every sustained noise voice here uses pink.
 */
function noiseBuffer(ctx: BaseAudioContext, seconds: number, kind: 'white' | 'pink', seed: number): AudioBuffer {
  const key = `${kind}:${seconds.toFixed(3)}:${seed}`;
  let perCtx = bufferCache.get(ctx);
  if (!perCtx) { perCtx = new Map(); bufferCache.set(ctx, perCtx); }
  const hit = perCtx.get(key);
  if (hit) return hit;

  const n = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const rng = new Rng(seed);
  if (kind === 'white') {
    for (let i = 0; i < n; i++) d[i] = rng.next() * 2 - 1;
  } else {
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = rng.next() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460;
      b1 = 0.96300 * b1 + w * 0.2965164;
      b2 = 0.57000 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    }
  }
  perCtx.set(key, buf);
  return buf;
}

/**
 * A synthesised impulse response: exponentially decaying noise, darkened.
 *
 * A 40ms "cave" tail. Long enough that the kill sound has a room, short enough
 * that two overlapping hits do not turn into mud — which is the actual failure
 * mode of reverb in a game where the same three sounds fire forty times a wave.
 */
function impulseBuffer(ctx: BaseAudioContext, seconds: number, seed: number): AudioBuffer {
  const n = Math.max(16, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  const rng = new Rng(seed);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const env = Math.pow(1 - t, 3.2);
      lp = lp * 0.72 + (rng.next() * 2 - 1) * 0.28;
      d[i] = lp * env;
    }
    // Two early reflections give the tail a size; a smooth exponential alone
    // reads as a reverb plugin on a dead room.
    d[0] = 0.9;
    d[Math.floor(n * 0.031)] += 0.5;
    d[Math.floor(n * 0.077)] += 0.32;
  }
  return buf;
}

/** `tanh(k*x)` normalised. `k` sets how hard the knee is. */
/**
 * The soft clipper's transfer curve.
 *
 * This used to be `tanh(k*x) / tanh(k)`, which has unity gain at x=±1 and a
 * slope of `k/tanh(k)` at the origin — 2.25x for k=2.2. Measured, that shape
 * turns a 0.05 input into 0.112: a 7 dB *boost*, applied to exactly the quiet
 * signals that make up most of a game's audio, immediately before the
 * output. `tools/audioscan.mjs` found it: twelve of twenty-five voices were
 * peaking between -1.3 and -2.9 dBFS as single sounds.
 *
 * `tanh(k*x) / k` instead has a slope of 1 at the origin, so it is linear
 * where the music is and only bends above it — and it asymptotes at `1/k`,
 * which makes it a *guaranteed* output ceiling of -6.8 dBFS rather than
 * something that has to be caught downstream. That property is the reason to
 * prefer it: the output can never clip no matter what the mix does.
 */
function softCurve(k: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / k;
  }
  return c;
}

/* ------------------------------------------------------------------ *
 * Small maths
 * ------------------------------------------------------------------ */

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v: number): number => clamp(v, 0, 1);

/**
 * Symmetric cents jitter, ±`amount`.
 *
 * Every repeated voice gets some. Eight identical hits at exactly the same
 * pitch form a comb filter in the listener's head and the whole mix turns
 * metallic after about twenty seconds of play — the fatigue is not loudness,
 * it is sameness.
 */
function jitter(rng: Rng, amount: number): number {
  return rng.range(-amount, amount);
}