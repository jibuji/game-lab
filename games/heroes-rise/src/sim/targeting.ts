import { core, jungleConfig } from "../data/index";
import type { LaneName } from "./types";
import { startBreath, tickBreath } from "./areas";
import { hasBuff, removeBuffsById } from "./buffs";
import { inAttackRange, tickAttackProgress, tryAttack } from "./combat";
import { canTarget } from "./entities";
import { cancelWindup, chaseMove, directMove, stopMove, tickDash } from "./movement";
import type { Sim, Unit } from "./types";

const MINION_QUERY = 8;
const HERO_DAMAGE_WINDOW = 2;
const MINION_THINK = 0.25;
const LANE_LOOKAHEAD = 3;
const OFF_LANE_HERO_IGNORE = 9;
const KEEP_TARGET_RANGE = MINION_QUERY + 3;
const HERO_TARGET_QUERY = 7;
const HERO_MONSTER_PAD = 2.5;
const HERO_IN_RANGE_SLACK = 0.75;
const TOWER_THINK = 0.1;
const TOWER_QUERY = 10;
const CAMP_RETURN_REGEN = 0.25;
const CAMP_IDLE_REGEN = 0.05;
const CAMP_LEASH_SLACK = 3;
const CAMP_RETALIATION_WINDOW = 2.5;
const EXECUTABLE_ESTIMATE_NUM = 600;
const CAMP_LEASH = 9;
const BREATH_START_RANGE = 7.5 - 1;

const minionScan: Unit[] = [];
const towerScan: Unit[] = [];
const heroScan: Unit[] = [];

function estimateExecutable(attacker: Unit, target: Unit): boolean {
  return target.hp <= (attacker.stats.ad * EXECUTABLE_ESTIMATE_NUM) / (EXECUTABLE_ESTIMATE_NUM + target.stats.armor);
}

/** Hero auto-attack priority class (original `B3`): heroes 0, low minions 1,
 * structures 2, full minions 3, monsters 4. */
export function heroTargetPriority(attacker: Unit, target: Unit): number {
  switch (target.kind) {
    case "hero":
      return 0;
    case "minion":
      return estimateExecutable(attacker, target) || target.hp < target.stats.maxHp * 0.35 ? 1 : 3;
    case "monster":
      return 4;
    default:
      return 2;
  }
}

/** Hero auto-target search (original `dS`): best in-range target by priority,
 * else the nearest unit within range+pad. */
export function findHeroTarget(sim: Sim, hero: Unit, pad: number): Unit | null {
  const range = hero.stats.attackRange;
  const count = sim.grid.query(hero.pos.x, hero.pos.y, range + pad, heroScan);
  let inRange: Unit | null = null;
  let bestPri = Infinity;
  let bestTie = Infinity;
  let near: Unit | null = null;
  let nearDist = Infinity;
  for (let i = 0; i < count; i++) {
    const u = heroScan[i];
    if (!canTarget(hero, u)) continue;
    const dist = Math.hypot(u.pos.x - hero.pos.x, u.pos.y - hero.pos.y) - u.radius;
    if (dist <= range + HERO_IN_RANGE_SLACK) {
      const pri = heroTargetPriority(hero, u);
      let tie: number;
      if (u.kind === "hero") tie = u.hp / u.stats.maxHp;
      else if (u.kind === "minion") tie = estimateExecutable(hero, u) ? u.hp - 1e6 : u.hp;
      else if (u.kind === "monster") tie = u.hp;
      else tie = dist;
      if (pri < bestPri || (pri === bestPri && tie < bestTie)) {
        inRange = u;
        bestPri = pri;
        bestTie = tie;
      }
    } else if (dist <= range + pad && dist < nearDist) {
      if (u.kind === "monster" && dist > range + HERO_MONSTER_PAD) continue;
      nearDist = dist;
      near = u;
    }
  }
  return inRange ?? near;
}

function cancelRecall(sim: Sim, hero: Unit): void {
  if (hasBuff(hero, "recall")) removeBuffsById(sim, hero, "recall");
}

function rejectCommand(sim: Sim, hero: Unit, reason: string): void {
  if (hero.isPlayer) sim.emit({ type: "reject", unitId: hero.id, reason });
}

