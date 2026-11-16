import { difficultyProfiles, heroStyles, heroes, killSlack, mobilitySlots, teamAI, zoneClasses } from "../../data/index";
import type { Vec } from "../../data/index";
import { hasBuff } from "../buffs";
import type { BotView, Unit } from "../types";
import { basicDps, comboDamage, dist, effectiveHp, foeWeight, allyWeight, skillWindowDamage, structureDps, threatFrom, advantageRatio, estimateBasicHit } from "./estimators";
import { Executor } from "./executor";
import type { TeamCoach } from "./coach";
import { coachFor } from "./coach";
import { LaneGeo } from "./laneGeo";
import { coneEscape, executeCombo, escapeSkill, fullCombo, pokeCombo } from "./casting";
import { autoBuy, epicTask, jungleTask, laneTask } from "./tasks";

// Mood slots (original `_V`=poke, `wV`=teamwork, `MV`=focus, `kV`=flash-kill,
// bundle 71217) and their re-roll durations `SV` = [2.5, 4, 3, 6].
export const MOOD_POKE = 0;
export const MOOD_TEAMWORK = 1;
export const MOOD_FOCUS = 2;
export const MOOD_FLASHKILL = 3;
const MOOD_DURATION = [2.5, 4, 3, 6];

// Scratch point (original `Ms`, bundle 71205).
const scratch: Vec = { x: 0, y: 0 };

// Scratch point (original `t5`, cone escape out; bundle 71209).
const coneOut: Vec = { x: 0, y: 0 };

// Scratch point (original `bV`, stand-point out; bundle 71213).
const standBuf: Vec = { x: 0, y: 0 };

/**
 * Per-hero micro bot (original `TV`, bundle 71251). Runs the exact think
 * pipeline: autobuy, coach update, sense, idle, dodge, survive, finish,
 * sustain, combat, assist, task. All randomness flows from the per-hero view
 * fork, consumed in the original's order.
 */
export class HeroBot {
  interval: number;
  prof: (typeof difficultyProfiles)["normal"];
  style: (typeof heroStyles)["panyue"];
  brain: TeamCoach;
  geo: LaneGeo;
  act = new Executor();
  heroId: string;
  team: number;
  ranged: boolean;
  home: Vec;
  foeHome: Vec;
  v: BotView = null as unknown as BotView;
  me: Unit = null as unknown as Unit;
  time = 0;
  label = "init";
  foes: Unit[] = [];
  foesAll: Unit[] = [];
  friends: Unit[] = [];
  foeMinions: Unit[] = [];
  myMinions: Unit[] = [];
  nearFoe: Unit | null = null;
  nearFoeD = Infinity;
  friendsNear = 0;
  foeStruct: Unit | null = null;
  foeStructD = Infinity;
  myStruct: Unit | null = null;
  myStructD = Infinity;
  inFoeRange = false;
  towerOnMe = false;
  tankers = 0;
  tankHp = 0;
  aggroMinions = 0;
  minionsOnMe = 0;
  heroesOnMe = 0;
  hpR = 1;
  manaR = 1;
  dmgRate = 0;
  adv = 9;
  poker: Unit | null = null;
  pokedUntil = 0;
  danger = 0;
  respect = false;
  respectUntil = 0;
  fightAdv = 1;
  evalAllyOut = 1;
  fleeUntil = 0;
  fightUntil = 0;
  fightTargetId = -1;
  diving = false;
  forceFightId = -1;
  tradeStart = -99;
  tradeEnd = -99;
  trading = false;
  baseStay = false;
  idleUntil = 0;
  lastThink = 0;
  lastHp = 0;
  moodUntil = [0, 0, 0, 0];
  moodOn = [false, false, false, false];
  seenSince = new Map<number, number>();
  seenLast = new Map<number, number>();
  dodgeRoll = new Map<number, boolean>();
  safeAt = -99;
  safe: Vec = { x: 0, y: 0 };
  anchorLane: string | null = null;
  anchorP = 0;
  side: number;
  tripX = 1e9;
  tripY = 1e9;
  route: Vec[] | null = null;
  routeIdx = 0;
  routeAt = -99;
  shakenUntil = 0;
  assistId = -1;
  assistUntil = 0;
  assistBanUntil = 0;
  campId = -1;
  gankId = -1;
  gankSince = 0;
  gankSeenAt = 0;
  nextGankAt = 50;
  nextGankEval = 0;
  gankedAt = new Map<number, number>();
  gankLaneAt: Record<LaneName2, number> = { top: -999, mid: -999, bot: -999 };

  constructor(view: BotView) {
    this.prof = difficultyProfiles[view.difficulty as "normal"];
    this.interval = this.prof.think;
    this.heroId = view.hero.heroId!;
    this.style = heroStyles[this.heroId as "panyue"];
    this.team = view.team;
    this.brain = coachFor(view);
    this.geo = this.brain.geo;
    this.ranged = heroes[this.heroId as "panyue"].attackType === "ranged";
    this.home = view.map.bases[view.team].fountain;
    this.foeHome = view.map.bases[view.enemyTeam].fountain;
    this.lastHp = view.hero.hp;
    this.side = view.rng.range(-1, 1) * 1.8;
    this.nextGankAt = 55 + view.rng.range(0, 25);
  }

  think(view: BotView): void {
    this.v = view;
    const hero = view.hero;
    this.me = hero;
    this.time = view.time;
    this.act.begin(view);
    autoBuy(this);
    if (view.state.over) return;
    if (!hero.alive) {
      this.onDead();
      return;
    }
    this.brain.update(view);
    this.sense();
    this.lastThink = this.time;
    if (this.idle()) return;
    if (hasBuff(hero, "recall") && !this.threatened()) {
      this.label = "recall";
      return;
    }
    if (this.dodge() || this.survive()) return;
    this.finish();
    if (!this.sustain() && !this.combat() && !this.assist()) this.doTask();
  }

