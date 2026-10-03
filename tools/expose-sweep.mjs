/**
 * expose-sweep.mjs — re-fit `toneMappingExposure` against the law.
 *
 * Why this exists as a script rather than a judgement: exposure is the one
 * global that every albedo change invalidates. It was fitted against one
 * albedo, the `ground` track moved that albedo, and the two changes compounded
 * into a frame too dark to pass. Nothing catches that except a measurement, and
 * the measurement has to be cheap enough that it actually gets run — the whole
 * point of `?exposure=` being reachable from the URL.
 *
 * Sweeps exposure against the law and reports the band table at each step. It
 * does NOT pick a winner and edit the source: exposure trades `crushed` against
 * `midtone` in opposite directions (see the table on `toneMappingExposure`), so
 * "best" is a judgement about which bands matter, and that judgement belongs to
 * a human reading this table.
 *
 *   node tools/expose-sweep.mjs --scene battle,terrain
 *   node tools/expose-sweep.mjs --scene battle --range 1.2,2.4 --steps 7
 *   node tools/expose-sweep.mjs --scene battle --apply 1.85
 */
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(process.argv[1], '../..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const SCENES = arg('scene', 'battle,terrain').split(',');
const [lo, hi] = arg('range', '1.10,2.40').split(',').map(Number);
const STEPS = parseInt(arg('steps', '8'), 10);
const APPLY = arg('apply', null);
const BASE = arg('url', 'http://127.0.0.1:5173/');
const CDP = parseInt(arg('cdp', '9351'), 10);

if (APPLY) {
  console.log(`\n  To apply exposure ${APPLY}, set it on the toneMappingExposure line in`);
  console.log(`  src/render/stage.ts. This tool deliberately does not edit source:`);
  console.log(`  exposure trades crushed against midtone in opposite directions, so`);
  console.log(`  choosing the value is a judgement, not a minimum.`);
  console.log(`  For A/B without a rebuild, open the game at ?exposure=${APPLY}\n`);
  process.exit(0);
}

const run = (cmd, args, opts = {}) =>
  new Promise((res, rej) => {
    const c = spawn(cmd, args, { cwd: ROOT, ...opts });
    let out = '';
    c.stdout.on('data', (d) => { out += d.toString(); });
    c.stderr.on('data', (d) => { out += d.toString(); });
    c.on('exit', (code) => res({ code, out }));
    c.on('error', rej);
  });

console.log(`\n  exposure sweep — ${SCENES.join(', ')}   ${lo} .. ${hi} in ${STEPS} steps\n`);
console.log('  exp     meanL  crushed  midtone  ground   mid     subj   focus   fails');
console.log('  ' + '-'.repeat(72));

let best = null;
for (let i = 0; i < STEPS; i++) {
  const e = lo + ((hi - lo) * i) / (STEPS - 1);
  const outDir = join(ROOT, '.tmp', `sweep-${e.toFixed(2)}`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const r = await run(process.execPath, [
    'tools/capture.mjs', '--out', outDir, '--scene', SCENES.join(','),
    '--w', '1600', '--h', '900', '--url', `${BASE}?exposure=${e.toFixed(3)}`,
    '--port', String(CDP + i),
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  const g = await run(process.execPath, ['tools/gate.mjs', outDir, '--json'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let j;
  try { j = JSON.parse(g.out); } catch { console.log(`  ${e.toFixed(2)}   capture/gate failed`); continue; }

  for (const rep of j.reports) {
    const f = Object.fromEntries(rep.fails.map((x) => [x.name, x]));
    const b = (n) => (f[n] ? f[n].value.padStart(7) : '      ok');
    const line = `  ${e.toFixed(2)}  ${String(rep.meanL).padStart(6)}  ${b('crushed')}  ${b('midtone')}  ${b('ground')}  ${b('mid')}  ${b('subject')}  ${b('focus')}   ${String(rep.fails.length).padStart(2)}`;
    console.log(`${line}   ${rep.file}`);
    if (!best || rep.severity < best.sev) best = { e, sev: rep.severity, file: rep.file, rep };
  }
}

console.log('');
if (best) {
  console.log(`  lowest severity: exposure ${best.e.toFixed(2)} on ${best.file} (severity ${best.sev})`);
  console.log(`  try it live: ${BASE}?exposure=${best.e.toFixed(2)}`);
  console.log(`  failing bands there: ${best.rep.fails.map((x) => x.name).join(', ') || 'none'}`);
  console.log('');
  console.log('  Read the table before picking. `crushed` and `midtone` pull in');
  console.log('  opposite directions, so the lowest-severity row is not automatically');
  console.log('  the frame you want — it is only the row with the fewest complaints.');
  console.log('');
}