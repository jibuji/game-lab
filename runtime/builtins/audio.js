// builtin/audio — the sound of the game, synthesised.
//
// Nothing in assets/ is committed (the tree is text-first), so every clip the game names in
// scripts/lib/data/*.yml is BUILT here out of oscillators, filtered noise and envelopes. No file is
// ever fetched, nothing is downloaded, and the whole soundtrack costs a few kilobytes of code.
//
//   SOUNDS            clip path -> one-shot recipe   (ctx, out, t0, opts)
//   createEngineVoice a continuous diesel: never restarts, every parameter is ramped
//   createLoopVoice   a looping bed on a moving object (missile whistle, smoke hiss)
//   createAmbience    birdsong and leaves, one bed for the place
//   createMusic       a lookahead sequencer: bass line, chord bed, drums
//
// Every function here is context-agnostic: it builds nodes on whatever BaseAudioContext it is handed,
// which is what lets the debug path render a clip through an OfflineAudioContext and measure it.
//
// The mix (see runtime/engine/audio.js for the buses): the engine sits around -22 dBFS RMS, one-shots
// peak at -3..-6 dBFS, the music lives under both and ducks when something loud happens.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a = 1, b) => (b == null ? Math.random() * a : a + Math.random() * (b - a));
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// ---------------------------------------------------------------------------------------------
// toolkit
// ---------------------------------------------------------------------------------------------

// A loopable noise bed. The wrap is crossfaded into itself so a looping source never ticks at the seam.
function noiseBuffer(ctx, kind = "white") {
  const store = (ctx.__tankNoise ??= {});
  if (store[kind]) return store[kind];
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  if (kind === "brown") {
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = clamp(last * 3.4, -1, 1); }
  } else if (kind === "pink") {
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
  } else {
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  const fade = Math.min(4096, len >> 3);
  for (let i = 0; i < fade; i++) { const t = i / fade; d[len - fade + i] = d[len - fade + i] * (1 - t) + d[i] * t; }
  return (store[kind] = buf);
}

// A stopped, looping noise bed. The caller starts it exactly once, at its own time.
function noiseSource(ctx, kind = "white") {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, kind);
  src.loop = true;
  return src;
}

function biquad(ctx, type, f, q = 1) {
  const b = ctx.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q;
  return b;
}

function gainOf(ctx, v) { const g = ctx.createGain(); g.gain.value = v; return g; }

// A soft/hard saturator: k = 0 is clean, 4 is warm, 30 is a chainsaw.
function shaperCurve(k) {
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); }
  return c;
}

function waveshaper(ctx, k) {
  const w = ctx.createWaveShaper();
  w.curve = shaperCurve(k);
  w.oversample = "2x";
  return w;
}

// Percussive envelope: silence -> peak in `a`, gone in `a + d`. Never touches zero (exponential ramps can't).
function env(param, t, peak, a, d) {
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(Math.max(0.0002, peak), t + a);
  param.exponentialRampToValueAtTime(0.0001, t + a + d);
}

// A struck/pitched partial. `o.rate` (the caller's `pitch`) transposes and stretches, so one recipe
// covers a whole family of sizes.
function tone(ctx, out, o, s) {
  const r = o?.rate ?? 1, R = 1 / r, t = s.t;
  const osc = ctx.createOscillator();
  osc.type = s.type ?? "sine";
  if (s.detune) osc.detune.value = s.detune;
  const f0 = Math.max(8, (s.f0 ?? 220) * r);
  osc.frequency.setValueAtTime(f0, t);
  if (s.f1 != null && s.f1 !== s.f0) {
    const f1 = Math.max(8, s.f1 * r);
    if (s.sweep === "lin") osc.frequency.linearRampToValueAtTime(f1, t + (s.dur ?? 0.2) * R);
    else osc.frequency.exponentialRampToValueAtTime(f1, t + (s.dur ?? 0.2) * R);
  }
  const g = ctx.createGain();
  env(g.gain, t, s.peak ?? 0.2, s.a ?? 0.003, (s.dur ?? 0.2) * R);
  let node = osc;
  if (s.filter) { const b = biquad(ctx, s.filter.type ?? "lowpass", (s.filter.f ?? 800) * r, s.filter.q ?? 1); node.connect(b); node = b; }
  node.connect(g).connect(out);
  osc.start(t); osc.stop(t + (s.dur ?? 0.2) * R + 0.05);
  return { osc, gain: g, end: t + (s.dur ?? 0.2) * R + 0.05 };
}

// A shaped slice of noise: the transients, the debris, the wind, the whooshes.
function burst(ctx, out, o, s) {
  const r = o?.rate ?? 1, R = 1 / r, t = s.t, dur = (s.dur ?? 0.2) * R;
  const src = noiseSource(ctx, s.kind ?? "white");        // started below, once, at this voice's time
  const b = biquad(ctx, s.type ?? "lowpass", Math.max(20, (s.f0 ?? 800) * r), s.q ?? 1);
  if (s.f1 != null) b.frequency.exponentialRampToValueAtTime(Math.max(20, s.f1 * r), t + dur);
  const g = ctx.createGain();
  env(g.gain, t, s.peak ?? 0.2, s.a ?? 0.002, dur);
  src.connect(b).connect(g);
  if (s.pan) { const p = ctx.createStereoPanner(); p.pan.value = clamp(s.pan, -1, 1); g.connect(p).connect(out); }
  else g.connect(out);
  src.start(t); src.stop(t + dur + 0.05);
  return { src, gain: g, end: t + dur + 0.05 };
}

// A partial of a struck plate: inharmonic, each with its own decay. The clang family is built from these.
function metal(ctx, out, o, { t, f, peak = 0.1, dur = 0.4, type = "sine", a = 0.001 }) {
  return tone(ctx, out, o, { t, type, f0: f, peak, dur, a });
}

// A tiny deterministic noise source, so the space below every boom is the same space every time.
export function makeSpace(ctx, { seconds = 1.05, decay = 3.4, wet = 0.22 } = {}) {
  if (ctx.__tankSpace) return ctx.__tankSpace;
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 0x2f6e2b1;
  const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed / 0x7fffffff) * 2 - 1; };
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = next() * Math.pow(1 - i / len, decay);
  }
  const conv = ctx.createConvolver();
  conv.buffer = ir;
  const wetGain = gainOf(ctx, wet);
  conv.connect(wetGain);
  const send = gainOf(ctx, 1);
  send.connect(conv);
  // `out` is the wet gain's own input node: the engine connects it to the sfx bus exactly once, the
  // first time the space is made, so every recipe that asks for `space.send` lands in the same room.
  const space = { send, out: wetGain, wet: wetGain.gain, conv };
  ctx.__tankSpace = space;
  return space;
}

const clipName = (p) => String(p ?? "").split("/").pop().replace(/\.mp3$/, "");

// The mix table: how loud each sound sits before the caller's own `volume` is applied, trimmed so no
// recipe peaks above about -2 dBFS on its own. The limiter downstream is a safety net, not a shaper —
// letting it squash the booms would flatten exactly the transients that make them read.
export const TRIM = {
  "sfx-tank-cannon-fire-deep-boom-with-metallic-ring": 0.68,
  "sfx-tank-shell-explosion-hitting-steel-armor-clang": 0.5,
  "sfx-shell-slamming-into-your-tank-armor-close-heavy-boom-with-metal-ring": 0.6,
  "sfx-tank-shell-explosion-in-dirt-thud": 0.6,
  "sfx-heavy-steel-tank-landing-thump-on-dirt-with-suspension-clank": 0.6,
  "sfx-landmine-explosion-big-deep-boom-with-debris": 0.6,
  "sfx-energy-shield-power-up-hum-rising": 0.75,
  "sfx-energy-shield-shatter-glassy-pop": 0.7,
  "sfx-rocket-booster-ignition-roar-whoosh": 0.8,
  "sfx-homing-missile-launch-hiss-and-lock-beep": 0.7,
  "sfx-tank-tracks-skidding-on-oil-screech-spin": 2.5,     // it measured at -16 dBFS: far too shy
  "sfx-arcade-lap-complete-bright-two-note-chime": 2.0,    // and this at -10
  "sfx-arcade-final-lap-alert-bell-triple-ring": 0.7,
  "sfx-arcade-victory-jingle-brass-drums-first-place": 0.7,
  "sfx-arcade-respawn-whoosh-bright-rising-chime": 2.0,    // and this at -12
};

export const trimOf = (path) => TRIM[clipName(path)] ?? 1;

// ---------------------------------------------------------------------------------------------
// the engine — a continuous voice, never restarted
// ---------------------------------------------------------------------------------------------
//
// A diesel is a low body tone, a hard broadband clatter at the firing rate, induction air that opens
// with the throttle, a turbo whistle, the road rolling under the tracks, and (on boost) a saturated
// roar on top. Every one of those is a permanently running node whose parameters are RAMPED, so
// crossing zero speed or dropping the throttle is a slide, not a restart, and there is no click.

