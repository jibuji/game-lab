#!/usr/bin/env node
/**
 * i18n COVERAGE CHECK — static, no browser, well under a second.
 *
 * Adapted from zombie-attack's tools/i18n-check.mjs to bounce-hero's layout
 * (dictionaries in src/i18n/locales, consumers in src/ AND ../../scripts/).
 *
 * Asks five questions:
 *   1. do en.js and zh.js define exactly the same key set, all non-empty strings?
 *   2. is any zh value still an untranslated copy of the English, or does it hide
 *      a run of un-translated Latin prose?
 *   3. do the en/zh placeholders ({name}) match one-for-one?
 *   4. does every level in scripts/lib/data/levels.yml and every skill card in
 *      scripts/lib/cards.js have name (and desc) keys in BOTH dictionaries?
 *   5. is any user-visible Chinese still wired inline in the sources, outside
 *      the allowlist below?
 *
 * Run: npm run i18n   (from local/)
 */

import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url)); // local/tools
const LOCAL = dirname(HERE); // local/
const GAME = dirname(LOCAL); // games/bounce-hero
const SRC = join(LOCAL, "src");

const en = (await import(pathToFileURL(join(SRC, "i18n/locales/en.js")))).default;
const zh = (await import(pathToFileURL(join(SRC, "i18n/locales/zh.js")))).default;
const { CARDS } = await import(pathToFileURL(join(GAME, "scripts/lib/cards.js")));

const failures = [];
const fail = (msg) => failures.push(msg);

/* key -> where it is referenced. Declared early: the catalog checks below feed it too. */
const used = new Map();
const addUse = (key, where) => {
  if (!used.has(key)) used.set(key, []);
  used.get(key).push(where);
};

/* ------------------------------------------------------------------ */
/* allowlists                                                          */
/* ------------------------------------------------------------------ */

// zh values ALLOWED to hold Latin words — proper nouns and key names, not prose.
const ZH_LATIN_ALLOW = new Set([
  "hud.boss.incoming", // "⚠ BOSS 来袭 ⚠"
  "monster.boss.name", // "魔王 BOSS"
  "pop.boss", // "击败BOSS!"
  "pause.tip", // "点击任意处继续 · P / ESC" — P and ESC are KEY NAMES
]);

// Residual-Chinese scan: (file, substring) pairs that are ALLOWED to stay.
// Comments and the dictionaries themselves are not scanned; everything here is
// a deliberate exception that must be argued for. File paths are relative to
// the game root (games/bounce-hero).
const RESIDUAL_ALLOW = [
  // the 中/EN chips show BOTH language names in every locale — that is the control's design
  { file: "scripts/ui.js", text: "中" },
  // a CSS block comment inside the template literal (P9-r4 note about the lvchip wrapping)
  { file: "scripts/ui.js", text: "第1关" },
  // verdict VALUES compared against scripts/lib/progress.js data (isEditor dev panel), not copy
  { file: "scripts/ui.js", text: "胜" },
  { file: "scripts/ui.js", text: "负" },
  // the bridge's NATIVE table: a locale's own name is written in that locale
  { file: "scripts/lib/i18n.js", text: "中文" },
  // index.html keeps Chinese defaults for no-JS/SEO; applyDocumentLang swaps them at boot
  { file: "local/index.html", text: "弹射小英雄" },
  { file: "local/index.html", text: "返回 game-lab" },
  { file: "local/index.html", text: "游戏界面信息" },
  // the polish board's DATA (isEditor-only dev panel): piece names, notes, verdicts
  { file: "scripts/lib/progress.js", text: null },
  // the debug harness (window.__bh, dev-only, see docs/testing.md)
  { file: "local/src/debug.js", text: null },
];

/* ------------------------------------------------------------------ */
/* 1. key-set parity                                                   */
/* ------------------------------------------------------------------ */

const enKeys = Object.keys(en).sort();
const zhKeys = Object.keys(zh).sort();
for (const k of enKeys) if (!(k in zh)) fail(`zh: missing key "${k}"`);
for (const k of zhKeys) if (!(k in en)) fail(`en: missing key "${k}" (present only in zh)`);
for (const [name, dict] of [["en", en], ["zh", zh]]) {
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v !== "string" || v.trim() === "") fail(`${name}: "${k}" is empty or not a string`);
  }
}

/* ------------------------------------------------------------------ */
/* 2. is the Chinese actually Chinese?                                 */
/* ------------------------------------------------------------------ */

