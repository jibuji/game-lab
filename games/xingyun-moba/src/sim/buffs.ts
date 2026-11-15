import { items, jungleConfig, monsters } from "../data/index";
import { heroBaseStats } from "./entities";
import { fx } from "./events";
import { cancelWindup, interruptDash } from "./movement";
import type { Buff, Sim, StatAcc, Unit } from "./types";

const CC_IDS = new Set(["stun", "airborne", "root", "silence"]);
const STAT_BUFF_IDS = new Set(["slow", "haste", "attack_speed", "frost_insight", "star_blessing"]);
const SLOW_IMMUNE_IDS = new Set(["chijin_spin"]);
const AS_CAP = 2.5;
const AS_FLOOR_PCT = 0.2;
const MS_FLOOR = 1.2;
const CDR_CAP = 0.4;
const PEN_CAP = 0.8;
const SLOW_CAP = 0.9;
const MOVE_PCT_FLOOR = 0.1;
const CRIT_CAP = 1;

/** Hard-CC application refusal (original `iS`, bundle 74571). */
export function ccRefused(u: Unit, id: string): boolean {
  if (u.kind === "tower" || u.kind === "core" || u.invulnerable || u.rt.untargetable || u.rt.unstoppable) return true;
  if (id === "slow" && u.rt.slowImmune) return true;
  if (u.kind === "monster" && id !== "slow" && monsters[u.monsterType!].epic) return true;
  return false;
}

export function findBuff(u: Unit, id: string, key?: string): Buff | null {
  const buffs = u.buffs;
  for (let i = 0; i < buffs.length; i++) {
    const b = buffs[i];
    if (b.id === id && (key === undefined || b.key === key)) return b;
  }
  return null;
}

export function hasBuff(u: Unit, id: string): boolean {
  for (const b of u.buffs) if (b.id === id) return true;
  return false;
}

export function buffStacks(u: Unit, id: string): number {
  let max = 0;
  for (const b of u.buffs) if (b.id === id && b.stacks > max) max = b.stacks;
  return max;
}

export interface BuffParams {
  sourceId?: number;
  duration: number;
  value?: number;
  stacks?: number;
  key?: string;
  maxStacks?: number;
  merge?: "replace";
  tickInterval?: number;
  firstTick?: number;
  onTick?: (sim: Sim, unit: Unit, buff: Buff) => void;
  onExpire?: (sim: Sim, unit: Unit, buff: Buff) => void;
  onRemove?: (sim: Sim, unit: Unit, buff: Buff) => void;
}

/** Add/merge a buff (original `Wn`, bundle 74650). */
export function addBuff(sim: Sim, u: Unit, id: string, params: BuffParams): Buff | null {
  if (!u.alive) return null;
  const hard = CC_IDS.has(id);
  if ((hard || id === "slow") && ccRefused(u, id)) return null;
  const sourceId = params.sourceId ?? -1;
  const duration = params.duration;
  const value = params.value ?? 0;
  const stacks = params.stacks ?? 1;
  const key = params.key ?? (hard ? "cc" : id === "shield" ? `#${sim.buffSeq++}` : `s${sourceId}`);
  const now = sim.state.time;
  let buff = findBuff(u, id, key);
  if (buff) {
    const maxStacks = params.maxStacks ?? buff.maxStacks;
    buff.maxStacks = maxStacks;
    if (maxStacks > 1) {
      buff.stacks = Math.min(maxStacks, buff.stacks + stacks);
      buff.timeLeft = duration;
      buff.duration = duration;
      buff.startTime = now;
      if (params.value !== undefined) buff.value = value;
    } else if (params.merge === "replace") {
      buff.timeLeft = duration;
      buff.duration = duration;
      buff.value = value;
      buff.startTime = now;
    } else {
      if (duration > buff.timeLeft) {
        buff.timeLeft = duration;
        buff.duration = duration;
        buff.startTime = now;
      }
      if (value > buff.value) buff.value = value;
    }
    buff.sourceId = sourceId;
    if (params.onTick) buff.onTick = params.onTick;
    if (params.onExpire) buff.onExpire = params.onExpire;
    if (params.onRemove) buff.onRemove = params.onRemove;
  } else {
    const maxStacks = params.maxStacks ?? 1;
    buff = {
      id,
      sourceId,
      timeLeft: duration,
      duration,
      stacks: Math.min(maxStacks, Math.max(1, stacks)),
      value,
      key,
      maxStacks,
      startTime: now,
      tickInterval: params.tickInterval ?? 0,
      tickLeft: params.firstTick ?? params.tickInterval ?? 0,
      onTick: params.onTick ?? null,
      onExpire: params.onExpire ?? null,
      onRemove: params.onRemove ?? null,
    };
    u.buffs.push(buff);
  }
  recomputeFlags(u);
  if (id === "stun" || id === "airborne") interruptForCC(sim, u, true);
  else if (id === "root") interruptForCC(sim, u, false);
  if (u.kind === "hero" || STAT_BUFF_IDS.has(id)) aggregateStats(sim, u);
  return buff;
}