/** Player/bot attack command (original `Mj`, bundle 74887). */
export function attackCommand(sim: Sim, hero: Unit, targetId: number | undefined): void {
  const h = hero.h!;
  cancelRecall(sim, hero);
  let target: Unit | null = null;
  let explicit = false;
  if (targetId !== undefined && targetId >= 0) {
    const u = sim.byId.get(targetId);
    if (!u || !canTarget(hero, u)) {
      rejectCommand(sim, hero, "no_target");
      return;
    }
    target = u;
    explicit = true;
  } else {
    const best = findHeroTarget(sim, hero, HERO_TARGET_QUERY);
    if (!best) return;
    const current = h.atkOrder ? sim.byId.get(h.atkTargetId) : undefined;
    if (current && canTarget(hero, current) && (hero.rt.windupLeft > 0 || (inAttackRange(hero, current, HERO_IN_RANGE_SLACK) && heroTargetPriority(hero, current) <= heroTargetPriority(hero, best)))) return;
    target = best;
  }
  if (h.atkTargetId !== target.id) cancelWindup(hero);
  h.atkOrder = true;
  h.atkTargetId = target.id;
  h.atkExplicit = explicit;
  hero.targetId = target.id;
  stopMove(hero);
}

/** Per-tick hero attack-order execution (original `kj`, bundle 74909). */
export function heroAttackTick(sim: Sim, hero: Unit, dt: number): void {
  const h = hero.h!;
  let target = sim.byId.get(h.atkTargetId);
  if (!target || !canTarget(hero, target)) {
    if (hero.rt.windupLeft > 0) return;
    const best = findHeroTarget(sim, hero, HERO_MONSTER_PAD);
    if (!best) {
      h.atkOrder = false;
      hero.targetId = -1;
      return;
    }
    h.atkTargetId = best.id;
    h.atkExplicit = false;
    target = best;
  }
  hero.targetId = target.id;
  tryAttack(sim, hero, target, dt, true);
}

// --- minion lane AI ----------------------------------------------------------

const lanePoint = { x: 0, y: 0 };

/** Minion lane logic + targeting (original `pS`, bundle 75339). */
export function minionThink(sim: Sim, minion: Unit): void {
  const m = minion.m!;
  const lane = sim.lanes[minion.lane! as LaneName];
  const prog = lane.project(minion.pos.x, minion.pos.y);
  const lateral = lane.lateral;
  m.offLane = lateral > 4;
  const farOff = lateral > OFF_LANE_HERO_IGNORE;
  const current = minion.targetId >= 0 ? sim.byId.get(minion.targetId) : undefined;
  let keep = false;
  if (current && canTarget(minion, current)) {
    const dx = current.pos.x - minion.pos.x;
    const dy = current.pos.y - minion.pos.y;
    keep = dx * dx + dy * dy <= KEEP_TARGET_RANGE * KEEP_TARGET_RANGE && !(farOff && current.kind === "hero");
  }
  const heroWindow = sim.state.time - HERO_DAMAGE_WINDOW;
  let heroAttacker: Unit | null = null;
  let attackerDist = Infinity;
  let nearMinion: Unit | null = null;
  let minionDist = Infinity;
  let nearHero: Unit | null = null;
  let heroDist = Infinity;
  let nearStructure: Unit | null = null;
  let structureDist = Infinity;
  const count = sim.grid.query(minion.pos.x, minion.pos.y, MINION_QUERY, minionScan);
  for (let i = 0; i < count; i++) {
    const u = minionScan[i];
    if (u.kind === "monster" || !canTarget(minion, u)) continue;
    const dist = Math.hypot(u.pos.x - minion.pos.x, u.pos.y - minion.pos.y) - u.radius;
    if (dist > MINION_QUERY) continue;
    if (u.rt.hitHeroTime >= heroWindow && dist < attackerDist && !(farOff && u.kind === "hero")) {
      heroAttacker = u;
      attackerDist = dist;
    }
    if (u.kind === "minion") {
      if (dist < minionDist) {
        nearMinion = u;
        minionDist = dist;
      }
    } else if (u.kind === "hero") {
      if (dist < heroDist && !farOff) {
        nearHero = u;
        heroDist = dist;
      }
    } else if (dist < structureDist) {
      nearStructure = u;
      structureDist = dist;
    }
  }
  let target: Unit | null;
  if (heroAttacker) {
    target = m.helping && keep && current ? current : heroAttacker;
    m.helping = true;
  } else {
    target = keep && current && !m.helping ? current : nearMinion ?? nearHero ?? nearStructure;
    m.helping = false;
  }
  minion.targetId = target ? target.id : -1;
  if (target) return;
  const enemyCore = sim.cores[minion.team === 0 ? 1 : 0];
  if (m.dir > 0 ? prog >= lane.total - 1 : prog <= 1) {
    m.goalX = enemyCore.pos.x;
    m.goalY = enemyCore.pos.y;
  } else {
    lane.pointAt(prog + m.dir * LANE_LOOKAHEAD, lanePoint);
    m.goalX = lanePoint.x - lane.ty * m.offset;
    m.goalY = lanePoint.y + lane.tx * m.offset;
  }
}

