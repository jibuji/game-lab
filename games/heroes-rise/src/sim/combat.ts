import { jungleConfig, pacing, towerRules } from "../data/index";
import type { BuffParams } from "./buffs";
import { addBuff, clearBuffs, drainShields, hasBuff, removeBuffsById } from "./buffs";
import { canTarget, isStructure } from "./entities";
import { fx } from "./events";
import { cancelWindup, chaseMove, face, interruptDash, setAct, stopMove } from "./movement";
import { spawnHomingProjectile } from "./projectiles";
import { campAggro } from "./camps";
import { heroKill, minionDeath, monsterDeath, towerDestroyed } from "./economy";
import { coreDestroyed } from "./lifecycle";
import type { AttackMods, DamageMeta } from "./hooks";
import type { Buff, DamageMetaT, Projectile, Sim, Unit } from "./types";

const WINDUP_DRIFT_RANGE = 2;
const WINDUP_CAP = 0.7;
const DMG_REDUCTION_FLOOR = 0.2;
const EMBER_BURN_DURATION = 2;
const EMBER_SLOW_DURATION = 1;
const EMBER_TICK = 0.5;
const TOWER_FOCUS_DURATION = 3;

/**
 * The single damage pipeline (original `Bo`, bundle 74287). Returns the damage
 * actually removed from hp (the shielded share included).
 */
export function dealDamage(sim: Sim, attacker: Unit | null, target: Unit, amount: number, dtype: "physical" | "magic" | "true", kind = "skill", slot: string | null = null, crit = false): number {
  const state = sim.state;
  if (state.over || !target.alive || !(amount > 0) || target.invulnerable || target.rt.untargetable) return 0;
  const now = state.time;
  const meta: DamageMetaT = { amount, dtype, kind, slot, crit };
  if (attacker && attacker.kind === "hero") {
    for (const hook of attacker.h!.hooks) hook.modifyDamageDealt && hook.modifyDamageDealt(sim, attacker, target, meta as DamageMeta);
    if (state.teams[attacker.team].blessingLeft > 0 && hasBuff(attacker, "star_blessing")) meta.amount *= 1 + jungleConfig.blessingDamage;
  }
  if (target.kind === "hero") {
    for (const hook of target.h!.hooks) hook.modifyDamageTaken && hook.modifyDamageTaken(sim, target, attacker, meta as DamageMeta);
  } else if (isStructure(target)) {
    if (target.rt.backdoor) meta.amount *= 1 - towerRules.backdoorReduction;
    if (now > pacing.start) meta.amount *= 1 + ((now - pacing.start) / 60) * pacing.structureVulnPerMin;
  }
  let reduction = 1;
  for (const b of target.buffs) if (b.id === "dmg_reduction") reduction *= 1 - Math.min(1, Math.max(0, b.value));
  if (reduction < 1) meta.amount *= Math.max(DMG_REDUCTION_FLOOR, reduction);
  let applied = meta.amount;
  if (dtype === "physical") {
    const armor = target.stats.armor * (1 - (attacker ? attacker.stats.armorPen : 0));
    applied *= 600 / (600 + Math.max(0, armor));
  } else if (dtype === "magic") {
    const mr = target.stats.mr * (1 - (attacker ? attacker.stats.magicPen : 0));
    applied *= 600 / (600 + Math.max(0, mr));
  }
  if (!(applied > 0)) return 0;
  const through = target.shield > 0 ? drainShields(sim, target, applied) : applied;
  const hpClamped = Math.min(target.hp, through);
  target.hp -= through;
  const effective = applied - through + hpClamped;
  target.lastHitTime = now;
  if (attacker) {
    target.rt.lastAttackerId = attacker.id;
    if (target.kind === "hero") {
      target.dmgTaken! += effective;
      if (attacker.team !== target.team) {
        attacker.rt.hitHeroTime = now;
        attacker.rt.hitHeroId = target.id;
      }
      if (attacker.kind === "hero") {
        attacker.dmgDealt! += effective;
        attacker.h!.lastCombatTime = now;
        target.h!.lastCombatTime = now;
        target.h!.damagers.set(attacker.id, now);
      } else if (isStructure(attacker)) {
        target.h!.lastCombatTime = now;
      }
    } else if (attacker.kind === "hero" && isStructure(target)) {
      attacker.dmgTower! += effective;
    } else if (target.kind === "monster") {
      campAggro(target, attacker);
    }
  }
  sim.emit({
    type: "damage",
    targetId: target.id,
    sourceId: attacker ? attacker.id : -1,
    amount: effective,
    dtype,
    crit,
    pos: { x: target.pos.x, y: target.pos.y },
    skill: kind === "skill",
  });
  if (target.kind === "hero") {
    if (hasBuff(target, "recall")) removeBuffsById(sim, target, "recall");
    if (attacker && (attacker.kind === "hero" || isStructure(attacker)) && hasBuff(target, "restore")) removeBuffsById(sim, target, "restore");
  }
  if (target.hp <= 0) {
    target.hp = 0;
    killCredit(sim, target, attacker);
  }
  if (target.kind === "hero" && kind !== "env") {
    for (const hook of target.h!.hooks) hook.onDamageTaken && hook.onDamageTaken(sim, target, attacker, effective, meta as DamageMeta);
  }
  if (attacker && attacker.kind === "hero") {
    if (kind === "skill") {
      for (const hook of attacker.h!.hooks) hook.onSkillHit && hook.onSkillHit(sim, attacker, target, effective, meta as DamageMeta);
    } else if (kind === "basic" && attacker.alive && attacker.stats.lifesteal > 0 && !isStructure(target)) {
      heal(sim, attacker, attacker, effective * attacker.stats.lifesteal);
    }
  }
  return effective;
}