export function createEngineVoice(ctx, dest, opts = {}) {
  const full = opts.full !== false;
  const now = ctx.currentTime;
  const S = 0.055;                                    // setTargetAtTime constant: ~60 ms to settle

  const out = gainOf(ctx, 0);
  const pan = ctx.createStereoPanner();
  out.connect(pan).connect(dest);

  const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(now); return o; };
  const gn = (v) => gainOf(ctx, v);
  const voice = { kind: full ? "engine" : "engine-light", ctx, nodes: {}, out, pan, startedAt: now, stops: 0 };

  const rumble = osc("sine", 22), gRumble = gn(0);
  rumble.connect(gRumble).connect(out);

  const body = osc("sawtooth", 46), bodyDrive = waveshaper(ctx, 3.2), bodyLp = biquad(ctx, "lowpass", 300, 1.1), gBody = gn(0);
  body.connect(bodyDrive).connect(bodyLp).connect(gBody).connect(out);

  const clatter = osc("triangle", 10), clatterBp = biquad(ctx, "bandpass", 1600, 2.4), gClatter = gn(0);
  clatter.connect(clatterBp).connect(gClatter).connect(out);

  const air = noiseSource(ctx, "white"), airHp = biquad(ctx, "highpass", 520, 0.7), airLp = biquad(ctx, "lowpass", 1200, 0.8), gAir = gn(0);
  air.start(now);
  air.connect(airHp).connect(airLp).connect(gAir).connect(out);

  const track = noiseSource(ctx, "brown"), trackLp = biquad(ctx, "lowpass", 400, 0.7), gTrack = gn(0);
  track.start(now);
  track.connect(trackLp).connect(gTrack).connect(out);

  let turboBp, gTurbo, whistle, gWhistle, roar, roarDrive, roarLp, gRoar;
  if (full) {
    turboBp = biquad(ctx, "bandpass", 2200, 6);
    gTurbo = gn(0);
    const tn = noiseSource(ctx, "white");
    tn.start(now);
    tn.connect(turboBp).connect(gTurbo).connect(out);

    whistle = osc("sine", 1500);
    gWhistle = gn(0);
    whistle.connect(gWhistle).connect(out);

    roar = osc("sawtooth", 92);
    roarDrive = waveshaper(ctx, 16);
    roarLp = biquad(ctx, "lowpass", 900, 1.4);
    gRoar = gn(0);
    roar.connect(roarDrive).connect(roarLp).connect(gRoar).connect(out);
  }

  Object.assign(voice.nodes, { rumble, gRumble, body, gBody, bodyLp, clatter, clatterBp, gClatter, airLp, trackLp, gAir, gTrack, gTurbo, gWhistle, gRoar });

  let fire = 10, nextClack = now + 0.05, clackOn = 0, lastGain = 0, o_rate = 1;

  // The diesel clatter: individual knocks, not an amplitude-modulated hiss. Randomised in level and
  // brightness, with the occasional doubled knock of a cylinder misfiring.
  function clack(t) {
    if (t < now) t = now;
    const g = 0.09 * (0.6 + Math.random() * 0.9) * (0.7 + 0.5 * clackOn);
    const f = 1250 * o_rate * (0.8 + Math.random() * 0.5);
    burst(ctx, gClatter, null, { t, dur: 0.028 / o_rate, peak: g, a: 0.0006, type: "bandpass", f0: f, q: 1.8, kind: "white" });
    if (Math.random() < 0.16) burst(ctx, gClatter, null, { t: t + 0.019 / o_rate, dur: 0.02 / o_rate, peak: g * 0.7, a: 0.0006, type: "bandpass", f0: f * 1.2, q: 1.8, kind: "white" });
  }
  function pump(until) {
    if (clackOn <= 0.02) { nextClack = Math.max(nextClack, ctx.currentTime); return; }
    let guard = 0;
    while (nextClack < until && guard++ < 400) { clack(nextClack); nextClack += (1 / fire) * (0.86 + Math.random() * 0.28); }
  }

  voice.update = (p) => {
    const t = ctx.currentTime;
    o_rate = clamp(p.rate ?? 1, 0.5, 2);
    const rpm = clamp(p.pitch ?? 0.72, 0.4, 2.2);
    const load = clamp(p.load ?? 0, 0, 1);
    const boost = clamp(p.boost ?? 0, 0, 1);
    const spd = clamp(p.speed ?? 0, 0, 34);
    clackOn = clamp(p.level ?? 1, 0, 1.2);
    const fireWanted = clamp(12.5 * rpm * o_rate, 6, 34);
    if (Math.abs(fireWanted - fire) > 0.15) { fire = fireWanted; }

    lastGain = voice.muted ? 0 : clamp(p.gain ?? 0, 0, 1.4);
    out.gain.setTargetAtTime(lastGain, t, S);
    pan.pan.setTargetAtTime(clamp(p.pan ?? 0, -1, 1), t, 0.08);

    // pitches
    rumble.frequency.setTargetAtTime(30 * rpm * o_rate, t, S);
    body.frequency.setTargetAtTime(62 * rpm * o_rate, t, S);
    clatter.frequency.setTargetAtTime(fire, t, S);
    if (full) {
      whistle.frequency.setTargetAtTime((1500 + 1600 * load + 1100 * boost) * o_rate, t, S);
      roar.frequency.setTargetAtTime(124 * rpm * o_rate, t, S);
    }

    // hardening: the body filter opens with the throttle, the clatter brightens, the air band climbs
    bodyLp.frequency.setTargetAtTime(230 + 1500 * load * load + 500 * boost, t, S);
    clatterBp.frequency.setTargetAtTime((1100 + 2200 * load * load + 900 * boost) * o_rate, t, S);
    if (full) {
      airLp.frequency.setTargetAtTime(800 + 3400 * load + 2400 * boost, t, S);
      turboBp.frequency.setTargetAtTime((1500 + 1900 * load + 1500 * boost) * o_rate, t, S);
      roarLp.frequency.setTargetAtTime(600 + 3200 * boost, t, S);
      trackLp.frequency.setTargetAtTime(260 + 68 * spd, t, S);
    } else {
      airLp.frequency.setTargetAtTime(700 + 1800 * load, t, S);
      trackLp.frequency.setTargetAtTime(300 + 60 * spd, t, S);
    }

    // levels
    gRumble.gain.setTargetAtTime(0.5 * (0.62 + 0.38 * load) * clackOn, t, S);
    gBody.gain.setTargetAtTime(0.3 * (0.4 + 0.8 * load) * clackOn, t, S);
    gClatter.gain.setTargetAtTime(0.7 * (0.35 + 0.9 * load + 0.5 * boost) * clackOn, t, S);
    gAir.gain.setTargetAtTime((0.03 + 0.13 * load * load + 0.06 * boost) * clackOn, t, S);
    gTrack.gain.setTargetAtTime((0.018 + 0.07 * clamp(spd / 28, 0, 1)) * clackOn, t, S);
    if (full) {
      gTurbo.gain.setTargetAtTime((0.01 + 0.06 * load * load + 0.07 * boost) * clackOn, t, S);
      gWhistle.gain.setTargetAtTime((boost * 0.045 + Math.max(0, load - 0.55) * 0.07) * clackOn, t, S);
      gRoar.gain.setTargetAtTime(boost * 0.34 * clackOn, t, 0.04);
    }

    // the knock train, scheduled a little ahead of the clock
    if (nextClack < t) nextClack = t;
    pump(t + 0.16);
  };

  voice.mute = (v) => { voice.muted = !!v; out.gain.setTargetAtTime(v ? 0 : lastGain, ctx.currentTime, 0.08); };
  voice.setPan = (v) => pan.pan.setTargetAtTime(clamp(v, -1, 1), ctx.currentTime, 0.08);
  // Render a stretch of the voice without waiting for the clock: what the offline measurement uses.
  voice.pump = (seconds) => pump(ctx.currentTime + (seconds ?? 2));
  voice.stop = () => {
    voice.stops++;
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(out.gain.value, t);
    out.gain.setTargetAtTime(0, t, 0.05);
    setTimeout(() => { try { pan.disconnect(); } catch {} }, 400);
  };
  voice.level = () => out.gain.value;
  // What the voice is actually doing, in plain numbers: the three pitches it runs on, the filter that
  // hardens with the throttle, and the clatter rate. This is how the debug panel shows the engine
  // tracking speed rather than just claiming it does.
  voice.read = () => ({
    rumble: +voice.nodes.rumble.frequency.value.toFixed(1),
    body: +voice.nodes.body.frequency.value.toFixed(1),
    fire: +voice.nodes.clatter.frequency.value.toFixed(1),
    bodyCut: +voice.nodes.bodyLp.frequency.value.toFixed(0),
    clack: +voice.nodes.gClatter.gain.value.toFixed(3),
    air: +(voice.nodes.gAir?.gain.value ?? 0).toFixed(3),
    track: +(voice.nodes.gTrack?.gain.value ?? 0).toFixed(3),
    turbo: +(voice.nodes.gTurbo?.gain.value ?? 0).toFixed(3),
    roar: +(voice.nodes.gRoar?.gain.value ?? 0).toFixed(3),
    pan: +voice.pan.pan.value.toFixed(2),
    gain: +voice.out.gain.value.toFixed(4),
  });
  return voice;
}

// ---------------------------------------------------------------------------------------------
// looping beds that ride an object (a missile in flight, a smoke cloud on the road)
// ---------------------------------------------------------------------------------------------

