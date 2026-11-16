// Mixer Ny (8003-8154): master -> compressor (threshold -9, knee 6, ratio 8,
// attack .003, release .2) -> post gain 1.13 -> soft-clip shaper * .5 ->
// destination; sfxBus/uiBus, musicIn -> musicLp (tone control) -> musicDuck ->
// musicVol; convolver reverb fed by sfxRev/musicRev sends. play() looks the
// recipe up in the generated r1 table, applies the VS loudness map (KS),
// per-key group gap throttle, per-key poly cap and the global voice cap with
// priority stealing; sweep() GCs dead voices (DT pump calls it every 60 ms).
import { RS } from "./kit";
import { L1, type Recipe } from "./patch";
import { r1, KS } from "./generated/recipes";

const ZS = 28; // global voice cap (7993)
const QS = 0.8; // pre-chain trim (7994)
const JS = 1.13; // post-compressor makeup (7995)
const Kf = {
  threshold: -9,
  knee: 6,
  ratio: 8,
  attack: 0.003,
  release: 0.2,
};

// tT (8157): soft-clip WaveShaper curve (4097 samples, .72 knee).
function tT(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(4097) as Float32Array<ArrayBuffer>;
  const knee = 0.72;
  for (let i = 0; i < 4097; i++) {
    const x = ((i / 4096) * 2 - 1) * 2;
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee));
    curve[i] = Math.sign(x) * y * 0.985;
  }
  return curve;
}

// Jl (8155): gain clamp.
const Jl = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export interface PlayOpts {
  when?: number;
  gain?: number;
  lp?: number;
  pan?: number;
  pitch?: number;
  v?: number;
  dur?: number;
  prio?: number;
}

export interface VoiceHandle {
  stop(v?: number): void;
  set(vol: number, pan: number): void;
}

export interface MixerStats {
  played: number;
  throttled: number;
  capped: number;
  stolen: number;
  peakVoices: number;
}

interface Voice {
  key: string;
  patch: L1;
  out: GainNode;
  pan: StereoPannerNode | null;
  lpf: BiquadFilterNode | null;
  send: GainNode | null;
  prio: number;
  vol: number;
  killAt: number;
  stolen: boolean;
}

interface Note {
  patch: L1;
  root: GainNode;
}

export class Ny {
  ctx: BaseAudioContext;
  kit: RS;
  musicIn: GainNode;
  musicRev: GainNode;
  now: () => number;
  stats: MixerStats = { played: 0, throttled: 0, capped: 0, stolen: 0, peakVoices: 0 };
  counts = new Map<string, number>();
  sfxBus: GainNode;
  uiBus: GainNode;
  sfxRev: GainNode;
  musicVol: GainNode;
  musicLp: BiquadFilterNode;
  musicDuck: GainNode;
  master: GainNode;
  voices: Voice[] = [];
  notes: Note[] = [];
  lastAt = new Map<string, number>();
  graph: AudioNode[] = [];

  constructor(ctx: BaseAudioContext, opts: { clock?: () => number; dynamics?: boolean } = {}) {
    this.ctx = ctx;
    this.kit = new RS(ctx);
    this.now = opts.clock ?? (() => ctx.currentTime);
    const mk = (v: number): GainNode => {
      const node = ctx.createGain();
      node.gain.value = v;
      this.graph.push(node);
      return node;
    };
    this.master = mk(1);
    this.master.connect(ctx.destination);
    const chainIn = mk(QS);
    if (opts.dynamics === false) {
      chainIn.gain.value = 1;
      chainIn.connect(this.master);
    } else {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = Kf.threshold;
      comp.knee.value = Kf.knee;
      comp.ratio.value = Kf.ratio;
      comp.attack.value = Kf.attack;
      comp.release.value = Kf.release;
      const post = mk(JS);
      const half = mk(0.5);
      const clip = ctx.createWaveShaper();
      clip.curve = tT();
      chainIn.connect(comp);
      comp.connect(post);
      post.connect(half);
      half.connect(clip);
      clip.connect(this.master);
      this.graph.push(comp, clip);
    }
    this.sfxBus = mk(1);
    this.uiBus = mk(1);
    this.sfxBus.connect(chainIn);
    this.uiBus.connect(chainIn);
    this.musicIn = mk(1);
    this.musicLp = ctx.createBiquadFilter();
    this.musicLp.type = "lowpass";
    this.musicLp.frequency.value = 2e4;
    this.musicLp.Q.value = 0.5;
    this.musicDuck = mk(1);
    this.musicVol = mk(1);
    this.musicIn.connect(this.musicLp);
    this.musicLp.connect(this.musicDuck);
    this.musicDuck.connect(this.musicVol);
    this.musicVol.connect(chainIn);
    this.graph.push(this.musicLp);
    const verb = ctx.createConvolver();
    verb.normalize = false;
    verb.buffer = this.kit.impulse(2.4, 2);
    this.sfxRev = mk(1);
    this.musicRev = mk(1);
    this.sfxRev.connect(verb);
    this.musicRev.connect(verb);
    verb.connect(chainIn);
    this.graph.push(verb);
  }

