/**
 * Small math helpers shared across the game. Deliberately dependency-free so
 * both the deterministic simulation and the render layer can import it.
 */

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

export const clamp01 = (v: number): number => clamp(v, 0, 1);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const invLerp = (a: number, b: number, v: number): number =>
  a === b ? 0 : clamp01((v - a) / (b - a));

export const remap = (v: number, a: number, b: number, c: number, d: number): number =>
  lerp(c, d, invLerp(a, b, v));

/** Frame-rate independent exponential approach. `rate` is roughly "per second". */
export const damp = (a: number, b: number, rate: number, dt: number): number =>
  lerp(a, b, 1 - Math.exp(-rate * dt));

export const smoothstep = (t: number): number => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

export const smootherstep = (t: number): number => {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

/** Easing curves used by the animation layer. All map t in [0,1] -> [0,1]. */
export const ease = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => t * (2 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  inCubic: (t: number) => t * t * t,
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutCubic: (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
  outQuart: (t: number) => 1 - (1 - t) ** 4,
  inOutQuart: (t: number) =>
    t < 0.5 ? 8 * t * t * t * t : 1 - (-2 * t + 2) ** 4 / 2,
  outQuint: (t: number) => 1 - (1 - t) ** 5,
  outExpo: (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  inOutExpo: (t: number) =>
    t === 0 ? 0 : t === 1 ? 1 : t < 0.5
      ? 2 ** (20 * t - 10) / 2
      : (2 - 2 ** (-20 * t + 10)) / 2,
  /** Overshoots past 1 then settles — the classic StS "pop" on card play. */
  outBack: (t: number) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
  /** Anticipate then move — used for heavy impacts and card slams. */
  outElastic: (t: number) => {
    if (t === 0 || t === 1) return t;
    const c4 = TAU / 3;
    return 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  },
  outBounce: (t: number) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
} as const;

/* ------------------------------------------------------------------ *
 * Geometry
 * ------------------------------------------------------------------ */

export interface Vec2 { x: number; y: number }
export interface Vec3 { x: number; y: number; z: number }

export const v2 = (x = 0, y = 0): Vec2 => ({ x, y });
export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

export const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);
export const distSq2 = (a: Vec2, b: Vec2): number => {
  const dx = b.x - a.x, dy = b.y - a.y;
  return dx * dx + dy * dy;
};

export const dist2D = (
  ax: number, ay: number, bx: number, by: number,
): number => Math.hypot(bx - ax, by - ay);

/** Shortest signed angular delta from a to b, in (-PI, PI]. */
export const angleDelta = (a: number, b: number): number => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

/** Rotate `a` toward `b` by at most `maxStep` radians. */
export const approachAngle = (a: number, b: number, maxStep: number): number => {
  const d = angleDelta(a, b);
  return a + clamp(d, -maxStep, maxStep);
};

export const dist3 = (a: Vec3, b: Vec3): number =>
  Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

/** Closest point on segment ab to p, returned as the parametric t in [0,1]. */
export const closestTOnSegment = (
  px: number, py: number, ax: number, ay: number, bx: number, by: number,
): number => {
  const abx = bx - ax, aby = by - ay;
  const len = abx * abx + aby * aby;
  if (len < 1e-9) return 0;
  return clamp01(((px - ax) * abx + (py - ay) * aby) / len);
};

export const pointOnSegment = (
  ax: number, ay: number, bx: number, by: number, t: number,
): Vec2 => ({ x: lerp(ax, bx, t), y: lerp(ay, by, t) });

/* ------------------------------------------------------------------ *
 * Catmull-Rom — the backbone of every smooth path in the game.
 * ------------------------------------------------------------------ */

/**
 * Centripetal-ish Catmull-Rom evaluation. `p0..p3` are Vec2 control points,
 * `t` in [0,1] spans p1 -> p2. Endpoints are duplicated by the caller.
 */
export const catmullRom = (p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 => {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * (
      2 * p1.x +
      (-p0.x + p2.x) * t +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
    ),
    y: 0.5 * (
      2 * p1.y +
      (-p0.y + p2.y) * t +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
    ),
  };
};

/* ------------------------------------------------------------------ *
 * Colour
 * ------------------------------------------------------------------ */

/** '#rrggbb' -> {r,g,b} in 0..1 linear-ish (kept in sRGB space for UI use). */
export const hexToRgb = (hex: string): Vec3 => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return {
    x: ((n >> 16) & 255) / 255,
    y: ((n >> 8) & 255) / 255,
    z: (n & 255) / 255,
  };
};

export const rgbToHex = ({ x, y, z }: Vec3): string =>
  '#' + [x, y, z]
    .map((c) => Math.round(clamp01(c) * 255).toString(16).padStart(2, '0'))
    .join('');

/** Mix two hex colours in sRGB space. */
export const mixHex = (a: string, b: string, t: number): string => {
  const ca = hexToRgb(a), cb = hexToRgb(b);
  return rgbToHex({ x: lerp(ca.x, cb.x, t), y: lerp(ca.y, cb.y, t), z: lerp(ca.z, cb.z, t) });
};

/** Multiply a hex colour's brightness, clamped. */
export const shadeHex = (hex: string, factor: number): string => {
  const c = hexToRgb(hex);
  return rgbToHex({ x: c.x * factor, y: c.y * factor, z: c.z * factor });
};
