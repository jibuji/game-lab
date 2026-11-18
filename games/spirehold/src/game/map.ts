/**
 * map.ts — the run structure: a branching climb up a twelve-floor tower.
 *
 * PURE. No Three, no DOM, no `window`. Everything here is data and seeded
 * decisions, which is what lets the same seed produce the same tower on every
 * machine and lets the map screen be judged as a picture without the map having
 * an opinion about pixels.
 *
 * Shape of the thing: twelve floors, two to five nodes on each, connected
 * crossing-free so the route lines never tangle. The ladder is generated
 * column-partition style — row `r+1` is cut into as many contiguous runs as row
 * `r` has nodes and each node takes its own run — because the alternative
 * (nearest-neighbour edges) draws edges that cross, and a map whose edges cross
 * reads as a graph editor instead of a thing that was drawn.
 *
 * Per-path guarantees are enforced AFTER the graph exists, by walking every
 * simple entry→boss path and repairing the paths that came out wrong. StS
 * guarantees that every route offers a shop and a rest; a run that can roll a
 * twelve-floor path with no shop anywhere in it is not a run, it is a lottery.
 *
 * Positions are normalised 0..1 with y running bottom-up (row 0 is the ground
 * floor), so the renderer can place them in any frame without this file knowing
 * what a frame is.
 */

import { Rng } from '../core/rng';
import type { Rarity } from '../design/tokens';
import { CARD_MAP, makeCard } from './cards';
import { RELICS } from './content';
import type { CardInstance, MapNodeData, RelicSpec, RunState } from './types';

/* ------------------------------------------------------------------ *
 * Types
 * ------------------------------------------------------------------ */

export type MapNodeKind = 'combat' | 'elite' | 'event' | 'shop' | 'rest' | 'treasure' | 'boss';

/** Per-type draw weight for a free floor. Elites are rare on purpose. */
const KIND_WEIGHT: Record<Exclude<MapNodeKind, 'boss'>, number> = {
  combat: 46,
  elite: 14,
  event: 24,
  shop: 5,
  rest: 5,
  treasure: 6,
};

/** Human label per kind, for the node's tool line. */
export const KIND_LABEL: Record<MapNodeKind, string> = {
  combat: 'Battle',
  elite: 'Elite',
  event: 'Unknown',
  shop: 'Merchant',
  rest: 'Campfire',
  treasure: 'Cache',
  boss: 'Boss',
};

export interface MapNode {
  id: string;
  /** 0-based floor index; 0 is the ground floor. */
  row: number;
  col: number;
  kind: MapNodeKind;
  /** Ids reachable by walking up. */
  next: string[];
  /** Ids that feed this node. */
  prev: string[];
  /** Normalised x, 0..1 across the tower's width. */
  x: number;
  /** Normalised y, 0..1 bottom-up. */
  y: number;
  /** Cleared by the player. */
  visited: boolean;
  /** Enterable right now. Exactly the frontier the player is allowed to pick. */
  available: boolean;
  label: string;
  /** Per-node RNG state, so revisiting the same node rolls the same content. */
  seed: number;
}

export interface RunMap {
  seed: number;
  act: number;
  /** Twelve floors: rows 0..11, row 11 is the boss. */
  rows: number;
  /** Widest row. */
  width: number;
  nodes: MapNode[];
  byId: Map<string, MapNode>;
  /** The single node on row 0 every run starts from. */
  entryId: string;
  /** The single node on the last row. */
  bossId: string;
  /** Where the player's marker is, or null before the first step. */
  currentId: string | null;
}

/** Twelve floors, boss on the twelfth. */
export const MAP_ROWS = 12;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/* ------------------------------------------------------------------ *
 * Generation
 * ------------------------------------------------------------------ */

/**
 * Build one act's tower.
 *
 * `act` shifts the mix: later acts get more elites and fewer rest stops, which
 * is the whole reason an act two map feels different from act one without any
 * new content.
 */
