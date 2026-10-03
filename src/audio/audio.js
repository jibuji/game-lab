/**
 * Audio: every sound in the game, synthesised at runtime with WebAudio.
 *
 * There are no audio files. Two reasons that is the right call here rather than
 * a limitation: the whole game is procedural, and a tower-defence level is
 * hundreds of tiny repeated events (a pea every 1.4 s per shooter, a plant, a
 * splat) where synthesis gives per-event variation that a single sample cannot.
 *
 * Two halves:
 *   - SFX  : short, characterful, one-shots. These carry most of the feel.
 *   - Music: a scheduled loop with bass, chords, melody and light percussion,
 *            in a jaunty acoustic-jazz key, plus a variant that kicks in for
 *            huge waves.
 *
 * The music scheduler uses the standard WebAudio lookahead pattern: a coarse
 * timer wakes up often and schedules notes a little way ahead on the audio
 * clock, so timing never depends on the render loop or on frame rate.
 */

/* ------------------------------------------------------------------ */
/* note helpers                                                        */
/* ------------------------------------------------------------------ */

const A4 = 440;
/** MIDI note number -> Hz. 69 is A4. */
const hz = (midi) => A4 * Math.pow(2, (midi - 69) / 12);

const SCALE_MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** Build a scale degree (can go out of range, for walking bass) -> MIDI. */
function deg(root, degree) {
  const octave = Math.floor(degree / SCALE_MAJOR.length);
  const idx = ((degree % SCALE_MAJOR.length) + SCALE_MAJOR.length) % SCALE_MAJOR.length;
  return root + octave * 12 + SCALE_MAJOR[idx];
}

const CHORD_QUALITIES = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dom7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dim: [0, 3, 6],
  sus4: [0, 5, 7],
};

