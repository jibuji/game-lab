#!/usr/bin/env node
/**
 * i18n COVERAGE CHECK - static, no browser, runs in well under a second.
 *
 * What it asks:
 *   1. do en/zh define exactly the same key set, all non-empty?
 *   2. is every zh value actually translated (never byte-identical to en,
 *      no surviving 3+ letter Latin run after stripping markup/placeholders)?
 *   3. do {placeholders} match on both sides?
 *   4. is any user-visible Chinese left UNWIRED in src/ or index.template.html
 *      (comments stripped; allowlist for argued exceptions)?
 *   5. dead keys: defined but never referenced from src or template.
 *
 * It does not judge translation QUALITY - that needs a human reading zh.js.
 * This proves nothing was MISSED, which is the mechanically checkable half.
 *
 * Run: node tools/i18n-check.mjs   (npm run i18n)
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const TEMPLATE = join(ROOT, 'index.template.html');

// package.json says "type": "commonjs", so a plain import() of a .js ESM file
// would be misparsed. The dictionaries are self-contained: read the text and
// import it through a data URL instead. No build-step coupling.
const loadDict = async (p) =>
  (await import('data:text/javascript;base64,' + Buffer.from(readFileSync(p, 'utf8')).toString('base64'))).default;

const en = await loadDict(join(SRC, 'i18n/locales/en.js'));
const zh = await loadDict(join(SRC, 'i18n/locales/zh.js'));

const failures = [];
const fail = (m) => failures.push(m);

/**
 * zh values ALLOWED to contain Latin words: brand names, proper technical
 * nouns, and the road-sign English subtitle (foreign signs ship bilingual).
 * Every entry must be argued for; the list starting small is the point.
 */
const LATIN_ALLOW = new Set([
  'meta.title', // 鹈鹕骑单车 · Pelican on a Bike - site brand, never localised away
  'meta.desc', // names the tech-stack chips (Gerstner, IK)
  'fallback.msg', // "WebGL", "Chrome / Edge / Safari" are product names
  'hud.brandSub', // "Pelican on a Bike · 实时 3D" keeps the English brand
  'intro.repo', // "GitHub" is a product name
  'intro.hub', // "game-lab" is the site brand in the hub back-link
  'intro.chip.scarf', // "Verlet" is the algorithm's name
  'intro.chip.wave', // "Gerstner" is the model's name
  'hud.tool.src', // "GitHub"
  'hud.tool.author', // the @handle is the handle
  'sign.fishSub', // the blue sign's English subtitle, like real CN road signs
  'hud.lang', // the language button self-describes bilingually: 切换语言 / Language
]);

/* ------------------------------------------------------------------ */
/* 1. key-set parity + non-empty                                       */
/* ------------------------------------------------------------------ */

const enKeys = Object.keys(en).sort();
const zhKeys = Object.keys(zh).sort();
for (const k of enKeys) if (!(k in zh)) fail(`zh: missing key "${k}"`);
for (const k of zhKeys) if (!(k in en)) fail(`en: missing key "${k}" (present only in zh)`);
for (const [name, dict] of [['en', en], ['zh', zh]]) {
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v !== 'string' || v.trim() === '') fail(`${name}: "${k}" is empty`);
  }
}

/* ------------------------------------------------------------------ */
/* 2/3. is the Chinese actually Chinese + placeholder parity           */
/* ------------------------------------------------------------------ */

const placeholders = (s) => new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
for (const k of enKeys) {
  if (!(k in zh)) continue;
  if (zh[k] === en[k]) fail(`zh: "${k}" is byte-identical to English ("${en[k]}") - untranslated`);
  if (!LATIN_ALLOW.has(k)) {
    // strip tags and placeholders first: <kbd>W</kbd> is a KEY NAME, {name} is a slot
    const stripped = String(zh[k]).replace(/<[^>]*>/g, '').replace(/\{\w+\}/g, '');
    const latin = stripped.match(/[A-Za-z]{3,}/g);
    if (latin) fail(`zh: "${k}" still contains Latin text ${JSON.stringify(latin)} - "${stripped}"`);
  }
  for (const p of placeholders(en[k])) if (!placeholders(zh[k]).has(p)) fail(`zh: "${k}" is missing placeholder {${p}}`);
  for (const p of placeholders(zh[k])) if (!placeholders(en[k]).has(p)) fail(`zh: "${k}" has placeholder {${p}} the English does not`);
}

/* ------------------------------------------------------------------ */
/* 4. residual unwired Chinese in sources                              */
/* ------------------------------------------------------------------ */

