/**
 * Shared game-domain types. This file is a CONTRACT: the combat simulation,
 * the 3D renderer, the card UI and the map all agree on these shapes.
 *
 * Rules for everyone:
 *  - No `enum`. The project sets `erasableSyntaxOnly`; use string unions.
 *  - No parameter properties in constructors.
 *  - Pure data lives here. Behaviour goes in the modules that own it.
 */

import type { Rarity } from '../design/tokens';

/* ------------------------------------------------------------------ *
 * Damage & status
 * ------------------------------------------------------------------ */

/** Damage channels. Physical ignores armour; elemental interacts with status. */
export type DamageType = 'physical' | 'fire' | 'frost' | 'lightning' | 'poison' | 'arcane' | 'holy' | 'void';

export interface DamagePacket {
  amount: number;
  type: DamageType;
  /** True if the roll for crit was a success — drives VFX, not damage. */
  crit?: boolean;
  /** Set when the damage came from a status tick rather than an attack. */
  source?: 'attack' | 'dot' | 'tower' | 'spell' | 'trap' | 'falloff';
  /** Flat reduction applied before the packet reaches the target. */
  penetrated?: number;
}

/**
 * Statuses are stacks with a tick timer, matching StS's Block / Strength /
 * Vulnerable model. `magnitude` is how much one tick deals (DoTs) or how much
 * the effect modifies its target.
 */
export type StatusId =
  | 'burn'        // DoT, fire, stacks duration
  | 'chill'       // slow, magnitude = % slow
  | 'freeze'      // hard stop, breaks on damage taken
  | 'shock'       // DoT, lightning, chains on kill
  | 'poison'      // DoT, ignores armour, stacks magnitude
  | 'corrode'     // reduces armour
  | 'weaken'      // -25% damage dealt
  | 'vulnerable'  // +50% damage taken
  | 'stun'        // cannot act
  | 'bleed'       // DoT when hit or on turn
  | 'empower'     // +damage for tower
  | 'fortify';    // +armour for tower

export interface StatusStack {
  id: StatusId;
  stacks: number;
  /** Seconds remaining on the timer; -1 means permanent for the encounter. */
  duration: number;
  /**
   * Carry-over toward the next damage-over-time tick.
   *
   * Without it a DoT fires once per *frame*, which makes the whole simulation
   * frame-rate dependent: 4 stacks of burn is 240 dps at 60 fps and 960 dps at
   * 240 fps. Negative while counting down, so `tick <= 0` means "tick now".
   */
  tick?: number;
}

/* ------------------------------------------------------------------ *
 * Units
 * ------------------------------------------------------------------ */

export type UnitKind = 'enemy' | 'tower' | 'ally';

export interface UnitStats {
  hp: number;
  maxHp: number;
  /** Damage reduction from armour, flat, applied before damage type checks. */
  armour: number;
  /** Movement units per second along the path. */
  speed: number;
  /** Attack damage per swing; 0 = non-attacking. */
  attack: number;
  /** Seconds between attacks. */
  attackInterval: number;
  /** How many enemies this unit may pass before dying (1 = normal). */
  leaks: number;
}

export interface EnemySpec {
  id: string;
  name: string;
  /** Drives mesh selection AND particle colour in VFX. */
  archetype: 'grunt' | 'runner' | 'brute' | 'flyer' | 'caster' | 'armored' | 'healer' | 'boss';
  base: UnitStats;
  /** Height in world units, used for silhouette and collision. */
  size: number;
  /** Tinting applied to the material; hex string. */
  tint: string;
  /** Emissive accent colour for rim light / glow parts. */
  accent: string;
  /** How much this unit resists a given damage type (0 = normal, 1 = immune). */
  resistances: Partial<Record<DamageType, number>>;
  /** Statuses applied on hit by attacks. */
  onHitApply?: { id: StatusId; stacks: number; duration: number }[];
  /** Loot / score contribution. */
  bounty: number;
  /**
   * Boss behaviour that changes partway through the fight.
   *
   * A boss with one health bar is a health bar. These make the last wave a
   * sequence the player has to answer differently, which is the only reason a
   * boss wave is not just "a big Husk".
   */
  phases?: EnemyPhase[];
}

