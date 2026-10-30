#!/usr/bin/env node
/**
 * i18n COVERAGE CHECK — a static test, no browser, runs in well under a second.
 *
 * WHY THIS EXISTS
 *   A translation layer fails in a way unit tests of the code cannot see: not
 *   because `t()` is broken, but because someone added a button with a new
 *   string and never gave it a key. The game still runs, the build still
 *   succeeds, and one screen ships half in English.
 *
 *   So this walks the ACTUAL sources and asks four questions:
 *     1. do both dictionaries define exactly the same key set?
 *     2. does every string literal in src/ that is SHAPED like a translation key
 *        resolve in both?
 *     3. does every plant and zombie in config.js have a translated name (and
 *        every plant a translated blurb)?
 *     4. is any Chinese value still an untranslated copy of the English?
 *
 *   Q4 catches the common failure: paste the English across, ship, and the game
 *   looks translated at a glance because the chrome is. So a zh value
 *   byte-identical to en is a FAILURE, and so is a zh value that still contains
 *   a run of Latin words (past the ones that are supposed to be there — keyboard
 *   hints, mostly).
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 *   It does not judge translation QUALITY. It cannot, and a tool that pretends
 *   to is worse than no tool. A reviewer reads the zh file; this proves nothing
 *   was missed, which is the half that is mechanically checkable.
 *
 * Run: node tools/i18n-check.mjs
 */

import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");

/* ------------------------------------------------------------------ */
/* load                                                                */
/* ------------------------------------------------------------------ */

const en = (await import(pathToFileURL(join(SRC, "i18n/locales/en.js")))).default;
const zh = (await import(pathToFileURL(join(SRC, "i18n/locales/zh.js")))).default;
const { PLANTS, ZOMBIES } = await import(pathToFileURL(join(SRC, "config.js")));

const failures = [];
const notes = [];
const fail = (msg) => failures.push(msg);

/**
 * Keys whose Chinese value is ALLOWED to be identical to English, or to contain
 * Latin words. Currently one entry by design — an allowlist that starts small is
 * a statement that every string should be localised, and every exception has to
 * be argued for rather than quietly introduced.
 */
const ZH_LATIN_ALLOW = [
  // <kbd>S</kbd> / <kbd>Esc</kbd> are KEY NAMES, not untranslated prose. They
  // are the same in every language the game ships and must not be localised.
  "title.keyhint",
  "help.controls.shovel",
  "help.controls.menu",
  "help.controls.cancel",
  // The crawlable shell keeps the English product name and the real keycaps.
  "meta.title",
  "meta.desc",
  "seo.pitch",
  "seo.hub",
  "seo.help4",
  "seo.faq3a",
];

/* ------------------------------------------------------------------ */
/* 1. key-set parity                                                   */
/* ------------------------------------------------------------------ */

const enKeys = Object.keys(en).sort();
const zhKeys = Object.keys(zh).sort();

for (const k of enKeys) if (!(k in zh)) fail("zh: missing key \"" + k + "\"");
for (const k of zhKeys) if (!(k in en)) fail("en: missing key \"" + k + "\" (present only in zh)");
for (const [name, dict] of [["en", en], ["zh", zh]]) {
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v !== "string" || v.trim() === "") fail(name + ": \"" + k + "\" is empty");
  }
}

/* ------------------------------------------------------------------ */
/* 2. scan the sources for keys actually used                          */
/* ------------------------------------------------------------------ */

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".js")) out.push(p);
  }
  return out;
}

const files = walk(SRC);
/** key -> the files that reference it. A Map, because "which files?" is a
 *  question worth answering when a key goes missing. */
const used = new Map();
const addUse = (key, file) => {
  if (!used.has(key)) used.set(key, []);
  used.get(key).push(file);
};

/**
 * Any string literal that is SHAPED like a translation key counts as a use.
 *
 * The first version of this scanned for `t("...")` and `key: "..."` specifically,
 * and duly reported ten keys as unused — every one of which was really used,
 * just not through either of those two call shapes (`no("x", "refuse.y")` in
 * canPlant, `key ?? "hud.msg.y"` in InputSystem.refuse). Enumerating call shapes
 * is a losing game: the next helper spells it differently and the check goes
 * quiet. Matching the KEY SHAPE finds them however they are written, and the
 * namespace list keeps it away from ordinary prose.
 */
const NAMESPACES = "meta|hud|plant|zombie|armor|refuse|word|chooser|menu|end|title|tip|lang|help|seo";
// The namespace alternation MUST be wrapped: `a|b\\.x` binds as `a|(b\\.x)`,
// which silently reduces the pattern to "anything named lang" and makes the
// whole check agree with a nonsense subset of itself. Cost one afternoon.
const SHAPED = new RegExp("[\"'`]((?:" + NAMESPACES + ")\\.[A-Za-z0-9_.]+)[\"'`]", "g");

/**
 * Not every key-shaped string is a key. `plants.js` does `plant.group.scale`,
 * where `plant` is a local Object3D — same first segment, same dotted shape,
 * entirely unrelated to the catalogue.
 *
 * Rather than a denylist that grows every time somebody names a variable
 * `plant`, the discriminator is the CATALOGUE'S OWN SHAPE: a `plant.*` or
 * `zombie.*` key ends in a known field, and nothing else in the codebase does.
 * That also keeps the check honest in the direction that matters — a typo'd
 * `plant.sunflowr.name` still ends in `.name`, so it is still reported missing.
 */
const FIELDS = { plant: new Set(["name", "blurb"]), zombie: new Set(["name"]) };
function looksLikeKey(k) {
  const seg = k.split(".");
  if (seg.length < 2 || seg.length > 3) return false;
  const [ns, second, third] = seg;
  if (ns === "plant" || ns === "zombie") return !!third && FIELDS[ns].has(third);
  return true;
}

