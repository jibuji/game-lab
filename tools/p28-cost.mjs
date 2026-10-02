// p28-cost.mjs — what one row of the gully's dressing costs, counted in node against the file on disk.
//
// The whole-frame probe is a number about the whole scene and other builders are in it, and importing the
// generator inside the page turned out to hand back an empty module namespace, so neither of those answers
// "what did this piece cost". This runs the generator's own geometry() against a counting context: one
// placement, one fake ctx, and the number of triangles and distinct colours (a distinct colour is a draw
// group) that come out. Run it on both revisions and the difference is this piece and nothing else.
//
//   node tools/p28-cost.mjs [path/to/countryside.js]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseYaml } from "../runtime/loader/yaml-parse.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = process.argv[2] ? resolve(ROOT, process.argv[2]) : resolve(ROOT, "scripts/gen/countryside.js");
const OUT = resolve(ROOT, ".shots/p28");

// The two imports the generator makes, inlined: mesh.js by absolute file URL, and track.yml parsed with the
// project's own parser and written out as JSON, because node cannot import YAML.
const track = parseYaml(readFileSync(resolve(ROOT, "scripts/lib/data/track.yml"), "utf8"));
mkdirSync(OUT, { recursive: true });
const trackJson = resolve(OUT, "track-as-json.mjs");
writeFileSync(trackJson, `export default ${JSON.stringify(track)};\n`, "utf8");

const src = readFileSync(SRC, "utf8")
  .replace(/"([^"]*)\.\.\/lib\/mesh\.js"/, (_, q) => `"${pathToFileURL(resolve(ROOT, "scripts/lib/mesh.js")).href}"`)
  .replace(/"([^"]*)\.\.\/lib\/data\/track\.yml"/, () => `"${pathToFileURL(trackJson).href}"`);
const patched = resolve(OUT, "countryside-under-test.mjs");
writeFileSync(patched, src, "utf8");
const m = await import(pathToFileURL(patched).href + `?v=${Date.now()}`);

// One placement at a time, at the scales and yaws the cells actually carry, at each level of detail the
// renderer asks for. lod 1 is the nearest and the most expensive; the generator steps a merged 128 m cell
// down two levels early, so lod 3 and lod 5 are what a cell standing off is drawn at.
const ROWS = {
  cliff: [6, 40, 0, 0, 84, 1.08, 3], cliff2: [6, 40, 0, 0, -96, 1.02, 11],
  scree: [7, 40, 0, 0, 84, 1.05, 7], arch: [10, 0, 0, 0, 174, 1, 0],
  wreck: [8, 40, 0, 0, 186, 1, 0], drums: [9, 40, 0, 0, 67, 1, 0],
};
const one = (item, lod) => {
  let tris = 0; const colours = []; let bad = 0;
  const ctx = {
    params: { items: [item], ox: 128, oz: 0 }, lod, feetY: 0,
    groundY: () => 0, groundYLocal: () => 0, noise3d: () => 0, random: () => 0.5,
    roughness() {}, albedo() {},
    color(c) { if (colours[colours.length - 1] !== c) colours.push(c); },
    tri(...v) { tris++; bad += v.filter((n) => !Number.isFinite(n)).length; },
    quad(...v) { tris += 2; bad += v.filter((n) => !Number.isFinite(n)).length; },
  };
  m.geometry(ctx);
  return { tris, colours: colours.length, nonFinite: bad };
};

console.log(`source: ${SRC}`);
console.log(`  RUST_DARK x${(readFileSync(SRC, "utf8").match(/RUST_DARK/g) || []).length}`
  + ` · bed table: ${readFileSync(SRC, "utf8").includes("const BEDS = [")}`
  + ` · old palette: ${readFileSync(SRC, "utf8").includes("oklch(0.98 0.1 68)")}`);
const out = {};
for (const [name, item] of Object.entries(ROWS)) {
  out[name] = { lod1: one(item, 1), lod3: one(item, 2), lod5: one(item, 4) };
  console.log(`  ${name.padEnd(8)} lod1 ${JSON.stringify(out[name].lod1)}`
    + `   lod3 ${JSON.stringify(out[name].lod3)}   lod5 ${JSON.stringify(out[name].lod5)}`);
}
writeFileSync(resolve(OUT, process.argv[3] ?? "cost.json"), JSON.stringify(out, null, 1), "utf8");
