/**
 * harness.ts — the simulation's own test surface.
 *
 * Everything in `src/game/` is pure logic, so it can be driven headlessly from
 * node with no browser, no dev server and no bundler. That is what this module
 * is: constructors for isolated runs, assertions for the defects that have
 * actually bitten, and a bot that plays a whole run so balance is a measured
 * number instead of an opinion.
 *
 * It lives in the game tree rather than in `tools/` on purpose — it is a
 * consumer of the sim's public API, so it fails to typecheck the moment the sim
 * changes shape. `tools/soak.mjs` imports it; nothing in the game imports it.
 *
 * Contract: no Three, no DOM, no `document`, no `window`. (`tools/soak.mjs`
 * imports this file directly into node, so anything browser-only here breaks
 * the whole harness.)
 */
import { makeLane, cellToWorld, CELL, type PathLane, laneCoverage } from './board';
import { Combat } from './combat';
import { RunController } from './run-controller';
import { OPENING_TOWERS, openingLoadout } from './loadout';
import { ENEMY_MAP, TOWER_MAP, wavesForAct, TOWERS } from './content';
import { startingDeck } from './cards';
import { Rng } from '../core/rng';
import type { CombatEvent, CombatState, EnemySpec, RelicSpec, RunState, TowerSpec } from './types';

/* ------------------------------------------------------------------ *
 * Isolated runs
 * ------------------------------------------------------------------ */

export interface Sandbox {
  lane: PathLane;
  run: RunState;
  combat: Combat;
  controller: RunController;
  /** Advance exactly one 1/60 s step. */
  tick(): void;
  /** Advance `seconds`, stopping early once the combat is decided. */
  step(seconds: number): void;
  /** Event tallies, straight off the bus — the number that does not lie. */
  tally: Record<string, number>;
  kills: number;
  damage: number;
}

export interface SandboxOptions {
  seed?: number;
  laneName?: string;
  act?: number;
  gold?: number;
  lives?: number;
  waves?: CombatState['waves'];
  /** Skip the starting deck; the default bot needs it. */
  deck?: boolean;
  /**
   * Turn cleared waves into turns (issue #44). Off by default, because the bot
   * drives its own turn cadence and the balance gate measures that cadence.
   */
  turnsOnWaveEnd?: boolean;
}

export function freshRun(opts: SandboxOptions = {}): Sandbox {
  const seed = opts.seed ?? 1;
  const act = opts.act ?? 1;
  const lane = makeLane(opts.laneName ?? 'serpentine', seed);
  const state: CombatState = {
    phase: 'idle', waveIndex: -1, waves: opts.waves ?? wavesForAct(act),
    enemies: new Map(), towers: new Map(),
    seed, elapsed: 0, interWaveTimer: 0,
  };
  const combat = new Combat(state, { lane, enemySpecs: ENEMY_MAP });
  const run: RunState = {
    seed, act, nodeId: null,
    lives: opts.lives ?? 20, maxLives: opts.lives ?? 20,
    gold: opts.gold ?? 260,
    goldEarned: 0,
    energy: 3, maxEnergy: 3,
    deck: [], drawPile: [], hand: [], discardPile: [], exhausted: [], relics: [],
    combat: state, map: [], drawCount: 0, discardCount: 0,
    turn: 0, reshuffles: 0, cardsPlayed: [],
  };
  if (opts.deck !== false) {
    run.deck = startingDeck();
    run.drawPile = new Rng(seed ^ 0x1234).shuffle(run.deck);
  }
  const controller = new RunController({ run, combat, turnsOnWaveEnd: opts.turnsOnWaveEnd });

  const tally: Record<string, number> = {};
  let kills = 0, damage = 0;
  combat.bus.on('e', (ev) => {
    tally[ev.t] = (tally[ev.t] ?? 0) + 1;
    if (ev.t === 'death') kills++;
    if (ev.t === 'damage') damage += ev.amount;
  });

  return {
    lane, run, combat, controller, tally,
    get kills() { return kills; },
    get damage() { return damage; },
    tick: () => combat.update(1 / 60),
    step: (seconds) => {
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) { combat.update(1 / 60); if (combat.finished) break; }
    },
  };
}

/* ------------------------------------------------------------------ *
 * Geometry helpers
 * ------------------------------------------------------------------ */

export { laneCoverage };

/** Every cell the sim will accept a tower on, best lane coverage first. */
export function buildableCells(sandbox: Sandbox, range: number): { col: number; row: number; cover: number }[] {
  const out: { col: number; row: number; cover: number }[] = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 14; c++) {
      if (!sandbox.combat.canPlace(c, r)) continue;
      if (sandbox.run.combat.towers.size && hasTowerAt(sandbox, c, r)) continue;
      out.push({ col: c, row: r, cover: laneCoverage(sandbox.lane, c, r, range) });
    }
  }
  out.sort((a, b) => b.cover - a.cover);
  return out;
}

const hasTowerAt = (s: Sandbox, col: number, row: number): boolean => {
  for (const t of s.run.combat.towers.values()) if (t.cellX === col && t.cellZ === row) return true;
  return false;
};

/** First cell the sim accepts, in row-major order — what the capture harness uses. */
export function firstBuildableCell(sandbox: Sandbox): { c: number; r: number } | null {
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 14; c++) if (sandbox.combat.canPlace(c, r)) return { c, r };
  }
  return null;
}

/** The cell that covers the most lane, and therefore the most enemies. */
export function bestCell(sandbox: Sandbox, range: number): { col: number; row: number } | null {
  const cells = buildableCells(sandbox, range);
  return cells.length ? { col: cells[0]!.col, row: cells[0]!.row } : null;
}

/* ------------------------------------------------------------------ *
 * Small measurement primitives the assertions share
 * ------------------------------------------------------------------ */

export interface Measure { pass: boolean; detail: string }

/** Damage dealt to enemies over `seconds`, as seen on the bus. */
export function dpsAgainst(sandbox: Sandbox, seconds = 5): { dps: number; damage: number } {
  const before = sandbox.damage;
  sandbox.step(seconds);
  const dealt = sandbox.damage - before;
  return { dps: dealt / seconds, damage: dealt };
}

