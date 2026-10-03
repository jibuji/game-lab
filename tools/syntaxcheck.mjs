import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import * as esbuild from "esbuild";
const ROOT = process.cwd();
const files = [];
(function walk(d){ for (const f of readdirSync(d)) { const p = join(d,f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".js")) files.push(p); } })(join(ROOT,"src"));
let bad = 0;
for (const f of files) {
  try { await esbuild.transform(await (await import("node:fs/promises")).readFile(f,"utf8"), { loader:"js" }); }
  catch (e) { bad++; console.log("SYNTAX ERROR " + f.replace(ROOT+"\\","") + "\n  " + (e.errors?.[0]?.text ?? e.message).split("\n")[0]); }
}
console.log(bad === 0 ? `all ${files.length} src files parse OK` : `${bad} file(s) broken`);
