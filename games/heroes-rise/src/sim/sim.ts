import { economy, waves, HERO_IDS } from "../data/index";
import { addBuff, aggregateStats, hasBuff, removeBuffsById, tickBuffs } from "./buffs";
import { tickAreas } from "./areas";
import { campTick, initCamps } from "./camps";
import { tickAttackProgress } from "./combat";
import { tryCast } from "./cast";
import { makeCore, makeHero, makeTower } from "./entities";
import { fx } from "./events";
import { fountainTick, recomputeInvulnerability, updateBlessing as updateBlessingTick } from "./lifecycle";
import { cancelWindup, freeMove, moveToPoint, setFreeDir, stopMove, tickDash } from "./movement";
import { tickProjectiles } from "./projectiles";
import { RNG } from "./rng";
import { separation } from "./separation";
import { Scheduler } from "./scheduler";
import { buildMap } from "./map";
import { Grid } from "./grid";
import { Nav } from "./nav";
import { attackCommand, heroAttackTick, minionUpdate, monsterUpdate, structureUpdate } from "./targeting";
import { HeroView } from "./bots/view";
import { makeHeroBot } from "./bots/heroBot";
import { buyItem, sellItem, simAutoBuy } from "./shop";
import { rebuildHooks } from "./itemHooks";
import "./kits";
import type { Lane as LaneClass } from "./map";
import type { BotController, BotView, CampRT, CastRequest, MapRT, Projectile, Sim, SimConfig, SimEvent, SimOpts, Area, TowerSlots, Unit } from "./types";
import { updateVision } from "./vision";
import { waveTimer } from "./waves";
import { respawnHero } from "./economy";

const TICK_RATE = 30;
const DT = 1 / TICK_RATE;
const VISION_INTERVAL = 6;
const PASSIVE_GOLD_DELAY = 10;
const COMBAT_WINDOW = 5;
const AUTOBUY_INTERVAL = 15;
const BOT_THINK_INTERVAL = 0.2;
const BOT_STREAM_SEED_MIX = 1540483477;

export { DT as STEP_DT, TICK_RATE };

/** Bot difficulty naming per team (original `WG`): the enemy side plays the
 * raw difficulty, the player side always "normal". */
function viewDifficulty(difficulty: string, team: number): string {
  return difficulty === "easy" ? (team === 1 ? "novice" : "easy") : team === 1 ? difficulty : "normal";
}

class World implements Sim {
  state: Sim["state"];
  config: SimConfig;
  opts: SimOpts;
  map: MapRT;
  nav: Nav;
  grid = new Grid();
  rng: RNG;
  scheduler = new Scheduler();
  units: Unit[] = [];
  heroes: Unit[] = [];
  projectiles: Projectile[] = [];
  areas: Area[] = [];
  cones = [];
  byId = new Map<number, Unit>();
  lanes: Record<"top" | "mid" | "bot", LaneClass>;
  towers: [TowerSlots, TowerSlots];
  cores: Unit[];
  camps: CampRT[] = [];
  lastSeen: [{ x: number; y: number; time: number }[], { x: number; y: number; time: number }[]];
  superAnnounced: [{ top: boolean; mid: boolean; bot: boolean }, { top: boolean; mid: boolean; bot: boolean }];
  firstBlood = false;
  nextWaveAt = waves.firstAt;
  buffSeq = 0;
  events: SimEvent[] = [];
  nextId = 1;
  frozen = false;
  views = new Map<number, BotView>();

