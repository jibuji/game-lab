// p26-inlane.mjs — every scenery item in the whole place that stands inside the gully lane, from the
// scene cells on disk. Reads the placement blocks the same way the game does (params.items are metres
// local to the cell the object stands in) and reports each item's signed lateral distance from the lane
// centreline, so "rock in the gravel" is a list and not an impression.
//
//   node tools/p26-inlane.mjs [--all]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = new URL("../places/main/cells/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const ALL = process.argv.includes("--all");
const LANE = [[165, -10], [158, 55], [130, 120]];

function project(x, z) {
  let best = { d: 1e9 }, acc = 0;
  for (let i = 0; i < LANE.length - 1; i++) {
    const a = LANE[i], b = LANE[i + 1], vx = b[0] - a[0], vz = b[1] - a[1], L = Math.hypot(vx, vz);
    let u = ((x - a[0]) * vx + (z - a[1]) * vz) / (L * L); u = Math.max(0, Math.min(1, u));
    const px = a[0] + vx * u, pz = a[1] + vz * u, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, s: acc + L * u, off: ((x - px) * (-vz) + (z - pz) * vx) / L };
    acc += L;
  }
  return best;
}

// A block's items are local to the block's own feet, which the cell gives in world coordinates.
const out = [];
for (const f of readdirSync(DIR).filter((n) => n.endsWith(".scene")).sort()) {
  const txt = readFileSync(join(DIR, f), "utf8");
  const blocks = txt.split(/\n(?=[^\s#])/);
  for (const b of blocks) {
    const id = /^([\w-]+):/.exec(b)?.[1];
    const feet = /feetPosition:\s*\{x:\s*(-?[\d.]+),\s*y:[^,]*,\s*z:\s*(-?[\d.]+)\}/.exec(b);
    const m = /items:\s*\[/.exec(b);
    if (!id || !feet || !m) continue;
    const fx = +feet[1], fz = +feet[2];
    const script = /script:\s*([\w./-]+)/.exec(b)?.[1] ?? "?";
    let i = m.index + m[0].length - 1, d = 0, j = i;
    for (; j < b.length; j++) { if (b[j] === "[") d++; else if (b[j] === "]") { d--; if (!d) { j++; break; } } }
    let items; try { items = JSON.parse(b.slice(i, j)); } catch { continue; }
    // The scatter generators do NOT share a tuple: tree.js writes [kind, dx, dz, yaw, scale, seed],
    // hedge.js [dx, dz, yaw, len, scale, seed], boulder.js [dx, dz, scale, seed], and countryside.js
    // [type, x, y, z, yaw, scale, seed]. Reading a tree's dx out of its kind is how a list of "things in
    // the lane" ends up full of things that are not there.
    const SLOT = { "countryside.js": [1, 3], "tree.js": [1, 2], "hedge.js": [0, 1], "boulder.js": [0, 1] };
    const slot = SLOT[script.replace("scripts/gen/", "")];
    for (const it of items) {
      if (!slot) continue;
      const dx = it[slot[0]], dz = it[slot[1]];
      if (!Number.isFinite(dx) || !Number.isFinite(dz)) continue;
      const p = project(fx + dx, fz + dz);
      if (!ALL && p.d > 9) continue;
      out.push({ cell: f.slice(0, -6), id, script: script.replace("scripts/gen/", ""), off: +p.off.toFixed(2), d: +p.d.toFixed(2), along: +p.s.toFixed(1), item: slot[0] === 1 ? `t${it[0]}` : "" });
    }
  }
}
out.sort((a, b) => a.along - b.along || Math.abs(a.off) - Math.abs(b.off));
console.log(`${out.length} items within ${ALL ? "∞" : 9} m of the lane centreline (lane half-width 7 m)\n`);
console.log("along   off     |off|  block              script        type");
for (const r of out) {
  const inlane = Math.abs(r.off) < 7 ? "  <<< IN THE LANE" : "";
  console.log(
    `${String(r.along).padStart(6)} ${String(r.off).padStart(7)} ${String(Math.abs(r.off).toFixed(2)).padStart(7)}  ` +
    `${r.id.padEnd(18)} ${r.script.padEnd(13)} ${r.item.padEnd(3)} ${inlane}`);
}
