/**
 * SAVE — run serialisation, schema versioning, and a storage boundary.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Three rules this file exists to enforce
 *
 *  1. **The sim never imports this.** A save file is a boundary, and boundaries
 *     point inwards. `src/game/` must not know that `localStorage` exists, so
 *     this module imports *nothing from the repo at all* — not even the run
 *     types. It describes a run structurally, and integration adapts with a
 *     two-line mapper (see `README-SAVE` at the bottom of this file).
 *
 *  2. **`decode()` never throws.** Corrupt bytes, a hand-edited field, a
 *     truncated write, a save from a build that does not exist yet — all of
 *     them come back as a `LoadResult` with `ok: false` and a reason. A player
 *     with a broken save must reach the title screen and be able to start over,
 *     not a white screen with an exception in the console.
 *
 *  3. **One version number, and forward refusals.** A save written by a NEWER
 *     build is never guessed at. It is refused with `reason: 'future'` so the
 *     game can say "this save is from a newer version" instead of silently
 *     loading half of it and corrupting a run.
 */

/* ------------------------------------------------------------------ *
 * Schema
 * ------------------------------------------------------------------ */

/** Bump when the shape changes, and add the migration below it. */
export const SAVE_VERSION = 3;

export const RUN_KEY = 'spirehold:run';
export const SETTINGS_KEY = 'spirehold:settings';

export type DamageTypeName =
  | 'physical' | 'fire' | 'frost' | 'lightning'
  | 'poison' | 'arcane' | 'holy' | 'void';

export interface SaveCard {
  uid: number;
  /** Card id, resolved against the card registry on load. */
  id: string;
  cost: number;
  upgraded: boolean;
}

export interface SaveStatus {
  id: string;
  stacks: number;
  duration: number;
}

export interface SaveEnemy {
  id: string;
  spec: string;
  hp: number;
  maxHp: number;
  armour: number;
  distance: number;
  x: number;
  z: number;
  angle: number;
  alive: boolean;
  flying: boolean;
  slowFactor: number;
  cd: number;
  hasLeaked: boolean;
  corpse: number;
  statuses: SaveStatus[];
}

export interface SaveTower {
  id: string;
  spec: string;
  cellX: number;
  cellZ: number;
  x: number;
  z: number;
  angle: number;
  cd: number;
  damageDealt: number;
  kills: number;
  level: number;
  invested: number;
  damageBonus: number;
}

export interface SaveCombat {
  phase: 'idle' | 'wave' | 'victory' | 'defeat';
  waveIndex: number;
  elapsed: number;
  interWaveTimer: number;
  seed: number;
  enemies: SaveEnemy[];
  towers: SaveTower[];
}

export interface SaveStats {
  kills: number;
  /** Lifetime damage, towers included. The number on the summary screen. */
  damage: number;
  goldEarned: number;
  cardsPlayed: number;
  turnsTaken: number;
  wavesCleared: number;
  leaks: number;
  towersBuilt: number;
  /** Epoch ms. */
  startedAt: number;
  /** Epoch ms; null while the run is live. */
  endedAt: number | null;
}

export interface SaveMapNode {
  id: string;
  row: number;
  col: number;
  kind: string;
  next: string[];
  x: number;
  y: number;
  visited: boolean;
}

export interface SaveRun {
  /** Schema version. */
  v: number;
  /** Epoch ms of the write. */
  savedAt: number;
  seed: number;
  act: number;
  nodeId: string | null;
  lives: number;
  maxLives: number;
  gold: number;
  energy: number;
  maxEnergy: number;
  turn: number;
  reshuffles: number;
  block: number;
  deck: SaveCard[];
  drawPile: SaveCard[];
  hand: SaveCard[];
  discardPile: SaveCard[];
  exhausted: SaveCard[];
  /** Relic ids, resolved against the relic registry on load. */
  relics: string[];
  stats: SaveStats;
  map: SaveMapNode[];
  /** Null between combats. Mid-wave state IS saved — see the note below. */
  combat: SaveCombat | null;
  /** How the run ended, once it has. Drives the summary screen. */
  outcome: 'active' | 'victory' | 'defeat';
}

