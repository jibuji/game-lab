// p24-line.mjs — the racing line's own speed profile, offline. Runs the REAL scripts/lib/racing-line.js
// against the REAL track.yml + bots.yml, so it says what the line can do before a single browser second
// is spent. Prints the corner-by-corner breakdown and the lap time the profile allows.
//
//   node tools/p24-line.mjs                 the current build
//   node tools/p24-line.mjs --json          machine-readable

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseYaml } from "../runtime/loader/yaml-parse.js";
import { buildPath } from "../scripts/lib/racing-line.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const y = (p) => parseYaml(readFileSync(resolve(ROOT, p), "utf8"));
const B = y("scripts/lib/data/bots.yml");
const T = y("scripts/lib/data/tank.yml");
const TRACK = y("scripts/lib/data/track.yml");

const P = (a) => ({ x: a[0], z: a[1] });
const VMAX = T.turboSpeed ?? 30;
const LOOP = buildPath(TRACK.points.map(P), true, TRACK.width / 2, B.line, VMAX);

// ---- forward-backward pass: the fastest a body could possibly go along this cap profile --------------
// forward under B.accel, backward under B.brake, exactly the two constants bot-drive.js integrates.
const N = LOOP.N, DS = LOOP.DS, cap = Float64Array.from(LOOP.cap);
const vF = new Float64Array(N), vB = new Float64Array(N);
vF[0] = 0;
for (let k = 0; k < N * 4; k++) {                 // two laps of spin-up from a standing start
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const a = B.accel * (1 - 0.5 * Math.min(1, vF[i] / T.topSpeed));
    vF[j] = Math.min(cap[j], Math.sqrt(vF[i] * vF[i] + 2 * a * DS));
  }
}
for (let k = 0; k < N * 4; k++) {
  for (let i = N - 1; i >= 0; i--) {
    const j = (i + 1) % N;
    vB[i] = Math.min(cap[i], Math.sqrt(vB[j] * vB[j] + 2 * B.brake * DS));
  }
}
for (let i = 0; i < N; i++) vF[i] = Math.min(vF[i], vB[i]);

// lap time + the time/segment, once per 2 m sample
let t = 0;
for (let i = 0; i < N; i++) t += DS / Math.max(0.5, vF[i]);
const lapLen = N * DS;

// ---- corner detection: local minima of the cap, grouped --------------------------------------------
const segs = [];
let cur = null;
for (let i = 0; i < N; i++) {
  const a = cap[(i - 6 + N) % N], b = cap[(i + 6) % N], c = cap[i];
  const isMin = c < a - 0.3 && c <= b - 0.3;
  if (isMin) { if (cur && i - cur.i < 12) { cur.i = i; cur.c = Math.min(cur.c, c); } else { if (cur) segs.push(cur); cur = { i, c }; } }
}
if (cur) segs.push(cur);
// radius at each corner, from the cap
const radiusAt = (i) => { const c = cap[i]; return (c * c) / B.line.latAccel; };
// the track point index nearest this line sample (the line is built from the points, so this maps back)
const ptOf = (u) => {
  let best = 0, bd = Infinity;
  for (let k = 0; k < TRACK.points.length; k++) {
    const p = P(TRACK.points[k]); const d = (p.x - LOOP.C[u].x) ** 2 + (p.z - LOOP.C[u].z) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
};

const segsOut = segs.map((s) => {
  // the slow window: every sample within 1.15 m/s of this corner's minimum
  let lo = s.i, hi = s.i;
  for (let k = 0; k < N; k++) { const i = (s.i + k) % N; if (cap[i] <= s.c + 1.15) hi = i; else if (i !== s.i) break; }
  for (let k = 0; k < N; k++) { const i = (s.i - k + N) % N; if (cap[i] <= s.c + 1.15) lo = i; else if (i !== s.i) break; }
  const span = ((hi - lo + N) % N) + 1;
  // the time the whole approach+corner+exit costs, and what it would cost at 20 m/s flat
  let tt = 0; for (let k = 0; k < span; k++) tt += DS / Math.max(0.5, vF[(lo + k) % N]);
  const ideal = (span * DS) / T.topSpeed;
  return { at: Math.round((s.i * DS)), pt: ptOf(s.i), v: +s.c.toFixed(1), r: Math.round(radiusAt(s.i)),
    m: span * DS, sec: +tt.toFixed(1), lost: +(tt - ideal).toFixed(1) };
}).sort((a, b) => b.lost - a.lost);

const out = {
  samples: N, lapLen: +lapLen.toFixed(1), lapSec: +t.toFixed(1), avg: +(lapLen / t).toFixed(2),
  capMin: +Math.min(...cap).toFixed(1), capMax: +Math.max(...cap).toFixed(1),
  atTopShare: +(([...cap].filter((c) => c >= T.topSpeed).length / N) * 100).toFixed(0),
  corners: segsOut,
};
if (process.argv.includes("--json")) console.log(JSON.stringify(out, null, 1));
else {
  console.log(`line: ${out.lapLen} m, ideal lap ${out.lapSec} s = ${out.avg} m/s avg`);
  console.log(`cap: min ${out.capMin}, max ${out.capMax}; ${out.atTopShare}% of the lap is at or above top speed (${T.topSpeed})`);
  console.log(`\n u(m)  pt   v     r(m)  span(m)  sec   lost-vs-flat-20`);
  for (const c of out.corners) console.log(`${String(c.at).padStart(5)} ${String(c.pt).padStart(3)}  ${String(c.v).padStart(5)} ${String(c.r).padStart(5)}  ${String(c.m).padStart(6)}  ${String(c.sec).padStart(5)}  ${String(c.lost).padStart(6)}`);
  const tot = out.corners.reduce((a, c) => a + c.lost, 0);
  console.log(`\ncorners cost ${tot.toFixed(1)} s of the ${out.lapSec.toFixed(1)} s lap (${((tot / out.lapSec) * 100).toFixed(0)}%)`);
}
