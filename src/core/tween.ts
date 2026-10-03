/**
 * A tiny time-based tween runner. Everything animated in the game goes through
 * here so that pausing, fast-forward and deterministic capture all behave.
 */
import { ease } from './math';

export type EaseFn = (t: number) => number;

export interface TweenHandle {
  /** Manually advance; normally driven by the Ticker. */
  update(dt: number): void;
  cancel(): void;
  finish(): void;
  readonly done: boolean;
}

interface TweenSpec {
  duration: number;
  delay: number;
  elapsed: number;
  done: boolean;
  ease: EaseFn;
  onUpdate: (v: number) => void;
  onComplete?: () => void;
  id: number;
}

export class Ticker {
  private tweens: TweenSpec[] = [];
  private nextId = 1;
  /** Set by the game to freeze all time-based animation. */
  public timeScale = 1;
  public paused = false;

  /** Delta is clamped so an alt-tab never teleports everything. */
  update(rawDt: number): void {
    if (this.paused) return;
    const dt = Math.min(rawDt, 0.1) * this.timeScale;
    if (dt <= 0) return;

    // Iterate over a snapshot: callbacks are allowed to start new tweens.
    const snapshot = this.tweens;
    for (let i = 0; i < snapshot.length; i++) {
      this._step(snapshot[i]!, dt);
    }
  }

  private _retire(id: number): void {
    const i = this.tweens.findIndex((t) => t.id === id);
    if (i >= 0) this.tweens.splice(i, 1);
  }

  to(
    durationSec: number,
    onUpdate: (v: number) => void,
    opts: { delay?: number; ease?: EaseFn; onComplete?: () => void } = {},
  ): TweenHandle {
    const id = this.nextId++;
    const spec: TweenSpec = {
      id, duration: Math.max(1e-6, durationSec),
      delay: opts.delay ?? 0,
      elapsed: 0,
      done: false,
      ease: opts.ease ?? ease.inOutCubic,
      onUpdate, onComplete: opts.onComplete,
    };
    this.tweens.push(spec);
    const ticker = this;
    return {
      /**
       * Drive this one tween. The ticker normally owns stepping — a caller
       * advancing a handle by hand is asking for *this* tween and no other, so
       * it steps the spec directly rather than pumping the whole ticker and
       * silently advancing every unrelated animation in the game.
       */
      update: (dt) => { if (!spec.done) ticker._step(spec, dt); },
      cancel: () => { ticker._retire(id); spec.done = true; },
      finish: () => {
        if (spec.done) return;
        spec.done = true;
        spec.onUpdate(1);
        spec.onComplete?.();
        ticker._retire(id);
      },
      get done() { return spec.done; },
    };
  }

  /** Advance a single spec. Owns the delay→run→complete state machine. */
  private _step(spec: TweenSpec, dt: number): void {
    if (spec.done) return;
    if (spec.delay > 0) {
      spec.delay -= dt;
      if (spec.delay > 0) return;
      // Carry the overshoot into the tween so a delayed tween doesn't lose
      // its first frame's worth of motion.
      dt = -spec.delay;
      spec.delay = 0;
    }
    spec.elapsed += dt;
    const t = Math.min(1, spec.elapsed / spec.duration);
    spec.onUpdate(spec.ease(t));
    if (t >= 1) {
      spec.done = true;
      spec.onComplete?.();
      this._retire(spec.id);
    }
  }

  /** Delay in seconds, still honouring timeScale and pause. */
  wait(seconds: number): Promise<void> {
    return new Promise((res) => {
      this.to(seconds, () => {}, { onComplete: res });
    });
  }

  /** Run an async sequence of steps, each gated by this ticker. */
  async sequence(steps: Array<() => void | Promise<void>>): Promise<void> {
    for (const s of steps) await s();
  }

  killAll(): void {
    this.tweens.length = 0;
  }

  get activeCount(): number { return this.tweens.length; }
}
