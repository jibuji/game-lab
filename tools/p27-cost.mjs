// p27-cost.mjs — what a rescue costs, in metres of ground and seconds of lap time, over the whole circuit.
// No browser: the rule is the referee's own exported arithmetic, run against the real track.yml and race.yml.
//
//   node tools/p27-cost.mjs
//
// Two rules are compared on the same synthetic incident, at every metre of the circuit:
//   OLD — the snap is the projection recorded at the last noticed gain, which is what the game did before
//         2026-10-02. It is a fixed point: the hull slides along the bank and keeps counting metres while the
//         spot stands still, so the drag grows without bound and never resets.
//   NEW — snapTarget(), the rule that shipped: never back more than gainM, never forward more than nudgeM
//         beyond what the racer has earned, and a snap that bought nothing is followed by another nudge.
// The incident is a hull 19 m off the centreline (the north bank) that has been there long enough for the
// referee to fire, slid 25 m further along the line while it sat there, then snapped, and then — because a
// player who is still stuck is still stuck — snapped again.

import { POINTS, dist, nearestOnTrack, lapArc, LOOP_LEN } from "../scripts/lib/race-track.js";
import RACE from "../scripts/lib/data/race.yml";
import TRACK from "../scripts/lib/data/tank.yml";
import { snapTarget } from "../places/main/sim.js";

const R = RACE.rescue;
const GAIN = R.gainM, NUDGE = R.nudgeM, V0 = TRACK.topSpeed, ACC = 10.5; // m/s^2, tank.yml driveCap, measured 0->21.9 in 2.2 s
const V_EXIT = R.exitSpeed;

// the old rule, verbatim: a fixed point recorded at the last noticed gain
function oldSnap(spotProg) { return spotProg; }

function incident(spotProg, slideM) {
  // the racer earned `spotProg`, slid `slideM` further along the line while stranded off the road, and the
  // referee fires. `slideM` is the ground it actually covered — a hull on a bank keeps counting arc.
  const prog = spotProg + slideM;
  const oldBack = prog - oldSnap(spotProg);
  const newBack = prog - snapTarget({ spotProg, prog, best: spotProg + slideM, lastSnapProg: null });
  return { oldBack, newBack };
}

const rows = [];
for (let a = 0; a < LOOP_LEN; a += 1) {
  for (const slide of [5, 15, 25, 40, 60, 90]) {
    const r = incident(a, slide);
    rows.push({ a, slide, ...r });
  }
}
const stat = (k) => {
  const v = rows.map((r) => r[k]);
  return { min: Math.min(...v), max: Math.max(...v), mean: +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2) };
};
const cost = (metres) => +((Math.max(0, metres) / V0) + Math.max(0, (V0 - V_EXIT)) / ACC).toFixed(2);

console.log("== the rescue rule over the whole circuit (n=%d incidents) ==", rows.length);
console.log("OLD  metres given back:", JSON.stringify(stat("oldBack")));
console.log("NEW  metres given back:", JSON.stringify(stat("newBack")));
console.log(`OLD  cost at the worst incident: ${cost(Math.max(...rows.map((r) => r.oldBack)))} s`);
console.log(`NEW  cost at the worst incident: ${cost(Math.max(...rows.map((r) => r.newBack)))} s`);
console.log(`NEW  cost at the median incident: ${cost(stat("newBack").mean)} s`);

// the repeated case: a hull that cannot leave is snapped again and again. The two rules are tracked
// separately, because they would otherwise share the counter and quietly flatter each other.
function repeated(spotProg, slideM, times) {
  const oldBack = [], newBack = [];
  let oProg = spotProg + slideM, nProg = oProg, earned = spotProg, lastSnap = null;
  for (let i = 0; i < times; i++) {
    oldBack.push(oProg - oldSnap(spotProg));                        // the hull does not move after being put down
    const t = snapTarget({ spotProg, prog: nProg, best: earned, lastSnapProg: lastSnap });
    newBack.push(nProg - t);
    lastSnap = t; nProg = t;                                        // the nudge is spent, and `earned` does NOT move
  }
  return { oldBack, newBack };
}
const rep = repeated(300, 25, 12);
console.log("\n== a hull that cannot leave, snapped twelve times ==");
console.log("OLD  metres given back each time:", rep.oldBack.map((v) => v.toFixed(0)).join(" "));
console.log("NEW  metres given back each time:", rep.newBack.map((v) => v.toFixed(0)).join(" "));
console.log("OLD  distinct arcs it was put down at: 1 — the last noticed gain, forever, while the counter climbs");
console.log(`NEW  total ground ever given forward: ${(rep.newBack.reduce((s, v) => s - v, 0)).toFixed(0)} m over twelve rescues`);

// the seconds, stated the way a player feels them
const sec = (metres) => cost(metres);
console.log("\n== seconds of lap time ==");
console.log(`speed the hull had: ${V0} m/s (tank.yml topSpeed); the snap hands it back at ${V_EXIT} m/s`);
console.log(`measured 0 -> 21.9 m/s in 2.2 s, so ~${ACC} m/s^2: regaining top speed costs ${((V0 - V_EXIT) / ACC).toFixed(2)} s`);
console.log(`worst OLD incident: ${sec(Math.max(...rows.map((r) => r.oldBack)))} s`);
console.log(`worst NEW incident: ${sec(Math.max(...rows.map((r) => r.newBack)))} s`);
console.log(`repeated OLD: every rescue gives back the same ${rep.oldBack[0]} m and the racer never advances`);
console.log(`repeated NEW: ${sec(rep.newBack[0])} s on the first, ${sec(rep.newBack.at(-1))} s once the nudge is spent, and constant after`);