for (const k of enKeys) {
  if (!(k in zh)) continue;
  if (zh[k] === en[k]) fail(`zh: "${k}" is byte-identical to English ("${en[k]}") — untranslated`);
  if (ZH_LATIN_ALLOW.has(k)) continue;
  // strip markup and placeholders, then look for surviving Latin words (3+ letters)
  const stripped = String(zh[k]).replace(/<[^>]*>/g, "").replace(/\{\w+\}/g, "");
  const latin = stripped.match(/[A-Za-z]{3,}/g);
  if (latin) fail(`zh: "${k}" still contains Latin text ${JSON.stringify(latin)} — "${stripped}"`);
}

/* ------------------------------------------------------------------ */
/* 3. placeholder parity                                               */
/* ------------------------------------------------------------------ */

const placeholders = (s) => new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
for (const k of enKeys) {
  if (!(k in zh)) continue;
  const a = placeholders(en[k]);
  const b = placeholders(zh[k]);
  for (const p of a) if (!b.has(p)) fail(`zh: "${k}" is missing placeholder {${p}}`);
  for (const p of b) if (!a.has(p)) fail(`zh: "${k}" has placeholder {${p}} the English does not`);
}

/* ------------------------------------------------------------------ */
/* 4. catalog coverage: levels.yml + cards.js                          */
/* ------------------------------------------------------------------ */

// levels.yml rows are one-line objects: { n: 1, name: 新兵训练, ... } — a plain
// regex reads them without a yaml dependency.
const levelsSrc = readFileSync(join(GAME, "scripts/lib/data/levels.yml"), "utf8");
const levelRows = [...levelsSrc.matchAll(/^\s*-\s*\{\s*n:\s*(\d+),\s*name:\s*([^,]+),/gm)].map((m) => ({ n: m[1], name: m[2].trim() }));
if (!levelRows.length) fail("levels.yml: no rows parsed — the file moved or changed shape, so NOTHING is being checked");
for (const { n, name } of levelRows) {
  const key = `level.${n}.name`;
  addUse(key, "scripts/lib/data/levels.yml"); // dynamic: tr(`level.${n}.name`) in ui.js
  for (const [tag, dict] of [["en", en], ["zh", zh]]) {
    if (dict[key] === undefined) fail(`${tag}: "${key}" missing for levels.yml level ${n} (${name})`);
    else if (tag === "zh" && dict[key] !== name) fail(`zh: "${key}" is "${dict[key]}" but levels.yml says "${name}" — the tables drifted`);
  }
}
for (const id of Object.keys(CARDS)) {
  for (const field of ["name", "desc"]) {
    const key = `card.${id}.${field}`;
    for (const tag of ["en", "zh"]) if (!(key in (tag === "en" ? en : zh))) fail(`${tag}: "${key}" missing for CARDS.${id}`);
  }
}

/* ------------------------------------------------------------------ */
/* 5. dead keys                                                        */
/* ------------------------------------------------------------------ */

// A key counts as USED when its dotted name appears in a string literal anywhere
// in the sources — matching the SHAPE rather than enumerating call sites, the
// same trick zombie-attack's check uses: `tr("hud.pause")`, `t("pop." + mv)`
// (dynamic prefixes handled below), template keys, all of it.
const scanDirs = [SRC, join(GAME, "scripts")];
const SKIP = [/i18n[/\\]locales/, /scripts[/\\]gen[/\\]/, /scripts[/\\]lead[/\\]/, /scripts[/\\]lib[/\\]data[/\\]/, /node_modules/];
function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP.some((r) => r.test(p))) walk(p, out); }
    else if (e.name.endsWith(".js") && !SKIP.some((r) => r.test(p))) out.push(p);
  }
  return out;
}

