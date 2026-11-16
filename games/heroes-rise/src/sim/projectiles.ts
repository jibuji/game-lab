import { isDamageable } from "./entities";
import { segDist2, segParam } from "./map";
import type { Projectile, Sim, Unit, Vec } from "./types";

interface HomingParams {
  visual: string;
  owner: Unit;
  from: Vec;
  target: Unit;
  speed: number;
  radius?: number;
  onHit?: ((sim: Sim, proj: Projectile, target: Unit) => boolean | void) | null;
  onEnd?: ((sim: Sim, proj: Projectile) => void) | null;
}

interface DirectedParams {
  visual: string;
  owner: Unit;
  from: Vec;
  dir: Vec;
  speed: number;
  radius: number;
  range: number;
  team?: number;
  pierce?: boolean;
  filter?: (u: Unit) => boolean;
  onHit?: ((sim: Sim, proj: Projectile, target: Unit) => boolean | void) | null;
  onEnd?: ((sim: Sim, proj: Projectile) => void) | null;
}

function makeProjectile(sim: Sim, visual: string, owner: Unit, from: Vec, team: number): Projectile {
  const proj: Projectile = {
    id: sim.allocId(),
    visual,
    team,
    ownerId: owner.id,
    pos: { x: from.x, y: from.y },
    prevPos: { x: from.x, y: from.y },
    dir: { x: 1, y: 0 },
    speed: 0,
    radius: 0.25,
    targetId: -1,
    traveled: 0,
    maxRange: 0,
    homing: false,
    pierce: false,
    dead: false,
    filter: null,
    hitIds: [],
    onHit: null,
    onEnd: null,
    basic: false,
    ad: 0,
    dtype: "physical",
    vsStructure: 1,
    vsMinion: 1,
  };
  sim.projectiles.push(proj);
  sim.emit({ type: "projectileSpawn", id: proj.id, visual, pos: { x: from.x, y: from.y }, ownerId: owner.id });
  return proj;
}

/** Homing projectile (original `FW`): tracks its target until it lands. */
export function spawnHomingProjectile(sim: Sim, params: HomingParams): Projectile {
  const proj = makeProjectile(sim, params.visual, params.owner, params.from, params.owner.team);
  proj.homing = true;
  proj.speed = Math.max(1, params.speed);
  proj.radius = params.radius ?? 0.25;
  proj.targetId = params.target.id;
  proj.onHit = params.onHit ?? null;
  proj.onEnd = params.onEnd ?? null;
  const dx = params.target.pos.x - params.from.x;
  const dy = params.target.pos.y - params.from.y;
  const len = Math.hypot(dx, dy);
  if (len > 1e-6) {
    proj.dir.x = dx / len;
    proj.dir.y = dy / len;
  }
  return proj;
}

/** Range-capped directional projectile (original `my`). */
export function spawnDirectedProjectile(sim: Sim, params: DirectedParams): Projectile {
  const proj = makeProjectile(sim, params.visual, params.owner, params.from, params.team ?? params.owner.team);
  const len = Math.hypot(params.dir.x, params.dir.y);
  if (len > 1e-6) {
    proj.dir.x = params.dir.x / len;
    proj.dir.y = params.dir.y / len;
  } else {
    proj.dir.x = Math.cos(params.owner.facing);
    proj.dir.y = Math.sin(params.owner.facing);
  }
  proj.speed = Math.max(1, params.speed);
  proj.radius = params.radius;
  proj.maxRange = params.range;
  proj.pierce = params.pierce === true;
  proj.filter = params.filter ?? null;
  proj.onHit = params.onHit ?? null;
  proj.onEnd = params.onEnd ?? null;
  return proj;
}

function endProjectile(sim: Sim, proj: Projectile): void {
  if (proj.dead) return;
  proj.dead = true;
  sim.emit({ type: "projectileEnd", id: proj.id, visual: proj.visual, pos: { x: proj.pos.x, y: proj.pos.y } });
  proj.onEnd && proj.onEnd(sim, proj);
}

function hitProjectile(sim: Sim, proj: Projectile, target: Unit): boolean {
  sim.emit({
    type: "projectileHit",
    id: proj.id,
    visual: proj.visual,
    pos: { x: proj.pos.x, y: proj.pos.y },
    targetId: target.id,
  });
  return proj.onHit ? proj.onHit(sim, proj, target) === true : false;
}