export function createLoopVoice(ctx, dest, clip, opts = {}) {
  const now = ctx.currentTime;
  const out = gainOf(ctx, 0);
  const pan = ctx.createStereoPanner();
  out.connect(pan).connect(dest);
  const voice = { kind: "loop", clip, ctx, out, pan, nodes: {} };

  if (clip.includes("missile-flight-whistle")) {
    const n = noiseSource(ctx, "white");
    const bp = biquad(ctx, "bandpass", 2900, 16);
    const gN = gainOf(ctx, 0.55);
    n.connect(bp).connect(gN).connect(out);
    n.start(now);
    const w = ctx.createOscillator(); w.type = "sine"; w.frequency.value = 2450; w.start(now);
    const vib = ctx.createOscillator(); vib.type = "sine"; vib.frequency.value = 7.5; vib.start(now);
    const vibAmt = gainOf(ctx, 55); vib.connect(vibAmt).connect(w.frequency);
    const gW = gainOf(ctx, 0.18);
    w.connect(gW).connect(out);
    voice.nodes = { bp, gN, w, gW, vibAmt };
  } else { // thick smoke hiss, and anything else looping the engine treats as filtered noise
    const n = noiseSource(ctx, "pink");
    const hp = biquad(ctx, "highpass", 620, 0.7);
    const lp = biquad(ctx, "lowpass", 3800, 0.8);
    const g = gainOf(ctx, 0.5);
    n.connect(hp).connect(lp).connect(g).connect(out);
    n.start(now);
    const wob = ctx.createOscillator(); wob.type = "sine"; wob.frequency.value = 0.9; wob.start(now);
    const wobAmt = gainOf(ctx, 0.18);
    wob.connect(wobAmt).connect(g.gain);
    voice.nodes = { lp, g, wobAmt };
  }

  voice.update = (p) => {
    const t = ctx.currentTime;
    out.gain.setTargetAtTime(clamp(p.gain ?? 0, 0, 1.4), t, 0.07);
    pan.pan.setTargetAtTime(clamp(p.pan ?? 0, -1, 1), t, 0.08);
    if (clip.includes("missile-flight-whistle")) {
      voice.nodes.bp.frequency.setTargetAtTime(2200 + 1400 * clamp(p.speed ?? 20, 0, 60) / 60, t, 0.1);
      voice.nodes.w.frequency.setTargetAtTime(2100 + 900 * clamp(p.speed ?? 20, 0, 60) / 60, t, 0.1);
    }
  };
  voice.stop = () => {
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setTargetAtTime(0, t, 0.06);
    setTimeout(() => { try { pan.disconnect(); } catch {} }, 400);
  };
  voice.level = () => out.gain.value;
  return voice;
}

// ---------------------------------------------------------------------------------------------
// ambience — leaves and birdsong, one bed for the whole place
// ---------------------------------------------------------------------------------------------

export function createAmbience(ctx, dest) {
  const now = ctx.currentTime;
  const out = gainOf(ctx, 0);
  out.connect(dest);
  const bed = noiseSource(ctx, "pink");
  const lp = biquad(ctx, "lowpass", 1400, 0.6);
  const hp = biquad(ctx, "highpass", 240, 0.7);
  const gBed = gainOf(ctx, 0.55);
  bed.connect(hp).connect(lp).connect(gBed).connect(out);
  bed.start(now);
  const sway = ctx.createOscillator(); sway.type = "sine"; sway.frequency.value = 0.13; sway.start(now);
  const swayAmt = gainOf(ctx, 0.1);
  sway.connect(swayAmt).connect(gBed.gain);
  const voice = { kind: "ambience", ctx, out, nodes: { lp, gBed } };
  let nextBird = now + 2;

  function scheduleBirds(until) {
    const t = ctx.currentTime;
    while (nextBird < until) {
      if (nextBird > t) {
        const n = 2 + Math.floor(Math.random() * 3);
        const pan = rnd(-0.8, 0.8), base = rnd(2200, 4200);
        for (let i = 0; i < n; i++) {
          const bt = nextBird + i * rnd(0.07, 0.15);
          const p2 = ctx.createStereoPanner(); p2.pan.value = pan; p2.connect(out);
          const f = base * (1 + i * 0.14);
          tone(ctx, p2, null, { t: bt, type: "sine", f0: f, f1: f * rnd(0.7, 1.5), dur: 0.055, peak: 0.055, a: 0.006 });
          tone(ctx, p2, null, { t: bt + 0.03, type: "sine", f0: f * 1.5, f1: f * 1.1, dur: 0.04, peak: 0.03, a: 0.005 });
        }
      }
      nextBird += rnd(1.6, 6.5);
    }
  }

  voice.update = (p) => {
    out.gain.setTargetAtTime(clamp(p.gain ?? 0, 0, 1), ctx.currentTime, 0.4);
    scheduleBirds(ctx.currentTime + 0.6);
  };
  voice.pump = (seconds) => scheduleBirds(ctx.currentTime + (seconds ?? 4));
  voice.stop = () => { out.gain.setTargetAtTime(0, ctx.currentTime, 0.2); };
  voice.level = () => out.gain.value;
  return voice;
}

// ---------------------------------------------------------------------------------------------
// music — a bass line, a chord bed and a drum pattern, scheduled ahead of the clock
// ---------------------------------------------------------------------------------------------

function kick(ctx, out, t, peak = 0.9) {
  tone(ctx, out, null, { t, type: "sine", f0: 165, f1: 44, dur: 0.24, peak, a: 0.001, sweep: "exp" });
  burst(ctx, out, null, { t, dur: 0.03, peak: peak * 0.32, a: 0.0006, type: "lowpass", f0: 2400, f1: 700 });
}
function snare(ctx, out, t, peak = 0.5) {
  burst(ctx, out, null, { t, dur: 0.17, peak, a: 0.001, type: "bandpass", f0: 1900, q: 0.7, kind: "white" });
  burst(ctx, out, null, { t, dur: 0.05, peak: peak * 0.7, a: 0.0005, type: "highpass", f0: 5200 });
  tone(ctx, out, null, { t, type: "triangle", f0: 210, f1: 150, dur: 0.1, peak: peak * 0.4, a: 0.001 });
}
function hat(ctx, out, t, peak = 0.22, open = false) {
  burst(ctx, out, null, { t, dur: open ? 0.2 : 0.038, peak, a: 0.0008, type: "highpass", f0: 7600, kind: "white" });
}
function crash(ctx, out, t, peak = 0.32) {
  burst(ctx, out, null, { t, dur: 1.1, peak, a: 0.002, type: "highpass", f0: 5200, kind: "white" });
}
function bass(ctx, out, t, f, dur, peak = 0.42) {
  const g = gainOf(ctx, 1);
  const lp = biquad(ctx, "lowpass", 340, 1.4);
  const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.start(t); o.stop(t + dur + 0.1);
  const sub = ctx.createOscillator(); sub.type = "sine"; sub.frequency.value = f / 2; sub.start(t); sub.stop(t + dur + 0.1);
  const gs = gainOf(ctx, 0.5);
  o.connect(lp); sub.connect(gs).connect(lp);
  env(g.gain, t, peak, 0.008, dur);
  lp.connect(g).connect(out);
}
// A distorted power chord: the guitar bed and the brass share this shape, only the filter differs.
function stab(ctx, out, t, root, dur, { peak = 0.16, drive = 4, cutoff = 2400, q = 1.1, type = "sawtooth", at = 0.006 } = {}) {
  const g = gainOf(ctx, 1);
  const ws = waveshaper(ctx, drive);
  const lp = biquad(ctx, "lowpass", cutoff, q);
  lp.frequency.setValueAtTime(cutoff * 0.4, t);
  lp.frequency.exponentialRampToValueAtTime(cutoff, t + 0.05);
  lp.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.35), t + dur);
  for (const [mult, det] of [[1, 0], [1, 9], [1, -11], [1.5, 4], [2, -6], [0.5, 0]]) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = root * mult; o.detune.value = det;
    const og = gainOf(ctx, mult === 0.5 ? 0.6 : 0.42);
    o.connect(og).connect(ws);
    o.start(t); o.stop(t + dur + 0.12);
  }
  ws.connect(lp).connect(g).connect(out);
  env(g.gain, t, peak, at, dur);
}
function lead(ctx, out, t, f, dur, peak = 0.12) {
  const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.start(t); o.stop(t + dur + 0.08);
  const lp = biquad(ctx, "lowpass", 3400, 1.4);
  lp.frequency.setValueAtTime(1500, t);
  lp.frequency.exponentialRampToValueAtTime(3800, t + 0.05);
  lp.frequency.exponentialRampToValueAtTime(1400, t + dur);
  const g = gainOf(ctx, 0);
  o.connect(lp).connect(g).connect(out);
  env(g.gain, t, peak, 0.006, dur);
  // a touch of octave on top so the riff cuts through the power chords
  const o2 = ctx.createOscillator(); o2.type = "square"; o2.frequency.value = f * 2; o2.start(t); o2.stop(t + dur + 0.08);
  const g2 = gainOf(ctx, 0);
  o2.connect(g2).connect(out);
  env(g2.gain, t, peak * 0.28, 0.006, dur * 0.8);
}

