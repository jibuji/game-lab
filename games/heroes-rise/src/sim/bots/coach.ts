import { animSkills, difficultyProfiles, heroes, monsters, teamAI } from "../../data/index";
import { skillLevels } from "../entities";
import type { BotView, LaneName, Sim, Unit } from "../types";
import { LaneGeo } from "./laneGeo";
import { dist } from "./estimators";

const LANES: LaneName[] = ["top", "mid", "bot"];
const THREAT_HERO_RADIUS = 20;
const THREAT_MINION_RADIUS = 10;
const FOE_HERO_LATERAL = 10;
const ENEMY_ASSUMED_CDR = 0.1;

type Slot = "s1" | "s2" | "ult";

export interface LaneTask {
  kind: "lane" | "push" | "defend" | "jungle" | "epic";
  lane: LaneName;
  campId: number;
}

export interface LaneState {
  lane: LaneName;
  allyFront: number;
  enemyFront: number;
  allyMinions: number;
  enemyMinions: number;
  ownStruct: Unit;
  ownP: number;
  foeStruct: Unit;
  foeP: number;
  foeTowers: number;
  ownTowers: number;
  threatHeroes: number;
  threatMinions: number;
  threat: number;
  foeHeroes: number;
  threatUntil: number;
  threatSeen: number;
  atFoeStruct: boolean;
}

/** Team coach (original `yV`, bundle 70816): lane fronts/threats, phase,
 * push lane, squads, epic calls, per-hero task assignment. One instance per
 * team, cached per sim state (original `vV`, bundle 71199). */
export class TeamCoach {
  team: number;
  enemyTeam: number;
  geo: LaneGeo;
  profile: (typeof difficultyProfiles)["normal"];
  phase: "lane" | "mid" | "late" = "lane";
  lanes: Record<LaneName, LaneState>;
  tasks = new Map<string, LaneTask>();
  pushLane: LaneName = "mid";
  aliveAllies = 5;
  aliveFoes = 5;
  turtle = false;
  epicCamp = -1;
  focusId = -1;
  massLane: LaneName | null = null;
  massAt = -99;
  squadLane: LaneName | null = null;
  squadUntil = 0;
  nextSquadAt = 0;
  focusUntil = 0;
  epicSince = 0;
  epicRetryAt = 0;
  epicLastHp = new Map<number, number>();
  nextUpdate = -1;
  lastTime = -1;
  casts = new Map<number, Record<Slot, number>>();
  castStamp = new Map<number, number>();
  defendHold = new Map<string, { lane: LaneName; until: number }>();

  constructor(view: BotView) {
    this.team = view.team;
    this.enemyTeam = view.enemyTeam;
    this.geo = laneGeoFor(view.map);
    this.profile = difficultyProfiles[view.difficulty as "normal"];
    const ownCore = view.alliedStructures().find((s) => s.kind === "core");
    const foeCore = view.enemyStructures().find((s) => s.kind === "core");
    const make = (lane: LaneName): LaneState => ({
      lane,
      allyFront: -1,
      enemyFront: -1,
      allyMinions: 0,
      enemyMinions: 0,
      ownStruct: ownCore!,
      ownP: 0,
      foeStruct: foeCore!,
      foeP: 0,
      foeTowers: 3,
      ownTowers: 3,
      threatHeroes: 0,
      threatMinions: 0,
      threat: 0,
      foeHeroes: 0,
      threatUntil: -1,
      threatSeen: 0,
      atFoeStruct: false,
    });
    this.lanes = { top: make("top"), mid: make("mid"), bot: make("bot") };
  }

