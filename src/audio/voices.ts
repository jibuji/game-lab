/**
 * VOICES — every sound the game makes, as a recipe.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * The shape of a voice
 *
 * A voice is a function `(v: Voice, p: VoiceParams) => number` that returns the
 * time it has finished releasing. It is *declarative about intent* and silent
 * about implementation detail: a recipe says "a downward-swept band of noise
 * with a low sine under it", and the table next to it says in English what that
 * is for. Nothing here reads a file, and nothing here decides how loud the game
 * is — MIX and the buses own that.
 *
 * The kit is deliberately small (oscillator, noise, filter, envelope) because
 * the *tuning* is the work, not the generator count:
 *
 *  - Every transient has a 1.5-6ms attack. A click is an attack of zero.
 *  - Every repeated voice carries cents jitter (`Voice` applies ±9 by default).
 *  - Every impact is two layers: a body that carries weight and a transient
 *    that carries the event. One layer alone is either fat or clicky.
 *  - Nothing that happens more than once a second is allowed a tail longer than
 *    400ms. Thirty seconds of play is the fatigue horizon; the tails are what
 *    cross it.
 *
 * `tools/audioscan.mjs` renders every entry in this table headlessly and
 * asserts it is non-silent, of non-trivial length, and spectrally alive. A
 * silent-but-not-throwing voice is the audio equivalent of a black rectangle
 * behind a sprite, so it is a test failure, not a style note.
 */

import { Rng } from '../core/rng';
import { ENV, type Envelope, type Voice } from './synth';

/** Damage elements. Structurally identical to `DamageType` in game/types. */
export type ElementId =
  | 'physical' | 'fire' | 'frost' | 'lightning'
  | 'poison' | 'arcane' | 'holy' | 'void';

export interface VoiceParams {
  /** 0..1. Scales level and opens/closes filters; the "how big" dial. */
  intensity?: number;
  /** -1..1. */
  pan?: number;
  /** Semitone offset — pitch variation from game state, not from taste. */
  semitone?: number;
  /** Deterministic jitter source. Supplied by the caller so scans reproduce. */
  rng: Rng;
}

export interface VoiceDef {
  id: string;
  /** Which bus it rides. UI ticks stay out of the tone stage. */
  bus: 'sfx' | 'music' | 'ui';
  /** What it is for. Read by the report, not by the code. */
  role: string;
  /** Seconds, including release. Used for scheduling and for the scan. */
  duration: number;
  /** Fires this many times a second before the engine drops the rest. */
  cooldown: number;
  /** Duck the world bus this long, in ms. Big moments only. */
  duckMs?: number;
  /**
   * Renders the voice. Returns the release time in context seconds.
   * `p.rng` is seeded per call, so this is a pure function of its arguments.
   */
  render: (v: Voice, p: VoiceParams) => number;
}

/* ------------------------------------------------------------------ *
 * Shared recipes
 * ------------------------------------------------------------------ */

/**
 * A card being pulled off the deck.
 *
 * Paper is broadband noise with a fast upward filter sweep (the slip), under a
 * very short woody tick (the card leaving the pack). Both are tiny: this fires
 * on every draw of every turn, and it is the single most repeated sound in the
 * game after a tower shot.
 */
const cardDraw = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.5);
  let end = v.blip({
    type: 'triangle',
    freq: 320 * st(p),
    to: 180,
    glideAt: v.t0 + 0.05,
    env: ENV.hit(i * 0.22),
    pan: p.pan ?? 0,
  });
  end = Math.max(end, v.noiseBurst({
    env: ENV.hit(i * 0.6),
    filter: { type: 'bandpass', freq: 1400, to: 4200, q: 1.1 },
    pan: (p.pan ?? 0) + 0.1,
  }));
  // The tick, 40ms later, so the two layers are heard as one event.
  return Math.max(end, v.blip({
    type: 'square',
    freq: 940 * st(p),
    env: { a: 0.001, d: 0.02, s: 0, r: 0.03, peak: i * 0.1 },
    pan: p.pan ?? 0,
    filter: { type: 'lowpass', freq: 2600, q: 0.7 },
  }) + 0.04);
};