/** Minion per-tick update (original `Uj`, bundle 75377). */
export function minionUpdate(sim: Sim, minion: Unit, dt: number): void {
  const rt = minion.rt;
  const now = sim.state.time;
  tickAttackProgress(sim, minion, dt);
  if (rt.dash) {
    tickDash(sim, minion, dt);
    return;
  }
  if (rt.stunned) return;
  if (now >= rt.thinkAt) {
    rt.thinkAt = now + MINION_THINK;
    minionThink(sim, minion);
  }
  if (minion.targetId >= 0) {
    const target = sim.byId.get(minion.targetId);
    if (target && canTarget(minion, target)) {
      tryAttack(sim, minion, target, dt, true);
      return;
    }
    minion.targetId = -1;
    rt.thinkAt = now;
  }
  if (rt.windupLeft > 0 || rt.rooted) return;
  if (minion.m!.offLane) chaseMove(sim, minion, minion.m!.goalX, minion.m!.goalY, dt);
  else directMove(sim, minion, minion.m!.goalX, minion.m!.goalY, dt);
}

// --- tower / core ------------------------------------------------------------

/** Tower target selection (original `WW`, bundle 74162). */
export function towerThink(sim: Sim, tower: Unit): void {
  const range = tower.stats.attackRange;
  const heroWindow = sim.state.time - HERO_DAMAGE_WINDOW;
  let hasMinion = false;
  let heroAttacker: Unit | null = null;
  let attackerDist = Infinity;
  let nearestHero: Unit | null = null;
  let heroDist = Infinity;
  let nearMinion: Unit | null = null;
  let minionScore = Infinity;
  const count = sim.grid.query(tower.pos.x, tower.pos.y, Math.max(range, TOWER_QUERY), towerScan);
  for (let i = 0; i < count; i++) {
    const u = towerScan[i];
    if (!u.alive || u.team === tower.team || u.team === 2) continue;
    const dist = Math.hypot(u.pos.x - tower.pos.x, u.pos.y - tower.pos.y);
    if (u.kind === "minion" && dist <= TOWER_QUERY) hasMinion = true;
    if (dist - u.radius > range || !canTarget(tower, u)) continue;
    if (u.kind === "hero") {
      if (u.rt.hitHeroTime >= heroWindow && dist < attackerDist) {
        heroAttacker = u;
        attackerDist = dist;
      }
      if (dist < heroDist) {
        nearestHero = u;
        heroDist = dist;
      }
    } else if (u.kind === "minion") {
      const score = dist + (u.minionType === "siege" || u.minionType === "super" ? 0 : 1e3);
      if (score < minionScore) {
        nearMinion = u;
        minionScore = score;
      }
    }
  }
  tower.rt.backdoor = !hasMinion;
  const current = tower.targetId >= 0 ? sim.byId.get(tower.targetId) : undefined;
  const currentValid = !!current && canTarget(tower, current) && Math.hypot(current.pos.x - tower.pos.x, current.pos.y - tower.pos.y) - current.radius <= range;
  if (heroAttacker && !(currentValid && current && current.kind === "hero" && current.rt.hitHeroTime >= heroWindow)) {
    tower.targetId = heroAttacker.id;
  } else if (!currentValid) {
    const fallback = nearMinion ?? nearestHero;
    tower.targetId = fallback ? fallback.id : -1;
  }
}

