import type { Vec } from "../data/index";
import { segDist2 } from "./map";
import type { Sim, Unit } from "./types";

const CHASE_GOAL_DRIFT = 0.6;
const REPATH_MIN_INTERVAL = 0.25;
const PATH_MAX_AGE = 2;
const PARTIAL_PATH_PENALTY = 1;
const STUCK_TRIGGER = 0.35;
const STUCK_FRACTION = 0.35;
const SLIDE_PROBE = 0.6;
const SLIDE_MIN_DELTA = 0.02;
const TELEPORT_SEARCH = 24;

export function face(unit: Unit, x: number, y: number): void {
  const dx = x - unit.pos.x;
  const dy = y - unit.pos.y;
  if (dx * dx + dy * dy > 1e-8) unit.facing = Math.atan2(dy, dx);
}

export function stopMove(unit: Unit): void {
  const rt = unit.rt;
  rt.moveMode = 0;
  rt.path = null;
  rt.stuck = 0;
}

export function setFreeDir(unit: Unit, dx: number, dy: number): void {
  const rt = unit.rt;
  rt.moveMode = 1;
  rt.dirX = dx;
  rt.dirY = dy;
  rt.path = null;
}

/** (Re)path toward a point; straight line when clear, A* otherwise (original `Ph`). */
export function setPath(sim: Sim, unit: Unit, x: number, y: number, force: boolean): void {
  const rt = unit.rt;
  const nav = sim.nav;
  rt.goalX = x;
  rt.goalY = y;
  rt.pathTime = sim.state.time;
  rt.pathIdx = 0;
  rt.stuck = 0;
  if (!force && nav.segmentFree(unit.pos.x, unit.pos.y, x, y, rt.navR)) {
    rt.path = [{ x, y }];
    return;
  }
  const path = nav.findPath(unit.pos.x, unit.pos.y, x, y, rt.navR);
  rt.path = path && path.length > 0 ? path : [{ x, y }];
  if (!path || nav.lastPathPartial) rt.pathTime += PARTIAL_PATH_PENALTY;
}

export function moveToPoint(sim: Sim, unit: Unit, x: number, y: number): void {
  unit.rt.moveMode = 2;
  setPath(sim, unit, x, y, false);
}

/** Follow the current path (original `Yk`). Returns false when the path is done. */
export function followPath(sim: Sim, unit: Unit, dt: number): boolean {
  const rt = unit.rt;
  const path = rt.path;
  if (!path) return false;
  const nav = sim.nav;
  const speed = unit.stats.moveSpeed * dt;
  let left = speed;
  const sx = unit.pos.x;
  const sy = unit.pos.y;
  for (; left > 1e-6 && rt.pathIdx < path.length;) {
    const wp = path[rt.pathIdx];
    const dx = wp.x - unit.pos.x;
    const dy = wp.y - unit.pos.y;
    const d = Math.hypot(dx, dy);
    if (d <= left) {
      if (d > 1e-6) nav.moveWithCollision(unit.pos, dx, dy, rt.navR);
      left -= d;
      rt.pathIdx++;
    } else {
      nav.moveWithCollision(unit.pos, (dx / d) * left, (dy / d) * left, rt.navR);
      left = 0;
    }
  }
  const movedX = unit.pos.x - sx;
  const movedY = unit.pos.y - sy;
  const moved = Math.hypot(movedX, movedY);
  if (moved > 1e-5) {
    unit.facing = Math.atan2(movedY, movedX);
    rt.moved = true;
  }
  const done = rt.pathIdx >= path.length;
  if (!done && moved < speed * STUCK_FRACTION) {
    rt.stuck += dt;
    if (rt.stuck > STUCK_TRIGGER) setPath(sim, unit, rt.goalX, rt.goalY, true);
  } else rt.stuck = 0;
  if (done) {
    rt.path = null;
    return false;
  }
  return true;
}

/** Wall slide: probe perpendicular clearance, step to the roomier side. */
function wallSlide(sim: Sim, unit: Unit, step: number): boolean {
  const rt = unit.rt;
  const nav = sim.nav;
  const px = -rt.dirY;
  const py = rt.dirX;
  const here = nav.clearanceAt(unit.pos.x, unit.pos.y);
  const plus = nav.clearanceAt(unit.pos.x + px * SLIDE_PROBE, unit.pos.y + py * SLIDE_PROBE);
  const minus = nav.clearanceAt(unit.pos.x - px * SLIDE_PROBE, unit.pos.y - py * SLIDE_PROBE);
  if (Math.max(plus, minus) - here < SLIDE_MIN_DELTA) return false;
  const sign = plus >= minus ? step : -step;
  return nav.moveWithCollision(unit.pos, px * sign, py * sign, rt.navR);
}