  /** Track visible enemy cast times via the anim→skill map (original `observe`,
   * bundle 70874). */
  observe(view: BotView): void {
    if (view.time === this.lastTime) return;
    this.lastTime = view.time;
    const board = view.scoreboard();
    for (let i = 0; i < board.length; i++) {
      const hero = board[i];
      if (hero.team === this.team || !hero.alive || !view.canSee(hero)) continue;
      const slot = animSkills[hero.heroId as "panyue"][hero.anim];
      if (!slot) continue;
      const slotName = slot as Slot;
      const stampKey = hero.id * 4 + (slotName === "s1" ? 0 : slotName === "s2" ? 1 : 2);
      if (this.castStamp.get(stampKey) === hero.animStart) continue;
      this.castStamp.set(stampKey, hero.animStart);
      let record = this.casts.get(hero.id);
      if (!record) {
        record = { s1: -999, s2: -999, ult: -999 };
        this.casts.set(hero.id, record);
      }
      record[slotName] = hero.animStart;
    }
  }

  /** Enemy skill readiness from observed cast times, assuming CDR 10%
   * (original `enemyReady`, bundle 70892). */
  enemyReady(hero: Unit, slot: Slot, now: number): boolean {
    const level = skillLevels(hero.level!)[slot];
    if (level <= 0) return false;
    const record = this.casts.get(hero.id);
    if (!record) return true;
    const cd = heroes[hero.heroId as "panyue"].skills[slot].cooldown[level - 1] * (1 - ENEMY_ASSUMED_CDR);
    return now - record[slot] >= cd;
  }

  update(view: BotView): void {
    this.observe(view);
    if (view.time < this.nextUpdate) return;
    this.nextUpdate = view.time + teamAI.teamTick;
    this.refreshLanes(view);
    this.refreshPhase(view);
    this.choosePushLane(view);
    this.refreshEpic(view);
    this.refreshSquad(view);
    this.assign(view);
    if (view.time >= this.focusUntil) this.focusId = -1;
  }

  taskOf(heroId: string): LaneTask {
    return this.tasks.get(heroId) ?? { kind: "lane", lane: "mid", campId: -1 };
  }

  callFocus(id: number, at: number): void {
    this.focusId = id;
    this.focusUntil = at + 2.5;
  }