  constructor(config: SimConfig, opts: SimOpts = {}) {
    const playerHero = (HERO_IDS as readonly string[]).includes(config.playerHero) ? config.playerHero : HERO_IDS[0];
    this.config = { ...config, playerHero };
    this.opts = opts;
    this.map = buildMap();
    this.nav = new Nav(this.map);
    this.rng = new RNG(config.seed);
    this.lanes = this.map.lanes;
    this.state = {
      time: 0,
      tick: 0,
      config: this.config,
      map: this.map,
      units: this.units,
      heroes: this.heroes,
      projectiles: this.projectiles,
      areas: this.areas,
      teams: [
        { kills: 0, towersDestroyed: 0, gold: 0, blessingLeft: 0 },
        { kills: 0, towersDestroyed: 0, gold: 0, blessingLeft: 0 },
      ],
      camps: this.map.camps.map((c) => ({ campId: c.id, alive: false, respawnIn: c.firstSpawn })),
      playerId: -1,
      nextWaveIn: waves.firstAt,
      wave: 0,
      over: false,
      winner: null,
    };
    const emptySlots = (): TowerSlots => ({ top: [null, null, null], mid: [null, null, null], bot: [null, null, null] });
    this.towers = [emptySlots(), emptySlots()];
    this.superAnnounced = [
      { top: false, mid: false, bot: false },
      { top: false, mid: false, bot: false },
    ];
    const blankSnapshot = () => Array.from({ length: 10 }, () => ({ x: 0, y: 0, time: -999 }));
    this.lastSeen = [blankSnapshot(), blankSnapshot()];
    const heroOrder = [this.config.playerHero, ...HERO_IDS.filter((h) => h !== this.config.playerHero)];
    for (const team of [0, 1] as const) {
      heroOrder.forEach((heroId, index) => {
        const hero = makeHero(this, team * 5 + index, team, heroId as (typeof HERO_IDS)[number], team === 0 && index === 0);
        this.addUnit(hero);
        this.heroes.push(hero);
        this.state.teams[team].gold += hero.goldEarned!;
        if (hero.isPlayer) this.state.playerId = hero.id;
      });
    }
    for (const def of this.map.towers) {
      const tower = makeTower(this, def);
      this.towers[def.team][def.lane][def.tier - 1] = tower;
      this.addUnit(tower);
      this.nav.addObstacle(tower.id, tower.pos.x, tower.pos.y, tower.radius);
    }
    const cores = this.map.bases.map((base) => {
      const core = makeCore(this, base);
      this.addUnit(core);
      this.nav.addObstacle(core.id, core.pos.x, core.pos.y, core.radius);
      return core;
    });
    this.cores = [cores[0], cores[1]];
    recomputeInvulnerability(this);
    initCamps(this);
    for (const hero of this.heroes) {
      rebuildHooks(this, hero);
      aggregateStats(this, hero);
      hero.hp = hero.stats.maxHp;
      hero.mana = hero.stats.maxMana;
      for (const hook of hero.h!.hooks) hook.onSpawn && hook.onSpawn(this, hero);
    }
    // Stream 2: one fork per hero view, in constructor hero order.
    const botStream = new RNG((config.seed ^ BOT_STREAM_SEED_MIX) >>> 0);
    for (const hero of this.heroes) {
      this.views.set(hero.id, new HeroView(this, hero, viewDifficulty(config.difficulty, hero.team), botStream.fork()));
      if (!opts.noBots && (!(hero.isPlayer) || config.autoPlay)) this.setBotControl(hero.id, true);
    }
    this.grid.rebuild(this.units);
    updateVision(this);
    this.emit({ type: "announce", key: "match_start", team: 2 });
  }

  get time(): number {
    return this.state.time;
  }

  step(): void {
    const state = this.state;
    state.tick++;
    state.time = state.tick * DT;
    if (state.over) {
      this.freeze();
      return;
    }
    const dt = DT;
    const units = this.units;
    this.scheduler.run(state.time);
    waveTimer(this);
    campTick(this);
    updateBlessingTick(this, dt);
    const coin = this.rng.next();
    const forward = coin < 0.5;
    const botOrder = ((coin * 4) | 0) % 2 === 0;
    this.grid.rebuild(units);
    this.runBots(botOrder);
    const count = units.length;
    for (let i = 0; i < count; i++) {
      const u = units[i];
      u.prevPos.x = u.pos.x;
      u.prevPos.y = u.pos.y;
      u.rt.moved = false;
    }
    for (let i = 0; i < count; i++) {
      const u = units[forward ? i : count - 1 - i];
      if (u.alive) tickBuffs(this, u, dt);
      switch (u.kind) {
        case "hero":
          heroUpdate(this, u, dt);
          break;
        case "minion":
          if (u.alive) minionUpdate(this, u, dt);
          break;
        case "monster":
          if (u.alive) monsterUpdate(this, u, dt);
          break;
        case "tower":
        case "core":
          if (u.alive) structureUpdate(this, u, dt);
          break;
      }
      if (state.over) break;
    }
    this.grid.rebuild(units);
    tickProjectiles(this, dt);
    tickAreas(this, dt);
    separation(this);
    fountainTick(this, dt);
    if (state.tick % VISION_INTERVAL === 0) updateVision(this);
    for (let i = 0; i < units.length; i++) animState(this, units[i]);
    this.removeDead();
  }

