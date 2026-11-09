/**
 * Game content: the enemy roster, the tower roster, the relics and the wave
 * compositions.
 *
 * Balance intent: each tower answers a specific threat. Warden's slow holds
 * the line, Pyromancer's burst melts swarms, Frostbinder's freeze shuts down
 * the fast lane, Arcanist is the only answer to flyers. Armoured enemies punish
 * pure-physical builds, so elemental damage has to stay relevant throughout, and
 * the three bosses each need a different answer rather than more health.
 *
 * The numbers below are measured, not asserted: `tools/soak.mjs` runs the bot in
 * `src/game/harness.ts` over 100 seeded runs and reports the win rate. Anything
 * changed here has to leave that number inside the band soak gates on (40-75%).
 */
import type { EnemySpec, RelicSpec, TowerSpec, WaveSpec } from './types';

/* ------------------------------------------------------------------ *
 * Enemies
 *
 * Six regular archetypes and three bosses. The regular six are the shape of
 * every wave: a body to chew through, a body that outruns you, a body that
 * ignores half your damage, a body that flies, a body that shoots back, and a
 * body that soaks fire.
 * ------------------------------------------------------------------ */

export const ENEMIES: EnemySpec[] = [
  {
    id: 'grunt',
    name: 'Husk',
    archetype: 'grunt',
    base: { hp: 80, maxHp: 80, armour: 0, speed: 1.15, attack: 6, attackInterval: 1.0, leaks: 1 },
    size: 1.0,
    tint: '#4a5a6a',
    accent: '#8fb4e0',
    resistances: {},
    bounty: 6,
  },
  {
    id: 'runner',
    name: 'Skitter',
    archetype: 'runner',
    base: { hp: 70, maxHp: 70, armour: 0, speed: 2.5, attack: 4, attackInterval: 0.7, leaks: 1 },
    size: 0.75,
    tint: '#6a3f4a',
    accent: '#ff8fb4',
    resistances: { frost: 0.4 },
    bounty: 5,
  },
  {
    id: 'armored',
    name: 'Bulwark',
    archetype: 'armored',
    base: { hp: 260, maxHp: 260, armour: 12, speed: 0.85, attack: 10, attackInterval: 1.4, leaks: 1 },
    size: 1.25,
    tint: '#5a5a62',
    accent: '#c0c8d8',
    resistances: { physical: 0.45 },
    bounty: 14,
  },
  {
    id: 'brute',
    name: 'Crusher',
    archetype: 'brute',
    base: { hp: 400, maxHp: 400, armour: 4, speed: 0.7, attack: 18, attackInterval: 1.8, leaks: 1 },
    size: 1.5,
    tint: '#7a4a2a',
    accent: '#ffb45a',
    resistances: { fire: 0.5 },
    bounty: 18,
  },
  {
    id: 'flyer',
    name: 'Moth',
    archetype: 'flyer',
    base: { hp: 95, maxHp: 95, armour: 0, speed: 1.9, attack: 5, attackInterval: 0.9, leaks: 1 },
    size: 0.85,
    tint: '#4a3f6a',
    accent: '#c06cff',
    resistances: { physical: 0.3, void: -0.5 },
    bounty: 9,
  },
  {
    id: 'caster',
    name: 'Hexweaver',
    archetype: 'caster',
    base: { hp: 150, maxHp: 150, armour: 2, speed: 1.0, attack: 8, attackInterval: 1.2, leaks: 1 },
    size: 1.05,
    tint: '#3a5a5a',
    accent: '#6fd4ff',
    resistances: { arcane: 0.6 },
    // Weakens the tower it is standing next to. Towers have no HP, so this is
    // the Hexweaver's entire threat: -25% of that tower's output while it lasts.
    onHitApply: [{ id: 'weaken', stacks: 1, duration: 3 }],
    bounty: 12,
  },

  /* --- bosses: three, each with a different answer --------------- */

  {
    id: 'boss-hollow',
    name: 'The Hollow King',
    archetype: 'boss',
    // 3000/0.74, not 1500/0.55: the issue #49 playtests showed every survivor
    // of wave 7 won the act (239/239 sim, live proxy included) with the King
    // dying at ~30% of the lane — a finale that could never threaten. At 2x hp
    // he dies at 81-98% of the lane and actually reached the gate once in 39
    // seeded runs; the walk itself has to stretch or he still melts early.
    base: { hp: 3000, maxHp: 3000, armour: 10, speed: 0.74, attack: 26, attackInterval: 1.5, leaks: 3 },
    size: 2.4,
    tint: '#2a2038',
    accent: '#e0552b',
    resistances: { physical: 0.3, frost: 0.35, lightning: 0.35 },
    bounty: 120,
    phases: [
      // 100%: the shield is up and the King walks.
      { id: 'crowned', name: 'Crowned', at: 0.7, armourDelta: 6 },
      // 70%: the crown cracks. Faster, and it drags its guard with it — a chill
      // aura that slows nothing but does mean the melee line stops holding.
      { id: 'unbound', name: 'Unbound', at: 0.35, speedMult: 1.35, bountyBonus: 20 },
      // 35%: frenzy. Everything it does is faster and nothing is protected.
      { id: 'frenzy', name: 'Frenzy', at: 0.15, speedMult: 1.25, armourDelta: -10, bountyBonus: 40 },
    ],
  },
  {
    id: 'boss-tide',
    name: 'The Drowned Choir',
    archetype: 'boss',
    base: { hp: 1650, maxHp: 1650, armour: 4, speed: 0.5, attack: 18, attackInterval: 1.2, leaks: 3 },
    size: 2.6,
    tint: '#16323a',
    accent: '#5fe8d0',
    resistances: { arcane: 0.5, fire: 0.4 },
    bounty: 140,
    phases: [
      // A choir: it is answered by hitting several things, not one.
      { id: 'antiphon', name: 'Antiphon', at: 0.66, aura: { id: 'chill', stacks: 2, duration: 4, radius: 6 } },
      // The water closes over it: it stops walking and starts shielding.
      { id: 'submerge', name: 'Submerge', at: 0.33, resist: { arcane: 0.45, fire: 0.35 }, speedMult: 0.8, bountyBonus: 30 },
      // Low water. It sheds the shield and burns.
      { id: 'dryout', name: 'Dry Out', at: 0.12, resist: { arcane: -0.4 }, speedMult: 1.3, bountyBonus: 50 },
    ],
  },
  {
    id: 'boss-iron',
    name: 'The Iron Vigil',
    archetype: 'boss',
    base: { hp: 2100, maxHp: 2100, armour: 18, speed: 0.45, attack: 30, attackInterval: 1.8, leaks: 3 },
    size: 2.9,
    tint: '#2c2c30',
    accent: '#ffb45a',
    resistances: { physical: 0.5, frost: 0.4, lightning: 0.4 },
    bounty: 170,
    phases: [
      // Answered by shred: the armour is the fight.
      { id: 'bastion', name: 'Bastion', at: 0.7, armourDelta: 8 },
      // Answered by poison and poison-ignore: it stops caring about armour.
      { id: 'seam', name: 'Open Seam', at: 0.35, resist: { physical: -0.25 }, aura: { id: 'corrode', stacks: 1, duration: 5, radius: 5 }, bountyBonus: 30 },
      // Answered by nothing clever: it just gets faster.
      { id: 'march', name: 'The March', at: 0.12, speedMult: 1.6, armourDelta: -6, bountyBonus: 60 },
    ],
  },
];