function defaultFilter(proj: Projectile, target: Unit): boolean {
  return target.team !== proj.team && (target.kind === "hero" || target.kind === "minion" || target.kind === "monster") && isDamageable(target);
}

function homingStep(sim: Sim, proj: Projectile, dt: number): void {
  const target = sim.byId.get(proj.targetId);
  if (!target || !target.alive || target.rt.untargetable) {
    endProjectile(sim, proj);
    return;
  }
  const dx = target.pos.x - proj.pos.x;
  const dy = target.pos.y - proj.pos.y;
  const dist = Math.hypot(dx, dy);
  const step = proj.speed * dt;
  if (dist <= step + target.radius * 0.5) {
    proj.pos.x = target.pos.x;
    proj.pos.y = target.pos.y;
    proj.traveled += dist;
    hitProjectile(sim, proj, target);
    endProjectile(sim, proj);
    return;
  }
  proj.dir.x = dx / dist;
  proj.dir.y = dy / dist;
  proj.pos.x += proj.dir.x * step;
  proj.pos.y += proj.dir.y * step;
  proj.traveled += step;
}

const hits: Unit[] = [];
const hitTs: number[] = [];

function directedStep(sim: Sim, proj: Projectile, dt: number): void {
  const remaining = proj.maxRange - proj.traveled;
  const step = Math.min(proj.speed * dt, remaining);
  const x0 = proj.pos.x;
  const y0 = proj.pos.y;
  const x1 = x0 + proj.dir.x * step;
  const y1 = y0 + proj.dir.y * step;
  const found: Unit[] = [];
  const count = sim.grid.query((x0 + x1) * 0.5, (y0 + y1) * 0.5, step * 0.5 + proj.radius, found);
  hits.length = 0;
  hitTs.length = 0;
  for (let i = 0; i < count; i++) {
    const u = found[i];
    if (!u.alive || u.id === proj.ownerId || proj.hitIds.indexOf(u.id) >= 0) continue;
    if (proj.filter ? !proj.filter(u) : !defaultFilter(proj, u)) continue;
    const rr = proj.radius + u.radius;
    if (segDist2(u.pos.x, u.pos.y, x0, y0, x1, y1) > rr * rr) continue;
    const t = segParam(u.pos.x, u.pos.y, x0, y0, x1, y1);
    let at = hits.length;
    for (; at > 0 && hitTs[at - 1] > t; at--) {
      hits[at] = hits[at - 1];
      hitTs[at] = hitTs[at - 1];
    }
    hits[at] = u;
    hitTs[at] = t;
  }
  if (hits.length > 0) {
    const order = hits.slice();
    const ts = hitTs.slice();
    for (let i = 0; i < order.length; i++) {
      const u = order[i];
      if (!u.alive) continue;
      proj.hitIds.push(u.id);
      proj.pos.x = x0 + (x1 - x0) * ts[i];
      proj.pos.y = y0 + (y1 - y0) * ts[i];
      const stop = hitProjectile(sim, proj, u);
      if (proj.dead) return;
      if (stop || !proj.pierce) {
        proj.traveled += step * ts[i];
        endProjectile(sim, proj);
        return;
      }
    }
  }
  proj.pos.x = x1;
  proj.pos.y = y1;
  proj.traveled += step;
  if (proj.traveled >= proj.maxRange - 1e-6) endProjectile(sim, proj);
}

/** Advance every projectile one tick (original `HW`); new projectiles spawned by
 * onHit handlers wait until the next tick. */
export function tickProjectiles(sim: Sim, dt: number): void {
  const projectiles = sim.projectiles;
  const count = projectiles.length;
  for (let i = 0; i < count; i++) {
    const proj = projectiles[i];
    if (proj.dead) continue;
    proj.prevPos.x = proj.pos.x;
    proj.prevPos.y = proj.pos.y;
    if (proj.homing) homingStep(sim, proj, dt);
    else directedStep(sim, proj, dt);
  }
  let out = 0;
  for (let i = 0; i < projectiles.length; i++) {
    const proj = projectiles[i];
    if (!proj.dead) projectiles[out++] = proj;
  }
  projectiles.length = out;
}