  command(unitId: number, cmd: CastRequest & { type: string }): void {
    const unit = this.byId.get(unitId);
    if (!unit || unit.kind !== "hero") return;
    playerCommand(this, unit, cmd);
  }

  drainEvents(): SimEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  getUnit(id: number): Unit | undefined {
    return this.byId.get(id);
  }

  allocId(): number {
    return this.nextId++;
  }

  emit(e: SimEvent): void {
    const events = this.events;
    if (events.length >= 5e4) events.length = 0;
    events.push(e);
  }

  fx(key: string, pos: { x: number; y: number }, team: number, extra?: Record<string, unknown>): void {
    fx(this, key, pos, team, extra);
  }

  schedule(delay: number, fn: () => void): void {
    this.scheduler.at(this.state.time + Math.max(0, delay), fn);
  }

  addUnit(u: Unit): void {
    this.units.push(u);
    this.byId.set(u.id, u);
    this.grid.insert(u);
  }

  botView(id: number): BotView | undefined {
    return this.views.get(id);
  }

  setBotControl(id: number, on: boolean): void {
    const hero = this.byId.get(id);
    const view = this.views.get(id);
    if (!hero || hero.kind !== "hero" || !view) return;
    if (!on) {
      hero.h!.controller = null;
      return;
    }
    const factory = this.opts.botFactory ?? defaultBotFactory;
    hero.h!.controller = factory(view);
    hero.h!.nextThink = Math.max(0.5, this.state.time) + (hero.h!.index % 5) * 0.04;
  }

  runBots(order: boolean): void {
    const now = this.state.time;
    const heroes = this.heroes;
    for (let i = 0; i < heroes.length; i++) {
      const hero = heroes[order ? i : heroes.length - 1 - i];
      const controller = hero.h!.controller;
      if (!controller || now < hero.h!.nextThink) continue;
      hero.h!.nextThink = now + (controller.interval ?? BOT_THINK_INTERVAL);
      const view = this.views.get(hero.id);
      if (view) controller.think(view);
    }
  }

  updateBlessing(dt: number): void {
    updateBlessingTick(this, dt);
  }

  removeDead(): void {
    const units = this.units;
    let out = 0;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u.alive && (u.kind === "minion" || u.kind === "monster" || u.kind === "tower")) {
        this.byId.delete(u.id);
        continue;
      }
      units[out++] = u;
    }
    units.length = out;
  }

  freeze(): void {
    if (this.frozen) return;
    this.frozen = true;
    for (const u of this.units) {
      u.prevPos.x = u.pos.x;
      u.prevPos.y = u.pos.y;
    }
    for (const p of this.projectiles) {
      p.prevPos.x = p.pos.x;
      p.prevPos.y = p.pos.y;
    }
  }
}

function defaultBotFactory(view: BotView): BotController {
  return makeHeroBot(view);
}

/** Anim state per unit (original `qV`, bundle 72699). */
function animState(sim: Sim, u: Unit): void {
  if (!u.alive) return;
  const rt = u.rt;
  const now = sim.state.time;
  if (rt.airborne) {
    setAnim(u, "airborne", rt.airborne.startTime, rt.airborne.duration);
    return;
  }
  if (rt.stunned) {
    if (u.anim !== "stunned") setAnim(u, "stunned", now, 0);
    return;
  }
  const dash = rt.dash;
  if (dash && dash.anim) {
    setAnim(u, dash.anim, dash.startTime, dash.dur);
    return;
  }
  if (rt.act !== null) {
    if (now >= rt.actUntil || (rt.moved && rt.actMoveCancel)) rt.act = null;
    else {
      setAnim(u, rt.act, rt.actStart, rt.actDur);
      return;
    }
  }
  const anim = rt.moved ? "move" : "idle";
  if (u.anim !== anim) setAnim(u, anim, now, 0);
}

function setAnim(u: Unit, anim: string, start: number, dur: number): void {
  if (u.anim === anim && u.animStart === start) return;
  u.anim = anim;
  u.animStart = start;
  u.animDur = dur;
}

const SKILL_SLOTS = ["s1", "s2", "ult", "recall", "heal", "flash"] as const;