/** One stage of a boss fight, entered when its HP fraction is crossed. */
export interface EnemyPhase {
  id: string;
  name: string;
  /** Entered when `hp / maxHp` falls to or below this. */
  at: number;
  /** Multiplies this enemy's movement speed from here on. */
  speedMult?: number;
  /** Added to this enemy's armour, floored at zero. */
  armourDelta?: number;
  /** Resistances merged in from here on; they do not stack with themselves. */
  resist?: Partial<Record<DamageType, number>>;
  /** Broadcast to every enemy within `radius` when the phase starts. */
  aura?: { id: StatusId; stacks: number; duration: number; radius: number };
  /** Extra gold paid out the moment the phase starts, as an event. */
  bountyBonus?: number;
}

export type TowerClass = 'warden' | 'pyromancer' | 'frostbinder' | 'arcanist';

export interface TowerSpec {
  id: string;
  name: string;
  class: TowerClass;
  damage: number;
  damageType: DamageType;
  /** Seconds between shots. */
  cooldown: number;
  /** World units. */
  range: number;
  /** Targeting rule — deliberate variety per class. */
  targeting: 'first' | 'last' | 'closest' | 'strongest' | 'weakest';
  /** Number of projectiles / simultaneous hits. */
  projectiles: number;
  /** Splash radius in world units; 0 = single target. */
  splash: number;
  /** Does it slow, burn, chain, or pierce? */
  onHit?: { id: StatusId; stacks: number; duration: number };
  /** Armour shredded on hit. */
  shred?: number;
  cost: number;
  description: string;
  /** Accent colour for the model + UI. */
  accent: string;
  /** Upgrade tiers, applied in order. A spec without them simply has none. */
  upgrades?: TowerUpgrade[];
}

/** One tier of a tower. Merged over the base spec when bought. */
export interface TowerUpgrade {
  name: string;
  cost: number;
  /** Stat changes merged over the tower's spec. */
  modifiers: Partial<Pick<TowerSpec,
    'damage' | 'cooldown' | 'range' | 'projectiles' | 'splash' | 'onHit' | 'shred' | 'description'>>;
}

/* ------------------------------------------------------------------ *
 * Combat events — the simulation emits, presentation listens
 * ------------------------------------------------------------------ */

export type CombatEvent =
  | { t: 'spawn'; enemyId: string; x: number; z: number }
  | { t: 'death'; enemyId: string; x: number; z: number; bounty: number }
  | { t: 'damage'; enemyId: string; amount: number; type: DamageType; crit: boolean; x: number; z: number }
  | { t: 'heal'; enemyId: string; amount: number; x: number; z: number }
  | { t: 'status'; enemyId: string; id: StatusId; stacks: number; x: number; z: number }
  | { t: 'towerFire'; towerId: string; targetId: string; x: number; y: number; z: number }
  | { t: 'towerPlaced'; towerId: string; x: number; z: number; class: TowerClass }
  | { t: 'towerSold'; towerId: string; x: number; z: number; refund: number }
  | { t: 'leak'; livesLost: number; x: number; z: number }
  /** A boss crossed a phase threshold. `hpFrac` is where the health was. */
  | { t: 'phase'; enemyId: string; phase: string; name: string; hpFrac: number; bounty: number; x: number; z: number }
  | { t: 'waveStart'; index: number; total: number }
  | { t: 'waveEnd'; index: number }
  | { t: 'gold'; amount: number; total: number }
  | { t: 'lives'; amount: number; total: number }
  | { t: 'combatEnd'; result: 'victory' | 'defeat' }
  | { t: 'shake'; magnitude: number }
  /**
   * Shove an enemy backwards along the lane. In world units, so a card's value
   * is "how much of the path do I buy back".
   */
  | { t: 'knockback'; enemyId: string; amount: number };

/* ------------------------------------------------------------------ *
 * Cards — the StS layer that sits on top of the tower defence
 * ------------------------------------------------------------------ */

export type CardTarget = 'none' | 'tower' | 'enemy' | 'allEnemies' | 'ground';

export interface CardSpec {
  id: string;
  name: string;
  /** Energy cost, drawn in the cost orb. */
  cost: number;
  rarity: Rarity;
  type: 'attack' | 'skill' | 'power' | 'curse';
  /** Card art prompt id — the renderer maps this to a generated texture. */
  art: string;
  /** Rules text. Keep it short and concrete; it must fit the card frame. */
  text: string;
  /** Flavour text, italic, the StS signature. */
  flavor: string;
  target: CardTarget;
  /** Upgrades: same id + "+", scaled values. */
  upgradeOf?: string;
  /** Playable only if this predicate passes. */
  playable?: (ctx: PlayContext) => boolean;
  /** Resolve the card. Mutate state via the passed controller. */
  resolve: (ctx: PlayContext) => void;
  /**
   * Runs at the end of the turn for every copy still in hand. Returns the
   * PLAYER damage that copy deals; the controller resolves the sum through
   * the same pipeline a leak uses (block first, then lives), so card text
   * that promises end-of-turn damage cannot become a second damage rule.
   */
  onTurnEnd?: (state: RunState) => number;
}

