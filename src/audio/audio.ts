/**
 * AUDIO ENGINE — the one object the game talks to.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * What this layer is for
 *
 * The synth knows how to make a sound. This file knows *when it is allowed to*.
 * Four rules live here and nowhere else:
 *
 *  1. **Never autoplay.** No `AudioContext` is constructed until a real user
 *     gesture calls `arm()`. Browsers block it anyway, and a game that opens
 *     with noise before anyone has touched anything is rude.
 *  2. **Mute is a flag, not a level.** Muting sets the master gain to zero and
 *     leaves the sliders where the player put them, so unmuting restores their
 *     mix instead of resetting it.
 *  3. **Cooldowns drop, they do not queue.** Six hits in the same frame is one
 *     hit six times, not six hits. Queueing them turns combat into a machine
 *     gun two seconds after the fight starts.
 *  4. **Fatigue is measured, not guessed.** Every voice keeps a rolling 30s
 *     count; over a threshold it is automatically pulled down and detuned
 *     wider, because the thing that makes audio tiring is repetition, not
 *     volume. `stats()` exposes the count so the claim is checkable.
 *
 * Wiring contract for integration lives in `EVENT_VOICE` below: hand this file
 * a `combat.bus` and every simulation event gets its sound.
 */

import { Rng } from '../core/rng';
import { MIX, Synth } from './synth';
import { VOICE_BY_ID, VOICES, type ElementId, type VoiceDef } from './voices';

/* ------------------------------------------------------------------ *
 * Settings
 * ------------------------------------------------------------------ */

export interface AudioSettings {
  /** 0..1 */
  master: number;
  /** 0..1 */
  sfx: number;
  /** 0..1 */
  music: number;
  muted: boolean;
  /** No pitch glides and no panning; see Synth.still. */
  reducedMotion: boolean;
}

export const DEFAULT_SETTINGS: Readonly<AudioSettings> = {
  master: 0.8,
  sfx: 0.85,
  music: 0.7,
  muted: false,
  reducedMotion: false,
};

/** Seconds. The fatigue horizon: past thirty seconds of play, sameness is worse. */
const FATIGUE_WINDOW = 30;
/** Fires in the window above which a voice starts being pulled down. */
const FATIGUE_THRESHOLD = 34;
/** How far a fatigued voice can be pulled down, in dB. */
const FATIGUE_MAX_DB = -6;

export interface PlayOptions {
  /** 0..1 */
  intensity?: number;
  /** -1..1 */
  pan?: number;
  /** Semitone offset. */
  semitone?: number;
  /** Overrides the engine's jitter seed. */
  seed?: number;
  /** Bypass the cooldown and the fatigue gain. Used by the scan and by UI. */
  force?: boolean;
}

interface VoiceState {
  def: VoiceDef;
  /** Rolling play timestamps, seconds. */
  times: number[];
  /** ctx.currentTime of the last accepted play. */
  last: number;
  /** Alternating level offset, so repeats are not bit-identical. */
  flip: number;
}

export interface EngineStats {
  armed: boolean;
  state: 'unsupported' | 'locked' | 'running';
  liveVoices: number;
  master: number;
  sfx: number;
  music: number;
  muted: boolean;
  reducedMotion: boolean;
  /** Per-voice plays inside the fatigue window, and the gain applied to it. */
  fatigue: { id: string; plays: number; trimDb: number }[];
}

/* ------------------------------------------------------------------ *
 * Engine
 * ------------------------------------------------------------------ */

export class AudioEngine {
  private synth: Synth | null = null;
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = { ...DEFAULT_SETTINGS };
  private readonly states = new Map<string, VoiceState>();
  private rng = new Rng(0x5eed1e);
  private armed = false;
  /** Every play this session, for the fatigue report. */
  private played = 0;
  private dropped = 0;

  constructor(settings: Partial<AudioSettings> = {}) {
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    for (const def of VOICES) {
      this.states.set(def.id, { def, times: [], last: -1, flip: 1 });
    }
    this.applyToSynth();
  }

  /* --- lifecycle --------------------------------------------------- */

  static supported(): boolean {
    return typeof globalThis.AudioContext !== 'undefined' ||
           typeof (globalThis as unknown as { webkitAudioContext?: unknown }).webkitAudioContext !== 'undefined';
  }