  onDead(): void {
    this.label = "dead";
    this.fleeUntil = 0;
    this.fightUntil = 0;
    this.fightTargetId = -1;
    this.forceFightId = -1;
    this.poker = null;
    this.diving = false;
    this.baseStay = false;
    this.gankId = -1;
    this.campId = -1;
    this.dmgRate = 0;
    this.lastHp = 0;
    this.act.forget();
  }

  travel(x: number, y: number, slack = 5, force = false): void {
    const me = this.me;
    const now = this.time;
    const goalMoved = Math.hypot(x - this.tripX, y - this.tripY);
    const nearTrip = Math.hypot(me.pos.x - this.tripX, me.pos.y - this.tripY) < 3;
    if (goalMoved > slack || nearTrip || this.route === null || now - this.routeAt > 4) {
      this.tripX = x;
      this.tripY = y;
      this.routeAt = now;
      this.routeIdx = 0;
      scratch.x = x;
      scratch.y = y;
      this.route = this.diving ? null : this.v.safePath(scratch);
    }
    const route = this.route;
    if (!route) {
      this.act.moveTo(this.tripX, this.tripY, force);
      return;
    }
    for (; this.routeIdx < route.length - 1 && Math.hypot(route[this.routeIdx].x - me.pos.x, route[this.routeIdx].y - me.pos.y) < 1.8;) this.routeIdx++;
    const wp = route[this.routeIdx];
    this.act.moveTo(wp.x, wp.y, force);
  }

  doTask(): void {
    const task = this.brain.taskOf(this.heroId);
    switch (task.kind) {
      case "jungle":
        jungleTask(this);
        break;
      case "epic":
        epicTask(this, task.campId);
        break;
      case "lane":
        laneTask(this, task.lane, "lane");
        break;
      case "push":
        laneTask(this, task.lane, "push");
        break;
      case "defend":
        laneTask(this, task.lane, "defend");
        break;
    }
  }

  sense(): void {
    const view = this.v;
    const me = this.me;
    const now = this.time;
    const radius = teamAI.senseRadius;
    this.foes.length = 0;
    this.foesAll.length = 0;
    this.friends.length = 0;
    this.foeMinions.length = 0;
    this.myMinions.length = 0;
    this.nearFoe = null;
    this.nearFoeD = Infinity;
    this.heroesOnMe = 0;
    this.minionsOnMe = 0;
    this.aggroMinions = 0;
    this.friendsNear = 0;
    if (now >= this.pokedUntil || (this.poker && (!this.poker.alive || !view.canSee(this.poker)))) this.poker = null;
    for (const foe of view.enemies()) {
      const d = dist(me.pos.x, me.pos.y, foe.pos.x, foe.pos.y);
      if (foe.kind === "hero") {
        const prevSeen = this.seenLast.get(foe.id) ?? -99;
        if (now - prevSeen > 0.7) this.seenSince.set(foe.id, now);
        this.seenLast.set(foe.id, now);
        if (now - (this.seenSince.get(foe.id) ?? now) < this.prof.reaction) continue;
        this.foesAll.push(foe);
        if (d > radius) continue;
        this.foes.push(foe);
        if (d < this.nearFoeD) {
          this.nearFoeD = d;
          this.nearFoe = foe;
        }
        if (foe.targetId === me.id) {
          this.heroesOnMe++;
          this.poker = foe;
          this.pokedUntil = now + 1.5;
        }
      } else if (foe.kind === "minion") {
        if (d > 13) continue;
        this.foeMinions.push(foe);
        if (d <= teamAI.minionAggro) this.aggroMinions++;
        if (foe.targetId === me.id) this.minionsOnMe++;
      }
    }
    for (const ally of view.allies()) {
      if (ally === me) continue;
      if (ally.kind === "hero") {
        const d = dist(me.pos.x, me.pos.y, ally.pos.x, ally.pos.y);
        if (d <= radius) this.friends.push(ally);
        if (d <= teamAI.allyNear) this.friendsNear++;
      } else if (ally.kind === "minion" && dist(me.pos.x, me.pos.y, ally.pos.x, ally.pos.y) <= 14) {
        this.myMinions.push(ally);
      }
    }
    this.foeStruct = null;
    this.foeStructD = 22;
    for (const s of view.enemyStructures()) {
      const d = dist(me.pos.x, me.pos.y, s.pos.x, s.pos.y);
      if (d < this.foeStructD) {
        this.foeStructD = d;
        this.foeStruct = s;
      }
    }
    this.myStruct = null;
    this.myStructD = 22;
    for (const s of view.alliedStructures()) {
      const d = dist(me.pos.x, me.pos.y, s.pos.x, s.pos.y);
      if (d < this.myStructD) {
        this.myStructD = d;
        this.myStruct = s;
      }
    }
    this.inFoeRange = false;
    this.towerOnMe = false;
    this.tankers = 0;
    this.tankHp = 0;
    const foeStruct = this.foeStruct;
    if (foeStruct) {
      const range = foeStruct.stats.attackRange;
      this.inFoeRange = this.foeStructD <= range + 0.4;
      this.towerOnMe = foeStruct.targetId === me.id;
      for (const m of this.myMinions) {
        if (dist(m.pos.x, m.pos.y, foeStruct.pos.x, foeStruct.pos.y) <= range + m.radius) {
          this.tankers++;
          this.tankHp += m.hp;
        }
      }
    }
    this.hpR = me.hp / me.stats.maxHp;
    this.manaR = me.stats.maxMana > 0 ? me.mana / me.stats.maxMana : 1;
    const dt = Math.max(0.05, now - this.lastThink);
    const hpLost = Math.max(0, this.lastHp - me.hp);
    this.dmgRate = this.dmgRate * 0.55 + (hpLost / dt) * 0.45;
    if (this.dmgRate < 1) this.dmgRate = 0;
    this.lastHp = me.hp;
    this.adv = this.advantageAt(me.pos.x, me.pos.y);
    this.fightAdv = this.adv;
    let threat = 0;
    const brain = this.brain;
    for (const foe of this.foes) {
      if (dist(me.pos.x, me.pos.y, foe.pos.x, foe.pos.y) > this.threatReach(foe) + 1.5) continue;
      threat += threatFrom(foe, me, (slot) => brain.enemyReady(foe, slot, now));
    }
    this.danger = threat / Math.max(1, me.hp + me.shield);
    if (this.foes.length > 0 && ((this.danger >= teamAI.respectLethal && this.adv < 1.2) || this.adv < teamAI.advOutgunned)) {
      this.respectUntil = now + 1.6;
    }
    this.respect = now < this.respectUntil && this.foes.length > 0;
  }