function onBuffRemove(sim: Sim, u: Unit, buff: Buff): void {
  if (buff.id === "recall" && u.rt.act === "channel") u.rt.act = null;
  buff.onRemove && buff.onRemove(sim, u, buff);
}

export function removeBuff(sim: Sim, u: Unit, buff: Buff): boolean {
  const idx = u.buffs.indexOf(buff);
  if (idx < 0) return false;
  u.buffs.splice(idx, 1);
  recomputeFlags(u);
  onBuffRemove(sim, u, buff);
  if (u.alive && (u.kind === "hero" || STAT_BUFF_IDS.has(buff.id))) aggregateStats(sim, u);
  return true;
}

/** Remove all buffs with an id (optionally a key); true when any were removed. */
export function removeBuffsById(sim: Sim, u: Unit, id: string, key?: string): boolean {
  const buffs = u.buffs;
  let removed: Buff[] | null = null;
  for (let i = buffs.length - 1; i >= 0; i--) {
    const b = buffs[i];
    if (b.id !== id || (key !== undefined && b.key !== key)) continue;
    buffs.splice(i, 1);
    if (removed) removed.push(b);
    else removed = [b];
  }
  if (!removed) return false;
  recomputeFlags(u);
  for (const b of removed) onBuffRemove(sim, u, b);
  if (u.alive && (u.kind === "hero" || STAT_BUFF_IDS.has(id))) aggregateStats(sim, u);
  return true;
}

export function clearBuffs(sim: Sim, u: Unit): void {
  const buffs = u.buffs;
  if (buffs.length === 0) return;
  const removed = buffs.slice();
  buffs.length = 0;
  recomputeFlags(u);
  for (const b of removed) onBuffRemove(sim, u, b);
}

/** Stun/airborne interrupt: non-forced dash canceled; with cancelCast, windup + pending cast dropped (original `A6`). */
export function interruptForCC(sim: Sim, u: Unit, cancelCast: boolean): void {
  const rt = u.rt;
  if (rt.dash && rt.dash.mode !== "forced") interruptDash(sim, u, "interrupted");
  if (cancelCast) {
    cancelWindup(u);
    if (rt.act !== null && rt.act !== "spin") rt.act = null;
    if (u.kind === "hero") {
      u.h!.pendingCast = null;
      if (hasBuff(u, "recall")) removeBuffsById(sim, u, "recall");
    }
  }
}

export function recomputeFlags(u: Unit): void {
  const rt = u.rt;
  let stunned = false;
  let rooted = false;
  let silenced = false;
  let untargetable = false;
  let unstoppable = false;
  let guard = false;
  let slowImmune = false;
  let airborne: Buff | null = null;
  let shield = 0;
  for (const b of u.buffs) {
    switch (b.id) {
      case "stun":
        stunned = true;
        break;
      case "airborne":
        airborne = b;
        break;
      case "root":
        rooted = true;
        break;
      case "silence":
        silenced = true;
        break;
      case "untargetable":
        untargetable = true;
        break;
      case "unstoppable":
        unstoppable = true;
        break;
      case "respawn_guard":
        guard = true;
        break;
      case "shield":
        shield += b.value;
        break;
      default:
        if (SLOW_IMMUNE_IDS.has(b.id)) slowImmune = true;
        break;
    }
  }
  rt.stunned = stunned || airborne !== null;
  rt.airborne = airborne;
  rt.rooted = rooted;
  rt.silenced = silenced;
  rt.untargetable = untargetable;
  rt.unstoppable = unstoppable;
  rt.slowImmune = slowImmune;
  u.shield = shield;
  if (u.kind === "hero") u.invulnerable = guard;
}

