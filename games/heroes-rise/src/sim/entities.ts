import { core, heroes, map as mapData, minions, monsters, pacing, towers, vision } from "../data/index";
import type { HeroDef, MonsterDef, Vec } from "../data/index";
import type { AtkSpec, CampRT, MinionState, MonsterState, Rt, Sim, Stats, Unit } from "./types";

const NAV_R_CAP = 0.8;
const MINION_WINDUP = 0.35;
const MAX_LEVEL = 15;

export function xpToNext(level: number): number {
  return level >= 15 ? 0 : 160 + 60 * (level - 1);
}

export function respawnTime(level: number, time: number): number {
  return Math.min(60, 6 + level * 1.5 + Math.max(0, time - 600) / 20);
}

/** Hero skill levels per hero level (original `lm`): ult at 4/8/12, else alternating s1/s2, both cap 6. */
export function skillLevels(level: number): { s1: number; s2: number; ult: number } {
  let s1 = 0;
  let s2 = 0;
  let ult = 0;
  let other = 0;
  for (let l = 1; l <= Math.min(level, MAX_LEVEL); l++) {
    if (l === 4 || l === 8 || l === 12) ult++;
    else if ((other++ % 2 === 0 && s1 < 6) || s2 >= 6) s1++;
    else s2++;
  }
  return { s1, s2, ult };
}

/** Hero base stats at level L (original `f5`). */
export function heroBaseStats(def: HeroDef, level: number): Stats {
  const e = Math.max(0, Math.min(MAX_LEVEL, level) - 1);
  return {
    maxHp: def.base.hp + def.growth.hp * e,
    maxMana: def.base.mana + def.growth.mana * e,
    ad: def.base.ad + def.growth.ad * e,
    ap: 0,
    armor: def.base.armor + def.growth.armor * e,
    mr: def.base.mr + def.growth.mr * e,
    attackSpeed: def.base.attackSpeed * (1 + def.growth.attackSpeedPct * e),
    moveSpeed: def.base.moveSpeed,
    attackRange: def.base.attackRange,
    hpRegen: def.base.hpRegen + 0.6 * e,
    manaRegen: def.base.manaRegen + 0.2 * e,
    cdr: 0,
    lifesteal: 0,
    critChance: 0,
    critDamage: 2,
    armorPen: 0,
    magicPen: 0,
  };
}

export function makeStats(partial: Partial<Stats> & { maxHp: number }): Stats {
  return {
    maxMana: 0,
    ad: 0,
    ap: 0,
    armor: 0,
    mr: 0,
    attackSpeed: 1,
    moveSpeed: 0,
    attackRange: 0,
    hpRegen: 0,
    manaRegen: 0,
    cdr: 0,
    lifesteal: 0,
    critChance: 0,
    critDamage: 2,
    armorPen: 0,
    magicPen: 0,
    ...partial,
  };
}

export function makeRt(radius: number, weight: number, sight: number, base: Stats, atk: AtkSpec): Rt {
  return {
    navR: Math.min(radius, NAV_R_CAP),
    weight,
    sight,
    base,
    atk,
    stunned: false,
    rooted: false,
    silenced: false,
    untargetable: false,
    unstoppable: false,
    slowImmune: false,
    airborne: null,
    moveMode: 0,
    dirX: 0,
    dirY: 0,
    path: null,
    pathIdx: 0,
    goalX: 0,
    goalY: 0,
    pathTime: -999,
    stuck: 0,
    moved: false,
    pushX: 0,
    pushY: 0,
    dash: null,
    atkCd: 0,
    windupLeft: 0,
    windupTarget: -1,
    disarmUntil: 0,
    lockUntil: 0,
    act: null,
    actStart: 0,
    actDur: 0,
    actUntil: 0,
    actMoveCancel: true,
    hitHeroTime: -999,
    hitHeroId: -1,
    revealUntil: -999,
    lastAttackerId: -1,
    thinkAt: 0,
    backdoor: false,
  };
}

function makeUnit(sim: Sim, team: number, pos: Vec, facing: number, radius: number, stats: Stats): Omit<Unit, "kind"> {
  return {
    id: sim.allocId(),
    team,
    pos: { x: pos.x, y: pos.y },
    prevPos: { x: pos.x, y: pos.y },
    facing,
    radius,
    alive: true,
    hp: stats.maxHp,
    mana: stats.maxMana,
    stats,
    buffs: [],
    shield: 0,
    anim: "idle",
    animStart: sim.state.time,
    animDur: 0,
    targetId: -1,
    visible: [team !== 1, team !== 0],
    bushId: -1,
    invulnerable: false,
    lastHitTime: -999,
    rt: null as unknown as Rt,
  };
}