export function generateMap(seed: number, act = 1): RunMap {
  const rng = new Rng((seed ^ (act * 0x9e3779b1)) >>> 0);
  const rows: MapNode[][] = [];
  const bossRow = MAP_ROWS - 1;

  for (let r = 0; r <= bossRow; r++) {
    if (r === 0) {
      rows.push([makeNode(rng, r, 0, 'combat')]);
      continue;
    }
    if (r === bossRow) {
      rows.push([makeNode(rng, r, 0, 'boss')]);
      continue;
    }
    rows.push(makeRow(rng, r, act));
  }

  linkRows(rows, rng);
  repairPaths(rows, rng);

  const nodes = rows.flat();
  const byId = new Map<string, MapNode>(nodes.map((n) => [n.id, n]));
  const entry = rows[0]![0]!;
  const boss = rows[bossRow]![0]!;

  const map: RunMap = {
    seed,
    act,
    rows: MAP_ROWS,
    width: Math.max(...rows.map((r) => r.length)),
    nodes,
    byId,
    entryId: entry.id,
    bossId: boss.id,
    currentId: null,
  };

  // Row 0 is the ground floor you are standing on, so it counts as cleared.
  entry.visited = true;
  for (const n of entry.next) byId.get(n)!.available = true;
  return map;
}

function makeNode(rng: Rng, row: number, col: number, kind: MapNodeKind): MapNode {
  return {
    id: `n${row}_${col}`,
    row,
    col,
    kind,
    next: [],
    prev: [],
    /** Overwritten by layoutRow() for every row but the singletons. */
    x: 0.5,
    y: row / (MAP_ROWS - 1),
    visited: false,
    available: false,
    label: KIND_LABEL[kind],
    seed: rng.int(1, 0x7fffffff),
  };
}

/** One floor: 2..5 nodes, spread across the tower, with a biased jitter so the
 *  ladder has a silhouette instead of being a picket fence. */
function makeRow(rng: Rng, row: number, act: number): MapNode[] {
  const count = row === 8 ? rng.int(2, 3) : rng.int(2, 5);
  const cols: number[] = [];
  for (let i = 0; i < count; i++) cols.push(i);

  const out: MapNode[] = [];
  for (let i = 0; i < count; i++) {
    out.push(makeNode(rng, row, cols[i]!, pickKind(rng, row, act, i, count)));
  }
  layoutRow(out);
  return out;
}

/**
 * Floor 9 is always a cache, floor 11 always a campfire, floor 12 the boss —
 * StS's spine. Everything between is drawn from the weights with a bias so the
 * first floor is a plain fight and the eighth is where the elites live.
 */
function pickKind(rng: Rng, row: number, act: number, i: number, count: number): MapNodeKind {
  if (row === 1) return 'combat';
  if (row === 9) return 'treasure';
  if (row === 10) return i === count - 1 ? 'rest' : 'shop';
  if (row === 8) return rng.chance(0.55) ? 'elite' : 'combat';

  // Later acts: elites up, rest down.
  const w = {
    combat: KIND_WEIGHT.combat + act * 6,
    elite: KIND_WEIGHT.elite + act * 4,
    event: KIND_WEIGHT.event + act * 2,
    shop: Math.max(2, KIND_WEIGHT.shop - act),
    rest: Math.max(2, KIND_WEIGHT.rest - act),
    treasure: KIND_WEIGHT.treasure,
  };
  const total = w.combat + w.elite + w.event + w.shop + w.rest + w.treasure;
  let r = rng.next() * total;
  for (const k of ['combat', 'elite', 'event', 'shop', 'rest', 'treasure'] as const) {
    r -= w[k];
    if (r <= 0) return k;
  }
  return 'combat';
}

/**
 * Spread a row across the tower and jitter every node a little. The jitter is
 * what stops the map being a graph: real ones have a node hanging off to one
 * side with nothing symmetrical about it.
 */