/* ------------------------------------------------------------------ *
 * Results
 * ------------------------------------------------------------------ */

export type LoadFailure = 'missing' | 'corrupt' | 'future' | 'unavailable';

export type LoadResult =
  | { ok: true; save: SaveRun; migratedFrom: number | null }
  | { ok: false; reason: LoadFailure; detail: string };

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/* ------------------------------------------------------------------ *
 * Encode / decode
 * ------------------------------------------------------------------ */

/** Serialise. Throws only on a genuine programmer error (a cycle in `save`). */
export function encode(save: SaveRun): string {
  return JSON.stringify(save);
}

/**
 * Parse, migrate and validate. Total function: there is no input for which it
 * throws, and every rejection names its reason.
 */
export function decode(raw: string | null | undefined): LoadResult {
  if (raw == null || raw === '') {
    return { ok: false, reason: 'missing', detail: 'no save at this key' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, reason: 'corrupt', detail: `not JSON: ${(err as Error).message}` };
  }
  if (!isRecord(parsed)) {
    return { ok: false, reason: 'corrupt', detail: 'top level is not an object' };
  }

  const v = num(parsed['v'], NaN);
  if (!Number.isFinite(v)) {
    return { ok: false, reason: 'corrupt', detail: 'missing schema version' };
  }
  if (v > SAVE_VERSION) {
    // Refused, never guessed. Guessing here is how a run disappears.
    return {
      ok: false,
      reason: 'future',
      detail: `save is schema v${v}, this build reads up to v${SAVE_VERSION}`,
    };
  }

  let body: unknown = parsed;
  const from = v;
  try {
    for (let step = Math.floor(v); step < SAVE_VERSION; step++) {
      const migrate = MIGRATIONS[step];
      if (!migrate) {
        return { ok: false, reason: 'corrupt', detail: `no migration from v${step}` };
      }
      body = migrate(body as Record<string, unknown>);
    }
  } catch (err) {
    return { ok: false, reason: 'corrupt', detail: `migration v${from}: ${(err as Error).message}` };
  }

  const save = validateRun(body);
  if (!save) {
    return { ok: false, reason: 'corrupt', detail: 'fields failed validation after migration' };
  }
  return { ok: true, save, migratedFrom: from === SAVE_VERSION ? null : from };
}

/**
 * Migrations, keyed by the version they upgrade FROM.
 *
 * A migration is `(raw) => raw` and must be total: it may return anything, and
 * `validateRun` is what decides whether the result is a run. Writing the
 * migration as a real function rather than a comment is what stops the schema
 * history from being folklore.
 */
export const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => unknown> = {
  /** v1 → v2: the stats block did not exist; derive what can be derived. */
  1: (raw) => ({
    ...raw,
    stats: {
      kills: 0, damage: 0, goldEarned: 0, cardsPlayed: 0, turnsTaken: 0,
      wavesCleared: 0, leaks: 0, towersBuilt: 0,
      startedAt: num(raw['savedAt'], 0), endedAt: null,
    },
    block: 0,
  }),
  /** v2 → v3: mid-combat state was added, and `outcome` became explicit. */
  2: (raw) => ({ ...raw, combat: null, outcome: 'active' }),
};

/* ------------------------------------------------------------------ *
 * Validation
 * ------------------------------------------------------------------ */

/**
 * Build a `SaveRun` out of unknown data, or return null.
 *
 * The policy is *field-level, not object-level*: a save whose `gold` is a
 * string keeps its (coerced) gold and loses nothing else. Only a save missing
 * the spine — seed, piles, lives — is rejected outright, because there is no
 * run to salvage from it.
 */
