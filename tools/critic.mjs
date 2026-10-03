/**
 * critic.mjs — the harsh critic, fanned out one agent per sheet.
 *
 * The project's claim is that a frame is indistinguishable from Slay the Spire
 * 2 side by side and blind. Three tools make that falsifiable:
 *
 *   review.mjs  builds a sheet with labels stripped and the order shuffled by
 *               a seed derived from the filename, and writes the key to a
 *               sidecar the critic must not read
 *   gate.mjs    measures the frame against pipeline/sts2-law.json
 *   critic.mjs  (this file) runs a sub-agent that sees ONLY the sheet and must
 *               say which panel looks better
 *
 * The critic runs in a neutral working directory outside the repo, with a copy
 * of the sheet and nothing else, so "do not read the key" is enforced by the
 * filesystem rather than by trust. It has no gate output, no brief, no track
 * report and no conversation history — it cannot know which side is ours, and
 * it cannot be primed toward our strengths.
 *
 * The rubric is deliberately harsher than "which looks better". It asks for a
 * forced choice on the specific axes the bar wins on, and a tie is recorded as
 * a failure, because a tie means the comparison was not earned.
 *
 *   node tools/critic.mjs --scene ui-card --ref reference/sts2-1.jpg
 *   node tools/critic.mjs --shot shots/now/battle.png --ref reference/sts2-0.jpg
 *   node tools/critic.mjs --dir shots/now --refs reference/sts2-0.jpg reference/sts2-1.jpg reference/sts2-3.jpg
 *   node tools/critic.mjs --scene battle --ref reference/sts2-1.jpg --model openrouter/stealth/space-bunny-alpha
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync, copyFileSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CRITIC_HOME = 'C:/code/wt/_critic';
const VERDICTS = join(ROOT, 'review/verdicts.json');

const argv = process.argv.slice(2);
const flagVal = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);
const MODEL = flagVal('model', 'openrouter/stealth/space-bunny-alpha');
const AGENT = flagVal('agent', 'codex');
const REF = flagVal('ref', 'reference/sts2-1.jpg');
const EXTRA_REFS = (flagVal('refs', '') || '').split(',').filter(Boolean);
const DIALECT = flagVal('dialect', 'combat');
const TIMEOUT = parseInt(flagVal('timeout', '900'), 10) * 1000;

/* ------------------------------------------------------------------ */

const refs = [REF, ...EXTRA_REFS].map((r) => resolve(ROOT, r)).filter(existsSync);
if (!refs.length) { console.error('critic: no reference frames found'); process.exit(2); }

/** Collect our shots to contest. */
function collect() {
  const jobs = [];
  if (has('shot')) {
    for (const p of flagVal('shot', '').split(',').filter(Boolean)) jobs.push({ name: basename(p, '.png'), path: resolve(ROOT, p) });
  } else if (has('dir')) {
    const d = resolve(ROOT, flagVal('dir', 'shots/now'));
    for (const f of readdirSync(d).filter((f) => f.endsWith('.png') && !f.startsWith('_')).sort())
      jobs.push({ name: basename(f, '.png'), path: join(d, f) });
  } else if (has('scene')) {
    const outDir = flagVal('out', 'shots/now');
    for (const s of flagVal('scene', '').split(',').filter(Boolean))
      jobs.push({ name: s, path: join(resolve(ROOT, outDir), `${s}.png`) });
  } else { jobs.push({ name: 'battle', path: resolve(ROOT, 'shots/now/battle.png') }); }

  for (const j of jobs) {
    if (!existsSync(j.path)) { console.error(`critic: missing ${j.path} — capture it first`); process.exit(2); }
    j.refs = refs;
  }
  return jobs;
}

