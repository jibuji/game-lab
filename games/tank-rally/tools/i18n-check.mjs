#!/usr/bin/env node
/**
 * i18n COVERAGE CHECK — a static test, no browser, runs in well under a second.
 * Run: npm run i18n
 *
 * A translation layer fails in a way unit tests of the code cannot see: the
 * game runs, the build succeeds, and one screen ships half in English. So this
 * asks four mechanical questions:
 *   1. do en and zh define exactly the same key set?
 *   2. is any zh value still an untranslated copy of its English? (the common
 *      failure: paste the English across, ship)
 *   3. does any zh value still carry a run of 3+ Latin letters past the
 *      allowlist (keyboard names, KM/H — units and keycaps, not prose)?
 *   4. do en and zh agree on {placeholders}? And does every bot callsign in
 *      race.yml, and every item id ui.js deals, have a translated name?
 *
 * It does not judge translation QUALITY. A reviewer reads zh.js; this proves
 * nothing was missed — the half that is mechanically checkable.
 */

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOC = (f) => import(pathToFileURL(join(ROOT, "scripts", "i18n", "locales", f))).then((m) => m.default);

const en = await LOC("en.js");
const zh = await LOC("zh.js");
const failures = [];
const fail = (msg) => failures.push(msg);

/** Keys whose zh value may stay identical to English — keycaps and units only. */
const ZH_SAME_ALLOW = ["speed.kmh"];
/** Keys whose zh value may contain Latin words — keycaps, units, and the locale's English name. */
const ZH_LATIN_ALLOW = ["speed.kmh", "hint.keys", "meta.name"];

const enKeys = Object.keys(en);
const zhKeys = Object.keys(zh);

/* 1. same key set, both directions */
for (const k of enKeys) if (!(k in zh)) fail(`zh: missing key "${k}"`);
for (const k of zhKeys) if (!(k in en)) fail(`zh: extra key "${k}" (not in en)`);

/* 2 + 3. the Chinese is actually Chinese */
for (const k of enKeys) {
  if (!(k in zh)) continue;
  if (ZH_SAME_ALLOW.includes(k)) continue;
  if (zh[k] === en[k]) fail(`zh: "${k}" is byte-identical to English ("${en[k]}") — untranslated`);
  if (ZH_LATIN_ALLOW.includes(k)) continue;
  const stripped = String(zh[k]).replace(/<[^>]*>/g, "").replace(/\{\w+\}/g, "");
  const latin = stripped.match(/[A-Za-z]{3,}/g);
  if (latin) fail(`zh: "${k}" still contains Latin text ${JSON.stringify(latin)} — "${stripped}"`);
}

/* 4a. placeholder parity */
const placeholders = (s) => new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
for (const k of enKeys) {
  if (!(k in zh)) continue;
  for (const p of placeholders(en[k])) if (!placeholders(zh[k]).has(p)) fail(`zh: "${k}" is missing placeholder {${p}}`);
  for (const p of placeholders(zh[k])) if (!placeholders(en[k]).has(p)) fail(`zh: "${k}" has placeholder {${p}} the English does not`);
}

/* 4b. every bot callsign in race.yml has a name in both dictionaries */
const race = readFileSync(join(ROOT, "scripts", "lib", "data", "race.yml"), "utf8");
const racers = [...race.matchAll(/^\s*-\s*\{\s*name:\s*"([^"]+)"/gm)].map((m) => m[1]);
if (!racers.length) fail("race.yml: no racers parsed — the table moved, so names are NOT being checked");
for (const r of racers) {
  const key = `racer.${r.toLowerCase().replace(/[^a-z]/g, "")}.name`;
  if (!(key in en)) fail(`race.yml: bot "${r}" has no en name (${key})`);
  if (!(key in zh)) fail(`race.yml: bot "${r}" has no zh name (${key})`);
}

/* 4c. every item id ui.js deals has name/short/desc in both dictionaries */
const ui = readFileSync(join(ROOT, "scripts/ui.js"), "utf8");
const m = ui.match(/ITEM_KEYS\s*=\s*\[([^\]]*)\]/);
const items = m ? m[1].split(",").map((s) => s.trim().replace(/["']/g, "")).filter(Boolean) : [];
if (!items.length) fail("ui.js: ITEM_KEYS not found — item names are NOT being checked");
for (const id of items)
  for (const f of ["name", "short", "desc"]) {
    if (!(`${"item." + id + "." + f}` in en)) fail(`ui.js: item "${id}" has no en ${f} (item.${id}.${f})`);
    if (!(`${"item." + id + "." + f}` in zh)) fail(`ui.js: item "${id}" has no zh ${f} (item.${id}.${f})`);
  }

/* 4d. every dictionary key that exists must also be USED — dead keys are debt.
   Crude but honest: scan the game's sources for the key as a quoted string. */
const sources = ["scripts/ui.js", "runtime/main.js"].map((f) => readFileSync(join(ROOT, f), "utf8"));
const all = sources.join("\n");
const dead = enKeys.filter((k) => !all.includes(`"${k}"`) && !all.includes(`'${k}'`) && !all.includes(`\`${k}\``));
// keys reached through computed keys (item.<id>.*, racer.*.name, meta.*) are constructed, not quoted
const computed = (k) => /^(item\.\w+\.(name|short|desc)|racer\.\w+\.name)$/.test(k) || k.startsWith("meta.");
const deadReal = dead.filter((k) => !computed(k));
if (deadReal.length) fail(`${deadReal.length} key(s) defined but never referenced: ${deadReal.join(", ")}`);

if (!failures.length) {
  console.log(`i18n: OK — ${enKeys.length} keys, en/zh in step, zh is Chinese, placeholders match, ${racers.length} racers + ${items.length} items covered.`);
  process.exit(0);
}
console.log(`i18n: ${failures.length} problem(s):`);
for (const f of failures) console.log("  " + f);
process.exit(1);
