#!/usr/bin/env node
/**
 * Extract literal data tables from the original bundle into src/data/*.json.
 *
 * Input: recon/original/index.html (the ONLY source this tool reads).
 * Method: locate each `SYMBOL = {` / `SYMBOL = [` assignment inside the main
 * module script, balanced-scan the literal (string/brace aware), evaluate it
 * with `new Function`, dump pretty JSON. Logic never runs — only object and
 * array literals evaluate; a table referencing functions fails loudly.
 *
 * Usage: node tools/extract-data.mjs [--check]   (check = no writes, diff exit)
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import crypto from "node:crypto";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, "..");
const SRC = path.join(GAME, "recon", "original", "index.html");
const OUT = path.join(GAME, "src", "data");

const html = fs.readFileSync(SRC, "utf8");
const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const main = scripts.find((m) => m[1].includes("type=\"module\""))?.[2];
if (!main) throw new Error("main module script not found in index.html");

// Byte mask: true where main holds string/template-literal/comment content.
// Identifier matches inside those regions are text, not code — reject them.
const codeMask = (() => {
  const mask = new Uint8Array(main.length);
  let i = 0, inStr = null, esc = false;
  while (i < main.length) {
    const c = main[i], n = main[i + 1];
    if (inStr) {
      mask[i] = 1;
      if (esc) esc = false;
      else if (c === "\\") { mask[i] = 1; esc = true; }
      else if (c === inStr) inStr = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { mask[i] = 1; inStr = c; i++; continue; }
    if (c === "/" && n === "/") { while (i < main.length && main[i] !== "\n") { mask[i] = 1; i++; } continue; }
    if (c === "/" && n === "*") { const j = main.indexOf("*/", i); const end = j < 0 ? main.length : j + 2; for (let k = i; k < end; k++) mask[k] = 1; i = end; continue; }
    i++;
  }
  return mask;
})();
const inString = (idx) => codeMask[idx] === 1;

// SYMBOL names are esbuild-minified and may be reassigned; take the LAST
// assignment (esbuild keeps one const per symbol). Word-boundary guarded.
function findLiteral(sym) {
  const re = new RegExp(`(?<![\\w$])${sym}(?![\\w$])\\s*=\\s*([\\w$"'\\\`{[(.-])`, "g");
  let last = null;
  for (const m of main.matchAll(re)) { if (inString(m.index)) continue; last = m; }
  if (!last) throw new Error(`symbol ${sym} not found`);
  const start = last.index + last[0].length - 1;
  // Balanced scan, aware of strings, template literals, comments, regex.
  let depth = 0, inStr = null, esc = false, end = -1;
  for (let i = start; i < main.length; i++) {
    const c = main[i], n = main[i + 1];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === "/" && n === "/") { const j = main.indexOf("\n", i); i = j < 0 ? main.length : j; continue; }
    if (c === "/" && n === "*") { const j = main.indexOf("*/", i); i = j < 0 ? main.length : j + 1; continue; }
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") {
      depth--;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  if (end < 0) throw new Error(`symbol ${sym}: unbalanced literal`);
  return main.slice(start, end);
}

// Pull the single declaration that defines sym (`const sym = init;` piece or
// `function sym(){}`); anything else its init references comes in via the
// retry loop in evalWithDeps.
function findDeclaration(sym) {
  const esc = sym.replace(/\$/g, "\\$");
  const re = new RegExp(`(?<![\\w$])${esc}(?![\\w$])\\s*=\\s*([\\w$"'\\\`{[(.-])|function\\s+${esc}\\s*\\(|class\\s+${esc}(?![\\w$])`, "g");
  let classHit = null, fnHit = null, constHit = null;
  for (const m of main.matchAll(re)) {
    if (inString(m.index)) continue;
    if (m[0].startsWith("class")) { classHit ??= m; continue; }
    if (m[0].startsWith("function")) { fnHit ??= m; continue; }
    constHit ??= m;
  }
  const hit = classHit ?? fnHit ?? constHit;
  if (!hit) throw new Error(`declaration of ${sym} not found`);
  if (hit[0].startsWith("class") || hit[0].startsWith("function")) {
    const brace = main.indexOf("{", hit.index);
    let depth = 0, inStr = null, e2 = false;
    for (let i = brace; i < main.length; i++) {
      const c = main[i];
      if (inStr) { if (e2) e2 = false; else if (c === "\\") e2 = true; else if (c === inStr) inStr = null; continue; }
      if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) return { code: main.slice(hit.index, i + 1) }; }
    }
    throw new Error(`function ${sym}: unbalanced`);
  }
  const initStart = hit.index + hit[0].length - 1;
  let depth = 0, inStr = null, e3 = false;
  for (let i = initStart; i < main.length; i++) {
    const c = main[i], n = main[i + 1];
    if (inStr) { if (e3) e3 = false; else if (c === "\\") e3 = true; else if (c === inStr) inStr = null; continue; }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === "/" && n === "/") { const j = main.indexOf("\n", i); i = j < 0 ? main.length : j; continue; }
    if (c === "/" && n === "*") { const j = main.indexOf("*/", i); i = j < 0 ? main.length : j + 1; continue; }
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") depth--;
    else if (depth === 0 && (c === "," || c === ";")) {
      return { code: `const ${sym} = ${main.slice(initStart, i)};` };
    }
  }
  throw new Error(`declarator ${sym}: no terminator`);
}