/**
 * A card resolving onto the board.
 *
 * The reverse gesture of the draw: the filter sweeps DOWN (something landed),
 * a pitched body drops 2 semitones as it goes (mass arriving), and there is a
 * short synthesised room so it sits in the same space as everything else.
 */
const cardPlay = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.7);
  v.room(0.28, 0.22);
  const body = v.blip({
    type: 'sine',
    freq: 210 * st(p),
    to: 104,
    glideAt: v.t0 + 0.12,
    env: ENV.thud(i * 0.5),
    pan: p.pan ?? 0,
  });
  const paper = v.noiseBurst({
    env: ENV.hit(i * 0.55),
    filter: { type: 'bandpass', freq: 5200, to: 900, q: 0.9 },
    pan: p.pan ?? 0,
  });
  return Math.max(body, paper) + 0.05;
};

/**
 * Ordinary damage.
 *
 * Body + transient, and the body is a sine dropping a fourth in 60ms. It is
 * the most-fired sound in combat, which is exactly why it is the plainest: it
 * has one job, which is to confirm a hit without asking to be listened to.
 */
const hit = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.62);
  let end = v.blip({
    type: 'sine',
    freq: 168 * st(p),
    to: 84,
    glideAt: v.t0 + 0.07,
    env: ENV.thud(i * 0.62),
    pan: p.pan ?? 0,
    grit: 1.8,
  });
  end = Math.max(end, v.noiseBurst({
    env: ENV.hit(i * 0.34),
    filter: { type: 'bandpass', freq: 2100, to: 780, q: 0.8 },
    pan: p.pan ?? 0,
  }));
  return end;
};

/**
 * A critical.
 *
 * The crit is not "hit, louder". It is a different object: a detuned
 * four-partial cluster with a bright ring, a high transient that survives the
 * tone stage, and a downward filter sweep underneath the whole thing. It is
 * also pitched UP a fifth from `hit`, so the two are separable by ear in a
 * fight — which is the entire point of having a crit sound.
 */
const crit = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.9);
  const base = 520 * st(p);
  let end = v.cluster({
    base,
    partials: 4,
    type: 'triangle',
    spread: 26,
    tilt: 1.35,
    ratios: [1, 1.98, 3.01, 4.16],
    env: ENV.ring(i * 0.34),
    pan: p.pan ?? 0,
  });
  end = Math.max(end, v.blip({
    type: 'sawtooth',
    freq: base * 2,
    to: base * 0.75,
    glideAt: v.t0 + 0.2,
    env: { a: 0.003, d: 0.06, s: 0.05, r: 0.16, peak: i * 0.2 },
    filter: { type: 'bandpass', freq: 3400, to: 900, q: 2.2 },
    pan: p.pan ?? 0,
  }));
  end = Math.max(end, v.noiseBurst({
    env: ENV.hit(i * 0.5),
    filter: { type: 'highpass', freq: 3200, to: 1600, q: 0.7 },
    pan: p.pan ?? 0,
    grit: 2.6,
  }));
  return end;
};

/**
 * An enemy dying.
 *
 * A short descending saw under a pink-noise collapse, through a 300ms room.
 * The pitch drop is the readability: you hear *falling* without looking at the
 * board, which is what lets the player keep their eyes on their hand.
 */
const kill = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.72);
  v.room(0.34, 0.26);
  const base = 300 * st(p);
  const body = v.blip({
    type: 'sawtooth',
    freq: base,
    to: base * 0.38,
    glideAt: v.t0 + 0.24,
    env: ENV.ring(i * 0.3),
    filter: { type: 'lowpass', freq: 2400, to: 520, q: 3.2 },
    pan: p.pan ?? 0,
    grit: 1.6,
  });
  const dust = v.noiseBurst({
    env: { a: 0.006, d: 0.09, s: 0.06, r: 0.2, peak: i * 0.3 },
    filter: { type: 'bandpass', freq: 1800, to: 380, q: 0.6 },
    pan: p.pan ?? 0,
    kind: 'pink',
  });
  return Math.max(body, dust);
};

/**
 * A tower going down.
 *
 * Stone: a 62Hz sine with a very slow filter opening (weight), a 1.6kHz click
 * (contact), and a short woody ring. It is the loudest *positive* confirmation
 * in the game, so it is the one placement sound allowed a real body.
 */