  refreshLanes(view: BotView): void {
    const geo = this.geo;
    const team = this.team;
    for (const lane of LANES) {
      const c = this.lanes[lane];
      c.allyFront = -1;
      c.enemyFront = -1;
      c.allyMinions = 0;
      c.enemyMinions = 0;
      c.threatHeroes = 0;
      c.threatMinions = 0;
      c.foeHeroes = 0;
      c.atFoeStruct = false;
      c.ownTowers = 0;
      c.foeTowers = 0;
    }
    let ownCore: Unit | null = null;
    let foeCore: Unit | null = null;
    const minOwnTier: Record<LaneName, number> = { top: 9, mid: 9, bot: 9 };
    const minFoeTier: Record<LaneName, number> = { top: 9, mid: 9, bot: 9 };
    for (const s of view.alliedStructures()) {
      if (s.kind === "core") {
        ownCore = s;
        continue;
      }
      const c = this.lanes[s.lane as LaneName];
      c.ownTowers++;
      if (s.tier! < minOwnTier[s.lane as LaneName]) {
        minOwnTier[s.lane as LaneName] = s.tier!;
        c.ownStruct = s;
      }
    }
    for (const s of view.enemyStructures()) {
      if (s.kind === "core") {
        foeCore = s;
        continue;
      }
      const c = this.lanes[s.lane as LaneName];
      c.foeTowers++;
      if (s.tier! < minFoeTier[s.lane as LaneName]) {
        minFoeTier[s.lane as LaneName] = s.tier!;
        c.foeStruct = s;
      }
    }
    for (const lane of LANES) {
      const c = this.lanes[lane];
      if (c.ownTowers === 0 && ownCore) c.ownStruct = ownCore;
      if (c.foeTowers === 0 && foeCore) c.foeStruct = foeCore;
      c.ownP = geo.prog(team, lane, c.ownStruct.pos.x, c.ownStruct.pos.y);
      c.foeP = geo.prog(team, lane, c.foeStruct.pos.x, c.foeStruct.pos.y);
    }
    for (const u of view.allies()) {
      if (u.kind !== "minion") continue;
      const c = this.lanes[u.lane as LaneName];
      const p = geo.prog(team, u.lane as LaneName, u.pos.x, u.pos.y);
      c.allyMinions++;
      if (p > c.allyFront) c.allyFront = p;
      if (dist(u.pos.x, u.pos.y, c.foeStruct.pos.x, c.foeStruct.pos.y) <= c.foeStruct.stats.attackRange) c.atFoeStruct = true;
    }
    for (const u of view.enemies()) {
      if (u.kind === "minion") {
        const c = this.lanes[u.lane as LaneName];
        const p = geo.prog(team, u.lane as LaneName, u.pos.x, u.pos.y);
        c.enemyMinions++;
        if (c.enemyFront < 0 || p < c.enemyFront) c.enemyFront = p;
        if (dist(u.pos.x, u.pos.y, c.ownStruct.pos.x, c.ownStruct.pos.y) <= THREAT_MINION_RADIUS) c.threatMinions++;
      } else if (u.kind === "hero") {
        const lane = geo.nearestLane(u.pos.x, u.pos.y);
        if (geo.lateral < FOE_HERO_LATERAL) this.lanes[lane].foeHeroes++;
        for (const l of LANES) {
          const c = this.lanes[l];
          if (dist(u.pos.x, u.pos.y, c.ownStruct.pos.x, c.ownStruct.pos.y) <= THREAT_HERO_RADIUS) c.threatHeroes++;
        }
      }
    }
    for (const lane of LANES) {
      const c = this.lanes[lane];
      if (c.threatHeroes >= 2) {
        c.threatUntil = view.time + teamAI.threatHold;
        c.threatSeen = c.threatHeroes;
      } else if (view.time < c.threatUntil && c.threatHeroes < c.threatSeen) {
        c.threatHeroes = c.threatSeen;
      }
      const recentlyHit = view.time - c.ownStruct.lastHitTime < 3 ? 1 : 0;
      c.threat = c.threatHeroes * 2 + Math.min(c.threatMinions, 6) * 0.35 + recentlyHit;
      if (c.foeHeroes >= 3) {
        this.massLane = lane;
        this.massAt = view.time;
      }
    }
    if (this.massLane) {
      for (const lane of LANES) {
        if (lane !== this.massLane && this.massAt === view.time) this.lanes[lane].threatUntil = -1;
      }
    }
  }

  refreshPhase(view: BotView): void {
    const state = view.state;
    const board = view.scoreboard();
    let aliveAllies = 0;
    let aliveFoes = 0;
    for (let i = 0; i < board.length; i++) {
      if (!board[i].alive) continue;
      if (board[i].team === this.team) aliveAllies++;
      else aliveFoes++;
    }
    this.aliveAllies = aliveAllies;
    this.aliveFoes = aliveFoes;
    if (aliveAllies <= aliveFoes - 2) this.turtle = true;
    else if (aliveAllies >= aliveFoes) this.turtle = false;
    const towersDown = state.teams[0].towersDestroyed + state.teams[1].towersDestroyed;
    if (this.phase === "lane" && (view.time >= teamAI.laneEnd || (towersDown >= 1 && view.time >= teamAI.laneEnd * 0.7))) this.phase = "mid";
    if (this.phase !== "late" && (view.time >= teamAI.lateStart || (towersDown >= 5 && view.time >= teamAI.lateStart * 0.8))) this.phase = "late";
  }

  choosePushLane(view: BotView): void {
    let pick = this.pushLane;
    let best = -Infinity;
    for (const lane of LANES) {
      const c = this.lanes[lane];
      const hpFrac = c.foeStruct.hp / c.foeStruct.stats.maxHp;
      let score = (3 - c.foeTowers) * 1.2 + (1 - hpFrac) * 1.2;
      if (lane === "mid") score += 0.6;
      if (c.allyFront >= 0) score += (c.allyFront - this.geo.total(lane) * 0.5) / 30;
      if (c.atFoeStruct) score += 0.8;
      if (lane === this.pushLane) score += 1.2;
      if (c.ownTowers === 0) score -= 0.5;
      if (lane === this.massLane && view.time - this.massAt < teamAI.massMemory) score += 3;
      if (score > best) {
        best = score;
        pick = lane;
      }
    }
    this.pushLane = pick;
  }