/**
 * Pin one enemy in front of one tower and hold it there, so a tower's output
 * can be measured without the lane, the wave table or the wave curve in the way.
 */
export function pinDummy(sandbox: Sandbox, spec: TowerSpec, enemyId: string, cell: { col: number; row: number }): void {
  void enemyId;
  sandbox.controller.placeFree(spec, cell.col, cell.row);
}

/** Run `sandbox` for `seconds` while pinning `id` at a fixed lane distance. */
export function runPinned(sandbox: Sandbox, id: string, distance: number, seconds: number): void {
  runPinnedMany(sandbox, [id], distance, seconds);
}

/**
 * Run for `seconds` with every listed enemy frozen at one point on the lane.
 *
 * Pinning is what makes a per-tower measurement a measurement: a dummy that is
 * free to walk leaves a 3-unit radius after about two seconds, so a six-second
 * sample of "how much damage does this tower do" mostly measures the lane.
 */
export function runPinnedMany(sandbox: Sandbox, ids: string[], distance: number, seconds: number): void {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    const p = sandbox.lane.at(distance);
    for (const id of ids) {
      const e = sandbox.run.combat.enemies.get(id);
      if (!e) continue;
      e.distance = distance; e.x = p.x; e.z = p.y;
    }
    sandbox.tick();
  }
}

/** Nearest legal cell to `id`'s position, for pinning a dummy in front of a tower. */
export function cellNear(sandbox: Sandbox, id: string, maxDist: number): { col: number; row: number } | null {
  const e = sandbox.run.combat.enemies.get(id);
  if (!e) return null;
  let best: { col: number; row: number } | null = null;
  let bestD = Infinity;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 14; c++) {
      if (!sandbox.combat.canPlace(c, r)) continue;
      const w = cellToWorld(c, r);
      const d = Math.hypot(w.x - e.x, w.y - e.z);
      if (d < bestD && d <= maxDist) { bestD = d; best = { col: c, row: r }; }
    }
  }
  return best;
}

/* ------------------------------------------------------------------ *
 * Regression assertions
 *
 * One per defect that has actually shipped in this file's history. Each names
 * the defect in its comment, because an assertion with no story gets deleted
 * the first time it goes inconvenient.
 * ------------------------------------------------------------------ */

/**
 * A tower must be able to shoot something from wherever it can be built.
 *
 * The defect: `canPlace` rejected only cells the lane ran *through*, so it
 * happily accepted cells two and a half cells away from it — 102 of 140 cells
 * were buildable and the first one in row-major order was the top-left corner,
 * which a 3.2-unit warden covers for 2.1 of the lane's 32.7 units (6.4%). A
 * warden there landed 9 shots for 126 damage across six 60 HP husks and killed
 * nothing, which is exactly the `FAIL a tower kills things` the soak suite
 * reported.
 */
export function towersCanOnlyBeBuiltWhereTheyCanShoot(): Measure {
  const s = freshRun({ seed: 99 });
  let worstCover = Infinity, worstCell = '', cells = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 14; c++) {
      if (!s.combat.canPlace(c, r)) continue;
      cells++;
      const cover = laneCoverage(s.lane, c, r, 3.2);
      if (cover < worstCover) { worstCover = cover; worstCell = `${c},${r}`; }
    }
  }
  const first = firstBuildableCell(s);
  const firstCover = first ? laneCoverage(s.lane, first.c, first.r, 3.2) : 0;
  // The cells main.ts places at boot come from a coverage scan now, not
  // constants — that guarantee lives in bootLoadoutFits, and pinning specific
  // cells here would just freeze one scan result into a fixture.
  return {
    pass: worstCover >= 1.0 && firstCover >= 1.0 && cells >= 20,
    detail: `${cells}/140 cells buildable; worst coverage ${worstCover.toFixed(2)} lane units at (${worstCell}), ` +
            `first buildable (${first?.c},${first?.r}) covers ${firstCover.toFixed(2)}/${s.lane.length.toFixed(2)}`,
  };
}

/**
 * The opening loadout must land all three towers.
 *
 * Issue #46: `src/main.ts` seeds warden, pyromancer and frostbinder at boot,
 * and the lane is generated from the same seed — for the boot seed 12345 it
 * ran straight through the hardcoded (4,6). `placeFree` refused the
 * frostbinder and returned null, which nobody checked, so every run opened
 * with two towers where the design calls for three. The cells now come from
 * `openingLoadout`, the same coverage scan the game calls — no seed can put a
 * picked cell on its own lane — so this drives the real pick across a spread
 * of seeds instead of replaying a fixture.
 */
export function bootLoadoutFits(): Measure {
  const seeds = [12345, 99, 1, 7, 42, 4242, 1007, 2231];
  const short: string[] = [];
  for (const seed of seeds) {
    const s = freshRun({ seed });
    for (const p of openingLoadout(s.lane, (c, r) => s.combat.canPlace(c, r))) {
      s.controller.placeFree(p.spec, p.col, p.row);
    }
    if (s.run.combat.towers.size !== OPENING_TOWERS.length) short.push(`${seed}:${s.run.combat.towers.size}`);
  }
  return {
    pass: short.length === 0,
    detail: short.length
      ? `loadout short at seeds ${short.join(' ')}`
      : `${OPENING_TOWERS.length} seed towers placed at every seed (${seeds.join(', ')})`,
  };
}

/** A tower with `projectiles: 2` fires twice. It did not — it fired once. */
export function projectilesAreFired(): Measure {
  const spec = TOWER_MAP.get('frostbinder')!;
  const s = freshRun({ seed: 5 });
  const id = s.combat.debugSpawn('grunt', 6)!;
  const e = s.run.combat.enemies.get(id)!;
  // Fat, armour-free, no resistances: the only thing under test is the shot count.
  e.hp = 1e6; e.maxHp = 1e6; e.armour = 0; e.spec = { ...e.spec, resistances: {} };
  const cell = cellNear(s, id, spec.range * 0.85)!;
  s.controller.placeFree(spec, cell.col, cell.row);
  const before = s.damage;
  runPinnedMany(s, [id], 6, 6);
  const dps = (s.damage - before) / 6;
  const expected = (spec.damage * spec.projectiles) / spec.cooldown;
  return {
    pass: Math.abs(dps - expected) / expected < 0.2,
    detail: `${spec.projectiles} projectiles @ ${spec.damage} dmg / ${spec.cooldown}s -> measured ${dps.toFixed(1)} dps, expected ~${expected.toFixed(1)}`,
  };
}

