import { economy, jungleConfig, minions, monsters, towers } from "../data/index";
import { addBuff, aggregateStats } from "./buffs";
import { heroFacing, respawnTime, skillLevels, xpToNext } from "./entities";
import { fx } from "./events";
import { stopMove } from "./movement";
import { stopBreath } from "./areas";
import { recomputeInvulnerability } from "./lifecycle";
import type { LaneName, Sim, Unit } from "./types";

const LEVEL_CAP = 15;
const LEVELUP_MISSING_PCT = 0.2;
const DEATH_STREAK_PENALTY = 40;
const RESPAWN_GUARD_DURATION = 2;
const SKILL_SLOTS = ["s1", "s2", "ult"] as const;

export type GoldReason = "kill" | "assist" | "lasthit" | "passive" | "monster" | "tower";

/** Credit gold to a hero (original `D0`, bundle 73536). */
export function creditGold(sim: Sim, hero: Unit, amount: number, reason: GoldReason, pos: { x: number; y: number }, quiet = false): void {
  const rounded = Math.round(amount);
  if (rounded <= 0) return;
  hero.gold! += rounded;
  hero.goldEarned! += rounded;
  sim.state.teams[hero.team].gold += rounded;
  if (!quiet) {
    sim.emit({ type: "gold", unitId: hero.id, amount: rounded, pos: { x: pos.x, y: pos.y }, reason });
  }
}

function xpShareFor(count: number): number {
  return economy.xpShare[Math.min(count, economy.xpShare.length) - 1];
}

/** Add xp, looping level-ups (original `nm`, bundle 73572). */
export function addXp(sim: Sim, hero: Unit, amount: number): void {
  if (hero.level! >= LEVEL_CAP || !(amount > 0)) return;
  hero.xp! += amount;
  for (; hero.level! < LEVEL_CAP && hero.xp! >= hero.xpToNext!;) {
    hero.xp! -= hero.xpToNext!;
    levelUp(sim, hero);
  }
  if (hero.level! >= LEVEL_CAP) {
    hero.xp = 0;
    hero.xpToNext = 0;
  }
}

/** Level-up: stats, +20% missing hp/mana, skill re-derivation (original `bW`). */
export function levelUp(sim: Sim, hero: Unit): void {
  hero.level!++;
  hero.xpToNext = xpToNext(hero.level!);
  aggregateStats(sim, hero);
  if (hero.alive) {
    hero.hp += (hero.stats.maxHp - hero.hp) * LEVELUP_MISSING_PCT;
    hero.mana += (hero.stats.maxMana - hero.mana) * LEVELUP_MISSING_PCT;
  }
  rederiveSkillLevels(hero);
  sim.emit({ type: "levelUp", unitId: hero.id, level: hero.level });
  fx(sim, "level_up", hero.pos, hero.team, { unitId: hero.id });
}

/** Skill levels/costs per hero level (original `vW`). */
export function rederiveSkillLevels(hero: Unit): void {
  const levels = skillLevels(hero.level!);
  const def = hero.h!.def;
  for (const slot of SKILL_SLOTS) {
    const skill = hero.skills![slot];
    const skillDef = def.skills[slot];
    skill.level = levels[slot];
    const idx = Math.max(0, skill.level - 1);
    skill.cost = skillDef.manaCost[idx];
    if (skill.cd <= 0) skill.cdMax = skillDef.cooldown[idx];
  }
}