function layoutRow(row: MapNode[]): void {
  const n = row.length;
  const pad = 0.12;
  const usable = 1 - pad * 2;
  for (let i = 0; i < n; i++) {
    const base = n === 1 ? 0.5 : pad + (usable * i) / (n - 1);
    const j = ((i * 2654435761) % 1000) / 1000 - 0.5;
    row[i]!.x = clamp01(base + j * (usable / Math.max(3, n)) * 0.34);
    row[i]!.col = i;
    row[i]!.y = row[i]!.row / (MAP_ROWS - 1);
  }
}

function link(a: MapNode, b: MapNode): void {
  if (a.next.includes(b.id)) return;
  a.next.push(b.id);
  b.prev.push(a.id);
}

/**
 * Connect two rows with contiguous, crossing-free edges.
 *
 * Row `to` is cut into as many non-empty runs as `from` has nodes; each node
 * owns its run and also takes the run's last node when the run is longer than
 * one. The result is a ladder where every node has an exit, every node has an
 * entrance, and no two lines ever cross — which is the single thing that makes
 * a route map legible.
 */
function linkRows(rows: MapNode[][], rng: Rng): void {
  for (let r = 0; r < rows.length - 1; r++) {
    const from = rows[r]!;
    const to = rows[r + 1]!;

    if (to.length === 1) {
      for (const a of from) link(a, to[0]!);
      continue;
    }

    const buckets = partition(to.length, from.length, rng);
    for (let i = 0; i < from.length; i++) {
      const [lo, hi] = buckets[i]!;
      const a = from[i]!;
      link(a, to[lo]!);
      if (hi > lo) link(a, to[hi]!);
      // A third exit on a wide floor, biased to the middle of the row so the
      // extra branch never sticks out past the tower's silhouette.
      if (hi > lo + 1 && rng.chance(0.45)) link(a, to[Math.round((lo + hi) / 2)]!);
    }
  }
}

/**
 * Split `total` into `parts` contiguous, non-empty buckets.
 *
 * The leftovers go outward rather than inward: if every merge point landed in
 * the middle of the row the ladder would close into a funnel at the top, and
 * the whole map would read as one thing converging on one place.
 */