/** Heal (original `gy`); emits a heal event when >= 1 and not quiet. */
export function heal(sim: Sim, _source: Unit | null, target: Unit, amount: number, quiet = false): number {
  if (!target.alive || !(amount > 0)) return 0;
  const before = target.hp;
  target.hp = Math.min(target.stats.maxHp, before + amount);
  const gained = target.hp - before;
  if (gained >= 1 && !quiet) sim.emit({ type: "heal", targetId: target.id, amount: gained, pos: { x: target.pos.x, y: target.pos.y } });
  return gained;
}

/** True-damage dot tick (original `oj`). */
export function dealTrueDot(sim: Sim, source: Unit | null, target: Unit, value: number): void {
  dealDamage(sim, source, target, value, "true", "dot");
}

/** Pick the credited killer for a hero death (original `_W`): the killing hero,
 * or the most recent enemy hero that damaged the victim within the assist period. */
function fallbackKiller(sim: Sim, victim: Unit, attacker: Unit | null): Unit | null {
  if (attacker && attacker.kind === "hero" && attacker.team !== victim.team) return attacker;
  let best: Unit | null = null;
  let cutoff = sim.state.time - 10;
  for (const [id, when] of victim.h!.damagers) {
    if (when < cutoff) continue;
    const u = sim.byId.get(id);
    if (u && u.kind === "hero" && u.team !== victim.team) {
      best = u;
      cutoff = when;
    }
  }
  return best;
}

/** Death handler shared by every kind (original `nj`, bundle 74376). */
export function killCredit(sim: Sim, target: Unit, attacker: Unit | null): void {
  if (!target.alive) return;
  target.alive = false;
  target.hp = 0;
  const rt = target.rt;
  rt.windupLeft = 0;
  rt.windupTarget = -1;
  if (rt.dash) interruptDash(sim, target, "interrupted");
  clearBuffs(sim, target);
  stopMove(target);
  rt.act = null;
  rt.lockUntil = 0;
  target.targetId = -1;
  target.anim = "dead";
  target.animStart = sim.state.time;
  target.animDur = 1.5;
  const killerHero = target.kind === "hero" ? fallbackKiller(sim, target, attacker) : null;
  const killerId = killerHero ? killerHero.id : attacker ? attacker.id : -1;
  sim.emit({
    type: "death",
    unitId: target.id,
    kind: target.kind,
    team: target.team,
    killerId,
    pos: { x: target.pos.x, y: target.pos.y },
  });
  switch (target.kind) {
    case "hero":
      heroKill(sim, target, killerHero, attacker);
      break;
    case "minion":
      minionDeath(sim, target, attacker);
      break;
    case "monster":
      monsterDeath(sim, target, attacker);
      break;
    case "tower":
      towerDestroyed(sim, target, attacker);
      break;
    case "core":
      coreDestroyed(sim, target);
      break;
  }
}

export function revealOnAttack(sim: Sim, unit: Unit): void {
  unit.rt.revealUntil = sim.state.time + 1.5;
}