/** Hero kill bounty, assists, xp, announcements (original `wW`, bundle 73592). */
export function heroKill(sim: Sim, victim: Unit, killerHero: Unit | null, rawAttacker: Unit | null): void {
  const now = sim.state.time;
  const victimStreak = victim.streak!;
  victim.deaths!++;
  victim.streak = 0;
  victim.respawnIn = respawnTime(victim.level!, now);
  victim.h!.atkOrder = false;
  victim.h!.pendingCast = null;
  const assists: Unit[] = [];
  for (const [id, when] of victim.h!.damagers) {
    if (now - when > economy.assistWindow) continue;
    const u = sim.byId.get(id);
    if (u && u.kind === "hero" && u !== killerHero && u.team !== victim.team) assists.push(u);
  }
  victim.h!.damagers.clear();
  let bounty = 0;
  let firstBlood = false;
  let shutdown = false;
  let multiKill = 0;
  let killStreak = 0;
  if (killerHero) {
    bounty = economy.killGold + economy.killGoldPerStreak * victimStreak - DEATH_STREAK_PENALTY * victim.h!.deathStreak;
    bounty = Math.max(economy.killGoldMin, Math.min(economy.killGoldMax, bounty));
    if (!sim.firstBlood) {
      sim.firstBlood = true;
      firstBlood = true;
      bounty += economy.firstBloodBonus;
    }
    shutdown = victimStreak >= 3;
    const kh = killerHero.h!;
    killerHero.kills!++;
    killerHero.streak!++;
    killStreak = killerHero.streak!;
    kh.multiKill = now - kh.lastKillTime <= economy.multiKillWindow ? Math.min(5, kh.multiKill + 1) : 1;
    kh.lastKillTime = now;
    kh.deathStreak = 0;
    multiKill = kh.multiKill;
    sim.state.teams[killerHero.team].kills++;
    creditGold(sim, killerHero, bounty, "kill", victim.pos);
    if (assists.length > 0) {
      const share = (bounty * economy.assistRatio) / assists.length;
      for (const a of assists) {
        a.assists!++;
        a.h!.deathStreak = 0;
        creditGold(sim, a, share, "assist", victim.pos);
      }
    }
  }
  victim.h!.deathStreak++;
  const shareRadius2 = economy.shareRadius * economy.shareRadius;
  const xpSharers: Unit[] = [];
  if (killerHero) xpSharers.push(killerHero);
  for (const a of assists) xpSharers.push(a);
  for (const hero of sim.heroes) {
    if (hero.team === victim.team || !hero.alive || xpSharers.indexOf(hero) >= 0) continue;
    const dx = hero.pos.x - victim.pos.x;
    const dy = hero.pos.y - victim.pos.y;
    if (dx * dx + dy * dy <= shareRadius2) xpSharers.push(hero);
  }
  if (xpSharers.length > 0) {
    const xp = (economy.killXp + economy.killXpPerLevel * victim.level!) * xpShareFor(xpSharers.length);
    for (const hero of xpSharers) addXp(sim, hero, xp);
  }
  sim.emit({
    type: "heroKill",
    victimId: victim.id,
    killerId: killerHero ? killerHero.id : rawAttacker ? rawAttacker.id : -1,
    assistIds: assists.map((a) => a.id),
    multiKill,
    streak: killStreak,
    firstBlood,
    shutdown,
    bounty,
  });
  for (const hook of victim.h!.hooks) hook.onDeath && hook.onDeath(sim, victim, killerHero ?? rawAttacker);
  if (killerHero) {
    for (const hook of killerHero.h!.hooks) {
      hook.onKill && hook.onKill(sim, killerHero, victim);
      hook.onTakedown && hook.onTakedown(sim, killerHero, victim, true);
    }
  }
  for (const a of assists) {
    for (const hook of a.h!.hooks) hook.onTakedown && hook.onTakedown(sim, a, victim, false);
  }
  const enemyTeam = victim.team === 0 ? 1 : 0;
  if (killerHero) {
    let announce: string | null = null;
    if (firstBlood) announce = "first_blood";
    else if (multiKill >= 5) announce = "penta_kill";
    else if (multiKill === 4) announce = "quadra_kill";
    else if (multiKill === 3) announce = "triple_kill";
    else if (multiKill === 2) announce = "double_kill";
    else if (shutdown) announce = "shutdown";
    else if (killStreak >= 7) announce = "legendary";
    else if (killStreak === 5) announce = "unstoppable";
    else if (killStreak === 3) announce = "killing_spree";
    if (announce) {
      sim.emit({ type: "announce", key: announce, team: killerHero.team, unitId: killerHero.id, victimId: victim.id });
    }
  }
  let anyAlive = false;
  for (const hero of sim.heroes) if (hero.team === victim.team && hero.alive) anyAlive = true;
  if (!anyAlive) sim.emit({ type: "announce", key: "ace", team: enemyTeam, unitId: killerHero ? killerHero.id : undefined });
}