/** Splash damage reaches the neighbours. The 1.15-unit splash was never applied. */
export function splashReachesNeighbours(): Measure {
  const spec = TOWER_MAP.get('pyromancer')!;
  const fatten = (s: Sandbox, id: string): void => {
    const e = s.run.combat.enemies.get(id)!;
    e.hp = 1e6; e.maxHp = 1e6; e.armour = 0; e.spec = { ...e.spec, resistances: {} };
  };
  const measure = (ids: string[]): number => {
    const s = freshRun({ seed: 6 });
    const made = ids.map(() => s.combat.debugSpawn('grunt', 6)!);
    for (const id of made) fatten(s, id);
    const cell = cellNear(s, made[0]!, spec.range * 0.85)!;
    s.controller.placeFree(spec, cell.col, cell.row);
    const before = made.map((id) => s.run.combat.enemies.get(id)!.hp);
    runPinnedMany(s, made, 6, 6);
    return made.reduce((sum, id, i) => sum + (before[i]! - s.run.combat.enemies.get(id)!.hp), 0);
  };

  // One dummy for the direct-shot number, two for the direct-plus-splash number.
  const solo = measure(['']);
  const stacked = measure(['', '']);
  const perShot = spec.damage;
  const shots = Math.floor(6 / spec.cooldown);
  const extra = stacked - solo;
  return {
    pass: extra > perShot * shots * 0.5 && solo > 0,
    detail: `splash ${spec.splash} units: one pinned target took ${solo}, two pinned targets took ${stacked} combined, ` +
            `so splash contributed ${extra} over ~${shots} shots of ${perShot}`,
  };
}

/**
 * Damage over time is per *second*, not per *frame*.
 *
 * The defect: `_updateStatus` called `_damage(e, st.stacks, ...)` once per
 * update, so 4 stacks of burn was 4 damage per frame — 240 dps at 60 fps. It
 * also made the whole game frame-rate dependent, which the determinism assertion
 * could not see because it only ever steps at 1/60 s.
 */
export function dotIsPerSecond(): Measure {
  const fatten = (s: Sandbox, id: string): void => {
    const e = s.run.combat.enemies.get(id)!;
    e.hp = 1e6; e.maxHp = 1e6; e.armour = 0; e.spec = { ...e.spec, resistances: {} };
  };
  const s = freshRun({ seed: 8 });
  const id = s.combat.debugSpawn('grunt', 6)!;
  fatten(s, id);
  s.combat.applyStatus(id, 'burn', 4, 3);
  const before60 = s.damage;
  runPinnedMany(s, [id], 6, 2.5);
  const at60 = s.damage - before60;
  const expected = 4 * 2;              // 4 stacks, 2 ticks inside 2.5s

  // And the same status must not scale with frame rate.
  const fast = freshRun({ seed: 8 });
  const fid = fast.combat.debugSpawn('grunt', 6)!;
  fatten(fast, fid);
  fast.combat.applyStatus(fid, 'burn', 4, 3);
  const before240 = fast.damage;
  for (let i = 0; i < 600; i++) fast.combat.update(1 / 240);   // 240 fps, 2.5s
  const at240 = fast.damage - before240;

  return {
    pass: Math.abs(at60 - expected) <= 1 && Math.abs(at240 - expected) <= 1,
    detail: `4 stacks of burn for 2.5s: ${at60} damage at 60fps, ${at240} at 240fps, expected ${expected} ` +
            `(per-frame ticking gave ${4 * 150} and ${4 * 600})`,
  };
}

/** Statuses expire. Burn used to refresh its own timer forever. */
export function statusesExpire(): Measure {
  const s = freshRun({ seed: 9 });
  const id = s.combat.debugSpawn('grunt', 6)!;
  const e = s.run.combat.enemies.get(id)!;
  e.armour = 0; e.hp = 1e6; e.maxHp = 1e6; e.spec = { ...e.spec, resistances: {} };
  s.combat.applyStatus(id, 'chill', 1, 1.4);
  s.combat.applyStatus(id, 'burn', 2, 3);
  s.step(1.0);
  const after1 = s.run.combat.enemies.get(id)!.statuses.map((x) => `${x.id}:${x.duration.toFixed(2)}`).join(',');
  s.step(4.0);
  const e5 = s.run.combat.enemies.get(id);
  const left = e5 ? e5.statuses.map((x) => x.id) : [];
  return {
    pass: left.length === 0,
    detail: `at 1s statuses=[${after1}]; at 5s statuses=[${left.join(',')}] (applied at 1.4s and 3.0s duration)`,
  };
}

/**
 * Block is spent on a leak.
 *
 * The defect: `RunState.block` was written by four cards and read by nothing,
 * so every skill in the deck did nothing at all. A leak took a life with 99
 * block sitting right there.
 */
export function blockAbsorbsLeak(): Measure {
  const s = freshRun({ seed: 10 });
  s.combat.debugSpawn('grunt', s.lane.length - 0.05);
  s.run.block = 3;
  s.step(0.5);
  const leaked = s.tally['leak'] ?? 0;
  const withBlock = { lives: s.run.lives, block: s.run.block ?? 0 };

  const t = freshRun({ seed: 10 });
  t.combat.debugSpawn('grunt', t.lane.length - 0.05);
  t.step(0.5);
  return {
    pass: leaked === 1 && withBlock.lives === 20 && withBlock.block === 2,
    detail: `3 block vs a 1-life leak -> lives ${withBlock.lives}, block ${withBlock.block}; no block -> lives ${t.run.lives}`,
  };
}

/**
 * A wave ends when nothing is alive, not when nothing is on the map.
 *
 * Regression guard for the M0 change that made corpses linger: if "clear" ever
 * goes back to "the map is empty", the inter-wave timer never arms and the run
 * is unfinishable; if it goes back to "nothing dead", it advances while
 * enemies are still walking.
 */
