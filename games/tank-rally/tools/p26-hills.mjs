// p26-hills.mjs — one oblique frame over the north-west hills, where `groundOf`'s cell-origin offset
// puts half the cell's trees several metres under the ground (measured: cty-x1z-1 median -5.3 m, max
// +13.1 m). Whether that is visible is the difference between a bug and a bug nobody sees, so it is
// photographed rather than argued about.
//
//   node tools/p26-hills.mjs && node tools/play.mjs --dir .shots/p26-hills --script tools/sessions/p26-hills.json
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const RIG = `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const R = g.renderer, orig = R.updateCamera.bind(R);
  window.__v = (x, y, z, lx, ly, lz, fov) => {
    R.updateCamera = () => { const c = R.camera; c.up.set(0, 1, 0); c.position.set(x, y, z); c.lookAt(lx, ly, lz); if (fov) { c.fov = fov; c.updateProjectionMatrix(); } };
    return "eye moved";
  };
  window.__vb = () => { R.updateCamera = orig; return "chase camera back"; };
  return "free camera installed";
})()`;

const plan = [
  { do: "wait", ms: 8000 },
  { do: "eval", js: RIG },
  // the whole place from 260 m up, one frame in which any tree hanging in the air or sunk into a hill
  // is unmissable
  { do: "eval", js: `(() => window.__v(150, 260, 30, 60, 0, 20, 50))()` },
  { do: "wait", ms: 1600 },
  { do: "shot", name: "hills-whole-place" },
  // the north-east, where cty-x1z-1 sits and half its rows are measured 5.3 m under the ground
  { do: "eval", js: `(() => window.__v(55, 85, -35, 140, 6, -130, 55))()` },
  { do: "wait", ms: 1400 },
  { do: "shot", name: "hills-north-east" },
  { do: "eval", js: `(() => window.__vb())()` },
  // and the east bank above the gully, where cty-x1z0's worst single row is 21.4 m out
  { do: "eval", js: `(() => window.__v(120, 70, -20, 190, 8, 40, 55))()` },
  { do: "wait", ms: 1400 },
  { do: "shot", name: "hills-east" },
  { do: "eval", js: `(() => window.__vb())()` },
  // THE TEST. cty-x1z-1's ground at its own origin is 11.13 m, and groundOf draws every row of a cell at
  // `groundY(item) - groundY(cellOrigin)` while the cell's own feet sit at a literal y: 0 — so the whole
  // cell is 11.13 m under the ground. One cell alone over the north-east says whether that is a bald
  // patch or nothing anyone would see.
  { do: "eval", js: `(() => { const rt = window.__tankRally.runtime; for (const o of rt.objects.values()) { if (o.primitive) o.visible = o.id === "cty-x1z-1"; } return "cty-x1z-1 only"; })()` },
  { do: "eval", js: `(() => window.__v(80, 70, -60, 140, 8, -120, 60))()` },
  { do: "wait", ms: 1400 },
  { do: "shot", name: "cell-x1z-1-alone" },
  { do: "eval", js: `(() => window.__vb())()` },
  { do: "eval", js: `(() => { for (const o of window.__tankRally.runtime.objects.values()) o.visible = true; return "all back"; })()` },
  { do: "eval", js: `(() => window.__v(80, 70, -60, 140, 8, -120, 60))()` },
  { do: "wait", ms: 1200 },
  { do: "shot", name: "north-east-everything" },
  { do: "eval", js: `(() => window.__vb())()` },
];

const out = resolve(ROOT, "tools/sessions/p26-hills.json");
writeFileSync(out, JSON.stringify(plan, null, 1), "utf8");
console.log(`wrote ${out}: ${plan.length} steps`);