/** Minion death gold/xp distribution (original `MW`, bundle 73670). */
export function minionDeath(sim: Sim, minion: Unit, rawAttacker: Unit | null): void {
  const def = minions[minion.minionType!];
  const killer = rawAttacker && rawAttacker.kind === "hero" && rawAttacker.team !== minion.team ? rawAttacker : null;
  if (killer) {
    killer.cs!++;
    creditGold(sim, killer, def.gold, "lasthit", minion.pos);
    fx(sim, "gold_gain", minion.pos, killer.team, { unitId: killer.id, value: def.gold });
    for (const hook of killer.h!.hooks) hook.onKill && hook.onKill(sim, killer, minion);
  }
  const shareRadius2 = economy.shareRadius * economy.shareRadius;
  const sharers: Unit[] = [];
  if (killer) sharers.push(killer);
  for (const hero of sim.heroes) {
    if (hero.team === minion.team || !hero.alive || hero === killer) continue;
    const dx = hero.pos.x - minion.pos.x;
    const dy = hero.pos.y - minion.pos.y;
    if (dx * dx + dy * dy > shareRadius2) continue;
    sharers.push(hero);
    creditGold(sim, hero, def.gold * economy.proximityGoldRatio, "passive", minion.pos);
  }
  if (sharers.length > 0) {
    const xp = def.xp * xpShareFor(sharers.length);
    for (const hero of sharers) addXp(sim, hero, xp);
  }
}

/** Monster death: camp respawn, killer gold, xp share, buff rewards (original `NW`, bundle 73894). */
export function monsterDeath(sim: Sim, monster: Unit, rawAttacker: Unit | null): void {
  const def = monsters[monster.monsterType!];
  const camp = monster.mon!.camp;
  const idx = camp.members.indexOf(monster);
  if (idx >= 0) camp.members.splice(idx, 1);
  if (camp.members.length === 0) camp.respawnAt = sim.state.time + camp.def.respawn;
  stopBreath(sim, monster);
  fx(sim, "monster_slain", monster.pos, 2, { unitId: monster.id });
  let killer: Unit | null = null;
  if (rawAttacker && rawAttacker.kind === "hero") killer = rawAttacker;
  else {
    const last = sim.byId.get(monster.rt.lastAttackerId);
    if (last && last.kind === "hero") killer = last;
  }
  if (!killer) return;
  killer.cs!++;
  creditGold(sim, killer, def.gold, "monster", monster.pos);
  const shareRadius2 = economy.shareRadius * economy.shareRadius;
  const sharers: Unit[] = [killer];
  for (const hero of sim.heroes) {
    if (hero === killer || hero.team !== killer.team || !hero.alive) continue;
    const dx = hero.pos.x - monster.pos.x;
    const dy = hero.pos.y - monster.pos.y;
    if (dx * dx + dy * dy <= shareRadius2) sharers.push(hero);
  }
  const share = xpShareFor(sharers.length);
  for (const hero of sharers) addXp(sim, hero, def.xp * share);
  for (const hook of killer.h!.hooks) hook.onKill && hook.onKill(sim, killer, monster);
  switch (monster.monsterType) {
    case "frost_golem":
      if (killer.alive) {
        addBuff(sim, killer, "frost_insight", { duration: jungleConfig.buffDuration, key: "camp", merge: "replace" });
        fx(sim, "buff_gain", killer.pos, killer.team, { unitId: killer.id });
      }
      break;
    case "ember_golem":
      if (killer.alive) {
        addBuff(sim, killer, "ember_might", { duration: jungleConfig.buffDuration, key: "camp", merge: "replace" });
        fx(sim, "buff_gain", killer.pos, killer.team, { unitId: killer.id });
      }
      break;
    case "abyss_drake":
      for (const hero of sim.heroes) {
        if (hero.team !== killer.team) continue;
        creditGold(sim, hero, jungleConfig.drakeTeamGold, "monster", hero.pos);
        addXp(sim, hero, jungleConfig.drakeTeamXp);
      }
      sim.emit({ type: "epicSlain", monsterType: monster.monsterType, team: killer.team, pos: { x: monster.pos.x, y: monster.pos.y } });
      sim.emit({ type: "announce", key: "epic_slain", team: killer.team, unitId: killer.id });
      break;
    case "star_colossus":
      for (const hero of sim.heroes) if (hero.team === killer.team) creditGold(sim, hero, jungleConfig.colossusTeamGold, "monster", hero.pos);
      sim.state.teams[killer.team].blessingLeft = jungleConfig.blessingDuration;
      for (const u of sim.units) if (u.kind === "minion" && u.team === killer.team && u.alive) aggregateStats(sim, u);
      sim.emit({ type: "epicSlain", monsterType: monster.monsterType, team: killer.team, pos: { x: monster.pos.x, y: monster.pos.y } });
      sim.emit({ type: "announce", key: "epic_slain", team: killer.team, unitId: killer.id });
      break;
  }
}