const towerPlace = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.8);
  let end = v.blip({
    type: 'sine',
    freq: 62,
    to: 44,
    glideAt: v.t0 + 0.14,
    env: ENV.thud(i * 0.85),
    pan: p.pan ?? 0,
    grit: 1.4,
  });
  end = Math.max(end, v.blip({
    type: 'triangle',
    freq: 196,
    to: 148,
    glideAt: v.t0 + 0.1,
    env: ENV.ring(i * 0.2),
    filter: { type: 'lowpass', freq: 1500, to: 700, q: 1.2 },
    pan: p.pan ?? 0,
  }));
  end = Math.max(end, v.noiseBurst({
    env: ENV.hit(i * 0.4),
    filter: { type: 'bandpass', freq: 2600, to: 1100, q: 1.4 },
    pan: p.pan ?? 0,
  }));
  return end;
};

/* ------------------------------------------------------------------ *
 * Tower fire, per element
 * ------------------------------------------------------------------ */

interface ElementRecipe {
  /** Base pitch. */
  f: number;
  /** Waveform of the body. */
  type: OscillatorType;
  /** Body length. */
  env: Envelope;
  /** Filter the body through, and where it sweeps to. */
  filter: { type: BiquadFilterType; freq: number; to: number; q: number };
  /** Noise transient level relative to the body, and its band. */
  noise: number;
  nFreq: number;
  /** Extra pitch glide on the body, as a ratio, at `glide` seconds. */
  glideTo?: number;
  /** Timbre character: extra partials / inharmonicity. */
  partials?: readonly number[];
  /** Extra saturation. */
  grit?: number;
}

/**
 * Per-element fire. The eight recipes differ by waveform, filter motion and
 * partials, not by pitch alone — pitch alone is how games end up with eight
 * identical beeps and a label.
 *
 * Read across a row and the shapes should be legible: physical is a dry wood
 * knock, fire is a downward-sweeping buzz, frost is a high inharmonic chime,
 * lightning is a bright bandpassed crack, poison is a soft detuned pair, arcane
 * is an unstable upward sweep, holy is a stacked fifth, void is a slow detuned
 * sub with a reversed-feeling release.
 */
const ELEMENTS: Record<ElementId, ElementRecipe> = {
  physical: {
    f: 210, type: 'triangle', env: ENV.hit(0.4),
    filter: { type: 'lowpass', freq: 2600, to: 800, q: 1.1 },
    noise: 0.5, nFreq: 1800, glideTo: 0.72,
  },
  fire: {
    f: 150, type: 'sawtooth', env: ENV.thud(0.36),
    filter: { type: 'lowpass', freq: 1900, to: 260, q: 3.4 },
    noise: 0.75, nFreq: 900, glideTo: 0.45, grit: 1.9,
  },
  frost: {
    f: 1180, type: 'sine', env: ENV.ring(0.24),
    filter: { type: 'highpass', freq: 700, to: 2200, q: 1.6 },
    noise: 0.3, nFreq: 5200, partials: [1, 2.41, 3.77, 5.13],
  },
  lightning: {
    f: 740, type: 'square', env: ENV.hit(0.3),
    filter: { type: 'bandpass', freq: 3600, to: 5200, q: 3.8 },
    noise: 0.95, nFreq: 4200, glideTo: 1.45, grit: 2.4,
  },
  poison: {
    f: 232, type: 'sine', env: ENV.thud(0.3),
    filter: { type: 'lowpass', freq: 1400, to: 520, q: 2.2 },
    noise: 0.22, nFreq: 700,
  },
  arcane: {
    f: 330, type: 'sawtooth', env: ENV.ring(0.28),
    filter: { type: 'bandpass', freq: 700, to: 3400, q: 5.5 },
    noise: 0.3, nFreq: 2600, glideTo: 1.6, grit: 1.5,
  },
  holy: {
    f: 392, type: 'sine', env: ENV.ring(0.26),
    filter: { type: 'lowpass', freq: 3200, to: 1400, q: 0.9 },
    noise: 0.2, nFreq: 3200, partials: [1, 1.5, 2, 3],
  },
  void: {
    f: 78, type: 'sawtooth', env: ENV.ring(0.34),
    filter: { type: 'lowpass', freq: 620, to: 160, q: 6 },
    noise: 0.35, nFreq: 420, glideTo: 0.6, grit: 2.2,
  },
};

