// No fence stands on the racing surface.
//
// The paddock fences are authored in the scene cells as world-space segments (feetPosition + yaw +
// len, rails centred on that line). When the road widened to 20 m (2026-09-30) the west start/finish
// line and the southeast elbow line were left standing inside the asphalt: the tank drove through
// fence rails lying across the racing line (issue #30). This gate keeps every scripted fence half a
// metre clear of every drivable lane's edge — the fence's own half-thickness (0.15 m) and the graded
// verge live in that margin, and the tightest surviving fences sit 0.9–1.9 m off the edge by intent.
// The gully shortcut is a lane too: its own half-width gates it, and fence-se-w-0's rail once crossed
// its centreline right under the SHORTCUT gate.

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseYaml } from "../runtime/loader/yaml-parse.js";
import { parseScene } from "../runtime/loader/tree.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CELL_DIR = join(ROOT, "places/main/cells");

const track = parseYaml(readFileSync(join(ROOT, "scripts/lib/data/track.yml"), "utf8"));
const circuit = parseYaml(readFileSync(join(ROOT, "scripts/lib/data/circuit.yml"), "utf8"));
const half = track.width / 2;

// Every lane a tank can drive gates the fences beside it: the closed loop at track.width, each
// shortcut at its own width (same per-lane contract road-lines.js and bot-drive.js read).
const LANES = [
  { name: "loop", pts: track.points, half, closed: true },
  ...(track.shortcuts ?? []).map((sc) => ({ name: sc.name, pts: sc.points, half: (sc.width ?? 8) / 2, closed: false })),
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));

function pointSegment(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1]];
  const L2 = d[0] * d[0] + d[1] * d[1];
  const t = L2 ? clamp01(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L2) : 0;
  const c = [a[0] + t * d[0], a[1] + t * d[1]];
  return Math.hypot(p[0] - c[0], p[1] - c[1]);
}

function segmentDistance(p, r, q, s) {
  // min distance between segments [p,r] and [q,s]: the four endpoint-vs-segment candidates cover
  // every clamped case, the joint solve covers interior-interior
  let best = Infinity;
  for (const [pt, a, b] of [[p, q, s], [r, q, s], [q, p, r], [s, p, r]]) {
    best = Math.min(best, pointSegment(pt, a, b));
  }
  const d1 = [r[0] - p[0], r[1] - p[1]], d2 = [s[0] - q[0], s[1] - q[1]];
  const w = [p[0] - q[0], p[1] - q[1]];
  const A = d1[0] * d1[0] + d1[1] * d1[1], E = d2[0] * d2[0] + d2[1] * d2[1];
  const B = d1[0] * w[0] + d1[1] * w[1], F = d2[0] * w[0] + d2[1] * w[1];
  const C = d1[0] * d2[0] + d1[1] * d2[1];
  const den = A * E - C * C;
  if (den !== 0) {
    const sc = (C * F - B * E) / den, tc = (A * F - B * C) / den;
    if (sc > 0 && sc < 1 && tc > 0 && tc < 1) {
      const cx = p[0] + sc * d1[0] - q[0] - tc * d2[0];
      const cz = p[1] + sc * d1[1] - q[1] - tc * d2[1];
      best = Math.min(best, Math.hypot(cx, cz));
    }
  }
  return best;
}

function fences() {
  const out = [];
  for (const file of readdirSync(CELL_DIR).filter((f) => f.endsWith(".scene"))) {
    const cell = parseScene(readFileSync(join(CELL_DIR, file), "utf8"), file);
    for (const obj of Object.values(cell.objects)) {
      if (obj?.primitive?.script !== "scripts/gen/fence.js") continue;
      const f = obj.feetPosition;
      const yaw = ((obj.rotation?.yaw ?? 0) * Math.PI) / 180;
      const len = obj.primitive.params?.len ?? 8;
      const dx = (Math.cos(yaw) * len) / 2, dz = (-Math.sin(yaw) * len) / 2;
      out.push({ id: obj.id, cell: file, a: [f.x - dx, f.z - dz], b: [f.x + dx, f.z + dz] });
    }
  }
  return out;
}

describe("fence clearance to the racing line", () => {
  it("the track data carries every lane this gate measures", () => {
    expect(track.points.length).toBeGreaterThan(8);
    expect(half).toBeGreaterThan(5);
    expect(track.shortcuts?.length ?? 0).toBeGreaterThan(0);
    expect(LANES.length).toBeGreaterThan(1);
  });

  it("the drawn carriageway edge agrees with the track contract this gate measures", () => {
    // the road is drawn from circuit.yml's road.half; the gate measures track.width. They answer the
    // same edge, so they must move together or the gate polices a road the player no longer sees.
    expect(circuit.road.half).toBe(half);
  });

  it("every fence sits clear of the asphalt", () => {
    const fs = fences();
    // an empty offenders list proves nothing when no fence was measured
    expect(fs.length).toBeGreaterThan(0);
    const offenders = [];
    for (const f of fs) {
      for (const lane of LANES) {
        const last = lane.closed ? lane.pts.length : lane.pts.length - 1;
        const clear = lane.half + 0.5;
        let min = Infinity;
        for (let i = 0; i < last; i++) {
          const b = lane.pts[lane.closed ? (i + 1) % lane.pts.length : i + 1];
          min = Math.min(min, segmentDistance(f.a, f.b, lane.pts[i], b));
        }
        if (min <= clear) offenders.push(`${f.id} (${f.cell}): ${min.toFixed(2)} m from the ${lane.name} centreline, needs > ${clear} m`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