// The three beds the place names. Each is a bar-by-bar recipe at its own tempo and key.
const MUSIC = {
  "assets/audio/music-driving-retro-arcade-rock-electric-guitar-drums-race-loop.mp3": {
    bpm: 144, bars: 8, level: 0.62,
    kick: "x.......x.......",
    snare: "....x.......x...",
    hat: "..x...x...x...x.",
    chords: [45, 41, 48, 43, 45, 41, 43, 40],           // i VI III VII i VI VII iv (A minor)
    bass: "x..x..x.x..x..x.",
    stab: "x..x..x...x.x...",
    riff: [[0, 69, 1.5], [2, 72, 1], [3, 71, 1], [4, 69, 2], [8, 67, 1.5], [10, 69, 1], [11, 72, 1], [12, 74, 2]],
  },
  "assets/audio/music-upbeat-retro-rock-racing-driving-guitar-drums-loop.mp3": {
    bpm: 152, bars: 8, level: 0.62,
    kick: "x..x....x..x....",
    snare: "....x.......x...",
    hat: "x.x.x.x.x.x.x.x.",
    chords: [40, 47, 45, 43, 40, 47, 43, 38],           // E major rock vamp
    bass: "x.x.x.x.x.x.x.x.",
    stab: "xxxxxxxxxxxxxxxx",
    riff: [[0, 76, 2], [2, 79, 2], [4, 76, 2], [6, 74, 2], [8, 72, 2], [10, 76, 2], [12, 79, 4]],
  },
  "assets/audio/music-upbeat-arcade-victory-lap-synth-brass-loop.mp3": {
    bpm: 132, bars: 8, level: 0.62,
    kick: "x...x...x...x...",
    snare: "....x.......x...",
    hat: "..x...x...x...x.",
    chords: [48, 53, 55, 48, 48, 53, 55, 48],          // C G Am C, twice round
    bass: "x...x...x...x...",
    stab: "x..x..x.x..x..x.",
    brass: [72, 76, 79, 84, 79, 76, 72, 71],           // C E G C' — the victory stab
  },
};

export function createMusic(ctx, dest, path) {
  const rec = MUSIC[path];
  const voice = { kind: "music", path, ctx, ok: !!rec };
  if (!rec) { voice.update = () => {}; voice.pump = () => {}; voice.stop = () => {}; voice.level = () => 0; return voice; }

  const out = gainOf(ctx, 0.0001);
  out.connect(dest);
  const step = 60 / rec.bpm / 4;                          // sixteenths
  let bar = 0, next = ctx.currentTime + 0.1, running = false;

  const at = (pat, i) => pat[i % pat.length];

  function scheduleBar(t0) {
    const ch = rec.chords[bar % rec.chords.length];
    const L = rec.level ?? 1;
    for (let i = 0; i < 16; i++) {
      const t = t0 + i * step;
      if (at(rec.kick, i) === "x") kick(ctx, out, t, 0.95 * L);
      if (at(rec.snare, i) === "x") snare(ctx, out, t, 0.45 * L);
      if (at(rec.hat, i) === "x") hat(ctx, out, t, 0.16 * L);
      if (at(rec.bass, i) === "x") bass(ctx, out, t, midi(ch - 12) * (i % 8 === 0 ? 0.5 : 1), step * 1.7, 0.4 * L);
      if (at(rec.stab, i) === "x") stab(ctx, out, t, midi(ch), step * 1.5, { peak: 0.11 * L, drive: 5.5, cutoff: 2600 });
      if (rec.brass) {
        // one brass stab per half bar, walking the line round
        const half = Math.floor(i / 8);
        if (i % 8 === 0 || i === 6) {
          const n = rec.brass[(bar * 2 + half) % rec.brass.length];
          stab(ctx, out, t, midi(n), step * 2.4, { peak: 0.13 * L, drive: 2, cutoff: 2600 });
        }
      }
    }
    if (rec.riff) for (const [i, n, d] of rec.riff) lead(ctx, out, t0 + i * step, midi(n), step * d, 0.1 * L);
    if (bar % rec.bars === 0) crash(ctx, out, t0, 0.22 * L);
  }

  // Schedule every bar that falls inside `until`. The frame loop calls this with a 0.35 s window; the
  // offline measurement calls it with the whole render length.
  function pump(until) {
    let guard = 0;
    while (next < until && guard++ < 200) { scheduleBar(next); next += step * 16; bar = (bar + 1) % rec.bars; }
  }

  voice.start = (gain = 0.5, fade = 1.2) => {
    if (running) return;
    running = true;
    bar = 0; next = ctx.currentTime + 0.08;
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(gain, t + fade);
  };
  voice.update = () => { if (running) pump(ctx.currentTime + 0.35); };
  voice.pump = (seconds) => pump(ctx.currentTime + (seconds ?? 2));
  voice.setGain = (gain, fade = 0.4) => {
    if (!running) return;
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t);
    out.gain.linearRampToValueAtTime(gain, t + fade);
  };
  voice.stop = (fade = 1) => {
    if (!running) return;
    running = false;
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t);
    out.gain.linearRampToValueAtTime(0.0001, t + fade);
  };
  voice.level = () => out.gain.value;
  return voice;
}

// ---------------------------------------------------------------------------------------------
// the book of one-shots — every clip the game names, in the order a player meets them
// ---------------------------------------------------------------------------------------------
//
//   dur   how long the voice lives (used for the voice budget and the debug ring)
//   loud  0..1 how hard it pushes the music duck
//   f     build it: (ctx, out, t0, o) where o = { rate, gain, rnd }