export interface PlayContext {
  state: RunState;
  targetEnemyId?: string;
  targetTowerId?: string;
  targetX?: number;
  targetZ?: number;
  /** Damage helper shared by every card, so numbers stay consistent. */
  dealDamage: (enemyId: string, amount: number, type: DamageType) => void;
  applyStatus: (enemyId: string, id: StatusId, stacks: number, duration: number) => void;
  emit: (e: CombatEvent) => void;
}

/* ------------------------------------------------------------------ *
 * Relics
 * ------------------------------------------------------------------ */

export interface RelicSpec {
  id: string;
  name: string;
  rarity: Rarity;
  text: string;
  flavor: string;
  /** Runs when the run starts. */
  onRunStart?: (state: RunState) => void;
  /**
   * Runs at the start of every turn, after energy and block are refreshed.
   *
   * This hook exists because `onRunStart` alone is not enough for anything that
   * has to happen *every* turn: block is cleared at the top of every turn, so a
   * relic that granted block once at run start had it wiped by the first
   * `startTurn` and did nothing at all.
   */
  onTurnStart?: (state: RunState) => void;
  /** Runs when a card is played. */
  onCardPlayed?: (state: RunState, card: CardSpec) => void;
  /** Runs at the end of each combat wave. */
  onWaveEnd?: (state: RunState) => void;
  /** Modifies the effective gold gain. */
  goldMultiplier?: number;
  /** Modifies starting/max energy. */
  energyBonus?: number;
  /** Flat damage bonus applied to every tower's first shot each wave. */
  towerDamageBonus?: number;
}

/* ------------------------------------------------------------------ *
 * Run state
 * ------------------------------------------------------------------ */

export interface CardInstance {
  uid: number;
  spec: CardSpec;
  /** Cost after modifiers. */
  cost: number;
  upgraded: boolean;
}

export type CombatPhase = 'idle' | 'wave' | 'victory' | 'defeat';

export interface WaveSpec {
  index: number;
  /** Seconds between spawns within this group. */
  interval: number;
  entries: {
    enemyId: string;
    count: number;
    /** Seconds into the wave at which this group starts entering; groups overlap. */
    delay?: number;
  }[];
}

export interface CombatState {
  phase: CombatPhase;
  waveIndex: number;
  waves: WaveSpec[];
  /** Enemy instances by id. */
  enemies: Map<string, CombatEnemy>;
  towers: Map<string, CombatTower>;
  /** Deterministic per-encounter stream. */
  seed: number;
  elapsed: number;
  /** Counts down between waves; the player can rush by spending gold. */
  interWaveTimer: number;
}

export interface CombatEnemy {
  id: string;
  spec: EnemySpec;
  hp: number;
  maxHp: number;
  /**
   * Per-instance armour, seeded from `spec.base.armour` at spawn.
   *
   * It has to live here rather than on the spec. `shred` and `corrode` strip
   * armour, and an `EnemySpec` is a module-level singleton shared by every
   * enemy of that type — writing to it permanently nerfs all of them, in this
   * wave and every wave after. One Arcanist hit used to do that to every
   * Bulwark in the game.
   */
  armour: number;
  /** Progress along the path in world units. */
  distance: number;
  x: number;
  z: number;
  /** Facing in radians, smoothed by the renderer. */
  angle: number;
  statuses: StatusStack[];
  alive: boolean;
  /** Airborne units ignore ground effects. */
  flying: boolean;
  /** Slow multiplier applied to speed, 1 = no slow. */
  slowFactor: number;
  /** Attack cooldown timer. */
  cd: number;
  /** True if this enemy has attacked the castle already. */
  hasLeaked: boolean;
  /**
   * Seconds this body remains in the map after dying, counting down to zero.
   * The renderer needs a corpse to attach a death effect to; reaping on the same
   * frame the `death` event fires leaves nothing for it to draw.
   */
  corpse: number;
  /**
   * How many boss phases this enemy has already entered. Zero until the first
   * threshold on `spec.phases` is crossed.
   */
  phaseIndex?: number;
  /**
   * Running speed multiplier, set by boss phases. Kept on the instance rather
   * than folded into a status so it cannot be slowed away by a chill stack and
   * cleared by a dispel.
   */
  speedMult?: number;
  /**
   * Resistances added on top of the spec's, by boss phases.
   *
   * Per-instance for the same reason `armour` is: the spec is a module-level
   * singleton, so writing to it would buff every boss of that type for the rest
   * of the session.
   */
  resistBonus?: Partial<Record<DamageType, number>>;
}

