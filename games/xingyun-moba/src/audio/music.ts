// Music track base fm (8187-8278): per-track channels with dry/wet/delay
// sends, a stereo ping-pong delay (1.5 s max, .4 feedback, 2600 Hz lowpass,
// ±0.65 pan), the step scheduler, mood hook, and fade/dispose. Track classes
// (menu lT / battle gT / victory vT / defeat wT) and the music director Ky
// are generated in ./generated/musicTracks (bundle 8279-8881); all their
// randomness flows through mixer.kit.rnd.
import type { Ny } from "./mixer";
import type { L1 } from "./patch";

// Result-track start delays (8168-8170) — battle .3, result .12 used by Ky.
export const eT = 0.3;
export const nT = 0.25;
export const sT = 0.08;

// cm (8172): group [step, ...] rows into per-step buckets.
export function cm<T extends number[]>(rows: T[], steps: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < steps; i++) out.push([]);
  for (const row of rows) out[row[0]].push(row);
  return out;
}

// iT (8179): diatonic scale-up used by the battle brass line.
export function iT(n: number): number {
  const scale = [0, 2, 4, 5, 7, 9, 11];
  const pc = ((n % 12) + 12) % 12;
  const idx = scale.indexOf(pc);
  if (idx < 0) return n + 4;
  const next = idx + 2;
  return n - pc + scale[next % 7] + (next >= 7 ? 12 : 0);
}

export interface MusicLayer {
  dry: GainNode;
  wet: GainNode;
  dly: GainNode;
}

export interface ChanOpts {
  pan?: number;
  rev?: number;
  dly?: number;
  layer?: MusicLayer;
}

export class fm {
  m: Ny;
  step = 0;
  nextT: number;
  killAt = 1 / 0;
  out: GainNode;
  wetOut: GainNode;
  delayIn: GainNode;
  nodes: AudioNode[] = [];
  chanNames: string[] = [];

  constructor(m: Ny, nextT: number, dlyTime: number) {
    this.m = m;
    this.nextT = nextT;
    const ctx = m.ctx;
    this.out = this.keep(ctx.createGain());
    this.out.gain.value = 0;
    this.out.connect(m.musicIn);
    this.wetOut = this.keep(ctx.createGain());
    this.wetOut.gain.value = 0;
    this.wetOut.connect(m.musicRev);
    this.delayIn = this.keep(ctx.createGain());
    const dlA = this.keep(ctx.createDelay(1.5));
    const dlB = this.keep(ctx.createDelay(1.5));
    dlA.delayTime.value = dlyTime;
    dlB.delayTime.value = dlyTime;
    const fbA = this.keep(ctx.createGain());
    const fbB = this.keep(ctx.createGain());
    fbA.gain.value = 0.4;
    fbB.gain.value = 0.4;
    const damp = this.keep(ctx.createBiquadFilter());
    damp.type = "lowpass";
    damp.frequency.value = 2600;
    this.delayIn.connect(dlA);
    dlA.connect(fbA);
    fbA.connect(damp);
    damp.connect(dlB);
    dlB.connect(fbB);
    fbB.connect(dlA);
    if (m.kit.canPan) {
      const panL = this.keep(ctx.createStereoPanner());
      const panR = this.keep(ctx.createStereoPanner());
      panL.pan.value = -0.65;
      panR.pan.value = 0.65;
      dlA.connect(panL);
      dlB.connect(panR);
      panL.connect(this.out);
      panR.connect(this.out);
    } else {
      dlA.connect(this.out);
      dlB.connect(this.out);
    }
  }

  keep<T extends AudioNode>(node: T): T {
    this.nodes.push(node);
    return node;
  }

  layer(gain: number): MusicLayer {
    const ctx = this.m.ctx;
    const send = (dest: AudioNode): GainNode => {
      const node = this.keep(ctx.createGain());
      node.gain.value = gain;
      node.connect(dest);
      return node;
    };
    return { dry: send(this.out), wet: send(this.wetOut), dly: send(this.delayIn) };
  }

  setLayer(l: MusicLayer, v: number, s: number): void {
    const at = this.m.now();
    l.dry.gain.setTargetAtTime(v, at, s);
    l.wet.gain.setTargetAtTime(v, at, s);
    l.dly.gain.setTargetAtTime(v, at, s);
  }

  chan(name: string, gain: number, opts: ChanOpts = {}): GainNode {
    const ctx = this.m.ctx;
    const node = this.keep(ctx.createGain());
    node.gain.value = gain;
    this.chanNames.push(name);
    let tail: AudioNode = node;
    if (opts.pan && this.m.kit.canPan) {
      const pan = this.keep(ctx.createStereoPanner());
      pan.pan.value = opts.pan;
      node.connect(pan);
      tail = pan;
    }
    tail.connect(opts.layer ? opts.layer.dry : this.out);
    if (opts.rev) {
      const send = this.keep(ctx.createGain());
      send.gain.value = opts.rev;
      tail.connect(send);
      send.connect(opts.layer ? opts.layer.wet : this.wetOut);
    }
    if (opts.dly) {
      const send = this.keep(ctx.createGain());
      send.gain.value = opts.dly;
      tail.connect(send);
      send.connect(opts.layer ? opts.layer.dly : this.delayIn);
    }
    return node;
  }

  play(dest: AudioNode, t: number, fn: (p: L1) => void): void {
    fn(this.m.note(dest, t));
  }

  rnd(): number {
    return this.m.kit.rnd();
  }

  fade(v: number, s: number): void {
    const at = this.m.now();
    this.out.gain.setTargetAtTime(v, at, s);
    this.wetOut.gain.setTargetAtTime(v, at, s);
  }

  schedule(now: number, horizon: number): void {
    if (this.nextT < now - 0.1) {
      const dur = this.stepDur();
      const skip = Math.ceil((now - this.nextT) / dur);
      this.step += skip;
      this.nextT += skip * dur;
    }
    while (this.nextT < now + horizon) {
      const dur = this.stepDur();
      this.onStep(this.step, this.nextT, dur);
      this.nextT += dur;
      this.step++;
    }
  }

  mood(_I: number, _tension: number): void {}

  // Overridden by every track class (lT/gT/vT/wT).
  stepDur(): number {
    return 0.5;
  }

  onStep(_step: number, _t: number, _dur: number): void {}

  dispose(): void {
    for (const node of this.nodes) node.disconnect();
    this.nodes.length = 0;
  }
}
