/**
 * cards.ts — the card roster.
 *
 * Twelve cards, each with an upgraded form. This is deliberately the same shape
 * as Slay the Spire's starter deck: a handful of cheap attacks, a handful of
 * cheap blocks, and one card that does something the others don't. Depth comes
 * from how they interact, not from how many there are.
 *
 * Cards are pure data plus a `resolve` that mutates through the passed
 * PlayContext. They never touch Three.js, the DOM, or the Combat instance
 * directly — everything goes through the context so the same card can be played
 * by a human, by a bot, or by the soak harness.
 */
import type { CardSpec, PlayContext, RunState } from './types';

let uid = 1;
export const nextUid = (): number => uid++;
export const resetUids = (): void => { uid = 1; };

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

/** Every living enemy, or nothing when the board is clear. */
function aliveEnemies(ctx: PlayContext) {
  const out: string[] = [];
  for (const e of ctx.state.combat.enemies.values()) if (e.alive) out.push(e.id);
  return out;
}

function targetOrFirst(ctx: PlayContext): string | null {
  return ctx.targetEnemyId ?? aliveEnemies(ctx)[0] ?? null;
}

/* ------------------------------------------------------------------ *
 * Attack cards
 * ------------------------------------------------------------------ */

const Strike: CardSpec = {
  id: 'strike',
  name: 'Strike',
  cost: 1,
  rarity: 'starter',
  type: 'attack',
  art: 'card-strike',
  text: 'Deal 6 damage.',
  flavor: 'It only has to hit once.',
  target: 'enemy',
  playable: (ctx) => aliveEnemies(ctx).length > 0,
  resolve: (ctx) => {
    const id = targetOrFirst(ctx);
    if (id) ctx.dealDamage(id, 6, 'physical');
  },
};

const StrikePlus: CardSpec = {
  ...Strike,
  id: 'strike+',
  name: 'Strike+',
  cost: 1,
  text: 'Deal 9 damage.',
  upgradeOf: 'strike',
  resolve: (ctx) => {
    const id = targetOrFirst(ctx);
    if (id) ctx.dealDamage(id, 9, 'physical');
  },
};

const Bolt: CardSpec = {
  id: 'bolt',
  name: 'Bolt',
  cost: 1,
  rarity: 'starter',
  type: 'attack',
  art: 'card-bolt',
  text: 'Deal 5 damage. Apply 1 Vulnerable.',
  flavor: 'The air tastes like copper.',
  target: 'enemy',
  playable: (ctx) => aliveEnemies(ctx).length > 0,
  resolve: (ctx) => {
    const id = targetOrFirst(ctx);
    if (!id) return;
    ctx.dealDamage(id, 5, 'lightning');
    ctx.applyStatus(id, 'vulnerable', 1, 2);
  },
};

const BoltPlus: CardSpec = {
  ...Bolt,
  id: 'bolt+',
  name: 'Bolt+',
  text: 'Deal 7 damage. Apply 2 Vulnerable.',
  upgradeOf: 'bolt',
  resolve: (ctx) => {
    const id = targetOrFirst(ctx);
    if (!id) return;
    ctx.dealDamage(id, 7, 'lightning');
    ctx.applyStatus(id, 'vulnerable', 2, 2);
  },
};

const Fireball: CardSpec = {
  id: 'fireball',
  name: 'Fireball',
  cost: 2,
  rarity: 'starter',
  type: 'attack',
  art: 'card-fireball',
  text: 'Deal 11 damage to ALL enemies. Apply 2 Burn.',
  flavor: 'Everything nearby learns the same lesson.',
  target: 'allEnemies',
  playable: (ctx) => aliveEnemies(ctx).length > 0,
  resolve: (ctx) => {
    for (const id of aliveEnemies(ctx)) {
      ctx.dealDamage(id, 11, 'fire');
      ctx.applyStatus(id, 'burn', 2, 3);
    }
  },
};

const FireballPlus: CardSpec = {
  ...Fireball,
  id: 'fireball+',
  name: 'Fireball+',
  text: 'Deal 15 damage to ALL enemies. Apply 3 Burn.',
  upgradeOf: 'fireball',
  resolve: (ctx) => {
    for (const id of aliveEnemies(ctx)) {
      ctx.dealDamage(id, 15, 'fire');
      ctx.applyStatus(id, 'burn', 3, 3);
    }
  },
};