  threatReach(foe: Unit): number {
    let reach = foe.stats.attackRange + foe.radius + this.me.radius + 0.8;
    const mobility = mobilitySlots[foe.heroId as "panyue"];
    if (mobility && this.brain.enemyReady(foe, mobility.slot, this.time)) reach += mobility.reach;
    return reach;
  }

  ghosts(x: number, y: number): number {
    const awareness = this.prof.awareness;
    const view = this.v;
    const board = view.scoreboard();
    const nearBase = Math.hypot(x - this.foeHome.x, y - this.foeHome.y) < teamAI.baseGhostRange;
    let weight = 0;
    let atBase = 0;
    for (let i = 0; i < board.length; i++) {
      const hero = board[i];
      if (hero.team === this.team || !hero.alive || view.canSee(hero)) continue;
      if (nearBase) {
        atBase++;
        continue;
      }
      const ghost = view.lastSeen(hero.id);
      if (!ghost || ghost.time < 0) continue;
      const age = this.time - ghost.time;
      if (age > 25 || Math.hypot(ghost.x - x, ghost.y - y) - 6.5 * age > 12) continue;
      weight += age < 3 ? 0.8 : age < 10 ? 0.5 : 0.25;
    }
    return weight * awareness + atBase * teamAI.baseGhost * (0.5 + 0.5 * awareness);
  }

  advantageAt(x: number, y: number): number {
    const view = this.v;
    const me = this.me;
    const now = this.time;
    const brain = this.brain;
    let allyHp = 0;
    let allyDps = 0;
    let foeHp = 0;
    let foeDps = 0;
    let foeWeightSum = 0;
    for (const ally of view.alliedHeroes()) {
      const w = ally === me ? 1 : allyWeight(dist(ally.pos.x, ally.pos.y, x, y));
      if (w <= 0) continue;
      const skills = ally.skills!;
      allyHp += effectiveHp(ally) * w;
      allyDps += skillWindowDamage(ally, (slot) => skills[slot].cd <= 0.3 && ally.mana >= skills[slot].cost) * w;
    }
    for (const foe of this.foesAll) {
      const w = foeWeight(dist(foe.pos.x, foe.pos.y, x, y));
      if (w <= 0) continue;
      foeHp += effectiveHp(foe) * w;
      foeDps += skillWindowDamage(foe, (slot) => brain.enemyReady(foe, slot, now)) * w;
      foeWeightSum += w;
    }
    const ghostWeight = this.ghosts(x, y);
    if (foeWeightSum <= 0 && ghostWeight <= 0) return 9;
    if (ghostWeight > 0) {
      const ghostHp = foeWeightSum > 0 ? foeHp / foeWeightSum : effectiveHp(me) / Math.max(0.3, this.hpR);
      const ghostDps = foeWeightSum > 0 ? foeDps / foeWeightSum : basicDps(me) * teamAI.fightHorizon * 1.6;
      foeHp += ghostHp * ghostWeight;
      foeDps += ghostDps * ghostWeight;
    }
    scratch.x = x;
    scratch.y = y;
    const covering = view.enemyStructureCovering(scratch, 0.5);
    if (covering) foeDps += structureDps(covering);
    for (const s of view.alliedStructures()) {
      const range = s.stats.attackRange;
      if ((s.pos.x - x) * (s.pos.x - x) + (s.pos.y - y) * (s.pos.y - y) <= range * range) {
        allyDps += structureDps(s);
        break;
      }
    }
    const minionReach2 = teamAI.minionAggro * teamAI.minionAggro;
    for (const m of this.foeMinions) {
      if ((m.pos.x - x) * (m.pos.x - x) + (m.pos.y - y) * (m.pos.y - y) <= minionReach2) foeDps += basicDps(m) * teamAI.fightHorizon * 0.6;
    }
    for (const m of this.myMinions) {
      if ((m.pos.x - x) * (m.pos.x - x) + (m.pos.y - y) * (m.pos.y - y) <= minionReach2) allyDps += basicDps(m) * teamAI.fightHorizon * 0.35;
    }
    this.evalAllyOut = allyDps;
    return advantageRatio(allyHp, allyDps, foeHp, foeDps);
  }

