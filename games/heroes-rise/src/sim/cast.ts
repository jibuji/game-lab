import { summoners } from "../data/index";
import type { CastSpec, Vec } from "../data/index";
import { revealOnAttack } from "./combat";
import { hasBuff, removeBuffsById } from "./buffs";
import { canTarget } from "./entities";
import { fx } from "./events";
import { isSummonerSlot, skillImplFor, type CastCtx, type SkillImpl } from "./hooks";
import { cancelWindup, setAct, stopMove } from "./movement";
import { blinkTo } from "./primitives";
import type { Sim, Unit } from "./types";

// Original constants (bundle 74765-74774): target pad 0.5, pending buffer 0.6s,
// velocity no-lead threshold 12, default position aim lead 0.3.
const TARGET_PAD = 0.5;
const PENDING_BUFFER = 0.6;
const VELOCITY_NO_LEAD = 12;
const DEFAULT_POS_LEAD = 0.3;

/** Cast shapes for summoner slots (original `jk`, bundle 72384). */
const SUMMONER_SHAPES: Record<string, CastSpec> = {
  recall: { type: "self", radius: 0 },
  heal: { type: "self", radius: 0 },
  flash: { type: "direction", range: summoners.flash.range, width: 0 },
};

export function castShape(unit: Unit, slot: string): CastSpec {
  return isSummonerSlot(slot) ? SUMMONER_SHAPES[slot] : unit.h!.def.skills[slot as "s1"].cast;
}

function validAimPoint(v: Vec | undefined): v is Vec {
  return v !== undefined && Number.isFinite(v.x) && Number.isFinite(v.y);
}

/** Unit vector from `unit` toward (x, y); fallback `fallback` when too close (original `Zd`). */
function dirToward(unit: Unit, x: number, y: number, fallback: Vec): Vec {
  const dx = x - unit.pos.x;
  const dy = y - unit.pos.y;
  const len = Math.hypot(dx, dy);
  return len > 1e-4 ? { x: dx / len, y: dy / len } : { x: fallback.x, y: fallback.y };
}

/** Current movement direction, else facing (original `Tj`). */
function moveDir(unit: Unit): Vec {
  const rt = unit.rt;
  return rt.moveMode === 1 ? { x: rt.dirX, y: rt.dirY } : { x: Math.cos(unit.facing), y: Math.sin(unit.facing) };
}

/** Predicted position of `target` after `lead` seconds; no lead when slow-moving
 * or lead <= 0 (original `H3`, bundle 74929). */
function leadPos(target: Unit, lead: number): Vec {
  const vx = (target.pos.x - target.prevPos.x) / (1 / 30);
  const vy = (target.pos.y - target.prevPos.y) / (1 / 30);
  if (lead <= 0 || Math.hypot(vx, vy) > VELOCITY_NO_LEAD) return { x: target.pos.x, y: target.pos.y };
  return { x: target.pos.x + vx * lead, y: target.pos.y + vy * lead };
}

/** Soft auto-target: lowest-HP enemy hero in range, else nearest other unit
 * (original `a5`, bundle 74941). `heroesOnly` returns null instead of a unit. */
function softTarget(sim: Sim, unit: Unit, range: number, heroesOnly: boolean): Unit | null {
  const found: Unit[] = [];
  const count = sim.grid.query(unit.pos.x, unit.pos.y, range, found);
  let hero: Unit | null = null;
  let heroFrac = Infinity;
  let other: Unit | null = null;
  let otherDist = Infinity;
  for (let i = 0; i < count; i++) {
    const u = found[i];
    if (u.kind === "tower" || u.kind === "core" || !canTarget(unit, u)) continue;
    const d = Math.hypot(u.pos.x - unit.pos.x, u.pos.y - unit.pos.y) - u.radius;
    if (d > range) continue;
    if (u.kind === "hero") {
      const frac = u.hp / u.stats.maxHp;
      if (frac < heroFrac) {
        heroFrac = frac;
        hero = u;
      }
    } else if (d < otherDist) {
      otherDist = d;
      other = u;
    }
  }
  return hero ?? (heroesOnly ? null : other);
}

