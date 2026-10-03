// check-imports.mjs — every static import in the game tree must resolve to a file that exists.
//
//   node tools/check-imports.mjs
//
// Static imports first. Then a second pass over every string literal in the tree that names a
// .js/.yml/.scene/.json/.png/.mp3 file: behaviour modules load those by tree path at run time
// (runtime/loader/tree.js), so a missing one only shows up as a runtime error. Exits non-zero and
// prints one line per missing reference.

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIRS = ["runtime", "scripts", "templates", "ui", "places", "tests", "tools"];
const SKIP = new RegExp(["node_modules", "[\\\\/]\\.spawn", "[\\\\/]dist[\\\\/]", "\\.tmpdir"].join("|"));

function walk(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (SKIP.test(join(dir, e.name))) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

const jsFiles = DIRS.flatMap((d) => walk(join(root, d)));
const dataFiles = [...jsFiles, ...walk(root).filter((f) => /\.(ya?ml|scene|json)$/.test(f))];
const problems = [];

const IMPORT_RE = /(?:^|[\s;])(?:import|export)\s+(?:[^'"()]*?\sfrom\s+)?["']([^"']+)["']/g;

for (const f of jsFiles) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(IMPORT_RE)) {
    const spec = m[1];
    if (!spec) continue;
    let target;
    if (spec.startsWith("builtin/")) target = join(root, "runtime/builtins", spec.slice(8) + ".js");
    else if (spec.startsWith("@/")) target = join(root, spec.slice(2));
    else if (spec.startsWith(".") || spec.startsWith("/")) target = resolve(dirname(f), spec.startsWith("/") ? "." + spec : spec);
    else continue;
    if (!existsSync(target)) problems.push(`${relative(root, f)}  ->  import "${spec}"`);
  }
}

const TREE_RE = /["'`]((?:\/?(?:scripts|templates|places|ui|runtime|assets|world)[A-Za-z0-9_\-./]*\.(?:js|ya?ml|scene|json|png|mp3))(?:#[A-Za-z0-9_$]+)?)["'`]/g;
const seen = new Set();
for (const f of dataFiles) {
  let src;
  try { src = readFileSync(f, "utf8"); } catch { continue; }
  for (const m of src.matchAll(TREE_RE)) {
    const spec = m[1].split("#")[0].replace(/^\//, "");
    if (seen.has(spec)) continue;
    seen.add(spec);
    if (!existsSync(join(root, ...spec.split("/")))) problems.push(`${relative(root, f)}  ->  tree path "${spec}"`);
  }
}

if (!problems.length) {
  console.log(`check-imports: OK - ${jsFiles.length} modules, every import and tree path resolves.`);
  process.exit(0);
}
console.log(`check-imports: ${problems.length} unresolved reference(s):`);
for (const p of [...new Set(problems)].sort()) console.log("  " + p);
process.exit(1);