const Grenade: CardSpec = {
  id: 'grenade',
  name: 'Black Grenade',
  cost: 1,
  rarity: 'starter',
  type: 'attack',
  art: 'card-bomb',
  text: 'Deal 8 damage to ALL enemies. Shove them back.',
  flavor: 'Repositioning, technically.',
  target: 'allEnemies',
  playable: (ctx) => aliveEnemies(ctx).length > 0,
  resolve: (ctx) => {
    for (const id of aliveEnemies(ctx)) {
      ctx.dealDamage(id, 8, 'physical');
      // Knock the target back along the lane. Shoving a whole wave back is the
      // card's real value — the damage is incidental.
      ctx.emit({ t: 'knockback', enemyId: id, amount: 0.8 });
    }
  },
};

const GrenadePlus: CardSpec = {
  ...Grenade,
  id: 'grenade+',
  name: 'Black Grenade+',
  text: 'Deal 11 damage to ALL enemies. Shove them back further.',
  upgradeOf: 'grenade',
  resolve: (ctx) => {
    for (const id of aliveEnemies(ctx)) {
      ctx.dealDamage(id, 11, 'physical');
      ctx.emit({ t: 'knockback', enemyId: id, amount: 1.5 });
    }
  },
};

/* ------------------------------------------------------------------ *
 * Skill cards
 * ------------------------------------------------------------------ */

const Defend: CardSpec = {
  id: 'defend',
  name: 'Defend',
  cost: 1,
  rarity: 'starter',
  type: 'skill',
  art: 'card-defend',
  text: 'Gain 5 Block.',
  flavor: 'You have done this before.',
  target: 'none',
  resolve: (ctx) => {
    ctx.state.block = (ctx.state.block ?? 0) + 5;
  },
};

const DefendPlus: CardSpec = {
  ...Defend,
  id: 'defend+',
  name: 'Defend+',
  text: 'Gain 8 Block.',
  upgradeOf: 'defend',
  resolve: (ctx) => {
    ctx.state.block = (ctx.state.block ?? 0) + 8;
  },
};

const FrostGuard: CardSpec = {
  id: 'frostguard',
  name: 'Frost Guard',
  cost: 1,
  rarity: 'starter',
  type: 'skill',
  art: 'card-frost',
  text: 'Gain 6 Block. Freeze the frontmost enemy.',
  flavor: 'Hold still. That was an order.',
  target: 'enemy',
  playable: (ctx) => aliveEnemies(ctx).length > 0,
  resolve: (ctx) => {
    ctx.state.block = (ctx.state.block ?? 0) + 6;
    const front = frontmostEnemy(ctx);
    if (front) ctx.applyStatus(front, 'freeze', 1, 1);
  },
};

const FrostGuardPlus: CardSpec = {
  ...FrostGuard,
  id: 'frostguard+',
  name: 'Frost Guard+',
  text: 'Gain 9 Block. Freeze the frontmost enemy.',
  upgradeOf: 'frostguard',
  resolve: (ctx) => {
    ctx.state.block = (ctx.state.block ?? 0) + 9;
    const front = frontmostEnemy(ctx);
    if (front) ctx.applyStatus(front, 'freeze', 1, 2);
  },
};

/** The enemy furthest along the lane — the one about to hit you. */
function frontmostEnemy(ctx: PlayContext): string | null {
  let best: string | null = null;
  let bestD = -Infinity;
  for (const e of ctx.state.combat.enemies.values()) {
    if (!e.alive) continue;
    if (e.distance > bestD) { bestD = e.distance; best = e.id; }
  }
  return best;
}

/* ------------------------------------------------------------------ *
 * Power cards
 * ------------------------------------------------------------------ */