  killWindow(target: Unit): boolean {
    const view = this.v;
    const me = this.me;
    const hpPerSec = effectiveHp(target) / Math.max(1, this.evalAllyOut / teamAI.fightHorizon);
    let closest = 60;
    let coverPos: Vec | null = null;
    for (const s of view.enemyStructures()) {
      const gap = dist(s.pos.x, s.pos.y, target.pos.x, target.pos.y) - s.stats.attackRange;
      if (gap < closest) {
        closest = gap;
        coverPos = s.pos;
      }
    }
    let ttk = Math.max(0, closest) / Math.max(1, target.stats.moveSpeed) + teamAI.killSlack + killSlack[this.heroId as "panyue"];
    for (const b of target.buffs) {
      if (b.id === "stun" || b.id === "airborne" || b.id === "root") ttk += b.timeLeft;
      else if (b.id === "slow") ttk += b.timeLeft * b.value * 1.5;
    }
    if (coverPos) {
      const coverDist = dist(coverPos.x, coverPos.y, target.pos.x, target.pos.y);
      if (dist(coverPos.x, coverPos.y, me.pos.x, me.pos.y) < coverDist - 1) ttk += 2.5;
      else {
        for (const friend of this.friends) {
          if (dist(friend.pos.x, friend.pos.y, target.pos.x, target.pos.y) < 12) ttk += killSlack[friend.heroId as "panyue"] * 0.5;
          if (dist(coverPos.x, coverPos.y, friend.pos.x, friend.pos.y) < coverDist - 1 && dist(friend.pos.x, friend.pos.y, target.pos.x, target.pos.y) < 10) {
            ttk += 2.5;
            break;
          }
        }
      }
    }
    return hpPerSec <= ttk;
  }

  nearFoeFountain(p: Vec, pad: number): boolean {
    const reach = this.v.map.bases[this.v.enemyTeam].fountainRadius + pad;
    const dx = p.x - this.foeHome.x;
    const dy = p.y - this.foeHome.y;
    return dx * dx + dy * dy <= reach * reach;
  }

  threatened(): boolean {
    return this.dmgRate > 0 || (this.nearFoe && this.nearFoeD < 11) || this.minionsOnMe > 0;
  }

  inMood(slot: number, chance: number): boolean {
    if (this.time >= this.moodUntil[slot]) {
      this.moodUntil[slot] = this.time + MOOD_DURATION[slot];
      this.moodOn[slot] = this.v.rng.chance(chance);
    }
    return this.moodOn[slot];
  }

  safeToHit(target: Unit): boolean {
    if (this.nearFoeFountain(target.pos, 1.5 - this.me.stats.attackRange)) return false;
    const foeStruct = this.foeStruct;
    if (!foeStruct || target === foeStruct || this.diving || (this.tankers > 0 && this.tankHp > 500 && !this.towerOnMe)) return true;
    return dist(target.pos.x, target.pos.y, foeStruct.pos.x, foeStruct.pos.y) + this.me.stats.attackRange + target.radius > foeStruct.stats.attackRange + teamAI.towerMargin + 0.4;
  }

  safeFromFoes(target: Unit): boolean {
    if (!this.respect) return true;
    const reach = this.me.stats.attackRange + target.radius;
    for (const foe of this.foes) {
      if (dist(foe.pos.x, foe.pos.y, target.pos.x, target.pos.y) + reach < this.threatReach(foe)) return false;
    }
    return true;
  }

  killable(target: Unit): boolean {
    const me = this.me;
    return comboDamage(me, target) + 2 * estimateBasicHit(me, target) >= target.hp + target.shield;
  }

  idle(): boolean {
    const prof = this.prof;
    if (prof.idleRate <= 0) return false;
    if (this.time < this.idleUntil) {
      if (this.dmgRate > 0 || (this.nearFoe && this.nearFoeD < 6)) {
        this.idleUntil = 0;
        return false;
      }
      this.label = "idle";
      return true;
    }
    if (this.dmgRate > 0 || this.inFoeRange) return false;
    if (this.v.rng.chance(prof.idleRate * this.interval)) {
      this.idleUntil = this.time + this.v.rng.range(prof.idleMin, prof.idleMax);
      this.act.halt();
      this.label = "idle";
      return true;
    }
    return false;
  }

  canStand = (p: Vec): boolean => this.v.walkable(p);

  willDodge(id: number): boolean {
    let roll = this.dodgeRoll.get(id);
    if (roll === undefined) {
      if (this.dodgeRoll.size > 64) this.dodgeRoll.clear();
      roll = this.v.rng.chance(this.prof.dodge);
      this.dodgeRoll.set(id, roll);
    }
    return roll;
  }

