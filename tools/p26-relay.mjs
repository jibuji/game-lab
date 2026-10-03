// p26-relay.mjs — re-lay the gully's dressing rows in the scene cells to where scripts/gen/countryside.js
// now puts them, so the file is a truthful snapshot of the layout instead of the world-metre numbers it was
// authored with for an 8 m lane. The generator does not need this: it re-derives the same place from
// track.yml's half-width every time it runs, which is what makes a future width change move the walls on
// its own. This only keeps the digits in the cell honest about where the rock is.
//
//   node tools/p26-relay.mjs           # rewrite the two cells
//   node tools/p26-relay.mjs --dry     # print the diff without writing
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

const DIR = new URL("../places/main/cells/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const DRY = process.argv.includes("--dry");

// The same numbers the generator uses. Keep these in step with GULLY_REACH / GULLY_CLEAR in
// scripts/gen/countryside.js — that file is the one that has to be right at run time; these two cells are
// the record of what it produced.
const GHW = 7;
const REACH = { 6: 2.1, 7: 3.2, 8: 2.1, 9: 0.95 };
const CLEAR = { 6: 2.1, 7: 0.6, 8: 1.1, 9: 1.2 };
const LANE = [[165, -10], [158, 55], [130, 120]];

function laneAt(x, z) {
  let best = null, acc = 0;
  for (let i = 0; i < LANE.length - 1; i++) {
    const [ax, az] = LANE[i], [bx, bz] = LANE[i + 1], vx = bx - ax, vz = bz - az, L = Math.hypot(vx, vz) || 1;
    let u = ((x - ax) * vx + (z - az) * vz) / (L * L); u = u < 0 ? 0 : u > 1 ? 1 : u;
    const px = ax + vx * u, pz = az + vz * u, d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { d, off: ((x - px) * -vz + (z - pz) * vx) / L, x: px, z: pz, nx: -vz / L, nz: vx / L, s: acc + L * u };
    acc += L;
  }
  return best;
}

const r2 = (v) => Math.round(v * 100) / 100;
let touched = 0, changed = 0;
for (const file of ["x1z0.scene", "x1z1.scene"]) {
  const path = join(DIR, file);
  const txt = readFileSync(path, "utf8");
  const m = /ox:\s*(-?[\d.]+),\s*oz:\s*(-?[\d.]+),\s*items:\s*\[/.exec(txt);
  if (!m) { console.log(`${file}: no countryside items`); continue; }
  const ox = +m[1], oz = +m[2];
  let i = m.index + m[0].length - 1, d = 0, j = i;
  for (; j < txt.length; j++) { if (txt[j] === "[") d++; else if (txt[j] === "]") { d--; if (!d) { j++; break; } } }
  const items = JSON.parse(txt.slice(i, j));
  const before = JSON.stringify(items);
  const rows = [];
  items.forEach((r, k) => {
    const [t, x, y, z, yaw, s, v] = r;
    if (t < 6 || t > 9) return;                        // the arch spans the lane: it does not move sideways
    const p = laneAt(ox + x, oz + z);
    const side = p.off < 0 ? -1 : 1;
    const out = side * (GHW + (REACH[t] + CLEAR[t]) * s);
    const nx = r2(p.x + p.nx * out - ox), nz = r2(p.z + p.nz * out - oz);
    if (nx === x && nz === z) return;
    rows.push(`  [${t}, ${nx}, ${y}, ${nz}, ${yaw}, ${s}, ${v}]   was (${x}, ${z}) at ${p.off.toFixed(2)} m, now ${out.toFixed(2)} m, station ${p.s.toFixed(1)} m`);
    r[1] = nx; r[3] = nz; changed++;
  });
  if (!rows.length) { console.log(`${file}: no gully rows moved`); continue; }
  console.log(`\n${file}\n  ` + rows.join("\n  "));
  touched += rows.length;
  if (!DRY) {
    // the same spacing the cell was written with: "[t, x, y, z, yaw, s, v]", not a dense wall
    const txt2 = txt.slice(0, i) + JSON.stringify(items).replace(/,/g, ", ") + txt.slice(j);
    writeFileSync(path, txt2, "utf8");
  }
  // nothing but the gully rows may differ
  const back = JSON.parse(txt.slice(i, j));
  const after = JSON.parse(JSON.stringify(items));
  for (let k = 0; k < back.length; k++) {
    const a = back[k], b = after[k];
    if (a[0] >= 6 && a[0] <= 9) continue;
    if (a[1] !== b[1] || a[3] !== b[3] || a[2] !== b[2]) throw new Error(`row ${k} (type ${a[0]}) changed and is not a gully row`);
  }
  void before;
}
console.log(`\n${DRY ? "would move" : "moved"} ${touched} gully rows (${changed} numbers changed)`);
if (DRY) execSync(`git diff --stat -- ${"places/main/cells"}`, { stdio: "inherit" });