/* ------------------------------------------------------------------ */
/* engine                                                              */
/* ------------------------------------------------------------------ */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.noiseBuffer = null;

    this.enabled = true;
    this.musicEnabled = true;
    this.volume = 0.55;
    this.sfxVolume = 0.9;
    this.musicVolume = 0.34;

    /** name -> last play time, so a volley of 12 peas is not 12 identical blasts */
    this._last = new Map();
    /** active voices, so stopMusic() can silence everything */
    this._voices = new Set();

    this._schedulerId = null;
    this._nextNoteTime = 0;
    this._step = 0;
    this._track = null;
    this._trackName = null;
  }

  /* ---------------- lifecycle ---------------- */

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    this.master.connect(ctx.destination);

    // A gentle limiter keeps a wall of simultaneous peas from clipping.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 22;
    comp.ratio.value = 8;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    comp.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(comp);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.musicBus.connect(comp);

    // One second of white noise, reused by every percussive sound.
    const len = Math.floor(ctx.sampleRate * 1.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    return ctx;
  }

  resume() {
    const ctx = this.ensure();
    if (ctx && ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.enabled ? this.volume : 0;
    return this.volume;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.master) this.master.gain.value = this.enabled ? this.volume : 0;
    return this.enabled;
  }

  /** Throttle: return false if this sound played too recently to be worth it. */
  throttle(name, ms) {
    const now = performance.now();
    const last = this._last.get(name) ?? -1e9;
    if (now - last < ms) return false;
    this._last.set(name, now);
    return true;
  }

  /* ---------------- primitive voices ---------------- */

  /** One oscillator note with an ADSR-ish envelope and optional glide. */
  tone({
    freq,
    freqTo = null,
    type = "triangle",
    time = 0,
    dur = 0.2,
    gain = 0.2,
    attack = 0.005,
    release = null,
    bus = null,
    detune = 0,
    filter = null,
    q = 1,
  }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = time || ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (freqTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t + dur);
    if (detune) osc.detune.value = detune;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    const rel = release ?? Math.min(0.12, dur * 0.4);
    g.gain.setValueAtTime(g.gain.value, t + Math.max(attack, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    let node = osc;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter.type ?? "lowpass";
      f.frequency.setValueAtTime(filter.freq ?? 1200, t);
      if (filter.freqTo) f.frequency.exponentialRampToValueAtTime(filter.freqTo, t + dur);
      f.Q.value = q;
      node.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(bus || this.sfxBus);

    osc.start(t);
    osc.stop(t + dur + 0.02);
    this._voices.add(osc);
    osc.onended = () => this._voices.delete(osc);
  }

  /** Filtered noise burst — percussion, splats, scrapes, explosions. */
  noise({
    time = 0,
    dur = 0.12,
    gain = 0.2,
    type = "bandpass",
    freq = 1200,
    freqTo = null,
    q = 1,
    bus = null,
  }) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const t = time || ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, freqTo), t + dur);
    f.Q.value = q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(f).connect(g);
    g.connect(bus || this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
    this._voices.add(src);
    src.onended = () => this._voices.delete(src);
  }

  /* ---------------- SFX library ---------------- */

  play(name) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || ctx.state === "suspended") return;
    const spec = SOUNDS[name];
    if (!spec) return;
    if (!this.throttle(name, spec.minGap ?? 35)) return;

    const t = ctx.currentTime + 0.001;
    // Per-event pitch variation keeps repeated sounds from sounding mechanical.
    const vary = spec.vary ?? 0;
    const jitter = vary ? 1 + (Math.random() * 2 - 1) * vary : 1;
    spec.play(this, t, jitter);
  }

  /* ---------------- music ---------------- */

  /**
   * Start a looping track. Replaces whatever was playing.
   * Tracks: "lawn" (calm play), "huge" (the wave-alarm variant), "menu", "win".
   */
  startMusic(name = "lawn") {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this._trackName === name && this._schedulerId) return;
    this.stopMusic();
    this._trackName = name;
    this._track = TRACKS[name] ?? TRACKS.lawn;
    this._step = 0;
    this._nextNoteTime = ctx.currentTime + 0.08;
    this._schedulerId = setInterval(() => this._schedule(), 25);
  }

  stopMusic() {
    if (this._schedulerId) clearInterval(this._schedulerId);
    this._schedulerId = null;
    this._track = null;
    this._trackName = null;
  }

  setMusicEnabled(on) {
    this.musicEnabled = on;
    if (this.musicBus) this.musicBus.gain.value = on ? this.musicVolume : 0;
    return this.musicEnabled;
  }

  /** Lookahead scheduler: wake often, schedule a little ahead, on the audio clock. */
  _schedule() {
    const ctx = this.ctx;
    if (!ctx || !this._track) return;
    const lookahead = 0.18;
    while (this._nextNoteTime < ctx.currentTime + lookahead) {
      const stepDur = 60 / this._track.bpm / this._track.stepsPerBeat;
      this._track.step(this, this._step, this._nextNoteTime, stepDur);
      this._nextNoteTime += stepDur;
      this._step++;
    }
  }

  /* ---------------- music voices ---------------- */

  /** Walking bass note — the spine of the groove. */
  bassNote(root, degree, time, dur, gain = 0.5) {
    this.tone({
      freq: hz(deg(root, degree)),
      type: "triangle",
      time,
      dur,
      gain,
      bus: this.musicBus,
      filter: { type: "lowpass", freq: 620 },
    });
  }

  /** Strummed chord, slightly detuned so it shimmers instead of sits. */
  chord(root, quality, time, dur, gain = 0.11) {
    const notes = CHORD_QUALITIES[quality] ?? CHORD_QUALITIES.maj;
    notes.forEach((iv, i) => {
      this.tone({
        freq: hz(root + iv),
        type: "sawtooth",
        time: time + i * 0.012,
        dur,
        gain: gain * (1 - i * 0.12),
        detune: (i % 2 ? 5 : -5),
        bus: this.musicBus,
        filter: { type: "lowpass", freq: 1500, freqTo: 700 },
      });
    });
  }

  /** Short plucked melody note — the "guitar" on top. */
  pluck(root, degree, time, dur, gain = 0.16) {
    this.tone({
      freq: hz(deg(root, degree)),
      type: "triangle",
      time,
      dur,
      gain,
      attack: 0.004,
      bus: this.musicBus,
      filter: { type: "lowpass", freq: 3000, freqTo: 900 },
    });
  }

  /** A single brush/rim tick. */
  tick(time, gain = 0.05, freq = 5200) {
    this.noise({ time, dur: 0.045, gain, type: "highpass", freq, bus: this.musicBus });
  }

  /** A swung kick. */
  kick(time, gain = 0.4) {
    this.tone({
      freq: 110,
      freqTo: 46,
      type: "sine",
      time,
      dur: 0.17,
      gain,
      bus: this.musicBus,
    });
  }
}

/* ------------------------------------------------------------------ */
/* SFX definitions                                                     */
/* ------------------------------------------------------------------ */