/** Direction toward a target's lead position using the skill's aim constants (original `P6`). */
function leadDir(unit: Unit, target: Unit, impl: SkillImpl, fallback: Vec): Vec {
  let lead = impl.aimLead ?? 0;
  if (impl.aimSpeed && impl.aimSpeed > 0) {
    lead += Math.hypot(target.pos.x - unit.pos.x, target.pos.y - unit.pos.y) / impl.aimSpeed;
  }
  const pos = leadPos(target, Math.min(lead, 0.8));
  return dirToward(unit, pos.x, pos.y, fallback);
}

export interface AimResult {
  dir: Vec;
  pos: Vec;
  target: Unit | null;
}

/** Aim resolution (original `Ej`, bundle 74995). Explicit aim wins; otherwise
 * soft auto-aim unless the skill is `aim: "facing"`. Null when a target cast
 * finds no hero. */
function resolveAim(sim: Sim, unit: Unit, spec: CastSpec, impl: SkillImpl, cmd: { dir?: Vec; pos?: Vec; targetId?: number }): AimResult | null {
  const pos = unit.pos;
  const facing = moveDir(unit);
  let target: Unit | null = null;
  if (cmd.targetId !== undefined && cmd.targetId >= 0) {
    const c = sim.byId.get(cmd.targetId);
    if (c && canTarget(unit, c)) target = c;
  }
  const autoAim = impl.aim !== "facing";
  switch (spec.type) {
    case "self":
      return { dir: { x: Math.cos(unit.facing), y: Math.sin(unit.facing) }, pos: { x: pos.x, y: pos.y }, target: null };
    case "target": {
      const reach = (spec.range ?? 0) + TARGET_PAD;
      let t = target;
      if (t && (t.kind !== "hero" || Math.hypot(t.pos.x - pos.x, t.pos.y - pos.y) - t.radius > reach)) t = null;
      if (!t) t = softTarget(sim, unit, reach, true);
      if (!t) return null;
      return { dir: dirToward(unit, t.pos.x, t.pos.y, facing), pos: { x: t.pos.x, y: t.pos.y }, target: t };
    }
    case "direction":
    case "cone": {
      const range = spec.range ?? 0;
      let dir: Vec;
      if (validAimPoint(cmd.dir) && Math.hypot(cmd.dir.x, cmd.dir.y) > 0.001) {
        dir = dirToward(unit, pos.x + cmd.dir.x, pos.y + cmd.dir.y, facing);
      } else if (validAimPoint(cmd.pos)) {
        dir = dirToward(unit, cmd.pos.x, cmd.pos.y, facing);
      } else if (target) {
        dir = leadDir(unit, target, impl, facing);
      } else {
        const t = autoAim ? softTarget(sim, unit, (impl.aimRange ?? range) + TARGET_PAD, false) : null;
        dir = t ? leadDir(unit, t, impl, facing) : facing;
      }
      return { dir, pos: { x: pos.x + dir.x * range, y: pos.y + dir.y * range }, target: null };
    }
    case "position": {
      const range = spec.range ?? 0;
      const radius = spec.radius ?? 0;
      let aim: Vec;
      const lead = impl.aimLead ?? DEFAULT_POS_LEAD;
      if (validAimPoint(cmd.pos)) {
        aim = { x: cmd.pos.x, y: cmd.pos.y };
      } else if (validAimPoint(cmd.dir) && Math.hypot(cmd.dir.x, cmd.dir.y) > 0.001) {
        const d = dirToward(unit, pos.x + cmd.dir.x, pos.y + cmd.dir.y, facing);
        aim = { x: pos.x + d.x * range, y: pos.y + d.y * range };
      } else if (target) {
        aim = leadPos(target, lead);
      } else {
        const t = autoAim ? softTarget(sim, unit, range + radius * 0.6, false) : null;
        aim = t ? leadPos(t, lead) : { x: pos.x + facing.x * range * 0.6, y: pos.y + facing.y * range * 0.6 };
      }
      const dx = aim.x - pos.x;
      const dy = aim.y - pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist > range) {
        aim.x = pos.x + (dx / dist) * range;
        aim.y = pos.y + (dy / dist) * range;
      }
      return {
        dir: dist > 1e-4 ? { x: dx / dist, y: dy / dist } : facing,
        pos: aim,
        target: null,
      };
    }
  }
}

/** Reject event to the owning client only; pending retries are silent (original `Do`). */
function reject(sim: Sim, hero: Unit, reason: string, retry: boolean): false {
  if (hero.isPlayer && !retry) sim.emit({ type: "reject", unitId: hero.id, reason });
  return false;
}