const towerFire = (element: ElementId) => (v: Voice, p: VoiceParams): number => {
  const e = ELEMENTS[element];
  const i = gain(p, 0.55);
  const base = e.f * st(p);
  let end = v.blip({
    type: e.type,
    freq: base,
    to: e.glideTo ? base * e.glideTo : base * 0.8,
    glideAt: v.t0 + e.env.d,
    env: { ...e.env, peak: e.env.peak * i },
    filter: { ...e.filter },
    pan: p.pan ?? 0,
    grit: e.grit ?? 1,
  });
  if (e.partials) {
    end = Math.max(end, v.cluster({
      base,
      type: 'sine',
      spread: 11,
      tilt: 2.1,
      ratios: e.partials,
      env: { ...e.env, peak: e.env.peak * i * 0.55 },
      pan: p.pan ?? 0,
    }));
  }
  end = Math.max(end, v.noiseBurst({
    env: { ...e.env, a: 0.0012, d: Math.min(0.05, e.env.d), s: 0, r: e.env.r * 0.5, peak: e.env.peak * i * e.noise },
    filter: { type: 'bandpass', freq: e.nFreq, to: e.nFreq * 0.6, q: 1.3 },
    pan: p.pan ?? 0,
    kind: 'pink',
  }));
  return end;
};

/* ------------------------------------------------------------------ *
 * World events
 * ------------------------------------------------------------------ */

/**
 * A leak.
 *
 * The one sound allowed to be dissonant. Two detuned saws a semitone apart,
 * falling, plus a bell — it has to be identifiable in the middle of a fight
 * from across the room, and nothing in the rest of the kit is allowed that.
 */
const leak = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 1);
  const a = v.blip({
    type: 'sawtooth',
    freq: 196, to: 92,
    glideAt: v.t0 + 0.3,
    env: ENV.ring(i * 0.3),
    filter: { type: 'lowpass', freq: 1500, to: 420, q: 4 },
    pan: p.pan ?? 0,
    grit: 1.7,
  });
  const b = v.blip({
    type: 'sawtooth',
    freq: 185, to: 87,
    glideAt: v.t0 + 0.3,
    detune: 38,
    env: ENV.ring(i * 0.3),
    filter: { type: 'lowpass', freq: 1400, to: 400, q: 4 },
    pan: p.pan ?? 0,
    grit: 1.7,
  });
  const bell = v.cluster({
    base: 660, type: 'sine', spread: 9, tilt: 1.8,
    ratios: [1, 2.02, 3.05],
    env: ENV.ring(i * 0.12),
    pan: p.pan ?? 0,
  });
  return Math.max(a, b, bell);
};

/**
 * A wave starting.
 *
 * A rising fifth on a filtered saw (the horn) over a low frame drum. It ducks
 * the world bus 420ms: a wave is the moment the mix should thin out and make
 * room for itself, and doing that with gain on the horn alone just makes the
 * horn louder.
 */
const waveStart = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.8);
  let end = v.blip({
    type: 'sawtooth',
    freq: 174,
    to: 262,
    glideAt: v.t0 + 0.34,
    env: ENV.sting(i * 0.26),
    filter: { type: 'lowpass', freq: 700, to: 4200, q: 2.6 },
    pan: 0,
    grit: 1.3,
  });
  end = Math.max(end, v.blip({
    type: 'sine',
    freq: 104, to: 68,
    glideAt: v.t0 + 0.26,
    env: ENV.thud(i * 0.55),
    grit: 1.5,
  }));
  return end;
};

/**
 * Wave cleared.
 *
 * Deliberately anticlimactic — a soft two-note rise and nothing else. If the
 * end of a wave were as loud as its start, the twenty waves of a run would
 * beat the two boss fights, which is backwards.
 */
