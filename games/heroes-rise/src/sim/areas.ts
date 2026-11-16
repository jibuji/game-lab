import { jungleConfig } from "../data/index";
import { dealDamage } from "./combat";
import { isDamageable } from "./entities";
import { fx } from "./events";
import { setAct } from "./movement";
import type { Area, Cone, Sim, Unit } from "./types";

export interface AreaParams {
  visual?: string;
  owner: Unit;
  pos: { x: number; y: number };
  radius: number;
  duration: number;
  follow?: Unit;
  tickInterval?: number;
  firstTick?: number;
  endWithFollow?: boolean;
  onTick?: (sim: Sim, area: Area) => void;
  onEnd?: (sim: Sim, area: Area, natural: boolean) => void;
}

/** Persistent area (original `Zo`, bundle 72725). */
export function spawnArea(sim: Sim, params: AreaParams): Area {
  const tickInterval = params.tickInterval ?? 0;
  const area: Area = {
    id: sim.allocId(),
    visual: params.visual,
    team: params.owner.team,
    ownerId: params.owner.id,
    pos: { x: params.pos.x, y: params.pos.y },
    radius: params.radius,
    age: 0,
    duration: params.duration,
    followUnitId: params.follow ? params.follow.id : -1,
    tickInterval,
    tickLeft: params.firstTick ?? tickInterval,
    dead: false,
    endWithFollow: params.endWithFollow !== false,
    onTick: params.onTick ?? null,
    onEnd: params.onEnd ?? null,
  };
  sim.areas.push(area);
  sim.emit({
    type: "areaSpawn",
    id: area.id,
    visual: area.visual,
    pos: { x: area.pos.x, y: area.pos.y },
    radius: area.radius,
    duration: area.duration,
  });
  return area;
}

export function endArea(sim: Sim, area: Area, natural: boolean): void {
  if (area.dead) return;
  area.dead = true;
  sim.emit({ type: "areaEnd", id: area.id, visual: area.visual, pos: { x: area.pos.x, y: area.pos.y } });
  area.onEnd && area.onEnd(sim, area, natural);
}

/** Advance areas one tick (original `XV`, bundle 72776). */
export function tickAreas(sim: Sim, dt: number): void {
  const areas = sim.areas;
  const count = areas.length;
  for (let i = 0; i < count; i++) {
    const area = areas[i];
    if (area.dead) continue;
    if (area.followUnitId >= 0) {
      const follow = sim.byId.get(area.followUnitId);
      if (follow && follow.alive) {
        area.pos.x = follow.pos.x;
        area.pos.y = follow.pos.y;
      } else if (area.endWithFollow) {
        endArea(sim, area, false);
        continue;
      }
    }
    area.age += dt;
    if (area.tickInterval > 0 && area.onTick) {
      area.tickLeft -= dt;
      if (area.tickLeft <= 1e-9 && area.age <= area.duration + 1e-9) {
        area.tickLeft += area.tickInterval;
        area.onTick(sim, area);
        if (area.dead) continue;
      }
    }
    if (area.age >= area.duration - 1e-9) endArea(sim, area, true);
  }
  let out = 0;
  for (let i = 0; i < areas.length; i++) {
    const area = areas[i];
    if (!area.dead) areas[out++] = area;
  }
  areas.length = out;
}

// --- drake breath cone (original `LW`/`PW`/`IW`/`Jk`, bundle 73741-73828) ----

const coneHits: Unit[] = [];