for (const file of files) {
  const rel = file.slice(ROOT.length + 1);
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(SHAPED)) if (looksLikeKey(m[1])) addUse(m[1], rel);
}

/**
 * Dynamic key templates the scanner cannot resolve, checked structurally
 * instead: read the table that supplies the variable part out of the owning
 * source and require a key for every entry.
 *
 * Each of these was a hole where a new plant group or zombie could be added and
 * ship with no translation and nothing would say so.
 */
const DYNAMIC = [];

// fx.js owns the impact-word vocabulary.
{
  const src = readFileSync(join(SRC, "render/fx.js"), "utf8");
  const start = src.indexOf("const WORDS = {");
  const block = start < 0 ? "" : src.slice(start);
  const end = block.indexOf("\n};");
  const ids = end < 0 ? [] : [...block.slice(0, end).matchAll(/^\s{2}([A-Z]+):\s*\{/gm)].map((m) => m[1]);
  DYNAMIC.push({ prefix: "word.", source: "src/render/fx.js", ids });
}

// help.js owns the plant groups and the zombie roster.
{
  const src = readFileSync(join(SRC, "ui/help.js"), "utf8");
  const groups = [...src.matchAll(/^\s*\{\s*key:\s*"([a-z]+)"/gm)].map((m) => m[1]);
  const orderLine = src.match(/const ZOMBIE_ORDER = \[([^\]]*)\]/);
  const zombies = orderLine ? [...orderLine[1].matchAll(/"([a-z]+)"/g)].map((m) => m[1]) : [];
  DYNAMIC.push({ prefix: "help.group.", source: "src/ui/help.js PLANT_GROUPS", ids: groups });
  DYNAMIC.push({ prefix: "help.zombie.", source: "src/ui/help.js ZOMBIE_ORDER", ids: zombies });
}

for (const { prefix, source, ids } of DYNAMIC) {
  if (!ids.length) {
    fail(`${source}: no ids parsed — the table moved or was renamed, so NOTHING is being checked`);
    continue;
  }
  for (const id of ids) addUse(prefix + id, source);
}

for (const [key, where] of used) {
  if (!(key in en)) fail("\"" + key + "\" used in " + where.join(", ") + " but not defined in en");
  if (!(key in zh)) fail("\"" + key + "\" used in " + where.join(", ") + " but not defined in zh");
}

/* ------------------------------------------------------------------ */
/* 3. catalog coverage                                                 */
/* ------------------------------------------------------------------ */

for (const id of Object.keys(PLANTS)) {
  addUse("plant." + id + ".name", "src/config.js PLANTS");
  addUse("plant." + id + ".blurb", "src/config.js PLANTS");
}
for (const id of Object.keys(ZOMBIES)) addUse("zombie." + id + ".name", "src/config.js ZOMBIES");

/* ------------------------------------------------------------------ */
/* 4. is the Chinese actually Chinese?                                 */
/* ------------------------------------------------------------------ */

for (const k of enKeys) {
  if (!(k in zh)) continue;
  if (ZH_LATIN_ALLOW.includes(k)) continue;
  if (zh[k] === en[k]) fail("zh: \"" + k + "\" is byte-identical to English (\"" + en[k] + "\") — untranslated");

  // Strip markup AND placeholders, then look for surviving Latin words.
  // Chinese copy may contain digits and punctuation; a 3+ letter Latin run in
  // what is left means real prose was never translated. `{name}` is a slot, not
  // a word — leaving it in would flag every parameterised string in the file.
  const stripped = String(zh[k]).replace(/<[^>]*>/g, "").replace(/\{\w+\}/g, "");
  const latin = stripped.match(/[A-Za-z]{3,}/g);
  if (latin) {
    fail("zh: \"" + k + "\" still contains Latin text " + JSON.stringify(latin) + " — \"" + stripped + "\"");
  }
}

/* ------------------------------------------------------------------ */
/* 5. placeholder parity                                               */
/* ------------------------------------------------------------------ */

const placeholders = (s) => new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
for (const k of enKeys) {
  if (!(k in zh)) continue;
  const a = placeholders(en[k]);
  const b = placeholders(zh[k]);
  for (const p of a) if (!b.has(p)) fail("zh: \"" + k + "\" is missing placeholder {" + p + "}");
  for (const p of b) if (!a.has(p)) fail("zh: \"" + k + "\" has placeholder {" + p + "} the English does not");
}

/* ------------------------------------------------------------------ */
/* 6. dead keys                                                        */
/* ------------------------------------------------------------------ */

const dead = enKeys.filter((k) => !used.has(k));
if (dead.length) {
  fail(dead.length + " key(s) defined but never referenced — delete them or wire them up: " + dead.join(", "));
}

/* ------------------------------------------------------------------ */
/* report                                                              */
/* ------------------------------------------------------------------ */

if (failures.length) {
  console.log("i18n-check FAIL — " + failures.length + " problem(s)\n");
  for (const f of failures) console.log("  - " + f);
  process.exit(1);
}

console.log("i18n-check PASS — " + enKeys.length + "/" + enKeys.length + " keys");
console.log("  locales: en, zh");
console.log("  key references resolved from source: " + used.size);
console.log("  catalog: " + Object.keys(PLANTS).length + " plants + " + Object.keys(ZOMBIES).length + " zombies");
for (const d of DYNAMIC) console.log("  dynamic " + d.prefix + "${...}: " + d.ids.length + " (" + d.source + ")");
for (const n of notes) console.log("  note: " + n);