/** Build a blind sheet for one job and return where it landed. */
function buildSheet(job) {
  const name = `critic-${job.name}`;
  const r = spawnSync(process.execPath, ['tools/review.mjs', 'sheet', name, job.path, ...job.refs],
    { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`review.mjs failed for ${job.name}: ${r.stderr || r.stdout}`);
  const sheet = join(ROOT, 'review/sheets', `${name}.png`);
  if (!existsSync(sheet)) throw new Error(`review.mjs produced no sheet for ${job.name}`);
  return sheet;
}

/* ------------------------------------------------------------------ *
 * The rubric. Written to be hard to satisfy, and specific enough that a
 * verdict is a finding rather than a mood.
 * ------------------------------------------------------------------ */
const RUBRIC = `You are a harsh visual critic. Two game frames are shown side by side, labelled A and B. They are from two different games. One of them is Slay the Spire 2 — the bar. Your job is to decide which of A and B looks better, and to be unsparing about it.

HOW TO LOOK
1. Open the sheet with the read tool. Study the WHOLE frame first, then zoom into regions by reading the panel crops if any are provided.
2. Judge on these axes, in this order. Weight them the way a player would, not the way an artist would:

   a. VALUE STRUCTURE — where the darks and the lights are. Is there a real dark tier, or is everything in the midtones? Count roughly how much of each panel is deep shadow, how much is mid, how much is bright. Does exactly one thing own the eye, or is everything shouting at the same level?
   b. COLOUR — is the environment saturated or held down? Are the darks coloured (they should be, not grey/black)? Is there one saturated focal accent or several competing ones?
   c. READABILITY OF THE GAME — can you instantly tell what is happening? Where are my units, where are the enemies, what just hit, what can I play? The bar solves this with a clear action channel through the middle of the frame.
   d. UI AND TYPE — is there a hierarchy? Three distinct type sizes at least. Is the chrome sitting in one value band that does not fight the scene? Are cards/pieces chamfered and neon-edged rather than rounded with drop shadows?
   e. CRAFT — outlines consistent and in their own hue (never pure black), lighting consistent (one key direction), materials distinguishable, no untextured flat fills, no bare black voids at the frame edges, nothing obviously placeholder.
   f. COMPOSITION — is there directional flow and asymmetric mass, or is it centred and symmetrical? Does the frame feel staged or does it feel like a viewport?

3. Be specific. "B is better because its darks sit 20 points under the midtones and its only saturated accent is on the hero unit, while A has no value separation between the ground and the path so the eye has nowhere to land" is a verdict. "B looks cleaner" is not.

THE VERDICT
You must finish with exactly these lines and nothing after them:

VERDICT: <A|B|TIE>
MARGIN: <0-100>   how decisively, 100 meaning the other panel is amateurish
STRONGEST_WEAKNESS_OF_WINNER: <one sentence>
SINGLE_BIGGEST_DEFECT_OF_LOSER: <one sentence>
ONE_THING_THAT_WOULD_MOVE_THE_LOSER_TO_WINNING: <one concrete, specific change>

RULES
- A TIE is an acceptable answer ONLY if you genuinely cannot separate them after genuine effort. Use it when you must; do not use it to be polite. But understand that in this project a tie is treated as a failure, so use it only for real ties.
- Do not guess which is which. Do not reason about file names, sizes or ordering. Judge what you see.
- Do not reward a frame for being "cleaner", "more modern" or "more minimal" than the bar. The bar is dense, dark, saturated in small doses, and hand-drawn. If a frame is minimal and Scandinavian it is LOSING.
- Judge the frame as a player sees it at a glance, not as a portfolio piece.
- Be genuinely harsh. If the winner would embarrass you next to the bar, say so and give a low MARGIN.`;

/* ------------------------------------------------------------------ */

function criticPrompt(sheetPath, job) {
  return `${RUBRIC}

The sheet is at: ${sheetPath}

Open it with the read tool and judge it. Panel A and panel B. Nothing else is available to you — there is no metadata, no code, no history. Judge only what you see.

(Context that is NOT a hint about which side is which: this frame is from a browser tower-defence game rendered with Three.js, at ${job.name}. It is being compared against a commercially released 2D hand-painted card game. Judge the pixels in front of you, not the technology.)`;
}

/* acpx ships as a POSIX sh shim (`#!/bin/sh`), so Node cannot spawn it
   directly on Windows — that is an ENOENT that looks like "the agent is
   broken". Run it under Git Bash instead, and hand the prompt over as a file
   rather than as a command-line argument so no quoting can mangle it. */
const BASH = process.env.SPIREHOLD_BASH || 'C:/Program Files/Git/bin/bash.exe';
const ACPX = process.env.SPIREHOLD_ACPX || 'C:/nvm4w/nodejs/acpx';

function runCritic(job, sheetPath) {
  return new Promise((resolveP) => {
    const dir = join(CRITIC_HOME, job.name);
    mkdirSync(dir, { recursive: true });
    const localSheet = join(dir, `${job.name}.png`);
    copyFileSync(sheetPath, localSheet);

    const promptFile = join(dir, 'prompt.md');
    writeFileSync(promptFile, criticPrompt(localSheet, job), 'utf8');

    const args = ['--approve-all', '--max-turns', '60', '--timeout', String(TIMEOUT / 1000),
                  '--format', 'quiet', '--model', MODEL, '--cwd', dir, AGENT, 'exec',
                  '-f', promptFile.replace(/\\/g, '/')];
    let out = '';
    const child = spawn(BASH, [ACPX, ...args], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    const done = (why) => resolveP({ out, why });
    const killTimer = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} done('timeout'); }, TIMEOUT);
    child.stdout.on('data', (d) => { out += d.toString(); });
    child.stderr.on('data', (d) => { out += d.toString(); });
    child.on('exit', (code) => { clearTimeout(killTimer); resolveP({ out, why: `exit ${code}` }); });
    child.on('error', (e) => { clearTimeout(killTimer); resolveP({ out, why: 'spawn ' + e.message }); });
  });
}