/** Start the abyss drake breath cone aimed at `target` (original `LW`). */
export function startBreath(sim: Sim, drake: Unit, target: Unit): void {
  let dx = target.pos.x - drake.pos.x;
  let dy = target.pos.y - drake.pos.y;
  const len = Math.hypot(dx, dy);
  if (len > 1e-4) {
    dx /= len;
    dy /= len;
  } else {
    dx = Math.cos(drake.facing);
    dy = Math.sin(drake.facing);
  }
  const duration = jungleConfig.breathWarn + jungleConfig.breathTime;
  const cone: Cone = {
    id: sim.allocId(),
    ownerId: drake.id,
    pos: { x: drake.pos.x, y: drake.pos.y },
    dir: { x: dx, y: dy },
    radius: jungleConfig.breathRadius,
    angle: jungleConfig.breathAngle,
    age: 0,
    warn: jungleConfig.breathWarn,
    duration,
    start: sim.state.time,
    spraying: false,
    ticksLeft: jungleConfig.breathTicks,
    nextTick: sim.state.time + jungleConfig.breathWarn,
    tickDamage: (drake.stats.ad * jungleConfig.breathAdRatio) / jungleConfig.breathTicks,
  };
  drake.mon!.breath = cone;
  drake.mon!.specialAt = sim.state.time + jungleConfig.breathEvery;
  sim.cones.push(cone);
  drake.facing = Math.atan2(dy, dx);
  setAct(sim, drake, "cast_s1", duration, false);
  fx(sim, "drake_breath_warn", drake.pos, 2, {
    unitId: drake.id,
    targetId: target.id,
    dir: { x: dx, y: dy },
    radius: cone.radius,
    angle: cone.angle,
    value: jungleConfig.breathWarn,
  });
}

/** Cone hit test + damage application (original `IW`). */
function coneDamage(sim: Sim, drake: Unit, cone: Cone): void {
  const count = sim.grid.query(cone.pos.x, cone.pos.y, cone.radius, coneHits);
  const half = cone.angle * 0.5;
  const victims: Unit[] = [];
  for (let i = 0; i < count; i++) {
    const u = coneHits[i];
    if (u.team === 2 || !isDamageable(u) || u.kind === "tower" || u.kind === "core") continue;
    const dx = u.pos.x - cone.pos.x;
    const dy = u.pos.y - cone.pos.y;
    const dist = Math.hypot(dx, dy);
    if (dist > cone.radius + u.radius) continue;
    if (dist > u.radius) {
      const dot = (dx * cone.dir.x + dy * cone.dir.y) / dist;
      const clamped = dot > 1 ? 1 : dot < -1 ? -1 : dot;
      if (Math.acos(clamped) > half + Math.asin(Math.min(1, u.radius / dist))) continue;
    }
    victims.push(u);
  }
  for (const u of victims) if (u.alive) dealDamage(sim, drake, u, cone.tickDamage, "magic", "skill");
}

export function stopBreath(sim: Sim, drake: Unit): void {
  const cone = drake.mon!.breath;
  if (!cone) return;
  drake.mon!.breath = null;
  const idx = sim.cones.indexOf(cone);
  if (idx >= 0) sim.cones.splice(idx, 1);
  if (drake.rt.act === "cast_s1") drake.rt.act = null;
}

/** Advance the active breath; false when it just ended (original `PW`). */
export function tickBreath(sim: Sim, drake: Unit, dt: number): boolean {
  const cone = drake.mon!.breath;
  if (!cone) return false;
  const cfg = jungleConfig;
  const now = sim.state.time;
  cone.age += dt;
  drake.facing = Math.atan2(cone.dir.y, cone.dir.x);
  if (!cone.spraying && now + 1e-9 >= cone.start + cone.warn) {
    cone.spraying = true;
    fx(sim, "drake_breath", cone.pos, 2, {
      unitId: drake.id,
      dir: { x: cone.dir.x, y: cone.dir.y },
      radius: cone.radius,
      angle: cone.angle,
      value: cfg.breathTime,
    });
  }
  if (cone.spraying && cone.ticksLeft > 0 && now + 1e-9 >= cone.nextTick) {
    cone.ticksLeft--;
    cone.nextTick += cfg.breathTime / cfg.breathTicks;
    coneDamage(sim, drake, cone);
  }
  if (now + 1e-9 >= cone.start + cone.duration) {
    stopBreath(sim, drake);
    if (drake.rt.atkCd < cfg.breathRecover) drake.rt.atkCd = cfg.breathRecover;
    return false;
  }
  return true;
}