  epicMonster(view: BotView, campId: number): Unit | null {
    for (const m of view.monsters()) if (m.campId === campId) return m;
    return null;
  }

  refreshEpic(view: BotView): void {
    const now = view.time;
    if (this.epicCamp >= 0) {
      if (!this.epicMonster(view, this.epicCamp) || now - this.epicSince > 50 || this.turtle) {
        this.epicCamp = -1;
        this.epicRetryAt = now + 12;
      }
      return;
    }
    if (now < this.epicRetryAt || this.turtle || now < 140) return;
    this.epicRetryAt = now + 4;
    const board = view.scoreboard();
    for (const camp of view.map.camps) {
      if (!monsters[camp.monsterType].epic) continue;
      const epic = this.epicMonster(view, camp.id);
      if (!epic) {
        this.epicLastHp.delete(camp.id);
        continue;
      }
      const isColossus = camp.monsterType === "star_colossus";
      const need = isColossus ? teamAI.colossusHeroes : teamAI.drakeHeroes;
      const needLevel = isColossus ? teamAI.colossusLevel : teamAI.drakeLevel;
      let count = 0;
      let levelSum = 0;
      for (let i = 0; i < board.length; i++) {
        const hero = board[i];
        if (hero.team !== this.team || !hero.alive || hero.hp < hero.stats.maxHp * 0.55) continue;
        if (dist(hero.pos.x, hero.pos.y, camp.pos.x, camp.pos.y) > (view.botControlled(hero) ? 48 : 14)) continue;
        count++;
        levelSum += hero.level!;
      }
      if (count < need || levelSum / count < needLevel) continue;
      let foesNear = 0;
      for (const foe of view.enemyHeroes()) if (dist(foe.pos.x, foe.pos.y, camp.pos.x, camp.pos.y) < 20) foesNear++;
      const prevHp = this.epicLastHp.get(camp.id) ?? epic.hp;
      this.epicLastHp.set(camp.id, epic.hp);
      const contested = epic.hp < prevHp - 1 && epic.hp < epic.stats.maxHp * 0.9;
      const aliveDelta = this.aliveAllies - this.aliveFoes;
      let go = false;
      if (contested) go = this.profile.teamwork >= 0.9 && count >= need + 1;
      else if (foesNear >= count) go = false;
      else if (aliveDelta >= 1) go = true;
      else if (this.phase !== "lane" && aliveDelta >= 0) go = view.rng.chance(0.25 * this.profile.teamwork);
      if (go) {
        this.epicCamp = camp.id;
        this.epicSince = now;
        return;
      }
    }
  }

  refreshSquad(view: BotView): void {
    const now = view.time;
    if (this.phase !== "mid" || this.turtle || this.epicCamp >= 0) {
      this.squadLane = null;
      if (this.phase === "lane") this.nextSquadAt = now + 5;
      return;
    }
    if (this.squadLane) {
      const c = this.lanes[this.squadLane];
      if (now >= this.squadUntil || c.foeTowers < 3 || this.lanes.mid.threat >= 3) {
        this.squadLane = null;
        this.nextSquadAt = now + teamAI.squadRest * (1.3 - 0.5 * this.profile.teamwork);
      }
      return;
    }
    if (now < this.nextSquadAt) return;
    let pick: LaneName | null = null;
    let best = -Infinity;
    for (const lane of ["top", "bot"] as LaneName[]) {
      const c = this.lanes[lane];
      if (c.foeTowers < 3) continue;
      let score = (1 - c.foeStruct.hp / c.foeStruct.stats.maxHp) * 2 + view.rng.range(0, 1);
      if (c.allyFront >= 0) score += (c.allyFront - this.geo.total(lane) * 0.5) / 25;
      score += c.foeHeroes * 0.3;
      if (score > best) {
        best = score;
        pick = lane;
      }
    }
    if (!pick) {
      this.nextSquadAt = now + 10;
      return;
    }
    this.squadLane = pick;
    this.squadUntil = now + teamAI.squadTime;
  }