export function validateRun(raw: unknown): SaveRun | null {
  if (!isRecord(raw)) return null;

  const seed = num(raw['seed'], NaN);
  const gold = num(raw['gold'], NaN);
  const lives = num(raw['lives'], NaN);
  const maxLives = num(raw['maxLives'], NaN);
  const deck = cards(raw['deck']);
  const drawPile = cards(raw['drawPile']);
  const discardPile = cards(raw['discardPile']);
  const hand = cards(raw['hand']);
  const exhausted = cards(raw['exhausted']);
  // The spine. No seed, no gold, no lives, no deck → not a run.
  if (![seed, gold, lives, maxLives].every(Number.isFinite)) return null;
  if (deck === null || drawPile === null || discardPile === null || hand === null || exhausted === null) return null;

  return {
    v: SAVE_VERSION,
    savedAt: num(raw['savedAt'], 0),
    seed,
    act: Math.max(1, Math.round(num(raw['act'], 1))),
    nodeId: str(raw['nodeId']),
    lives: clampInt(lives, 0, 1e6),
    maxLives: Math.max(1, clampInt(maxLives, 1, 1e6)),
    gold: Math.max(0, Math.round(gold)),
    energy: clampInt(num(raw['energy'], 3), 0, 99),
    maxEnergy: clampInt(num(raw['maxEnergy'], 3), 1, 99),
    turn: clampInt(num(raw['turn'], 0), 0, 1e6),
    reshuffles: clampInt(num(raw['reshuffles'], 0), 0, 1e6),
    block: Math.max(0, num(raw['block'], 0)),
    deck,
    drawPile,
    hand,
    discardPile,
    exhausted,
    relics: strArray(raw['relics']),
    stats: stats(raw['stats']),
    map: mapNodes(raw['map']),
    combat: combat(raw['combat']),
    outcome: outcome(raw['outcome']),
  };
}

/* ------------------------------------------------------------------ *
 * Storage
 * ------------------------------------------------------------------ */

export interface SaveStore {
  /** Write. Returns false when storage is unavailable or the quota is full. */
  save(run: SaveRun): boolean;
  /** Read. Never throws; see `LoadResult`. */
  load(): LoadResult;
  clear(): void;
  has(): boolean;
  /** Cheap preview without a full parse. */
  peek(): { savedAt: number; act: number; gold: number; lives: number; outcome: string } | null;
}

/**
 * `localStorage`, or null.
 *
 * The single DOM touch in this file. It is wrapped because `localStorage` is
 * not merely absent in some embeddings — it *throws* on access when cookies
 * are blocked, and a save screen that crashes there has defeated its own
 * purpose.
 */
export function defaultStorage(): StorageLike | null {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return null;
    // Probe once: Safari private mode has the object and throws on write.
    const probe = '__spirehold_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return null;
  }
}

export function makeStore(storage: StorageLike | null = defaultStorage()): SaveStore {
  return {
    save(run: SaveRun): boolean {
      if (!storage) return false;
      try {
        const stamped: SaveRun = { ...run, savedAt: Date.now(), v: SAVE_VERSION };
        storage.setItem(RUN_KEY, encode(stamped));
        return true;
      } catch {
        return false;
      }
    },
    load(): LoadResult {
      if (!storage) return { ok: false, reason: 'unavailable', detail: 'no storage backend' };
      let raw: string | null;
      try {
        raw = storage.getItem(RUN_KEY);
      } catch (err) {
        return { ok: false, reason: 'unavailable', detail: (err as Error).message };
      }
      return decode(raw);
    },
    clear(): void {
      try { storage?.removeItem(RUN_KEY); } catch { /* nothing to do */ }
    },
    has(): boolean {
      if (!storage) return false;
      try {
        const raw = storage.getItem(RUN_KEY);
        return raw != null && raw !== '';
      } catch {
        return false;
      }
    },
    peek() {
      const r = this.load();
      if (!r.ok) return null;
      return {
        savedAt: r.save.savedAt,
        act: r.save.act,
        gold: r.save.gold,
        lives: r.save.lives,
        outcome: r.save.outcome,
      };
    },
  };
}

/* ------------------------------------------------------------------ *
 * Settings (the same boundary, a different payload)
 * ------------------------------------------------------------------ */

export interface SaveSettings {
  v: number;
  /** Render scale multiplier. */
  resolutionScale: number;
  master: number;
  sfx: number;
  music: number;
  muted: boolean;
  reducedMotion: boolean;
  /** Colour-blind-safe palette. */
  colourBlind: boolean;
}

export const DEFAULT_SAVE_SETTINGS: Readonly<SaveSettings> = {
  v: SAVE_VERSION,
  resolutionScale: 1,
  master: 0.8,
  sfx: 0.85,
  music: 0.7,
  muted: false,
  reducedMotion: false,
  colourBlind: false,
};

