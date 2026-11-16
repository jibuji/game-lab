import type { HeroDef, SkillDef, Vec } from "../data/index";
import { heroes } from "../data/index";
import { ccRefused } from "./buffs";
import { dealDamage, heal } from "./combat";
import { fx } from "./events";
import { cancelWindup, face, interruptDash, teleportNearestFree } from "./movement";
import type { DashState } from "./types";
import type { CastCtx } from "./hooks";
import type { Sim, Unit } from "./types";

const TELEPORT_SEARCH = 24;

/** Per-rank value lookup, `level` is 1-based (original `Nh`, bundle 4292). */
export function skillValue(def: SkillDef | HeroDef["passive"], name: string, level: number): number {
  const v = def.values[name];
  if (v === undefined) throw new Error(`skill ${def.name ?? (def as HeroDef["passive"]).brief} has no value "${name}"`);
  if (typeof v === "number") return v;
  return v[Math.max(0, Math.min(v.length - 1, level - 1))];
}

/** Rank-1 value of a skill, used for aim constants (original `$a`). */
export function skillValue1(def: SkillDef, name: string): number {
  return skillValue(def, name, 1);
}

/** Damage delay = castTime * 0.4 (original `E0`, `UG`). */
export function skillDelay(heroId: HeroDef["id"], slot: "s1" | "s2" | "ult"): number {
  return heroes[heroId].skills[slot].castTime * 0.4;
}

/** Skill damage estimate with ratios (original `oa`, bundle 75589). */
export function estimateDamage(ctx: CastCtx, name: string, ratios: { ad?: string; ap?: string; hp?: string }): number {
  let v = ctx.val(name);
  const stats = ctx.caster.stats;
  if (ratios.ad) v += ctx.val(ratios.ad) * stats.ad;
  if (ratios.ap) v += ctx.val(ratios.ap) * stats.ap;
  if (ratios.hp) v += ctx.val(ratios.hp) * stats.maxHp;
  return v;
}

/** Skill damage with a hit fx first (original `wo`/`nq`, bundle 75722). */
export function skillDamage(ctx: CastCtx, target: Unit, amount: number, dtype: "physical" | "magic" | "true"): number {
  fx(ctx.sim, dtype === "magic" ? "hit_magic" : "hit_physical", target.pos, ctx.caster.team, {
    unitId: ctx.caster.id,
    targetId: target.id,
  });
  return dealDamage(ctx.sim, ctx.caster, target, amount, dtype, "skill", ctx.slot);
}

/** Proc damage — no hit fx, does not trigger onSkillHit (original `gS`). */
export function procDamage(sim: Sim, attacker: Unit, target: Unit, amount: number, dtype: "physical" | "magic" | "true"): number {
  return dealDamage(sim, attacker, target, amount, dtype, "proc");
}

/** Heal with optional visual (original `xS`, bundle 75582). */
export function healFx(sim: Sim, source: Unit, target: Unit, amount: number, showFx = false): number {
  const gained = heal(sim, source, target, amount);
  if (showFx && gained > 0) fx(sim, "heal", target.pos, target.team, { unitId: target.id });
  return gained;
}

/** Scheduled damage that only a dead caster cancels (original `Wm`, bundle 75669). */
export function delayedDamage(ctx: CastCtx, delay: number, fn: () => void): void {
  const caster = ctx.caster;
  ctx.sim.schedule(delay, () => {
    if (caster.alive) fn();
  });
}

/** Extend the disarm window (original `Zj`, bundle 75687). */
export function addDisarm(sim: Sim, unit: Unit, duration: number): void {
  const until = sim.state.time + duration;
  if (until > unit.rt.disarmUntil) unit.rt.disarmUntil = until;
  cancelWindup(unit);
}

/** Reduce a skill's remaining cooldown by cdMax * ratio (original `tq`). */
export function refundCooldown(unit: Unit, slot: string, ratio: number): void {
  const skill = unit.skills![slot as "s1"];
  skill.cd = Math.max(0, skill.cd - skill.cdMax * ratio);
}

/** Set a skill cooldown to zero (original `O6`). */
export function zeroCooldown(unit: Unit, slot: string): void {
  unit.skills![slot as "s1"].cd = 0;
}

function makeDashState(sim: Sim, mode: "leap" | "forced"): DashState {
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

/** Fixed-duration leap to a (snapped) point; ignores walls (original `fW`, bundle 73328). */
export function startLeap(sim: Sim, unit: Unit, x: number, y: number, duration: number, onEnd?: (reason: string) => void): boolean {
  if (!unit.alive) return false;
  const rt = unit.rt;
  if (rt.dash) interruptDash(sim, unit, "interrupted");
  cancelWindup(unit);
  const dest = { x: unit.pos.x, y: unit.pos.y };
  sim.nav.nearestFree(x, y, rt.navR, dest, TELEPORT_SEARCH);
  const dash = makeDashState(sim, "leap");
  dash.fromX = unit.pos.x;
  dash.fromY = unit.pos.y;
  dash.toX = dest.x;
  dash.toY = dest.y;
  dash.dur = Math.max(0.05, duration);
  dash.ignoreWalls = true;
  dash.onEnd = onEnd ?? null;
  dash.anim = "leap";
  rt.dash = dash;
  rt.path = null;
  face(unit, dest.x, dest.y);
  return true;
}

/** Forced displacement (knockback/pull); refused on CC-immune units (original `dW`, bundle 73341). */
export function startForced(sim: Sim, unit: Unit, dx: number, dy: number, dist: number, speed: number): boolean {
  if (!unit.alive || unit.rt.weight === 0 || ccRefused(unit, "airborne")) return false;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6 || dist <= 0) return false;
  const rt = unit.rt;
  if (rt.dash) interruptDash(sim, unit, "interrupted");
  cancelWindup(unit);
  const dash = makeDashState(sim, "forced");
  dash.dirX = dx / len;
  dash.dirY = dy / len;
  dash.speed = Math.max(0.1, speed);
  dash.left = dist;
  dash.dur = dist / dash.speed;
  rt.dash = dash;
  rt.path = null;
  return true;
}

/** Pull a unit toward a point by up to `maxDist` at `speed` (original `Yj`, bundle 75658). */
export function pullToward(sim: Sim, unit: Unit, to: Vec, maxDist: number, speed = 14): boolean {
  const dx = to.x - unit.pos.x;
  const dy = to.y - unit.pos.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return false;
  return startForced(sim, unit, dx, dy, Math.min(maxDist, dist), speed);
}

/** Blink a unit to the nearest free spot around (x, y) (original `hy`, bundle 73287). */
export function blinkTo(sim: Sim, unit: Unit, x: number, y: number): Vec {
  return teleportNearestFree(sim, unit, x, y);
}

/** Straight-line probe of a dash destination for fx (original `by`, bundle 75733). */
export function dashProbe(sim: Sim, unit: Unit, dir: Vec, dist: number): Vec {
  const p = { x: unit.pos.x, y: unit.pos.y };
  sim.nav.moveStraight(p, dir.x, dir.y, dist, unit.rt.navR);
  return p;
}