const waveEnd = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.5);
  let end = v.blip({
    type: 'triangle', freq: 392, env: ENV.thud(i * 0.3), pan: -0.15,
  });
  end = Math.max(end, v.blip({
    type: 'triangle', freq: 523, env: ENV.thud(i * 0.26), pan: 0.15,
  }) + 0.09);
  return end;
};

/**
 * A boss phase change.
 *
 * The loudest, longest voice in the game and the only one allowed to hold for
 * more than a second. A sub cluster detuned wide, a slow low-pass opening
 * across the whole 1.6s, and a single upper partial that arrives only at the
 * end — so the phase change *resolves* rather than just being loud. Ducks the
 * world bus for 900ms.
 */
const bossPhase = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 1);
  let end = v.blip({
    type: 'sawtooth',
    freq: 55, detune: -14,
    env: ENV.swell(i * 0.34),
    filter: { type: 'lowpass', freq: 160, to: 1300, q: 5 },
    grit: 2,
  });
  end = Math.max(end, v.blip({
    type: 'sawtooth',
    freq: 55, detune: 21,
    env: ENV.swell(i * 0.26),
    filter: { type: 'lowpass', freq: 190, to: 1500, q: 5 },
    grit: 2,
  }));
  end = Math.max(end, v.blip({
    type: 'triangle', freq: 82.4,
    env: ENV.swell(i * 0.16),
    filter: { type: 'lowpass', freq: 900, to: 2600, q: 2 },
  }));
  // Arrives late: the top of the chord only exists in the last third.
  end = Math.max(end, v.blip({
    type: 'sine', freq: 659,
    env: { a: 0.55, d: 0.2, s: 0.5, r: 0.5, peak: i * 0.12 },
    filter: { type: 'bandpass', freq: 2200, q: 3 },
    pan: 0,
  }));
  end = Math.max(end, v.noiseBurst({
    env: { a: 0.5, d: 0.3, s: 0.3, r: 0.5, peak: i * 0.14 },
    filter: { type: 'bandpass', freq: 400, to: 2400, q: 1.2 },
    kind: 'pink',
  }));
  return end;
};

/** Coin / gold. Inharmonic bell partials so it is not mistaken for uiConfirm. */
const gold = (v: Voice, p: VoiceParams): number => v.cluster({
  base: 1320 * st(p),
  type: 'sine',
  spread: 7,
  tilt: 1.5,
  ratios: [1, 2.41, 3.86, 5.9],
  env: ENV.ring(gain(p, 0.24)),
  pan: p.pan ?? 0,
});

/** Relic gained. Three bells, ascending, with a breath of room under them. */
const relicGain = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.55);
  v.room(0.5, 0.3);
  let end = v.t0;
  const notes = [523.25, 659.25, 783.99];
  notes.forEach((f, k) => {
    const e = ENV.ring(i * (0.26 - k * 0.04));
    const cluster = v.cluster({
      base: f, type: 'sine', spread: 6, tilt: 1.6,
      ratios: [1, 2.01, 3.02],
      env: e, pan: (p.pan ?? 0) + (k - 1) * 0.12,
    });
    end = Math.max(end, cluster + k * 0.075);
  });
  return end;
};

/* ------------------------------------------------------------------ *
 * UI
 * ------------------------------------------------------------------ */

/**
 * Menu hover. The quietest voice in the kit and the only one on the `ui` bus.
 *
 * 26ms of a single quiet sine with no transient at all — a hover is not an
 * event, it is the absence of an event's absence, and any percussive content
 * turns sweeping the mouse down a list into a machine gun.
 */
const uiHover = (v: Voice, p: VoiceParams): number => v.blip({
  type: 'sine',
  freq: 1180 * st(p),
  env: { a: 0.004, d: 0.02, s: 0, r: 0.03, peak: gain(p, 0.1) },
  pan: p.pan ?? 0,
  filter: { type: 'lowpass', freq: 3200, q: 0.6 },
});

/** Menu confirm. A rising major third, two partials, no noise. */
const uiConfirm = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.34);
  const a = v.blip({
    type: 'triangle', freq: 523.25 * st(p), env: ENV.thud(i * 0.6),
    pan: -0.08,
    filter: { type: 'lowpass', freq: 4200, q: 0.7 },
  });
  const b = v.blip({
    type: 'triangle', freq: 659.25 * st(p), env: ENV.thud(i * 0.5),
    pan: 0.08,
    filter: { type: 'lowpass', freq: 4600, q: 0.7 },
  });
  return Math.max(a, b + 0.06);
};