export function encodeSettings(s: SaveSettings): string {
  return JSON.stringify({ ...s, v: SAVE_VERSION });
}

export function decodeSettings(raw: string | null | undefined): SaveSettings {
  if (!raw) return { ...DEFAULT_SAVE_SETTINGS };
  try {
    const o = JSON.parse(raw);
    if (!isRecord(o)) return { ...DEFAULT_SAVE_SETTINGS };
    const v = num(o['v'], 1);
    if (v > SAVE_VERSION) return { ...DEFAULT_SAVE_SETTINGS };
    return {
      v: SAVE_VERSION,
      resolutionScale: clamp(num(o['resolutionScale'], 1), 0.5, 2),
      master: clamp(num(o['master'], DEFAULT_SAVE_SETTINGS.master), 0, 1),
      sfx: clamp(num(o['sfx'], DEFAULT_SAVE_SETTINGS.sfx), 0, 1),
      music: clamp(num(o['music'], DEFAULT_SAVE_SETTINGS.music), 0, 1),
      muted: bool(o['muted'], false),
      reducedMotion: bool(o['reducedMotion'], false),
      colourBlind: bool(o['colourBlind'], false),
    };
  } catch {
    return { ...DEFAULT_SAVE_SETTINGS };
  }
}

export function loadSettings(storage: StorageLike | null = defaultStorage()): SaveSettings {
  if (!storage) return { ...DEFAULT_SAVE_SETTINGS };
  try {
    return decodeSettings(storage.getItem(SETTINGS_KEY));
  } catch {
    return { ...DEFAULT_SAVE_SETTINGS };
  }
}

export function saveSettings(s: SaveSettings, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SETTINGS_KEY, encodeSettings(s));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * Field readers — small, total, and boring on purpose
 * ------------------------------------------------------------------ */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  // Coerce numeric strings. A hand-edited save should not be a dead run.
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null;
}

function strArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === 'string');
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

const clampInt = (v: number, lo: number, hi: number): number => Math.round(clamp(v, lo, hi));

/**
 * One pile of cards.
 *
 * A malformed CARD is dropped and the rest of the pile survives. Returning
 * null for the whole pile — which is what this did — meant one card that lost
 * its `id` in a truncated write cost the player an entire run, thirty cards
 * and an hour of play, to fix a single field. That is the opposite of the
 * field-level policy the rest of this file follows: a save whose `gold` is a
 * string keeps its gold, so a save whose 7th card is broken keeps its 29 other
 * cards.
 *
 * A pile that is not an array at all still rejects the run, because there is
 * nothing there to salvage and `validateRun` treats the piles as its spine.
 */
function cards(v: unknown): SaveCard[] | null {
  if (!Array.isArray(v)) return null;
  const out: SaveCard[] = [];
  for (const c of v) {
    if (!isRecord(c)) continue;
    const id = str(c['id']);
    if (!id) continue;
    out.push({
      uid: clampInt(num(c['uid'], out.length), 0, 1e7),
      id,
      cost: clampInt(num(c['cost'], 1), 0, 99),
      upgraded: bool(c['upgraded'], false),
    });
  }
  return out;
}

function statuses(v: unknown): SaveStatus[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isRecord).map((s) => ({
    id: str(s['id']) ?? 'burn',
    stacks: clampInt(num(s['stacks'], 1), 0, 999),
    duration: num(s['duration'], 0),
  }));
}

