/**
 * Game content: the enemy roster, the tower roster and wave compositions.
 *
 * Balance intent: each tower answers a specific threat. Warden's slow holds
 * the line, Pyromancer's burn melts swarms, Frostbinder's freeze shuts down
 * the fast lane, Arcanist is the only answer to flyers. Armoured enemies punish
 * pure-physical builds, so elemental damage must stay relevant throughout.
 */
import type { EnemySpec, TowerSpec, WaveSpec } from './types';

/* ------------------------------------------------------------------ *
 * Enemies
 * ------------------------------------------------------------------ */

export const ENEMIES: EnemySpec[] = [
  {
    id: 'grunt',
    name: 'Husk',
    archetype: 'grunt',
    base: { hp: 60, maxHp: 60, armour: 0, speed: 1.15, attack: 6, attackInterval: 1.0, leaks: 1 },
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
    base: { hp: 32, maxHp: 32, armour: 0, speed: 2.5, attack: 4, attackInterval: 0.7, leaks: 1 },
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
    base: { hp: 130, maxHp: 130, armour: 12, speed: 0.85, attack: 10, attackInterval: 1.4, leaks: 1 },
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
    base: { hp: 190, maxHp: 190, armour: 4, speed: 0.7, attack: 18, attackInterval: 1.8, leaks: 1 },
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
    base: { hp: 45, maxHp: 45, armour: 0, speed: 1.9, attack: 5, attackInterval: 0.9, leaks: 1 },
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
    base: { hp: 70, maxHp: 70, armour: 2, speed: 1.0, attack: 8, attackInterval: 1.2, leaks: 1 },
    size: 1.05,
    tint: '#3a5a5a',
    accent: '#6fd4ff',
    resistances: { arcane: 0.6 },
    onHitApply: [{ id: 'weaken', stacks: 1, duration: 2 }],
    bounty: 12,
  },
  {
    id: 'boss',
    name: 'The Hollow King',
    archetype: 'boss',
    base: { hp: 1400, maxHp: 1400, armour: 10, speed: 0.55, attack: 26, attackInterval: 1.5, leaks: 3 },
    size: 2.4,
    tint: '#2a2038',
    accent: '#e0552b',
    resistances: { physical: 0.3, frost: 0.35, lightning: 0.35 },
    bounty: 120,
  },
];

export const ENEMY_MAP = new Map(ENEMIES.map((e) => [e.id, e]));

/* ------------------------------------------------------------------ *
 * Towers
 * ------------------------------------------------------------------ */

export const TOWERS: TowerSpec[] = [
  {
    id: 'warden',
    name: 'Warden',
    class: 'warden',
    damage: 14,
    damageType: 'physical',
    cooldown: 0.75,
    range: 3.2,
    targeting: 'first',
    projectiles: 1,
    splash: 0,
    onHit: { id: 'chill', stacks: 1, duration: 1.4 },
    cost: 60,
    description: 'Fires a slowing bolt. Cheap, reliable, holds a lane.',
    accent: '#7fd4ff',
  },
  {
    id: 'pyromancer',
    name: 'Pyromancer',
    class: 'pyromancer',
    damage: 26,
    damageType: 'fire',
    cooldown: 1.25,
    range: 2.9,
    targeting: 'strongest',
    projectiles: 1,
    splash: 1.15,
    onHit: { id: 'burn', stacks: 4, duration: 3 },
    cost: 95,
    description: 'Lobs an ember that bursts. Splash damage plus burn over time.',
    accent: '#ff6b1a',
  },
  {
    id: 'frostbinder',
    name: 'Frostbinder',
    class: 'frostbinder',
    damage: 11,
    damageType: 'frost',
    cooldown: 1.0,
    range: 3.0,
    targeting: 'closest',
    projectiles: 2,
    splash: 0,
    onHit: { id: 'freeze', stacks: 1, duration: 1.0 },
    cost: 85,
    description: 'Twin shards. Freezes the nearest target solid for a beat.',
    accent: '#6fd4ff',
  },
  {
    id: 'arcanist',
    name: 'Arcanist',
    class: 'arcanist',
    damage: 20,
    damageType: 'arcane',
    cooldown: 1.4,
    range: 3.6,
    targeting: 'last',
    projectiles: 1,
    splash: 0,
    shred: 3,
    cost: 110,
    description: 'Arcs to the leader. The only tower that reaches flyers.',
    accent: '#c06cff',
  },
];

export const TOWER_MAP = new Map(TOWERS.map((t) => [t.id, t]));

/* ------------------------------------------------------------------ *
 * Waves — hand-authored per act so difficulty ramps read as intent
 * ------------------------------------------------------------------ */

export const ACT1_WAVES: WaveSpec[] = [
  { index: 0, interval: 0.95, entries: [{ enemyId: 'grunt', count: 6 }] },
  { index: 1, interval: 0.85, entries: [{ enemyId: 'grunt', count: 6 }, { enemyId: 'runner', count: 3, delay: 3 }] },
  { index: 2, interval: 0.8, entries: [{ enemyId: 'runner', count: 6 }, { enemyId: 'armored', count: 2, delay: 4 }] },
  { index: 3, interval: 0.75, entries: [
    { enemyId: 'grunt', count: 5 }, { enemyId: 'flyer', count: 2, delay: 3 }, { enemyId: 'runner', count: 4, delay: 6 },
  ] },
  { index: 4, interval: 0.7, entries: [
    { enemyId: 'armored', count: 3 }, { enemyId: 'flyer', count: 3, delay: 2 }, { enemyId: 'grunt', count: 6, delay: 5 },
  ] },
  { index: 5, interval: 0.6, entries: [
    { enemyId: 'brute', count: 2 }, { enemyId: 'caster', count: 3, delay: 3 }, { enemyId: 'runner', count: 8, delay: 6 },
  ] },
  { index: 6, interval: 0.55, entries: [
    { enemyId: 'armored', count: 4 }, { enemyId: 'flyer', count: 4, delay: 2 }, { enemyId: 'caster', count: 3, delay: 6 },
  ] },
  { index: 7, interval: 0.45, entries: [
    { enemyId: 'brute', count: 3 }, { enemyId: 'runner', count: 12, delay: 2 },
    { enemyId: 'caster', count: 4, delay: 8 }, { enemyId: 'flyer', count: 5, delay: 12 },
  ] },
  { index: 8, interval: 0.9, entries: [{ enemyId: 'boss', count: 1 }] },
];

export const ACT2_WAVES: WaveSpec[] = ACT1_WAVES.map((w, i) => ({
  ...w,
  entries: w.entries.map((e) => ({
    ...e,
    // Scale counts ~1.5x and tighten spawn spacing.
    count: Math.round(e.count * (i >= 7 ? 1.5 : 1.25)),
  })),
  interval: Math.max(0.35, w.interval * 0.85),
}));

export const wavesForAct = (act: number): WaveSpec[] =>
  act <= 1 ? ACT1_WAVES : ACT2_WAVES;