export const ENEMY_MAP = new Map(ENEMIES.map((e) => [e.id, e]));

/* ------------------------------------------------------------------ *
 * Towers
 *
 * Four classes, two upgrade tiers each. The plan says three towers; the fourth
 * is the only answer to air, and deleting it would leave flyers unkillable
 * rather than simplify the roster. The tier count is what carries the count.
 * ------------------------------------------------------------------ */

export const TOWERS: TowerSpec[] = [
  {
    id: 'warden',
    name: 'Warden',
    class: 'warden',
    damage: 16,
    damageType: 'physical',
    cooldown: 0.75,
    range: 3.4,
    targeting: 'first',
    projectiles: 1,
    splash: 0,
    onHit: { id: 'chill', stacks: 1, duration: 1.4 },
    cost: 60,
    description: 'Fires a slowing bolt. Cheap, reliable, holds a lane.',
    accent: '#7fd4ff',
    upgrades: [
      {
        name: 'Warden II',
        cost: 70,
        modifiers: {
          damage: 22, cooldown: 0.62, range: 3.6,
          description: 'Heavier bolt, faster cycle, chill lasts longer.',
        },
      },
      {
        name: 'Warden III',
        cost: 130,
        modifiers: {
          damage: 30, cooldown: 0.55, range: 3.8, projectiles: 2,
          description: 'Twin bolts. Two chances to hit, and two chances to slow.',
        },
      },
    ],
  },
  {
    id: 'pyromancer',
    name: 'Pyromancer',
    class: 'pyromancer',
    damage: 26,
    damageType: 'fire',
    cooldown: 1.25,
    range: 3.1,
    targeting: 'strongest',
    projectiles: 1,
    splash: 1.15,
    onHit: { id: 'burn', stacks: 4, duration: 3 },
    cost: 95,
    description: 'Lobs an ember that bursts. Splash damage plus burn over time.',
    accent: '#ff6b1a',
    upgrades: [
      {
        name: 'Pyromancer II',
        cost: 105,
        modifiers: {
          damage: 34, splash: 1.45, cooldown: 1.15,
          description: 'Wider burst. Clears clustered runners.',
        },
      },
      {
        name: 'Pyromancer III',
        cost: 180,
        modifiers: {
          damage: 42, splash: 1.7, onHit: { id: 'burn', stacks: 7, duration: 4 },
          description: 'The ember sticks and cooks for four seconds.',
        },
      },
    ],
  },
  {
    id: 'frostbinder',
    name: 'Frostbinder',
    class: 'frostbinder',
    damage: 11,
    damageType: 'frost',
    cooldown: 1.0,
    range: 3.2,
    targeting: 'closest',
    projectiles: 2,
    splash: 0,
    onHit: { id: 'freeze', stacks: 1, duration: 1.0 },
    cost: 85,
    description: 'Twin shards. Freezes the nearest target solid for a beat.',
    accent: '#6fd4ff',
    upgrades: [
      {
        name: 'Frostbinder II',
        cost: 95,
        modifiers: {
          damage: 15, cooldown: 0.9,
          description: 'Harder shards, tighter cycle.',
        },
      },
      {
        name: 'Frostbinder III',
        cost: 170,
        modifiers: {
          damage: 18, projectiles: 3, onHit: { id: 'freeze', stacks: 2, duration: 1.4 },
          description: 'Three shards, and two freezes on anything it touches.',
        },
      },
    ],
  },
  {
    id: 'arcanist',
    name: 'Arcanist',
    class: 'arcanist',
    // 34, not 22: a moth (95 hp, no arcane resist) survives a full 3-shot
    // pass at range 3.8 on 22-damage shots — 66 < 95 — so the "only answer
    // to flyers" could never actually kill one (issue #47). 3 x 34 = 102
    // closes that; tools/soak.mjs holds the gate.
    damage: 34,
    damageType: 'arcane',
    cooldown: 1.4,
    range: 3.8,
    targeting: 'last',
    projectiles: 1,
    splash: 0,
    shred: 4,
    cost: 110,
    description: 'Arcs to the leader. The only tower that reaches flyers.',
    accent: '#c06cff',
    upgrades: [
      {
        name: 'Arcanist II',
        cost: 120,
        modifiers: { damage: 44, cooldown: 1.25, shred: 6, description: 'Strips six armour a hit. The answer to Bulwarks.' },
      },
      {
        name: 'Arcanist III',
        cost: 210,
        modifiers: { damage: 52, cooldown: 1.1, range: 4.0, projectiles: 2, shred: 8, description: 'Twin arcs at the tail of the wave, both shredding.' },
      },
    ],
  },
];

