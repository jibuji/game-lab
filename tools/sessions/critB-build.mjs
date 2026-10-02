// critB-build.mjs — assemble a play.mjs session file that first installs the in-page pilot,
// then runs the steps in the given JSON file. Usage: node tools/sessions/critB-build.mjs body.json out.json
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const preludes = process.argv[4] ? process.argv[4].split(",") : ["critB-driver.js"];
const src = preludes.map((f) => readFileSync(join(here, f.trim()), "utf8")).join("\n;\n");
// vite reloads the page whenever another agent edits the tree, which wipes window.__critB.
// Every eval step re-installs the driver first so a session survives a reload between two steps.
const guard = (js) => `(function(){ if (window.__CRITB_INSTALL && !window.__critB) { try { window.__CRITB_INSTALL(); } catch (e) {} } return (${js}); })()`;
const body = JSON.parse(readFileSync(resolve(process.argv[2]), "utf8"));
const out = [
  ...preludes.map((f) => ({ do: "eval", js: readFileSync(join(here, f.trim()), "utf8") })),
  { do: "eval", js: '"prelude ok"' },
  ...body.map((s) => (s.do === "eval" ? { ...s, js: guard(s.js) } : s)),
];
writeFileSync(resolve(process.argv[3]), JSON.stringify(out, null, 1), "utf8");
console.log("wrote", process.argv[3], out.length, "steps");