/** Center-to-center range check including the target radius (original `yy`). */
export function inAttackRange(attacker: Unit, target: Unit, extra = 0): boolean {
  const reach = attacker.stats.attackRange + target.radius + extra;
  const dx = attacker.pos.x - target.pos.x;
  const dy = attacker.pos.y - target.pos.y;
  return dx * dx + dy * dy <= reach * reach;
}

export function canStartAttack(sim: Sim, unit: Unit): boolean {
  const rt = unit.rt;
  const now = sim.state.time;
  return unit.alive && !rt.stunned && rt.dash === null && rt.windupLeft <= 0 && rt.atkCd <= 0 && now >= rt.lockUntil && now >= rt.disarmUntil;
}

/** Begin a basic attack: set cooldown + windup, face target, act anim (original `ij`). */
export function startAttack(sim: Sim, unit: Unit, target: Unit): void {
  const rt = unit.rt;
  const cooldown = 1 / Math.max(0.1, unit.stats.attackSpeed);
  const windup = Math.min(cooldown, WINDUP_CAP);
  rt.atkCd = cooldown;
  rt.windupLeft = windup * rt.atk.windup;
  rt.windupTarget = target.id;
  unit.targetId = target.id;
  face(unit, target.pos.x, target.pos.y);
  setAct(sim, unit, "attack", windup, true);
  sim.emit({ type: "attack", unitId: unit.id, targetId: target.id });
  if (unit.kind === "hero") {
    if (hasBuff(unit, "recall")) removeBuffsById(sim, unit, "recall");
    // No onBasicAttackStart hooks yet.
  }
}

/** Advance attack cooldown and windup; fire melee damage or spawn the homing
 * projectile at windup end (original `$m`, bundle 74453). */
export function tickAttackProgress(sim: Sim, unit: Unit, dt: number): void {
  const rt = unit.rt;
  if (rt.atkCd > 0) rt.atkCd -= dt;
  if (rt.windupLeft <= 0) return;
  const target = sim.byId.get(rt.windupTarget);
  if (rt.stunned || !target || !canTarget(unit, target) || !inAttackRange(unit, target, WINDUP_DRIFT_RANGE)) {
    cancelWindup(unit);
    return;
  }
  rt.windupLeft -= dt;
  if (rt.windupLeft > 1e-9) return;
  rt.windupLeft = 0;
  rt.windupTarget = -1;
  revealOnAttack(sim, unit);
  const atk = rt.atk;
  if (atk.visual) {
    const proj = spawnHomingProjectile(sim, {
      visual: atk.visual,
      owner: unit,
      from: unit.pos,
      target,
      speed: atk.projSpeed,
      onHit: basicProjectileHit,
    });
    proj.basic = true;
    proj.ad = unit.stats.ad;
    proj.dtype = atk.dtype;
    proj.vsStructure = atk.vsStructure;
    proj.vsMinion = atk.vsMinion;
  } else {
    basicAttackLand(sim, unit, target, unit.stats.ad, atk.dtype, atk.vsStructure, atk.vsMinion);
  }
}

/** Homing basic-attack projectile impact (original `aj`). */
export function basicProjectileHit(sim: Sim, proj: Projectile, target: Unit): boolean {
  const owner = sim.byId.get(proj.ownerId) ?? null;
  basicAttackLand(sim, owner, target, proj.ad, proj.dtype, proj.vsStructure, proj.vsMinion);
  return false;
}

const attackMods: AttackMods = {
  mult: 1,
  bonus: 0,
  bonusPhysical: 0,
  bonusMagic: 0,
  bonusTrue: 0,
  forceCrit: false,
  noCrit: false,
};

