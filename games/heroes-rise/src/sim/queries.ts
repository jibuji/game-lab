import { isDamageable, isStructure } from "./entities";
import type { Sim, Unit, Vec } from "./types";

export interface EnemyFilterOpts {
  monsters?: boolean;
  structures?: boolean;
  heroesOnly?: boolean;
  exclude?: Unit;
  visibleTo?: number;
}

/** Enemy filter factory (original `ia`, bundle 75530): same team, dead /
 * invulnerable / untargetable units are always out; structures only with
 * `structures: true`; monsters only unless `monsters: false`. */
export function enemyFilter(team: number, opts: EnemyFilterOpts = {}): (u: Unit) => boolean {
  const monsters = opts.monsters !== false;
  const structures = opts.structures === true;
  return (u) =>
    !(
      u.team === team ||
      !isDamageable(u) ||
      u === opts.exclude ||
      (opts.heroesOnly && u.kind !== "hero") ||
      (!monsters && u.kind === "monster") ||
      (!structures && isStructure(u)) ||
      (opts.visibleTo !== undefined && !u.visible[opts.visibleTo])
    );
}

const SCAN: Unit[] = [];

/** Units within `radius` of `center` (body radius counts), sorted by center
 * distance ascending (original `Pr`, bundle 75537). */
export function circleQuery(sim: Sim, center: Vec, radius: number, filter?: (u: Unit) => boolean): Unit[] {
  const count = sim.grid.query(center.x, center.y, radius, SCAN);
  const out: Unit[] = [];
  const dists: number[] = [];
  for (let i = 0; i < count; i++) {
    const u = SCAN[i];
    if (!u.alive) continue;
    const d = Math.hypot(u.pos.x - center.x, u.pos.y - center.y);
    if (d > radius + u.radius || (filter && !filter(u))) continue;
    let at = out.length;
    for (; at > 0 && dists[at - 1] > d; at--) {
      out[at] = out[at - 1];
      dists[at] = dists[at - 1];
    }
    out[at] = u;
    dists[at] = d;
  }
  return out;
}

/** Cone query (original `$j`, bundle 75553): the forgiving sector test — a unit
 * straddling the cone edge counts when `acos(dot) <= angle/2 + asin(radius/dist)`. */
export function sectorQuery(sim: Sim, center: Vec, dir: Vec, radius: number, angle: number, filter?: (u: Unit) => boolean): Unit[] {
  const inCircle = circleQuery(sim, center, radius, filter);
  const half = angle * 0.5;
  const len = Math.hypot(dir.x, dir.y) || 1;
  const dx = dir.x / len;
  const dy = dir.y / len;
  const out: Unit[] = [];
  for (const u of inCircle) {
    const ux = u.pos.x - center.x;
    const uy = u.pos.y - center.y;
    const d = Math.hypot(ux, uy);
    if (d <= u.radius) {
      out.push(u);
      continue;
    }
    const dot = (ux * dx + uy * dy) / d;
    const clamped = dot > 1 ? 1 : dot < -1 ? -1 : dot;
    if (Math.acos(clamped) <= half + Math.asin(Math.min(1, u.radius / d))) out.push(u);
  }
  return out;
}