export const SOUNDS = {
  // --- the cannon -----------------------------------------------------------------------
  "assets/audio/sfx-tank-cannon-fire-deep-boom-with-metallic-ring.mp3": {
    dur: 1.1, loud: 1,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.55); send.connect(sp.send);
      // the crack of the charge
      burst(ctx, out, o, { t, dur: 0.02, peak: 0.5, a: 0.0006, type: "highpass", f0: 2600 });
      // the body: a deep boom that falls away under itself
      tone(ctx, out, o, { t: t + 0.004, type: "sine", f0: 190, f1: 42, dur: 0.42, peak: 1.0, a: 0.002 });
      tone(ctx, send, o, { t: t + 0.004, type: "sine", f0: 190, f1: 42, dur: 0.7, peak: 0.9, a: 0.002 });
      // the blast: broadband, sweeping down
      burst(ctx, out, o, { t: t + 0.006, dur: 0.4, peak: 0.55, a: 0.002, type: "lowpass", f0: 2600, f1: 160, kind: "brown" });
      burst(ctx, send, o, { t: t + 0.006, dur: 0.55, peak: 0.5, a: 0.002, type: "lowpass", f0: 2200, f1: 180, kind: "brown" });
      // the barrel's metallic ring
      metal(ctx, out, o, { t: t + 0.012, f: 1180, peak: 0.055, dur: 0.42, type: "triangle" });
      metal(ctx, out, o, { t: t + 0.012, f: 1793, peak: 0.038, dur: 0.3, type: "sine" });
      metal(ctx, out, o, { t: t + 0.012, f: 2634, peak: 0.022, dur: 0.2, type: "sine" });
    },
  },

  // --- shells --------------------------------------------------------------------------
  "assets/audio/sfx-tank-shell-explosion-hitting-steel-armor-clang.mp3": {
    dur: 1.0, loud: 0.9,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.4); send.connect(sp.send);
      // the impact transient
      burst(ctx, out, o, { t, dur: 0.03, peak: 0.6, a: 0.0005, type: "bandpass", f0: 3200, q: 2.2 });
      // the ring: a struck plate, inharmonic, each partial with its own decay
      for (const [f, d, p] of [[523, 0.62, 0.16], [1119, 0.42, 0.12], [1893, 0.3, 0.085], [2957, 0.2, 0.05], [4130, 0.13, 0.028]])
        metal(ctx, out, o, { t: t + 0.003, f, dur: d, peak: p });
      for (const [f, d, p] of [[523, 0.8, 0.14], [1119, 0.5, 0.1]]) metal(ctx, send, o, { t: t + 0.003, f, dur: d, peak: p });
      // the body that says "a tank, not a plate"
      tone(ctx, out, o, { t, type: "sine", f0: 108, f1: 52, dur: 0.3, peak: 0.72, a: 0.002 });
      // sparks
      for (let i = 0; i < 5; i++)
        burst(ctx, out, o, { t: t + 0.05 + i * rnd(0.02, 0.07), dur: 0.03, peak: 0.07, a: 0.001, type: "highpass", f0: 5200 + rnd(0, 2600), pan: rnd(-0.8, 0.8) });
    },
  },
  "assets/audio/sfx-shell-slamming-into-your-tank-armor-close-heavy-boom-with-metal-ring.mp3": {
    dur: 1.0, loud: 1,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.5); send.connect(sp.send);
      burst(ctx, out, o, { t, dur: 0.035, peak: 0.7, a: 0.0004, type: "bandpass", f0: 3000, q: 2 });
      tone(ctx, out, o, { t, type: "sine", f0: 160, f1: 38, dur: 0.46, peak: 0.95, a: 0.0015 });
      tone(ctx, send, o, { t, type: "sine", f0: 160, f1: 38, dur: 0.8, peak: 0.8, a: 0.0015 });
      burst(ctx, out, o, { t, dur: 0.34, peak: 0.5, a: 0.002, type: "lowpass", f0: 2400, f1: 150, kind: "brown" });
      // your own hull ringing
      for (const [f, d, p] of [[612, 0.75, 0.15], [1229, 0.5, 0.1], [2077, 0.32, 0.06], [3301, 0.2, 0.035]])
        metal(ctx, out, o, { t: t + 0.006, f, dur: d, peak: p, type: "triangle" });
    },
  },
  "assets/audio/sfx-tank-shell-explosion-in-dirt-thud.mp3": {
    dur: 0.7, loud: 0.6,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.3); send.connect(sp.send);
      burst(ctx, out, o, { t, dur: 0.02, peak: 0.3, a: 0.0008, type: "lowpass", f0: 1600 });
      tone(ctx, out, o, { t, type: "sine", f0: 122, f1: 36, dur: 0.28, peak: 0.85, a: 0.002 });
      tone(ctx, send, o, { t, type: "sine", f0: 122, f1: 36, dur: 0.45, peak: 0.7, a: 0.002 });
      // the clod: dirt, not steel — a short low crunch and nothing that rings
      burst(ctx, out, o, { t, dur: 0.14, peak: 0.34, a: 0.003, type: "lowpass", f0: 900, f1: 220, kind: "brown" });
      for (let i = 0; i < 4; i++)
        burst(ctx, out, o, { t: t + 0.04 + i * rnd(0.02, 0.05), dur: 0.03, peak: 0.06, a: 0.002, type: "bandpass", f0: rnd(500, 1200), q: 0.9, pan: rnd(-0.7, 0.7) });
    },
  },
  "assets/audio/sfx-heavy-steel-tank-landing-thump-on-dirt-with-suspension-clank.mp3": {
    dur: 1.2, loud: 0.7,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.3); send.connect(sp.send);
      tone(ctx, out, o, { t, type: "sine", f0: 104, f1: 30, dur: 0.4, peak: 0.85, a: 0.002 });
      tone(ctx, send, o, { t, type: "sine", f0: 104, f1: 30, dur: 0.6, peak: 0.6, a: 0.002 });
      burst(ctx, out, o, { t, dur: 0.2, peak: 0.3, a: 0.003, type: "lowpass", f0: 1100, f1: 200, kind: "brown" });
      // the suspension letting go
      for (const [f, d, p] of [[903, 0.42, 0.09], [1601, 0.3, 0.06], [2702, 0.18, 0.035]]) metal(ctx, out, o, { t: t + 0.012, f, dur: d, peak: p });
      // the springs settling
      for (let i = 0; i < 6; i++)
        metal(ctx, out, o, { t: t + 0.05 + i * rnd(0.03, 0.06), f: rnd(700, 2400), dur: 0.05, peak: 0.03 });
    },
  },
  "assets/audio/sfx-landmine-explosion-big-deep-boom-with-debris.mp3": {
    dur: 2.0, loud: 1,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.7); send.connect(sp.send);
      burst(ctx, out, o, { t, dur: 0.04, peak: 0.75, a: 0.0004, type: "bandpass", f0: 2400, q: 1.4 });
      // the big one: very low, very long
      tone(ctx, out, o, { t: t + 0.006, type: "sine", f0: 128, f1: 24, dur: 0.85, peak: 1.0, a: 0.004 });
      tone(ctx, send, o, { t: t + 0.006, type: "sine", f0: 128, f1: 24, dur: 1.5, peak: 0.9, a: 0.004 });
      tone(ctx, out, o, { t: t + 0.006, type: "triangle", f0: 62, f1: 20, dur: 0.55, peak: 0.5, a: 0.004 });
      burst(ctx, out, o, { t, dur: 0.6, peak: 0.6, a: 0.003, type: "lowpass", f0: 3000, f1: 120, kind: "brown" });
      burst(ctx, send, o, { t, dur: 1.1, peak: 0.55, a: 0.003, type: "lowpass", f0: 2200, f1: 140, kind: "brown" });
      // debris: chunks of road going everywhere
      for (let i = 0; i < 16; i++) {
        const d = 0.08 + Math.pow(Math.random(), 1.6) * 0.9;
        burst(ctx, out, o, { t: t + d, dur: rnd(0.02, 0.06), peak: rnd(0.03, 0.11), a: 0.001, type: "bandpass", f0: rnd(700, 4200), q: 1.6, pan: rnd(-0.9, 0.9) });
      }
    },
  },

  // --- shield --------------------------------------------------------------------------
  "assets/audio/sfx-shell-ricochet-off-energy-shield-ping.mp3": {
    dur: 0.9, loud: 0.5,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.45); send.connect(sp.send);
      burst(ctx, out, o, { t, dur: 0.012, peak: 0.4, a: 0.0004, type: "highpass", f0: 4200 });
      for (const [f, d, p] of [[1841, 0.55, 0.2], [2933, 0.4, 0.13], [4611, 0.26, 0.07], [6270, 0.15, 0.035]])
        metal(ctx, out, o, { t: t + 0.002, f, dur: d, peak: p, type: "sine" });
      for (const [f, d, p] of [[1841, 0.7, 0.18], [2933, 0.5, 0.11]]) metal(ctx, send, o, { t: t + 0.002, f, dur: d, peak: p });
      // the shield giving the energy back
      tone(ctx, out, o, { t: t + 0.01, type: "sine", f0: 3200, f1: 900, dur: 0.3, peak: 0.09, a: 0.004 });
    },
  },
  "assets/audio/sfx-energy-shield-power-up-hum-rising.mp3": {
    dur: 1.1, loud: 0.6,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.3); send.connect(sp.send);
      // a rising, hardening hum
      for (const [mult, p, ty] of [[1, 0.34, "sawtooth"], [1.5, 0.2, "sawtooth"], [2, 0.13, "sine"], [3, 0.07, "sine"]]) {
        const lp = biquad(ctx, "lowpass", 400, 3.2);
        lp.frequency.setValueAtTime(420, t);
        lp.frequency.exponentialRampToValueAtTime(3400, t + 0.75);
        const g = gainOf(ctx, 0);
        env(g.gain, t, p, 0.1, 0.8);
        const os = ctx.createOscillator(); os.type = ty; os.frequency.setValueAtTime(84 * mult, t);
        os.frequency.exponentialRampToValueAtTime(232 * mult, t + 0.8);
        os.start(t); os.stop(t + 1.1);
        os.connect(lp).connect(g).connect(out);
        g.connect(send);
      }
      // the shimmer of a field coming up
      burst(ctx, out, o, { t, dur: 0.85, peak: 0.07, a: 0.2, type: "bandpass", f0: 3000, f1: 7000, q: 4 });
      tone(ctx, out, o, { t: t + 0.02, type: "sine", f0: 660, f1: 1320, dur: 0.5, peak: 0.1, a: 0.05 });
    },
  },
  "assets/audio/sfx-energy-shield-shatter-glassy-pop.mp3": {
    dur: 1.3, loud: 0.8,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.5); send.connect(sp.send);
      // the pop
      burst(ctx, out, o, { t, dur: 0.018, peak: 0.8, a: 0.0004, type: "highpass", f0: 3000 });
      tone(ctx, out, o, { t, type: "sine", f0: 300, f1: 70, dur: 0.16, peak: 0.5, a: 0.001 });
      // the glass: bright, falling, and sharding
      tone(ctx, out, o, { t: t + 0.004, type: "sine", f0: 4300, f1: 880, dur: 0.32, peak: 0.22, a: 0.002 });
      for (let i = 0; i < 9; i++) {
        const f = rnd(1800, 6400);
        metal(ctx, out, o, { t: t + 0.02 + Math.pow(Math.random(), 1.5) * 0.4, f, dur: rnd(0.1, 0.34), peak: rnd(0.03, 0.09), pan: rnd(-0.9, 0.9) });
      }
      burst(ctx, send, o, { t, dur: 0.6, peak: 0.3, a: 0.001, type: "highpass", f0: 3600 });
      for (let i = 0; i < 6; i++)
        burst(ctx, out, o, { t: t + 0.06 + i * rnd(0.04, 0.11), dur: 0.02, peak: 0.05, a: 0.001, type: "highpass", f0: rnd(4000, 9000), pan: rnd(-0.9, 0.9) });
    },
  },

  // --- items ---------------------------------------------------------------------------
  "assets/audio/sfx-arcade-item-box-smash-sparkle-chime.mp3": {
    dur: 1.1, loud: 0.6,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.4); send.connect(sp.send);
      // the smash
      burst(ctx, out, o, { t, dur: 0.1, peak: 0.4, a: 0.001, type: "bandpass", f0: 6200, f1: 1900, q: 1.1 });
      burst(ctx, out, o, { t, dur: 0.05, peak: 0.28, a: 0.0008, type: "highpass", f0: 4200 });
      // the chime: four bells up a scale
      const notes = [1046.5, 1318.5, 1568, 2093];
      notes.forEach((f, i) => {
        const bt = t + 0.05 + i * 0.05;
        tone(ctx, out, o, { t: bt, type: "sine", f0: f, dur: 0.5 - i * 0.06, peak: 0.19, a: 0.002 });
        metal(ctx, out, o, { t: bt, f: f * 2.76, dur: 0.22, peak: 0.05 });
        metal(ctx, send, o, { t: bt, f, dur: 0.6, peak: 0.09 });
      });
      for (let i = 0; i < 7; i++)
        metal(ctx, out, o, { t: t + 0.08 + rnd(0, 0.42), f: rnd(2400, 7800), dur: rnd(0.05, 0.16), peak: rnd(0.02, 0.055), pan: rnd(-0.8, 0.8) });
    },
  },
  "assets/audio/sfx-turbo-boost-whoosh-with-engine-roar.mp3": {
    dur: 1.6, loud: 0.8,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.45); send.connect(sp.send);
      // the spool: air being eaten, band climbing then falling away
      const bp = biquad(ctx, "bandpass", 300, 2.2);
      bp.frequency.setValueAtTime(320, t);
      bp.frequency.exponentialRampToValueAtTime(2800, t + 0.45);
      bp.frequency.exponentialRampToValueAtTime(620, t + 1.25);
      bp.Q.setValueAtTime(1.4, t);
      bp.Q.linearRampToValueAtTime(5, t + 0.5);
      const src = noiseSource(ctx, "white");
      const g = gainOf(ctx, 0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.12);
      g.gain.linearRampToValueAtTime(0.34, t + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
      src.connect(bp).connect(g).connect(out);
      src.start(t); src.stop(t + 1.4);
      // the roar underneath: a hard-edged saw climbing, then a hard-edged drop
      const lp = biquad(ctx, "lowpass", 400, 2);
      lp.frequency.setValueAtTime(300, t);
      lp.frequency.exponentialRampToValueAtTime(2800, t + 0.5);
      lp.frequency.exponentialRampToValueAtTime(500, t + 1.2);
      const os = ctx.createOscillator(); os.type = "sawtooth";
      os.frequency.setValueAtTime(64, t);
      os.frequency.exponentialRampToValueAtTime(150, t + 0.55);
      os.frequency.exponentialRampToValueAtTime(58, t + 1.15);
      const ws = waveshaper(ctx, 12);
      const og = gainOf(ctx, 0);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.linearRampToValueAtTime(0.4, t + 0.1);
      og.gain.linearRampToValueAtTime(0.16, t + 0.75);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
      os.connect(ws).connect(lp).connect(og).connect(out);
      os.start(t); os.stop(t + 1.35);
      // the ignition crack
      burst(ctx, out, o, { t, dur: 0.06, peak: 0.4, a: 0.0008, type: "bandpass", f0: 1600, q: 1.2 });
      burst(ctx, send, o, { t, dur: 0.5, peak: 0.25, a: 0.02, type: "bandpass", f0: 900, f1: 2400, q: 1.6 });
    },
  },
  "assets/audio/sfx-rocket-booster-ignition-roar-whoosh.mp3": {
    dur: 1.4, loud: 0.85,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.45); send.connect(sp.send);
      // the bang, then the burn
      burst(ctx, out, o, { t, dur: 0.05, peak: 0.7, a: 0.0005, type: "lowpass", f0: 3200, f1: 400, kind: "brown" });
      tone(ctx, out, o, { t, type: "sine", f0: 140, f1: 44, dur: 0.22, peak: 0.7, a: 0.001 });
      const bp = biquad(ctx, "bandpass", 700, 1.1);
      bp.frequency.setValueAtTime(700, t + 0.03);
      bp.frequency.exponentialRampToValueAtTime(3600, t + 0.35);
      bp.frequency.exponentialRampToValueAtTime(900, t + 1.05);
      bp.Q.setValueAtTime(1.1, t);
      bp.Q.linearRampToValueAtTime(4.5, t + 0.4);
      const src = noiseSource(ctx, "white");
      const g = gainOf(ctx, 0);
      g.gain.setValueAtTime(0.0001, t + 0.03);
      g.gain.linearRampToValueAtTime(0.55, t + 0.13);
      g.gain.linearRampToValueAtTime(0.22, t + 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      src.connect(bp).connect(g).connect(out);
      src.start(t + 0.03); src.stop(t + 1.2);
      // the roar
      const ws = waveshaper(ctx, 18);
      const lp = biquad(ctx, "lowpass", 500, 1.6);
      lp.frequency.setValueAtTime(400, t);
      lp.frequency.exponentialRampToValueAtTime(2600, t + 0.4);
      lp.frequency.exponentialRampToValueAtTime(500, t + 1);
      const os = ctx.createOscillator(); os.type = "sawtooth";
      os.frequency.setValueAtTime(58, t);
      os.frequency.exponentialRampToValueAtTime(128, t + 0.4);
      os.frequency.exponentialRampToValueAtTime(48, t + 0.95);
      const og = gainOf(ctx, 0);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.linearRampToValueAtTime(0.42, t + 0.08);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      os.connect(ws).connect(lp).connect(og).connect(out);
      os.start(t); os.stop(t + 1.1);
      burst(ctx, send, o, { t: t + 0.05, dur: 0.4, peak: 0.3, a: 0.02, type: "bandpass", f0: 1400, f1: 3200, q: 1.4 });
    },
  },
  "assets/audio/sfx-homing-missile-launch-hiss-and-lock-beep.mp3": {
    dur: 2.0, loud: 0.8,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.35); send.connect(sp.send);
      // the launch: gas, then a departing hiss
      burst(ctx, out, o, { t, dur: 0.07, peak: 0.5, a: 0.0008, type: "highpass", f0: 2200 });
      burst(ctx, out, o, { t, dur: 0.34, peak: 0.4, a: 0.01, type: "bandpass", f0: 2600, f1: 700, q: 0.8 });
      tone(ctx, out, o, { t, type: "sine", f0: 300, f1: 80, dur: 0.2, peak: 0.45, a: 0.001 });
      // it flies away
      const bp = biquad(ctx, "bandpass", 1800, 3.4);
      bp.frequency.setValueAtTime(1800, t + 0.3);
      bp.frequency.exponentialRampToValueAtTime(5200, t + 1.5);
      const src = noiseSource(ctx, "white");
      const g = gainOf(ctx, 0);
      g.gain.setValueAtTime(0.0001, t + 0.3);
      g.gain.linearRampToValueAtTime(0.16, t + 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
      src.connect(bp).connect(g).connect(out);
      src.start(t + 0.3); src.stop(t + 1.8);
      // the lock: three beeps
      for (const [dt, f] of [[0.62, 1320], [0.78, 1320], [0.94, 1760]]) {
        tone(ctx, out, o, { t: t + dt, type: "square", f0: f, dur: 0.055, peak: 0.13, a: 0.002 });
        tone(ctx, out, o, { t: t + dt, type: "sine", f0: f * 2, dur: 0.05, peak: 0.05, a: 0.002 });
      }
      burst(ctx, send, o, { t, dur: 0.3, peak: 0.2, a: 0.01, type: "highpass", f0: 2000 });
    },
  },
  "assets/audio/sfx-heavy-metal-landmine-drop-clank-and-arming-beep.mp3": {
    dur: 1.5, loud: 0.7,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.35); send.connect(sp.send);
      // the drop: a heavy plate hitting dirt
      burst(ctx, out, o, { t, dur: 0.025, peak: 0.55, a: 0.0005, type: "bandpass", f0: 2600, q: 1.8 });
      tone(ctx, out, o, { t, type: "sine", f0: 96, f1: 40, dur: 0.18, peak: 0.55, a: 0.001 });
      for (const [f, d, p] of [[741, 0.45, 0.14], [1313, 0.3, 0.1], [2264, 0.22, 0.06], [3390, 0.14, 0.03]])
        metal(ctx, out, o, { t: t + 0.004, f, dur: d, peak: p, type: "triangle" });
      metal(ctx, send, o, { t: t + 0.004, f: 741, dur: 0.55, peak: 0.1 });
      // the arming: three beeps, climbing
      for (const [dt, f] of [[0.26, 1760], [0.5, 2200], [0.74, 2640]]) {
        tone(ctx, out, o, { t: t + dt, type: "square", f0: f, dur: 0.06, peak: 0.15, a: 0.002 });
        tone(ctx, out, o, { t: t + dt, type: "sine", f0: f * 2, dur: 0.05, peak: 0.055, a: 0.002 });
      }
      // armed
      metal(ctx, out, o, { t: t + 0.95, f: 3100, dur: 0.1, peak: 0.06 });
    },
  },
  "assets/audio/sfx-thick-oil-barrel-splash-glug.mp3": {
    dur: 1.3, loud: 0.65,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.3); send.connect(sp.send);
      // the pour
      burst(ctx, out, o, { t, dur: 0.22, peak: 0.34, a: 0.004, type: "bandpass", f0: 1400, f1: 420, q: 0.9, kind: "pink" });
      // three glugs: a bubble takes a dive
      for (const [dt, f, p] of [[0.06, 540, 0.32], [0.3, 400, 0.28], [0.58, 300, 0.24]]) {
        tone(ctx, out, o, { t: t + dt, type: "sine", f0: f, f1: f * 0.32, dur: 0.24, peak: p, a: 0.004 });
        tone(ctx, out, o, { t: t + dt, type: "sine", f0: f * 1.9, f1: f * 0.5, dur: 0.13, peak: p * 0.35, a: 0.003 });
        burst(ctx, out, o, { t: t + dt, dur: 0.07, peak: p * 0.3, a: 0.002, type: "bandpass", f0: f * 3, q: 2.2 });
      }
      // it spreads
      burst(ctx, out, o, { t: t + 0.5, dur: 0.6, peak: 0.14, a: 0.1, type: "lowpass", f0: 700, f1: 220, kind: "brown" });
      burst(ctx, send, o, { t, dur: 0.4, peak: 0.2, a: 0.01, type: "bandpass", f0: 900, q: 1.2 });
    },
  },
  "assets/audio/sfx-tank-tracks-skidding-on-oil-screech-spin.mp3": {
    dur: 1.9, loud: 0.7,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.3); send.connect(sp.send);
      // the squeal: a band that wanders, riding a slow wobble
      const bp = biquad(ctx, "bandpass", 2100, 9);
      const wob = ctx.createOscillator(); wob.type = "sine"; wob.frequency.value = 6.5; wob.start(t); wob.stop(t + 1.8);
      const wobAmt = gainOf(ctx, 620); wob.connect(wobAmt).connect(bp.frequency);
      bp.frequency.setValueAtTime(1800, t);
      bp.frequency.linearRampToValueAtTime(2900, t + 0.8);
      bp.frequency.linearRampToValueAtTime(1500, t + 1.7);
      const src = noiseSource(ctx, "white");
      const g = gainOf(ctx, 0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.4, t + 0.09);
      g.gain.setValueAtTime(0.4, t + 1.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.85);
      src.connect(bp).connect(g).connect(out);
      src.start(t); src.stop(t + 1.9);
      // the metal-on-metal shriek above it
      const sq = ctx.createOscillator(); sq.type = "sawtooth";
      sq.frequency.setValueAtTime(2950, t);
      sq.frequency.linearRampToValueAtTime(3600, t + 0.9);
      sq.frequency.linearRampToValueAtTime(2200, t + 1.7);
      const sqg = gainOf(ctx, 0);
      sqg.gain.setValueAtTime(0.0001, t);
      sqg.gain.linearRampToValueAtTime(0.09, t + 0.1);
      sqg.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      const hp = biquad(ctx, "highpass", 1800, 0.8);
      sq.connect(hp).connect(sqg).connect(out);
      sq.start(t); sq.stop(t + 1.85);
      // the tracks dragging
      burst(ctx, out, o, { t, dur: 1.5, peak: 0.12, a: 0.06, type: "bandpass", f0: 620, q: 0.8, kind: "pink" });
      burst(ctx, send, o, { t, dur: 0.6, peak: 0.18, a: 0.02, type: "bandpass", f0: 2200, q: 3 });
    },
  },
  "assets/audio/sfx-smoke-grenade-thunk-pop-and-thick-hiss.mp3": {
    dur: 1.9, loud: 0.75,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.35); send.connect(sp.send);
      // the grenade body hitting the road
      burst(ctx, out, o, { t, dur: 0.03, peak: 0.5, a: 0.0006, type: "bandpass", f0: 1700, q: 1.6 });
      tone(ctx, out, o, { t, type: "sine", f0: 150, f1: 56, dur: 0.2, peak: 0.6, a: 0.001 });
      metal(ctx, out, o, { t: t + 0.004, f: 1180, dur: 0.24, peak: 0.07, type: "triangle" });
      // the pop
      burst(ctx, out, o, { t: t + 0.03, dur: 0.1, peak: 0.42, a: 0.0008, type: "bandpass", f0: 3400, f1: 1100, q: 0.9 });
      // and the thick hiss that fills the road
      const hp = biquad(ctx, "highpass", 1900, 0.7);
      const lp = biquad(ctx, "lowpass", 6500, 0.7);
      lp.frequency.setValueAtTime(7200, t + 0.05);
      lp.frequency.exponentialRampToValueAtTime(2600, t + 1.6);
      const src = noiseSource(ctx, "white");
      const g = gainOf(ctx, 0);
      g.gain.setValueAtTime(0.0001, t + 0.05);
      g.gain.linearRampToValueAtTime(0.3, t + 0.16);
      g.gain.setValueAtTime(0.3, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.75);
      src.connect(hp).connect(lp).connect(g).connect(out);
      src.start(t + 0.05); src.stop(t + 1.85);
      const wob = ctx.createOscillator(); wob.type = "sine"; wob.frequency.value = 4.2; wob.start(t + 0.05); wob.stop(t + 1.8);
      const wobAmt = gainOf(ctx, 0.07); wob.connect(wobAmt).connect(g.gain);
      burst(ctx, send, o, { t: t + 0.06, dur: 0.7, peak: 0.22, a: 0.02, type: "highpass", f0: 2200 });
    },
  },
  "assets/audio/sfx-hitmarker-click.mp3": {
    dur: 0.2, loud: 0.3,
    f(ctx, out, t, o) {
      burst(ctx, out, o, { t, dur: 0.012, peak: 0.5, a: 0.0003, type: "bandpass", f0: 4600, q: 1.6 });
      tone(ctx, out, o, { t, type: "square", f0: 1800, dur: 0.022, peak: 0.22, a: 0.0006 });
      tone(ctx, out, o, { t, type: "sine", f0: 3200, dur: 0.035, peak: 0.12, a: 0.0006 });
    },
  },
  "assets/audio/sfx-shell-hits-enemy-tank-far-metal-clang-confirm.mp3": {
    dur: 0.8, loud: 0.55,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.5); send.connect(sp.send);
      const lp = biquad(ctx, "lowpass", 3200, 0.7);
      lp.connect(out);
      burst(ctx, lp, o, { t, dur: 0.025, peak: 0.35, a: 0.0005, type: "bandpass", f0: 2600, q: 2 });
      for (const [f, d, p] of [[494, 0.4, 0.13], [1063, 0.28, 0.09], [1831, 0.2, 0.05]])
        metal(ctx, lp, o, { t: t + 0.003, f, dur: d, peak: p });
      tone(ctx, lp, o, { t, type: "sine", f0: 96, f1: 50, dur: 0.18, peak: 0.34, a: 0.002 });
      // it is a long way off, so it arrives with the hill's reverb on it
      tone(ctx, send, o, { t: t + 0.16, type: "sine", f0: 494, dur: 0.4, peak: 0.1 });
      metal(ctx, send, o, { t: t + 0.16, f: 1063, dur: 0.3, peak: 0.06 });
    },
  },

  // --- the race ------------------------------------------------------------------------
  "assets/audio/sfx-arcade-race-countdown-beep-short-square-wave-blip.mp3": {
    dur: 0.5, loud: 0.5,
    f(ctx, out, t, o) {
      const lp = biquad(ctx, "lowpass", 5200, 0.7);
      lp.connect(out);
      tone(ctx, lp, o, { t, type: "square", f0: 659, dur: 0.16, peak: 0.4, a: 0.002 });
      tone(ctx, lp, o, { t, type: "sine", f0: 1318, dur: 0.14, peak: 0.14, a: 0.002 });
      tone(ctx, lp, o, { t, type: "sine", f0: 2637, dur: 0.09, peak: 0.05, a: 0.002 });
      burst(ctx, lp, o, { t, dur: 0.008, peak: 0.18, a: 0.0004, type: "highpass", f0: 3000 });
    },
  },
  "assets/audio/sfx-arcade-race-start-go-high-beep-long-bright.mp3": {
    dur: 1.1, loud: 0.8,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.35); send.connect(sp.send);
      const lp = biquad(ctx, "lowpass", 7000, 0.7);
      lp.connect(out);
      // the hit
      burst(ctx, lp, o, { t, dur: 0.02, peak: 0.45, a: 0.0005, type: "highpass", f0: 2600 });
      // the long bright blip, climbing
      tone(ctx, lp, o, { t, type: "square", f0: 784, f1: 1175, dur: 0.42, peak: 0.42, a: 0.003 });
      tone(ctx, lp, o, { t, type: "sine", f0: 1568, f1: 2350, dur: 0.4, peak: 0.16, a: 0.003 });
      tone(ctx, lp, o, { t, type: "sine", f0: 3136, f1: 4700, dur: 0.3, peak: 0.07, a: 0.003 });
      // and its tail
      tone(ctx, lp, o, { t: t + 0.42, type: "sine", f0: 1175, dur: 0.4, peak: 0.14, a: 0.01 });
      tone(ctx, send, o, { t, type: "sine", f0: 784, f1: 1175, dur: 0.9, peak: 0.3, a: 0.004 });
    },
  },
  "assets/audio/sfx-arcade-lap-complete-bright-two-note-chime.mp3": {
    dur: 0.9, loud: 0.5,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.4); send.connect(sp.send);
      for (const [dt, f] of [[0, 659.3], [0.11, 987.8]]) {
        tone(ctx, out, o, { t: t + dt, type: "sine", f0: f, dur: 0.42, peak: 0.24, a: 0.003 });
        metal(ctx, out, o, { t: t + dt, f: f * 2.02, dur: 0.2, peak: 0.055 });
        metal(ctx, out, o, { t: t + dt, f: f * 3.01, dur: 0.12, peak: 0.025 });
        tone(ctx, send, o, { t: t + dt, type: "sine", f0: f, dur: 0.6, peak: 0.12 });
      }
      for (let i = 0; i < 4; i++)
        metal(ctx, out, o, { t: t + 0.12 + rnd(0, 0.3), f: rnd(3000, 7000), dur: 0.1, peak: 0.03, pan: rnd(-0.7, 0.7) });
    },
  },
  "assets/audio/sfx-arcade-final-lap-alert-bell-triple-ring.mp3": {
    dur: 1.5, loud: 0.8,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.5); send.connect(sp.send);
      // the urgency under it
      tone(ctx, out, o, { t, type: "sine", f0: 120, f1: 46, dur: 0.3, peak: 0.5, a: 0.002 });
      for (const [dt, f] of [[0, 880], [0.2, 1174.7], [0.4, 1568]]) {
        for (const [m, p] of [[1, 0.26], [2.01, 0.1], [3.02, 0.05], [4.4, 0.025]])
          metal(ctx, out, o, { t: t + dt, f: f * m, dur: 0.9 / (1 + (m - 1) * 0.5), peak: p });
        tone(ctx, send, o, { t: t + dt, type: "sine", f0: f, dur: 0.9, peak: 0.14 });
      }
      burst(ctx, out, o, { t, dur: 0.5, peak: 0.12, a: 0.002, type: "highpass", f0: 6000 });
    },
  },
  "assets/audio/sfx-arcade-race-finish-chequered-flag-short-brass-fanfare.mp3": {
    dur: 2.4, loud: 0.85,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.5); send.connect(sp.send);
      // a little drum roll to lift it
      for (let i = 0; i < 6; i++) snare(ctx, out, t + i * 0.055, 0.22 + i * 0.02);
      kick(ctx, out, t, 0.6);
      // G C E G — up and out
      const line = [[0.34, 392], [0.46, 523.3], [0.58, 659.3], [0.7, 784]];
      for (const [dt, f] of line) {
        stab(ctx, out, t + dt, f, 0.17, { peak: 0.2, drive: 2.6, cutoff: 2800 });
        stab(ctx, send, t + dt, f, 0.3, { peak: 0.12, drive: 2.6, cutoff: 2200 });
      }
      // and the held chord
      for (const f of [392, 523.3, 659.3, 784, 1046.5]) {
        stab(ctx, out, t + 0.92, f, 1.3, { peak: 0.13, drive: 2.2, cutoff: 3200, a: 0.02 });
        stab(ctx, send, t + 0.92, f, 1.3, { peak: 0.09, drive: 2.2, cutoff: 2000, a: 0.03 });
      }
      // the flag
      burst(ctx, out, o, { t: t + 0.9, dur: 0.6, peak: 0.14, a: 0.02, type: "highpass", f0: 3600 });
    },
  },
  "assets/audio/sfx-arcade-victory-jingle-brass-drums-first-place.mp3": {
    dur: 3.2, loud: 0.9,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.5); send.connect(sp.send);
      const beat = 0.19;
      // the drums: a two-bar build
      const hits = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];
      for (const b of hits) { kick(ctx, out, t + b * beat, 0.5 + b * 0.05); if (b % 1 === 1) snare(ctx, out, t + b * beat, 0.3); }
      // the brass melody: C E G C', then the answer
      const mel = [
        [0, 523.3, 0.18], [0.19, 659.3, 0.18], [0.38, 784, 0.18], [0.57, 1046.5, 0.5],
        [1.14, 1046.5, 0.18], [1.33, 784, 0.18], [1.52, 659.3, 0.4],
        [1.95, 880, 0.18], [2.14, 1046.5, 0.18], [2.33, 1318.5, 0.9],
      ];
      for (const [dt, f, d] of mel) {
        stab(ctx, out, t + dt, f, d, { peak: 0.2, drive: 2.2, cutoff: 3400 });
        stab(ctx, send, t + dt, f, d * 1.3, { peak: 0.11, drive: 2.2, cutoff: 2200 });
        stab(ctx, out, t + dt, f * 1.005, d, { peak: 0.09, drive: 2.2, cutoff: 3000, at: 0.008 });
      }
      // a snare roll into the last hit
      for (let i = 0; i < 8; i++) snare(ctx, out, t + 1.5 + i * 0.045, 0.14 + i * 0.02);
      crash(ctx, out, t + 2.33, 0.3);
      kick(ctx, out, t + 2.33, 0.9);
    },
  },
  "assets/audio/sfx-arcade-respawn-whoosh-bright-rising-chime.mp3": {
    dur: 1.3, loud: 0.65,
    f(ctx, out, t, o) {
      const sp = makeSpace(ctx);
      const send = gainOf(ctx, 0.4); send.connect(sp.send);
      // the whoosh under you
      const bp = biquad(ctx, "bandpass", 300, 2.6);
      bp.frequency.setValueAtTime(300, t);
      bp.frequency.exponentialRampToValueAtTime(3400, t + 0.34);
      bp.frequency.exponentialRampToValueAtTime(900, t + 0.7);
      const src = noiseSource(ctx, "white");
      const g = gainOf(ctx, 0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.4, t + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      src.connect(bp).connect(g).connect(out);
      src.start(t); src.stop(t + 0.8);
      // the rising chime
      const line = [392, 523.3, 659.3, 784, 1046.5];
      line.forEach((f, i) => {
        const bt = t + 0.1 + i * 0.075;
        tone(ctx, out, o, { t: bt, type: "sine", f0: f, dur: 0.4, peak: 0.18, a: 0.003 });
        metal(ctx, out, o, { t: bt, f: f * 2.01, dur: 0.18, peak: 0.045 });
        tone(ctx, send, o, { t: bt, type: "sine", f0: f, dur: 0.5, peak: 0.09 });
      });
      burst(ctx, out, o, { t: t + 0.5, dur: 0.09, peak: 0.24, a: 0.001, type: "bandpass", f0: 3600, f1: 1400, q: 1.1 });
      burst(ctx, send, o, { t, dur: 0.4, peak: 0.2, a: 0.01, type: "bandpass", f0: 1200, f1: 3000, q: 1.4 });
    },
  },
};