const SOUNDS = {
  /* ---- plants ---- */
  shoot: {
    minGap: 55,
    vary: 0.07,
    play(a, t, j) {
      a.tone({ freq: 900 * j, freqTo: 320 * j, type: "square", time: t, dur: 0.075, gain: 0.1 });
      a.noise({ time: t, dur: 0.05, gain: 0.05, freq: 2400 * j, freqTo: 900, q: 0.8 });
    },
  },
  frozen: {
    minGap: 70,
    vary: 0.06,
    play(a, t, j) {
      a.tone({ freq: 1500 * j, freqTo: 2400 * j, type: "triangle", time: t, dur: 0.16, gain: 0.07 });
      a.noise({ time: t, dur: 0.18, gain: 0.035, type: "highpass", freq: 4000 });
    },
  },
  plant: {
    minGap: 45,
    play(a, t) {
      a.tone({ freq: 260, freqTo: 150, type: "sine", time: t, dur: 0.14, gain: 0.16 });
      a.noise({ time: t, dur: 0.13, gain: 0.07, type: "lowpass", freq: 900, freqTo: 300 });
    },
  },
  shovel: {
    minGap: 60,
    play(a, t) {
      a.noise({ time: t, dur: 0.18, gain: 0.12, type: "bandpass", freq: 2600, freqTo: 700, q: 1.2 });
    },
  },
  sunflower: {
    minGap: 90,
    play(a, t) {
      // A small rising sparkle when a sunflower pays out.
      [0, 4, 7].forEach((iv, i) => {
        a.tone({ freq: hz(72 + iv), type: "sine", time: t + i * 0.05, dur: 0.16, gain: 0.07 });
      });
    },
  },
  // Newspaper zombie drops its paper and speeds up. Referenced by zombies.js as
  // "enrage"; it did not exist in SOUNDS at all, so the call was a silent
  // no-op at the exact moment the level is meant to tell you something changed.
  enrage: {
    minGap: 400,
    vary: 0.1,
    play(a, t, j) {
      a.noise({ time: t, dur: 0.28, gain: 0.22, type: "highpass", freq: 900 * j, freqTo: 2400 });
      a.tone({ time: t, dur: 0.4, gain: 0.18, type: "sawtooth", freq: 180 * j, freqTo: 620 });
      a.tone({ time: t + 0.06, dur: 0.34, gain: 0.14, type: "square", freq: 240 * j, freqTo: 700 });
    },
  },
  chomp: {
    minGap: 120,
    vary: 0.1,
    play(a, t, j) {
      a.noise({ time: t, dur: 0.09, gain: 0.16, type: "bandpass", freq: 700 * j, freqTo: 220, q: 1.4 });
      a.noise({ time: t + 0.11, dur: 0.09, gain: 0.14, type: "bandpass", freq: 600 * j, freqTo: 180, q: 1.4 });
    },
  },
  explode: {
    minGap: 80,
    play(a, t) {
      a.noise({ time: t, dur: 0.55, gain: 0.34, type: "lowpass", freq: 2600, freqTo: 120 });
      a.tone({ freq: 150, freqTo: 38, type: "sine", time: t, dur: 0.5, gain: 0.3 });
      a.tone({ freq: 70, freqTo: 30, type: "square", time: t + 0.02, dur: 0.35, gain: 0.14 });
    },
  },

  /* ---- sun / economy ---- */
  sun: {
    minGap: 50,
    vary: 0.04,
    play(a, t, j) {
      // The classic bright "ching" when sun is picked up.
      [0, 7, 12, 16].forEach((iv, i) => {
        a.tone({ freq: hz(76 + iv) * j, type: "sine", time: t + i * 0.035, dur: 0.2, gain: 0.075 });
      });
    },
  },

  /* ---- hits ---- */
  splat: {
    minGap: 45,
    vary: 0.12,
    play(a, t, j) {
      a.noise({ time: t, dur: 0.07, gain: 0.09, type: "bandpass", freq: 1800 * j, freqTo: 500, q: 0.9 });
    },
  },
  armorBreak: {
    minGap: 90,
    vary: 0.09,
    play(a, t, j) {
      // Metal: a bright inharmonic ring plus a clank.
      [1830, 2570, 3410].forEach((f, i) => {
        a.tone({ freq: f * j, type: "square", time: t, dur: 0.3 - i * 0.07, gain: 0.035 });
      });
      a.noise({ time: t, dur: 0.13, gain: 0.14, type: "highpass", freq: 2600 });
    },
  },
  fire: {
    minGap: 60,
    play(a, t) {
      a.noise({ time: t, dur: 0.3, gain: 0.09, type: "bandpass", freq: 900, freqTo: 2600, q: 0.7 });
    },
  },

  /* ---- zombies ---- */
  groan: {
    minGap: 320,
    vary: 0.22,
    play(a, t, j) {
      const f = 95 * j;
      a.tone({
        freq: f,
        freqTo: f * 0.72,
        type: "sawtooth",
        time: t,
        dur: 0.75,
        gain: 0.06,
        filter: { type: "lowpass", freq: 700, freqTo: 300 },
      });
      a.tone({ freq: f * 1.5, freqTo: f * 1.1, type: "triangle", time: t + 0.05, dur: 0.6, gain: 0.025 });
    },
  },
  gulp: {
    // PLANT_DAMAGED fires once per chewing TICK, not once per bite — measured 181
    // times in 140 seconds, which made the chew sample the most common sound in
    // the game and left it never letting up. A long gap turns a machine-gun into
    // an occasional wet crunch you register without noticing.
    minGap: 1400,
    vary: 0.35,
    play(a, t) {
      a.tone({ freq: 240, freqTo: 70, type: "sawtooth", time: t, dur: 0.28, gain: 0.1, filter: { type: "lowpass", freq: 900, freqTo: 260 } });
    },
  },

  /* ---- board ---- */
  mower: {
    minGap: 300,
    play(a, t) {
      // A sustained rattle rather than a one-shot.
      a.noise({ time: t, dur: 1.6, gain: 0.13, type: "bandpass", freq: 420, freqTo: 260, q: 0.8 });
      a.tone({ freq: 88, type: "sawtooth", time: t, dur: 1.6, gain: 0.06, filter: { type: "lowpass", freq: 420 } });
      for (let i = 0; i < 10; i++) a.tick(t + i * 0.15, 0.02, 1400);
    },
  },
  mowerStart: {
    minGap: 300,
    play(a, t) {
      a.tone({ freq: 700, freqTo: 180, type: "square", time: t, dur: 0.28, gain: 0.12 });
      a.noise({ time: t, dur: 0.3, gain: 0.12, type: "lowpass", freq: 1200, freqTo: 300 });
    },
  },

  /* ---- waves ---- */
  waveStart: {
    minGap: 500,
    play(a, t) {
      // A jaunty two-note stab.
      [0, 7].forEach((iv, i) => {
        a.tone({ freq: hz(60 + iv), type: "sawtooth", time: t + i * 0.13, dur: 0.3, gain: 0.12, filter: { type: "lowpass", freq: 2200, freqTo: 800 } });
      });
    },
  },
  hugeWave: {
    minGap: 500,
    play(a, t) {
      // Lower, longer, and clearly meant to make you look up.
      [0, 3, 7, 10].forEach((iv, i) => {
        a.tone({
          freq: hz(45 + iv),
          type: "sawtooth",
          time: t + i * 0.16,
          dur: 0.7,
          gain: 0.13,
          filter: { type: "lowpass", freq: 1800, freqTo: 500 },
        });
      });
      a.noise({ time: t, dur: 1.1, gain: 0.1, type: "lowpass", freq: 400, freqTo: 120 });
      a.tone({ freq: 55, freqTo: 41, type: "sine", time: t, dur: 1.2, gain: 0.16 });
    },
  },

  /* ---- outcomes ---- */
  lose: {
    minGap: 500,
    play(a, t) {
      [0, -2, -5, -9].forEach((iv, i) => {
        a.tone({
          freq: hz(64 + iv),
          type: "sawtooth",
          time: t + i * 0.19,
          dur: 0.5,
          gain: 0.13,
          filter: { type: "lowpass", freq: 1600, freqTo: 400 },
        });
      });
    },
  },
  win: {
    minGap: 500,
    play(a, t) {
      [0, 4, 7, 12, 16, 19].forEach((iv, i) => {
        a.tone({ freq: hz(60 + iv), type: "triangle", time: t + i * 0.11, dur: 0.42, gain: 0.12 });
      });
      a.noise({ time: t, dur: 1.1, gain: 0.07, type: "highpass", freq: 3000 });
    },
  },
  click: {
    minGap: 30,
    play(a, t) {
      a.tone({ freq: 1200, freqTo: 700, type: "square", time: t, dur: 0.045, gain: 0.07 });
    },
  },
  deny: {
    minGap: 140,
    play(a, t) {
      a.tone({ freq: 220, type: "square", time: t, dur: 0.09, gain: 0.09 });
      a.tone({ freq: 165, type: "square", time: t + 0.09, dur: 0.12, gain: 0.09 });
    },
  },
};

