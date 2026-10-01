// Audio: local clips only. A clip path resolves to a file under assets/; if the file is not present the
// play is a silent no-op, so the game runs before any media is dropped in. Spatial sounds attenuate
// with distance; the music bus crossfades.

export class Audio {
  constructor() {
    this.buffers = new Map();      // path -> AudioBuffer | null (null = known missing)
    this.ctx = null;
    this.current = null;           // the music source
    this.missing = new Set();
    this.listener = { x: 0, y: 0, z: 0 };
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  // Load a clip by its tree path. Cached; a 404 is remembered as missing so it is not retried.
  async load(path) {
    if (this.buffers.has(path)) return this.buffers.get(path);
    const ctx = this.ensure();
    if (!ctx) return null;
    const url = "/" + String(path).replace(/^\/+/, "");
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

  // Play a clip. opts: { volume, pitch, position, maxDistance, loop, follow }.
  play(path, opts = {}) {
    const ctx = this.ensure();
    if (!ctx) return;
    const cached = this.buffers.get(path);
    if (cached === null) return;             // known missing: silent
    const start = () => {
      const buf = this.buffers.get(path);
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = !!opts.loop;
      if (opts.pitch) src.playbackRate.value = opts.pitch;
      const gain = ctx.createGain();
      let vol = (opts.volume ?? 0.8);
      if (opts.position && opts.maxDistance) {
        const d = Math.hypot(opts.position.x - this.listener.x, opts.position.y - this.listener.y, opts.position.z - this.listener.z);
        vol *= Math.max(0, 1 - d / opts.maxDistance);
      }
      gain.gain.value = vol;
      src.connect(gain).connect(this.master);
      src.start();
    };
    if (cached) start();
    else this.load(path).then(() => start());
  }

  // The music bus: one loop at a time, crossfaded.
  playMusic(path, opts = {}) {
    if (this.current?.path === path) return;
    this.stopMusic(opts.fade ?? 1);
    const ctx = this.ensure();
    if (!ctx) return;
    const cached = this.buffers.get(path);
    const begin = () => {
      const buf = this.buffers.get(path);
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const gain = ctx.createGain();
      const target = opts.volume ?? 0.5;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(target, ctx.currentTime + (opts.fade ?? 1));
      src.connect(gain).connect(this.master);
      src.start();
      this.current = { path, src, gain };
    };
    if (cached) begin();
    else this.load(path).then(() => begin());
  }

  stopMusic(fade = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.current) return;
    const { src, gain } = this.current;
    gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + fade);
    setTimeout(() => { try { src.stop(); } catch {} }, fade * 1000 + 50);
    this.current = null;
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

  setListener(p) { this.listener = p; }
}
