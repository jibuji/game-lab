// builtin/math — angle and easing helpers shared by behaviour modules. Pure numbers, no engine state:
// a module that imports this can be unit-tested without a runtime.

const TAU = Math.PI * 2;

// Wrap to (-180, 180]. This is the only correct way to compare headings: 179 and -179 are 2 apart,
// not 358, and every "turn toward" decision in the game depends on that.
export function wrapDeg(d) {
  let x = (d + 180) % 360;
  if (x <= 0) x += 360;
  return x - 180;
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v) => clamp(v, 0, 1);
export const sign = (v) => (v < 0 ? -1 : v > 0 ? 1 : 0);

// 0..1 ramp between two edges. `smooth` uses the classic smootherstep so the ends do not snap.
export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
}

// Frame-rate independent exponential approach: the fraction to move in dt, for a given half-life.
// "Move halfway there every 0.1 s" is a fact about time, so a dropped frame does not overshoot.
export function approach(current, target, halfLife, dt) {
  if (halfLife <= 0) return target;
  return target + (current - target) * Math.pow(2, -dt / halfLife);
}

// Move `current` toward `target` by at most `maxDegPerSec * dt` degrees, the short way round.
// This is the turn a walking body eases into a new facing: rate-limited, so it can never snap.
export function stepAngle(current, target, dt, opts = {}) {
  const { smoothing = 0, maxDegPerSec = Infinity } = opts;
  const delta = wrapDeg(target - current);
  const maxStep = maxDegPerSec * dt;
  let next = delta;
  if (smoothing > 0) next = delta * (1 - Math.exp(-dt / (smoothing / 3)));
  if (Math.abs(next) > maxStep) next = sign(next) * maxStep;
  return wrapDeg(current + next);
}

// Shortest signed difference target - from, in degrees.
export const angleDelta = (from, target) => wrapDeg(target - from);

// A 0..1 "how close are these two headings" measure, for AI decisions ("am I pointed at it?").
export function alignment(from, target) {
  return (Math.cos((wrapDeg(target - from) * Math.PI) / 180) + 1) / 2;
}

export { TAU };
export default { TAU, wrapDeg, lerp, clamp, clamp01, sign, smoothstep, approach, stepAngle, angleDelta, alignment };