/** Free-direction move with wall slide (original `cW`). */
export function freeMove(sim: Sim, unit: Unit, dt: number): void {
  const rt = unit.rt;
  if (rt.moveMode === 1) {
    const step = unit.stats.moveSpeed * dt;
    const sx = unit.pos.x;
    const sy = unit.pos.y;
    sim.nav.moveWithCollision(unit.pos, rt.dirX * step, rt.dirY * step, rt.navR);
    unit.facing = Math.atan2(rt.dirY, rt.dirX);
    const dx = unit.pos.x - sx;
    const dy = unit.pos.y - sy;
    const moved2 = dx * dx + dy * dy;
    if (moved2 > 1e-10) rt.moved = true;
    if (moved2 < step * step * STUCK_FRACTION * STUCK_FRACTION && wallSlide(sim, unit, step)) rt.moved = true;
  } else if (rt.moveMode === 2) {
    if (rt.path === null) setPath(sim, unit, rt.goalX, rt.goalY, false);
    if (!followPath(sim, unit, dt)) rt.moveMode = 0;
  }
}

/** Chase move toward a possibly moving goal (original `dy`). */
export function chaseMove(sim: Sim, unit: Unit, x: number, y: number, dt: number): void {
  const rt = unit.rt;
  const now = sim.state.time;
  const dx = x - rt.goalX;
  const dy = y - rt.goalY;
  const age = now - rt.pathTime;
  const path = rt.path;
  if (path === null) {
    if (age < REPATH_MIN_INTERVAL) return;
    setPath(sim, unit, x, y, false);
  } else if (age > PATH_MAX_AGE || (age >= REPATH_MIN_INTERVAL && dx * dx + dy * dy > CHASE_GOAL_DRIFT * CHASE_GOAL_DRIFT)) {
    setPath(sim, unit, x, y, false);
  } else if (path.length === 1 && rt.pathIdx === 0) {
    path[0].x = x;
    path[0].y = y;
  }
  followPath(sim, unit, dt);
}

/** Direct one-step move toward a point (original `Kk`). */
export function directMove(sim: Sim, unit: Unit, x: number, y: number, dt: number): boolean {
  const dx = x - unit.pos.x;
  const dy = y - unit.pos.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return false;
  const step = Math.min(dist, unit.stats.moveSpeed * dt);
  const sx = unit.pos.x;
  const sy = unit.pos.y;
  sim.nav.moveWithCollision(unit.pos, (dx / dist) * step, (dy / dist) * step, unit.rt.navR);
  const mx = unit.pos.x - sx;
  const my = unit.pos.y - sy;
  if (mx * mx + my * my > 1e-10) {
    unit.facing = Math.atan2(dy, dx);
    unit.rt.moved = true;
    return true;
  }
  return false;
}

export function teleportNearestFree(sim: Sim, unit: Unit, x: number, y: number): Vec {
  const rt = unit.rt;
  sim.nav.nearestFree(x, y, rt.navR, unit.pos, TELEPORT_SEARCH);
  unit.prevPos.x = unit.pos.x;
  unit.prevPos.y = unit.pos.y;
  rt.path = null;
  if (rt.moveMode === 2) rt.moveMode = 0;
  sim.grid.rebuild(sim.units);
  return unit.pos;
}

function makeDashState(sim: Sim, mode: "dash" | "leap" | "forced"): import("./types").DashState {
  return {
    mode,
    dirX: 1,
    dirY: 0,
    speed: 0,
    left: 0,
    fromX: 0,
    fromY: 0,
    toX: 0,
    toY: 0,
    t: 0,
    dur: 0,
    startTime: sim.state.time,
    ignoreWalls: false,
    hitRadius: -1,
    filter: null,
    hitIds: [],
    onHit: null,
    onEnd: null,
    anim: null,
  };
}

function endDash(sim: Sim, unit: Unit, dash: import("./types").DashState, reason: string): void {
  const rt = unit.rt;
  if (rt.dash === dash) {
    rt.dash = null;
    if (dash.ignoreWalls && !sim.nav.isFree(unit.pos.x, unit.pos.y, rt.navR - 0.05)) sim.nav.nearestFree(unit.pos.x, unit.pos.y, rt.navR, unit.pos, TELEPORT_SEARCH);
    dash.onEnd && dash.onEnd(reason);
  }
}

