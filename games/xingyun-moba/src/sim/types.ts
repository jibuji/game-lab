import type { HeroDef, MapDef, MonsterDef, StatBlock, Vec } from "../data/index";

export interface Stats {
  maxHp: number;
  maxMana: number;
  ad: number;
  ap: number;
  armor: number;
  mr: number;
  attackSpeed: number;
  moveSpeed: number;
  attackRange: number;
  hpRegen: number;
  manaRegen: number;
  cdr: number;
  lifesteal: number;
  critChance: number;
  critDamage: number;
  armorPen: number;
  magicPen: number;
}

export type DType = "physical" | "magic" | "true";
export type DamageKind = "basic" | "skill" | "proc" | "dot" | "env";
export type UnitKind = "hero" | "minion" | "tower" | "core" | "monster";
export type LaneName = "top" | "mid" | "bot";

export interface DamageMetaT {
  amount: number;
  dtype: string;
  kind: string;
  slot: string | null;
  crit: boolean;
}

export interface AtkSpec {
  windup: number;
  dtype: DType;
  visual: string | null;
  projSpeed: number;
  vsStructure: number;
  vsMinion: number;
}

export interface DashState {
  mode: "dash" | "leap" | "forced";
  dirX: number;
  dirY: number;
  speed: number;
  left: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t: number;
  dur: number;
  startTime: number;
  ignoreWalls: boolean;
  hitRadius: number;
  filter: ((u: Unit) => boolean) | null;
  hitIds: number[];
  onHit: ((u: Unit) => boolean | void) | null;
  onEnd: ((reason: string) => void) | null;
  anim: string | null;
}

export interface Rt {
  navR: number;
  weight: number;
  sight: number;
  base: Stats;
  atk: AtkSpec;
  stunned: boolean;
  rooted: boolean;
  silenced: boolean;
  untargetable: boolean;
  unstoppable: boolean;
  slowImmune: boolean;
  airborne: Buff | null;
  moveMode: number;
  dirX: number;
  dirY: number;
  path: Vec[] | null;
  pathIdx: number;
  goalX: number;
  goalY: number;
  pathTime: number;
  stuck: number;
  moved: boolean;
  pushX: number;
  pushY: number;
  dash: DashState | null;
  atkCd: number;
  windupLeft: number;
  windupTarget: number;
  disarmUntil: number;
  lockUntil: number;
  act: string | null;
  actStart: number;
  actDur: number;
  actUntil: number;
  actMoveCancel: boolean;
  hitHeroTime: number;
  hitHeroId: number;
  revealUntil: number;
  lastAttackerId: number;
  thinkAt: number;
  backdoor: boolean;
}

export interface Buff {
  id: string;
  sourceId: number;
  timeLeft: number;
  duration: number;
  stacks: number;
  value: number;
  key: string;
  maxStacks: number;
  startTime: number;
  tickInterval: number;
  tickLeft: number;
  onTick: ((sim: Sim, unit: Unit, buff: Buff) => void) | null;
  onExpire: ((sim: Sim, unit: Unit, buff: Buff) => void) | null;
  onRemove: ((sim: Sim, unit: Unit, buff: Buff) => void) | null;
}

export interface SkillState {
  level: number;
  cd: number;
  cdMax: number;
  cost: number;
}

export interface HeroState {
  def: HeroDef;
  index: number;
  spawn: Vec;
  baseLevel: number;
  atkOrder: boolean;
  atkTargetId: number;
  atkExplicit: boolean;
  pendingCast: CastRequest | null;
  pendingUntil: number;
  goldFrac: number;
  multiKill: number;
  lastKillTime: number;
  deathStreak: number;
  damagers: Map<number, number>;
  lastCombatTime: number;
  cooldowns: Map<string, number>;
  vars: Map<string, number>;
  hooks: import("./hooks").HeroHooks[];
  controller: BotController | null;
  nextThink: number;
}

export interface CastRequest {
  slot: string;
  dir?: Vec;
  targetId?: number;
  pos?: Vec;
}

export interface BotController {
  interval?: number;
  think: (view: BotView) => void;
}

/** The per-hero fogged view class (original `jV`); see bots/view.ts. */
export type BotView = import("./bots/view").HeroView;

export interface MinionState {
  offset: number;
  dir: number;
  goalX: number;
  goalY: number;
  helping: boolean;
  offLane: boolean;
}

export interface MonsterState {
  home: Vec;
  state: number;
  camp: CampRT;
  specialAt: number;
  breath: Cone | null;
}

export type Unit = {
  id: number;
  kind: UnitKind;
  team: number;
  pos: Vec;
  prevPos: Vec;
  facing: number;
  radius: number;
  alive: boolean;
  hp: number;
  mana: number;
  stats: Stats;
  buffs: Buff[];
  shield: number;
  anim: string;
  animStart: number;
  animDur: number;
  targetId: number;
  visible: [boolean, boolean];
  bushId: number;
  invulnerable: boolean;
  lastHitTime: number;
  rt: Rt;
} & {
  heroId?: HeroDef["id"];
  name?: string;
  isPlayer?: boolean;
  lane?: LaneName | string;
  level?: number;
  xp?: number;
  xpToNext?: number;
  gold?: number;
  goldEarned?: number;
  kills?: number;
  deaths?: number;
  assists?: number;
  cs?: number;
  streak?: number;
  skills?: Record<"s1" | "s2" | "ult" | "recall" | "heal" | "flash", SkillState>;
  items?: (string | null)[];
  respawnIn?: number;
  dmgDealt?: number;
  dmgTaken?: number;
  dmgTower?: number;
  inCombat?: boolean;
  autoBuy?: boolean;
  h?: HeroState;
  minionType?: "melee" | "ranged" | "siege" | "super";
  m?: MinionState;
  tier?: 1 | 2 | 3;
  monsterType?: string;
  campId?: number;
  mon?: MonsterState;
};

