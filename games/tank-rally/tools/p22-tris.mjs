// p22-tris.mjs — how many triangles does one tank cost, part by part?
//
// The in-page gpu probe counts a whole frame, and a whole frame is scenery, so it moves with where the
// camera happens to be looking. This runs the generators against a stub BuildCtx and counts what they
// actually emit, which is the only version of that number that means anything when someone asks whether a
// silhouette change made the tank heavier.
//
//   node tools/p22-tris.mjs [path-to-a-tank-generator.js]
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const src = process.argv[2] ?? "../scripts/gen/tank.js";
const { geometry } = await import(pathToFileURL(resolve(process.cwd(), src)).href);

function count(part, color) {
  let tris = 0, groups = 0;
  const mat = { color: null, albedo: null, roughness: 0.8, metalness: 0, emissive: null, opacity: 1 };
  const ctx = {
    params: { part, color }, lod: 0,
    color: (c) => { mat.color = c; }, albedo: (a) => { mat.albedo = a; },
    roughness: (r) => { mat.roughness = r; }, metalness: (m) => { mat.metalness = m; },
    emissive: (e) => { mat.emissive = e; }, opacity: (o) => { mat.opacity = o; },
    tri: () => { tris += 1; groups = Math.max(groups, 1); },
    quad: () => { tris += 2; groups = Math.max(groups, 1); },
  };
  geometry(ctx);
  return { part, tris, groups };
}

const parts = ["hull", "treads", "turret", "barrel"];
let total = 0;
for (const p of parts) { const r = count(p, "#3f7fd6"); total += r.tris; console.log(String(r.part).padEnd(8), String(r.tris).padStart(6), "triangles"); }
console.log("TOTAL   ", String(total).padStart(6), "per tank;", total * 6, "for a field of six");