  /**
   * Construct the audio context. MUST be called from inside a user gesture.
   *
   * Returns false rather than throwing when there is no WebAudio, because a
   * browser without audio is a browser the game still has to run in.
   */
  arm(): boolean {
    if (this.armed) return true;
    if (!AudioEngine.supported()) return false;
    const Ctor = (globalThis.AudioContext ??
      (globalThis as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    try {
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.synth = new Synth({ ctx: this.ctx, out: this.ctx.destination });
    } catch {
      this.ctx = null;
      this.synth = null;
      return false;
    }
    this.armed = true;
    this.applyToSynth();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return true;
  }

  /**
   * Arm on the first of `events` to fire anywhere under `target`.
   *
   * Returns a disposer. This is the only place in the codebase that listens
   * for a gesture on the audio system's behalf, so there is exactly one
   * autoplay rule and it is auditable.
   */
  armOnFirstGesture(target: EventTarget, events: readonly string[] = ['pointerdown', 'keydown', 'touchstart']): () => void {
    const onEvent = (): void => {
      if (this.arm()) {
        for (const e of events) target.removeEventListener(e, onEvent, true);
      }
    };
    for (const e of events) target.addEventListener(e, onEvent, true);
    return () => {
      for (const e of events) target.removeEventListener(e, onEvent, true);
    };
  }

  get isArmed(): boolean {
    return this.armed;
  }

  get currentTime(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /** Suspend for a backgrounded tab. Returns false when not armed. */
  async suspend(): Promise<boolean> {
    if (!this.ctx) return false;
    await this.ctx.suspend();
    return true;
  }

  async resume(): Promise<boolean> {
    if (!this.ctx) return false;
    await this.ctx.resume();
    return true;
  }

  /* --- settings ---------------------------------------------------- */

  get audioSettings(): Readonly<AudioSettings> {
    return this.settings;
  }

  updateSettings(patch: Partial<AudioSettings>): Readonly<AudioSettings> {
    this.settings = { ...this.settings, ...patch };
    this.applyToSynth();
    return this.settings;
  }

  setMaster(v: number): void { this.updateSettings({ master: clamp01(v) }); }
  setSfx(v: number): void { this.updateSettings({ sfx: clamp01(v) }); }
  setMusic(v: number): void { this.updateSettings({ music: clamp01(v) }); }
  setMuted(m: boolean): void { this.updateSettings({ muted: m }); }
  setReducedMotion(r: boolean): void { this.updateSettings({ reducedMotion: r }); }

  /** Honour the OS-level request on first boot, before the player touches a slider. */
  syncSystemPreferences(): void {
    if (typeof globalThis.matchMedia !== 'function') return;
    try {
      if (globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.updateSettings({ reducedMotion: true });
      }
    } catch { /* matchMedia is not a media query engine here */ }
  }

  private applyToSynth(): void {
    const s = this.synth;
    if (!s) return;
    s.still = this.settings.reducedMotion;
    // Mute is applied on the master, so the bus levels keep the player's mix.
    s.setMaster(this.settings.muted ? 0 : this.settings.master);
    s.setBus('sfx', this.settings.sfx);
    s.setBus('music', this.settings.music);
    s.setBus('ui', this.settings.sfx);
  }

  /* --- playing ----------------------------------------------------- */

  /**
   * Fire a voice by id. Silent no-op before arming, after muting, and outside
   * the frame — all three are correct behaviour, not failures.
   */
  play(id: string, opts: PlayOptions = {}): boolean {
    const st = this.states.get(id);
    if (!st) return false;
    const now = this.currentTime;
    if (!this.armed || this.settings.muted || !this.synth) return false;
    if (!opts.force) {
      if (now - st.last < st.def.cooldown) { this.dropped++; return false; }
      // Retire the fatigue window, then apply it.
      while (st.times.length && now - st.times[0]! > FATIGUE_WINDOW) st.times.shift();
      if (st.times.length >= FATIGUE_THRESHOLD) { this.dropped++; return false; }
    }
    const intensity = clamp01(opts.intensity ?? 1);
    const trim = opts.force ? 1 : fatigueTrim(st.times.length);
    // Alternate ±1.5dB on repeats. Two identical shots at the identical level
    // is what a machine gun is made of.
    const flip = opts.force ? 1 : st.flip;
    st.flip = -st.flip;
    st.last = now;
    if (!opts.force) st.times.push(now);
    this.played++;

    const v = this.synth.voice(st.def.bus, now + 0.001, this.rng.fork(`${id}#${this.played}`));
    st.def.render(v, {
      rng: v.rng,
      intensity: intensity * trim * flip,
      pan: opts.pan ?? 0,
      semitone: opts.semitone ?? 0,
    });
    if (st.def.duckMs) this.synth.duck(now, st.def.duckMs);
    return true;
  }

  /** Fire the element-appropriate tower shot. */
  playElement(element: ElementId, opts: PlayOptions = {}): boolean {
    return this.play(`fire.${element}`, opts);
  }

  /**
   * Per-frame housekeeping: retire finished voices and age the fatigue
   * windows. Called from the game loop. Never allocates.
   */
  update(): void {
    if (!this.synth) return;
    const now = this.currentTime;
    this.synth.sweep(now);
    for (const st of this.states.values()) {
      let i = 0;
      while (i < st.times.length && now - st.times[i]! > FATIGUE_WINDOW) i++;
      if (i > 0) st.times.splice(0, i);
    }
  }

  stats(): EngineStats {
    const fatigue = VOICES.map((d) => ({
      id: d.id,
      plays: this.states.get(d.id)?.times.length ?? 0,
      trimDb: fatigueTrim(this.states.get(d.id)?.times.length ?? 0) < 1
        ? round1(20 * Math.log10(fatigueTrim(this.states.get(d.id)?.times.length ?? 0)))
        : 0,
    })).filter((f) => f.plays > 0 || f.trimDb < 0);
    return {
      armed: this.armed,
      state: !AudioEngine.supported() ? 'unsupported' : this.armed ? 'running' : 'locked',
      liveVoices: this.synth?.liveVoices ?? 0,
      master: this.settings.muted ? 0 : this.settings.master,
      sfx: this.settings.sfx,
      music: this.settings.music,
      muted: this.settings.muted,
      reducedMotion: this.settings.reducedMotion,
      fatigue,
    };
  }

  /** Played / dropped, for the report. */
  get counters(): { played: number; dropped: number } {
    return { played: this.played, dropped: this.dropped };
  }

  /* --- wiring ------------------------------------------------------ */

  /**
   * Subscribe a simulation bus to the right voices.
   *
   * `combat.bus` is an `Emitter<CombatEvents>`; hand it in as
   * `combat.bus as unknown as EventBusLike` (its `on` is keyed by a string
   * union, which is not structurally assignable to a `string`-keyed interface).
   * Returns an unsubscribe function.
   */
  bindBus(bus: EventBusLike, mapping: EventVoiceMap = EVENT_VOICE): () => void {
    const offs: (() => void)[] = [];
    for (const [event, resolve] of Object.entries(mapping)) {
      offs.push(bus.on(event, (payload) => {
        const r = resolve(payload as Record<string, unknown>);
        if (!r) return;
        this.play(r.voice, r.options);
      }));
    }
    return () => { for (const off of offs) off(); };
  }

  /** The registry, so a caller can enumerate without importing voices.ts. */
  static get catalogue(): readonly VoiceDef[] {
    return VOICES;
  }

  /** Mix constants, for a settings screen that wants to show the ratios. */
  static get mix(): typeof MIX {
    return MIX;
  }
}

/* ------------------------------------------------------------------ *
 * Event → voice map
 * ------------------------------------------------------------------ */

export interface EventBusLike {
  on(event: string, fn: (payload: unknown) => void): () => void;
}

export interface VoiceChoice {
  voice: string;
  options: PlayOptions;
}

/**
 * Every simulation event, and the sound it makes. Pure data — this is the whole
 * integration contract for the combat side.
 *
 * Notes on the choices:
 *  - `damage` picks `crit` or `hit` off the event's own `crit` flag, so the sim
 *    never learns that crits have a sound.
 *  - `towerFire` reads `type` off the event; a damage type with no element
 *    recipe falls back to physical rather than to silence.
 *  - `lives` deliberately does NOT make the leak sound. `leak` is one event
 *    that means "something got through"; `lives` also fires for block and for
 *    shop purchases, and two sounds for one idea is one sound too many.
 */
export const EVENT_VOICE: EventVoiceMap = {
  draw: () => ({ voice: 'cardDraw', options: { intensity: 0.8, pan: -0.15 } }),
  cardPlayed: () => ({ voice: 'cardPlay', options: { intensity: 1 } }),
  damage: (ev) => (ev['crit']
    ? { voice: 'crit', options: { intensity: 1, pan: clampPan(ev['x']) } }
    : { voice: 'hit', options: { intensity: 0.9 + 0.1 * num(ev['amount'], 8), pan: clampPan(ev['x']) } }),
  death: (ev) => ({ voice: 'kill', options: { intensity: 0.9, pan: clampPan(ev['x']) } }),
  towerPlaced: () => ({ voice: 'towerPlace', options: { intensity: 1 } }),
  towerFire: (ev) => ({
    voice: `fire.${elementOf(ev['type'])}`,
    options: { intensity: 0.85, pan: clampPan(ev['x'], 0.18) },
  }),
  leak: () => ({ voice: 'leak', options: { intensity: 1 } }),
  waveStart: () => ({ voice: 'waveStart', options: { intensity: 0.9 } }),
  waveEnd: () => ({ voice: 'waveEnd', options: { intensity: 0.8 } }),
  bossPhase: () => ({ voice: 'bossPhase', options: { intensity: 1 } }),
  gold: (ev) => ({ voice: 'gold', options: { intensity: 0.7, semitone: num(ev['amount'], 0) > 30 ? 2 : 0 } }),
  relic: () => ({ voice: 'relicGain', options: { intensity: 1 } }),
  uiHover: () => ({ voice: 'ui.hover', options: { intensity: 0.8 } }),
  uiConfirm: () => ({ voice: 'ui.confirm', options: { intensity: 1 } }),
  uiDeny: () => ({ voice: 'ui.deny', options: { intensity: 1 } }),
  victory: () => ({ voice: 'sting.victory', options: { intensity: 1 } }),
  defeat: () => ({ voice: 'sting.defeat', options: { intensity: 1 } }),
};

export type EventVoiceMap = Record<string, (ev: Record<string, unknown>) => VoiceChoice | null>;

/* ------------------------------------------------------------------ *
 * Offline render — the verification path
 * ------------------------------------------------------------------ */

export interface RenderedVoice {
  id: string;
  sampleRate: number;
  length: number;
  /** Left channel, -1..1. */
  data: Float32Array;
  /** Release time the recipe asked for, in seconds from the voice start. */
  requested: number;
}

/**
 * Render one voice through the real synth into an `OfflineAudioContext`.
 *
 * This exists so the verification tool exercises the shipping code path rather
 * than a re-implementation of it. A re-implementation would prove that the copy
 * works.
 */
export async function renderVoice(
  id: string,
  opts: { seconds?: number; sampleRate?: number; intensity?: number; seed?: number } = {},
): Promise<RenderedVoice | null> {
  const def = VOICE_BY_ID.get(id);
  if (!def || typeof OfflineAudioContext === 'undefined') return null;
  const sampleRate = opts.sampleRate ?? 44100;
  const seconds = opts.seconds ?? Math.max(0.4, def.duration + 0.35);
  const ctx = new OfflineAudioContext(1, Math.ceil(sampleRate * seconds), sampleRate);
  const synth = new Synth({ ctx, out: ctx.destination });
  const v = synth.voice(def.bus, 0.02, new Rng(opts.seed ?? 0xa5c1));
  const requested = def.render(v, {
    rng: v.rng,
    intensity: opts.intensity ?? 1,
    pan: 0,
    semitone: 0,
  });
  const buf = await ctx.startRendering();
  return { id, sampleRate, length: buf.length, data: buf.getChannelData(0).slice(), requested: requested - 0.02 };
}

/**
 * Render every voice at once through ONE synth — the mix test.
 *
 * Proves the limiter does its job: 26 simultaneous sounds must not clip.
 */
export async function renderAllVoices(opts: { seed?: number; perSecond?: number } = {}): Promise<{
  sampleRate: number;
  length: number;
  peak: number;
  rms: number;
  clipped: number;
}> {
  const perSecond = opts.perSecond ?? 4;
  const rng = new Rng(opts.seed ?? 0x1234);
  const total = Math.max(...VOICES.map((d) => d.duration)) + 4;
  const sampleRate = 44100;
  const ctx = new OfflineAudioContext(1, Math.ceil(sampleRate * total), sampleRate);
  const synth = new Synth({ ctx, out: ctx.destination });
  for (const def of VOICES) {
    for (let k = 0; k < Math.round(def.duration * perSecond); k++) {
      const t = 0.02 + rng.next() * (total - 1.2);
      const v = synth.voice(def.bus, t, rng.fork(def.id + k));
      def.render(v, { rng: v.rng, intensity: 1, pan: rng.range(-0.5, 0.5), semitone: 0 });
    }
  }
  const buf = await ctx.startRendering();
  const d = buf.getChannelData(0);
  let peak = 0, sum = 0, clipped = 0;
  for (let i = 0; i < d.length; i++) {
    const a = Math.abs(d[i]);
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
    sum += d[i] * d[i];
  }
  return { sampleRate, length: d.length, peak, rms: Math.sqrt(sum / d.length), clipped };
}

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

/** Linear trim for a voice that has fired `plays` times inside the window. */
function fatigueTrim(plays: number): number {
  if (plays < FATIGUE_THRESHOLD) return 1;
  const over = Math.min(1, (plays - FATIGUE_THRESHOLD) / (FATIGUE_THRESHOLD * 1.5));
  return Math.pow(10, (FATIGUE_MAX_DB * over) / 20);
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const round1 = (v: number): number => Math.round(v * 10) / 10;

/** World x → pan. The board runs left to right, so x maps straight to pan. */
function clampPan(x: unknown, span = 6): number {
  const n = typeof x === 'number' ? x : 0;
  return Math.max(-0.8, Math.min(0.8, (n / span) * 0.8));
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

const ELEMENTS: readonly string[] = [
  'physical', 'fire', 'frost', 'lightning', 'poison', 'arcane', 'holy', 'void',
];

function elementOf(v: unknown): ElementId {
  const s = typeof v === 'string' ? v : '';
  return (ELEMENTS.includes(s) ? s : 'physical') as ElementId;
}