const NAMESPACES = "meta|hud|help|monster|card|cards|level|levels|pause|revive|over|stat|score|win|board|progress|pop|player|milestone";
const SHAPED = new RegExp(`["'\`]((?:${NAMESPACES})\\.[A-Za-z0-9_.]+)["'\`]`, "g");
for (const dir of scanDirs) {
  for (const file of walk(dir)) {
    const rel = file.slice(GAME.length + 1).replaceAll("\\", "/");
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(SHAPED)) addUse(m[1], rel);
  }
}
// The content card in local/index.html is wired with data-i18n attributes (the
// drift-circuit convention): collect those as uses, or the seo.* keys read as
// dead and the static zh defaults fail the residual scan in section 6.
{
  const html = readFileSync(join(LOCAL, "index.html"), "utf8");
  for (const m of html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)) addUse(m[1], "local/index.html");
}
// dynamic keys the shape-scan cannot see
for (const mv of ["summon", "orbs", "shield"]) addUse("pop." + mv, "scripts/game.js MOVE_NAME");
for (const id of Object.keys(CARDS)) { addUse(`card.${id}.name`, "scripts/ui.js cardName"); addUse(`card.${id}.desc`, "scripts/ui.js cardDesc"); }
// the help panel's monster almanac: colour chip + monster.<id>.name/.desc (table in ui.js)
{
  const uiSrc = readFileSync(join(GAME, "scripts/ui.js"), "utf8");
  const line = uiSrc.split("\n").find((l) => l.startsWith("const MONSTERS ="));
  const ids = line ? [...line.matchAll(/"([a-z]+)"/g)].map((x) => x[1]) : [];
  if (!ids.length) fail("scripts/ui.js: MONSTERS table not parsed — the almanac moved, so monster.* keys are NOT being checked");
  for (const id of ids) { addUse(`monster.${id}.name`, "scripts/ui.js MONSTERS"); addUse(`monster.${id}.desc`, "scripts/ui.js MONSTERS"); }
}

for (const k of enKeys) if (!used.has(k)) fail(`"${k}" is defined but never referenced — delete it or wire it up`);
for (const [k, where] of used) {
  if (!(k in en)) fail(`"${k}" used in ${where.join(", ")} but not defined in en`);
  else if (!(k in zh)) fail(`"${k}" used in ${where.join(", ")} but not defined in zh`);
}

/* ------------------------------------------------------------------ */
/* 6. residual user-visible Chinese in the sources                     */
/* ------------------------------------------------------------------ */

// CJK INSIDE string literals only: comments stay untouched (they are for
// engineers, not players). Walk each line, drop // comment tails, then flag
// quoted runs. Template literals (HTML in ui.js, CSS) are line-inspected too —
// a hit there is exactly the "copy pasted into markup" failure this check
// exists for. Allowlisted (file, substring) pairs from RESIDUAL_ALLOW pass.
const CJK = /[\u4e00-\u9fff]/;
const QUOTED = /"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`/g;
const relOf = (p) => p.slice(GAME.length + 1).replaceAll("\\", "/");
const allowed = (rel, text) => RESIDUAL_ALLOW.some((a) => a.file === rel && (a.text == null || text.includes(a.text)));

for (const dir of scanDirs) {
  for (const file of walk(dir)) {
    const rel = relOf(file);
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return; // whole-line comments
      const codePart = trimmed.includes("//") ? trimmed.slice(0, trimmed.indexOf("//")) : trimmed;
      for (const m of codePart.matchAll(QUOTED)) {
        const text = m[1] ?? m[2] ?? m[3] ?? "";
        if (CJK.test(text) && !allowed(rel, text)) fail(`${rel}:${i + 1}: user-visible Chinese not wired to i18n: ${JSON.stringify(text.trim().slice(0, 60))}`);
      }
    });
  }
}
// index.html: check only text/attribute content, not the <script> bundle refs
{
  const rel = "local/index.html";
  const lines = readFileSync(join(LOCAL, "index.html"), "utf8").split("\n");
  lines.forEach((line, i) => {
    if (/^\s*<\/?(script|style|link)/i.test(line)) return;
    if (line.includes("data-i18n")) return; // wired zh default (drift-circuit's HTML_LINE_ALLOW)
    for (const m of line.matchAll(/>([^<>]*)</g)) {
      if (CJK.test(m[1]) && !allowed(rel, m[1])) fail(`${rel}:${i + 1}: Chinese text not swapped at boot: ${JSON.stringify(m[1].trim().slice(0, 40))}`);
    }
  });
}

/* ------------------------------------------------------------------ */
/* report                                                              */
/* ------------------------------------------------------------------ */

if (failures.length) {
  console.log(`i18n-check FAIL — ${failures.length} problem(s)\n`);
  for (const f of failures) console.log("  - " + f);
  process.exit(1);
}

console.log(`i18n-check PASS — ${enKeys.length}/${enKeys.length} keys, en/zh in lockstep`);
console.log("  locales: en, zh (storage: gl.locale)");
console.log(`  catalog: ${levelRows.length} levels + ${Object.keys(CARDS).length} cards cross-checked against their tables`);
console.log(`  key references resolved from source: ${used.size}`);