/** Hero per-tick update (original `Cj`, bundle 75223). No abilities yet. */
function heroUpdate(sim: Sim, hero: Unit, dt: number): void {
  const state = sim.state;
  const now = state.time;
  const h = hero.h!;
  const rt = hero.rt;
  if (now >= PASSIVE_GOLD_DELAY) {
    h.goldFrac += economy.passiveGold * dt;
    if (h.goldFrac >= 1) {
      const whole = Math.floor(h.goldFrac);
      h.goldFrac -= whole;
      hero.gold! += whole;
      hero.goldEarned! += whole;
      state.teams[hero.team].gold += whole;
    }
  }
  for (const slot of SKILL_SLOTS) {
    const skill = hero.skills![slot];
    if (skill.cd > 0) skill.cd = skill.cd > dt ? skill.cd - dt : 0;
  }
  hero.inCombat = now - h.lastCombatTime < COMBAT_WINDOW;
  if (hero.autoBuy && (state.tick + h.index) % AUTOBUY_INTERVAL === 0) simAutoBuy(sim, hero);
  if (!hero.alive) {
    hero.respawnIn! -= dt;
    if (hero.respawnIn! <= 1e-9) respawnHero(sim, hero);
    return;
  }
  const stats = hero.stats;
  if (hero.hp < stats.maxHp) hero.hp = Math.min(stats.maxHp, hero.hp + stats.hpRegen * dt);
  if (hero.mana < stats.maxMana) hero.mana = Math.min(stats.maxMana, hero.mana + stats.manaRegen * dt);
  const blessingLeft = state.teams[hero.team].blessingLeft;
  if (blessingLeft > 0.05 && !hasBuff(hero, "star_blessing")) {
    addBuff(sim, hero, "star_blessing", { duration: blessingLeft, key: "team" });
  }
  for (const hook of h.hooks) hook.onTick && hook.onTick(sim, hero, dt);
  tickAttackProgress(sim, hero, dt);
  if (rt.dash) {
    tickDash(sim, hero, dt);
    return;
  }
  if (!(rt.stunned || now < rt.lockUntil)) {
    if (h.pendingCast) {
      const pending = h.pendingCast;
      h.pendingCast = null;
      if (now <= h.pendingUntil) {
        tryCast(sim, hero, pending, true);
        if (now < rt.lockUntil || rt.dash !== null) return;
      }
    }
    if (h.atkOrder) {
      heroAttackTick(sim, hero, dt);
      return;
    }
    if (rt.windupLeft > 0 || rt.rooted || rt.moveMode === 0) return;
    freeMove(sim, hero, dt);
  }
}

/** Player commands (original `Aj`, bundle 75163): buy/sell/autoBuy work any
 * time (even dead), the rest only while alive. */
function playerCommand(sim: Sim, hero: Unit, cmd: CastRequest & { type: string }): void {
  if (sim.state.over) return;
  if (cmd.type === "buy") {
    buyItem(sim, hero, (cmd as unknown as { itemId: string }).itemId);
    return;
  }
  if (cmd.type === "sell") {
    sellItem(sim, hero, (cmd as unknown as { index: number }).index);
    return;
  }
  if (cmd.type === "autoBuy") {
    hero.autoBuy = (cmd as unknown as { enabled: boolean }).enabled === true;
    return;
  }
  if (!hero.alive) return;
  const rt = hero.rt;
  switch (cmd.type) {
    case "move": {
      const dir = cmd.dir;
      const len = dir ? Math.hypot(dir.x, dir.y) : 0;
      if (!(len > 0.05)) {
        if (rt.moveMode === 1) stopMove(hero);
        return;
      }
      clearAttackOrder(sim, hero);
      setFreeDir(hero, dir!.x / len, dir!.y / len);
      return;
    }
    case "moveTo": {
      const pos = cmd.pos;
      // Original `Yc` guard: non-finite positions are ignored (bundle 75190).
      if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
      clearAttackOrder(sim, hero);
      moveToPoint(sim, hero, pos.x, pos.y);
      return;
    }
    case "stop":
      stopMove(hero);
      hero.h!.atkOrder = false;
      hero.h!.pendingCast = null;
      hero.targetId = -1;
      cancelWindup(hero);
      return;
    case "attack":
      attackCommand(sim, hero, cmd.targetId);
      return;
    case "cast":
      tryCast(sim, hero, cmd);
      return;
    default:
      return;
  }
}

/** Move/attack-translation housekeeping (original `D6`). */
function clearAttackOrder(sim: Sim, hero: Unit): void {
  hero.h!.atkOrder = false;
  hero.targetId = -1;
  cancelWindup(hero);
  if (hasBuff(hero, "recall")) removeBuffsById(sim, hero, "recall");
}

export function createSim(config: SimConfig, opts: SimOpts = {}): Sim {
  return new World(config, opts);
}
