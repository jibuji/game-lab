// Audio: the local sound of the game.
//
// Nothing in assets/ is committed, so this engine does not fetch anything. Every clip the game names in
// scripts/lib/data/*.yml is SYNTHESISED at run time by the kit in runtime/builtins/audio.js — the
// diesel under the tank, the cannon, every item, the countdown, the music. The shape a caller expects
// is unchanged: `play(clip, opts)`, `setListener(p)`, `musicApi`, and `load(path)` for anyone who does
// drop a real file in assets/audio/.
//
// The bus tree:
//
//   limiter -> master -> destination            (nothing clips)
//     sfx  -> <- the limiter          one-shots, positioned in 3D
//     engine                          the tanks' continuous voices
//     music -> duck -> the limiter    the sequenced beds, pushed down by anything loud
//     ambience -> duck
//     space  (a synthesised outdoor reverb) sits off the sfx bus
//
// The browser will not let a page make a sound until the player touches it, so nothing is created
// until unlock() is called from a real gesture: before that the engine is silent, throws nothing and
// logs nothing.

import {
  SOUNDS, KNOWN_CLIPS, MUSIC_CLIPS, LOOP_CLIPS, AMBIENCE_CLIP, ENGINE_CLIP, trimOf, makeSpace,
  createEngineVoice, createLoopVoice, createAmbience, createMusic, measureClip,
} from "../builtins/audio.js";
import { assetUrl } from "../loader/asset.js";

const clipOf = (p) => String(p ?? "").replace(/^\/+/, "");
const nameOf = (p) => clipOf(p).split("/").pop().replace(/\.mp3$/, "");
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// How the mix is balanced. Every number here is a level in the bus tree, not a magic constant in a
// recipe, so the whole game can be re-mixed from one place.
const MIX = {
  master: 0.9,
  sfx: 0.95,
  engine: 0.62,          // the engine is the bed everything else sits on: -22 dBFS or so
  music: 0.34,
  ambience: 0.5,
  duckTo: 0.42,          // how far the music drops under a loud one-shot
  duckHold: 0.28,        // s
  duckBack: 0.5,         // s to come back up
  duckLoud: 0.7,         // a one-shot above this `loud` weight pushes the music down
  countdownEngine: 0.5,  // the engine idles back during the countdown so the beeps read
  countdownMusic: 0.78,
  rivalEngines: 4,       // how many rivals get a (cheaper) engine voice
  voiceBudget: 44,       // one-shots alive at once; past this the quietest is dropped
  maxDelay: 0.18,        // s of sound-travel delay, capped so the cannon stays with its own muzzle
};

export class Audio {
  constructor(runtime = null) {
    this.runtime = runtime;
    this.buffers = new Map();        // path -> AudioBuffer | null (null = known missing file)
    this.missing = new Set();
    this.ctx = null;
    this.current = null;             // the music voice
    this.listener = { x: 0, y: 0, z: 0 };
    this.fwd = { x: 0, y: 0, z: -1 };   // where the camera looks; set by setListener(p, cam)
    this.right = { x: 1, y: 0, z: 0 };
    this.unlocked = false;
    this.started = 0;                // AudioContext time of the first unlock
    this.debug = /audioDebug/.test(globalThis.location?.search ?? "");
    this.debugLog = [];              // the last N clips with their levels
    this.unmapped = new Map();       // clips asked for that this engine has never heard of
    this.engines = new Map();        // object id -> engine voice
    this.loops = new Map();          // object id -> looping voice
    this.voices = new Map();         // one-shot id -> { end, level, clip }
    this.ambience = null;
    this.pendingMusic = null;
    this.musicTarget = 0;
    this.ambienceTarget = 0;
    this.musicShape = 1;
    this.skipped = 0;              // one-shots asked for before the page was touched
    this.vid = 0;
    this.last = performance.now();
    this.engineDuck = 1;
    this.countdowns = { beep: 0, go: 0 };
  }

  // ---- the graph -------------------------------------------------------------------------

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC({ latencyHint: "interactive" });
    this.ctx = ctx;

    const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -5;      // dBFS: the ceiling
    this.limiter.knee.value = 2;
    this.limiter.ratio.value = 14;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.14;
    this.master = g(MIX.master);
    this.limiter.connect(this.master).connect(ctx.destination);