/** Hero basic-attack damage: crit roll + damage pipeline (original `rj`). */
export function heroBasicAttackDamage(sim: Sim, attacker: Unit, target: Unit): void {
  attackMods.mult = 1;
  attackMods.bonus = 0;
  attackMods.bonusPhysical = 0;
  attackMods.bonusMagic = 0;
  attackMods.bonusTrue = 0;
  attackMods.forceCrit = false;
  attackMods.noCrit = false;
  const hooks = attacker.h!.hooks;
  for (const hook of hooks) hook.modifyBasicAttack && hook.modifyBasicAttack(sim, attacker, target, attackMods);
  const stats = attacker.stats;
  const structure = isStructure(target);
  const crit = !attackMods.noCrit && !structure && (attackMods.forceCrit || (stats.critChance > 0 && sim.rng.next() < stats.critChance));
  const amount = stats.ad * attackMods.mult * (crit ? stats.critDamage : 1) + attackMods.bonus;
  const dtype = attacker.rt.atk.dtype;
  fx(sim, crit ? "hit_crit" : dtype === "magic" ? "hit_magic" : "hit_physical", target.pos, attacker.team, {
    unitId: attacker.id,
    targetId: target.id,
  });
  const dealt = dealDamage(sim, attacker, target, amount, dtype, "basic", null, crit);
  if (attackMods.bonusPhysical > 0) dealDamage(sim, attacker, target, attackMods.bonusPhysical, "physical", "proc");
  if (attackMods.bonusMagic > 0) dealDamage(sim, attacker, target, attackMods.bonusMagic, "magic", "proc");
  if (attackMods.bonusTrue > 0) dealDamage(sim, attacker, target, attackMods.bonusTrue, "true", "proc");
  if (!structure && target.alive && hasBuff(attacker, "ember_might")) {
    const burn: BuffParams = {
      sourceId: attacker.id,
      duration: EMBER_BURN_DURATION,
      merge: "replace",
      key: "ember",
      value: jungleConfig.emberBurnBase + jungleConfig.emberBurnPerLevel * attacker.level!,
      tickInterval: EMBER_TICK,
      onTick: emberBurnTick,
    };
    addBuff(sim, target, "burn", burn);
    addBuff(sim, target, "slow", {
      sourceId: attacker.id,
      duration: EMBER_SLOW_DURATION,
      value: jungleConfig.emberSlow,
      key: "ember",
    });
  }
  for (const hook of hooks) hook.onBasicAttackHit && hook.onBasicAttackHit(sim, attacker, target, dealt, crit);
}

function emberBurnTick(sim: Sim, target: Unit, buff: Buff): void {
  dealDamage(sim, sim.byId.get(buff.sourceId) ?? null, target, buff.value, "true", "dot");
}

/** Non-hero basic-attack landing: structure/minion multipliers then the pipeline
 * (original `sS`, bundle 74535). Hero attackers route to `rj`. */
export function basicAttackLand(sim: Sim, attacker: Unit | null, target: Unit, ad: number, dtype: "physical" | "magic" | "true", vsStructure: number, vsMinion: number): void {
  if (!target.alive) return;
  if (attacker && attacker.kind === "hero") {
    heroBasicAttackDamage(sim, attacker, target);
    return;
  }
  let amount = ad;
  if (isStructure(target)) amount *= vsStructure;
  let fxKey = dtype === "magic" ? "hit_magic" : "hit_physical";
  if (attacker && isStructure(attacker)) {
    fxKey = "hit_tower";
    if (target.kind === "minion") amount *= towerRules.minionMult;
    else if (target.kind === "hero") {
      const key = `t${attacker.id}`;
      const existing = target.buffs.find((b) => b.id === "tower_focus" && b.key === key);
      amount *= 1 + Math.min(towerRules.rampMax, towerRules.rampPerHit * (existing ? existing.stacks : 0));
      addBuff(sim, target, "tower_focus", {
        sourceId: attacker.id,
        duration: TOWER_FOCUS_DURATION,
        key,
        stacks: 1,
        maxStacks: Math.max(1, Math.round(towerRules.rampMax / towerRules.rampPerHit)),
      });
    }
  } else if (target.kind === "minion") {
    amount *= vsMinion;
  }
  fx(sim, fxKey, target.pos, attacker ? attacker.team : 2, { targetId: target.id });
  dealDamage(sim, attacker, target, amount, dtype, "basic");
}

/** Try to attack a target; chase when allowed (original `Gm`). */
export function tryAttack(sim: Sim, attacker: Unit, target: Unit, dt: number, chase: boolean): boolean {
  const rt = attacker.rt;
  if (rt.windupLeft > 0) return true;
  if (inAttackRange(attacker, target)) {
    if (canStartAttack(sim, attacker)) startAttack(sim, attacker, target);
    else if (sim.state.time >= rt.lockUntil && !rt.stunned) face(attacker, target.pos.x, target.pos.y);
    return true;
  }
  if (chase && !rt.rooted && !rt.stunned && rt.dash === null && sim.state.time >= rt.lockUntil) chaseMove(sim, attacker, target.pos.x, target.pos.y, dt);
  return false;
}