  assign(view: BotView): void {
    const board = view.scoreboard();
    const allies: Unit[] = [];
    for (let i = 0; i < board.length; i++) if (board[i].team === this.team) allies.push(board[i]);
    const isBot = (hero: Unit) => view.botControlled(hero);
    const aliveDelta = this.aliveAllies - this.aliveFoes;
    const pushTogether = this.phase !== "lane" && aliveDelta >= 2;
    for (const hero of allies) {
      let task: LaneTask;
      const lane = hero.lane === "jungle" ? "mid" : (hero.lane as LaneName);
      if (this.phase === "late" || pushTogether) task = { kind: "push", lane: this.pushLane, campId: -1 };
      else if (this.squadLane && (hero.lane === "jungle" || hero.lane === "mid")) task = { kind: "push", lane: this.squadLane, campId: -1 };
      else if (hero.lane === "jungle") task = { kind: "jungle", lane, campId: -1 };
      else if (this.phase === "mid" && this.lanes[lane].foeTowers < 3) task = { kind: "push", lane: this.pushLane, campId: -1 };
      else task = { kind: "lane", lane, campId: -1 };
      this.tasks.set(hero.heroId!, task);
    }
    if (this.turtle) {
      let defendLane = this.pushLane;
      let worst = 0;
      for (const lane of LANES) {
        if (this.lanes[lane].threat > worst) {
          worst = this.lanes[lane].threat;
          defendLane = lane;
        }
      }
      for (const hero of allies) {
        const task = this.tasks.get(hero.heroId!);
        if (task && task.kind === "push") {
          this.tasks.set(hero.heroId!, { kind: "defend", lane: worst > 0 ? defendLane : task.lane, campId: -1 });
        }
      }
    }
    const assigned = new Set<string>();
    const byThreat = [...LANES].sort((a, b) => this.lanes[b].threat - this.lanes[a].threat);
    for (const lane of byThreat) {
      const c = this.lanes[lane];
      if (c.threat < 1.2) continue;
      const highGround = c.ownStruct.kind === "core" || (c.ownStruct.kind === "tower" && c.ownStruct.tier === 3);
      let need: number;
      if (this.phase === "lane") {
        let lanerNear = false;
        for (const hero of allies) {
          if (hero.alive && hero.lane === lane && dist(hero.pos.x, hero.pos.y, c.ownStruct.pos.x, c.ownStruct.pos.y) < 24) lanerNear = true;
        }
        need = lanerNear ? 0 : 1;
      } else {
        need = c.threatHeroes > 0 ? c.threatHeroes + (highGround ? 1 : 0) : c.threatMinions >= 3 ? 1 : 0;
        if (highGround && c.threatHeroes >= 2) need = 5;
      }
      for (const hero of allies) {
        if (hero.alive && !isBot(hero) && dist(hero.pos.x, hero.pos.y, c.ownStruct.pos.x, c.ownStruct.pos.y) < 18) need--;
      }
      if (need <= 0) continue;
      const candidates = allies
        .filter((hero) => hero.alive && isBot(hero) && !assigned.has(hero.heroId!))
        .sort((a, b) => dist(a.pos.x, a.pos.y, c.ownStruct.pos.x, c.ownStruct.pos.y) - dist(b.pos.x, b.pos.y, c.ownStruct.pos.x, c.ownStruct.pos.y));
      for (const hero of candidates) {
        if (need <= 0) break;
        const heroDist = dist(hero.pos.x, hero.pos.y, c.ownStruct.pos.x, c.ownStruct.pos.y);
        if ((this.phase === "lane" && hero.lane !== "jungle" && hero.lane !== lane) || (heroDist > 70 && !highGround)) continue;
        this.tasks.set(hero.heroId!, { kind: "defend", lane, campId: -1 });
        this.defendHold.set(hero.heroId!, { lane, until: view.time + teamAI.defendHold });
        assigned.add(hero.heroId!);
        need--;
      }
    }
    for (const hero of allies) {
      const hold = this.defendHold.get(hero.heroId!);
      if (!hold || assigned.has(hero.heroId!) || !hero.alive) continue;
      if (view.time >= hold.until || this.lanes[hold.lane].threat <= 0) {
        this.defendHold.delete(hero.heroId!);
        continue;
      }
      this.tasks.set(hero.heroId!, { kind: "defend", lane: hold.lane, campId: -1 });
      assigned.add(hero.heroId!);
    }
    if (this.epicCamp >= 0) {
      const camp = view.map.camps[this.epicCamp];
      const isColossus = camp.monsterType === "star_colossus";
      const want = (isColossus ? teamAI.colossusHeroes : teamAI.drakeHeroes) + 1;
      const candidates = allies
        .filter(
          (hero) =>
            hero.alive &&
            !assigned.has(hero.heroId!) &&
            hero.hp >= hero.stats.maxHp * 0.5 &&
            dist(hero.pos.x, hero.pos.y, camp.pos.x, camp.pos.y) < (isBot(hero) ? 55 : 14),
        )
        .sort(
          (a, b) =>
            (a.lane === "jungle" ? -100 : 0) +
            dist(a.pos.x, a.pos.y, camp.pos.x, camp.pos.y) -
            ((b.lane === "jungle" ? -100 : 0) + dist(b.pos.x, b.pos.y, camp.pos.x, camp.pos.y)),
        );
      let sent = 0;
      for (const hero of candidates) {
        if (sent >= want) break;
        this.tasks.set(hero.heroId!, { kind: "epic", lane: "mid", campId: this.epicCamp });
        sent++;
      }
      if (sent < (isColossus ? teamAI.colossusHeroes : teamAI.drakeHeroes)) {
        for (const hero of candidates) {
          const task = this.tasks.get(hero.heroId!);
          if (task && task.kind === "epic") {
            this.tasks.set(
              hero.heroId!,
              hero.lane === "jungle" ? { kind: "jungle", lane: "mid", campId: -1 } : { kind: "lane", lane: hero.lane as LaneName, campId: -1 },
            );
          }
        }
        this.epicCamp = -1;
        this.epicRetryAt = view.time + 8;
      }
    }
  }