  dodge(): boolean {
    const view = this.v;
    const me = this.me;
    const prof = this.prof;
    if (view.busy()) return false;
    let dx = 0;
    let dy = 0;
    let any = false;
    const speed = Math.max(1, me.stats.moveSpeed);
    for (const area of view.hostileAreas()) {
      const kind = zoneClasses[area.visual as string];
      if ((kind !== "incoming" && kind !== "damage") || area.followUnitId >= 0 || area.age < prof.reaction) continue;
      const ox = me.pos.x - area.pos.x;
      const oy = me.pos.y - area.pos.y;
      const d = Math.hypot(ox, oy);
      const edge = area.radius + me.radius + 0.35;
      if (d >= edge || !this.willDodge(area.id)) continue;
      const left = area.duration - area.age;
      const walkOut = (edge - d) / speed;
      let ux: number;
      let uy: number;
      if (d > 0.3) {
        ux = ox / d;
        uy = oy / d;
      } else {
        const homeDist = dist(this.home.x, this.home.y, me.pos.x, me.pos.y) || 1;
        ux = (this.home.x - me.pos.x) / homeDist;
        uy = (this.home.y - me.pos.y) / homeDist;
      }
      if (kind === "incoming" && walkOut > left + 0.12) {
        if (prof.dodge >= 0.9 && left > 0.1 && escapeSkill(this, ux, uy)) {
          this.label = "dodge";
          return true;
        }
        continue;
      }
      dx += ux;
      dy += uy;
      any = true;
    }
    for (const cone of view.hostileCones()) {
      if (cone.age < prof.reaction) continue;
      if (coneEscape(me.pos, me.radius, cone, this.home, this.canStand, coneOut) && this.willDodge(cone.id)) {
        dx += coneOut.x * 2;
        dy += coneOut.y * 2;
        any = true;
      }
    }
    for (const proj of view.hostileProjectiles()) {
      if (proj.targetId !== -1 || proj.speed <= 0 || proj.traveled / proj.speed < prof.reaction * 0.5) continue;
      const ox = me.pos.x - proj.pos.x;
      const oy = me.pos.y - proj.pos.y;
      const along = ox * proj.dir.x + oy * proj.dir.y;
      if (along < 0 || along > proj.maxRange - proj.traveled + me.radius) continue;
      const cross = ox * proj.dir.y - oy * proj.dir.x;
      const edge = proj.radius + me.radius + 0.3;
      if (Math.abs(cross) >= edge || !this.willDodge(proj.id) || (edge - Math.abs(cross)) / speed > along / proj.speed + 0.05) continue;
      const sign = cross >= 0 ? 1 : -1;
      let ux = proj.dir.y * sign;
      let uy = -proj.dir.x * sign;
      scratch.x = me.pos.x + ux * 1.6;
      scratch.y = me.pos.y + uy * 1.6;
      if (!view.walkable(scratch)) {
        ux = -ux;
        uy = -uy;
      }
      dx += ux * 1.5;
      dy += uy * 1.5;
      any = true;
    }
    if (!any) return false;
    const homeDist = dist(this.home.x, this.home.y, me.pos.x, me.pos.y) || 1;
    dx += (this.home.x - me.pos.x) / homeDist * 0.3;
    dy += (this.home.y - me.pos.y) / homeDist * 0.3;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return false;
    this.act.moveDir(dx / len, dy / len, true);
    this.label = "dodge";
    return true;
  }

  survive(): boolean {
    const now = this.time;
    this.forceFightId = -1;
    if (now >= this.fightUntil) this.diving = false;
    if (this.nearFoeFountain(this.me.pos, 1.2)) {
      this.travel(this.home.x, this.home.y, 8, true);
      this.label = "leave-fountain";
      return true;
    }
    const foeStruct = this.foeStruct;
    const leaveTower = foeStruct !== null && this.inFoeRange && !this.diving && (this.towerOnMe || this.tankers === 0 || this.tankHp < 450);
    const foeNear = this.nearFoe !== null && this.nearFoeD < 12;
    const fleeHp = this.style.fleeHp;
    let fleeing = now < this.fleeUntil;
    if (fleeing) {
      if (foeNear && (this.adv < teamAI.advFlee * 1.2 || this.hpR < fleeHp)) this.fleeUntil = Math.max(this.fleeUntil, now + 0.6);
    } else {
      if (
        (this.hpR < fleeHp && (foeNear || this.inFoeRange || this.dmgRate > 0)) ||
        (foeNear && this.adv < teamAI.advFlee) ||
        (this.heroesOnMe > 0 && this.nearFoeD < 9 && this.adv < teamAI.advPressed) ||
        (foeNear && this.danger >= 1 && this.adv < 1.1 && this.prof.awareness > 0)
      ) {
        fleeing = true;
      }
      if (fleeing) this.fleeUntil = now + teamAI.fleeHold;
    }
    if (fleeing) {
      const foe = this.nearFoe;
      if (foe && this.nearFoeD <= this.engageDist(foe) && this.killable(foe) && this.adv >= 0.55 && !this.v.enemyStructureCovering(foe.pos, 0)) {
        this.forceFightId = foe.id;
        return false;
      }
      this.flee();
      return true;
    }
    if (leaveTower && foeStruct) {
      this.leaveTower(foeStruct);
      return true;
    }
    return false;
  }

  leaveTower(tower: Unit): void {
    const me = this.me;
    let dx = me.pos.x - tower.pos.x;
    let dy = me.pos.y - tower.pos.y;
    const towerDist = Math.hypot(dx, dy) || 1;
    const homeDist = dist(this.home.x, this.home.y, me.pos.x, me.pos.y) || 1;
    dx = dx / towerDist + ((this.home.x - me.pos.x) / homeDist) * 0.9;
    dy = dy / towerDist + ((this.home.y - me.pos.y) / homeDist) * 0.9;
    const len = Math.hypot(dx, dy) || 1;
    const gap = tower.stats.attackRange + 3 - this.foeStructD;
    const target = this.v.nearestWalkable({ x: me.pos.x + (dx / len) * Math.max(3, gap), y: me.pos.y + (dy / len) * Math.max(3, gap) });
    this.act.moveTo(target.x, target.y, true);
    this.label = "leave-tower";
  }