    this.sfx = g(MIX.sfx);           this.sfx.connect(this.limiter);
    this.engineBus = g(MIX.engine);  this.engineBus.connect(this.limiter);
    this.musicDuck = g(1);           this.musicDuck.connect(this.limiter);
    this.ambienceDuck = g(1);        this.ambienceDuck.connect(this.limiter);
    this.music = g(1);               this.music.connect(this.musicDuck);   // the voice carries the level
    this.ambBus = g(1);              this.ambBus.connect(this.ambienceDuck);

    // the outdoor space every boom lands in, and a tap on the master for the debug meter
    makeSpace(ctx).out.connect(this.sfx);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.limiter.connect(this.analyser);
    this.analyser.connect(g(0)).connect(ctx.destination);   // a leaf node still has to be pulled
    this.probe = new Float32Array(this.analyser.fftSize);

    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    this.started = ctx.currentTime;
    return ctx;
  }

  // The first real key or click. Until this runs there is no AudioContext at all, so the browser has
  // nothing to complain about and the game is simply quiet.
  unlock() {
    if (this.unlocked) return;
    const ctx = this.ensure();
    if (!ctx) return;
    this.unlocked = true;
    this.started = ctx.currentTime;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    this.replayPending();
    // a tab that was hidden comes back with its context suspended; bring it up again
    if (globalThis.document) {
      globalThis.document.addEventListener("visibilitychange", () => {
        if (!globalThis.document.hidden && this.ctx?.state === "suspended") this.ctx.resume().catch(() => {});
      });
    }
  }

  // Anything the referee asked for while the page was still locked: the music, mostly.
  replayPending() {
    const want = this.pendingMusic;
    this.pendingMusic = null;
    if (want) this.playMusic(want.path, want.opts);
  }

  // ---- where a sound is ------------------------------------------------------------------

  // Distance, pan and delay for a world point, against the camera. The engine behind the player and a
  // shell landing off to the left are the same call.
  placeAt(p, maxDistance) {
    const L = this.listener;
    const dx = (p?.x ?? L.x) - L.x, dy = (p?.y ?? L.y) - L.y, dz = (p?.z ?? L.z) - L.z;
    const dist = Math.hypot(dx, dy, dz);
    const max = maxDistance || 120;
    const k = clamp(1 - dist / max, 0, 1);
    const inv = dist > 0.001 ? 1 / dist : 0;
    // left/right, and front/behind, read off the listener's own frame (set by setListener from the camera)
    const side = (dx * this.right.x + dz * this.right.z) * inv;
    const ahead = (dx * this.fwd.x + dz * this.fwd.z) * inv;
    // a gentle falloff, not a steep one: a rival 30 m up the road still has to be audible over your own
    // engine, and a shell landing 90 m away has to be heard at all
    return {
      dist, gain: Math.pow(k, 1.15), pan: clamp(side, -1, 1) * 0.92,
      behind: ahead < -0.15,
      delay: Math.min(MIX.maxDelay, dist / 343),
    };
  }

  // A gain that is the caller's volume, faded in and out over the life of the voice so a one-shot can
  // never click, plus a lowpass that closes with distance.
  voiceGain(level, dur) {
    const ctx = this.ctx, t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, level), t + 0.004);
    g.gain.setValueAtTime(Math.max(0.0002, level), t + Math.max(0.01, dur * 0.8));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.03);
    return g;
  }

  // ---- playing a one-shot ----------------------------------------------------------------

  // play(clip, { volume, pitch, position, maxDistance }). The call the whole game already makes.
  // Play a clip. opts: { volume, pitch, position, maxDistance, loop }.
  play(clip, opts = {}) {
    const path = clipOf(clip);
    if (!path || this.faults > 0) return;
    try {
      this.sound(path, opts);
    } catch (e) {
      this.faults = (this.faults ?? 0) + 1;
      if (this.faults === 1) console.error("[audio] a sound failed to build; the rest of the mix carries on", e);
    }
  }

  sound(path, opts = {}) {
    if (!this.unlocked) { this.skipped++; return; }
    const ctx = this.ensure();
    if (!ctx) return;

    const rec = SOUNDS[path];
    if (!rec) {
      // not a recipe: fall back to a real file if one is there, otherwise remember that we have
      // never heard of this clip so the debug panel can say so
      if (this.buffers.get(path) !== null) this.fromFile(path, opts);
      else if (this.buffers.get(path) === undefined) this.tryFileThenGiveUp(path, opts);
      return;
    }

    if (this.voices.size >= MIX.voiceBudget) this.cullVoices();
    const near = opts.position ? this.placeAt(opts.position, opts.maxDistance) : { gain: 1, pan: 0, delay: 0, dist: 0, behind: false };
    const level = clamp((opts.volume ?? 0.8), 0, 1.2) * near.gain * trimOf(path);
    if (level < 0.0008) { this.note(path, 0, "culled"); return; }

    const t0 = ctx.currentTime + 0.005 + near.delay;
    const out = ctx.createGain();
    out.gain.value = 1;
    let tail = out;
    if (near.dist > 2) {                                   // distance is dull as well as quiet
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = clamp(19000 * near.gain + 900, 900, 19000) * (near.behind ? 0.6 : 1);
      out.connect(lp);
      tail = lp;
    }
    if (near.pan) { const p = ctx.createStereoPanner(); p.pan.value = near.pan; tail.connect(p); tail = p; }
    tail.connect(this.sfx);
    const gate = this.voiceGain(level, rec.dur);
    gate.connect(out);
    rec.f(ctx, gate, t0, { rate: opts.pitch ?? 1, gain: 1 });

    const id = ++this.vid;
    this.voices.set(id, { end: ctx.currentTime + rec.dur + near.delay + 0.1, level, clip: path });
    this.note(path, level, "one-shot", { dist: +near.dist.toFixed(1), pan: +near.pan.toFixed(2) });
    // something loud pushes the music down, then lets it back up
    if (rec.loud >= MIX.duckLoud) this.duck(rec.loud);
  }

  // A clip the kit does not know: try the file once, and if there is none, give up quietly.
  tryFileThenGiveUp(path, opts) {
    this.unmapped.set(path, (this.unmapped.get(path) ?? 0) + 1);
    this.load(path).then((buf) => { if (buf) this.fromFile(path, opts); });
  }

  fromFile(path, opts = {}) {
    const ctx = this.ensure();
    const buf = this.buffers.get(path);
    if (!ctx || !buf) return;
    const near = opts.position ? this.placeAt(opts.position, opts.maxDistance) : { gain: 1, pan: 0, delay: 0, dist: 0 };
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = !!opts.loop;
    if (opts.pitch) src.playbackRate.value = opts.pitch;
    const g = ctx.createGain();
    g.gain.value = clamp(opts.volume ?? 0.8, 0, 1.2) * near.gain;
    src.connect(g);
    if (near.pan) { const p = ctx.createStereoPanner(); p.pan.value = near.pan; g.connect(p).connect(this.sfx); }
    else g.connect(this.sfx);
    src.start(ctx.currentTime + near.delay);
    this.note(path, g.gain.value, "file");
  }

  cullVoices() {
    // drop the quietest live one-shots until there is room again
    const live = [...this.voices.entries()].sort((a, b) => a[1].level - b[1].level);
    const drop = Math.ceil(this.voices.size / 4);
    for (let i = 0; i < drop && i < live.length; i++) this.voices.delete(live[i][0]);
  }

  duck(weight = 1) {
    const t = this.ctx.currentTime;
    for (const g of [this.musicDuck, this.ambienceDuck]) {
      if (!g) continue;
      const depth = 1 - (1 - MIX.duckTo) * clamp(weight, 0, 1);
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(depth, t + 0.03);
      g.gain.setValueAtTime(depth, t + MIX.duckHold);
      g.gain.linearRampToValueAtTime(1, t + MIX.duckHold + MIX.duckBack);
    }
  }

  // ---- the file path, kept for anyone who drops a real clip in assets/audio/ ---------------

  // Load a clip by its tree path. Cached; a 404 is remembered as missing so it is not retried.
  async load(path) {
    if (this.buffers.has(path)) return this.buffers.get(path);
    const ctx = this.ensure();
    if (!ctx) return null;
    const url = assetUrl(path);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      this.buffers.set(path, buf);
      return buf;
    } catch {
      this.buffers.set(path, null);
      this.missing.add(path);
      return null;
    }
  }

  // ---- music -----------------------------------------------------------------------------

  playMusic(path, opts = {}) {
    const p = clipOf(path);
    if (!p || this.faults > 0) return;
    try {
      this.musicVoice(p, opts);
    } catch (e) {
      this.faults = (this.faults ?? 0) + 1;
      if (this.faults === 1) console.error("[audio] a music bed failed to start", e);
    }
  }

  musicVoice(p, opts = {}) {
    if (!this.unlocked) { this.pendingMusic = { path: p, opts }; return; }
    const ctx = this.ensure();
    if (!ctx) return;
    const want = clamp(opts.volume ?? MIX.music, 0, 1);
    this.musicTarget = want;
    if (this.current?.path === p) { this.current.setGain(want * this.musicShape, 0.5); return; }
    this.stopMusic(opts.fade ?? 1);
    if (!MUSIC_CLIPS.includes(p)) { this.note(p, 0, "no-music-recipe"); return; }
    const v = createMusic(ctx, this.music, p);
    this.current = v;
    v.start(want * this.musicShape, opts.fade ?? 1);
    this.note(p, want, "music");
  }

  stopMusic(fade = 1) {
    const v = this.current;
    this.current = null;
    this.musicTarget = 0;
    this.pendingMusic = null;
    v?.stop(fade);
  }

  nowMusic() { return this.current?.path ?? null; }

  // The ctx.music API the referee drives.
  get musicApi() {
    return {
      play: (path, opts) => this.playMusic(path, opts),
      stop: (opts) => this.stopMusic(opts?.fade ?? 1),
      now: () => this.nowMusic(),
    };
  }

  // ---- the frame hook --------------------------------------------------------------------

  // Called once a frame from runtime/main.js. It moves the listener and then does the work that has to
  // happen on the frame: the engines, the loops riding objects, the music scheduler, the beds.
  //
  // The whole per-frame body is guarded. This runs inside the game's frame loop, so an exception here
  // would abort simulation and rendering too; a sound that fails to build is worth one line in the
  // console, never a frozen game.
  setListener(p, cam) {
    this.listener = p ?? this.listener;
    if (cam?.matrixWorld?.elements) {
      const e = cam.matrixWorld.elements;
      const n = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l }; };
      this.fwd = n(-e[8], -e[9], -e[10]);
      this.right = n(e[0], e[1], e[2]);
    }
    if (!this.unlocked) return;
    const now = performance.now();
    const dt = clamp((now - this.last) / 1000, 0, 0.2);
    this.last = now;
    if (this.faults > 0) return;               // already broken: stop touching the graph every frame
    try {
      this.frame(dt);
    } catch (e) {
      this.faults = (this.faults ?? 0) + 1;
      if (this.faults === 1) console.error("[audio] the per-frame sound update failed; going quiet rather than taking the frame loop with it", e);
    }
  }

  frame(dt) {
    if (!this.ctx) return;
    const race = this.runtime?.place?.state?.race ?? null;
    const phase = race?.phase ?? null;

    this.syncEngines(dt, phase);
    this.syncLoops();
    this.syncBeds();
    this.current?.update();

    // the music is the race's own volume, shaped by the phase (the countdown keeps the beeps readable)
    const shape = phase === "countdown" ? MIX.countdownMusic : 1;
    if (this.current && Math.abs(shape - this.musicShape) > 0.01) {
      this.musicShape = shape;
      this.current.setGain(this.musicTarget * shape, 0.6);
    }
    this.ambience?.update({ gain: this.ambienceTarget });

    // forget the one-shots that have finished
    const t = this.ctx.currentTime;
    for (const [id, v] of this.voices) if (v.end < t) this.voices.delete(id);
  }

  // The tanks. The one the player drives gets the full voice; the nearest few rivals get a cheaper
  // one. Every parameter is a ramp, so nothing restarts and nothing ticks when a speed crosses zero.
  syncEngines(dt, phase) {
    const rt = this.runtime;
    if (!rt?.objects) return;
    const tanks = [];
    for (const o of rt.objects.values()) {
      if (!(o.tags ?? []).includes("tank")) continue;
      if (!o.audio) continue;
      tanks.push(o);
    }
    const controlled = tanks.find((o) => o.controller != null) ?? tanks[0] ?? null;

    // keep at most N rivals: sort the rest by distance and drop the far ones
    const rivals = tanks.filter((o) => o !== controlled);
    rivals.sort((a, b) => this.distTo(a) - this.distTo(b));
    const wanted = [controlled, ...rivals.slice(0, MIX.rivalEngines)].filter(Boolean);
    const wantedIds = new Set(wanted.map((o) => o.id));

    for (const [id, v] of this.engines) {
      if (!wantedIds.has(id)) { v.stop(); this.engines.delete(id); }
    }

    for (const o of wanted) {
      const isYou = o === controlled;
      let v = this.engines.get(o.id);
      if (!v) { v = createEngineVoice(this.ctx, this.engineBus, { full: isYou }); this.engines.set(o.id, v); }
      const a = o.audio;
      const p = o.feetPosition ?? { x: 0, y: 0, z: 0 };
      const v3 = o.velocity ?? { x: 0, y: 0, z: 0 };
      const spd = Math.hypot(v3.x, v3.z);
      // the throttle is not published, so it is read off what the tank is doing: how fast it is going,
      // plus how fast that is changing
      const m = v.mem ??= { spd: 0, acc: 0 };
      const acc = (spd - m.spd) / Math.max(dt, 1 / 240);
      m.acc += (clamp(acc, -14, 14) - m.acc) * Math.min(1, dt * 8);
      m.spd = spd;
      const top = 22;
      const boost = ((o.state?.boostUntil ?? 0) > (rt.clock ?? 0) || o.state?.turboOn) ? 1 : 0;
      const frozen = !!o.state?.frozen;
      const load = clamp(spd / top + Math.max(0, m.acc) * 0.07 + (frozen ? 0 : 0.14), 0, 1);
      const near = this.placeAt(p, a.maxDistance ?? 70);
      const duck = phase === "countdown" ? MIX.countdownEngine : 1;
      v.update({
        pitch: a.pitch ?? 0.72,
        rate: 1,
        gain: (a.gain ?? 0.32) * near.gain * duck * (isYou ? 1 : 0.8),
        load, boost, speed: spd, level: isYou ? 1 : 0.7,
        pan: isYou ? 0 : near.pan,
      });
    }
    this.engineDuck = phase === "countdown" ? MIX.countdownEngine : 1;
  }

  distTo(o) {
    const p = o.feetPosition, L = this.listener;
    return Math.hypot((p?.x ?? 0) - L.x, (p?.z ?? 0) - L.z);
  }

  // A looping bed on a moving object: the missile in flight, the smoke cloud on the road.
  syncLoops() {
    const rt = this.runtime;
    if (!rt?.objects) return;
    const seen = new Set();
    for (const o of rt.objects.values()) {
      const a = o.audio;
      if (!a?.loop || !LOOP_CLIPS.includes(clipOf(a.clip))) continue;
      seen.add(o.id);
      let v = this.loops.get(o.id);
      if (!v) { v = createLoopVoice(this.ctx, this.sfx, clipOf(a.clip)); this.loops.set(o.id, v); }
      const p = o.feetPosition ?? { x: 0, y: 0, z: 0 };
      const near = this.placeAt(p, a.maxDistance ?? 60);
      const v3 = o.velocity ?? { x: 0, y: 0, z: 0 };
      v.update({ gain: (a.gain ?? 0.3) * near.gain, pan: near.pan, speed: Math.hypot(v3.x, v3.z) });
    }
    for (const [id, v] of this.loops) if (!seen.has(id)) { v.stop(); this.loops.delete(id); }
  }

  // Global beds: the place's ambience object. Its music object is left to the referee, which owns the
  // race's music, so two beds never fight.
  syncBeds() {
    const rt = this.runtime;
    if (!rt?.objects || this.ambience) return;
    for (const o of rt.objects.values()) {
      if (clipOf(o.audio?.clip) !== AMBIENCE_CLIP) continue;
      this.ambience = createAmbience(this.ctx, this.ambBus);
      this.ambienceTarget = (o.audio?.gain ?? 0.12) * 1.2;
      this.note(AMBIENCE_CLIP, this.ambienceTarget, "bed");
      return;
    }
  }

  // ---- the debug panel --------------------------------------------------------------------

  note(clip, level, kind = "one-shot", extra = {}) {
    this.debugLog.push({ t: +((this.ctx?.currentTime ?? 0) - this.started).toFixed(2), clip: nameOf(clip), level: +Number(level).toFixed(4), kind, ...extra });
    if (this.debugLog.length > 28) this.debugLog.shift();
  }

  // What the engine has actually played. Cheap, guarded, harmless in production: it reads live
  // parameter values and a ring buffer, and starts nothing.
  debugState() {
    const ctx = this.ctx;
    let peak = 0;
    if (ctx && this.analyser) {
      this.analyser.getFloatTimeDomainData(this.probe);
      for (let i = 0; i < this.probe.length; i++) { const a = Math.abs(this.probe[i]); if (a > peak) peak = a; }
    }
    const db = (v) => (v > 0 ? +(20 * Math.log10(v)).toFixed(1) : -120);
    const engines = [];
    for (const [id, v] of this.engines) {
      const o = this.runtime?.objects?.get(id);
      engines.push({
        id, full: v.kind === "engine",
        pitch: o?.audio?.pitch ?? null,
        gain: +v.level().toFixed(4),
        speed: +(Math.hypot(o?.velocity?.x ?? 0, o?.velocity?.z ?? 0)).toFixed(1),
        you: !!o?.controller,
        age: v.startedAt != null && ctx ? +(ctx.currentTime - v.startedAt).toFixed(1) : null,
        stops: v.stops ?? 0,
        read: v.read ? v.read() : null,
      });
    }
    const races = {};
    for (const [c, n] of this.unmapped) races[c] = n;
    return {
      unlocked: this.unlocked,
      ctxState: ctx?.state ?? null,
      sampleRate: ctx?.sampleRate ?? null,
      master: ctx ? +this.master.gain.value.toFixed(3) : null,
      masterDb: ctx ? db(this.master.gain.value) : null,
      out: ctx ? db(peak) : null,
      voices: this.voices.size,
      engines,
      loops: this.loops.size,
      music: this.nowMusic() ? nameOf(this.nowMusic()) : null,
      musicGain: ctx ? +this.music.gain.value.toFixed(4) : null,
      musicLevel: this.current ? +this.current.level().toFixed(4) : null,
      ambience: !!this.ambience,
      duck: ctx ? +this.musicDuck.gain.value.toFixed(3) : null,
      phase: this.runtime?.place?.state?.race?.phase ?? null,
      skippedBeforeUnlock: this.skipped,
      unmapped: races,
      recent: this.debugLog.slice(-16),
    };
  }

  // Render clips through an OfflineAudioContext and report what each one really did. Guarded behind
  // `audio.debug` (on with ?audioDebug in the URL) because it is expensive and it starts nothing on
  // the device.
  async debugMeasure(paths, seconds = 2) {
    if (!this.debug) return { error: "debugMeasure is off; set window.__tankRally.audio.debug = true" };
    const list = (Array.isArray(paths) ? paths : [paths]).filter(Boolean);
    const out = [];
    for (const p of list) {
      const r = await measureClip(clipOf(p), seconds);
      out.push(r ?? { clip: nameOf(p), peakDb: -120, rmsDb: -120, peak: 0, fillPct: 0, error: "no recipe" });
    }
    return { at: this.ctx ? +(this.ctx.currentTime - this.started).toFixed(2) : 0, measured: out };
  }

  // Every clip the game names, so a missing recipe is a bug someone can see.
  get catalog() { return KNOWN_CLIPS.map((c) => ({ clip: nameOf(c), path: c, kind: this.kindOf(c) })); }
  get paths() { return [...KNOWN_CLIPS]; }
  kindOf(p) {
    const c = clipOf(p);
    if (SOUNDS[c]) return "one-shot";
    if (c === ENGINE_CLIP) return "engine";
    if (c === AMBIENCE_CLIP) return "ambience";
    if (LOOP_CLIPS.includes(c)) return "loop";
    if (MUSIC_CLIPS.includes(c)) return "music";
    return "unknown";
  }
}

export { MIX };
export default Audio;