const CJK = /[\u{4e00}-\u{9fff}]/u;

// remove /* */ blocks and // line comments (a ":" before // spares "http://")
function stripJsComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'locales') continue; // zh.js IS the Chinese dictionary
      walk(p, out);
    } else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

/**
 * Argued exceptions to "no Chinese left behind". index.template.html keeps
 * Chinese as the pre-boot default INSIDE data-i18n elements (applyDom rewrites
 * them before first paint), so a template line counts as wired when it carries
 * a data-i18n attribute. The SEO block (title / description / og:*) is the
 * crawler-facing Chinese default; title+description are swapped at runtime by
 * applyDocumentLang, og:* stays zh-first by design.
 */
const ALLOW = [
  { file: 'index.template.html', has: '<title>' },
  { file: 'index.template.html', has: 'name="description"' },
  { file: 'index.template.html', has: 'og:' },
  { file: 'index.template.html', has: 'twitter:' },
  { file: 'index.template.html', has: 'rel="canonical"' },
];

function checkResidual(file, source, { isTemplate = false } = {}) {
  let src = stripJsComments(source);
  if (isTemplate) {
    src = src
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<style>[\s\S]*?<\/style>/g, '')
      .replace(/<script>[\s\S]*?<\/script>/g, '');
  }
  const rel = relative(ROOT, file).replaceAll('\\', '/');
  src.split('\n').forEach((line, i) => {
    if (!CJK.test(line)) return;
    if (isTemplate && line.includes('data-i18n')) return; // wired; static zh default
    if (ALLOW.some((a) => a.file === rel && line.includes(a.has))) return;
    fail(`${rel}:${i + 1}: unwired Chinese - "${line.trim().slice(0, 80)}"`);
  });
}

for (const file of walk(SRC)) checkResidual(file, readFileSync(file, 'utf8'));
checkResidual(TEMPLATE, readFileSync(TEMPLATE, 'utf8'), { isTemplate: true });

/* ------------------------------------------------------------------ */
/* 5. dead keys / typo'd references                                    */
/* ------------------------------------------------------------------ */

// collect key-shaped quoted strings from src (i18n module itself excluded -
// the dictionaries would otherwise match every key) and the template
const used = new Set();
const addRef = (k) => used.add(k);
const DOTTED = /["'`]([a-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+)["'`]/g;

for (const file of walk(SRC)) {
  const src = stripJsComments(readFileSync(file, 'utf8'));
  for (const m of src.matchAll(DOTTED)) addRef(m[1]);
}
{
  const tpl = readFileSync(TEMPLATE, 'utf8');
  for (const m of tpl.matchAll(/data-i18n(?:-html|-title|-aria)?="([^"]+)"/g)) addRef(m[1]);
}
function srcBlock(src, startMarker, endMarker) {
  if (!startMarker) return '';
  const i = src.indexOf(startMarker);
  return i < 0 ? '' : src.slice(i, src.indexOf(endMarker, i));
}

// dynamic: achievement ids from main.js's ACH table
{
  const src = stripJsComments(readFileSync(join(SRC, 'main.js'), 'utf8'));
  const block = srcBlock(src, 'const ACH = {', '\n};');
  for (const m of block.matchAll(/^\s{2}(\w+): \['/gm)) {
    addRef(`ach.${m[1]}`);
    addRef(`ach.${m[1]}.sub`);
  }
  // dynamic: camera ids from the CAMS table
  const cams = srcBlock(src, 'const CAMS = [', '\n];');
  for (const m of cams.matchAll(/id: '(\w+)'/g)) addRef(`hud.cam.${m[1]}`);
  // dynamic: quality tiers from the QUALITY table (fps badge + GUI dropdown)
  const q = srcBlock(src, 'const QUALITY = {', '\n};');
  for (const m of q.matchAll(/^\s{2}(\w+): \{/gm)) addRef(`fps.q.${m[1]}`);
}

const dead = enKeys.filter((k) => !used.has(k));
for (const k of dead) fail(`"${k}" defined but never referenced - delete it or wire it up`);

/* ------------------------------------------------------------------ */
/* report                                                              */
/* ------------------------------------------------------------------ */

if (failures.length) {
  console.log(`i18n-check FAIL - ${failures.length} problem(s)\n`);
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}

console.log(`i18n-check PASS - ${enKeys.length}/${enKeys.length} keys (en, zh)`);
console.log(`  residual-Chinese scan: src/*.js + index.template.html clean (${ALLOW.length} allowlisted SEO defaults)`);
console.log(`  key references resolved: ${used.size}`);
