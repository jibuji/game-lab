/**
 * savecheck.mjs — prove the save layer never throws and never lies.
 *
 *   node tools/savecheck.mjs
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Why this is a separate tool from audioscan
 *
 * Audio's failure mode is silence, so it needs samples. Save's failure mode is
 * a white screen: `JSON.parse` on a truncated write, or a schema bump that
 * silently loads half a run and corrupts it. Both are invisible to a type
 * checker because the dangerous inputs are strings.
 *
 * The claim `src/core/save.ts` makes is precise and checkable:
 *
 *   1. `decode()` is TOTAL — there is no input for which it throws.
 *   2. A corrupt save is rejected with a REASON, never partially loaded.
 *   3. A save from a newer build is REFUSED, not guessed at.
 *   4. An older save is MIGRATED, and the migration is recorded.
 *   5. A hand-edited field is coerced, not fatal — except the spine.
 *   6. Storage that throws (private mode, quota, cookies blocked) degrades to
 *      "no save" instead of taking the title screen down with it.
 *
 * Every one of those is asserted below with a real input, not a comment.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT = resolve(process.argv[1], '../..');
const SRV = process.env.SHELL_DEV_URL ?? 'http://127.0.0.1:5217';

async function reachable() {
  try {
    const r = await fetch(`${SRV}/`, { signal: AbortSignal.timeout(700) });
    return r.ok;
  } catch {
    return false;
  }
}

if (!(await reachable())) {
  console.error(`savecheck: no dev server at ${SRV}. Start one:\n  npm run dev -- --port 5217 --strictPort`);
  process.exit(2);
}

const findChrome = () => {
  for (const c of [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`].filter(Boolean)) {
    if (existsSync(c)) return c;
  }
  throw new Error('Chrome not found. Set CHROME_PATH.');
};

const PORT = 9413;
const { spawn } = await import('node:child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(findChrome(), [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + join(ROOT, 'tools/.savecheck-profile'),
  '--no-first-run', '--no-default-browser-check', '--mute-audio',
  '--disable-extensions', 'about:blank',
], { stdio: 'ignore' });
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch { /* gone */ } });

let ready = false;
for (let i = 0; i < 100 && !ready; i++) {
  try { ready = (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok; } catch { /* wait */ }
  if (!ready) await sleep(200);
}
if (!ready) { console.error('savecheck: chrome never came up'); process.exit(2); }

const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const sock = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; });
let id = 0;
const pending = new Map();
sock.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id; pending.set(i, { res, rej });
  sock.send(JSON.stringify({ id: i, method, params }));
});

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: `${SRV}/src/ui/shell-harness.html` });
await sleep(900);

/**
 * The suite, evaluated against the real module. Each case is `{name, input,
 * expect}` and the module is called exactly as the game calls it.
 */
