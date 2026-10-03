// p26-probe.mjs — the numbers behind the pictures. Writes a play.mjs session that runs, in the live game:
//   * every gully dressing row's lateral reach measured against the lane's own half-width, and
//   * a cross-section of the ground and its painted surface across the lane at four stations.
// Both come from the running build, so they measure the game, not this file.
//
//   node tools/p26-probe.mjs
//   node tools/play.mjs --dir .shots/p26 --script tools/sessions/p26-probe.json
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// How far each gully dressing type reaches ACROSS the lane from its own feet, in its own local frame, at
// scale 1. From scripts/gen/countryside.js: the cliff's buttress is at local z -2.1 (its face at -1.6), a
// scree stone's toe can be at z -3.1, the wreck's hull is 4.2 m wide and 6.2 m long, the drum dump's
// hazard board stands at z 2.1, and the arch's legs are slabs at x +-10.5 that are 4.8 m across, so its
// clear opening is 21 - 4.8 = 16.2 m.
const REACH = { 6: 2.1, 7: 3.2, 8: 2.1, 9: 2.3, 10: 8.1 };
const NAME = { 6: "cliff", 7: "scree", 8: "wreck", 9: "drums", 10: "ARCH" };

const PROBE = `(() => {
  const rt = window.__tankRally.runtime;
  const LANE = [[165, -10], [158, 55], [130, 120]];
  const REACH = ${JSON.stringify(REACH)}, NAME = ${JSON.stringify(NAME)};

  function project(x, z) {
    let best = { d: 1e9 }, acc = 0;
    for (let i = 0; i < LANE.length - 1; i++) {
      const a = LANE[i], b = LANE[i + 1], vx = b[0] - a[0], vz = b[1] - a[1], L = Math.hypot(vx, vz);
      let u = ((x - a[0]) * vx + (z - a[1]) * vz) / (L * L); u = Math.max(0, Math.min(1, u));
      const px = a[0] + vx * u, pz = a[1] + vz * u, d = Math.hypot(x - px, z - pz);
      if (d < best.d) best = { d, s: acc + L * u, off: ((x - px) * (-vz) + (z - pz) * vx) / L, px, pz, nx: -vz / L, nz: vx / L };
      acc += L;
    }
    return best;
  }
  const at = (s) => { let a = 0; for (let i = 0; i < LANE.length - 1; i++) { const L = Math.hypot(LANE[i+1][0]-LANE[i][0], LANE[i+1][1]-LANE[i][1]); if (s <= a + L) { const u = (s - a) / L; return [LANE[i][0] + (LANE[i+1][0]-LANE[i][0]) * u, LANE[i][1] + (LANE[i+1][1]-LANE[i][1]) * u]; } a += L; } return LANE[LANE.length - 1]; };

  const rows = [];
  for (const id of ["cty-x1z0", "cty-x1z1"]) {
    const o = rt.objects.get(id); if (!o) continue;
    const ox = o.primitive.params.ox, oz = o.primitive.params.oz;
    for (const [t, x, y, z, yaw, sc] of o.primitive.params.items) {
      if (t < 6 || t > 10) continue;
      const p = project(ox + x, oz + z);
      // a row's local X runs ALONG the lane and its local Z ACROSS it (local -Z faces the lane), so the
      // width that narrows the lane is its local z reach projected across: reach * scale * |sin(yaw)|
      const a = (yaw * Math.PI) / 180;
      const inner = p.off - REACH[t] * sc * Math.abs(Math.sin(a));
      rows.push({ cell: id.slice(4), t, n: NAME[t], wx: +(ox + x).toFixed(1), wz: +(oz + z).toFixed(1),
        off: +p.off.toFixed(2), along: +p.s.toFixed(1), sc, yaw,
        inner: +inner.toFixed(2), IN: Math.abs(inner) < 7 ? "IN-LANE" : (Math.abs(inner) < 7.5 ? "edge" : "") });
    }
  }
  rows.sort((a, b) => a.along - b.along);

  // the ground and its painted surface across the lane, every 2 m, at four stations
  const cuts = [];
  for (const s of [18, 50, 80, 108]) {
    const [cx, cz] = at(s), p = project(cx, cz);
    const h = [], surf = [];
    for (let d = -22; d <= 22; d += 2) {
      const x = cx + p.nx * d, z = cz + p.nz * d;
      h.push(+rt.terrainHeightAt(x, z).toFixed(1));
      const m = rt.terrainMaterialAt(x, z) ?? {};
      const top = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
      surf.push((top && top[1] > 0.55 ? top[0] : (top ? top[0] + "*" : "-")).padEnd(6));
    }
    cuts.push({ s, at: [+cx.toFixed(0), +cz.toFixed(0)], d: "-22..22 step 2", h, surf: surf.join("") });
  }
  return { rows, cuts };
})()`;

const plan = [
  { do: "wait", ms: 8000 },
  { do: "eval", js: `fetch("/scripts/lib/data/track.yml").then((r) => r.text()).then((t) => ({ laneWidth: /width:\\s*(\\d+)/.exec(t.slice(t.indexOf("shortcuts:")))?.[1] }))` },
  { do: "eval", js: PROBE },
];

const out = resolve(ROOT, "tools/sessions/p26-probe.json");
writeFileSync(out, JSON.stringify(plan, null, 1), "utf8");
console.log(`wrote ${out}: ${plan.length} steps`);