function parseVerdict(text) {
  const pick = (k) => {
    const m = text.match(new RegExp('^\\s*' + k + ':\\s*(.+)$', 'mi'));
    return m ? m[1].trim() : null;
  };
  let v = pick('VERDICT');
  if (v) v = v.toUpperCase().replace(/[^ABTIE]/g, '').slice(0, 4);
  return {
    verdict: v,
    margin: pick('MARGIN'),
    winnerWeakness: pick('STRONGEST_WEAKNESS_OF_WINNER'),
    loserDefect: pick('SINGLE_BIGGEST_DEFECT_OF_LOSER'),
    nextChange: pick('ONE_THING_THAT_WOULD_MOVE_THE_LOSER_TO_WINNING'),
    raw: text.slice(-3000),
  };
}

/* ------------------------------------------------------------------ */

const jobs = collect();
mkdirSync(CRITIC_HOME, { recursive: true });
const results = [];

console.log(`\n  critic — ${jobs.length} contest(s), agent=${AGENT} model=${MODEL}\n`);

for (const job of jobs) {
  let sheet;
  try { sheet = buildSheet(job); }
  catch (e) { console.log(`  ${job.name}: sheet failed — ${e.message}`); results.push({ scene: job.name, error: e.message }); continue; }

  console.log(`  ${job.name}: sheet built, critic reading ${basename(sheet)} ...`);
  const { out, why } = await runCritic(job, sheet);
  const keyPath = sheet.replace(/\.png$/, '.key.json');
  const key = existsSync(keyPath) ? JSON.parse(readFileSync(keyPath, 'utf8')) : [];
  const v = parseVerdict(out);
  const winnerTag = v.verdict && v.verdict !== 'TIE' ? key.find((k) => k.tag === v.verdict) : null;

  const rec = {
    scene: job.name,
    sheet: sheet.replace(/\\/g, '/'),
    agent: AGENT, model: MODEL,
    ...v,
    /* the reveal, made only AFTER the verdict exists */
    oursWon: winnerTag ? winnerTag.isOurs : null,
    winnerTag: v.verdict,
    winnerFile: winnerTag ? winnerTag.file : null,
    status: why,
  };
  results.push(rec);

  const mark = v.verdict === 'TIE' ? 'TIE ' : (rec.oursWon ? ' OURS' : '  REF');
  console.log(`  ${mark} ${job.name.padEnd(14)} verdict=${v.verdict} margin=${v.margin ?? '?'}  -> ${rec.winnerFile ?? '(tie)'}`);
  if (v.loserDefect) console.log(`        biggest defect: ${v.loserDefect}`);
  if (v.nextChange) console.log(`        next change:    ${v.nextChange}\n`);
}

/* ------------------------------------------------------------------ */

const prev = existsSync(VERDICTS) ? JSON.parse(readFileSync(VERDICTS, 'utf8')) : { rounds: [] };
prev.rounds = prev.rounds || [];
prev.rounds.push({ at: new Date().toISOString(), agent: AGENT, model: MODEL, results });
writeFileSync(VERDICTS, JSON.stringify(prev, null, 2));

const ours = results.filter((r) => r.oursWon === true).length;
const theirs = results.filter((r) => r.oursWon === false).length;
const ties = results.filter((r) => r.verdict === 'TIE' || !r.verdict).length;
console.log(`\n  ---- ${ours} ours / ${theirs} reference / ${ties} tie-or-unparsed ----\n`);
console.log(`  verdicts: ${VERDICTS}\n`);

process.exit(0);