  play(key: string, o: PlayOpts = {}): VoiceHandle | null {
    const rec = (r1 as unknown as Record<string, Recipe | undefined>)[key];
    if (!rec) return null;
    const at = this.now() + (o.when ?? 0) + 0.004;
    const group = rec.group ?? key;
    const last = this.lastAt.get(group);
    if (last !== undefined && at - last < rec.gap && at >= last) {
      this.stats.throttled++;
      return null;
    }
    const prio = o.prio ?? rec.prio;
    let sameKey = 0;
    let live = 0;
    for (const v of this.voices) {
      if (v.stolen || v.killAt < at) continue;
      live++;
      if (v.key === key) sameKey++;
    }
    if (sameKey >= rec.poly) {
      this.stats.throttled++;
      return null;
    }
    if (live >= ZS && !this.steal(prio, at)) {
      this.stats.capped++;
      return null;
    }
    this.lastAt.set(group, at);
    const ctx = this.ctx;
    const loud = KS(key);
    const out = ctx.createGain();
    out.gain.value = (o.gain ?? 1) * loud;
    let head: AudioNode = out;
    let lpf: BiquadFilterNode | null = null;
    if (o.lp && o.lp < 16e3) {
      lpf = ctx.createBiquadFilter();
      lpf.type = "lowpass";
      lpf.frequency.value = o.lp;
      lpf.Q.value = 0.5;
      head.connect(lpf);
      head = lpf;
    }
    let pan: StereoPannerNode | null = null;
    if (o.pan !== undefined && this.kit.canPan) {
      pan = ctx.createStereoPanner();
      pan.pan.value = o.pan;
      head.connect(pan);
      head = pan;
    }
    head.connect(rec.bus === "ui" ? this.uiBus : this.sfxBus);
    let send: GainNode | null = null;
    if (rec.rev > 0) {
      send = ctx.createGain();
      send.gain.value = rec.rev;
      head.connect(send);
      send.connect(this.sfxRev);
    }
    const patch = new L1(this.kit, out, at);
    patch.pm = (o.pitch ?? 1) * (1 + (this.kit.rnd() * 2 - 1) * rec.jitter);
    patch.dur = o.dur ?? rec.len;
    rec.fn(patch, o.v ?? 0);
    patch.finish();
    const voice: Voice = {
      key,
      patch,
      out,
      pan,
      lpf,
      send,
      prio,
      vol: loud,
      killAt: patch.end + 0.05,
      stolen: false,
    };
    this.voices.push(voice);
    this.stats.played++;
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
    if (live + 1 > this.stats.peakVoices) this.stats.peakVoices = live + 1;
    return {
      stop: (v = 0.15) => {
        const atNow = this.now();
        if (voice.killAt <= atNow) return;
        out.gain.cancelScheduledValues(atNow);
        out.gain.setTargetAtTime(0, atNow, v / 4);
        voice.killAt = Math.min(voice.killAt, atNow + v + 0.05);
      },
      set: (v, p) => {
        const atNow = this.now();
        out.gain.setTargetAtTime(v * voice.vol, atNow, 0.06);
        if (pan) pan.pan.setTargetAtTime(p, atNow, 0.06);
      },
    };
  }

  steal(prio: number, at: number): boolean {
    let victim: Voice | null = null;
    for (const v of this.voices) {
      if (v.stolen || v.killAt < at || v.prio >= prio) continue;
      if (!victim || v.prio < victim.prio) victim = v;
    }
    if (!victim) return false;
    victim.out.gain.cancelScheduledValues(at);
    victim.out.gain.setTargetAtTime(0, at, 0.006);
    victim.killAt = at + 0.04;
    victim.stolen = true;
    this.stats.stolen++;
    return true;
  }

  note(dest: AudioNode, t: number): L1 {
    const root = this.ctx.createGain();
    root.connect(dest);
    const patch = new L1(this.kit, root, t);
    this.notes.push({ patch, root });
    return patch;
  }

  sweep(): void {
    const at = this.now();
    let w = 0;
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (v.killAt < at) {
        v.out.disconnect();
        v.lpf?.disconnect();
        v.pan?.disconnect();
        v.send?.disconnect();
      } else this.voices[w++] = v;
    }
    this.voices.length = w;
    w = 0;
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.patch.end + 0.1 < at) n.root.disconnect();
      else this.notes[w++] = n;
    }
    this.notes.length = w;
  }

  get voiceCount(): number {
    return this.voices.length;
  }

  get noteCount(): number {
    return this.notes.length;
  }

  setVolumes(master: number, sfx: number, music: number): void {
    const at = this.now();
    this.master.gain.setTargetAtTime(Jl(master), at, 0.03);
    this.sfxBus.gain.setTargetAtTime(Jl(sfx), at, 0.03);
    this.uiBus.gain.setTargetAtTime(Jl(sfx), at, 0.03);
    this.sfxRev.gain.setTargetAtTime(Jl(sfx), at, 0.03);
    this.musicVol.gain.setTargetAtTime(Jl(music), at, 0.03);
    this.musicRev.gain.setTargetAtTime(Jl(music), at, 0.03);
  }

  fadeMaster(v: number, s: number): void {
    const at = this.now();
    this.master.gain.cancelScheduledValues(at);
    this.master.gain.setTargetAtTime(v, at, s);
  }

  duck(v: number, f: number): void {
    const at = this.now();
    this.musicDuck.gain.cancelScheduledValues(at);
    this.musicDuck.gain.setTargetAtTime(v, at, 0.04);
    this.musicDuck.gain.setTargetAtTime(1, at + f, 0.35);
  }

  setMusicTone(f: number): void {
    this.musicLp.frequency.setTargetAtTime(f, this.now(), 0.25);
  }

  dispose(): void {
    for (const v of this.voices) v.out.disconnect();
    for (const n of this.notes) n.root.disconnect();
    this.voices.length = 0;
    this.notes.length = 0;
    for (const node of this.graph) node.disconnect();
    this.graph.length = 0;
  }
}