export function heroFacing(team: number): number {
  return team === 1 ? Math.PI * 0.75 : -Math.PI * 0.25;
}

export function makeHero(sim: Sim, index: number, team: number, heroId: HeroDef["id"], isPlayer: boolean): Unit {
  const def = heroes[heroId];
  const base = mapData.bases[team];
  const spawn = base.spawns[index % base.spawns.length];
  const stats = heroBaseStats(def, 1);
  const levels = skillLevels(1);
  const skill = (slot: "s1" | "s2" | "ult") => ({
    level: levels[slot],
    cd: 0,
    cdMax: def.skills[slot].cooldown[0],
    cost: def.skills[slot].manaCost[0],
  });
  const summoner = (cd: number) => ({ level: 1, cd: 0, cdMax: cd, cost: 0 });
  const atk: AtkSpec = {
    windup: def.basicAttack.windup,
    dtype: def.basicAttack.damageType,
    visual: def.basicAttack.projectile ?? null,
    projSpeed: def.basicAttack.projectileSpeed ?? 0,
    vsStructure: 1,
    vsMinion: 1,
  };
  const u = makeUnit(sim, team, spawn, heroFacing(team), def.radius, stats) as Unit;
  u.kind = "hero";
  u.heroId = heroId;
  u.name = def.name;
  u.isPlayer = isPlayer;
  u.lane = def.lane as Unit["lane"];
  u.level = 1;
  u.xp = 0;
  u.xpToNext = xpToNext(1);
  u.gold = 300;
  u.goldEarned = 300;
  u.kills = 0;
  u.deaths = 0;
  u.assists = 0;
  u.cs = 0;
  u.streak = 0;
  u.skills = {
    s1: skill("s1"),
    s2: skill("s2"),
    ult: skill("ult"),
    recall: summoner(1),
    heal: summoner(60),
    flash: summoner(110),
  };
  u.items = [null, null, null, null, null, null];
  u.respawnIn = 0;
  u.dmgDealt = 0;
  u.dmgTaken = 0;
  u.dmgTower = 0;
  u.inCombat = false;
  u.autoBuy = isPlayer && sim.state.config.autoBuy === true;
  u.buffs = [];
  u.rt = makeRt(def.radius, 2, vision.hero, heroBaseStats(def, 1), atk);
  u.h = {
    def,
    index,
    spawn: { x: spawn.x, y: spawn.y },
    baseLevel: 1,
    atkOrder: false,
    atkTargetId: -1,
    atkExplicit: false,
    pendingCast: null,
    pendingUntil: 0,
    goldFrac: 0,
    multiKill: 0,
    lastKillTime: -999,
    deathStreak: 0,
    damagers: new Map(),
    lastCombatTime: -999,
    cooldowns: new Map(),
    vars: new Map(),
    hooks: [],
    controller: null,
    nextThink: 0,
  };
  return u;
}

export function makeMinion(sim: Sim, team: number, lane: "top" | "mid" | "bot", minionType: "melee" | "ranged" | "siege" | "super", pos: Vec): Unit {
  const def = minions[minionType];
  const minutes = sim.state.time / 60;
  const ramp = 1 + (Math.max(0, sim.state.time - pacing.start) / 60) * pacing.minionBoostPerMin;
  const stats = makeStats({
    maxHp: (def.hp + def.hpPerMin * minutes) * ramp,
    ad: (def.ad + def.adPerMin * minutes) * ramp,
    armor: def.armor,
    mr: def.mr,
    attackSpeed: def.attackSpeed,
    attackRange: def.attackRange,
    moveSpeed: def.moveSpeed,
  });
  const ranged = def.projectileSpeed > 0;
  const atk: AtkSpec = {
    windup: MINION_WINDUP,
    dtype: "physical",
    visual: ranged ? (minionType === "siege" ? "minion_siege" : "minion_ranged") : null,
    projSpeed: def.projectileSpeed,
    vsStructure: def.towerMult,
    vsMinion: 1,
  };
  const weight = minionType === "super" || minionType === "siege" ? 2 : 1;
  const u = makeUnit(sim, team, pos, heroFacing(team), def.radius, stats) as Unit;
  u.kind = "minion";
  u.minionType = minionType;
  u.lane = lane;
  u.buffs = [];
  u.rt = makeRt(def.radius, weight, vision.minion, { ...stats }, atk);
  const m: MinionState = {
    offset: 0,
    dir: team === 0 ? 1 : -1,
    goalX: pos.x,
    goalY: pos.y,
    helping: false,
    offLane: false,
  };
  u.m = m;
  return u;
}