/**
 * Menu deny. A minor second, short, with the one noise click in the UI kit —
 * a pure tone reads as a chime and therefore as *agreement*.
 */
const uiDeny = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.3);
  let end = v.blip({
    type: 'square', freq: 233, detune: -18,
    env: { a: 0.003, d: 0.05, s: 0.1, r: 0.09, peak: i * 0.5 },
    filter: { type: 'lowpass', freq: 1500, to: 700, q: 1.4 },
    grit: 1.6,
  });
  end = Math.max(end, v.blip({
    type: 'square', freq: 220, detune: 22,
    env: { a: 0.003, d: 0.05, s: 0.1, r: 0.09, peak: i * 0.45 },
    filter: { type: 'lowpass', freq: 1400, to: 660, q: 1.4 },
    grit: 1.6,
  }));
  end = Math.max(end, v.noiseBurst({
    env: ENV.hit(i * 0.22),
    filter: { type: 'bandpass', freq: 1600, q: 1.2 },
  }));
  return end;
};

/* ------------------------------------------------------------------ *
 * Stings
 * ------------------------------------------------------------------ */

const victory = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.75);
  v.room(0.9, 0.32);
  const chord = [261.63, 392, 523.25, 659.25];
  let end = v.t0;
  chord.forEach((f, k) => {
    const e = ENV.sting(i * (0.2 - k * 0.03));
    end = Math.max(end, v.cluster({
      base: f, type: 'triangle', spread: 5, tilt: 1.7,
      ratios: [1, 2, 3], env: e, pan: (k - 1.5) * 0.09,
    }));
  });
  return end;
};

const defeat = (v: Voice, p: VoiceParams): number => {
  const i = gain(p, 0.7);
  v.room(0.9, 0.3);
  let end = v.blip({
    type: 'sawtooth', freq: 196, to: 98,
    glideAt: v.t0 + 1.1,
    env: { a: 0.06, d: 0.4, s: 0.5, r: 0.7, peak: i * 0.26 },
    filter: { type: 'lowpass', freq: 1400, to: 380, q: 3 },
    grit: 1.8,
  });
  end = Math.max(end, v.blip({
    type: 'sine', freq: 98, detune: -11,
    env: { a: 0.08, d: 0.5, s: 0.4, r: 0.8, peak: i * 0.24 },
  }));
  end = Math.max(end, v.blip({
    type: 'triangle', freq: 261.63, detune: 26,
    env: { a: 0.1, d: 0.5, s: 0.35, r: 0.8, peak: i * 0.14 },
    filter: { type: 'lowpass', freq: 1800, to: 600, q: 2 },
  }));
  return end;
};

/* ------------------------------------------------------------------ *
 * Registry
 * ------------------------------------------------------------------ */

