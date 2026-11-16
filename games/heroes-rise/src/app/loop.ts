// Fixed-step loop: accumulator kq (76782) + driver Sq (76807) with the
// original budgets — maxFrameDt 0.25 (1.0 fast), maxSteps 6 (30 fast),
// simBudgetMs 80 (240 fast), gap reset 5 s.
export interface LoopEnv {
  raf(fn: () => void): number;
  caf(id: number): void;
  now(): number;
}

export interface LoopHooks {
  step(): void;
  drain(): { type: string }[];
  events(events: { type: string }[], steps: number, prevCount: number): void;
  frame(info: LoopInfo): void;
  error?(err: unknown): void;
}

export interface LoopInfo {
  alpha: number;
  dt: number;
  steps: number;
  paused: boolean;
  simMs: number;
  now: number;
}

export interface StepperOpts {
  stepDt: number;
  maxFrameDt?: number;
  maxSteps?: number;
  speed?: number;
  gapResetSec?: number;
  simBudgetMs?: number;
}

export class kq {
  stepDt: number;
  maxFrameDt: number;
  maxSteps: number;
  acc = 0;
  droppedTime = 0;

  constructor(opts: StepperOpts) {
    if (!(opts.stepDt > 0)) throw new Error("stepDt 必须为正数");
    this.stepDt = opts.stepDt;
    this.maxFrameDt = opts.maxFrameDt ?? 0.25;
    this.maxSteps = Math.max(1, Math.floor(opts.maxSteps ?? 6));
  }

  advance(dt: number, speed = 1): number {
    if (!(dt > 0) || !(speed > 0)) return 0;
    this.acc += Math.min(dt, this.maxFrameDt) * speed;
    let steps = Math.floor(this.acc / this.stepDt + 1e-9);
    const cap = this.maxSteps * Math.max(1, Math.ceil(speed));
    if (steps > cap) {
      this.droppedTime += (steps - cap) * this.stepDt;
      steps = cap;
      this.acc = 0;
    } else {
      this.acc = Math.max(0, this.acc - steps * this.stepDt);
    }
    return steps;
  }

  get alpha(): number {
    const t = this.acc / this.stepDt;
    return t < 0 ? 0 : t > 0.999999 ? 0.999999 : t;
  }

  reset(): void {
    this.acc = 0;
  }
}

export class Sq {
  hooks: LoopHooks;
  env: LoopEnv;
  stepper: kq;
  speed: number;
  frames = 0;
  ticks = 0;
  gapResets = 0;
  gapResetSec: number;
  simBudgetMs: number;
  private rafId = 0;
  private active = false;
  private isPaused = false;
  private last = -1;
  info: LoopInfo = { alpha: 0, dt: 0, steps: 0, paused: false, simMs: 0, now: 0 };

  private onRaf = (): void => {
    this.rafId = 0;
    if (!this.active) return;
    this.rafId = this.env.raf(this.onRaf);
    this.runFrame(this.env.now());
  };

  constructor(hooks: LoopHooks, env: LoopEnv, opts: StepperOpts) {
    this.hooks = hooks;
    this.env = env;
    this.stepper = new kq(opts);
    this.speed = opts.speed ?? 1;
    this.gapResetSec = opts.gapResetSec ?? 5;
    this.simBudgetMs = opts.simBudgetMs ?? 80;
  }

  get running(): boolean {
    return this.active;
  }

  get paused(): boolean {
    return this.isPaused;
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    this.resetClock();
    this.rafId = this.env.raf(this.onRaf);
  }

  stop(): void {
    this.active = false;
    if (this.rafId) this.env.caf(this.rafId);
    this.rafId = 0;
  }

  setPaused(paused: boolean): void {
    if (paused !== this.isPaused) {
      this.isPaused = paused;
      if (!paused) this.stepper.reset();
    }
  }

  resetClock(): void {
    this.stepper.reset();
    this.last = -1;
  }

  runFrame(now: number): void {
    const hooks = this.hooks;
    try {
      let dt = this.last < 0 ? 0 : (now - this.last) / 1000;
      this.last = now;
      if (dt < 0) dt = 0;
      if (dt > this.gapResetSec) {
        dt = 0;
        this.stepper.reset();
        this.gapResets++;
      }
      if (dt > this.stepper.maxFrameDt) dt = this.stepper.maxFrameDt;
      let steps = 0;
      let simMs = 0;
      let events: { type: string }[] | null = null;
      let prevCount = 0;
      if (!this.isPaused) {
        const wanted = this.stepper.advance(dt, this.speed);
        if (wanted > 0) {
          const env = this.env;
          const started = env.now();
          let overflowed = false;
          while (steps < wanted) {
            hooks.step();
            steps++;
            const drained = hooks.drain();
            prevCount = events ? events.length : 0;
            if (drained.length > 0) {
              if (!events) events = drained;
              else {
                if (!overflowed) {
                  events = events.slice();
                  overflowed = true;
                }
                for (const e of drained) events.push(e);
              }
            }
            if ((steps & 3) === 0 && steps < wanted && env.now() - started > this.simBudgetMs) {
              this.stepper.droppedTime += (wanted - steps) * this.stepper.stepDt;
              this.stepper.reset();
              break;
            }
          }
          simMs = env.now() - started;
          this.ticks += steps;
        }
      }
      if (events) hooks.events(events, steps, prevCount);
      const info = this.info;
      info.alpha = this.stepper.alpha;
      info.dt = dt;
      info.steps = steps;
      info.paused = this.isPaused;
      info.simMs = simMs;
      info.now = now;
      this.frames++;
      hooks.frame(info);
    } catch (err) {
      this.stop();
      if (hooks.error) hooks.error(err);
      else throw err;
    }
  }
}

export const rafEnv = (): LoopEnv => ({
  raf: (fn) => requestAnimationFrame(fn),
  caf: (id) => cancelAnimationFrame(id),
  now: () => performance.now(),
});