export function makeTower(sim: Sim, def: { team: number; lane: "top" | "mid" | "bot"; tier: 1 | 2 | 3; pos: Vec }): Unit {
  const tier = towers[def.tier];
  const stats = makeStats({
    maxHp: tier.hp,
    ad: tier.ad,
    armor: tier.armor,
    mr: tier.mr,
    attackSpeed: tier.attackSpeed,
    attackRange: tier.attackRange,
  });
  const atk: AtkSpec = {
    windup: 0.3,
    dtype: "physical",
    visual: "tower_bolt",
    projSpeed: tier.projectileSpeed,
    vsStructure: 1,
    vsMinion: 1,
  };
  const u = makeUnit(sim, def.team, def.pos, heroFacing(def.team), tier.radius, stats) as Unit;
  u.kind = "tower";
  u.lane = def.lane;
  u.tier = def.tier;
  u.buffs = [];
  u.rt = makeRt(tier.radius, 0, vision.tower, { ...stats }, atk);
  return u;
}

export function makeCore(sim: Sim, def: (typeof mapData.bases)[number]): Unit {
  const stats = makeStats({
    maxHp: core.hp,
    ad: core.ad,
    armor: core.armor,
    mr: core.mr,
    attackSpeed: core.attackSpeed,
    attackRange: core.attackRange,
  });
  const atk: AtkSpec = {
    windup: 0.3,
    dtype: "physical",
    visual: "core_bolt",
    projSpeed: core.projectileSpeed,
    vsStructure: 1,
    vsMinion: 1,
  };
  const u = makeUnit(sim, def.team, def.core, heroFacing(def.team), core.radius, stats) as Unit;
  u.kind = "core";
  u.buffs = [];
  u.rt = makeRt(core.radius, 0, vision.core, { ...stats }, atk);
  return u;
}

export function makeMonster(sim: Sim, camp: CampRT, spawnIdx: number): Unit {
  const def = camp.def;
  const type = monsters[def.monsterType] as MonsterDef;
  const minutes = sim.state.time / 60;
  const stats = makeStats({
    maxHp: type.hp + type.hpPerMin * minutes,
    ad: type.ad + type.adPerMin * minutes,
    armor: type.armor,
    mr: type.mr,
    attackSpeed: type.attackSpeed,
    attackRange: type.attackRange,
    moveSpeed: type.moveSpeed,
  });
  const offset = def.spawns[spawnIdx];
  const pos = { x: def.pos.x + offset.x, y: def.pos.y + offset.y };
  const atk: AtkSpec = {
    windup: MINION_WINDUP,
    dtype: "physical",
    visual: type.projectileSpeed > 0 ? "monster_spit" : null,
    projSpeed: type.projectileSpeed,
    vsStructure: 1,
    vsMinion: 1,
  };
  const u = makeUnit(sim, 2, pos, Math.atan2(-pos.y, -pos.x), type.radius, stats) as Unit;
  u.kind = "monster";
  u.monsterType = def.monsterType;
  u.campId = def.id;
  u.buffs = [];
  u.rt = makeRt(type.radius, type.epic ? 0 : 3, vision.monster, { ...stats }, atk);
  const mon: MonsterState = {
    home: pos,
    state: 0,
    camp,
    specialAt: -1,
    breath: null,
  };
  u.mon = mon;
  return u;
}

export function isStructure(u: Unit): boolean {
  return u.kind === "tower" || u.kind === "core";
}

/** Targetable by any attacker regardless of vision (original `cy`). */
export function isDamageable(u: Unit): boolean {
  return u.alive && !u.invulnerable && !u.rt.untargetable;
}

/** Can `attacker` target `t` right now, including vision rules (original `Ui`). */
export function canTarget(attacker: Unit, t: Unit): boolean {
  return !(!t.alive || t.invulnerable || t.rt.untargetable || t.team === attacker.team || (attacker.team !== 2 && !t.visible[attacker.team]));
}