const SUITE = `
(async () => {
  const S = await import('/src/core/save.ts');
  const { decode, encode, makeStore, validateRun, decodeSettings, encodeSettings,
          SAVE_VERSION, RUN_KEY, SETTINGS_KEY, defaultStorage, MIGRATIONS } = S;

  const good = {
    v: SAVE_VERSION, savedAt: 1750000000000, seed: 12345, act: 2, nodeId: 'n-1',
    lives: 14, maxLives: 20, gold: 340, energy: 2, maxEnergy: 3, turn: 9,
    reshuffles: 1, block: 4,
    deck: [{ uid: 1, id: 'bolt', cost: 1, upgraded: false }],
    drawPile: [], hand: [{ uid: 2, id: 'ward', cost: 2, upgraded: true }],
    discardPile: [], exhausted: [], relics: ['ember'],
    stats: { kills: 12, damage: 900, goldEarned: 220, cardsPlayed: 30,
             turnsTaken: 14, wavesCleared: 4, leaks: 6, towersBuilt: 5,
             startedAt: 1749999000000, endedAt: null },
    map: [{ id: 'n-1', row: 1, col: 0, kind: 'combat', next: ['n-2'], x: 1, y: 2, visited: true }],
    combat: null, outcome: 'active',
  };

  const out = [];
  const check = (name, fn) => {
    let detail = '', pass = false;
    try { const r = fn(); pass = r === true; detail = r === true ? '' : String(r); }
    catch (err) { detail = 'THREW ' + (err && err.message ? err.message : String(err)); }
    out.push({ name, pass, detail });
  };

  /* --- 1. round trip --------------------------------------------- */
  check('round trip: encode -> decode is identity on the run', () => {
    const r = decode(encode(good));
    if (!r.ok) return 'rejected: ' + r.reason + ' ' + r.detail;
    if (r.save.gold !== 340 || r.save.lives !== 14 || r.save.relics[0] !== 'ember') return 'fields lost';
    if (r.save.deck[0].id !== 'bolt' || r.save.hand[0].upgraded !== true) return 'cards lost';
    if (r.save.stats.damage !== 900 || r.save.map[0].next[0] !== 'n-2') return 'nested lost';
    return true;
  });

  /* --- 2. decode is total ----------------------------------------- */
  const hostile = [
    ['empty string', ''],
    ['whitespace', '   '],
    ['truncated JSON', '{"v":3,"seed":1,"gol'],
    ['not JSON at all', 'hello world'],
    ['JSON null', 'null'],
    ['JSON array', '[1,2,3]'],
    ['JSON string', '"a string"'],
    ['JSON number', '42'],
    ['object with no version', '{"seed":1,"gold":1,"lives":1,"maxLives":1,"deck":[],"drawPile":[],"discardPile":[],"hand":[],"exhausted":[]}'],
    ['version as a word', '{"v":"three","seed":1}'],
    ['version NaN', '{"v":NaN,"seed":1}'],
    ['cyclic-ish depth', '{"v":3,"a":'.repeat(200) + '1' + '}'.repeat(200)],
    ['getter that throws', '{"v":3,"get seed(){throw new Error("boom")},"gold":1,"lives":1,"maxLives":1,"deck":[],"drawPile":[],"discardPile":[],"hand":[],"exhausted":[]}'],
  ];
  for (const [label, input] of hostile) {
    check('total: decode(' + label + ') does not throw', () => {
      const r = decode(input);
      if (r.ok) return 'accepted a hostile input as a valid run';
      if (!['missing', 'corrupt', 'future'].includes(r.reason)) return 'unknown reason ' + r.reason;
      if (typeof r.detail !== 'string' || !r.detail) return 'no reason given';
      return true;
    });
  }
  /* The three above are not corrupt — they are VALID runs that are absurdly
     large, carry an extra key, or have one junky node. Rejecting them would be
     wrong; what matters is that they load without throwing and without
     polluting anything. */
  check('robust: a 50,000-card deck loads without throwing', () => {
    const big = JSON.stringify({ ...good, deck: new Array(50000).fill({ uid: 1, id: 'x', cost: 1 }) });
    const r = decode(big);
    return r.ok ? (r.save.deck.length === 50000 ? true : 'wrong deck length') : 'rejected: ' + r.detail;
  });
  check('robust: an unknown extra key is ignored, not merged', () => {
    const r = decode('{"v":3,"__proto__":{"polluted":true},"seed":1,"gold":1,"lives":1,"maxLives":1,"deck":[],"drawPile":[],"discardPile":[],"hand":[],"exhausted":[]}');
    return (r.ok && r.save.gold === 1) ? true : 'did not load';
  });
  check('robust: one junky map node does not reject the run', () => {
    const r = decode(JSON.stringify({ ...good, map: [{ id: 'x', next: 'not-an-array' }] }));
    return (r.ok && r.save.map.length === 1 && r.save.map[0].next.length === 0) ? true : 'lost the run over one node';
  });
  check('total: decode(undefined) and decode(null) do not throw', () => {
    const a = decode(undefined), b = decode(null);
    return (!a.ok && a.reason === 'missing' && !b.ok && b.reason === 'missing') ? true : 'wrong reason';
  });

  /* --- 3. future versions are refused, never guessed ---------------- */
  check('future: v = SAVE_VERSION + 1 is refused', () => {
    const r = decode(JSON.stringify({ ...good, v: SAVE_VERSION + 1 }));
    return (!r.ok && r.reason === 'future') ? true : 'accepted a save from a newer build';
  });
  check('future: v = 99 is refused', () => {
    const r = decode(JSON.stringify({ ...good, v: 99 }));
    return (!r.ok && r.reason === 'future') ? true : 'accepted';
  });
  check('future: a future save is refused even when it is otherwise perfect', () => {
    const r = decode(encode({ ...good, v: SAVE_VERSION + 3, gold: 999999 }));
    return (!r.ok && r.reason === 'future' && !('save' in r)) ? true : 'partially loaded a future save';
  });

  /* --- 4. old versions are migrated --------------------------------- */
  check('migration: a v1 save is upgraded and the version is recorded', () => {
    const v1 = { ...good, v: 1 };
    delete v1.stats; delete v1.block; delete v1.combat; delete v1.outcome;
    const r = decode(JSON.stringify(v1));
    if (!r.ok) return 'rejected: ' + r.reason + ' ' + r.detail;
    if (r.migratedFrom !== 1) return 'did not record the source version (got ' + r.migratedFrom + ')';
    if (r.save.v !== SAVE_VERSION) return 'not stamped with the current version';
    if (!r.save.stats || r.save.stats.kills !== 0) return 'no stats block was created';
    return true;
  });
  check('migration: a v2 save gains combat and outcome', () => {
    const v2 = { ...good, v: 2 };
    delete v2.combat; delete v2.outcome;
    const r = decode(JSON.stringify(v2));
    if (!r.ok) return 'rejected: ' + r.detail;
    if (r.save.combat !== null || r.save.outcome !== 'active') return 'fields not defaulted';
    return true;
  });
  check('migration: a current save reports no migration', () => {
    const r = decode(encode(good));
    return (r.ok && r.migratedFrom === null) ? true : 'reported a migration for a current save';
  });
  check('migration: there is a migration for every version step', () => {
    for (let v = 1; v < SAVE_VERSION; v++) {
      if (typeof MIGRATIONS[v] !== 'function') return 'no migration from v' + v;
    }
    return true;
  });
  check('migration: a migration cannot smuggle in a future version', () => {
    const r = decode(JSON.stringify({ ...good, v: SAVE_VERSION - 1 }));
    return (r.ok && r.save.v === SAVE_VERSION) ? true : 'wrong version after migration';
  });

  /* --- 5. hand-edited fields are coerced, not fatal ----------------- */
  check('coercion: numeric strings are accepted', () => {
    const r = decode(JSON.stringify({ ...good, gold: '999', lives: '7', seed: '4242' }));
    if (!r.ok) return 'rejected: ' + r.detail;
    return (r.save.gold === 999 && r.save.lives === 7 && r.save.seed === 4242) ? true : 'not coerced';
  });
  check('coercion: out-of-range values are clamped', () => {
    const r = decode(JSON.stringify({ ...good, lives: -50, gold: 1e12, energy: 999 }));
    if (!r.ok) return 'rejected: ' + r.detail;
    return (r.save.lives === 0 && r.save.energy <= 99) ? true : 'not clamped';
  });
  check('coercion: a junk pile is emptied rather than fatal', () => {
    const r = decode(JSON.stringify({ ...good, relics: [1, 'ember', null, {}], map: 'nope', stats: 42 }));
    if (!r.ok) return 'rejected: ' + r.detail;
    return (r.save.relics.length === 1 && r.save.map.length === 0 && r.save.stats.kills === 0) ? true : 'junk survived';
  });
  check('coercion: one bad card does not lose the whole run', () => {
    const r = decode(JSON.stringify({ ...good, deck: [
      { uid: 1, id: 'bolt' }, { uid: 2 }, { uid: 3, id: 'ward' }, 'nope', null, { uid: 4, id: 'frost' },
    ] }));
    if (!r.ok) return 'rejected the whole run over one malformed card: ' + r.detail;
    const ids = r.save.deck.map((c) => c.id).join(',');
    return ids === 'bolt,ward,frost' ? true : 'kept the wrong cards: ' + ids;
  });
  check('coercion: a pile that is not an array still rejects the run', () => {
    const r = decode(JSON.stringify({ ...good, deck: 'not a pile' }));
    return (!r.ok && r.reason === 'corrupt') ? true : 'loaded a run with no deck';
  });
  check('rejection: a run with no spine is rejected', () => {
    const r = decode(JSON.stringify({ v: SAVE_VERSION, gold: 1 }));
    return (!r.ok && r.reason === 'corrupt') ? true : 'accepted a run with no seed, lives or deck';
  });
  check('rejection: prototype pollution does not reach Object.prototype', () => {
    decode('{"v":3,"__proto__":{"polluted":"yes"},"seed":1,"gold":1,"lives":1,"maxLives":1,"deck":[],"drawPile":[],"discardPile":[],"hand":[],"exhausted":[]}');
    return ({}).polluted === undefined ? true : 'Object.prototype was polluted';
  });

  /* --- 6. hostile storage ------------------------------------------- */
  const hostileStorage = (mode) => ({
    getItem() { if (mode === 'get') throw new Error('SecurityError: cookies are blocked'); return null; },
    setItem() { if (mode === 'set') throw new Error('QuotaExceededError'); },
    removeItem() { if (mode === 'remove') throw new Error('nope'); },
  });
  for (const mode of ['get', 'set', 'remove']) {
    check('storage: a store whose ' + mode + '() throws does not throw back', () => {
      const store = makeStore(hostileStorage(mode));
      const s = store.save(good);
      const l = store.load();
      store.clear();
      const h = store.has();
      const p = store.peek();
      if (mode === 'set' && s !== false) return 'save() claimed success while throwing';
      if (mode === 'get' && l.ok) return 'load() invented a run';
      if (l.ok && !('save' in l)) return 'a successful load has no save';
      if (h !== false && mode !== 'get') return 'has() claimed a save that is not there';
      if (p !== null && mode === 'get') return 'peek() invented a run';
      return true;
    });
  }
  check('storage: makeStore(null) is inert, not broken', () => {
    const store = makeStore(null);
    const l = store.load();
    return (store.save(good) === false && !l.ok && l.reason === 'unavailable' && store.has() === false)
      ? true : 'a null backend did not degrade cleanly';
  });
  check('storage: defaultStorage() never throws, whatever it returns', () => {
    const s = defaultStorage();
    return s === null || (typeof s.getItem === 'function') ? true : 'unusable backend';
  });
  check('storage: a round trip through a working store survives', () => {
    const map = new Map();
    const mem = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
    const store = makeStore(mem);
    if (!store.save(good)) return 'save refused a working backend';
    if (!store.has()) return 'has() false after a save';
    const peek = store.peek();
    if (!peek || peek.gold !== 340) return 'peek wrong: ' + JSON.stringify(peek);
    const r = store.load();
    if (!r.ok) return 'load failed';
    store.clear();
    return store.has() === false ? true : 'clear did not clear';
  });
  check('storage: save() stamps savedAt and the current version', () => {
    const map = new Map();
    const mem = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
    makeStore(mem).save({ ...good, savedAt: 1, v: 1 });
    const raw = JSON.parse(map.get(RUN_KEY));
    return (raw.v === SAVE_VERSION && raw.savedAt > 1000) ? true : 'not stamped on write';
  });

  /* --- 7. settings --------------------------------------------------- */
  check('settings: garbage falls back to the defaults', () => {
    const s = decodeSettings('{{{not json');
    return (s.master === 0.8 && s.muted === false) ? true : 'defaults not restored';
  });
  check('settings: a future settings blob falls back rather than half-loading', () => {
    const s = decodeSettings(JSON.stringify({ ...decodeSettings(null), v: SAVE_VERSION + 1, muted: true }));
    return s.muted === false ? true : 'trusted a future settings blob';
  });
  check('settings: out-of-range volumes are clamped', () => {
    const s = decodeSettings(JSON.stringify({ v: 1, master: 9, sfx: -3, music: 0.5, resolutionScale: 100 }));
    return (s.master === 1 && s.sfx === 0 && s.resolutionScale === 2) ? true : 'not clamped';
  });
  check('settings: encode/decode is a round trip', () => {
    const s = decodeSettings(null);
    const t = decodeSettings(encodeSettings({ ...s, colourBlind: true, reducedMotion: true }));
    return (t.colourBlind === true && t.reducedMotion === true) ? true : 'round trip lost a flag';
  });

  /* --- 8. the pure-function contract --------------------------------- */
  check('purity: the module does not need a DOM to work', () => {
    return (typeof validateRun === 'function' && validateRun(good) !== null) ? true : 'validateRun needs something';
  });
  check('purity: validateRun agrees with decode on validity', () => {
    const a = validateRun(good) !== null;
    const b = decode(encode(good)).ok;
    return a === b ? true : 'the two disagree';
  });

  return { version: SAVE_VERSION, cases: out };
})()
`;

