#!/usr/bin/env node
/**
 * gen-i18n — generate src/i18n/generated-copy.js from src/data JSONs.
 *
 * The generated UI modules carry their zh copy verbatim, but the STRINGS that
 * matter most (hero names, titles, lore, tips, skill/item/monster/summoner
 * text) all come from src/data tables. This tool walks those tables, keys every
 * zh string as copy.<domain>.<id>.<field>, pairs it with the hand-written
 * English from tools/copy-en.json, and emits the pair dictionary the i18n
 * runtime merges into its locales.
 *
 * Regenerate after touching src/data:  node tools/gen-i18n.mjs
 *
 * Failure is loud on purpose: if a data string has no entry in copy-en.json,
 * the generator exits non-zero and lists the missing keys. A new hero or item
 * therefore cannot ship half-translated — the generator refuses, and so does
 * tools/i18n-check.mjs, which re-derives the same keys.
 *
 * The output file is generated — do not hand-edit it.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const GAME = join(HERE, "..");
const read = (p) => JSON.parse(readFileSync(join(GAME, p), "utf8"));

const heroes = read("src/data/heroes.json");
const items = read("src/data/items.json");
const monsters = read("src/data/monsters.json");
const summoners = read("src/data/summoners.json");
const minions = read("src/data/minions.json");
const en = read("tools/copy-en.json");

/** key -> zh, derived from the data tables. */
const pairs = {};

for (const [id, h] of Object.entries(heroes)) {
  pairs[`hero.${id}.name`] = h.name;
  pairs[`hero.${id}.title`] = h.title;
  pairs[`hero.${id}.roleName`] = h.roleName;
  if (h.lore) pairs[`hero.${id}.lore`] = h.lore;
  if (h.tips) pairs[`hero.${id}.tips`] = h.tips;
  if (h.passive?.name) {
    pairs[`hero.${id}.passive.name`] = h.passive.name;
    if (h.passive.brief) pairs[`hero.${id}.passive.brief`] = h.passive.brief;
    if (h.passive.desc) pairs[`hero.${id}.passive.desc`] = h.passive.desc;
  }
  for (const [slot, s] of Object.entries(h.skills ?? {})) {
    pairs[`hero.${id}.skills.${slot}.name`] = s.name;
    if (s.brief) pairs[`hero.${id}.skills.${slot}.brief`] = s.brief;
    if (s.desc) pairs[`hero.${id}.skills.${slot}.desc`] = s.desc;
  }
}

for (const [id, it] of Object.entries(items)) {
  if (it.name) pairs[`item.${id}.name`] = it.name;
  if (it.brief) pairs[`item.${id}.brief`] = it.brief;
  if (it.passive?.name) pairs[`item.${id}.passive.name`] = it.passive.name;
  if (it.passive?.desc) pairs[`item.${id}.passive.desc`] = it.passive.desc;
}

for (const [id, m] of Object.entries(monsters)) {
  if (m.name) pairs[`monster.${id}.name`] = m.name;
  if (m.alias) pairs[`monster.${id}.alias`] = m.alias;
  if (m.reward) pairs[`monster.${id}.reward`] = m.reward;
}

for (const [id, s] of Object.entries(summoners)) {
  if (s.name) pairs[`summoner.${id}.name`] = s.name;
  if (s.brief) pairs[`summoner.${id}.brief`] = s.brief;
  if (s.desc) pairs[`summoner.${id}.desc`] = s.desc;
}

for (const [id, m] of Object.entries(minions)) {
  if (m.name) pairs[`minion.${id}.name`] = m.name;
}

// copy-en.json carries an optional $comment key (and any other $-prefixed
// meta); everything else must map to a derived key, and every derived key must
// have an English value.
const missing = [];
const unknown = [];
for (const key of Object.keys(pairs)) {
  if (typeof en[key] !== "string" || !en[key].trim()) missing.push(key);
}
for (const key of Object.keys(en)) {
  if (key.startsWith("$")) continue;
  if (!(key in pairs)) unknown.push(key);
}
if (missing.length) {
  console.error(`gen-i18n: ${missing.length} data string(s) have no English in tools/copy-en.json:`);
  for (const k of missing) console.error("  - " + k);
  process.exit(1);
}
if (unknown.length) {
  console.error(`gen-i18n: ${unknown.length} key(s) in tools/copy-en.json match nothing in src/data (stale?):`);
  for (const k of unknown) console.error("  - " + k);
  process.exit(1);
}

// zh values must stay unique across the merged dictionary — a duplicate zh
// with two different en values would make the DOM overlay ambiguous.
const seen = new Map();
const dupes = [];
for (const [key, zh] of Object.entries(pairs)) {
  const prev = seen.get(zh);
  if (prev !== undefined && en[prev] !== en[key]) {
    dupes.push(`${zh}: copy.${prev} => "${en[prev]}" vs copy.${key} => "${en[key]}"`);
  } else {
    seen.set(zh, key);
  }
}
if (dupes.length) {
  console.error("gen-i18n: data strings whose duplicates translate differently:");
  for (const d of dupes) console.error("  - " + d);
  process.exit(1);
}

const sorted = Object.keys(pairs).sort();
const zhObj = sorted.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(pairs[k])},`).join("\n");
const enObj = sorted.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(en[k])},`).join("\n");

const out = `// GENERATED FILE — do not hand-edit. Regenerate with: node tools/gen-i18n.mjs
//
// The copy dictionary: every user-facing string that lives in src/data JSONs
// (hero names/titles/lore/tips, skill and item text, monster/summoner/minion
// names), paired zh <-> en. The hand-written chrome dictionary lives in
// locales/{zh,en}.js; src/i18n/index.js merges both into the overlay it
// applies to the DOM. tools/i18n-check.mjs re-derives these keys from the data
// and fails if generated-copy.js went stale.

export const COPY_ZH = {
${zhObj}
};

export const COPY_EN = {
${enObj}
};
`;

writeFileSync(join(GAME, "src/i18n/generated-copy.js"), out);
console.log(`gen-i18n: wrote src/i18n/generated-copy.js — ${sorted.length} string pairs`);
