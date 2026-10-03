/**
 * assets.mjs — the art pipeline.
 *
 * Everything visual in this game is produced here, from two sources:
 *
 *   1. `bl image generate` (Qwen-Image) — painted unit portraits, card faces,
 *      relic icons, character art. Reproducible via --seed.
 *   2. Three.js + src/art — procedural stone, ground, fog, grain.
 *
 * Generated PNGs are produced with a flat chroma-key background; turning them
 * into sprites is tools/matte.mjs, which keys the backdrop out, grades the
 * subject onto the StS2 value ladder and draws its contour. This file only
 * generates and delegates — there is one matte implementation, not two.
 *
 * Usage:
 *   node tools/assets.mjs plan              # list what's in the manifest, what's missing
 *   node tools/assets.mjs build [name...]   # generate + matte, default: everything missing
 *   node tools/assets.mjs matte <png>       # matte one already-generated file
 *   node tools/assets.mjs audit             # report alpha coverage / edge quality per asset
 */
import { spawn } from 'node:child_process';
import { mkdirSync, existsSync, readdirSync, renameSync, rmSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = resolve(process.argv[1], '../..');
const OUT_DIR = join(ROOT, 'assets/generated');
const RAW_DIR = join(ROOT, 'assets/raw');

/* ------------------------------------------------------------------ *
 * The asset manifest. This is the single source of truth for art.
 *
 * `key` is the filename stem used everywhere in the game.
 * `subject` is the thing being painted.
 * `bg` is the chroma key — the flat background the model paints.
 * `pad` is how much empty margin to expect around the subject; used to
 * auto-detect the matte bounds.
 * ------------------------------------------------------------------ */
export const ASSETS = [
  // ---- towers: painted sprites that read as built structures in-world ----
  { key: 'tower-warden',   subject: 'a squat stone watchtower with a crenellated top and a hooded archer inside, mossy grey granite blocks', bg: '#3a7bd5', size: '1024*1024' },
  { key: 'tower-pyro',     subject: 'a squat stone watchtower with a brazier of white-hot fire on top, blackened volcanic stone',                     bg: '#3a7bd5', size: '1024*1024' },
  { key: 'tower-frost',    subject: 'a squat stone watchtower sheathed in blue ice, frost crystals growing on it',                              bg: '#3a7bd5', size: '1024*1024' },
  { key: 'tower-tesla',    subject: 'a squat stone watchtower with a copper coil and arcing violet electricity',                               bg: '#3a7bd5', size: '1024*1024' },
  { key: 'tower-mortar',   subject: 'a squat stone watchtower with a mounted bombard cannon',                                            bg: '#3a7bd5', size: '1024*1024' },
  { key: 'tower-poison',   subject: 'a squat stone watchtower overgrown with thorny vines dripping green ichor',                              bg: '#3a7bd5', size: '1024*1024' },

  // ---- enemies: these also get an enemy.png for the intent/HP bar ----
  { key: 'enemy-grunt',    subject: 'a hunched skeletal husk soldier in rusted plate armour, three-quarter view, full body',                   bg: '#3a7bd5', size: '1024*1024' },
  { key: 'enemy-runner',   subject: 'a lean, fast, hunched wraith-thing with elongated limbs and tattered wrappings',                         bg: '#3a7bd5', size: '1024*1024' },
  { key: 'enemy-brute',    subject: 'a massive bloated ogre brute wrapped in chains, small head, huge shoulders',                             bg: '#3a7bd5', size: '1024*1024' },
  { key: 'enemy-bomber',   subject: 'a bloated plague-rat creature with a swollen distended belly',                                            bg: '#3a7bd5', size: '1024*1024' },
  { key: 'enemy-shield',   subject: 'a heavily armoured knight holding a massive tower shield, only a slit visor visible',                      bg: '#3a7bd5', size: '1024*1024' },
  { key: 'enemy-boss',     subject: 'a colossal demonic cathedral-thing, horned skull head, four arms of bone and iron, wings of black stone',    bg: '#3a7bd5', size: '1024*2048' },

  // ---- cards: full card faces for the 12 starter cards ----
  { key: 'card-strike',    subject: 'a card illustration, a single jagged sword cleaving downward through darkness',                              bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-defend',    subject: 'a card illustration, a round tower shield braced against an impact',                                    bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-bolt',      subject: 'a card illustration, a lance of violet lightning striking a stone spire',                                 bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-fireball',  subject: 'a card illustration, a fireball streaking through dark air with ember trails',                             bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-frost',     subject: 'a card illustration, a jagged shard of blue ice exploding outward',                                     bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-siphon',    subject: 'a card illustration, green necrotic energy draining from a cracked urn',                                 bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-bomb',      subject: 'a card illustration, a black iron bomb with a lit fuse',                                                bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-buff',      subject: 'a card illustration, a horned war-banner unfurling with golden light',                                  bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-slow',      subject: 'a card illustration, thick green vines coiling to ensnare a leg',                                        bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-drain',     subject: 'a card illustration, a cracked chalice leaking dark liquid',                                             bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-tower',     subject: 'a card illustration, a small stone turret rising from rubble',                                          bg: '#3a7bd5', size: '1024*1536' },
  { key: 'card-reinforce', subject: 'a card illustration, a hammer striking an anvil in a shower of sparks',                                   bg: '#3a7bd5', size: '1024*1536' },

  // ---- relics: icons for the starting relics ----
  { key: 'relic-ember',    subject: 'a relic icon, a cracked stone ember glowing orange',                                                 bg: '#3a7bd5', size: '1024*1024' },
  { key: 'relic-key',      subject: 'a relic icon, an ornate iron key wrapped in chain',                                                  bg: '#3a7bd5', size: '1024*1024' },
];

/** Shared style suffix — keeps every asset in one visual language. */
const STYLE = [
  'hand-painted dark fantasy game art, thick painterly brush strokes, visible canvas texture',
  'gothic horror palette, desaturated cold shadows with warm amber rim light',
  'high contrast, dramatic three-quarter view, strong silhouette, rim lit from upper left',
  'the art style of Slay the Spire 2, painterly illustration, not photorealistic, not 3d render',
].join(', ');

const NEGATIVE = [
  'text, letters, words, watermark, signature, logo, ui, frame, border',
  'photorealistic, 3d render, cgi, plastic, smooth gradient background',
  'blurry, lowres, jpeg artifacts, extra limbs, deformed hands, cropped subject',
].join(', ');

/* ------------------------------------------------------------------ *
 * CLI
 * ------------------------------------------------------------------ */
const cmd = process.argv[2] ?? 'plan';
const args = process.argv.slice(3);

function rawPath(key) { return join(RAW_DIR, `${key}.png`); }
function outPath(key) { return join(OUT_DIR, `${key}.png`); }

/** `bl` and `arkcli` are npm-installed shims. On Windows these are .cmd files,
 *  which Node refuses to spawn without a shell — and a shell needs every
 *  argument that contains spaces to be quoted by hand. Prompts always do. */
function binFor(name) {
  if (process.platform !== 'win32') return { bin: name, quote: (s) => s };
  const cmd = `${name}.cmd`;
  if (!existsSync(cmd) && existsSync(name)) return { bin: name, quote: (s) => s };
  return { bin: cmd, quote: (s) => `"${String(s).replace(/"/g, '\\"')}"` };
}
const BL = binFor('bl');
const ARK = binFor('arkcli');

/** Which image engine to use. `--engine ark|bl` overrides; env ARK/BL. */
const ENGINE = (args.find((a) => a.startsWith('--engine='))?.split('=')[1]
  ?? process.env.TD_ENGINE ?? 'bl');
const ARK_MODEL = process.env.TD_ARK_MODEL ?? 'doubao-seedream-5-0-flash-260915';
const ARK_RATIO = { '1024*1024': '1:1', '1024*1536': '2:3', '1024*2048': '1:2' };

/** Deterministic per-asset seed so regenerating one asset doesn't change others. */
function seedFor(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 100000;
}

async function run(bin, argv) {
  const q = bin.quote;
  const cmdline = [bin.bin, ...argv.map(q)].join(' ');
  const r = spawn(cmdline, { stdio: ['ignore', 'pipe', 'pipe'], shell: true });
  let out = '';
  r.stdout.on('data', (d) => { out += d; });
  r.stderr.on('data', (d) => { out += d; });
  const code = await new Promise((res) => r.on('close', res));
  return { code, out };
}

async function generate(asset) {
  const raw = rawPath(asset.key);
  if (existsSync(raw) && !args.includes('--force')) {
    console.log(`  skip (raw exists) ${asset.key}`);
    return true;
  }
  mkdirSync(RAW_DIR, { recursive: true });
  const prompt = `${asset.subject}, ${STYLE}, flat solid pure ${asset.bg} chroma key background, centered subject with generous empty margin, full subject visible`;
  console.log(`  gen  ${asset.key} (seed ${seedFor(asset.key)}, engine ${ENGINE})`);
  const { code, out } = await run(ENGINE === 'ark' ? ARK : BL, buildArgv(asset, prompt));

  if (code !== 0) {
    // A different engine may be configured; fall back rather than lose the asset.
    const other = ENGINE === 'ark' ? BL : ARK;
    console.log(`  ..   ${asset.key} failed on ${ENGINE}, retrying ${ENGINE === 'ark' ? 'bailian' : 'ark'}`);
    const alt = await run(other, buildArgv(asset, prompt));
    if (alt.code !== 0) { console.error(`  FAIL ${asset.key}\n${alt.out.slice(-900)}`); return false; }
    return collect(asset, alt.out);
  }
  return collect(asset, out);
}

/** argv differs per engine; kept here so both stay in sync with the prompt. */
function buildArgv(asset, prompt) {
  if (ENGINE === 'ark') {
    return [
      'image', 'generate',
      '--prompt', prompt,
      '--model', ARK_MODEL,
      '--ratio', ARK_RATIO[asset.size] ?? '1:1',
      '--n', '1',
      '--no-watermark',
      '--output-dir', RAW_DIR,
    ];
  }
  return [
    'image', 'generate',
    '--prompt', prompt,
    '--negative-prompt', NEGATIVE,
    '--size', asset.size,
    '--seed', String(seedFor(asset.key)),
    '--watermark', 'false',
    '--prompt-extend', 'false',
    '--out-dir', RAW_DIR,
    '--out-prefix', asset.key,
  ];
}

/** Engines disagree about what they name the output; adopt whatever landed. */
function collect(asset, log) {
  const want = rawPath(asset.key);
  if (!existsSync(want)) {
    const produced = readdirSync(RAW_DIR)
      .filter((f) => f.startsWith(asset.key) && !f.includes('.json'))
      .sort();
    if (produced.length) renameTo(join(RAW_DIR, produced[0]), want);
  }
  if (!existsSync(want)) { console.error(`  FAIL ${asset.key}: no output file\n${log.slice(-600)}`); return false; }
  return true;
}

function renameTo(from, to) {
  try { rmSync(to, { force: true }); } catch {}
  try { renameSync(from, to); } catch { writeFileSync(to, readFileSync(from)); }
}

/* ------------------------------------------------------------------ *
 * Matting.
 *
 * There is exactly ONE matte implementation in this project: tools/matte.mjs.
 * This file used to carry a second, worse one inline (an sRGB flood fill with
 * a 1px erode and no despill) and `assets.mjs build` ran it over the graded
 * output of the real matte, silently undoing the value and contour passes.
 * It now shells out instead, so the two can never drift apart again.
 * ------------------------------------------------------------------ */
const MATTE = join(ROOT, 'tools/matte.mjs');

/** Run tools/matte.mjs from the repo root. `extra` goes straight through
 *  (raw png paths, --check, --verbose, ...). Resolves to the exit code, so a
 *  failed quality gate fails the build as well. */
function runMatte(extra = []) {
  return new Promise((res) => {
    const child = spawn(process.execPath, [MATTE, ...extra], { cwd: ROOT, stdio: 'inherit' });
    child.on('close', (code) => res(code ?? 1));
  });
}

/* ------------------------------------------------------------------ *
 * Commands
 * ------------------------------------------------------------------ */
async function cmdBuild() {
  const only = args.filter((a) => !a.startsWith('--'));
  const list = only.length ? ASSETS.filter((a) => only.includes(a.key)) : ASSETS;
  const force = args.includes('--force');
  if (force) list.forEach((a) => { try { rmSync(rawPath(a.key), { force: true }); } catch {} });

  console.log(`\n== generating ${list.length} assets ==`);
  let ok = 0;
  for (const a of list) {
    if (await generate(a)) ok++;
    await sleep(400);   // be polite to the API
  }
  // One matte process for the whole batch: matte.mjs launches its own headless
  // Chrome, which is the expensive part, and the grading pass needs the whole
  // set anyway. Its exit code is the quality gate (see matte.mjs --check).
  console.log(`\n== matting (tools/matte.mjs) ==`);
  const code = await runMatte(list.map((a) => rawPath(a.key)));
  console.log(`\ndone: ${ok}/${list.length} generated, matte exit ${code}\n`);
  return code;
}

async function cmdMatte() {
  const keys = args.filter((a) => !a.startsWith('--'));
  return runMatte(keys.map(rawPath));
}

function cmdPlan() {
  console.log(`\nasset plan — ${ASSETS.length} defined\n`);
  let missing = 0;
  for (const a of ASSETS) {
    const raw = existsSync(rawPath(a.key));
    const out = existsSync(outPath(a.key));
    if (!out) missing++;
    const flag = out ? 'OK  ' : raw ? 'RAW ' : 'MISS';
    const sz = out ? `  ${(statSync(outPath(a.key)).size/1024).toFixed(0)}kb` : '';
    console.log(`  ${flag}  ${a.key.padEnd(18)} ${a.size.padEnd(10)}${sz}`);
  }
  console.log(`\n${ASSETS.length - missing}/${ASSETS.length} ready. run: node tools/assets.mjs build\n`);
}

function cmdAudit() {
  console.log('\nasset audit — quality of the matte\n');
  for (const a of ASSETS) {
    const p = outPath(a.key);
    if (!existsSync(p)) { console.log(`  MISS  ${a.key}`); continue; }
    const kb = (statSync(p).size / 1024).toFixed(0);
    console.log(`  ${a.key.padEnd(18)} ${kb.padStart(5)}kb   (run a matte audit in-browser for pixel stats)`);
  }
}

let code = 0;
if (cmd === 'build') code = await cmdBuild();
else if (cmd === 'plan') cmdPlan();
else if (cmd === 'audit') cmdAudit();
else if (cmd === 'matte') code = await cmdMatte();
else { console.log('usage: assets.mjs plan|build|audit|matte <key>'); code = 2; }

process.exit(code);