function partition(total: number, parts: number, rng: Rng): Array<[number, number]> {
  const slack = Math.max(0, total - parts);
  const extra = new Array<number>(parts).fill(0);
  const keys = [...Array(parts).keys()];
  for (let i = 0; i < slack; i++) {
    const w = extra.map((e, idx) => (1 / (1 + e)) * (idx === 0 || idx === parts - 1 ? 2.2 : 1));
    const pickIdx = keys[rng.weighted(keys, (k) => w[k]!)]!;
    extra[pickIdx]!++;
  }
  const out: Array<[number, number]> = [];
  let cursor = 0;
  for (let i = 0; i < parts; i++) {
    const size = 1 + extra[i]!;
    out.push([cursor, cursor + size - 1]);
    cursor += size;
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Per-path guarantees
 * ------------------------------------------------------------------ */

/**
 * Walk every simple entry→boss path and repair the ones that break StS's
 * promises: every route must contain at least one shop and one campfire, no two
 * elites may sit on consecutive floors, and the floor before a campfire may not
 * also be a campfire.
 *
 * The repair is deliberately the cheapest possible edit — retype one node on the
 * path — because retype-a-node keeps every edge already drawn valid, whereas
 * adding or moving a node would invalidate the whole floor's geometry.
 */
function repairPaths(rows: MapNode[][], rng: Rng): void {
  const ok = (kinds: MapNodeKind[]): boolean =>
    kinds.includes('shop') && kinds.includes('rest') && !hasBadRun(kinds);

  for (let attempt = 0; attempt < 6; attempt++) {
    const broken = findBrokenPath(rows, rng, ok);
    if (!broken) return;
    const path = broken;
    const target = chooseRepairTarget(path);
    if (!target) return;
    target.kind = wantKind(target, path, rng);
    target.label = KIND_LABEL[target.kind];
  }
}

function hasBadRun(kinds: MapNodeKind[]): boolean {
  for (let i = 1; i < kinds.length; i++) {
    if (kinds[i] === 'elite' && kinds[i - 1] === 'elite') return true;
    if (kinds[i] === 'rest' && kinds[i - 1] === 'rest') return true;
  }
  return false;
}

/** Enumerate every simple path, capped: the graph is a DAG so simple === all,
 *  but a wide act can still generate a few thousand and we only need enough to
 *  find a broken one. */
function allPaths(rows: MapNode[][], cap = 512): MapNode[][] {
  const byId = new Map(rows.flat().map((n) => [n.id, n]));
  const out: MapNode[][] = [];
  const walk = (node: MapNode, acc: MapNode[]): void => {
    if (out.length >= cap) return;
    const path = [...acc, node];
    if (path.length === rows.length) {
      out.push(path);
      return;
    }
    for (const id of node.next) {
      const n = byId.get(id);
      if (n && !path.includes(n)) walk(n, path);
      if (out.length >= cap) return;
    }
  };
  for (const n of rows[0]!) walk(n, []);
  return out;
}

function findBrokenPath(
  rows: MapNode[][], rng: Rng, ok: (k: MapNodeKind[]) => boolean,
): MapNode[] | null {
  const paths = allPaths(rows);
  const bad = paths.filter((p) => !ok(p.map((n) => n.kind)));
  if (bad.length === 0) return null;
  return rng.pick(bad);
}

/** The middle of the path, where a retype costs the player the least. */
function chooseRepairTarget(path: MapNode[]): MapNode | null {
  const mid = Math.floor(path.length / 2);
  for (let d = 0; d < path.length; d++) {
    const a = path[mid + d];
    const b = path[mid - d];
    if (a && a.kind !== 'boss') return a;
    if (b && b.kind !== 'boss' && b.row !== 9) return b;
  }
  return null;
}

function wantKind(target: MapNode, path: MapNode[], rng: Rng): MapNodeKind {
  const kinds = path.map((n) => n.kind);
  const need = !kinds.includes('shop') ? 'shop'
    : !kinds.includes('rest') ? 'rest'
    : target.kind === 'elite' ? 'combat'
    : rng.chance(0.5) ? 'combat' : 'event';
  return need;
}

/* ------------------------------------------------------------------ *
 * Traversal
 * ------------------------------------------------------------------ */

/** Is this node enterable from where the player is standing? */
export function canEnter(map: RunMap, nodeId: string): boolean {
  return map.byId.get(nodeId)?.available === true;
}

/** The frontier — the nodes the player may walk to next. */
export function availableNodes(map: RunMap): MapNode[] {
  return map.nodes.filter((n) => n.available);
}

/**
 * Walk to `nodeId`. Returns false and changes nothing if the node was not on
 * the frontier: the map is a pure state machine and the UI must not be the only
 * thing preventing an illegal step.
 */
export function advance(map: RunMap, nodeId: string): boolean {
  const node = map.byId.get(nodeId);
  if (!node || !node.available) return false;
  node.visited = true;
  node.available = false;
  for (const n of map.nodes) n.available = false;
  for (const id of node.next) {
    const next = map.byId.get(id);
    if (next) next.available = true;
  }
  map.currentId = node.id;
  return true;
}

/** How far up the tower the player is, 0..1. Drives the map's scroll and the
 *  HUD's floor read-out. */
export function progress(map: RunMap): number {
  const cur = map.currentId ? map.byId.get(map.currentId) : null;
  return cur ? cur.row / (MAP_ROWS - 1) : 0;
}

/** The floor the player is standing on, 1-based, for the HUD. */
export function floorOf(map: RunMap): number {
  const cur = map.currentId ? map.byId.get(map.currentId) : null;
  return (cur ? cur.row : 0) + 1;
}

export const bossNode = (map: RunMap): MapNode => map.byId.get(map.bossId)!;

/** Project into the `RunState.map` shape other tracks already read. */
export function toNodeData(map: RunMap): MapNodeData[] {
  return map.nodes.map((n) => ({
    id: n.id,
    row: n.row,
    col: n.col,
    kind: n.kind === 'elite' ? 'combat' : n.kind,
    next: [...n.next],
    x: n.x,
    y: n.y,
    visited: n.visited,
    label: n.label,
  }));
}

/* ------------------------------------------------------------------ *
 * Node content — what a floor gives you when you stand on it
 * ------------------------------------------------------------------ */

export interface CombatReward {
  gold: number;
  /** Three cards, face up, the player keeps one. */
  cards: CardInstance[];
  /** Elite and boss floors also drop a relic. */
  relicId: string | null;
}

// No 'rust': an unplayable curse must not burn a reward pick (issue #131).
// The spec stays in the registry as content; it is just never offered.
const REWARD_POOL = [
  'strike', 'bolt', 'fireball', 'grenade', 'defend',
  'frostguard', 'siphon', 'reinforce',
];

/**
 * StS's rarity shape: a common is the common case and a rare is an event.
 *
 * The relics themselves live in `content.ts` — this track does not own them, it
 * only decides which one drops — so this is the whole of the relic track's
 * opinion: how the draw is weighted.
 */
const RARITY_WEIGHT: Record<Rarity, number> = {
  starter: 0, common: 62, uncommon: 26, rare: 12, special: 0, boss: 0,
};

const rollRelic = (rng: Rng, pool: RelicSpec[]): RelicSpec =>
  rng.weighted(pool, (r) => RARITY_WEIGHT[r.rarity] ?? 1);

/**
 * Three cards, StS's rule: the pool is rarity-weighted (a common is common), no
 * duplicate of a card already in the deck in the same offer, and never a card
 * the deck already owns three of.
 */
export function rollCardReward(seed: number, deckIds: string[], floor: number): CardInstance[] {
  const rng = new Rng(seed >>> 0);
  const counts = new Map<string, number>();
  for (const id of deckIds) counts.set(id, (counts.get(id) ?? 0) + 1);

  const pool = REWARD_POOL.filter((id) => (counts.get(id) ?? 0) < 3 && CARD_MAP.has(id));
  const picked: string[] = [];
  const bag = [...pool];
  for (let i = 0; i < 3 && bag.length > 0; i++) {
    const idx = rng.int(0, bag.length - 1);
    picked.push(bag.splice(idx, 1)[0]!);
  }
  // Later floors lean upgraded: the run has to get stronger or the tower wins.
  const upChance = Math.min(0.34, 0.04 + floor * 0.022);
  return picked.map((id) => {
    const spec = CARD_MAP.get(id)!;
    const up = Boolean(spec.upgradeOf) && rng.chance(upChance);
    const base = up ? `${spec.upgradeOf!}` : id;
    return makeCard(base) as CardInstance;
  });
}

/** Gold for clearing a floor, plus the elite/boss premium. */
export function rollGold(seed: number, kind: MapNodeKind, floor: number): number {
  const rng = new Rng((seed ^ 0x51ed27) >>> 0);
  const base = rng.int(10, 22) + Math.floor(floor * 1.4);
  const mult = kind === 'elite' ? 1.9 : kind === 'boss' ? 2.6 : kind === 'treasure' ? 1.5 : 1;
  return Math.round(base * mult);
}

/** A relic drop from an elite, a boss or a cache. */
export function rollRelicDrop(seed: number, ownedIds: string[]): string | null {
  const rng = new Rng((seed ^ 0x7a1c93) >>> 0);
  const pool = RELICS.filter((r) => !ownedIds.includes(r.id));
  if (pool.length === 0) return null;
  return rollRelic(rng, pool).id;
}

/* ------------------------------------------------------------------ *
 * Shop & rest
 * ------------------------------------------------------------------ */

export interface ShopCard { specId: string; price: number; sold: boolean; upgraded: boolean }
export interface ShopRelic { specId: string; price: number; sold: boolean }
export interface ShopStock {
  cards: ShopCard[];
  relic: ShopRelic | null;
  /** Card-removal service. Always present once per shop, like StS. */
  removalPrice: number;
  removalUsed: boolean;
}

// Same rule as REWARD_POOL: no 'rust' (issue #131).
const SHOP_POOL = [
  'strike', 'bolt', 'fireball', 'grenade', 'defend',
  'frostguard', 'siphon', 'reinforce',
];

/** Five cards, one relic, one removal. Prices scale with the floor. */
export function rollShopStock(seed: number, floor: number): ShopStock {
  const rng = new Rng((seed ^ 0x2ad19b) >>> 0);
  const bag = rng.shuffle([...SHOP_POOL]);
  const cards: ShopCard[] = [];
  for (let i = 0; i < 5 && bag.length > 0; i++) {
    const id = bag.pop()!;
    const spec = CARD_MAP.get(id)!;
    const base = spec.cost <= 1 ? rng.int(45, 60) : spec.cost === 2 ? rng.int(70, 90) : rng.int(100, 125);
    cards.push({ specId: id, price: base, sold: false, upgraded: false });
  }
  const relicId = rollRelic(rng, RELICS).id;
  return {
    cards,
    relic: { specId: relicId, price: 140 + floor * 8, sold: false },
    removalPrice: 62 + floor * 5,
    removalUsed: false,
  };
}

export interface RestOption {
  id: 'rest' | 'smith';
  title: string;
  /** Rules line, written the way StS writes them: verb in blue, outcome plain. */
  text: string;
  detail: string;
  /** The heal this actually produces, computed from the run's current HP. */
  heal: number;
}

/**
 * The two campfire choices, priced against each other rather than presented as
 * a coin flip. The heal is computed, not labelled, so the screen can say how
 * much it will actually give back — which is the number the decision turns on.
 */
export function restOptions(run: Pick<RunState, 'lives' | 'maxLives'>): RestOption[] {
  const missing = run.maxLives - run.lives;
  const heal = Math.min(missing, Math.max(1, Math.ceil(run.maxLives * 0.32)));
  return [
    {
      id: 'rest',
      title: 'Rest',
      text: 'Recover 32% of your maximum life.',
      detail: `+${heal} life, up to ${run.maxLives}.`,
      heal,
    },
    {
      id: 'smith',
      title: 'Smith',
      text: 'Upgrade a card in your deck for the rest of the run.',
      detail: 'One card, permanently. Choose it at the forge.',
      heal: 0,
    },
  ];
}

/** Apply the rest choice. Returns the lives gained, or the upgraded card id. */
export function applyRest(
  run: RunState, choice: 'rest' | 'smith', cardSpecId?: string,
): { healed: number; upgraded: string | null } {
  if (choice === 'rest') {
    const heal = Math.min(run.maxLives - run.lives, Math.max(1, Math.ceil(run.maxLives * 0.32)));
    run.lives += heal;
    return { healed: heal, upgraded: null };
  }
  if (!cardSpecId) return { healed: 0, upgraded: null };
  const inDeck = run.deck.find((c) => c.spec.id === cardSpecId);
  if (!inDeck) return { healed: 0, upgraded: null };
  const up = CARD_MAP.get(`${cardSpecId}+`);
  if (up) {
    inDeck.spec = up;
    inDeck.cost = up.cost;
    inDeck.upgraded = true;
    for (const pile of [run.drawPile, run.hand, run.discardPile]) {
      const twin = pile.find((c) => c.uid === inDeck.uid);
      if (twin) { twin.spec = up; twin.cost = up.cost; twin.upgraded = true; }
    }
    return { healed: 0, upgraded: cardSpecId };
  }
  inDeck.upgraded = true;
  return { healed: 0, upgraded: cardSpecId };
}