const Siphon: CardSpec = {
  id: 'siphon',
  name: 'Siphon',
  cost: 1,
  rarity: 'starter',
  type: 'skill',
  art: 'card-siphon',
  text: 'Deal 4 damage. Gain 1 energy.',
  flavor: 'It runs backwards, like everything worth taking.',
  target: 'enemy',
  playable: (ctx) => aliveEnemies(ctx).length > 0,
  resolve: (ctx) => {
    const id = targetOrFirst(ctx);
    if (!id) return;
    ctx.dealDamage(id, 4, 'void');
    ctx.state.energy += 1;
  },
};

const SiphonPlus: CardSpec = {
  ...Siphon,
  id: 'siphon+',
  name: 'Siphon+',
  text: 'Deal 7 damage. Gain 1 energy.',
  upgradeOf: 'siphon',
  resolve: (ctx) => {
    const id = targetOrFirst(ctx);
    if (!id) return;
    ctx.dealDamage(id, 7, 'void');
    ctx.state.energy += 1;
  },
};

const Reinforce: CardSpec = {
  id: 'reinforce',
  name: 'Reinforce',
  cost: 2,
  rarity: 'starter',
  type: 'power',
  art: 'card-reinforce',
  text: 'Gain 8 Block. All towers gain +15% damage this combat.',
  flavor: 'Good steel is mostly knowing when to stop.',
  target: 'none',
  resolve: (ctx) => {
    ctx.state.block = (ctx.state.block ?? 0) + 8;
    for (const t of ctx.state.combat.towers.values()) t.damageBonus = 1.15;
  },
};

/* ------------------------------------------------------------------ *
 * Curse
 * ------------------------------------------------------------------ */

const Rust: CardSpec = {
  id: 'rust',
  name: 'Rust',
  cost: 1,
  rarity: 'special',
  type: 'curse',
  art: 'card-drain',
  text: 'Unplayable. At the end of your turn, take 2 damage.',
  flavor: 'It was already in the deck. It was always in the deck.',
  target: 'none',
  playable: () => false,
  resolve: () => {},
  // The hook is what makes the text above true (issue #131) — without it the
  // card promised damage nothing ever dealt.
  onTurnEnd: () => 2,
};

/* ------------------------------------------------------------------ *
 * Registry
 * ------------------------------------------------------------------ */

export const CARDS: CardSpec[] = [
  Strike, StrikePlus,
  Bolt, BoltPlus,
  Fireball, FireballPlus,
  Grenade, GrenadePlus,
  Defend, DefendPlus,
  FrostGuard, FrostGuardPlus,
  Siphon, SiphonPlus,
  Reinforce,
  Rust,
];

export const CARD_MAP: Map<string, CardSpec> = new Map(CARDS.map((c) => [c.id, c]));

/** The ten cards a run starts with, matching StS's starter deck shape. */
export const STARTING_DECK: string[] = [
  'strike', 'strike', 'strike', 'strike',
  'defend', 'defend', 'defend', 'defend',
  'bolt',
  'siphon',
];

/* ------------------------------------------------------------------ *
 * Deck construction
 * ------------------------------------------------------------------ */

let instanceUid = 1;
export function makeCard(specId: string, upgraded = false): CardInstanceLike {
  const spec = CARD_MAP.get(specId);
  if (!spec) throw new Error(`unknown card: ${specId}`);
  return { uid: instanceUid++, spec, cost: spec.cost, upgraded };
}

export interface CardInstanceLike {
  uid: number;
  spec: CardSpec;
  cost: number;
  upgraded: boolean;
}

export function startingDeck(): CardInstanceLike[] {
  return STARTING_DECK.map((id) => makeCard(id));
}

/**
 * Resolve a card's upgrade. Upgrades are separate specs sharing the base's
 * `upgradeOf`, so this is a lookup rather than a transformation — one card
 * definition, one upgrade definition, no chance of them drifting apart.
 */
export function upgradeOf(spec: CardSpec): CardSpec | null {
  if (spec.upgradeOf) return CARD_MAP.get(spec.id) ?? null;
  return CARDS.find((c) => c.upgradeOf === spec.id) ?? null;
}

/** Shuffle with the run's seeded RNG so a seed reproduces a run exactly. */
export function shuffle<T>(items: T[], rng: { shuffle(a: T[]): T[] }): T[] {
  return rng.shuffle(items);
}

export function runBlock(r: RunState): number {
  return r.block ?? 0;
}
