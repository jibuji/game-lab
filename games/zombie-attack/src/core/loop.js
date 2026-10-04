/**
 * Fixed-timestep game loop with a speed multiplier and pause.
 *
 * Gameplay always advances in exact 1/60 s steps so that timings (sun cadence,
 * reloads, wave pacing) are reproducible no matter what the display does. That
 * reproducibility is what lets the critic harness fast-forward a whole level.
 */
export class Loop {
  constructor({ update, render, step = 1 / 60, maxCatchUp = 8 } = {}) {
    this.update = update;
    this.render = render;
    this.step = step;
    this.maxCatchUp = maxCatchUp;
    this.speed = 1;
    this.paused = false;
    this.accumulator = 0;
    this.last = 0;
    this.running = false;
    this.frame = 0;
    /** Simulated seconds since start, excluding pause. */
    this.elapsed = 0;
    this._raf = null;
    this.fps = 0;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      this._raf = requestAnimationFrame(tick);
      let delta = (now - this.last) / 1000;
      this.last = now;
      if (delta > 0.25) delta = 0.25; // tab was backgrounded
      this._fpsAccum += delta;
      this._fpsFrames++;
      if (this._fpsAccum >= 0.5) {
        this.fps = this._fpsFrames / this._fpsAccum;
        this._fpsAccum = 0;
        this._fpsFrames = 0;
      }
      if (!this.paused) {
        this.accumulator += delta * this.speed;
        let steps = 0;
        while (this.accumulator >= this.step && steps < this.maxCatchUp) {
          this.update(this.step);
          this.elapsed += this.step;
          this.accumulator -= this.step;
          steps++;
        }
        if (steps >= this.maxCatchUp) this.accumulator = 0;
      }
      this.frame++;
      this.render(this.accumulator / this.step, delta);
    };
    this._raf = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  setSpeed(v) {
    this.speed = Math.max(0, Math.min(4, v));
    return this.speed;
  }

  togglePause() {
    this.paused = !this.paused;
    return this.paused;
  }

  /**
   * Advance the simulation by exactly `seconds` without waiting for real time.
   *
   * Respects `paused` by default, because a test that pauses and then
   * fast-forwards is trying to assert the pause works — silently advancing
   * underneath it would make the game look correct to a smoke test and wrong to
   * a player.
   *
   * `ignorePause` exists for the other half of that contract: scenarios that
   * freeze real time (so nothing drifts between screenshots) but still need the
   * clock to move deterministically. Those call advanceDeterministic() rather
   * than quietly un-pausing, so the two intents never get confused.
   *
   * The cap is a guard against a typo turning into an effective hang. It warns
   * rather than silently truncating, because a scenario that asked for 600 s
   * and got 240 s would otherwise measure the wrong thing and never know.
   */
  stepSeconds(seconds, { ignorePause = false } = {}) {
    if (this.paused && !ignorePause) return 0;
    const hardCap = 3600;
    let want = seconds;
    if (want > hardCap) {
      console.warn(`[Loop] stepSeconds(${seconds}) clamped to ${hardCap}s`);
      want = hardCap;
    }
    const n = Math.min(Math.round(want / this.step), 60 * hardCap);
    for (let i = 0; i < n; i++) {
      this.update(this.step);
      this.elapsed += this.step;
    }
    this.frame += n;
    return n;
  }
}
