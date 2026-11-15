import type { CastSpec, SkillDef, Vec } from "../data/index";
import type { StatAcc, Unit } from "./types";
import type { Sim } from "./types";

/** Mutable damage metadata passed through the hooks (original `f` in `Bo`). */
export interface DamageMeta {
  amount: number;
  dtype: string;
  kind: string;
  slot: string | null;
  crit: boolean;
}

/** Basic-attack modifier accumulation (original `_i` in `rj`). */
export interface AttackMods {
  mult: number;
  bonus: number;
  bonusPhysical: number;
  bonusMagic: number;
  bonusTrue: number;
  forceCrit: boolean;
  noCrit: boolean;
}

/** Per-hero passive hooks (original `tu` registrations). */
export interface HeroHooks {
  onTick?: (sim: Sim, unit: Unit, dt: number) => void;
  statMods?: (sim: Sim, unit: Unit, acc: StatAcc) => void;
  modifyDamageDealt?: (sim: Sim, attacker: Unit, target: Unit, meta: DamageMeta) => void;
  modifyDamageTaken?: (sim: Sim, target: Unit, attacker: Unit | null, meta: DamageMeta) => void;
  onDamageTaken?: (sim: Sim, target: Unit, attacker: Unit | null, amount: number, meta: DamageMeta) => void;
  onSkillHit?: (sim: Sim, attacker: Unit, target: Unit, amount: number, meta: DamageMeta) => void;
  modifyBasicAttack?: (sim: Sim, attacker: Unit, target: Unit, mods: AttackMods) => void;
  onBasicAttackHit?: (sim: Sim, attacker: Unit, target: Unit, amount: number, crit: boolean) => void;
  onSkillCast?: (sim: Sim, caster: Unit, slot: string) => void;
  onTakedown?: (sim: Sim, killer: Unit, victim: Unit, wasKill: boolean) => void;
  onKill?: (sim: Sim, killer: Unit, victim: Unit) => void;
  onDeath?: (sim: Sim, victim: Unit, attacker: Unit | null) => void;
  onSpawn?: (sim: Sim, unit: Unit) => void;
}

/** Context handed to a skill's cast() (original `g` in `hS`). */
export interface CastCtx {
  sim: Sim;
  caster: Unit;
  slot: string;
  level: number;
  def: SkillDef | null;
  origin: Vec;
  dir: Vec;
  targetPos: Vec;
  target: Unit | null;
  spec: CastSpec;
  range: number;
  radius: number;
  width: number;
  angle: number;
  val: (name: string) => number;
}

/** Per-skill cast implementation (original `Oi`/`ly` registrations). */
export interface SkillImpl {
  movement?: boolean;
  noAnim?: boolean;
  lockTime?: number;
  aim?: "facing";
  aimLead?: number;
  aimSpeed?: number;
  aimRange?: number;
  canCast?: (sim: Sim, unit: Unit) => string | null;
  cast: (ctx: CastCtx) => void;
}

const skillImpls = new Map<string, SkillImpl>();
const heroHookSets = new Map<string, HeroHooks>();

/** Register a hero skill implementation (original `Oi`). */
export function registerSkill(heroId: string, slot: string, impl: SkillImpl): void {
  skillImpls.set(`${heroId}:${slot}`, impl);
}

/** Register a summoner implementation, shared by every hero (original `ly`). */
export function registerSummoner(slot: string, impl: SkillImpl): void {
  skillImpls.set(`*:${slot}`, impl);
}

/** Look up a skill implementation (original `Wk`); empty impl when unregistered. */
export function skillImplFor(heroId: string | undefined, slot: string): SkillImpl {
  return skillImpls.get(`${heroId}:${slot}`) ?? skillImpls.get(`*:${slot}`) ?? { cast: () => {} };
}

/** Register a hero's passive hooks (original `tu`). */
export function registerHero(heroId: string, hooks: HeroHooks): void {
  heroHookSets.set(heroId, hooks);
}

export function heroHookSet(heroId: string | undefined): HeroHooks | undefined {
  return heroId ? heroHookSets.get(heroId) : undefined;
}

/** Rebuild a hero's hook list from the registry (original `rS` minus item passives). */
export function rebuildHeroHooks(unit: Unit): void {
  const set = heroHookSet(unit.heroId);
  unit.h!.hooks = set ? [set] : [];
}

/** True when the slot is a summoner (original `em`). */
export function isSummonerSlot(slot: string): boolean {
  return slot === "recall" || slot === "heal" || slot === "flash";
}
