/**
 * gate.mjs — the objective quality gate.
 *
 * `capture.mjs` tells you a frame is not empty. This tells you whether it is
 * good. Every check below is a number read off the real Slay the Spire 2
 * frames (see pipeline/sts2-law.json) and re-measured here on our captures.
 * It exits non-zero when a scene misses the bar, so "we are done" is a claim
 * with a receipt instead of an opinion.
 *
 *   node tools/gate.mjs shots/now            # whole directory
 *   node tools/gate.mjs shots/now/battle.png # one frame
 *   node tools/gate.mjs shots/now --json     # machine-readable, for the loop
 *   node tools/gate.mjs shots/now --dialect combat --soft
 *
 * --soft prints the same report but always exits 0, for use mid-iteration.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { decodePng } from './lib/png.mjs';
import { measure, measureRegion } from './lib/frame.mjs';

const LAW = JSON.parse(readFileSync(resolve('pipeline/sts2-law.json'), 'utf8'));
const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const positional = argv.filter((a) => !a.startsWith('--'));
const flagVal = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const DIALECT = flagVal('dialect', 'combat');
const AS_JSON = flags.has('--json');
const SOFT = flags.has('--soft');
const VERBOSE = flags.has('-v') || flags.has('--verbose');

/* ------------------------------------------------------------------ *
 * Band checks. Each returns a row with a verdict; `why` is what to do
 * about it, because a gate that says only "fail" teaches nobody anything.
 * ------------------------------------------------------------------ */

function band(name, value, spec, unit = '') {
  const v = value;
  const lo = spec.min, hi = spec.max, tgt = spec.target;
  const fmt = (x) => (typeof x === 'number' ? (unit === '%' ? (x * 100).toFixed(1) + '%' : x.toFixed(unit === 'L' ? 1 : 3)) : x);
  let verdict = 'pass', delta = 0;
  if (lo != null && v < lo) { verdict = 'LOW'; delta = v - lo; }
  else if (hi != null && v > hi) { verdict = 'HIGH'; delta = v - hi; }
  return {
    name, value: fmt(v), target: tgt != null ? fmt(tgt) : '—',
    bound: lo != null || hi != null ? `[${lo != null ? fmt(lo) : ''}..${hi != null ? fmt(hi) : ''}]` : '—',
    verdict, delta: +delta.toFixed(3), why: verdict === 'pass' ? '' : (spec.why || ''),
  };
}

/** Midtone / crushed / washed percentages, recomputed on the same luma scale as
    tools/expose.mjs so the numbers in this report and in expose agree. */
function lumaBands(img) {
  const { width: W, height: H, data } = img;
  const step = 2;
  let crushed = 0, mid = 0, washed = 0, n = 0;
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    const i = (y * W + x) * 4;
    if (data[i + 3] < 8) { crushed++; n++; continue; }
    const L = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    n++;
    if (L < 32) crushed++;
    /* Deliberately the SAME bands tools/expose.mjs uses (32 / 80..191 / 160..223)
       so the two tools cannot drift apart and report different truths about the
       same frame. They overlap on 160..191 on purpose, as they do there. */
    if (L >= 80 && L <= 191) mid++;
    if (L >= 160 && L <= 223) washed++;
  }
  return { crushedPct: crushed / n, midtonePct: mid / n, washedPct: washed / n };
}

function voidShare(img) {
  /* "Void" = pixels that are transparent OR are within a hair of the scene
     clear colour with no structure. We cannot know the clear colour here, so
     we use the robust proxy: transparent, or luma < 6 with near-zero local
     variance. A framed silhouette always has an edge; a bare void never does. */
  const { width: W, height: H, data } = img;
  const step = 2;
  let voidPx = 0, n = 0;
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    const i = (y * W + x) * 4;
    n++;
    if (data[i + 3] < 8) { voidPx++; continue; }
    const L = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    if (L < 5) {
      // look one step right and down for any structure
      let structure = false;
      for (const [dx, dy] of [[step, 0], [0, step], [-step, 0], [0, -step], [step, step]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = (ny * W + nx) * 4;
        const L2 = 0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2];
        if (L2 > 12) { structure = true; break; }
      }
      if (!structure) voidPx++;
    }
  }
  return voidPx / n;
}