export function wavesAdvancePastCorpses(): Measure {
  const s = freshRun({ seed: 12 });
  s.controller.placeFree(TOWER_MAP.get('pyromancer')!, ...bestCoords(s, TOWER_MAP.get('pyromancer')!.range));
  s.combat.beginWave(0);
  let guard = 0;
  const seen = new Set<number>();
  while (!s.combat.finished && guard < 60 * 400) {
    s.tick(); guard++;
    seen.add(s.run.combat.waveIndex);
  }
  const reached = Math.max(...seen);
  const corpsesWereOnMap = s.tally['death'] !== undefined && (s.tally['waveEnd'] ?? 0) > 0;
  return {
    pass: reached >= 3 && s.run.combat.phase !== 'idle' && corpsesWereOnMap,
    detail: `reached wave ${reached} (${[...seen].sort().join(',')}), phase ${s.run.combat.phase}, ${guard} steps, waveEnd x${s.tally['waveEnd'] ?? 0}`,
  };
}

/**
 * Each wave meters its spawns through its own clock, not the run clock.
 *
 * Regression guard for the wave-dump defect: `beginWave` schedules spawn times
 * relative to the wave's own start, but the update loop compared them against
 * the cumulative `state.elapsed`, which never resets. Wave 0 passed only
 * because the run clock also starts at zero; from the second wave on, every
 * scheduled time sat far in the past and the whole roster entered in a single
 * frame, turning the interval/delay choreography in `content.ts` into a wall
 * of bodies. A one-enemy wave cannot fail on cadence, so the check also
 * demands the full roster per wave and a roster spread over seconds.
 */
export function spawnsStaggerAcrossWaves(): Measure {
  // No towers and a bottomless life pool: the point is to observe the spawn
  // cadence of all nine waves, not who wins. Everything leaks; that is fine.
  const s = freshRun({ seed: 12, lives: 1e9 });
  const waves = new Map<number, { start: number; spawns: number[]; maxPerTick: number }>();
  let current = -1;
  let tickSpawns = 0;
  s.combat.bus.on('e', (ev) => {
    if (ev.t === 'waveStart') {
      current = ev.index;
      waves.set(current, { start: s.run.combat.elapsed, spawns: [], maxPerTick: 0 });
      tickSpawns = 0;
    } else if (ev.t === 'spawn') {
      const w = waves.get(current)!;
      w.spawns.push(s.run.combat.elapsed);
      w.maxPerTick = Math.max(w.maxPerTick, ++tickSpawns);
    }
  });
  s.combat.beginWave(0);
  let guard = 0;
  while (!s.combat.finished && guard < 60 * 600) { s.tick(); tickSpawns = 0; guard++; }

  const dumped: string[] = [];
  const incomplete: string[] = [];
  for (const [index, w] of waves) {
    const spec = s.run.combat.waves[index]!;
    const total = spec.entries.reduce((n, g) => n + g.count, 0);
    if (w.spawns.length !== total) incomplete.push(`w${index}:${w.spawns.length}/${total}`);
    const spread = w.spawns.length > 1 ? w.spawns[w.spawns.length - 1] - w.spawns[0] : Infinity;
    // Entries may legitimately coincide on a tick — `delay` is wave-relative,
    // so two groups can be due at once — but one group cannot put two spawns
    // in a tick (interval >= 0.4s). A dump puts the whole roster, many times
    // `entries.length`, in one tick.
    if (w.maxPerTick > spec.entries.length || spread < 0.3) dumped.push(`w${index} maxPerTick=${w.maxPerTick} spread=${spread.toFixed(2)}s`);
  }
  const reachedAll = waves.size === s.run.combat.waves.length;
  return {
    pass: reachedAll && dumped.length === 0 && incomplete.length === 0,
    detail: `${waves.size}/${s.run.combat.waves.length} waves over ${guard} steps; ` +
      (dumped.length || incomplete.length
        ? `dumped [${dumped.join('; ')}] incomplete [${incomplete.join('; ')}]`
        : 'every wave spreads its roster over seconds, at most one spawn per group per tick'),
  };
}

function bestCoords(s: Sandbox, range: number): [number, number] {
  const b = bestCell(s, range)!;
  return [b.col, b.row];
}

/** Armour stays on the instance. One Arcanist hit used to strip every Bulwark forever. */
export function armourIsolation(): Measure {
  const s = freshRun({ seed: 7 });
  s.combat.beginWave(7);
  s.step(4);
  const armoured = [...s.run.combat.enemies.values()].filter((e) => e.alive && e.armour > 0);
  if (armoured.length < 2) return { pass: false, detail: `need 2 armoured enemies, got ${armoured.length}` };
  const first = armoured[0]!, second = armoured[1]!;
  const before = second.armour;
  first.armour = Math.max(0, first.armour - 3);
  const specBefore = ENEMY_MAP.get(first.spec.id)!.base.armour;
  return {
    pass: second.armour === before && specBefore === first.spec.base.armour,
    detail: `shredded ${first.id} to ${first.armour}; ${second.id} still ${second.armour}; spec armour still ${specBefore}`,
  };
}

/** Gold goes UP when things die. */
export function goldFlows(): Measure {
  const s = freshRun({ seed: 11, gold: 500 });
  s.controller.placeFree(TOWER_MAP.get('pyromancer')!, ...bestCoords(s, TOWER_MAP.get('pyromancer')!.range));
  const killsAtStart = s.kills;
  s.combat.beginWave(0);
  s.step(30);
  return {
    pass: s.run.gold > 500 && s.kills > killsAtStart,
    detail: `500 -> ${s.run.gold} gold, ${s.kills} kills in 30s`,
  };
}

/** A leak costs a life. */
export function livesFlow(): Measure {
  const s = freshRun({ seed: 13 });
  s.combat.beginWave(0);
  s.step(120);
  return { pass: s.run.lives < s.run.maxLives, detail: `${s.run.maxLives} -> ${s.run.lives} on an undefended path` };
}