/** Tower destruction: gold, events, invulnerability recompute (original `qW`, bundle 74205). */
export function towerDestroyed(sim: Sim, tower: Unit, rawAttacker: Unit | null): void {
  const enemyTeam = tower.team === 0 ? 1 : 0;
  const tier = tower.tier!;
  sim.towers[tower.team][tower.lane! as LaneName][tier - 1] = null;
  sim.nav.removeObstacle(tower.id);
  sim.state.teams[enemyTeam].towersDestroyed++;
  const pos = { x: tower.pos.x, y: tower.pos.y };
  sim.emit({ type: "towerDestroyed", unitId: tower.id, team: tower.team, lane: tower.lane, tier, pos });
  fx(sim, "tower_destroyed", tower.pos, tower.team, { unitId: tower.id });
  const killerHero = rawAttacker && rawAttacker.kind === "hero" ? rawAttacker : null;
  sim.emit({ type: "announce", key: "tower_destroyed", team: enemyTeam, unitId: killerHero ? killerHero.id : undefined });
  const tierDef = towers[tier];
  for (const hero of sim.heroes) {
    if (hero.team !== enemyTeam) continue;
    creditGold(sim, hero, tierDef.teamGold + (hero === killerHero ? tierDef.lastHitGold : 0), "tower", pos);
  }
  if (killerHero) {
    for (const hook of killerHero.h!.hooks) hook.onKill && hook.onKill(sim, killerHero, tower);
  }
  recomputeInvulnerability(sim);
}

/** Hero respawn at the spawn point with 2 s invulnerable guard (original `Rj`, bundle 75205). */
export function respawnHero(sim: Sim, hero: Unit): void {
  const h = hero.h!;
  const rt = hero.rt;
  hero.alive = true;
  hero.respawnIn = 0;
  hero.pos.x = h.spawn.x;
  hero.pos.y = h.spawn.y;
  hero.prevPos.x = h.spawn.x;
  hero.prevPos.y = h.spawn.y;
  hero.facing = heroFacing(hero.team);
  hero.anim = "idle";
  hero.animStart = sim.state.time;
  hero.animDur = 0;
  hero.targetId = -1;
  stopMove(hero);
  rt.atkCd = 0;
  rt.windupLeft = 0;
  rt.lockUntil = 0;
  rt.disarmUntil = 0;
  rt.act = null;
  rt.revealUntil = -999;
  h.atkOrder = false;
  h.pendingCast = null;
  aggregateStats(sim, hero);
  hero.hp = hero.stats.maxHp;
  hero.mana = hero.stats.maxMana;
  sim.grid.insert(hero);
  addBuff(sim, hero, "respawn_guard", { duration: RESPAWN_GUARD_DURATION });
  sim.emit({ type: "respawn", unitId: hero.id, pos: { x: hero.pos.x, y: hero.pos.y } });
  fx(sim, "respawn", hero.pos, hero.team, { unitId: hero.id });
  for (const hook of h.hooks) hook.onSpawn && hook.onSpawn(sim, hero);
}