function judge(path) {
  const img = decodePng(readFileSync(path));
  const m = measure(img, { stride: 2 });
  const lb = lumaBands(img);
  const C = LAW.combat;
  const rows = [];

  rows.push(band('meanL', m.meanL / 255, { ...C.meanL, min: C.meanL.min / 255, max: C.meanL.max / 255, target: C.meanL.target / 255 }, 'L'));
  rows.push(band('crushed', lb.crushedPct, C.crushedPct, '%'));
  rows.push(band('midtones', lb.midtonePct, C.midtonePct, '%'));
  rows.push(band('washed', lb.washedPct, C.washedPct, '%'));
  rows.push(band('meanSat', m.meanSat, C.meanSat));

  const T = LAW.valueTiers;
  const tierRow = (key, extra) => band(key, m[extra ? extra.field : 'tier' + key[0].toUpperCase() + key.slice(1)],
    { ...T[key].share, why: T[key].why }, '%');
  rows.push(tierRow('ground'));
  rows.push(tierRow('mid'));
  rows.push(tierRow('subject'));
  rows.push(tierRow('focus'));
  rows.push(band('tier.gap', m.tierGap, { max: T.gap.share.max, why: T.gap.why }, '%'));

  const H = LAW.hue;
  rows.push(band('topHueShare', m.topHueShare, H.topHueShare, '%'));
  rows.push(band('shadowSat', m.shadowSat, H.shadowSat));
  rows.push(band('neutralPct', m.neutralPct, H.neutralPct, '%'));
  rows.push(band('blownPct', m.blownPct, H.blownPct, '%'));
  rows.push(band('voidPct', voidShare(img), LAW.composition.voidPct, '%'));

  const fails = rows.filter((r) => r.verdict !== 'pass');
  /* A frame can fail one band and still be fine; it cannot fail five. Severity
     is the count of failures weighted by how load-bearing each band is. */
  const severity = fails.reduce((s, r) => s + (SEVERITY[r.name] ?? 1), 0);
  return { file: path, meanL: m.meanL, tier: { ground: m.tierGround, mid: m.tierMid, subject: m.tierSubject, focus: m.tierFocus, gap: m.tierGap },
           shadowHue: m.shadowHue, topHueBucket: m.topHueBucket, rows, fails, severity, pass: fails.length === 0 };
}

const SEVERITY = {
  'meanL': 2, crushed: 3, midtones: 3, washed: 1,
  'tier.ground': 3, 'tier.mid': 3, 'tier.subject': 2, 'tier.focus': 2, 'tier.gap': 1,
  topHueShare: 3, shadowSat: 2, neutralPct: 1, blownPct: 1, voidPct: 2, meanSat: 1,
};

/* ------------------------------------------------------------------ */

const targets = [];
for (const p of positional.length ? positional : ['shots/now']) {
  const abs = resolve(p);
  if (!existsSync(abs)) { console.error(`gate: no such path ${p}`); process.exit(2); }
  if (abs.endsWith('.png')) targets.push(abs);
  else for (const f of readdirSync(abs).filter((f) => f.endsWith('.png') && !f.startsWith('_')).sort()) targets.push(join(abs, f));
}

const reports = targets.map(judge);

if (AS_JSON) {
  console.log(JSON.stringify({ dialect: DIALECT, reports: reports.map((r) => ({
    file: basename(r.file), pass: r.pass, severity: r.severity, meanL: r.meanL, tier: r.tier,
    fails: r.fails.map((f) => ({ name: f.name, value: f.value, target: f.target, bound: f.bound, verdict: f.verdict, why: f.why })),
  })) }, null, 2));
} else {
  const name = (s, n) => String(s).padEnd(n);
  console.log(`\n  gate — dialect "${DIALECT}"   ${reports.length} frame(s)\n`);
  for (const r of reports) {
    const head = r.pass ? 'PASS' : `FAIL (${r.fails.length} band${r.fails.length > 1 ? 's' : ''}, severity ${r.severity})`;
    console.log(`  ${head === 'PASS' ? 'PASS' : 'FAIL'}  ${name(basename(r.file), 18)} L=${r.meanL.toFixed(1)}  ground=${(r.tier.ground * 100).toFixed(1)}% mid=${(r.tier.mid * 100).toFixed(1)}% subj=${(r.tier.subject * 100).toFixed(1)}% focus=${(r.tier.focus * 100).toFixed(1)}%`);
    if (VERBOSE || !r.pass) {
      for (const row of r.rows) {
        if (!VERBOSE && row.verdict === 'pass') continue;
        const mark = row.verdict === 'pass' ? '  ok ' : ` ${row.verdict.padEnd(3)} `;
        console.log(`      ${mark} ${name(row.name, 14)} ${name(row.value, 9)} want ${name(row.target, 9)} ${name(row.bound, 16)}`);
        if (row.why && row.verdict !== 'pass') console.log(`           ${row.why}`);
      }
    }
    console.log('');
  }
  const failed = reports.filter((r) => !r.pass);
  console.log(`  ${reports.length - failed.length}/${reports.length} frames inside the law` + (failed.length ? `   worst: ${failed.sort((a, b) => b.severity - a.severity)[0].file}` : ''));
  console.log('');
}

process.exit(!SOFT && reports.some((r) => !r.pass) ? 1 : 0);