// Map symbols: computed from helpers (mirror functions, loops), so grab the
// full declaration chains and evaluate them together, then call u8().
function extractMap() {
  const SYMS = ["$t", "I0", "$h", "Ax", "h8", "e_", "Fz", "Uz", "s_", "Gz", "a_", "Oz", "Bz", "n_", "Hz", "$z", "i_", "Vz", "u8"];
  const seen = new Map();
  for (const s of SYMS) {
    if (seen.has(s)) continue;
    const { code } = findDeclaration(s);
    seen.set(s, code);
  }
  const body = [...seen.values()].join("\n") + `\nreturn u8();`;
  return new Function(`"use strict";\n${body}`)();
}

// Order mirrors the port's dependency reading; `map` symbols live after the
// three.js chunk in the bundle but extract the same way.
const TABLES = [
  ["minions", "Y6"], ["waves", "v0"], ["towers", "K6"], ["towerRules", "yr"],
  ["core", "eo"], ["fountain", "Xm"], ["jungleConfig", "yn"], ["monsters", "rn"],
  ["economy", "va"], ["pacing", "Qd"], ["vision", "ui"], ["summoners", "ea"],
  ["heroes", "Se"], ["items", "ln"],
  // AI-consumable data tables (bot difficulty profiles and constants).
  ["difficultyProfiles", "zk"], ["heroStyles", "jG"], ["teamAI", "se"],
  ["comboOrder", "OG"], ["mobilitySlots", "f6"], ["killSlack", "d6"],
  ["zoneClasses", "BG"], ["animSkills", "pV"],
  // Coach mirror Oa is a generator expression over Se (bi()/ze/k1/E0/d0/Gi);
  // the dependency pull in evalWithDeps drags those helpers in.
  ["coachMirror", "Oa"],
];

const check = process.argv.includes("--check");
const manifest = { source: "recon/original/index.html", extractedAt: new Date().toISOString(), tables: {} };

// Tables reference each other (rn templates use yn, $z uses Hz, Se uses the
// deg2rad constant Ry), so all literals evaluate in ONE scope. The scope is
// an ORDERED list of declaration strings: "X is not defined" appends X,
// "Cannot access X before initialization" (TDZ) moves X ahead of the caller.
const scope = TABLES.map(([name, sym]) => `const ${sym} = ${findLiteral(sym)};`);
const declOf = new Map();
function evalWithDeps() {
  for (;;) {
    const body = scope.join("\n") + `\nreturn { ${TABLES.map(([n, s]) => `${n}: ${s}`).join(", ")} };`;
    let fn;
    try { fn = new Function(`"use strict";\n${body}`); } catch { throw new Error("syntax error in extracted scope"); }
    let err = null;
    try { return fn(); } catch (e) { err = e; }
    if (err?.name !== "ReferenceError") throw err;
    let m = /(\S+) is not defined/.exec(String(err.message));
    if (m) {
      declOf.set(m[1], findDeclaration(m[1]).code);
      scope.push(declOf.get(m[1]));
      continue;
    }
    m = /Cannot access '(\S+)' before initialization/.exec(String(err.message));
    if (m) {
      if (!declOf.has(m[1])) declOf.set(m[1], findDeclaration(m[1]).code);
      const idx = scope.indexOf(declOf.get(m[1]));
      if (idx >= 0) { scope.splice(idx, 1); scope.unshift(declOf.get(m[1])); }
      else scope.unshift(declOf.get(m[1]));
      continue;
    }
    throw err;
  }
}
const values = evalWithDeps();

// The map is computed by u8() from helper declarations; evaluate and flatten.
// Same two failure modes as the table scope: missing name pulls a declaration,
// TDZ moves the declaration ahead.
const mapScope = ["return u8();"];
const mapDecl = new Map();
for (;;) {
  let err = null, value = null;
  try { value = new Function(`"use strict";\n${mapScope.join("\n")}`)(); } catch (e) { err = e; }
  if (!err) { values.map = value; break; }
  if (err?.name !== "ReferenceError") throw err;
  let m = /(\S+) is not defined/.exec(String(err.message));
  if (m) {
    mapDecl.set(m[1], findDeclaration(m[1]).code);
    mapScope.unshift(mapDecl.get(m[1]));
    continue;
  }
  m = /Cannot access '(\S+)' before initialization/.exec(String(err.message));
  if (m) {
    if (!mapDecl.has(m[1])) mapDecl.set(m[1], findDeclaration(m[1]).code);
    const idx = mapScope.indexOf(mapDecl.get(m[1]));
    if (idx >= 0) mapScope.splice(idx, 1);
    mapScope.unshift(mapDecl.get(m[1]));
    continue;
  }
  throw err;
}

for (const [name, sym] of TABLES) {
  const json = JSON.stringify(values[name], null, 1) + "\n";
  manifest.tables[name] = { symbol: sym, bytes: json.length, sha256: crypto.createHash("sha256").update(json).digest("hex").slice(0, 12) };
  const file = path.join(OUT, `${name}.json`);
  const prev = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (check) {
    if (prev !== json) { console.error("DRIFT:", name); process.exitCode = 1; }
    continue;
  }
  fs.writeFileSync(file, json);
  console.log(`${name.padEnd(16)} ${sym.padEnd(3)} ${String(json.length).padStart(9)} bytes  ${manifest.tables[name].sha256}`);
}

// map.json comes from the computed u8(); no single symbol name.
{
  const json = JSON.stringify(values.map, null, 1) + "\n";
  manifest.tables.map = { symbol: "u8()", bytes: json.length, sha256: crypto.createHash("sha256").update(json).digest("hex").slice(0, 12) };
  const file = path.join(OUT, "map.json");
  const prev = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (check) { if (prev !== json) { console.error("DRIFT: map"); process.exitCode = 1; } }
  else { fs.writeFileSync(file, json); console.log(`${"map".padEnd(16)} u8() ${String(json.length).padStart(9)} bytes  ${manifest.tables.map.sha256}`); }
}

if (!check) fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log(check ? "check done" : "extraction done");
