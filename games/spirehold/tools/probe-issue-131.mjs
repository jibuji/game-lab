/**
 * probe-issue-131.mjs — red/green probe for the Rust curse.
 *
 * Rust is a curse card the reward and shop pools offered while nothing ever
 * resolved its "take 2 damage at end of turn" text: a strictly empty pick
 * that burned a reward choice (issue #131). Four checks against one seeded
 * fixture family:
 *
 *   A. two Rust in hand at a waveEnd turn boundary cost 2 x 2 lives
 *   B. block banked during the wave absorbs the damage; startTurn clears what remains
 *   C. lives low enough that the damage lands at 0 → one defeat combatEnd, lives floored
 *   D. >=500 combat rewards and >=100 shop stocks never offer 'rust'
 *
 * Same headless recipe as soak.mjs: node's native type stripping plus a
 * resolve hook for the project's extensionless imports. Exit 0 only when
 * every check holds, so RED (pre-fix) and GREEN (post-fix) differ in exit code.
 *
 *   node tools/probe-issue-131.mjs
 */
import { register } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

// Node 24 strips TypeScript types natively but will not resolve the
// extensionless relative imports this project uses (`'../core/math'`).
const RESOLVE_HOOK = `export async function resolve(s, c, n) {
  try { return await n(s, c); }
  catch (err) {
    if (s.startsWith('.') && !/\\\\.[a-z]+\$/i.test(s)) return await n(s + '.ts', c);
    throw err;
  }
}`;
register(`data:text/javascript,${encodeURIComponent(RESOLVE_HOOK)}`);

const { freshRun } = await import(pathToFileURL(join(ROOT, 'src/game/harness.ts')).href);
const { makeCard } = await import(pathToFileURL(join(ROOT, 'src/game/cards.ts')).href);
const { rollCardReward, rollShopStock } = await import(pathToFileURL(join(ROOT, 'src/game/map.ts')).href);

const results = [];
const record = (name, pass, detail) => {
  results.push({ name, pass: !!pass, detail: String(detail) });
};

const SEED = 12345;
const LIVES_START = 18;

// Wave 0 with no entries ends "nothing alive" on the first tick and is not
// the last wave, so its waveEnd is the ordinary (non-victory) turn boundary.
// One tick only: a second would arm the inter-wave timer into wave 1 and
// close the run as a victory, which would pollute the tallies.
const TWO_WAVES = [
  { index: 0, interval: 0, entries: [] },
  { index: 1, interval: 0, entries: [] },
];

/** A sandbox whose hand holds `copies` Rust at the wave-0 turn boundary. */
const rustAtBoundary = ({ lives = LIVES_START, block = 0 } = {}) => {
  const s = freshRun({ seed: SEED, lives, turnsOnWaveEnd: true, waves: TWO_WAVES });
  for (let i = 0; i < 2; i++) s.run.hand.push(makeCard('rust'));
  s.run.block = block;
  s.combat.beginWave(0);
  s.tick();
  return s;
};

/* ---- A. the text is true: 2 copies x 2 damage at the boundary ---- */
{
  const s = rustAtBoundary();
  record('A rust deals 2x2 at the turn boundary',
    s.run.lives === LIVES_START - 4 && s.run.turn === 1 && !s.tally['combatEnd'],
    `lives ${LIVES_START} -> ${s.run.lives} (want ${LIVES_START - 4}), turn ${s.run.turn} (want 1), ` +
    `combatEnd ${s.tally['combatEnd'] ?? 0} (want 0)`);
}

/* ---- B. block banked during the wave absorbs first, then startTurn clears ---- */
{
  const s = rustAtBoundary({ block: 6 });
  record('B banked block absorbs the end-of-turn damage',
    s.run.lives === LIVES_START && s.run.block === 0,
    `lives ${LIVES_START} -> ${s.run.lives} (want ${LIVES_START}, no life loss), ` +
    `block after boundary ${s.run.block} (want 0: 6 - 4 spent, startTurn cleared the rest)`);
}

/* ---- C. the damage can end the run, exactly once, never below zero ---- */
{
  const s = rustAtBoundary({ lives: 3 });
  record('C end-of-turn damage can defeat, once, floored at 0',
    s.run.lives === 0 && s.tally['combatEnd'] === 1 &&
      s.run.combat.phase === 'defeat' && s.run.turn === 0,
    `lives 3 -> ${s.run.lives} (want 0, never negative), combatEnd ${s.tally['combatEnd'] ?? 0} (want 1), ` +
    `phase ${s.run.combat.phase} (want defeat), turn ${s.run.turn} (want 0 — no turn starts after defeat)`);
}

/* ---- D. the pools stop selling an unplayable card ---- */
{
  const offered = new Map();
  const REWARDS = 500, SHOPS = 120;
  for (let i = 0; i < REWARDS; i++) {
    for (const c of rollCardReward(SEED + i, [], (i % 9) + 1)) {
      offered.set(c.spec.id, (offered.get(c.spec.id) ?? 0) + 1);
    }
  }
  for (let i = 0; i < SHOPS; i++) {
    for (const c of rollShopStock(SEED + i, (i % 9) + 1).cards) {
      offered.set(c.specId, (offered.get(c.specId) ?? 0) + 1);
    }
  }
  const counts = [...offered.entries()].sort((a, b) => b[1] - a[1])
    .map(([id, n]) => `${id}:${n}`).join(' ');
  record('D reward and shop pools never offer rust',
    !offered.has('rust'),
    `${REWARDS} reward rolls + ${SHOPS} shop stocks -> ${offered.size} distinct ids, rust offered ${offered.get('rust') ?? 0} times ` +
    `[${counts}]`);
}

let pass = 0;
for (const r of results) {
  console.log(`  ${r.pass ? 'PASS' : 'FAIL'}  ${r.name}`);
  console.log(`        ${r.detail}`);
  if (r.pass) pass++;
}
console.log(`\n  ${pass}/${results.length} passed${pass === results.length ? '  <-- CLEAN' : '  <-- NOT CLEAN'}`);
process.exit(pass === results.length ? 0 : 1);
