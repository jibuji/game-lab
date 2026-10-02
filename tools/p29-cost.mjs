// p29-cost.mjs — what one tank costs, counted in node against scripts/gen/tank.js on disk.
//
// The whole-frame probe is a number about the whole scene and other builders are in it, so it cannot answer
// "what did this piece cost". This runs the generator's own geometry() for every part of the tank against a
// counting context — the same trick tools/p28-cost.mjs uses for the gully dressing — so the difference
// between two revisions is the tank and nothing else.
//
//   node tools/p29-cost.mjs                       count the file as it stands
//   node tools/p29-cost.mjs scripts/gen/tank.js   count a specific revision (e.g. git show'd to a temp file)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = process.argv[2] ? resolve(ROOT, process.argv[2]) : resolve(ROOT, "scripts/gen/tank.js");
const OUT = resolve(ROOT, ".shots/p29");
mkdirSync(OUT, { recursive: true });

const patched = resolve(OUT, "tank-under-test.mjs");
writeFileSync(patched, readFileSync(SRC, "utf8"), "utf8");
const m = await import(pathToFileURL(patched).href + `?v=${Date.now()}`);

// A tank is four placements: the hull row, the treads child, the turret child, the barrel child.
const PARTS = [
  ["hull", { part: "hull", color: "#d9442b" }],
  ["treads", { part: "treads" }],
  ["turret", { part: "turret", color: "#d9442b" }],
  ["barrel", { part: "barrel" }],
];
const one = (params, lod) => {
  let tris = 0, bad = 0; const colours = [];
  const ctx = {
    params, lod, feetY: 0, groundY: () => 0, random: () => 0.5,
    roughness() {}, metalness() {}, albedo() {}, emissive() {},
    color(c) { if (colours[colours.length - 1] !== c) colours.push(c); },
    tri(...v) { tris++; bad += v.filter((n) => !Number.isFinite(n)).length; },
    quad(...v) { tris += 2; bad += v.filter((n) => !Number.isFinite(n)).length; },
  };
  m.geometry(ctx);
  return { tris, colours: colours.length, nonFinite: bad };
};

console.log(`source: ${SRC.replace(ROOT, ".")}`);
const out = {};
for (const lod of [0, 1, 2, 3, 4, 5]) {
  const per = {};
  for (const [name, params] of PARTS) per[name] = one(params, lod);
  // lod 0 is what a tank right under the chase camera is drawn at; lod 3 is the pack distance.
  const key = `lod${lod}`;
  out[key] = { ...per, total: Object.values(per).reduce((s, p) => s + p.tris, 0) };
  console.log(`  ${key.padEnd(5)} hull ${String(per.hull.tris).padStart(5)}  treads ${String(per.treads.tris).padStart(5)}`
    + `  turret ${String(per.turret.tris).padStart(5)}  barrel ${String(per.barrel.tris).padStart(5)}`
    + `   TOTAL ${String(out[key].total).padStart(5)}   groups ${Object.values(per).reduce((s, p) => s + p.colours, 0)}`
    + (Object.values(per).some((p) => p.nonFinite) ? `  !! non-finite: ${Object.values(per).reduce((s, p) => s + p.nonFinite, 0)}` : ""));
}
writeFileSync(resolve(OUT, process.argv[3] ?? "cost.json"), JSON.stringify(out, null, 1), "utf8");