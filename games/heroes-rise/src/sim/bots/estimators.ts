import { coachMirror, comboOrder, heroes } from "../../data/index";
import type { Unit } from "../types";
import { skillValue } from "../primitives";

/** Skill slots the damage estimators walk (original `J1`, bundle 69926). */
export const SKILL_ORDER = ["s1", "s2", "ult"] as const;
export type SkillSlot = (typeof SKILL_ORDER)[number];

/** Tick-count efficiency of multi-hit skills (original `Nk`, bundle 69928). */
export function hitEfficiency(hits: number): number {
  return hits >= 5 ? 0.55 : hits > 1 ? 0.75 : 0.85;
}

/** Effective hp incl. resist scaling (original `Kp`, bundle 69932). */
export function effectiveHp(u: Unit): number {
  return (u.hp + u.shield) * (1 + ((u.stats.armor + u.stats.mr) * 0.5) / 600);
}

/** Sustained basic-attack dps estimate (original `T1`, bundle 69936). */
export function basicDps(u: Unit): number {
  const s = u.stats;
  return s.ad * s.attackSpeed * (1 + s.critChance * (s.critDamage - 1));
}

/** Skill-window damage estimate over fightHorizon (original `e6`, bundle 69941). */
export function skillWindowDamage(u: Unit, ready: (slot: SkillSlot) => boolean): number {
  const horizon = 5;
  let total = basicDps(u) * horizon * (u.stats.attackRange < 4 ? 0.8 : 1);
  for (let i = 0; i < SKILL_ORDER.length; i++) {
    const slot = SKILL_ORDER[i];
    if (u.skills![slot].level <= 0) continue;
    const dmg = coachMirror[u.heroId as "panyue"][slot].damage;
    if (!dmg) continue;
    const value = skillEstimate(u, slot) * hitEfficiency(dmg.hits);
    total += ready(slot) ? value : value * 0.2;
  }
  return total;
}

/** Ally falloff (original `qG`, bundle 69955). */
export function allyWeight(d: number): number {
  return d <= 10 ? 1 : d >= 18 ? 0 : 1 - (d - 10) / 8;
}

/** Foe falloff (original `XG`, bundle 69959). */
export function foeWeight(d: number): number {
  return d <= 11 ? 1 : d >= 18 ? 0 : 1 - (d - 11) / 7;
}

/** Incoming threat from one foe: 2 basic hits + ready skills (original `YG`, bundle 69963). */
export function threatFrom(u: Unit, target: Unit, ready: (slot: SkillSlot) => boolean): number {
  let total = 2 * estimateBasicHit(u, target);
  for (let i = 0; i < SKILL_ORDER.length; i++) {
    const slot = SKILL_ORDER[i];
    if (u.skills![slot].level <= 0 || !ready(slot)) continue;
    const dmg = coachMirror[u.heroId as "panyue"][slot].damage;
    if (dmg) total += estimateSkillDamageFull(u, slot, target) * hitEfficiency(dmg.hits);
  }
  return total;
}

/** Structure dps over the fight horizon (original `n6`, bundle 69974). */
export function structureDps(structure: Unit): number {
  return structure.stats.ad * structure.stats.attackSpeed * 1.4 * 5;
}

/** Advantage ratio from ally/foe hp+dps pools (original `KG`, bundle 69978). */
export function advantageRatio(allyHp: number, allyDps: number, foeHp: number, foeDps: number): number {
  const num = allyHp * allyDps;
  const den = foeHp * foeDps;
  return den <= 1 ? 9 : Math.min(9, Math.sqrt(num / den));
}

/** Projection param of (n,t) onto segment (e,s)-(i,a) (original `iy`, bundle 69984). */
export function segParamRaw(n: number, t: number, e: number, s: number, i: number, a: number): number {
  const ox = i - e;
  const oy = a - s;
  const len2 = ox * ox + oy * oy;
  if (len2 < 1e-12) return 0;
  const p = ((n - e) * ox + (t - s) * oy) / len2;
  return p < 0 ? 0 : p > 1 ? 1 : p;
}