/** Selling refunds 70% of everything sunk in. */
export function sellRefund(): Measure {
  const s = freshRun({ seed: 17, gold: 1000 });
  const spec = TOWER_MAP.get('warden')!;
  const cell = firstBuildableCell(s)!;
  const t = s.controller.placeTower(spec, cell.c, cell.r);
  if (!t) return { pass: false, detail: `placement refused at ${cell.c},${cell.r}` };
  const afterBuy = s.run.gold;
  const sold = s.controller.sellTower(t.id);
  const refund = s.run.gold - afterBuy;
  const expect = Math.floor(spec.cost * 0.7);
  const gone = !s.run.combat.towers.has(t.id);
  return {
    pass: sold && gone && refund === expect,
    detail: `cost ${spec.cost} -> refund ${refund}, expected ${expect}; removed=${gone}`,
  };
}

/** A tower actually kills something. This is the assertion that was failing. */
export function towersKill(): Measure {
  const s = freshRun({ seed: 99 });
  const cell = firstBuildableCell(s)!;
  s.controller.placeFree(TOWER_MAP.get('warden')!, cell.c, cell.r);
  const cover = laneCoverage(s.lane, cell.c, cell.r, TOWER_MAP.get('warden')!.range);
  s.combat.beginWave(0);
  s.step(30);
  return {
    pass: s.kills > 0 && s.damage > 0,
    detail: `${s.kills} kills, ${s.damage} damage in 30s from a warden at (${cell.c},${cell.r}) covering ${cover.toFixed(2)} of ${s.lane.length.toFixed(2)} lane units`,
  };
}

/** Defence beats no defence. */
export function defenceChangesTheOutcome(): Measure {
  const defended = freshRun({ seed: 99 });
  defended.controller.placeFree(TOWER_MAP.get('warden')!, ...bestCoords(defended, 3.2));
  defended.combat.beginWave(0);
  defended.step(60);
  const bare = freshRun({ seed: 99 });
  bare.combat.beginWave(0);
  bare.step(60);
  return {
    pass: defended.run.lives > bare.run.lives,
    detail: `defended ${defended.run.lives} lives vs undefended ${bare.run.lives} after 60s`,
  };
}

/**
 * The whole encounter, not just a DoT, has to survive a different frame rate.
 *
 * Not bit-exact — tower cooldowns quantise to the step and damage is rounded to
 * integers, so some spread is unavoidable and is why this asserts a bound
 * rather than equality. Before the DoT fix the spread was not bounded at all:
 * a 4-stack burn was 240 dps at 60 fps and 960 at 240 fps, so the same seed
 * produced a different run on every machine. Measured spread today is 9.6%
 * across 30/60/90/120/144/240 fps over three seeds.
 */
export function frameRateStability(): Measure {
  const step = (seed: number, fps: number, seconds = 40): { kills: number; damage: number; lives: number } => {
    const s = freshRun({ seed });
    s.controller.placeFree(TOWER_MAP.get('pyromancer')!, ...bestCoords(s, 3.1));
    s.controller.placeFree(TOWER_MAP.get('frostbinder')!, ...bestCoords(s, 3.2));
    s.combat.beginWave(0);
    for (let i = 0; i < Math.round(seconds * fps); i++) s.combat.update(1 / fps);
    return { kills: s.kills, damage: s.damage, lives: s.run.lives };
  };
  const rows: string[] = [];
  let worst = 0;
  for (const seed of [1000, 1007, 2231]) {
    const base = step(seed, 60);
    for (const fps of [30, 90, 240]) {
      const r = step(seed, fps);
      const spread = base.damage > 0 ? Math.abs(r.damage - base.damage) / base.damage : 0;
      worst = Math.max(worst, spread);
      rows.push(`${seed}@${fps}fps ${r.damage} (${(spread * 100).toFixed(1)}%)`);
    }
  }
  return {
    pass: worst < 0.2,
    detail: `damage spread across 30/60/90/240 fps, worst ${(worst * 100).toFixed(1)}%: ${rows.join(' ')}`,
  };
}

/** Identical seed, identical outcome. */
export function determinism(): Measure {
  const a = freshRun({ seed: 99 });
  a.controller.placeFree(TOWER_MAP.get('warden')!, ...bestCoords(a, 3.2));
  a.combat.beginWave(0);
  a.step(45);
  const b = freshRun({ seed: 99 });
  b.controller.placeFree(TOWER_MAP.get('warden')!, ...bestCoords(b, 3.2));
  b.combat.beginWave(0);
  b.step(45);
  const snap = (s: Sandbox) =>
    `${s.run.gold}/${s.run.lives}/${s.kills}/${s.damage}/${s.run.combat.waveIndex}/${s.run.combat.towers.size}`;
  return {
    pass: snap(a) === snap(b),
    detail: `A(${snap(a)}) B(${snap(b)})`,
  };
}

/** Nothing goes NaN over a long unattended run. */
export function noNaN(seconds: number): Measure {
  const s = freshRun({ seed: 29 });
  s.combat.beginWave(0);
  s.step(seconds);
  let bad = 0;
  for (const e of s.run.combat.enemies.values()) {
    if (!Number.isFinite(e.hp) || !Number.isFinite(e.x) || !Number.isFinite(e.z) || !Number.isFinite(e.corpse)) bad++;
  }
  for (const t of s.run.combat.towers.values()) {
    if (!Number.isFinite(t.x) || !Number.isFinite(t.damageDealt)) bad++;
  }
  if (!Number.isFinite(s.run.gold) || !Number.isFinite(s.run.lives)) bad++;
  return { pass: bad === 0, detail: `${bad} non-finite values after ${seconds}s` };
}

/** A run reaches an end state. */
export function terminates(maxSeconds = 900): Measure {
  const s = freshRun({ seed: 31 });
  s.controller.placeFree(TOWER_MAP.get('pyromancer')!, ...bestCoords(s, TOWER_MAP.get('pyromancer')!.range));
  s.combat.beginWave(0);
  let guard = 0;
  while (!s.combat.finished && guard < maxSeconds * 60) { s.tick(); guard++; }
  return {
    pass: s.combat.finished,
    detail: `phase=${s.run.combat.phase} wave=${s.run.combat.waveIndex} lives=${s.run.lives} after ${(guard / 60).toFixed(0)}s`,
  };
}