export function interruptDash(sim: Sim, unit: Unit, reason = "interrupted"): void {
  const dash = unit.rt.dash;
  if (dash) endDash(sim, unit, dash, reason);
}

export interface DashParams {
  dir: Vec;
  speed: number;
  distance: number;
  ignoreWalls?: boolean;
  hitRadius?: number;
  filter?: (u: Unit) => boolean;
  onHit?: (u: Unit) => boolean | void;
  onEnd?: (reason: string) => void;
  anim?: string;
}

export function startDash(sim: Sim, unit: Unit, params: DashParams): boolean {
  if (!unit.alive) return false;
  const rt = unit.rt;
  if (rt.dash) interruptDash(sim, unit, "interrupted");
  cancelWindup(unit);
  let dx = params.dir.x;
  let dy = params.dir.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) {
    dx = Math.cos(unit.facing);
    dy = Math.sin(unit.facing);
  } else {
    dx /= len;
    dy /= len;
  }
  const dash = makeDashState(sim, "dash");
  dash.dirX = dx;
  dash.dirY = dy;
  dash.speed = Math.max(0.1, params.speed);
  dash.left = Math.max(0, params.distance);
  dash.dur = dash.left / dash.speed;
  dash.ignoreWalls = params.ignoreWalls === true;
  dash.hitRadius = params.onHit ? (params.hitRadius ?? unit.radius) : -1;
  dash.filter = params.filter ?? null;
  dash.onHit = params.onHit ?? null;
  dash.onEnd = params.onEnd ?? null;
  dash.anim = params.anim === undefined ? "dash" : params.anim;
  rt.dash = dash;
  rt.path = null;
  unit.facing = Math.atan2(dy, dx);
  return true;
}

export function tickDash(sim: Sim, unit: Unit, dt: number): void {
  const rt = unit.rt;
  const dash = rt.dash;
  if (!dash) return;
  const sx = unit.pos.x;
  const sy = unit.pos.y;
  let reason: string | null = null;
  if (dash.mode === "leap") {
    dash.t += dt;
    const p = dash.t >= dash.dur ? 1 : dash.t / dash.dur;
    unit.pos.x = dash.fromX + (dash.toX - dash.fromX) * p;
    unit.pos.y = dash.fromY + (dash.toY - dash.fromY) * p;
    if (p >= 1) reason = "arrived";
  } else {
    const step = Math.min(dash.left, dash.speed * dt);
    if (dash.ignoreWalls) {
      unit.pos.x += dash.dirX * step;
      unit.pos.y += dash.dirY * step;
    } else if (sim.nav.moveStraight(unit.pos, dash.dirX, dash.dirY, step, rt.navR) < step - 1e-4) reason = "wall";
    dash.left -= step;
    if (!reason && dash.left <= 1e-6) reason = "arrived";
  }
  if (dash.onHit && dash.hitRadius >= 0) {
    const cx = (sx + unit.pos.x) * 0.5;
    const cy = (sy + unit.pos.y) * 0.5;
    const reach = Math.hypot(unit.pos.x - sx, unit.pos.y - sy) * 0.5 + dash.hitRadius;
    const found: Unit[] = [];
    sim.grid.query(cx, cy, reach, found);
    for (const hit of found) {
      if (hit === unit || !hit.alive || dash.hitIds.indexOf(hit.id) >= 0 || (dash.filter && !dash.filter(hit))) continue;
      const rr = dash.hitRadius + hit.radius;
      if (segDist2(hit.pos.x, hit.pos.y, sx, sy, unit.pos.x, unit.pos.y) > rr * rr) continue;
      dash.hitIds.push(hit.id);
      const stop = dash.onHit(hit);
      if (rt.dash !== dash) return;
      if (stop === true) {
        reason = "hit";
        break;
      }
    }
  }
  if (reason) endDash(sim, unit, dash, reason);
}

/** Timed act/anim lock (original `eu`). */
export function setAct(sim: Sim, unit: Unit, act: string, dur: number, moveCancel = true): void {
  const rt = unit.rt;
  const now = sim.state.time;
  rt.act = act;
  rt.actStart = now;
  rt.actDur = dur;
  rt.actUntil = dur > 0 ? now + dur : Infinity;
  rt.actMoveCancel = moveCancel;
}

export function cancelWindup(unit: Unit): void {
  const rt = unit.rt;
  if (rt.windupLeft <= 0) return;
  rt.windupLeft = 0;
  rt.windupTarget = -1;
  rt.atkCd = 0;
  if (rt.act === "attack") rt.act = null;
}
