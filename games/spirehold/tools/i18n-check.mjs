#!/usr/bin/env node
/**
 * i18n COVERAGE CHECK — a static test, no browser, no TS runtime.
 *
 * WHY THIS EXISTS
 *   A translation layer fails in a way code unit tests cannot see: the game
 *   still runs, the build still succeeds, and one screen ships half in
 *   English. So this walks the dictionaries and the ACTUAL sources and asks:
 *
 *     1. do both dictionaries parse, without duplicate keys?
 *     2. do both dictionaries define exactly the same key set?
 *     3. is any zh value still an untranslated copy of the English — or not
 *        Chinese at all?
 *     4. do zh and en agree on placeholders ({n}, {name}, ...)?
 *     5. does every card / tower / enemy / relic id in the content rosters
 *        have its keys in both dictionaries?
 *     6. is every literal key-shaped string in src/ resolvable in both?
 *     7. is any key defined but never referenced?
 *
 *   The dictionaries are TypeScript, and this script deliberately does not
 *   pull a TS runtime in to load them: each entry is written one pair per
 *   line, single-quoted unless the text itself carries an apostrophe, and the
 *   parser below holds that shape. A dictionary line that stops matching is a
 *   failure, not a silent skip.
 *
 * Run: node tools/i18n-check.mjs   (npm run i18n)
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');

const failures = [];
const fail = (msg) => failures.push(msg);
const rel = (p) => p.slice(ROOT.length + 1);

/* ------------------------------------------------------------------ *
 * dictionary loading, by line shape
 * ------------------------------------------------------------------ */

const PAIR = /^ {2}(["'])([A-Za-z0-9_.+-]+)\1: (["'])(.*?)\3,\s*$/;

function readDict(file) {
  const out = {};
  const lines = readFileSync(file, 'utf8').split('\n');
  for (const [i, raw] of lines.entries()) {
    const l = raw.replace(/\t/g, '  ');
    const trimmed = l.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
    // A top-level pair line that does not match means the dictionary moved,
    // or a value carries its own quote character. Loud, never silent.
    if (/^ {2}[^ {}]/.test(l) && trimmed.endsWith(',') && !PAIR.test(l)) {
      fail(`${rel(file)}:${i + 1}: not parseable as a "key: value," pair — the checker's line shape broke`);
    }
    const m = l.match(PAIR);
    if (!m) continue;
    if (m[2] in out) fail(`${rel(file)}:${i + 1}: duplicate key "${m[2]}"`);
    out[m[2]] = m[4];
  }
  return out;
}

const en = readDict(join(SRC, 'i18n/locales/en.ts'));
const zh = readDict(join(SRC, 'i18n/locales/zh.ts'));

/* ------------------------------------------------------------------ *
 * 1+2. key-set parity
 * ------------------------------------------------------------------ */

const enKeys = Object.keys(en).sort();
const zhKeys = Object.keys(zh).sort();

for (const k of enKeys) if (!(k in zh)) fail(`zh: missing key "${k}"`);
for (const k of zhKeys) if (!(k in en)) fail(`en: missing key "${k}" (present only in zh)`);

/* ------------------------------------------------------------------ *
 * 3. is the Chinese actually Chinese, and never a copy of the English?
 * ------------------------------------------------------------------ */

/**
 * Keys whose Chinese value is ALLOWED to contain no CJK character. Empty by
 * design: an allowlist that starts empty is a statement that every string
 * should be localised, and every exception has to be argued for rather than
 * quietly introduced.
 */
const ZH_NON_CJK_ALLOW = [];

const HAS_CJK = /[\u4e00-\u9fff]/;

for (const k of enKeys) {
  if (!(k in zh)) continue;
  if (en[k] === zh[k]) fail(`zh: "${k}" is an untranslated copy of the English`);
  if (!HAS_CJK.test(zh[k]) && !ZH_NON_CJK_ALLOW.includes(k)) {
    fail(`zh: "${k}" contains no Chinese characters`);
  }
}

/* ------------------------------------------------------------------ *
 * 4. placeholder parity
 * ------------------------------------------------------------------ */

const placeholders = (s) => new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
for (const k of enKeys) {
  if (!(k in zh)) continue;
  const a = placeholders(en[k]);
  const b = placeholders(zh[k]);
  for (const p of a) if (!b.has(p)) fail(`zh: "${k}" is missing placeholder {${p}}`);
  for (const p of b) if (!a.has(p)) fail(`zh: "${k}" has placeholder {${p}} the English does not`);
}

/* ------------------------------------------------------------------ *
 * 5. catalog coverage — every content id must have its keys
 * ------------------------------------------------------------------ */

/**
 * Ids are extracted from the rosters themselves, so a new card that ships
 * without translations fails here rather than silently rendering fallback
 * English forever.
 *
 * Section slicing keeps the nested ids OUT: boss phases and status effects
 * also carry `id:`, but only spec-level entries (fixed indentation inside
 * each roster section) are the catalogue.
 */
function section(text, from, to) {
  const a = text.indexOf(from);
  if (a < 0) return null;
  const b = text.indexOf(to, a);
  if (b < 0) return null;
  return text.slice(a, b);
}

function idsIn(text, re) {
  return [...text.matchAll(re)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i);
}

const cardsSrc = readFileSync(join(SRC, 'game/cards.ts'), 'utf8');
const contentSrc = readFileSync(join(SRC, 'game/content.ts'), 'utf8');

const catalog = []; // [key, source]
const addKeys = (prefix, id, fields, source) => {
  for (const f of fields) catalog.push([`${prefix}.${id}.${f}`, source]);
};

const enemies = section(contentSrc, 'export const ENEMIES', 'export const ENEMY_MAP');
const towers = section(contentSrc, 'export const TOWERS', 'export const TOWER_MAP');
const relics = section(contentSrc, 'export const RELICS', 'export const RELIC_MAP');
if (!enemies || !towers || !relics) {
  fail('content.ts: roster sections not found — the file moved or was renamed, so NOTHING is being checked');
} else {
  for (const id of idsIn(enemies, /^ {4}id: '([^']+)',/gm)) addKeys('enemy', id, ['name'], 'content.ts ENEMIES');
  for (const id of idsIn(towers, /^ {4}id: '([^']+)',/gm)) {
    addKeys('tower', id, ['name', 'desc', 'u1.name', 'u1.desc', 'u2.name', 'u2.desc'], 'content.ts TOWERS');
  }
  for (const id of idsIn(relics, /^ {4}id: '([^']+)',/gm)) addKeys('relic', id, ['name', 'text', 'flavor'], 'content.ts RELICS');
}
for (const id of idsIn(cardsSrc, /^ {2}id: '([^']+)',/gm)) addKeys('card', id, ['name', 'text', 'flavor'], 'cards.ts CARDS');

if (!catalog.length) {
  fail('catalog: no ids parsed from cards.ts / content.ts — nothing is being checked');
}
for (const [key] of catalog) {
  if (!(key in en)) fail(`en: missing catalog key "${key}"`);
  if (!(key in zh)) fail(`zh: missing catalog key "${key}"`);
}

/* ------------------------------------------------------------------ *
 * 6. literal usage in sources
 * ------------------------------------------------------------------ */

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (p.includes('locales')) continue; // the dictionaries are the subject, not callers
      walk(p, out);
    } else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** Any string literal SHAPED like a translation key counts as a use, however
    it is written — the next helper spells it differently and the check must
    not go quiet. Dynamic keys (`card.${id}.name`) are covered by the catalog
    pass above. */