const r = await send('Runtime.evaluate', {
  expression: SUITE, awaitPromise: true, returnByValue: true, timeout: 60000,
});
sock.close();

if (r.exceptionDetails) {
  console.error('savecheck: suite threw\n', JSON.stringify(r.exceptionDetails.exception ?? r.exceptionDetails, null, 2));
  process.exit(1);
}
const suite = r.result.value;
if (!suite || !Array.isArray(suite.cases)) {
  console.error('savecheck: suite returned nothing usable\n', JSON.stringify(r.result, null, 2).slice(0, 3000));
  process.exit(1);
}

const pad = (s, n) => String(s).padEnd(n);
let failed = 0;
console.log(`\n  savecheck — schema v${suite.version}\n`);
for (const c of suite.cases) {
  if (!c.pass) failed++;
  console.log(`  ${c.pass ? ' ' : 'x'} ${pad(c.name, 58)}${c.detail}`);
}
console.log(`\n  ${suite.cases.length} cases, ${failed} failing`);
if (failed) {
  console.log('\n  A save layer that throws on a truncated write has taken the title screen with it.');
  process.exit(1);
}
console.log('  decode() is total: corrupt is rejected with a reason, future is refused,');
console.log('  old is migrated, hostile storage degrades, and nothing reached Object.prototype.');
process.exit(0);