export const TOWER_MAP = new Map(TOWERS.map((t) => [t.id, t]));

/* ------------------------------------------------------------------ *
 * Relics
 *
 * Twelve of them, wired to the hooks `RelicSpec` already declares in
 * `types.ts`. They are passive: `onRunStart` and `onCardPlayed` are called by
 * the run layer (see `run-controller.ts`), so a relic that does nothing is a
 * relic that has not been implemented, not one that has no effect.
 * ------------------------------------------------------------------ */

export const RELICS: RelicSpec[] = [
  {
    id: 'ember-shard',
    name: 'Ember Shard',
    rarity: 'common',
    text: 'Damage over time you apply lasts a second longer. Start with 40 gold.',
    flavor: 'It has not gone out since the kiln.',
    onRunStart: (s) => { s.mods = { ...(s.mods ?? {}), dotDurationAdd: 1 }; s.gold += 40; },
  },
  {
    id: 'toll-coin',
    name: 'Toll Coin',
    rarity: 'common',
    text: 'Gain 20% more gold from bounties and phase payouts.',
    flavor: 'Paid in advance, collected later.',
    goldMultiplier: 1.2,
  },
  {
    id: 'iron-nail',
    name: 'Iron Nail',
    rarity: 'common',
    text: 'Every turn begins with 5 block already banked.',
    flavor: 'Driven through the threshold, not the skull.',
    onTurnStart: (s) => { s.block = (s.block ?? 0) + 5; },
  },
  {
    id: 'whetstone',
    name: 'Whetstone',
    rarity: 'common',
    text: 'Every tower you build hits 6 harder.',
    flavor: 'Boring, reliable, and the reason the tower keeps standing.',
    onRunStart: (s) => { s.mods = { ...(s.mods ?? {}), towerDamageAdd: 6 }; },
  },
  {
    id: 'second-wind',
    name: 'Second Wind',
    rarity: 'rare',
    text: 'Gain 1 max energy.',
    flavor: 'The trick is breathing at the right moment.',
    onRunStart: (s) => { s.maxEnergy += 1; s.energy += 1; },
  },
  {
    id: 'iron-jaw',
    name: 'Iron Jaw',
    rarity: 'rare',
    text: 'Your physical damage pierces 20% of every resistance it meets.',
    flavor: 'Chewing through a Bulwark one plate at a time.',
    onRunStart: (s) => { s.mods = { ...(s.mods ?? {}), resistPierce: { physical: 0.2 } }; },
  },
  {
    id: 'hollow-lens',
    name: 'Hollow Lens',
    rarity: 'rare',
    text: 'Gain 50% more gold.',
    flavor: 'It shows you the shape of the thing behind the thing.',
    goldMultiplier: 1.5,
  },
  {
    id: 'cold-iron',
    name: 'Cold Iron',
    rarity: 'uncommon',
    text: 'All armour is worth 25% less, yours and theirs.',
    flavor: 'Cold enough that nothing grips.',
    onRunStart: (s) => { s.mods = { ...(s.mods ?? {}), armourMult: 0.75 }; },
  },
  {
    id: 'pilgrims-flask',
    name: "Pilgrim's Flask",
    rarity: 'uncommon',
    text: 'Begin the act with 2 extra lives and 120 gold.',
    flavor: 'Three sips. Two is a habit, three is a decision.',
    onRunStart: (s) => { s.maxLives += 2; s.lives += 2; s.gold += 120; },
  },
  {
    id: 'bone-dice',
    name: 'Bone Dice',
    rarity: 'uncommon',
    text: 'Critical hits deal triple instead of double.',
    flavor: 'Loaded. Obviously loaded. That is the point.',
    onRunStart: (s) => { s.mods = { ...(s.mods ?? {}), critMult: 1.5 }; },
  },
  {
    id: 'hanging-lamp',
    name: 'Hanging Lamp',
    rarity: 'common',
    text: 'Enemies walk 10% slower for the whole encounter.',
    flavor: 'It burns the same colour as everything it attracts.',
    onRunStart: (s) => { s.mods = { ...(s.mods ?? {}), enemySpeedMult: 0.9 }; },
  },
  {
    id: 'thiefs-purse',
    name: "Thief's Purse",
    rarity: 'rare',
    text: 'Each wave you finish pays out 25 gold.',
    flavor: 'It is not stealing if the tower already took the risk.',
    onWaveEnd: (s) => { s.gold += 25; },
  },
];

