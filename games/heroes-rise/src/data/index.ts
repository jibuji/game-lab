/**
 * Generated data tables extracted from the original bundle by
 * tools/extract-data.mjs (recon/original/index.html is the only input).
 * Do not hand-edit the JSON files; rerun the extractor instead.
 */
import minionsJson from "./minions.json";
import wavesJson from "./waves.json";
import towersJson from "./towers.json";
import towerRulesJson from "./towerRules.json";
import coreJson from "./core.json";
import fountainJson from "./fountain.json";
import jungleConfigJson from "./jungleConfig.json";
import monstersJson from "./monsters.json";
import economyJson from "./economy.json";
import pacingJson from "./pacing.json";
import visionJson from "./vision.json";
import summonersJson from "./summoners.json";
import heroesJson from "./heroes.json";
import itemsJson from "./items.json";
import difficultyProfilesJson from "./difficultyProfiles.json";
import heroStylesJson from "./heroStyles.json";
import teamAIJson from "./teamAI.json";
import comboOrderJson from "./comboOrder.json";
import mobilitySlotsJson from "./mobilitySlots.json";
import killSlackJson from "./killSlack.json";
import zoneClassesJson from "./zoneClasses.json";
import animSkillsJson from "./animSkills.json";
import coachMirrorJson from "./coachMirror.json";
import mapJson from "./map.json";

export const minions = minionsJson as MinionTable;
export const waves = wavesJson as WaveConfig;
export const towers = towersJson as TowerTable;
export const towerRules = towerRulesJson as TowerRules;
export const core = coreJson as CoreDef;
export const fountain = fountainJson as FountainDef;
export const jungleConfig = jungleConfigJson as JungleConfig;
export const monsters = monstersJson as MonsterTable;
export const economy = economyJson as Economy;
export const pacing = pacingJson as Pacing;
export const vision = visionJson as VisionTable;
export const summoners = summonersJson as SummonerTable;
export const heroes = heroesJson as HeroTable;
export const items = itemsJson as ItemTable;
export const difficultyProfiles = difficultyProfilesJson as DifficultyProfiles;
export const heroStyles = heroStylesJson as HeroStyleTable;
export const teamAI = teamAIJson as TeamAI;
export const comboOrder = comboOrderJson as Record<HeroId, SkillSlotName[]>;
export const mobilitySlots = mobilitySlotsJson as MobilitySlotTable;
export const killSlack = killSlackJson as Record<HeroId, number>;
export const zoneClasses = zoneClassesJson as Record<string, ZoneClass>;
export const animSkills = animSkillsJson as Record<HeroId, Record<string, SkillSlotName>>;
export const coachMirror = coachMirrorJson as CoachMirrorTable;
export const map = mapJson as MapDef;

export const HERO_IDS = ["panyue", "chijin", "xingli", "fengling", "yeque"] as const;
export type HeroId = (typeof HERO_IDS)[number];

export interface Vec {
  x: number;
  y: number;
}

export interface StatBlock {
  hp: number;
  mana: number;
  ad: number;
  ap?: number;
  armor: number;
  mr: number;
  attackSpeed: number;
  moveSpeed: number;
  attackRange: number;
  hpRegen: number;
  manaRegen: number;
}

export interface MinionDef {
  name: string;
  hp: number;
  hpPerMin: number;
  ad: number;
  adPerMin: number;
  armor: number;
  mr: number;
  attackSpeed: number;
  attackRange: number;
  moveSpeed: number;
  radius: number;
  projectileSpeed: number;
  gold: number;
  xp: number;
  towerMult: number;
}
export type MinionTable = Record<string, MinionDef>;

export interface WaveConfig {
  firstAt: number;
  interval: number;
  melee: number;
  ranged: number;
  siegeEvery: number;
  stagger: number;
}

export interface TowerDef {
  hp: number;
  ad: number;
  armor: number;
  mr: number;
  attackSpeed: number;
  attackRange: number;
  radius: number;
  projectileSpeed: number;
  teamGold: number;
  lastHitGold: number;
}
export type TowerTable = Record<string, TowerDef>;

export interface TowerRules {
  rampPerHit: number;
  rampMax: number;
  backdoorReduction: number;
  minionMult: number;
}

export interface CoreDef {
  hp: number;
  ad: number;
  armor: number;
  mr: number;
  attackSpeed: number;
  attackRange: number;
  radius: number;
  projectileSpeed: number;
  regen: number;
  regenDelay: number;
}

export interface FountainDef {
  regenRatio: number;
  enemyDamageRatio: number;
}