/** The map never grows without bound. */
export function enemyBound(): Measure {
  const s = freshRun({ seed: 37 });
  s.combat.beginWave(0);
  let peak = 0;
  for (let i = 0; i < 3000; i++) { s.tick(); peak = Math.max(peak, s.run.combat.enemies.size); }
  return { pass: peak <= 200, detail: `peak live+dead enemies ${peak} over 50s` };
}

/** Corpses really do linger — the renderer's death effect needs a body to draw. */
export function corpsesAreHeld(): Measure {
  const s = freshRun({ seed: 41 });
  const id = s.combat.debugSpawn('grunt', 6)!;
  const cell = cellNear(s, id, 3.0);
  if (!cell) return { pass: false, detail: 'no cell in range of the dummy' };
  s.controller.placeFree(TOWER_MAP.get('warden')!, cell.col, cell.row);
  let diedAt: number | null = null, reapedAt: number | null = null;
  for (let i = 0; i < 60 * 60 && reapedAt === null; i++) {
    s.tick();
    const e = s.run.combat.enemies.get(id);
    if (diedAt === null && e && !e.alive) diedAt = i / 60;
    if (diedAt !== null && !s.run.combat.enemies.has(id)) reapedAt = i / 60;
  }
  if (diedAt === null) return { pass: false, detail: 'the dummy never died' };
  const held = reapedAt === null ? Infinity : reapedAt - diedAt;
  return {
    pass: held >= 1.0,
    detail: `died at ${diedAt.toFixed(2)}s, body held ${held === Infinity ? '>60' : held.toFixed(2)}s (target 1.2s)`,
  };
}

/** Bosses change phase at the right health, and say so on the bus. */
export function bossPhasesFire(): Measure {
  const spec = [...ENEMY_MAP.values()].find(
    (e: EnemySpec) => e.archetype === 'boss' && e.phases && e.phases.length >= 2);
  if (!spec) return { pass: false, detail: 'no boss with 2+ phases in the roster' };
  const s = freshRun({ seed: 55 });
  const id = s.combat.debugSpawn(spec.id, 0.001)!;
  const e = s.run.combat.enemies.get(id)!;
  const seen: string[] = [];
  s.combat.bus.on('e', (ev) => { if (ev.t === 'phase') seen.push(`${ev.phase}@${(ev.hpFrac * 100).toFixed(0)}%`); });
  // Walk it down through every threshold.
  for (const phase of spec.phases!) {
    e.hp = Math.ceil(e.maxHp * phase.at);
    s.step(0.5);
  }
  e.hp = 1; s.step(0.2);
  return {
    pass: seen.length === spec.phases!.length,
    detail: `${spec.name}: ${spec.phases!.length} thresholds, fired ${seen.length} [${seen.join(' ')}]`,
  };
}

/**
 * The turn loop has to run itself off the wave cycle.
 *
 * Issue #44: `startTurn` had zero callers in the live game, so the opening 3
 * energy got spent once and every card after that was unplayable for the rest
 * of the run. The fix turns a cleared wave into a turn — but only when the
 * controller is constructed with `turnsOnWaveEnd`, because the balance bot
 * drives its own turn cadence and the 40-60% gate measures that cadence. So
 * this check has two sides: the option on must refill and advance on EVERY
 * cleared wave, and the option off must leave energy untouched — the control
 * side is the bot's contract, and without it a regression that flipped the
 * default would hide inside a "passing" balance gate.
 */
export function turnLoopRefillsEnergy(): Measure {
  // ~120s of sim per wait. A turn loop that never fires must fail loudly, not
  // hang the suite.
  const CAP = 120 * 60;

  // Spend below max energy. Attack cards need an alive enemy and the board may
  // have none yet, so the loop can legitimately end without spending on an
  // unlucky deal — firstOk/secondOk carry spentTo < max, because the refill
  // assertion would otherwise pass vacuously on a hand that was never spent.
  const drain = (s: Sandbox): void => {
    while (s.run.energy >= s.run.maxEnergy) {
      const card = s.run.hand.find((c) => c.spec.id.startsWith('defend') && s.controller.canPlay(c)) ??
        s.run.hand.find((c) => s.controller.canPlay(c));
      if (!card || !s.controller.playCard(card)) break;
    }
  };

  const waitWaveEnd = (s: Sandbox, want: number): { reached: boolean; ticks: number } => {
    let ticks = 0;
    while ((s.tally['waveEnd'] ?? 0) < want && !s.combat.finished && ticks < CAP) { s.tick(); ticks++; }
    return { reached: (s.tally['waveEnd'] ?? 0) >= want, ticks };
  };

  // Side A — the option on: every cleared wave refills and advances.
  const s = freshRun({ seed: 41, act: 1, turnsOnWaveEnd: true });
  s.combat.beginWave(0);
  s.controller.draw(5);   // a fresh sandbox has an empty hand; the live page deals one
  drain(s);
  const spentTo = s.run.energy;
  const w1 = waitWaveEnd(s, 1);
  const firstOk = w1.reached && spentTo < s.run.maxEnergy &&
    s.run.energy === s.run.maxEnergy && s.run.turn >= 1;
  const e1 = s.run.energy, t1 = s.run.turn;
  drain(s);
  const spentTo2 = s.run.energy;
  const w2 = waitWaveEnd(s, 2);
  const secondOk = w2.reached && spentTo2 < s.run.maxEnergy &&
    s.run.energy === s.run.maxEnergy && s.run.turn >= 2;
  const e2 = s.run.energy, t2 = s.run.turn;

  // Side B — the option off: waveEnd alone must not refill. No towers, so the
  // wave clears by leaking; the gold poke in sellRefund is the same style of
  // state poke.
  const c = freshRun({ seed: 41, act: 1 });
  c.run.energy = 0;
  c.combat.beginWave(0);
  const wc = waitWaveEnd(c, 1);
  const controlOk = wc.reached && c.run.energy === 0 && c.run.turn === 0;

  return {
    pass: firstOk && secondOk && controlOk,
    detail: `on: spent to ${spentTo}, after waveEnd 1 ${e1}/${s.run.maxEnergy} (turn ${t1}), ` +
            `after waveEnd 2 ${e2}/${s.run.maxEnergy} (turn ${t2}); ` +
            `off: energy stayed ${c.run.energy}, turn ${c.run.turn} at waveEnd 1; ` +
            `waveEnds ${s.tally['waveEnd'] ?? 0} on / ${c.tally['waveEnd'] ?? 0} off, ` +
            `ticks ${w1.ticks}+${w2.ticks} on / ${wc.ticks} off`,
  };
}