// the ambience clip has no one-shot: it is a bed (createAmbience), but it is registered here so the
// engine can tell "I know this one" from "I have never heard of it"
export const AMBIENCE_CLIP = "assets/audio/ambience-birdsong-after-rain-dripping-leaves-countryside-loop.mp3";
export const ENGINE_CLIP = "assets/audio/sfx-heavy-tank-diesel-engine-running-with-steel-track-clatter-loop.mp3";

// loops that ride an object: a missile in flight, a smoke cloud on the road
export const LOOP_CLIPS = [
  "assets/audio/sfx-missile-flight-whistle-loop.mp3",
  "assets/audio/sfx-thick-smoke-hiss-loop.mp3",
];

export const MUSIC_CLIPS = Object.keys(MUSIC);

// Every clip the game can ask for, by role — the debug panel counts against this.
export const KNOWN_CLIPS = [...Object.keys(SOUNDS), AMBIENCE_CLIP, ENGINE_CLIP, ...LOOP_CLIPS, ...MUSIC_CLIPS];

// ---------------------------------------------------------------------------------------------
// offline measurement (the debug path: render a clip and report what it actually did)
// ---------------------------------------------------------------------------------------------

export async function measureClip(path, seconds = 2, rate = 1, OAC = globalThis.OfflineAudioContext) {
  const rec = SOUNDS[path];
  const len = Math.ceil(seconds * 44100);
  const ctx = new OAC(1, len, 44100);
  const out = ctx.createGain();
  // measure what the game actually sends to the sfx bus, trim included
  out.gain.value = rec ? trimOf(path) : 1;
  out.connect(ctx.destination);
  makeSpace(ctx).out.connect(out);
  if (rec) rec.f(ctx, out, 0.01, { rate, gain: 1 });
  else if (LOOP_CLIPS.includes(path)) {
    const v = createLoopVoice(ctx, out, path);
    v.update({ gain: 1, pan: 0, speed: 20 });
  }
  else if (path === AMBIENCE_CLIP) { const v = createAmbience(ctx, out); v.update({ gain: 1 }); v.pump(seconds); }
  else if (path === ENGINE_CLIP) {
    const v = createEngineVoice(ctx, out, { full: true });
    v.update({ pitch: 1.0, gain: 1, load: 0.7, boost: 0, speed: 20, level: 1 });
    v.pump(seconds);
  } else if (MUSIC[path]) {
    const m = createMusic(ctx, out, path);
    m.start(1, 0.05);
    m.pump(seconds);
  } else return null;

  const rendered = await ctx.startRendering();
  const d = rendered.getChannelData(0);
  let peak = 0, sum = 0, nz = 0;
  for (let i = 0; i < d.length; i++) {
    const a = Math.abs(d[i]);
    if (a > peak) peak = a;
    sum += d[i] * d[i];
    if (a > 1e-4) nz++;
  }
  const rms = Math.sqrt(sum / d.length);
  return {
    clip: path.split("/").pop(),
    seconds: +seconds.toFixed(2),
    peakDb: +(20 * Math.log10(peak || 1e-9)).toFixed(2),
    rmsDb: +(20 * Math.log10(rms || 1e-9)).toFixed(2),
    peak: +peak.toFixed(4),
    rms: +rms.toFixed(5),
    fillPct: Math.round((nz / d.length) * 100),
  };
}

export default {
  SOUNDS, KNOWN_CLIPS, MUSIC_CLIPS, LOOP_CLIPS, AMBIENCE_CLIP, ENGINE_CLIP, TRIM, trimOf,
  createEngineVoice, createLoopVoice, createAmbience, createMusic, measureClip,
};
