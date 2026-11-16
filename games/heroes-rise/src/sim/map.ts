import { map as mapData } from "../data/index";
import type { LaneName, MapRT, Vec } from "./types";

export type { LaneName };

/** Segment param of the closest point on (x0,y0)-(x1,y1) to (x,y), clamped 0..1. */
export function segParam(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((x - x0) * dx + (y - y0) * dy) / len2 : 0;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/** Squared distance from point to segment. */
export function segDist2(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const t = segParam(x, y, x0, y0, x1, y1);
  const px = x0 + (x1 - x0) * t - x;
  const py = y0 + (y1 - y0) * t - y;
  return px * px + py * py;
}

export function pointInPoly(p: Vec, poly: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function pointSegDist(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

export function pointPolyDist(p: Vec, poly: Vec[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) best = Math.min(best, pointSegDist(p, poly[j], poly[i]));
  return best;
}

/** Lane polyline with cumulative length (original `rf`, bundle 69999). */
export class Lane {
  pts: Vec[];
  cum: number[];
  total: number;
  tx = 1;
  ty = 0;
  lateral = 0;

  constructor(pts: Vec[]) {
    this.pts = pts;
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    this.total = this.cum[this.cum.length - 1];
  }

  /** Arc progress of the closest point on the polyline; also sets `lateral`. */
  project(x: number, y: number): number {
    const pts = this.pts;
    let best = Infinity;
    let prog = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const t = segParam(x, y, a.x, a.y, b.x, b.y);
      const px = a.x + (b.x - a.x) * t - x;
      const py = a.y + (b.y - a.y) * t - y;
      const d2 = px * px + py * py;
      if (d2 < best) {
        best = d2;
        prog = this.cum[i - 1] + (this.cum[i] - this.cum[i - 1]) * t;
      }
    }
    this.lateral = Math.sqrt(best);
    return prog;
  }

  /** Point at arc distance s; also updates the tangent (tx, ty). */
  pointAt(s: number, out: Vec): Vec {
    const pts = this.pts;
    const cum = this.cum;
    const d = s < 0 ? 0 : s > this.total ? this.total : s;
    let i = 1;
    for (; i < pts.length - 1 && cum[i] < d;) i++;
    const a = pts[i - 1];
    const b = pts[i];
    const seg = cum[i] - cum[i - 1];
    const t = seg > 1e-9 ? (d - cum[i - 1]) / seg : 0;
    out.x = a.x + (b.x - a.x) * t;
    out.y = a.y + (b.y - a.y) * t;
    if (seg > 1e-9) {
      this.tx = (b.x - a.x) / seg;
      this.ty = (b.y - a.y) / seg;
    }
    return out;
  }
}

export function buildMap(): MapRT {
  const lanes: Record<LaneName, Lane> = {
    top: new Lane(mapData.lanes.top),
    mid: new Lane(mapData.lanes.mid),
    bot: new Lane(mapData.lanes.bot),
  };
  const bushesBB = mapData.bushes.map((poly) => {
    const bb = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const p of poly) {
      if (p.x < bb.minX) bb.minX = p.x;
      if (p.y < bb.minY) bb.minY = p.y;
      if (p.x > bb.maxX) bb.maxX = p.x;
      if (p.y > bb.maxY) bb.maxY = p.y;
    }
    return bb;
  });
  return {
    bound: mapData.bound,
    half: mapData.half,
    lanes,
    laneWidth: mapData.laneWidth,
    bases: mapData.bases,
    towers: mapData.towers,
    walls: mapData.walls,
    bushes: mapData.bushes,
    bushesBB,
    camps: mapData.camps,
    river: mapData.river,
    riverWidth: mapData.riverWidth,
  };
}