/** Drain shields (weakest-time first); returns damage that got through (original `uj`). */
export function drainShields(sim: Sim, u: Unit, amount: number): number {
  let left = amount;
  for (; left > 0;) {
    let weakest: Buff | null = null;
    for (const b of u.buffs) if (b.id === "shield" && b.value > 0 && (weakest === null || b.timeLeft < weakest.timeLeft)) weakest = b;
    if (!weakest) break;
    const absorbed = Math.min(weakest.value, left);
    weakest.value -= absorbed;
    left -= absorbed;
    if (weakest.value <= 1e-6) {
      const idx = u.buffs.indexOf(weakest);
      if (idx >= 0) u.buffs.splice(idx, 1);
      fx(sim, "shield_break", u.pos, u.team, { unitId: u.id });
      onBuffRemove(sim, u, weakest);
    }
  }
  recomputeFlags(u);
  return left;
}

const acc: StatAcc = {
  hp: 0, mana: 0, ad: 0, ap: 0, apPct: 0, armor: 0, mr: 0, asPct: 0,
  moveFlat: 0, movePct: 0, slow: 0, slowResist: 0, cdr: 0, lifesteal: 0,
  crit: 0, critDmg: 0, armorPen: 0, magicPen: 0, hpRegen: 0, manaRegen: 0, adPct: 0, hpPct: 0,
};

/** Recompute unit stats from base + buffs (original `_o`, bundle 73480). Items and
 * passive hooks contribute nothing in this slice (no items yet). */
