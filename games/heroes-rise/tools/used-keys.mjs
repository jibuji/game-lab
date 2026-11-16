#!/usr/bin/env node
/**
 * Reachability analysis for hillclimb H4: compute the set of audio recipe
 * keys and view $D fx-handler keys the game can actually trigger, then diff
 * against the generated tables (r1 = FS+GS+XS+zS+YS, $D = UP+YP+eD+xD+ED+PD+HD).
 * Read-only: prints live/dead sets, deletes nothing.
 *
 * Used-set construction:
 * - every r1 key appearing as a quoted literal anywhere in director.ts
 * - fx_<key> for every fx key the sim emits (literal args AND ternary/variable
 *   arms — we collect all string literals inside fx(...) call expressions)
 * - cast_<heroId>_<slot>: hero ids from data/heroes.json, slots = the slot
 *   values cast.ts can emit (s1/s2/ult via hero.skills + summoners
 *   recall/heal/flash — passive casts never emit skillCast)
 * - ann_<key> for every Zy announce key
 * - ui_<c> for c in RB-set data-sf-snd values + literal .ui("c") call sites
 * - ET/AT/RT/CT/LT table values
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const GAME = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(GAME, p), "utf8");

/** Top-level keys of `name = { ... };` (brace-depth-1 `key:` entries). */
function tableKeys(src, name) {
  const idx = src.indexOf(`${name} = {`);
  if (idx < 0) throw new Error(`table ${name} not found`);
  const open = src.indexOf("{", idx);
  let depth = 0;
  const keys = [];
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch === "{") {
      depth++;
      if (depth === 1) continue;
    } else if (ch === "}") {
      if (--depth === 0) break;
    }
    if (depth === 1) {
      const m = src.slice(i).match(/^\s*([A-Za-z_$][\w$]*|"[^"]+"|'[^']+')\s*:/);
      if (m) {
        keys.push(m[1].replace(/^["']|["']$/g, ""));
        i += m[0].length - 1;
      }
    }
  }
  return keys;
}

const director = read("src/audio/director.ts");
const announcer = read("src/audio/generated/announcer.ts");
const fxkit = read("src/view/fx/fxkit.ts");
const simFiles = fs.readdirSync(path.join(GAME, "src/sim")).filter((f) => f.endsWith(".ts"));
const simSrc = simFiles.map((f) => read(`src/sim/${f}`)).join("\n");

// --- sim fx keys: all string literals inside every fx(sim, ...) call ---
const simFx = new Set();
for (const call of simSrc.matchAll(/\bfx\(sim2?,[^;]+?\)\s*;/gs)) {
  // first string literal after `fx(sim,` is the key position; ternaries put
  // the key choices later in the expression, so take every literal whose
  // left neighbour is not `:` (field value) — simpler: first literal group.
  const lits = [...call[0].matchAll(/"([a-z_0-9]+)"/g)].map((m) => m[1]);
  for (const l of lits) simFx.add(l); // over-approximates (adds e.g. dtype "magic"), harmlessly
}
for (const m of simSrc.matchAll(/fxKey\s*=\s*"([a-z_]+)"/g)) simFx.add(m[1]);
// prune obvious non-key literals (dtype etc.) by intersecting with $D+prefix knowledge later
simFx.delete("magic");
simFx.delete("physical");
simFx.delete("basic");

// --- $D keys ---
const dTables = {};
for (const t of ["UP", "YP", "eD", "xD", "ED", "PD", "HD"]) dTables[t] = tableKeys(fxkit, t);
const dKeys = new Set(Object.values(dTables).flat());

// --- recipe table keys ---
const recipes = read("src/audio/generated/recipes.ts");
const rTables = {};
for (const t of ["FS", "GS", "XS", "zS", "YS"]) rTables[t] = tableKeys(recipes, t);
const r1Keys = new Set(Object.values(rTables).flat());

// --- used audio keys ---
const used = new Set();
// 1. any r1 key literally present (quoted) in director.ts
for (const k of r1Keys) if (new RegExp(`["'\`]${k}["'\`]`).test(director)) used.add(k);
// 2. fx_<key> for every sim fx key
for (const k of simFx) used.add(`fx_${k}`);
// 3. ET/AT/RT/CT/LT table values
for (const t of ["ET", "AT", "RT", "CT", "LT"]) {
  const body = announcer.match(new RegExp(`${t} = \\{([^}]*)\\}`, "s"))[1];
  for (const m of body.matchAll(/:\s*"([a-z_0-9]+)"/g)) used.add(m[1]);
}
// 4. cast_* — hero slots s1/s2/ult + summoners recall/heal/flash
const heroIds = Object.keys(JSON.parse(read("src/data/heroes.json")));
for (const h of heroIds) for (const s of ["s1", "s2", "ult"]) used.add(`cast_${h}_${s}`);
for (const s of ["recall", "heal", "flash"]) used.add(`cast_${s}`);
// 5. ann_* for every Zy key
const zyBody = announcer.match(/Zy = \{([^}]*)\}/s)[1];
for (const m of zyBody.matchAll(/([a-z_0-9]+)\s*:/g)) used.add(`ann_${m[1]}`);
// 6. ui_* — literal .ui("c") calls + data-sf-snd attribute values (RB-gated)
function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(GAME, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|js)$/.test(e.name)) out.push(p);
  }
  return out;
}
const uiSounds = new Set();
for (const f of walk("src")) {
  const src = read(f);
  for (const m of src.matchAll(/\.ui\(\s*"([a-z_0-9]+)"/g)) uiSounds.add(m[1]);
  for (const m of src.matchAll(/sfSnd\s*=\s*"([a-z_0-9]+)"/g)) uiSounds.add(m[1]);
  for (const m of src.matchAll(/sound:\s*"([a-z_0-9]+)"/g)) uiSounds.add(m[1]);
}
const RB = new Set(["click", "hover", "confirm", "back", "select", "buy", "error", "ready", "countdown"]);
for (const s of uiSounds) if (RB.has(s)) used.add(`ui_${s}`);

// --- report ---
const deadR = [...r1Keys].filter((k) => !used.has(k));
const deadD = [...dKeys].filter((k) => !simFx.has(k));
const missingR = [...used].filter((k) => !r1Keys.has(k));
console.log(`recipes r1: ${r1Keys.size} keys, used ${[...r1Keys].filter((k) => used.has(k)).length}, dead ${deadR.length}`);
for (const t of Object.keys(rTables)) {
  const dead = rTables[t].filter((k) => !used.has(k));
  console.log(`  ${t}: ${rTables[t].length} keys, dead ${dead.length}${dead.length ? " -> " + dead.join(",") : ""}`);
}
console.log(`$D: ${dKeys.size} keys, dead ${deadD.length}${deadD.length ? " -> " + deadD.join(",") : ""}`);
console.log(`used-but-missing recipes (${missingR.length}): ${missingR.join(",")}`);
console.log(`sim fx keys: ${simFx.size}`);
console.log(`uiSounds seen: ${[...uiSounds].sort().join(",")}`);