  /** Push allies already assigned to `lane` (original `pushers`, bundle 71188);
   * a player counts only when near the calling view's hero. */
  pushers(view: BotView, lane: LaneName): number {
    let count = 0;
    for (const hero of view.alliedHeroes()) {
      const task = this.tasks.get(hero.heroId!);
      if (!task || task.kind !== "push" || task.lane !== lane) continue;
      if (!view.botControlled(hero) && dist(hero.pos.x, hero.pos.y, view.hero.pos.x, view.hero.pos.y) > 16) continue;
      count++;
    }
    return count;
  }
}

const geoCache = new WeakMap<Sim["map"], LaneGeo>();
function laneGeoFor(map: Sim["map"]): LaneGeo {
  let geo = geoCache.get(map);
  if (!geo) {
    geo = new LaneGeo(map);
    geoCache.set(map, geo);
  }
  return geo;
}

const coachCache = new WeakMap<Sim["state"], [TeamCoach | null, TeamCoach | null]>();

/** Per-team coach cache (original `vV`, bundle 71199). */
export function coachFor(view: BotView): TeamCoach {
  let pair = coachCache.get(view.state);
  if (!pair) {
    pair = [null, null];
    coachCache.set(view.state, pair);
  }
  let coach = pair[view.team];
  if (!coach) {
    coach = new TeamCoach(view);
    pair[view.team] = coach;
  }
  return coach;
}