export interface CombatTower {
  id: string;
  spec: TowerSpec;
  cellX: number;
  cellZ: number;
  x: number;
  z: number;
  /** Facing, radians. */
  angle: number;
  cd: number;
  /** Targeting preview state, used by the UI. */
  targetId?: string;
  /** Total damage dealt, for the post-wave summary. */
  damageDealt: number;
  kills: number;
  level: number;
  /** Invested gold, for the sell value. */
  invested: number;
  /**
   * Debuffs applied by enemies walking past. Empty means firing at full power.
   *
   * Optional because `Battlefield` builds tower records directly and adding a
   * required field would break the render track's typecheck from under it.
   */
  statuses?: StatusStack[];
  /**
   * Output multiplier from `statuses`, recomputed every step by the sim.
   * Stored here so `damageBonus` (player-side, from Power cards) and this
   * (enemy-side, from Hexweavers) never overwrite one another.
   */
  statusMult?: number;
  /**
   * Multiplier on this tower's damage, set by Power cards. Stacks
   * multiplicatively so two Reinforce cards compound rather than overwrite.
   */
  damageBonus: number;
}

export interface MapNodeData {
  id: string;
  row: number;
  col: number;
  kind: 'combat' | 'event' | 'shop' | 'rest' | 'treasure' | 'boss';
  /** Ids of nodes reachable from here. */
  next: string[];
  x: number;
  y: number;
  visited: boolean;
  /** Rendered label. */
  label: string;
}

export interface RunState {
  seed: number;
  /** Current floor, 1-based. */
  act: number;
  /** Rows completed on this act's map. */
  nodeId: string | null;
  /** Remaining hits the player can take. */
  lives: number;
  maxLives: number;
  gold: number;
  /**
   * Gold taken in over the run — bounties, relic bonuses, sell refunds.
   * Spending never reduces it; the summary screen reports this, not `gold`.
   */
  goldEarned: number;
  energy: number;
  maxEnergy: number;

  deck: CardInstance[];
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  exhausted: CardInstance[];
  relics: RelicSpec[];

  combat: CombatState;
  map: MapNodeData[];

  /** Piles this run. */
  drawCount: number;
  discardCount: number;

  /**
   * Block accumulated this turn, spent automatically when a leak lands or
   * end-of-turn card damage resolves. Reset at the start of every turn by
   * RunController.
   */
  block?: number;

  /** 1-based turn counter, for the debug HUD and for card history. */
  turn: number;

  /** Relic contributions. Read by `Combat` every step; see `RunMods`. */
  mods?: RunMods;

  /** Times the draw pile has been reshuffled. StS shows this; so do we. */
  reshuffles: number;

  /** Play history, newest last. Powers read from this. */
  cardsPlayed: { uid: number; id: string; turn: number }[];
}

export type CardEventKind = 'cardPlayed' | 'reshuffle';

/**
 * Run-wide modifiers contributed by relics.
 *
 * Relics that change a *number* write here and are read by the simulation; a
 * relic that changes *state* (gold, energy, block) does it in `onRunStart` /
 * `onWaveEnd`. Both routes are real: a relic whose `onRunStart` is an empty
 * function is a relic that has not been implemented, and the roster used to be
 * full of them.
 */
export interface RunMods {
  /** Multiplier on CRIT_MULT. */
  critMult?: number;
  /** Multiplies every enemy's walking speed. */
  enemySpeedMult?: number;
  /** Flat damage added to every tower shot. */
  towerDamageAdd?: number;
  /** Multiplier on every tower's damage, on top of `towerDamageAdd`. */
  towerDamageMult?: number;
  /** Seconds added to every damage-over-time status the player applies. */
  dotDurationAdd?: number;
  /** Scales every armour value in the encounter, on both sides. */
  armourMult?: number;
  /** Resistance subtracted from enemies, by damage type. */
  resistPierce?: Partial<Record<DamageType, number>>;
}