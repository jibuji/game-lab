#!/usr/bin/env node
// Hash the exact source tree that dev (vite, :5173) serves, so the report can state whether the dev
// server and the dist bundle were measured on the same source state. READ-ONLY.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const DIRS = [join(ROOT, "local", "src"), join(ROOT, "local", "public")];
const FILES = [join(ROOT, "local", "index.html"), join(ROOT, "local", "vite.config.js"),
  join(ROOT, "world.config.yaml"), join(ROOT, "world.assets.yaml"), join(ROOT, "world.facts.yaml")];

const SKIP = /(^|[\\/])node_modules([\\/]|$)|(^|[\\/])\.git([\\/]|$)|(^|[\\/])dist([\\/]|$)/;
const out = [];
const walk = (d) => {
  let ents = [];
  try { ents = readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of ents.sort((a, b) => a.name < b.name ? -1 : 1)) {
    const p = join(d, e.name);
    const rel = relative(ROOT, p);
    if (SKIP.test(rel)) continue;
    if (e.isDirectory()) walk(p);
    else if (e.isFile()) {
      const st = statSync(p);
      out.push({ file: rel, bytes: st.size, mtime: new Date(st.mtimeMs).toISOString(),
        sha256: createHash("sha256").update(readFileSync(p)).digest("hex").slice(0, 16) });
    }
  }
};
for (const d of DIRS) walk(d);
for (const f of FILES) { try { const st = statSync(f); out.push({ file: relative(ROOT, f), bytes: st.size, mtime: new Date(st.mtimeMs).toISOString(), sha256: createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 16) }); } catch {} }
const treeHash = createHash("sha256").update(out.map((r) => r.file + ":" + r.sha256).join("\n")).digest("hex").slice(0, 20);
console.log(JSON.stringify({ t: new Date().toISOString(), fileCount: out.length, treeHash, files: out }, null, 2));