  safeSpot(): Vec {
    if (this.time - this.safeAt < 1) return this.safe;
    this.safeAt = this.time;
    const me = this.me;
    let best = Infinity;
    const consider = (x: number, y: number, penalty: number): void => {
      let score = Math.hypot(x - me.pos.x, y - me.pos.y) + penalty;
      const fx = x - me.pos.x;
      const fy = y - me.pos.y;
      const len = Math.hypot(fx, fy) || 1;
      for (const foe of this.foes) {
        const ox = foe.pos.x - me.pos.x;
        const oy = foe.pos.y - me.pos.y;
        const along = (ox * fx + oy * fy) / len;
        if (along <= 0 || along >= len) continue;
        if (Math.abs(ox * fy - oy * fx) / len < 5) score += 30;
      }
      if (score < best) {
        best = score;
        this.safe.x = x;
        this.safe.y = y;
      }
    };
    consider(this.home.x, this.home.y, 6);
    for (const s of this.v.alliedStructures()) {
      if (s.kind !== "tower") continue;
      const homeDist = dist(s.pos.x, s.pos.y, this.home.x, this.home.y);
      if (homeDist > dist(me.pos.x, me.pos.y, this.home.x, this.home.y) + 2) continue;
      const frac = 3 / Math.max(1, homeDist);
      consider(s.pos.x + (this.home.x - s.pos.x) * frac, s.pos.y + (this.home.y - s.pos.y) * frac, 0);
    }
    return this.safe;
  }

