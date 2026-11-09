/**
 * The board: a grid of cells, a path through it, and the geometry that both
 * the simulation and the renderer agree on.
 *
 * Coordinates: world units. x is east, z is south. The board is centred on the
 * origin, so `worldX(col)` maps column index -> world x.
 */
import { catmullRom, clamp, dist2, lerp, type Vec2 } from '../core/math';
import { Rng } from '../core/rng';

export const GRID_W = 14;
export const GRID_H = 10;
export const CELL = 1.0;

/**
 * The band the buildable plots are drawn in, in cells from the lane. The sim's
 * `canPlace` is wider ([0.62, 1.75]): the band here is the visual/game decision
 * that keeps the plots from burying the board (render/ground.ts), and the soak
 * gate for issue #47 reads it so it only ever proves the fix on cells the
 * player can actually click. One definition, three readers.
 */
export const PAD_GAP_MIN = 1.3;
export const PAD_GAP_MAX = 3.4;

/** World position of a grid cell's centre. */
export const cellToWorld = (col: number, row: number): Vec2 => ({
  x: (col - (GRID_W - 1) / 2) * CELL,
  y: (row - (GRID_H - 1) / 2) * CELL,
});

export const worldToCell = (x: number, z: number): Vec2 => ({
  x: Math.round(x / CELL + (GRID_W - 1) / 2),
  y: Math.round(z / CELL + (GRID_H - 1) / 2),
});

/** World-space point. `x` is east, `y` is south (rendered as z). */
export const v2 = (x = 0, y = 0): Vec2 => ({ x, y });

/**
 * A path is a smooth curve sampled densely enough that units can move along it
 * by arc length without any visible sliding.
 */
export class PathLane {
  /** Densely sampled points, world space. */
  readonly points: Vec2[];
  /** Cumulative arc length at each point; parallel to `points`. */
  readonly cumLen: number[];
  readonly length: number;

  constructor(controlPoints: Vec2[], samplesPerSegment = 24) {
    const pts: Vec2[] = [];
    // Duplicate the endpoints so the curve reaches both gates exactly.
    const cp: Vec2[] = [
      controlPoints[0] ?? { x: 0, y: 0 },
      ...controlPoints,
      controlPoints[controlPoints.length - 1] ?? { x: 0, y: 0 },
    ];
    if (controlPoints.length === 1) cp.length = 4;

    for (let i = 0; i < cp.length - 3; i++) {
      for (let s = 0; s < samplesPerSegment; s++) {
        pts.push(catmullRom(cp[i]!, cp[i + 1]!, cp[i + 2]!, cp[i + 3]!, s / samplesPerSegment));
      }
    }
    const last = cp[cp.length - 2]!;
    pts.push({ x: last.x, y: last.y });

    this.points = pts;
    this.cumLen = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += dist2(pts[i - 1]!, pts[i]!);
      this.cumLen.push(total);
    }
    this.length = total;
  }

  /** Position at arc length `d` (clamped to the path). */
  at(d: number): Vec2 {
    const dd = clamp(d, 0, this.length);
    // Binary search the cumulative table.
    let lo = 0, hi = this.cumLen.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cumLen[mid]! <= dd) lo = mid; else hi = mid;
    }
    const segLen = this.cumLen[hi]! - this.cumLen[lo]!;
    const t = segLen < 1e-6 ? 0 : (dd - this.cumLen[lo]!) / segLen;
    const a = this.points[lo]!, b = this.points[hi]!;
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
  }

  /** Heading in radians at arc length `d`. */
  headingAt(d: number): number {
    const a = this.at(Math.max(0, d - 0.25));
    const b = this.at(Math.min(this.length, d + 0.25));
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  /**
   * Distance from an arbitrary world point to the nearest point on the path.
   * Towers use this to decide "am I close enough to shoot".
   */
  distanceTo(x: number, z: number): number {
    let best = Infinity;
    for (let i = 0; i < this.points.length - 1; i++) {
      const a = this.points[i]!, b = this.points[i + 1]!;
      const abx = b.x - a.x, abz = b.y - a.y;
      const len2 = abx * abx + abz * abz;
      if (len2 < 1e-9) continue;
      let t = ((x - a.x) * abx + (z - a.y) * abz) / len2;
      t = clamp(t, 0, 1);
      const px = a.x + abx * t, pz = a.y + abz * t;
      const d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
}

/**
 * Path layouts. Each is a list of grid coordinates; the lane smooths them.
 * Two distinct shapes so successive acts don't feel samey.
 */
export const LANES: Record<string, Vec2[]> = {
  /** S-curving horizontal run with a hook at the end. */
  serpentine: [
    { x: -6.5, y: -2 },
    { x: -4, y: -2 },
    { x: -2.5, y: 1.5 },
    { x: 0.5, y: 2.5 },
    { x: 3.5, y: 1 },
    { x: 4.5, y: -1.5 },
    { x: 2.5, y: -3 },
    { x: 0, y: -3.5 },
    { x: -1.5, y: -1 },
    { x: -1, y: 2 },
    { x: 1.5, y: 3.5 },
    { x: 4, y: 3.5 },
  ],
  /** Descending zigzag — a later act. */
  switchback: [
    { x: -6.5, y: 3.5 },
    { x: -3.5, y: 3.5 },
    { x: -1.5, y: 1.5 },
    { x: 1, y: 1.5 },
    { x: 3, y: -1 },
    { x: 5.5, y: -1.5 },
    { x: 3.5, y: -3.5 },
    { x: 0, y: -3.5 },
    { x: -2.5, y: -1 },
    { x: -4, y: 1.5 },
    { x: -6.5, y: 2.5 },
  ],
};

export const makeLane = (name: string, seed = 1): PathLane => {
  const layout = LANES[name] ?? LANES['serpentine']!;
  // A little organic jitter so a lane never looks laser-straight.
  const rng = new Rng(seed);
  const jittered = layout.map((p) => ({
    x: p.x + rng.gaussian(0, 0.06),
    y: p.y + rng.gaussian(0, 0.06),
  }));
  return new PathLane(jittered);
};

/** Is a grid cell blocked because the path runs through it? */
export const isOnPath = (lane: PathLane, col: number, row: number): boolean => {
  const w = cellToWorld(col, row);
  return lane.distanceTo(w.x, w.y) < CELL * 0.62;
};

/** How much of the lane a tower standing on this cell would cover. */
export function laneCoverage(lane: PathLane, col: number, row: number, range: number): number {
  const w = cellToWorld(col, row);
  let covered = 0;
  const step = 0.05;
  for (let d = 0; d < lane.length; d += step) {
    const p = lane.at(d);
    if (Math.hypot(p.x - w.x, p.y - w.y) <= range) covered += step;
  }
  return covered;
}