function combat(v: unknown): SaveCombat | null {
  if (!isRecord(v)) return null;
  const enemies: SaveEnemy[] = Array.isArray(v['enemies'])
    ? v['enemies'].filter(isRecord).map((e) => ({
        id: str(e['id']) ?? '',
        spec: str(e['spec']) ?? 'grunt',
        hp: Math.max(0, num(e['hp'], 0)),
        maxHp: Math.max(1, num(e['maxHp'], 1)),
        armour: Math.max(0, num(e['armour'], 0)),
        distance: Math.max(0, num(e['distance'], 0)),
        x: num(e['x'], 0),
        z: num(e['z'], 0),
        angle: num(e['angle'], 0),
        alive: bool(e['alive'], false),
        flying: bool(e['flying'], false),
        slowFactor: clamp(num(e['slowFactor'], 1), 0, 4),
        cd: num(e['cd'], 0),
        hasLeaked: bool(e['hasLeaked'], false),
        corpse: Math.max(0, num(e['corpse'], 0)),
        statuses: statuses(e['statuses']),
      })).filter((e) => e.id !== '')
    : [];
  const towers: SaveTower[] = Array.isArray(v['towers'])
    ? v['towers'].filter(isRecord).map((t) => ({
        id: str(t['id']) ?? '',
        spec: str(t['spec']) ?? 'warden',
        cellX: clampInt(num(t['cellX'], 0), -64, 64),
        cellZ: clampInt(num(t['cellZ'], 0), -64, 64),
        x: num(t['x'], 0),
        z: num(t['z'], 0),
        angle: num(t['angle'], 0),
        cd: num(t['cd'], 0),
        damageDealt: Math.max(0, num(t['damageDealt'], 0)),
        kills: Math.max(0, Math.round(num(t['kills'], 0))),
        level: clampInt(num(t['level'], 1), 1, 99),
        invested: Math.max(0, num(t['invested'], 0)),
        damageBonus: clamp(num(t['damageBonus'], 1), 0, 100),
      })).filter((t) => t.id !== '')
    : [];
  return {
    phase: phase(v['phase']),
    waveIndex: Math.round(num(v['waveIndex'], -1)),
    elapsed: Math.max(0, num(v['elapsed'], 0)),
    interWaveTimer: Math.max(0, num(v['interWaveTimer'], 0)),
    seed: Math.round(num(v['seed'], 0)),
    enemies,
    towers,
  };
}

function stats(v: unknown): SaveStats {
  const o = isRecord(v) ? v : {};
  return {
    kills: Math.max(0, Math.round(num(o['kills'], 0))),
    damage: Math.max(0, num(o['damage'], 0)),
    goldEarned: Math.max(0, Math.round(num(o['goldEarned'], 0))),
    cardsPlayed: Math.max(0, Math.round(num(o['cardsPlayed'], 0))),
    turnsTaken: Math.max(0, Math.round(num(o['turnsTaken'], 0))),
    wavesCleared: Math.max(0, Math.round(num(o['wavesCleared'], 0))),
    leaks: Math.max(0, Math.round(num(o['leaks'], 0))),
    towersBuilt: Math.max(0, Math.round(num(o['towersBuilt'], 0))),
    startedAt: num(o['startedAt'], 0),
    endedAt: o['endedAt'] == null ? null : num(o['endedAt'], 0),
  };
}

function mapNodes(v: unknown): SaveMapNode[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isRecord).map((n) => ({
    id: str(n['id']) ?? '',
    row: Math.round(num(n['row'], 0)),
    col: Math.round(num(n['col'], 0)),
    kind: str(n['kind']) ?? 'combat',
    next: strArray(n['next']),
    x: num(n['x'], 0),
    y: num(n['y'], 0),
    visited: bool(n['visited'], false),
  })).filter((n) => n.id !== '');
}

function phase(v: unknown): SaveCombat['phase'] {
  return v === 'wave' || v === 'victory' || v === 'defeat' ? v : 'idle';
}

function outcome(v: unknown): SaveRun['outcome'] {
  return v === 'victory' || v === 'defeat' ? v : 'active';
}

/* ------------------------------------------------------------------ *
 * Integration note (kept here, where the reader will find it)
 * ─────────────────────────────────────────────────────────────────────────
 *
 *   // in main.ts — the whole adapter:
 *   import { makeStore, type SaveRun } from './core/save';
 *   const store = makeStore();
 *   store.save(snapshotOf(run));          // snapshotOf lives in game/, not here
 *   const r = store.load();
 *   if (r.ok) restore(r.save);            // resolve card/relic ids, rebuild maps
 *
 * `src/game/` stays pure: it exports a `snapshot(run)` that returns plain data
 * and a `restore(save)` that rebuilds `RunState`. Neither mentions storage, and
 * neither of them is allowed to.
 */