/** Squared distance from (n,t) to segment (e,s)-(i,a) (original `Fk`, bundle 69993). */
export function segDist2Raw(n: number, t: number, e: number, s: number, i: number, a: number): number {
  const p = segParamRaw(n, t, e, s, i, a);
  const rx = e + (i - e) * p - n;
  const ry = s + (a - s) * p - t;
  return rx * rx + ry * ry;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function hasBuffId(u: Unit, id: string): boolean {
  for (const b of u.buffs) if (b.id === id) return true;
  return false;
}

/** Max remaining CC time (original `uh`, bundle 70132). */
export function ccTimeLeft(u: Unit): number {
  let max = 0;
  for (const b of u.buffs) {
    if (b.id === "stun" || b.id === "airborne" || b.id === "root") max = Math.max(max, b.timeLeft);
  }
  return max;
}

export function isSlowed(u: Unit): boolean {
  return hasBuffId(u, "slow");
}

/** dmg_reduction buff product with the 0.2 floor (original `Lk`, bundle 69549). */
export function damageReduction(u: Unit | null): number {
  if (!u) return 1;
  let m = 1;
  for (const b of u.buffs) {
    if (b.id === "dmg_reduction") m *= 1 - Math.min(1, Math.max(0, b.value));
  }
  return m < 1 ? Math.max(0.2, m) : 1;
}

/** Mitigation mirror (original `Ik`, bundle 69555). */
export function mitigated(amount: number, dtype: string, attacker: Unit, target: Unit | null): number {
  if (dtype === "true") return amount;
  if (!target) return amount;
  const res = dtype === "physical" ? target.stats.armor * (1 - attacker.stats.armorPen) : target.stats.mr * (1 - attacker.stats.magicPen);
  return (amount * 600) / (600 + Math.max(0, res));
}

/** Per-rank value read at the skill's current level (original `Nh` usage). */
function rank(skillOwner: Unit, slot: SkillSlot, name: string): number {
  const level = Math.max(1, skillOwner.skills![slot].level);
  return skillValue(heroes[skillOwner.heroId as "panyue"].skills[slot], name, level);
}

/** Estimated skill damage from the coach mirror (original `Pk` without a
 * target), including the multi-hit factor. */
export function skillEstimate(u: Unit, slot: SkillSlot): number {
  const dmg = coachMirror[u.heroId as "panyue"][slot].damage;
  const level = u.skills![slot].level;
  if (!dmg || level <= 0) return 0;
  const r = (name: string | undefined) => (name ? rank(u, slot, name) : 0);
  const amount = r(dmg.base) + r(dmg.ad) * u.stats.ad + r(dmg.ap) * u.stats.ap + r(dmg.hp) * u.stats.maxHp;
  return dmg.hits <= 0 ? 0 : amount * (1 + (dmg.hits - 1) * dmg.repeatRatio);
}

/** Estimated skill damage vs a target, incl. missing-hp and non-hero scaling
 * (original `Pk` full form with target). */
export function estimateSkillDamage(u: Unit, slot: SkillSlot, target: Unit | null, hits?: number): number {
  const dmg = coachMirror[u.heroId as "panyue"][slot].damage;
  const level = u.skills![slot].level;
  if (!dmg || level <= 0) return 0;
  const r = (name: string | undefined) => (name ? rank(u, slot, name) : 0);
  let amount = r(dmg.base) + r(dmg.ad) * u.stats.ad + r(dmg.ap) * u.stats.ap + r(dmg.hp) * u.stats.maxHp;
  if (target && dmg.missing) amount += r(dmg.missing) * Math.max(0, target.stats.maxHp - target.hp);
  if (target && target.kind !== "hero") amount *= dmg.nonHeroRatio;
  const count = Math.max(0, Math.min(dmg.hits, hits ?? dmg.hits));
  return count <= 0 ? 0 : amount * (1 + (count - 1) * dmg.repeatRatio);
}

/** yeque passive multiplier vs low-hp targets and monsters (original `Dk`, bundle 69573). */
export function passiveMultiplier(u: Unit, target: Unit | null): number {
  if (u.heroId !== "yeque" || !target || target.kind === "tower" || target.kind === "core") return 1;
  const p = heroes.yeque.passive.values;
  let m = 1;
  if (target.hp < target.stats.maxHp * (p.threshold as number)) m *= 1 + (p.bonus as number);
  if (target.kind === "monster") m *= 1 + (p.monsterBonus as number);
  return m;
}

/** Full skill damage estimate vs target (original `Nm`, bundle 69580). */
export function estimateSkillDamageFull(u: Unit, slot: SkillSlot, target: Unit | null, hits?: number): number {
  const dmg = coachMirror[u.heroId as "panyue"][slot].damage;
  if (!dmg) return 0;
  const amount = estimateSkillDamage(u, slot, target, hits) * passiveMultiplier(u, target) * damageReduction(target);
  return mitigated(amount, dmg.type, u, target);
}

/** Estimated basic-attack hit (original `S1`, bundle 69587). */
export function estimateBasicHit(u: Unit, target: Unit): number {
  const s = u.stats;
  const dtype = u.kind === "hero" ? heroes[u.heroId as "panyue"].basicAttack.damageType : "physical";
  const isStruct = target.kind === "tower" || target.kind === "core";
  const critChance = isStruct ? 0 : s.critChance;
  let amount = s.ad * (1 + critChance * (s.critDamage - 1)) * damageReduction(target);
  if (u.kind === "hero") amount *= passiveMultiplier(u, target);
  return mitigated(amount, dtype, u, target);
}

/** Damage estimate walking the hero's combo order (original `t6`, bundle 69595). */
export function comboDamage(u: Unit, target: Unit, order?: readonly string[]): number {
  const combo = order ?? comboOrder[u.heroId as "panyue"];
  let mana = u.mana;
  let total = 0;
  for (const slot of combo) {
    const skill = u.skills![slot as SkillSlot];
    if (skill.level <= 0 || skill.cd > 0 || mana < skill.cost) continue;
    mana -= skill.cost;
    total += estimateSkillDamageFull(u, slot as SkillSlot, target);
  }
  return total;
}