export function aggregateStats(sim: Sim, u: Unit): void {
  for (const k of Object.keys(acc) as (keyof StatAcc)[]) acc[k] = 0;
  const rt = u.rt;
  let frost = false;
  let blessed = false;
  for (const b of u.buffs) {
    switch (b.id) {
      case "slow":
        if (b.value > acc.slow) acc.slow = b.value;
        break;
      case "haste":
        acc.movePct += b.value;
        break;
      case "attack_speed":
        acc.asPct += b.value;
        break;
      case "frost_insight":
        frost = true;
        break;
      case "star_blessing":
        blessed = true;
        break;
    }
  }
  if (u.kind === "hero") {
    if (u.h!.baseLevel !== u.level) {
      rt.base = heroBaseStats(u.h!.def, u.level!);
      u.h!.baseLevel = u.level!;
    }
    for (const id of u.items!) {
      if (!id) continue;
      const s = items[id].stats;
      acc.hp += s.hp ?? 0;
      acc.mana += s.mana ?? 0;
      acc.ad += s.ad ?? 0;
      acc.ap += s.ap ?? 0;
      acc.apPct += s.apPct ?? 0;
      acc.armor += s.armor ?? 0;
      acc.mr += s.mr ?? 0;
      acc.asPct += s.attackSpeedPct ?? 0;
      acc.moveFlat += s.moveSpeed ?? 0;
      acc.cdr += s.cdr ?? 0;
      acc.lifesteal += s.lifesteal ?? 0;
      acc.crit += s.critChance ?? 0;
      acc.critDmg += s.critDamage ?? 0;
      acc.armorPen += s.armorPen ?? 0;
      acc.magicPen += s.magicPen ?? 0;
      acc.hpRegen += s.hpRegen ?? 0;
      acc.manaRegen += s.manaRegen ?? 0;
    }
    if (frost) acc.cdr += jungleConfig.frostCdr;
    for (const hook of u.h!.hooks) hook.statMods && hook.statMods(sim, u, acc);
  } else if (u.kind === "minion" && sim.state.teams[u.team].blessingLeft > 0) {
    acc.hpPct += jungleConfig.blessingMinionBoost;
    acc.adPct += jungleConfig.blessingMinionBoost;
  }
  const base = rt.base;
  const stats = u.stats;
  const prevMaxHp = stats.maxHp;
  const prevMaxMana = stats.maxMana;
  stats.maxHp = (base.maxHp + acc.hp) * (1 + acc.hpPct);
  stats.maxMana = base.maxMana + acc.mana;
  stats.ad = (base.ad + acc.ad) * (1 + acc.adPct);
  stats.ap = (base.ap + acc.ap) * (1 + acc.apPct);
  stats.armor = base.armor + acc.armor;
  stats.mr = base.mr + acc.mr;
  stats.attackSpeed = Math.min(AS_CAP, base.attackSpeed * Math.max(AS_FLOOR_PCT, 1 + acc.asPct));
  if (base.moveSpeed > 0) {
    const resist = acc.slowResist < 0 ? 0 : acc.slowResist > 1 ? 1 : acc.slowResist;
    const slow = Math.min(SLOW_CAP, acc.slow * (1 - resist));
    stats.moveSpeed = Math.max(MS_FLOOR, (base.moveSpeed + acc.moveFlat) * Math.max(MOVE_PCT_FLOOR, 1 + acc.movePct) * (1 - slow));
  } else stats.moveSpeed = 0;
  stats.attackRange = base.attackRange;
  stats.cdr = Math.min(CDR_CAP, base.cdr + acc.cdr);
  stats.lifesteal = base.lifesteal + acc.lifesteal;
  stats.critChance = Math.min(CRIT_CAP, base.critChance + acc.crit);
  stats.critDamage = base.critDamage + acc.critDmg;
  stats.armorPen = Math.min(PEN_CAP, base.armorPen + acc.armorPen);
  stats.magicPen = Math.min(PEN_CAP, base.magicPen + acc.magicPen);
  stats.hpRegen = base.hpRegen + acc.hpRegen + (blessed ? stats.maxHp * jungleConfig.blessingRegen : 0);
  stats.manaRegen = base.manaRegen + acc.manaRegen + (frost ? stats.maxMana * jungleConfig.frostManaRegen : 0);
  if (u.alive) {
    if (stats.maxHp > prevMaxHp) u.hp += stats.maxHp - prevMaxHp;
    if (stats.maxMana > prevMaxMana) u.mana += stats.maxMana - prevMaxMana;
  }
  if (u.hp > stats.maxHp) u.hp = stats.maxHp;
  if (u.mana > stats.maxMana) u.mana = stats.maxMana;
}

const TICKING: Buff[] = [];
const EXPIRING: Buff[] = [];

/** Per-unit buff tick/expire (original `hj`, bundle 74718). */
export function tickBuffs(sim: Sim, u: Unit, dt: number): void {
  const buffs = u.buffs;
  if (buffs.length === 0) return;
  TICKING.length = 0;
  EXPIRING.length = 0;
  for (const b of buffs) {
    if (b.tickInterval > 0 && b.onTick) {
      b.tickLeft -= dt;
      if (b.tickLeft <= 1e-9) {
        b.tickLeft += b.tickInterval;
        TICKING.push(b);
      }
    }
    b.timeLeft -= dt;
    if (b.timeLeft <= 1e-9) EXPIRING.push(b);
  }
  if (TICKING.length === 0 && EXPIRING.length === 0) return;
  const ticking = TICKING.length > 0 ? TICKING.slice() : null;
  const expiring = EXPIRING.length > 0 ? EXPIRING.slice() : null;
  if (ticking) {
    for (const b of ticking) {
      if (!u.alive) return;
      if (buffs.indexOf(b) >= 0 && b.onTick) b.onTick(sim, u, b);
    }
  }
  if (expiring) {
    let restatted = false;
    for (const b of expiring) {
      if (!u.alive) return;
      const idx = buffs.indexOf(b);
      if (idx < 0 || b.timeLeft > 1e-9) continue;
      buffs.splice(idx, 1);
      recomputeFlags(u);
      b.onExpire && b.onExpire(sim, u, b);
      onBuffRemove(sim, u, b);
      if (u.kind === "hero" || STAT_BUFF_IDS.has(b.id)) restatted = true;
    }
    if (restatted && u.alive) aggregateStats(sim, u);
  }
}