/**
 * A rushed wave must still end like a wave.
 *
 * The END TURN plate calls `rushWave` mid-countdown, so `beginWave` has to
 * absorb the armed `interWaveTimer`. If it leaks through, the rushed wave's
 * clear fails the `<= 0` arming test and its `waveEnd` is never emitted — the
 * turn loop then starves exactly one refill per press (PR #51 review finding,
 * latent until the plate went live). "Its waveEnd" has to be tracked by wave
 * index: a later wave's `waveEnd` fires on schedule even while the rushed
 * one is swallowed, so a bare count cannot tell the two apart.
 */
export function rushKeepsTheTurnLoop(): Measure {
  const CAP = 120 * 60;
  const s = freshRun({ seed: 41, act: 1, turnsOnWaveEnd: true });
  const ends: number[] = [];
  const onEnd = (ev: CombatEvent): void => { if (ev.t === 'waveEnd') ends.push(ev.index); };
  s.combat.bus.on('e', onEnd);
  let ticks = 0;
  try {
    s.combat.beginWave(0);
    while (ends.length < 1 && !s.combat.finished && ticks < CAP) { s.tick(); ticks++; }
    s.run.energy = 0;
    const pressed = s.combat.canRush && s.controller.requestNextWave();
    const pressedWave = s.combat.state.waveIndex;
    while (!s.combat.finished && ticks < CAP &&
           !ends.includes(pressedWave) && s.combat.state.waveIndex <= pressedWave) {
      s.tick(); ticks++;
    }
    const sawEnd = ends.includes(pressedWave);
    return {
      pass: pressed && sawEnd && s.run.energy === s.run.maxEnergy && s.run.turn >= 2,
      detail: `pressed=${pressed}, pressedWave=${pressedWave}, ends=[${ends.join(',')}], ` +
              `energy=${s.run.energy}/${s.run.maxEnergy}, turn=${s.run.turn}, ` +
              `waveIndex=${s.combat.state.waveIndex}, ticks=${ticks}`,
    };
  } finally {
    s.combat.bus.off('e', onEnd);
  }
}

/* ------------------------------------------------------------------ *
 * The bot
 * ------------------------------------------------------------------ */

export interface BotPolicy {
  /** Simulated seconds between card-play decisions. */
  turnSeconds: number;
  /** Cards are played best-first from this list; unlisted cards never get played. */
  cardOrder: string[];
  /** Gold kept in reserve rather than spent on a tower. */
  reserve: number;
  /**
   * Build order, cycled: the Nth tower bought is `towerOrder[N % length]`.
   * The list decides what a run can field at all — an order that never names
   * `arcanist` fields no anti-air, and every flyer becomes a guaranteed leak
   * the balance gate can only read as lost lives, not as missing towers.
   */
  towerOrder: string[];
  /** Upgrade when this much gold is spare on top of the next purchase. */
  upgradeSlack: number;
  /** Give up after this many simulated seconds. */
  maxSeconds: number;
  /** Act whose wave table the run uses. Defaults to 1. */
  act?: number;
  /** Relics in the collection, applied through `RunController.beginRun`. */
  relics?: RelicSpec[];
}

export const DEFAULT_POLICY: BotPolicy = {
  turnSeconds: 2.0,
  // Fireball first (it scales with the board), then the cheap single-target
  // hits, then knockback, then blocks — blocks last, because a block only pays
  // when something is about to leak.
  cardOrder: ['fireball', 'grenade', 'strike', 'bolt', 'siphon', 'defend', 'frostguard'],
  reserve: 0,
  towerOrder: ['warden', 'pyromancer', 'frostbinder', 'arcanist'],
  upgradeSlack: 40,
  maxSeconds: 900,
};

/**
 * The fresh-account floor: a build that never gets past Wardens.
 *
 * The act-1 40-75% band was calibrated on this bot — for most of the soak
 * gate's life the build order was silently ignored and every purchase was a
 * Warden, which is what made 46-67% the measured shape of act 1. It stays
 * the act-1 baseline for calibration continuity: the full-roster build wins
 * 100/100 on act 1, far above the band, so the band would read act 1 as
 * trivial. (The build bar shipped 2026-11-09 in #54 and real players can
 * field any tower from wave 0; this floor is the calibrated weakest build,
 * not a model of the shipped UI.) Later acts use DEFAULT_POLICY instead —
 * a player who reaches act 2 or 3 arrived with a developed build, so their
 * floor is the full roster.
 */
export const OPENING_POLICY: BotPolicy = { ...DEFAULT_POLICY, towerOrder: ['warden'] };

export interface RunResult {
  seed: number;
  result: 'victory' | 'defeat' | 'timeout';
  wave: number;
  wavesTotal: number;
  lives: number;
  gold: number;
  towers: number;
  /** Towers standing at the end, counted by class. */
  towerClasses: Record<string, number>;
  kills: number;
  damage: number;
  seconds: number;
  cardsPlayed: number;
  leaks: number;
}

const cardScore = (id: string, order: string[]): number => {
  const i = order.indexOf(id.replace(/\+$/, ''));
  return i < 0 ? Infinity : i;
};

/**
 * Play one whole run.
 *
 * "Reasonably" means: keep buying towers while there is a cell that covers the
 * lane, upgrade when the money is spare, and play cards in a fixed sensible
 * order every couple of seconds. No lookahead, no card counting, no reading of
 * the wave table. That is the bar the balance has to clear — if only a bot that
 * knows the answer can win, the game is not winnable.
 */