export const VOICES: VoiceDef[] = [
  { id: 'cardDraw', bus: 'sfx', role: 'Card leaves the deck. Fires every draw, every turn.',
    duration: 0.14, cooldown: 0.03, render: cardDraw },
  { id: 'cardPlay', bus: 'sfx', role: 'Card resolves onto the board.',
    duration: 0.34, cooldown: 0.05, render: cardPlay },
  { id: 'hit', bus: 'sfx', role: 'Ordinary damage lands. The most repeated sound in combat.',
    duration: 0.26, cooldown: 0.035, render: hit },
  { id: 'crit', bus: 'sfx', role: 'Critical. Detuned cluster a fifth above `hit` so it separates in a fight.',
    duration: 0.42, cooldown: 0.05, render: crit },
  { id: 'kill', bus: 'sfx', role: 'Enemy dies. Pitch drop is the readable part.',
    duration: 0.6, cooldown: 0.04, render: kill },
  { id: 'towerPlace', bus: 'sfx', role: 'Tower goes down. The loudest positive confirmation.',
    duration: 0.45, cooldown: 0.08, render: towerPlace },

  { id: 'fire.physical', bus: 'sfx', role: 'Warden shot. Dry wood knock.',
    duration: 0.2, cooldown: 0.05, render: towerFire('physical') },
  { id: 'fire.fire', bus: 'sfx', role: 'Pyromancer shot. Downward-sweeping buzz.',
    duration: 0.3, cooldown: 0.05, render: towerFire('fire') },
  { id: 'fire.frost', bus: 'sfx', role: 'Frostbinder shot. High inharmonic chime.',
    duration: 0.55, cooldown: 0.05, render: towerFire('frost') },
  { id: 'fire.lightning', bus: 'sfx', role: 'Lightning shot. Bright bandpassed crack.',
    duration: 0.24, cooldown: 0.05, render: towerFire('lightning') },
  { id: 'fire.poison', bus: 'sfx', role: 'Poison shot. Soft detuned pair.',
    duration: 0.3, cooldown: 0.05, render: towerFire('poison') },
  { id: 'fire.arcane', bus: 'sfx', role: 'Arcanist shot. Unstable upward sweep.',
    duration: 0.5, cooldown: 0.05, render: towerFire('arcane') },
  { id: 'fire.holy', bus: 'sfx', role: 'Holy shot. Stacked fifths.',
    duration: 0.55, cooldown: 0.05, render: towerFire('holy') },
  { id: 'fire.void', bus: 'sfx', role: 'Void shot. Slow detuned sub.',
    duration: 0.5, cooldown: 0.05, render: towerFire('void') },

  { id: 'leak', bus: 'sfx', role: 'A life is lost. The only dissonant voice in the kit.',
    duration: 0.8, cooldown: 0.2, duckMs: 200, render: leak },
  { id: 'waveStart', bus: 'sfx', role: 'Wave begins. Horn over a frame drum; ducks 420ms.',
    duration: 1.1, cooldown: 0.5, duckMs: 420, render: waveStart },
  { id: 'waveEnd', bus: 'sfx', role: 'Wave cleared. Deliberately anticlimactic.',
    duration: 0.6, cooldown: 0.2, render: waveEnd },
  { id: 'bossPhase', bus: 'sfx', role: 'Boss phase change. Loudest and longest; ducks 900ms.',
    duration: 1.9, cooldown: 1.0, duckMs: 900, render: bossPhase },

  { id: 'gold', bus: 'ui', role: 'Gold gained. Inharmonic bell so it is not the confirm sound.',
    duration: 0.6, cooldown: 0.06, render: gold },
  { id: 'relicGain', bus: 'ui', role: 'Relic acquired. Three ascending bells.',
    duration: 1.0, cooldown: 0.3, render: relicGain },

  { id: 'ui.hover', bus: 'ui', role: 'Menu hover. No transient, by design.',
    duration: 0.09, cooldown: 0.04, render: uiHover },
  { id: 'ui.confirm', bus: 'ui', role: 'Menu confirm. Rising major third.',
    duration: 0.3, cooldown: 0.06, render: uiConfirm },
  { id: 'ui.deny', bus: 'ui', role: 'Menu deny. Minor second plus one click.',
    duration: 0.24, cooldown: 0.06, render: uiDeny },

  { id: 'sting.victory', bus: 'music', role: 'Run won. Four-note chord, 900ms room.',
    duration: 2.4, cooldown: 1.0, duckMs: 0, render: victory },
  { id: 'sting.defeat', bus: 'music', role: 'Run lost. Falling sub with a detuned third.',
    duration: 2.6, cooldown: 1.0, duckMs: 0, render: defeat },
];

export const VOICE_BY_ID: ReadonlyMap<string, VoiceDef> = new Map(VOICES.map((v) => [v.id, v]));

/** Total number of entries `tools/audioscan.mjs` must prove non-silent. */
export const VOICE_COUNT = VOICES.length;

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

/** `intensity` → gain, with a floor so a quiet call is quiet, never silent. */
function gain(p: VoiceParams, atFull: number): number {
  const i = p.intensity ?? 1;
  return atFull * (0.35 + 0.65 * Math.max(0, Math.min(1, i)));
}

/** Semitone offset from game state. */
function st(p: VoiceParams): number {
  return Math.pow(2, (p.semitone ?? 0) / 12);
}