export interface JungleConfig {
  buffDuration: number;
  drakeTeamGold: number;
  drakeTeamXp: number;
  frostCdr: number;
  frostManaRegen: number;
  emberBurnBase: number;
  emberBurnPerLevel: number;
  emberSlow: number;
  breathFirst: number;
  breathEvery: number;
  breathWarn: number;
  breathTime: number;
  breathRecover: number;
  breathRadius: number;
  breathAngle: number;
  breathTicks: number;
  breathAdRatio: number;
  blessingDuration: number;
  blessingDamage: number;
  blessingRegen: number;
  blessingMinionBoost: number;
  colossusTeamGold: number;
}

export interface MonsterDef {
  name: string;
  alias?: string;
  reward?: string;
  hp: number;
  hpPerMin: number;
  ad: number;
  adPerMin: number;
  armor: number;
  mr: number;
  attackSpeed: number;
  attackRange: number;
  moveSpeed: number;
  radius: number;
  projectileSpeed: number;
  gold: number;
  xp: number;
  epic: boolean;
}
export type MonsterTable = Record<string, MonsterDef>;

export interface Economy {
  startGold: number;
  passiveGold: number;
  proximityGoldRatio: number;
  shareRadius: number;
  xpShare: number[];
  killGold: number;
  killGoldPerStreak: number;
  killGoldDeathStreak: number;
  killGoldMin: number;
  killGoldMax: number;
  firstBloodBonus: number;
  assistRatio: number;
  assistWindow: number;
  killXp: number;
  killXpPerLevel: number;
  multiKillWindow: number;
}

export interface Pacing {
  start: number;
  structureVulnPerMin: number;
  minionBoostPerMin: number;
}

export interface VisionTable {
  hero: number;
  minion: number;
  monster: number;
  tower: number;
  core: number;
  bushReveal: number;
  revealOnAttack: number;
}

export interface SummonerDef {
  name: string;
  cooldown: number;
  range?: number;
  channel?: number;
  duration?: number;
  hpRatio?: number;
  manaRatio?: number;
}
export type SummonerTable = Record<"recall" | "heal" | "flash", SummonerDef>;

export type SkillValue = number | number[];

export interface SkillDef {
  slot: "s1" | "s2" | "ult";
  name: string;
  brief: string;
  tags: string[];
  desc: string;
  maxLevel: number;
  cooldown: number[];
  manaCost: number[];
  cast: CastSpec;
  values: Record<string, SkillValue>;
  castTime: number;
}

export interface CastSpec {
  type: "direction" | "position" | "self" | "cone" | "target";
  range?: number;
  width?: number;
  radius?: number;
  angle?: number;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  role: "tank" | "fighter" | "mage" | "marksman" | "assassin";
  roleName: string;
  lane: string;
  difficulty: number;
  lore: string;
  tips: string;
  attackType: "melee" | "ranged";
  radius: number;
  base: StatBlock;
  growth: { hp: number; mana: number; ad: number; armor: number; mr: number; attackSpeedPct: number };
  basicAttack: { windup: number; damageType: "physical" | "magic"; projectile?: string; projectileSpeed?: number };
  passive: { name: string; brief: string; tags: string[]; desc: string; values: Record<string, SkillValue> };
  skills: Record<"s1" | "s2" | "ult", SkillDef>;
  build: string[];
  palette: { primary: string; secondary: string; accent: string; glow: string };
  look: string;
}
export type HeroTable = Record<HeroId, HeroDef>;

export interface ItemPassiveDef {
  id: string;
  name: string;
  desc: string;
  value: number;
  value2?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  brief: string;
  category: "boots" | "attack" | "magic" | "defense";
  tier: number;
  cost: number;
  stats: Partial<StatBlock> & {
    hp?: number;
    mana?: number;
    ad?: number;
    ap?: number;
    apPct?: number;
    armor?: number;
    mr?: number;
    attackSpeedPct?: number;
    moveSpeed?: number;
    cdr?: number;
    lifesteal?: number;
    critChance?: number;
    critDamage?: number;
    armorPen?: number;
    magicPen?: number;
  };
  passive?: ItemPassiveDef;
  color: string;
}
export type ItemTable = Record<string, ItemDef>;

export type SkillSlotName = "s1" | "s2" | "ult";

/** Bot difficulty profile (original `zk`, bundle 69735). */
export interface DifficultyProfile {
  think: number;
  reaction: number;
  aimError: number;
  aimLead: number;
  dodge: number;
  lastHitError: number;
  lastHitSkip: number;
  aggression: number;
  harass: number;
  dive: boolean;
  comboGap: number;
  orbwalk: boolean;
  flashKill: number;
  escapeSense: number;
  focus: number;
  awareness: number;
  teamwork: number;
  idleRate: number;
  idleMin: number;
  idleMax: number;
  gankCooldown: number;
}
export type DifficultyProfiles = Record<"novice" | "easy" | "normal" | "hard", DifficultyProfile>;

