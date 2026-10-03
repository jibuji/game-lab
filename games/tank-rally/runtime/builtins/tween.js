// builtin/tween — animate(ctx, object, props, options) tweens numeric object properties over time.
// props: { scale: 0.05} or { "scale.x": [from, to] } or { "material.opacity": [a, b] }.
// options: { duration (s), easing, loop, direction: "alternate" }.

const EASINGS = {
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => t * (2 - t),
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => --t * t * t + 1,
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1),
  easeOutBack: (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2),
  easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  easeOutSine: (t) => Math.sin((t * Math.PI) / 2),
  easeInSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  easeOutExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
};

export const activeTweens = new Set();

export function animate(ctx, object, props, options = {}) {
  const obj = object?.__obj ?? object;
  if (!obj) return null;
  const duration = options.duration ?? 0.3;
  const easing = EASINGS[options.easing] ?? EASINGS.easeInOutCubic;
  const loop = options.loop ?? false;
  const alternate = options.direction === "alternate";

  const tracks = [];
  for (const [key, value] of Object.entries(props)) {
    const target = resolvePath(obj, key);
    if (!target) continue;
    const [from, to] = Array.isArray(value) ? value : [target.get(), value];
    tracks.push({ target, from, to });
  }
  if (!tracks.length) return null;

  const tween = { obj, tracks, t: 0, duration, easing, loop, alternate, dir: 1, done: false };
  activeTweens.add(tween);
  return tween;
}

function resolvePath(obj, path) {
  const parts = path.split(".");
  let node = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (node[parts[i]] == null) node[parts[i]] = {};
    node = node[parts[i]];
  }
  const last = parts.at(-1);
  if (node[last] === undefined) node[last] = 0;
  return { get: () => node[last], set: (v) => { node[last] = v; } };
}

// Advance every live tween. Called once per frame by the runtime.
export function stepTweens(dt) {
  for (const tw of [...activeTweens]) {
    tw.t += dt;
    let u = Math.min(1, tw.t / tw.duration);
    const e = tw.easing(tw.dir > 0 ? u : 1 - u);
    for (const tr of tw.tracks) tr.target.set(tr.from + (tr.to - tr.from) * e);
    if (tw.t >= tw.duration) {
      if (tw.loop) {
        tw.t = 0;
        if (tw.alternate) tw.dir *= -1;
      } else {
        activeTweens.delete(tw);
      }
    }
  }
}

export default animate;