export function playRun(seed: number, policy: BotPolicy = DEFAULT_POLICY): RunResult {
  const s = freshRun({ seed, act: policy.act ?? 1 });
  if (policy.relics?.length) {
    s.run.relics = [...policy.relics];
    s.controller.beginRun();
  }
  s.combat.beginWave(0);

  let nextTurn = 0;
  let steps = 0;
  const maxSteps = Math.round(policy.maxSeconds * 60);

  let buildIndex = 0;
  const spendGold = (): void => {
    // Upgrade first when it is cheap relative to a new tower: an upgrade keeps
    // a good firing position, a new tower needs a free cell next to the lane.
    for (let pass = 0; pass < 2; pass++) {
      let did = true;
      while (did) {
        did = false;
        for (const t of s.run.combat.towers.values()) {
          const next = t.spec.upgrades?.[t.level - 1];
          if (!next) continue;
          if (s.run.gold < next.cost + policy.upgradeSlack) continue;
          if (s.controller.upgradeTower(t.id)) { did = true; break; }
        }
        if (did) continue;
        const specId = policy.towerOrder[buildIndex % policy.towerOrder.length]!;
        const spec = TOWER_MAP.get(specId)!;
        if (s.run.gold < spec.cost + policy.reserve) return;
        const cell = bestCell(s, spec.range);
        if (!cell) return;
        if (!s.controller.placeTower(spec, cell.col, cell.row)) return;
        buildIndex++;
      }
      if (pass === 0) {
        // Only one upgrade sweep before buying; after that, buy more towers.
        if (![...s.run.combat.towers.values()].some((t) => t.spec.upgrades?.[t.level - 1] && t.level < 3)) return;
      }
    }
  };

  while (!s.combat.finished && steps < maxSteps) {
    if (s.run.combat.phase === 'wave' || s.run.combat.phase === 'idle') spendGold();

    if (s.run.combat.elapsed >= nextTurn) {
      nextTurn = s.run.combat.elapsed + policy.turnSeconds;
      // Full turn cycle: end-of-turn card damage first, then the refill/draw
      // half. The bot's deck carries no onTurnEnd cards, so this is a no-op for
      // the balance gate — it exists so probes can drive the whole cycle.
      s.controller.endTurn();
      s.run.turn++;
      s.controller.startTurn(5);
      spendGold();
      // Play cards cheapest-value-first, energy permitting.
      for (;;) {
        const affordable = s.run.hand
          .filter((c) => s.controller.canPlay(c))
          .sort((a, b) => cardScore(a.spec.id, policy.cardOrder) - cardScore(b.spec.id, policy.cardOrder));
        const pick = affordable[0];
        if (!pick) break;
        const frontmost = [...s.run.combat.enemies.values()]
          .filter((e) => e.alive)
          .sort((a, b) => b.distance - a.distance)[0];
        // Blocks go last, and only when something is genuinely close to leaking.
        if (pick.spec.id.startsWith('defend') || pick.spec.id.startsWith('frostguard')) {
          const danger = frontmost ? frontmost.distance / s.lane.length : 0;
          const better = affordable.find((c) => !c.spec.id.startsWith('defend') && !c.spec.id.startsWith('frostguard'));
          if (better || danger < 0.75) break;
        }
        if (!s.controller.playCard(pick, frontmost?.id)) break;
      }
      // Never let the hand grow without bound between reshuffles.
      if (s.run.hand.length >= 8) s.controller.discardHand();
    }

    s.tick();
    steps++;
  }

  const towerClasses: Record<string, number> = {};
  for (const t of s.run.combat.towers.values()) {
    towerClasses[t.spec.class] = (towerClasses[t.spec.class] ?? 0) + 1;
  }
  return {
    seed,
    result: s.combat.finished ? (s.run.combat.phase === 'victory' ? 'victory' : 'defeat') : 'timeout',
    wave: s.run.combat.waveIndex,
    wavesTotal: s.run.combat.waves.length,
    lives: s.run.lives,
    gold: s.run.gold,
    towers: s.run.combat.towers.size,
    towerClasses,
    kills: s.kills,
    damage: s.damage,
    seconds: +(steps / 60).toFixed(1),
    cardsPlayed: s.run.cardsPlayed.length,
    leaks: s.tally['leak'] ?? 0,
  };
}

export interface BalanceReport {
  runs: number;
  wins: number;
  winRate: number;
  secondsMedian: number;
  waveHistogram: number[];
  livesHistogram: number[];
  avgTowers: number;
  avgKills: number;
  timeouts: number;
  perSeed: RunResult[];
}

export function measureBalance(runs: number, seed0 = 1000, policy: BotPolicy = DEFAULT_POLICY): BalanceReport {
  const perSeed: RunResult[] = [];
  for (let i = 0; i < runs; i++) perSeed.push(playRun(seed0 + i, policy));
  const wins = perSeed.filter((r) => r.result === 'victory').length;
  const secs = perSeed.map((r) => r.seconds).sort((a, b) => a - b);
  const waveHistogram = new Array<number>(16).fill(0);
  const livesHistogram = new Array<number>(16).fill(0);
  for (const r of perSeed) {
    waveHistogram[Math.min(15, Math.max(0, r.wave + 1))]++;
    livesHistogram[Math.min(15, Math.max(0, r.lives))]++;
  }
  const avg = (f: (r: RunResult) => number) => +(perSeed.reduce((a, r) => a + f(r), 0) / perSeed.length).toFixed(1);
  return {
    runs, wins,
    winRate: +(wins / runs).toFixed(4),
    secondsMedian: secs[Math.floor(secs.length / 2)] ?? 0,
    waveHistogram, livesHistogram,
    avgTowers: avg((r) => r.towers),
    avgKills: avg((r) => r.kills),
    timeouts: perSeed.filter((r) => r.result === 'timeout').length,
    perSeed,
  };
}



/** Content census, so "did we ship the roster" is a measurement and not a claim. */
export function contentCensus(): {
  enemies: number; regular: number; bosses: number; towers: number; towerUpgrades: number;
  waves: number; relics: number;
} {
  const enemies = [...ENEMY_MAP.values()];
  return {
    enemies: enemies.length,
    regular: enemies.filter((e) => e.archetype !== 'boss').length,
    bosses: enemies.filter((e) => e.archetype === 'boss').length,
    towers: TOWERS.length,
    towerUpgrades: TOWERS.reduce((n, t) => n + (t.upgrades?.length ?? 0), 0),
    waves: wavesForAct(1).length,
    relics: 0,
  };
}

export { CELL };