// `seo` is the crawlable content card in index.html (src/ui/seo-card.ts rewrites
// those nodes); its keys are quoted as literals there, so the namespace must be
// listed for the references to resolve and the keys not to read as dead.
const NAMESPACES = 'meta|hud|cardtype|card|tower|enemy|relic|lang|seo|summary|reward';
// Wrapped: `a|b\.x` binds as `a|(b\.x)`, which silently reduces the pattern
// to "anything named lang". Cost one afternoon somewhere, once.
const SHAPED = new RegExp(`["']((?:${NAMESPACES})\\.[A-Za-z0-9_.+-]+)["']`, 'g');

const used = new Map(); // key -> files
const addUse = (key, file) => {
  if (!used.has(key)) used.set(key, []);
  if (!used.get(key).includes(file)) used.get(key).push(file);
};

for (const file of walk(SRC)) {
  const r = rel(file);
  for (const m of readFileSync(file, 'utf8').matchAll(SHAPED)) addUse(m[1], r);
}

for (const [key, where] of used) {
  if (!(key in en)) fail(`"${key}" used in ${where.join(', ')} but not defined in en`);
  if (!(key in zh)) fail(`"${key}" used in ${where.join(', ')} but not defined in zh`);
}

/* ------------------------------------------------------------------ *
 * 7. dead keys
 * ------------------------------------------------------------------ */

const literalKeys = new Set(used.keys());
const catalogKeys = new Set(catalog.map(([k]) => k));
const dead = enKeys.filter((k) => !literalKeys.has(k) && !catalogKeys.has(k));
for (const k of dead) fail(`"${k}" is defined but never referenced — delete it or wire it up`);

/* ------------------------------------------------------------------ *
 * report
 * ------------------------------------------------------------------ */

if (failures.length) {
  console.log(`i18n-check FAIL — ${failures.length} problem(s)\n`);
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}

console.log(`i18n-check PASS — ${enKeys.length}/${enKeys.length} keys, en/zh in sync`);
console.log('  locales: en, zh (storage key "gl.locale")');
console.log(`  literal key references resolved from src: ${used.size}`);
console.log(`  catalog: ${enKeys.filter((k) => catalogKeys.has(k)).length} keys derived from ` +
  `${idsIn(cardsSrc, /^ {2}id: '([^']+)',/gm).length} cards + content rosters`);
for (const k of ZH_NON_CJK_ALLOW) console.log(`  note: "${k}" is allowlisted as non-CJK`);