  flee(): void {
    const view = this.v;
    const me = this.me;
    this.label = "flee";
    this.gankId = -1;
    this.shakenUntil = this.time + teamAI.shakenTime;
    const spot = this.safeSpot();
    let dx = spot.x - me.pos.x;
    let dy = spot.y - me.pos.y;
    if (Math.hypot(dx, dy) < 4) {
      dx = this.home.x - me.pos.x;
      dy = this.home.y - me.pos.y;
      this.safe.x = this.home.x;
      this.safe.y = this.home.y;
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const foeNear = this.nearFoe !== null && this.nearFoeD < 8.5;
    const sense = this.prof.escapeSense;
    if (foeNear && !view.busy() && (this.hpR < 0.5 * sense || this.adv < 0.5 || (this.heroesOnMe > 0 && this.nearFoeD < 4.5 && this.hpR < 0.75)) && escapeSkill(this, dx, dy)) return;
    const desperateHp = this.hpR < 0.2 * sense;
    const pressedHp = this.hpR < 0.65 * sense && this.adv < 0.5 && this.nearFoeD < 4.5;
    if ((desperateHp || pressedHp) && this.nearFoe && this.nearFoeD < 6.5 && view.skillReady("flash") && !view.busy()) {
      for (const off of [0, 0.6, -0.6]) {
        const angle = Math.atan2(dy, dx) + off;
        scratch.x = me.pos.x + Math.cos(angle) * 5;
        scratch.y = me.pos.y + Math.sin(angle) * 5;
        if (!(!view.walkable(scratch) || view.enemyStructureCovering(scratch, 0))) {
          this.act.castDir("flash", Math.cos(angle), Math.sin(angle));
          this.act.forget();
          return;
        }
      }
    }
    this.travel(this.safe.x, this.safe.y, 3, true);
  }

  sustain(): boolean {
    const view = this.v;
    const me = this.me;
    const base = view.map.bases[this.team];
    const homeDist = dist(me.pos.x, me.pos.y, this.home.x, this.home.y);
    const atBase = homeDist <= base.fountainRadius - 0.5;
    if (this.baseStay) {
      if (this.hpR >= teamAI.baseHpReady && this.manaR >= teamAI.baseManaReady) this.baseStay = false;
      else {
        this.label = "base";
        if (atBase) this.act.halt();
        else if (homeDist < 26) this.act.moveTo(this.home.x, this.home.y);
        else if (!this.recallNow()) {
          const spot = this.safeSpot();
          this.travel(spot.x, spot.y, 3);
        }
        return true;
      }
    }
    const safeHome = !this.nearFoe || this.nearFoeD > 10;
    const restoring = hasBuff(me, "restore");
    if (!restoring && this.hpR < teamAI.healHp && safeHome && !this.inFoeRange && view.skillReady("heal") && !me.inCombat) this.act.castSelf("heal");
    let goHome = this.hpR < this.style.recallHp || (this.manaR < 0.12 && this.hpR < 0.75) || (this.hpR < 0.55 && this.manaR < 0.2);
    if (goHome && this.hpR >= 0.2 && (restoring || (view.skillReady("heal") && safeHome && !me.inCombat))) goHome = false;
    if (!goHome || (this.time < this.fightUntil && this.adv >= 1.3 && this.hpR >= this.style.fleeHp)) return false;
    this.label = "go-home";
    this.gankId = -1;
    if (atBase) {
      this.baseStay = true;
      this.act.halt();
      return true;
    }
    if (homeDist < 26) {
      this.baseStay = true;
      this.act.moveTo(this.home.x, this.home.y);
      return true;
    }
    if (this.recallNow()) {
      this.baseStay = true;
      return true;
    }
    const spot = this.safeSpot();
    this.travel(spot.x, spot.y, 3);
    return true;
  }

  recallNow(): boolean {
    const view = this.v;
    if (hasBuff(this.me, "recall")) return true;
    if (!(
      (!this.nearFoe || this.nearFoeD > 14) &&
      !this.inFoeRange &&
      this.dmgRate <= 0 &&
      this.minionsOnMe === 0 &&
      this.foeMinionsWithin(7) === 0
    ) || !view.skillReady("recall") || view.busy()) return false;
    this.act.castSelf("recall");
    this.act.forget();
    return true;
  }

  foeMinionsWithin(range: number): number {
    let count = 0;
    for (const m of this.foeMinions) {
      if (dist(m.pos.x, m.pos.y, this.me.pos.x, this.me.pos.y) <= range) count++;
    }
    return count;
  }

  engageDist(foe: Unit): number {
    const me = this.me;
    if (this.ranged) return me.stats.attackRange + foe.radius + 2.5;
    const mobility = mobilitySlots[this.heroId as "panyue"];
    const reach = mobility && this.v.skillReady(mobility.slot) ? mobility.reach : 0;
    return me.stats.attackRange + foe.radius + 3.5 + reach;
  }

  diveOk(target: Unit, structure: Unit, adv: number): boolean {
    if (!this.prof.dive || structure.kind === "core") return false;
    const me = this.me;
    const damage = comboDamage(me, target) + 2 * estimateBasicHit(me, target);
    const effHp = target.hp + target.shield;
    const towerHit = (structure.stats.ad * 1.5 * 600) / (600 + me.stats.armor);
    if (damage >= effHp * 1.15 && me.hp - towerHit * 3 > me.stats.maxHp * 0.3 && adv >= 0.9) return true;
    return this.tankers >= 2 && adv >= 1.8 && this.hpR > 0.5;
  }

  standPoint(target: Unit, out: Vec): Vec {
    const me = this.me;
    const standRange = me.stats.attackRange + target.radius;
    const dx = me.pos.x - target.pos.x;
    const dy = me.pos.y - target.pos.y;
    const d = Math.hypot(dx, dy);
    if (d <= standRange || d < 0.001) {
      out.x = me.pos.x;
      out.y = me.pos.y;
    } else {
      out.x = target.pos.x + (dx / d) * standRange;
      out.y = target.pos.y + (dy / d) * standRange;
    }
    return out;
  }

  pickTarget(): Unit | null {
    const me = this.me;
    const view = this.v;
    const range = me.stats.attackRange;
    let pick: Unit | null = null;
    let best = -Infinity;
    for (const foe of this.foes) {
      const d = dist(me.pos.x, me.pos.y, foe.pos.x, foe.pos.y);
      const hpFrac = foe.hp / foe.stats.maxHp;
      let score = 2 - d / 6 + (1 - hpFrac) * 2.2;
      const role = heroes[foe.heroId as "panyue"].role;
      if (role === "mage" || role === "marksman") score += this.style.diveBackline;
      if (foe.id === this.brain.focusId && this.inMood(MOOD_FOCUS, this.prof.focus)) score += 1.5;
      if (foe.id === this.fightTargetId && this.time < this.fightUntil + 1) score += 0.8;
      if (foe.id === this.forceFightId) score += 10;
      if (foe.targetId === me.id) score += 0.4;
      if (this.ranged && d <= range + foe.radius + 0.5) score += 1;
      if (this.style.support) {
        for (const friend of this.friends) {
          const friendRole = heroes[friend.heroId as "panyue"].role;
          if ((friendRole === "mage" || friendRole === "marksman") && dist(friend.pos.x, friend.pos.y, foe.pos.x, foe.pos.y) < 4.5) score += 1.2;
        }
      }
      if (view.enemyStructureCovering(foe.pos, -0.5)) score -= 1.5;
      if (this.killable(foe)) score += 2;
      if (score > best) {
        best = score;
        pick = foe;
      }
    }
    return pick;
  }

  finish(): void {
    if (this.foes.length === 0 || this.v.busy()) return;
    for (const foe of this.foes) {
      if (foe.hp > foe.stats.maxHp * 0.3) continue;
      if (executeCombo(this, foe)) return;
    }
  }

  combat(): boolean {
    if (this.foes.length === 0) return false;
    const target = this.pickTarget();
    if (!target) return false;
    const me = this.me;
    const view = this.v;
    const now = this.time;
    const d = dist(me.pos.x, me.pos.y, target.pos.x, target.pos.y);
    const stand = this.standPoint(target, standBuf);
    const adv = this.advantageAt(stand.x, stand.y);
    this.fightAdv = adv;
    let gate = teamAI.advAllIn * this.style.engage / this.prof.aggression;
    if (target.id === this.brain.focusId) gate *= teamAI.followUp;
    else if (!this.style.initiator && this.friendsNear >= 2 && this.brain.focusId < 0) gate *= teamAI.waitForEngage;
    const shaken = now < this.shakenUntil;
    if (shaken) gate *= teamAI.shakenFactor;
    const fighting = now < this.fightUntil && this.fightTargetId === target.id;
    const inRange = d <= me.stats.attackRange + target.radius + 1;
    const engaged = this.heroesOnMe > 0 || (me.inCombat && now - me.lastHitTime < 1.2);
    const engageRange = this.engageDist(target);
    const killable = this.killable(target);
    const windowOpen = this.killWindow(target);
    let go = false;
    let trading = false;
    if (target.id === this.forceFightId) go = true;
    else if (adv >= gate && windowOpen) go = true;
    else if (fighting && !this.trading && adv >= Math.max(1, gate * 0.85) && windowOpen) go = true;
    else if (killable && adv >= 0.75 && d <= engageRange && windowOpen) go = true;
    else if (inRange && adv >= teamAI.advPress * (shaken ? teamAI.shakenFactor : 1) && !this.respect) {
      go = true;
      trading = true;
    } else if (engaged && inRange) {
      const tradeStart = now - this.tradeEnd < 3 ? this.tradeStart : now;
      if (adv >= teamAI.advFightBack + (now - tradeStart) * teamAI.tradeFatigue) {
        go = true;
        trading = true;
        this.tradeStart = tradeStart;
        this.tradeEnd = now;
      }
    }
    this.trading = trading;
    if (!go || (d > engageRange && !(adv >= gate * 1.2 && d <= 14 && (target.hp < target.stats.maxHp * 0.5 || this.friendsNear >= 1))) || this.nearFoeFountain(stand, 1.5)) return false;
    const covering = view.enemyStructureCovering(stand, 0.3);
    if (covering) {
      if (this.diveOk(target, covering, adv)) this.diving = true;
      else if (!(this.ranged && !view.enemyStructureCovering(me.pos, 0.3) && inRange)) return false;
    }
    this.fightUntil = now + teamAI.fightHold;
    this.fightTargetId = target.id;
    if (this.prof.focus > 0 && !trading) this.brain.callFocus(target.id, now);
    this.fight(target, d, !trading);
    return true;
  }

  fight(target: Unit, d: number, full: boolean): void {
    const view = this.v;
    const me = this.me;
    this.label = full ? "fight" : "trade";
    if (!view.busy()) {
      if (full) fullCombo(this, target);
      else pokeCombo(this, target);
    }
    const reach = me.stats.attackRange + target.radius;
    if (full && d > reach + 0.8 && d < reach + 5 && target.hp <= estimateBasicHit(me, target) * 1.6 && view.skillReady("flash") && !view.busy() && this.inMood(MOOD_FLASHKILL, this.prof.flashKill)) {
      const ux = (target.pos.x - me.pos.x) / d;
      const uy = (target.pos.y - me.pos.y) / d;
      scratch.x = me.pos.x + ux * 5;
      scratch.y = me.pos.y + uy * 5;
      if (view.walkable(scratch) && (this.diving || !view.enemyStructureCovering(scratch, 0))) {
        this.act.castDir("flash", ux, uy);
        this.act.forget();
      }
    }
    if (this.ranged) this.kite(target);
    else this.act.attack(target.id);
  }

  meleeThreat(): Unit | null {
    let pick: Unit | null = null;
    let best = Infinity;
    for (const foe of this.foes) {
      if (foe.stats.attackRange >= 4) continue;
      const d = dist(this.me.pos.x, this.me.pos.y, foe.pos.x, foe.pos.y);
      if (d < foe.stats.attackRange + 2.4 && d < best) {
        best = d;
        pick = foe;
      }
    }
    return pick;
  }

  kite(target: Unit): void {
    const view = this.v;
    const me = this.me;
    if (!this.prof.orbwalk || view.attackWindup()) {
      this.act.attack(target.id);
      return;
    }
    const cooldown = view.attackCooldown();
    const threat = this.meleeThreat();
    if (!threat || cooldown <= this.interval * 0.7) {
      this.act.attack(target.id);
      return;
    }
    let dx = me.pos.x - threat.pos.x;
    let dy = me.pos.y - threat.pos.y;
    const len = Math.hypot(dx, dy) || 1;
    const homeDist = dist(this.home.x, this.home.y, me.pos.x, me.pos.y) || 1;
    dx = dx / len + ((this.home.x - me.pos.x) / homeDist) * 0.5;
    dy = dy / len + ((this.home.y - me.pos.y) / homeDist) * 0.5;
    const total = Math.hypot(dx, dy) || 1;
    scratch.x = me.pos.x + (dx / total) * 2;
    scratch.y = me.pos.y + (dy / total) * 2;
    if (!view.walkable(scratch) || view.enemyStructureCovering(scratch, 0)) {
      this.act.attack(target.id);
      return;
    }
    this.act.moveDir(dx / total, dy / total);
  }

  assist(): boolean {
    if (this.hpR < 0.5) return false;
    const view = this.v;
    const me = this.me;
    const task = this.brain.taskOf(this.heroId);
    const laning = this.brain.phase === "lane" && task.kind === "lane";
    const maxDist = laning ? 16 : 30;
    let pick: Unit | null = null;
    let best = Infinity;
    for (const ally of view.alliedHeroes()) {
      if (ally === me || !ally.inCombat) continue;
      const d = dist(me.pos.x, me.pos.y, ally.pos.x, ally.pos.y);
      if (d < 7) {
        if (ally.id === this.assistId) {
          this.assistId = -1;
          this.assistBanUntil = this.time + 6;
        }
        continue;
      }
      if (d > maxDist || d >= best) continue;
      let fighting = false;
      for (const foe of this.foesAll) {
        if (dist(foe.pos.x, foe.pos.y, ally.pos.x, ally.pos.y) < 11) fighting = true;
      }
      if (fighting) {
        best = d;
        pick = ally;
      }
    }
    if (!pick) return false;
    const now = this.time;
    if (pick.id === this.assistId && now < this.assistUntil) {
      if (this.advantageAt(pick.pos.x, pick.pos.y) < 0.8) {
        this.assistUntil = 0;
        this.assistBanUntil = now + 3;
        return false;
      }
    } else {
      if (now < this.assistBanUntil || (!laning && !this.inMood(MOOD_TEAMWORK, this.prof.teamwork))) return false;
      if (this.advantageAt(pick.pos.x, pick.pos.y) < 1.05 || view.enemyStructureCovering(pick.pos, 1)) {
        this.assistBanUntil = now + 3;
        return false;
      }
      this.assistId = pick.id;
      this.assistUntil = now + 2.5;
    }
    this.travel(pick.pos.x, pick.pos.y, 2.5);
    this.label = "assist";
    return true;
  }
}

type LaneName2 = "top" | "mid" | "bot";

/** Bot factory (original `RV`/`EV`, bundle 71922). */
export function makeHeroBot(view: BotView): HeroBot {
  return new HeroBot(view);
}
