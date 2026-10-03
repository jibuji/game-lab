/**
 * soak.mjs — headless correctness harness for the simulation.
 *
 * The sim claims to be pure and deterministic. This checks that, and checks the
 * specific things that were broken: that armour is per-enemy, that gold is
 * actually awarded, that lives actually fall, that nothing goes NaN over a long
 * run. A rendering bug is visible in a screenshot; these were not.
 *
 *   node tools/soak.mjs            # run every check
 *   node tools/soak.mjs --verbose  # print the numbers
 */
import { spawn } from 'node:child_process';
import { writeFileSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = resolve(process.argv[1], '../..');
const PORT = 9333;
const VERBOSE = process.argv.includes('--verbose');

function chromePath() {
  for (const c of [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`].filter(Boolean)) {
    if (existsSync(c)) return c;
  }
  throw new Error('Chrome not found. Set CHROME_PATH.');
}

/* The checks run inside the page, where the real modules are loaded. */
const SUITE = `(() => {
  const out = [];
  const ok = (name, pass, detail) => out.push({ name, pass: !!pass, detail: String(detail) });

  const g = window.__td;
  ok('boots', g && g.ready, g ? 'ready' : 'no __td');
  if (!g || !g.ready) return out;
  if (window.__tdError) { ok('no boot error', false, window.__tdError); return out; }
  ok('no boot error', true, 'clean');

  const S = g.soak;

  /* ---- 1. determinism: same seed, same state ---- */
  const a = S.runDefended(99, 30, 'warden');
  const b = S.runDefended(99, 30, 'warden');
  const same = a.gold === b.gold && a.lives === b.lives && a.kills === b.kills
    && a.damage === b.damage && a.towers === b.towers;
  ok('determinism: identical seed → identical outcome', same,
     \`seed99 A(g=\${a.gold} k=\${a.kills} l=\${a.lives} dmg=\${a.damage}) B(g=\${b.gold} k=\${b.kills} l=\${b.lives} dmg=\${b.damage})\`);

  /* ---- 2. a defended path must actually kill something ---- */
  ok('a tower kills things', a.kills > 0 && a.damage > 0,
     \`\${a.kills} kills, \${a.damage} damage in 30s\`);

  /* ---- 3. defence beats no defence (the game is winnable) ---- */
  const undefended = S.run(99, 30);
  ok('defence changes the outcome', a.lives > undefended.lives,
     \`defended \${a.lives} lives vs undefended \${undefended.lives}\`);

  /* ---- 4. armour is per-enemy, not shared through the spec ---- */
  const armour = S.armourIsolation();
  ok('armour is per-instance', armour.pass, armour.detail);

  /* ---- 5. gold is awarded on kill ---- */
  const gold = S.goldFlows();
  ok('gold awarded from bounties', gold.pass, gold.detail);

  /* ---- 6. lives actually decrement on leak ---- */
  const lives = S.livesFlow();
  ok('lives decrement on leak', lives.pass, lives.detail);

  /* ---- 7. sell refunds 70% of invested ---- */
  const sell = S.sellRefund();
  ok('sell refunds 70% of invested', sell.pass, sell.detail);

  /* ---- 8. no NaN over a long run ---- */
  const long = S.longRun(600);
  ok('600s run has no NaN', long.pass, long.detail);

  /* ---- 9. a run terminates (no infinite wave loop) ---- */
  const term = S.terminates();
  ok('a run reaches victory or defeat', term.pass, term.detail);

  /* ---- 10. enemy count never exceeds the wave spec ---- */
  const bounded = S.enemyBound();
  ok('enemy count stays bounded', bounded.pass, bounded.detail);

  return out;
})()`;

const profile = join(ROOT, 'tools/.soak-profile');
try { rmSync(profile, { recursive: true, force: true }); } catch {}

const ch = spawn(chromePath(), [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + profile, '--enable-gpu', '--ignore-gpu-blocklist',
  '--no-first-run', '--no-default-browser-check', '--window-size=1200,900',
  'about:blank',
], { stdio: 'ignore' });

let connected = false;
for (let i = 0; i < 80; i++) {
  try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) { connected = true; break; } } catch {}
  await sleep(250);
}
if (!connected) { ch.kill('SIGKILL'); throw new Error('chrome never came up'); }

const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
await new Promise((r) => { ws.onopen = r; });
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id); pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id; pending.set(i, { res, rej });
  ws.send(JSON.stringify({ id: i, method, params }));
});

const pageErrors = [];
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Runtime.addBinding', { name: '__x' }).catch(() => {});

let exit = 1;
try {
  await send('Page.navigate', { url: 'http://127.0.0.1:5173/?soak=1' });
  await sleep(1500);

  for (let i = 0; i < 60; i++) {
    const r = await send('Runtime.evaluate', { expression: '!!(window.__td && window.__td.ready)', returnByValue: true });
    if (r.result?.value) break;
    await sleep(500);
  }

  const r = await send('Runtime.evaluate', { expression: SUITE, returnByValue: true, awaitPromise: true });
  const results = r.result?.value;
  if (!Array.isArray(results)) throw new Error('suite did not return: ' + JSON.stringify(r).slice(0, 400));

  console.log('\n  soak — simulation correctness\n');
  let pass = 0;
  for (const t of results) {
    console.log(`  ${t.pass ? 'PASS' : 'FAIL'}  ${t.name}`);
    if (VERBOSE || !t.pass) console.log(`        ${t.detail}`);
    if (t.pass) pass++;
  }
  const allOk = pass === results.length && results.length > 0;
  console.log(`\n  ${pass}/${results.length} passed${allOk ? '' : '  <-- NOT CLEAN'}\n`);
  exit = allOk ? 0 : 1;
} catch (err) {
  console.error('\n  soak failed to run:', err.message, '\n');
  exit = 1;
} finally {
  ws.close();
  ch.kill('SIGKILL');
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
  if (pageErrors.length) { console.error('  page errors:'); for (const e of pageErrors) console.error('   ', e); }
  process.exit(exit);
}