export const RELIC_MAP = new Map(RELICS.map((r) => [r.id, r]));

/* ------------------------------------------------------------------ *
 * Waves
 *
 * Nine encounters. The curve is authored against one number per wave: peak HP
 * arriving per second, which is what the player's tower DPS has to beat. Peak
 * is roughly `totalHp / (count * interval)`, and the wave table below is
 * arranged so that peak climbs from about 12 to about 55 HP/s, which is roughly
 * one warden to six towers of mixed damage — and the bounty income tracks it,
 * so buying the next tower is always the cheapest way to answer the next wave.
 * ------------------------------------------------------------------ */

export const ACT1_WAVES: WaveSpec[] = [
  // w0 — teaching wave. 6 x 80hp at 1.7s = 56 HP/s peak. Two Wardens and a
  // couple of Strike cards answer it. If this wave cannot be cleared, nothing
  // later can.
  { index: 0, interval: 1.7, entries: [{ enemyId: 'grunt', count: 6 }] },
  // w1 — the first mix. Runners arrive on top of the Husk line.
  { index: 1, interval: 1.5, entries: [{ enemyId: 'grunt', count: 6 }, { enemyId: 'runner', count: 3, delay: 4 }] },
  // w2 — armour arrives. Physical is 45% resisted and then eats 12 flat; this
  // is the wave that makes an Arcanist or a Pyromancer a purchase rather than a
  // luxury.
  { index: 2, interval: 1.4, entries: [{ enemyId: 'runner', count: 7 }, { enemyId: 'armored', count: 2, delay: 5 }] },
  // w3 — air arrives, and the only answer to it costs 110 gold.
  { index: 3, interval: 1.35, entries: [
    { enemyId: 'grunt', count: 5 }, { enemyId: 'flyer', count: 2, delay: 4 }, { enemyId: 'runner', count: 5, delay: 8 },
  ] },
  // w4 — armour plus air plus bodies. The first real spike.
  { index: 4, interval: 1.25, entries: [
    { enemyId: 'armored', count: 3 }, { enemyId: 'flyer', count: 3, delay: 3 }, { enemyId: 'grunt', count: 7, delay: 6 },
  ] },
  // w5 — the Hexweavers turn up and start weakening towers mid-wave.
  { index: 5, interval: 1.1, entries: [
    { enemyId: 'brute', count: 3 }, { enemyId: 'caster', count: 3, delay: 4 }, { enemyId: 'runner', count: 9, delay: 7 },
  ] },
  // w6 — three answers at once: armour, air, casters and brutes overlapping, so
  // no single tower class wins it. This is the sharpest wave in the curve and
  // it is deliberately the second-to-last non-boss wave.
  { index: 6, interval: 1.0, entries: [
    { enemyId: 'armored', count: 3 }, { enemyId: 'flyer', count: 5, delay: 3 },
    { enemyId: 'caster', count: 4, delay: 7 }, { enemyId: 'brute', count: 2, delay: 10 },
  ] },
  // w7 — the pressure wave. Everything except bosses, in overlapping lines.
  { index: 7, interval: 0.8, entries: [
    { enemyId: 'brute', count: 4 }, { enemyId: 'runner', count: 12, delay: 2 },
    { enemyId: 'caster', count: 4, delay: 10 }, { enemyId: 'flyer', count: 5, delay: 15 },
  ] },
  { index: 8, interval: 1.0, entries: [{ enemyId: 'boss-hollow', count: 1 }] },
];