export interface Cone {
  id: number;
  ownerId: number;
  pos: Vec;
  dir: Vec;
  radius: number;
  angle: number;
  age: number;
  warn: number;
  duration: number;
  start: number;
  spraying: boolean;
  ticksLeft: number;
  nextTick: number;
  tickDamage: number;
}

export interface Projectile {
  id: number;
  visual: string;
  team: number;
  ownerId: number;
  pos: Vec;
  prevPos: Vec;
  dir: Vec;
  speed: number;
  radius: number;
  targetId: number;
  traveled: number;
  maxRange: number;
  homing: boolean;
  pierce: boolean;
  dead: boolean;
  filter: ((u: Unit) => boolean) | null;
  hitIds: number[];
  onHit: ((sim: Sim, proj: Projectile, target: Unit) => boolean | void) | null;
  onEnd: ((sim: Sim, proj: Projectile) => void) | null;
  basic: boolean;
  ad: number;
  dtype: DType;
  vsStructure: number;
  vsMinion: number;
}

export interface Area {
  id: number;
  visual: string | undefined;
  team: number;
  ownerId: number;
  pos: Vec;
  radius: number;
  age: number;
  duration: number;
  followUnitId: number;
  tickInterval: number;
  tickLeft: number;
  dead: boolean;
  endWithFollow: boolean;
  onTick: ((sim: Sim, area: Area) => void) | null;
  onEnd: ((sim: Sim, area: Area, natural: boolean) => void) | null;
}

export interface CampRT {
  def: MapDef["camps"][number];
  members: Unit[];
  respawnAt: number;
}

export interface TeamState {
  kills: number;
  towersDestroyed: number;
  gold: number;
  blessingLeft: number;
}

export interface CampStateMirror {
  campId: number;
  alive: boolean;
  respawnIn: number;
}

export interface SimEvent {
  type: string;
  [key: string]: unknown;
}

export interface Sim {
  state: {
    time: number;
    tick: number;
    config: SimConfig;
    map: MapRT;
    units: Unit[];
    heroes: Unit[];
    projectiles: Projectile[];
    areas: Area[];
    teams: [TeamState, TeamState];
    camps: CampStateMirror[];
    playerId: number;
    nextWaveIn: number;
    wave: number;
    over: boolean;
    winner: number | null;
    endTime?: number;
  };
  opts: SimOpts;
  map: MapRT;
  nav: Nav;
  grid: Grid;
  rng: RNG;
  scheduler: Scheduler;
  units: Unit[];
  heroes: Unit[];
  projectiles: Projectile[];
  areas: Area[];
  cones: Cone[];
  byId: Map<number, Unit>;
  lanes: Record<"top" | "mid" | "bot", Lane>;
  towers: [TowerSlots, TowerSlots];
  cores: Unit[];
  camps: CampRT[];
  lastSeen: [{ x: number; y: number; time: number }[], { x: number; y: number; time: number }[]];
  superAnnounced: [{ top: boolean; mid: boolean; bot: boolean }, { top: boolean; mid: boolean; bot: boolean }];
  firstBlood: boolean;
  nextWaveAt: number;
  buffSeq: number;
  events: SimEvent[];
  nextId: number;
  frozen: boolean;
  views: Map<number, BotView>;
  time: number;
  step(): void;
  command(unitId: number, cmd: CastRequest & { type: string }): void;
  drainEvents(): SimEvent[];
  getUnit(id: number): Unit | undefined;
  allocId(): number;
  emit(e: SimEvent): void;
  fx(key: string, pos: Vec, team: number, extra?: Record<string, unknown>): void;
  schedule(delay: number, fn: () => void): void;
  addUnit(u: Unit): void;
  botView(id: number): BotView | undefined;
  setBotControl(id: number, on: boolean): void;
  runBots(order: boolean): void;
  updateBlessing(dt: number): void;
  removeDead(): void;
  freeze(): void;
}

export interface SimConfig {
  seed: number;
  playerHero: string;
  difficulty: string;
  autoPlay: boolean;
  autoBuy: boolean;
}

export interface SimOpts {
  noBots?: boolean;
  noCamps?: boolean;
  noWaves?: boolean;
  botFactory?: (view: BotView) => BotController;
}

export type TowerSlots = Record<"top" | "mid" | "bot", (Unit | null)[]>;

export interface MapRT {
  bound: number;
  half: number;
  lanes: Record<"top" | "mid" | "bot", Lane>;
  laneWidth: number;
  bases: MapDef["bases"];
  towers: MapDef["towers"];
  walls: Vec[][];
  bushes: Vec[][];
  bushesBB: { minX: number; minY: number; maxX: number; maxY: number }[];
  camps: MapDef["camps"];
  river: Vec[];
  riverWidth: number;
}

import type { RNG } from "./rng";
import type { Scheduler } from "./scheduler";
import type { Lane } from "./map";
import type { Nav } from "./nav";
import type { Grid } from "./grid";

export interface StatAcc {
  hp: number;
  mana: number;
  ad: number;
  ap: number;
  apPct: number;
  armor: number;
  mr: number;
  asPct: number;
  moveFlat: number;
  movePct: number;
  slow: number;
  slowResist: number;
  cdr: number;
  lifesteal: number;
  crit: number;
  critDmg: number;
  armorPen: number;
  magicPen: number;
  hpRegen: number;
  manaRegen: number;
  adPct: number;
  hpPct: number;
}

export type { StatBlock, Vec, MapDef, MonsterDef };