/* ------------------------------------------------------------------ */
/* music tracks                                                        */
/* ------------------------------------------------------------------ */

/**
 * Each track is a step sequencer. `stepsPerBeat` 4 means sixteenth notes at the
 * stated BPM. Written as data so a track can be auditioned by ear in seconds.
 */
const TRACKS = {
  /**
   * "lawn" — the main loop. Bright, bouncy, 8-bar I-V-vi-IV with a walking bass,
   * off-beat chords and a syncopated melody. Deliberately not tense: the point
   * is that it stays out of the way while the player is making decisions.
   */
  lawn: {
    bpm: 116,
    stepsPerBeat: 4,
    bar: 16,
    progression: [
      { root: 60, quality: "maj7", degree: 0 },
      { root: 65, quality: "dom7", degree: 0 },
      { root: 67, quality: "min7", degree: 0 },
      { root: 62, quality: "maj7", degree: 0 },
    ],
    /** Melodic hook, in scale degrees; null is a rest. Two bars, repeated. */
    melody: [
      4, null, 6, 7, null, 6, 4, null,
      2, null, 4, null, 6, null, 4, 2,
    ],
    step(a, i, time, dur) {
      const T = TRACKS.lawn;
      const bar = Math.floor(i / T.bar);
      const s = i % T.bar;
      const chord = T.progression[bar % T.progression.length];

      // Walking bass: root, fifth, third, approach note.
      const bassPattern = [0, 4, 2, 6];
      if (s % 2 === 0) {
        const beat = s / 2;
        a.bassNote(chord.root, chord.degree + bassPattern[beat % 4] - 2, time, dur * 1.7, 0.34);
      }

      // Off-beat chord stabs.
      if (s % 4 === 2) a.chord(chord.root, chord.quality, time, dur * 2.2, 0.075);

      // Melody on the "and" of beats.
      const mel = T.melody[s];
      if (mel !== null && mel !== undefined) a.pluck(chord.root + 12, mel, time, dur * 1.6, 0.13);

      // Light kit: kick on 1 and 3, tick on every off-beat.
      if (s === 0 || s === 8) a.kick(time, 0.26);
      if (s % 4 === 2) a.tick(time, 0.028);
      if (s === 4 || s === 12) a.tick(time, 0.018, 3800);
    },
  },

  /**
   * "huge" — the wave-alarm variant. Same key, but the harmony turns to minor,
   * the bass doubles up in octaves and a low pedal sits under it. It has to read
   * as "this is worse" within half a second of starting.
   */
  huge: {
    bpm: 116,
    stepsPerBeat: 4,
    bar: 16,
    step(a, i, time, dur) {
      const s = i % 16;
      const root = s < 8 ? 57 : 55; // Cm, then a semitone down for the turn
      if (s % 2 === 0) a.bassNote(root, [0, 0, 4, 0][(s / 2) % 4], time, dur * 1.6, 0.4);
      if (s % 4 === 0) a.chord(root, "min", time, dur * 3.2, 0.08);
      if (s === 0 || s === 8) a.kick(time, 0.34);
      if (s % 2 === 0) a.tick(time, 0.02, 2600);
    },
  },

  /** "menu" — slower, sparser, no drums. Sits under a title screen. */
  menu: {
    bpm: 84,
    stepsPerBeat: 4,
    bar: 16,
    step(a, i, time, dur) {
      const s = i % 16;
      const root = s < 8 ? 60 : 65;
      if (s % 8 === 0) a.chord(root, "maj7", time, dur * 7, 0.085);
      if (s === 4 || s === 12) a.pluck(root + 12, s < 8 ? 4 : 2, time, dur * 3, 0.1);
      if (s % 16 === 0) a.bassNote(root, 0, time, dur * 5, 0.26);
    },
  },

  /** "win" — a short triumphant turnaround, then silence. */
  win: {
    bpm: 128,
    stepsPerBeat: 4,
    bar: 16,
    step(a, i, time, dur) {
      if (i >= 32) {
        a.stopMusic();
        return;
      }
      const s = i % 16;
      const root = 60;
      const notes = [0, 4, 7, 12, 7, 4, 0, null];
      const n = notes[s];
      if (n !== null && n !== undefined) a.pluck(root + 12, [0, 2, 4, 7, 4, 2, 0, 0][s], time, dur * 1.5, 0.15);
      if (s % 4 === 0) a.chord(root, "maj", time, dur * 3, 0.09);
      if (s === 0 || s === 8) a.kick(time, 0.24);
      if (s % 4 === 2) a.tick(time, 0.03);
    },
  },
};

export const audio = new AudioEngine();
export default audio;