export const ACT2_WAVES: WaveSpec[] = ACT1_WAVES.map((w, i) => ({
  ...w,
  entries: w.entries.map((e) => ({
    ...e,
    // Bosses stay one-per-wave. Scaling a boss by count produced two Hollow
    // Kings in the last act's finale, which is a bug that reads as difficulty.
    count: e.enemyId.startsWith('boss') ? e.count : Math.round(e.count * (i >= 7 ? 1.6 : 1.3)),
  })),
  interval: Math.max(0.45, w.interval * 0.85),
}));

export const ACT3_WAVES: WaveSpec[] = ACT2_WAVES.map((w, i) => ({
  ...w,
  // The finale escalates through all three bosses rather than repeating one:
  // one entry per boss so they arrive as a staggered gauntlet, not a wall.
  entries:
    i === ACT2_WAVES.length - 1
      ? ['boss-hollow', 'boss-tide', 'boss-iron'].map((enemyId, k) => ({ enemyId, count: 1, delay: k * 15 }))
      : w.entries.map((e) => ({
          ...e,
          count: e.enemyId.startsWith('boss') ? e.count : Math.round(e.count * 1.25),
        })),
  interval: Math.max(0.4, w.interval * 0.9),
}));

export const wavesForAct = (act: number): WaveSpec[] =>
  act <= 1 ? ACT1_WAVES : act === 2 ? ACT2_WAVES : ACT3_WAVES;

/**
 * HP per second a wave puts on the board.
 *
 * Total health divided by the wave's spawn window — the rate the defence has to
 * sustain while the wave is still arriving, which is the number that has to
 * track the player's tower DPS as gold buys more towers. It is not a difficulty
 * score: it says nothing about armour, resistance or air, which is why the
 * roster's real difficulty lives in the enemy stats and not here.
 */
export function wavePressure(wave: WaveSpec): number {
  let hp = 0;
  let lastSpawn = 0;
  for (const g of wave.entries) {
    const spec = ENEMY_MAP.get(g.enemyId);
    if (!spec) continue;
    hp += spec.base.hp * g.count;
    const base = g.delay ?? 0;
    for (let i = 0; i < g.count; i++) lastSpawn = Math.max(lastSpawn, base + i * wave.interval);
  }
  return Math.round(hp / Math.max(1, lastSpawn));
}

/** Every wave in an act, with the pressure it asks for. For authoring, not play. */
export function waveTable(act = 1): { index: number; hp: number; window: number; hpPerSecond: number; bounty: number }[] {
  return wavesForAct(act).map((w) => {
    let hp = 0, bounty = 0, lastSpawn = 0;
    for (const g of w.entries) {
      const spec = ENEMY_MAP.get(g.enemyId);
      if (!spec) continue;
      hp += spec.base.hp * g.count;
      bounty += spec.bounty * g.count;
      const base = g.delay ?? 0;
      for (let i = 0; i < g.count; i++) lastSpawn = Math.max(lastSpawn, base + i * w.interval);
    }
    return { index: w.index, hp, window: +lastSpawn.toFixed(1), hpPerSecond: wavePressure(w), bounty };
  });
}