/** Tower / core per-tick update (original `jW`, bundle 74195). */
export function structureUpdate(sim: Sim, structure: Unit, dt: number): void {
  const rt = structure.rt;
  const now = sim.state.time;
  tickAttackProgress(sim, structure, dt);
  if (now >= rt.thinkAt) {
    rt.thinkAt = now + TOWER_THINK;
    towerThink(sim, structure);
  }
  if (structure.targetId >= 0) {
    const target = sim.byId.get(structure.targetId);
    if (target && canTarget(structure, target)) tryAttack(sim, structure, target, dt, false);
    else structure.targetId = -1;
  }
  if (structure.kind === "core" && structure.hp < structure.stats.maxHp && now - structure.lastHitTime >= core.regenDelay) {
    structure.hp = Math.min(structure.stats.maxHp, structure.hp + core.regen * dt);
  }
}

// --- monster leash -----------------------------------------------------------

/** Monster per-tick update: leash, return home, regen, drake breath (original `zW`, bundle 73835). */
export function monsterUpdate(sim: Sim, monster: Unit, dt: number): void {
  const rt = monster.rt;
  const mon = monster.mon!;
  const stats = monster.stats;
  tickAttackProgress(sim, monster, dt);
  if (mon.breath && tickBreath(sim, monster, dt)) return;
  if (rt.dash) {
    tickDash(sim, monster, dt);
    return;
  }
  if (rt.stunned) return;
  const campDef = mon.camp.def;
  if (mon.state !== 1) mon.specialAt = -1;
  else if (mon.specialAt < 0 && monster.monsterType === "abyss_drake") mon.specialAt = sim.state.time + jungleConfig.breathFirst;
  if (mon.state === 1) {
    const target = sim.byId.get(monster.targetId);
    const leash = CAMP_LEASH;
    const dx = monster.pos.x - campDef.pos.x;
    const dy = monster.pos.y - campDef.pos.y;
    let valid = !!target && canTarget(monster, target) && dx * dx + dy * dy <= leash * leash;
    if (valid && target) {
      const tx = target.pos.x - campDef.pos.x;
      const ty = target.pos.y - campDef.pos.y;
      const reach = leash + CAMP_LEASH_SLACK;
      valid = tx * tx + ty * ty <= reach * reach;
    }
    if (valid && target) {
      if (mon.specialAt >= 0 && sim.state.time >= mon.specialAt && rt.windupLeft <= 0) {
        const bx = target.pos.x - monster.pos.x;
        const by = target.pos.y - monster.pos.y;
        if (bx * bx + by * by <= BREATH_START_RANGE * BREATH_START_RANGE) {
          startBreath(sim, monster, target);
          return;
        }
      }
      tryAttack(sim, monster, target, dt, true);
      return;
    }
    if (dx * dx + dy * dy <= leash * leash) {
      const lastAttacker = sim.byId.get(rt.lastAttackerId);
      if (lastAttacker && lastAttacker !== target && lastAttacker.team !== 2 && canTarget(monster, lastAttacker) && sim.state.time - monster.lastHitTime < CAMP_RETALIATION_WINDOW) {
        const ax = lastAttacker.pos.x - campDef.pos.x;
        const ay = lastAttacker.pos.y - campDef.pos.y;
        if (ax * ax + ay * ay <= leash * leash) {
          cancelWindup(monster);
          monster.targetId = lastAttacker.id;
          return;
        }
      }
    }
    cancelWindup(monster);
    mon.state = 2;
    monster.targetId = -1;
  }
  const hx = mon.home.x - monster.pos.x;
  const hy = mon.home.y - monster.pos.y;
  const home2 = hx * hx + hy * hy;
  if (mon.state === 2) {
    if (monster.hp < stats.maxHp) monster.hp = Math.min(stats.maxHp, monster.hp + stats.maxHp * CAMP_RETURN_REGEN * dt);
    if (home2 > 0.3 * 0.3) {
      if (!rt.rooted) chaseMove(sim, monster, mon.home.x, mon.home.y, dt);
    } else {
      mon.state = 0;
      monster.facing = Math.atan2(-mon.home.y, -mon.home.x);
    }
    return;
  }
  if (monster.hp < stats.maxHp) monster.hp = Math.min(stats.maxHp, monster.hp + stats.maxHp * CAMP_IDLE_REGEN * dt);
  if (home2 > 0.6 * 0.6 && !rt.rooted) directMove(sim, monster, mon.home.x, mon.home.y, dt);
}