/** Cancel an active recall channel (original `vy`). */
export function cancelRecall(sim: Sim, hero: Unit): void {
  if (hasBuff(hero, "recall")) removeBuffsById(sim, hero, "recall");
}

/** Validate + resolve + commit a cast command (original `hS`, bundle 75082).
 * `retry` is true when fired from the 0.6 s pending buffer (no reject events). */
export function tryCast(sim: Sim, hero: Unit, cmd: { slot: string; dir?: Vec; pos?: Vec; targetId?: number }, retry = false): boolean {
  const slot = cmd.slot;
  const skill = hero.skills![slot as "s1"];
  if (!skill || !hero.alive) return false;
  const rt = hero.rt;
  const now = sim.state.time;
  if (skill.level <= 0) return reject(sim, hero, "disabled", retry);
  if (skill.cd > 0) return reject(sim, hero, "cooldown", retry);
  const summoner = isSummonerSlot(slot);
  const impl = skillImplFor(hero.heroId, slot);
  if (rt.stunned || (rt.silenced && !summoner) || (impl.movement && rt.rooted)) return reject(sim, hero, "disabled", retry);
  if (hero.mana < skill.cost) return reject(sim, hero, "mana", retry);
  if (now < rt.lockUntil || rt.dash !== null) {
    hero.h!.pendingCast = cmd;
    hero.h!.pendingUntil = now + PENDING_BUFFER;
    return false;
  }
  if (impl.canCast) {
    const reason = impl.canCast(sim, hero);
    if (reason) return reject(sim, hero, reason, retry);
  }
  const spec = castShape(hero, slot);
  const aim = resolveAim(sim, hero, spec, impl, cmd);
  if (!aim) return reject(sim, hero, "no_target", retry);
  const def = summoner ? null : hero.h!.def.skills[slot as "s1"];
  const level = skill.level;
  hero.mana -= skill.cost;
  skill.cdMax = def ? def.cooldown[level - 1] * (1 - hero.stats.cdr) : summoners[slot as "recall"].cooldown;
  skill.cd = skill.cdMax;
  cancelWindup(hero);
  if (slot !== "recall") cancelRecall(sim, hero);
  if (spec.type !== "self") hero.facing = Math.atan2(aim.dir.y, aim.dir.x);
  revealOnAttack(sim, hero);
  const castTime = def ? def.castTime : 0;
  const lockTime = impl.lockTime ?? castTime;
  if (lockTime > 0) rt.lockUntil = now + lockTime;
  if (def && castTime > 0 && !impl.noAnim) setAct(sim, hero, `cast_${slot}`, castTime, true);
  sim.emit({
    type: "skillCast",
    unitId: hero.id,
    heroId: hero.heroId,
    slot,
    pos: { x: hero.pos.x, y: hero.pos.y },
    dir: { x: aim.dir.x, y: aim.dir.y },
    targetPos: { x: aim.pos.x, y: aim.pos.y },
    targetId: aim.target ? aim.target.id : -1,
  });
  const ctx: CastCtx = {
    sim,
    caster: hero,
    slot,
    level,
    def,
    origin: { x: hero.pos.x, y: hero.pos.y },
    dir: aim.dir,
    targetPos: aim.pos,
    target: aim.target,
    spec,
    range: spec.range ?? 0,
    radius: spec.radius ?? 0,
    width: spec.width ?? 0,
    angle: spec.angle ?? 0,
    val: (name) => {
      if (!def) throw new Error(`summoner skill "${slot}" has no values`);
      const v = def.values[name];
      if (v === undefined) throw new Error(`skill ${def.name} has no value "${name}"`);
      if (typeof v === "number") return v;
      return v[Math.max(0, Math.min(v.length - 1, level - 1))];
    },
  };
  for (const hook of hero.h!.hooks) hook.onSkillCast && hook.onSkillCast(sim, hero, slot);
  impl.cast(ctx);
  return true;
}

/** Full recall channel: teleport home (original `Bj`, bundle 75456). */
export function finishRecall(sim: Sim, unit: Unit): void {
  if (unit.kind !== "hero" || !unit.alive) return;
  stopMove(unit);
  unit.h!.atkOrder = false;
  const pos = blinkTo(sim, unit, unit.h!.spawn.x, unit.h!.spawn.y);
  unit.facing = unit.team === 1 ? Math.PI * 0.75 : -Math.PI * 0.25;
  fx(sim, "recall_done", pos, unit.team, { unitId: unit.id });
}