/** Per-hero behavior style (original `jG`, bundle 69833). */
export interface HeroStyle {
  fleeHp: number;
  recallHp: number;
  engage: number;
  initiator: boolean;
  diveBackline: number;
  support: boolean;
}
export type HeroStyleTable = Record<HeroId, HeroStyle>;

/** Team-level bot constants (original `se`, bundle 69875). */
export interface TeamAI {
  senseRadius: number;
  allyNear: number;
  allyFar: number;
  foeNear: number;
  foeFar: number;
  fightHorizon: number;
  advAllIn: number;
  advPoke: number;
  advFlee: number;
  respectLethal: number;
  advOutgunned: number;
  advPress: number;
  advFightBack: number;
  tradeFatigue: number;
  advPressed: number;
  baseGhostRange: number;
  baseGhost: number;
  followUp: number;
  waitForEngage: number;
  killSlack: number;
  shakenTime: number;
  shakenFactor: number;
  fleeHold: number;
  fightHold: number;
  baseHpReady: number;
  baseManaReady: number;
  healHp: number;
  towerMargin: number;
  minionAggro: number;
  laneEnd: number;
  squadTime: number;
  squadRest: number;
  lateStart: number;
  groupMin: number;
  drakeHeroes: number;
  drakeLevel: number;
  colossusHeroes: number;
  colossusLevel: number;
  gankSameTarget: number;
  gankSameLane: number;
  defendHold: number;
  regroupBack: number;
  threatHold: number;
  massMemory: number;
  teamTick: number;
  waveclearMana: number;
  groupHarass: number;
  pokeMana: number;
  jungleMana: number;
}

/** Mobility escape slot per hero (original `f6`, bundle 71228). */
export interface MobilitySlot {
  slot: SkillSlotName;
  reach: number;
}
export type MobilitySlotTable = Record<HeroId, MobilitySlot | null>;

export type ZoneClass = "incoming" | "damage" | "slow" | "none";

/** Damage-scaling recipe the AI reads (coach mirror `damage` field). The base
 * key names the per-rank values entry; ad/ap/hp name scaling ratios. */
export interface CoachDamage {
  type: "physical" | "magic" | "true";
  base: string;
  hits: number;
  interval: number;
  repeatRatio: number;
  nonHeroRatio: number;
  ad?: string;
  ap?: string;
  hp?: string;
  missing?: string;
}

export interface CoachCC {
  kind: string;
  duration: number;
  value: number;
}

export interface CoachMobility {
  kind: "dash" | "leap" | "blink";
  distance: number;
  duration: number;
  wallBlocked: boolean;
  stopsAtHero: boolean;
  destination: string;
}

/** One skill as the AI reasons about it (original `bi` template + overrides). */
export interface CoachSkill {
  heroId: HeroId;
  slot: "s1" | "s2" | "ult";
  name: string;
  cast: CastSpec;
  param: "dir" | "pos" | "target" | "none";
  reach: number;
  aoeRadius: number;
  autoAimsEnemy: boolean;
  damage: CoachDamage | null;
  cc: CoachCC[];
  mobility: CoachMobility | null;
  delay: number;
  projectileSpeed: number;
  blockedByMinions: boolean;
  stopsAtFirstHero: boolean;
  hitsNonHeroes: boolean;
  duration: number;
  lock: number;
  selfBuffs: string[];
  immunity: string | null;
  dodgeable: boolean;
  roles: string[];
}

export type CoachMirrorTable = Record<HeroId, Record<"s1" | "s2" | "ult", CoachSkill>>;

export interface MapDef {
  bound: number;
  half: number;
  lanes: Record<"top" | "mid" | "bot", Vec[]>;
  laneWidth: number;
  bases: Array<{
    team: number;
    core: Vec;
    fountain: Vec;
    fountainRadius: number;
    spawns: Vec[];
    minionSpawn: Record<"top" | "mid" | "bot", Vec>;
    area: Vec[];
  }>;
  towers: Array<{ team: number; lane: "top" | "mid" | "bot"; tier: 1 | 2 | 3; pos: Vec }>;
  walls: Vec[][];
  bushes: Vec[][];
  camps: Array<{ id: number; side: number; monsterType: string; pos: Vec; spawns: Vec[]; firstSpawn: number; respawn: number }>;
  river: Vec[];
  riverWidth: number;
}
