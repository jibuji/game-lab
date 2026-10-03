// Race lane checks: the track math and the rescue credit rule. Pure — no room, no engine, no client.
// Run: bun test .spawn/tests/
//
// These cover places/main/sim.js and scripts/lib/race-track.js against the real track.yml, so a reshape of
// the circuit that reopens a hole fails here rather than in a race.
import { test, expect } from "bun:test";
import TRACK_YAML from "../../scripts/lib/data/track.yml";

// These tests import the world's own modules, and those modules import scripts/lib/data/*.yml. That needs a
// Bun with YAML module imports (1.3+). Older Bun resolves a .yml to an empty object and the failure surfaces as
// a baffling "TRACK.points is undefined" from deep inside the game, so say what is actually wrong here instead.
const RT = await (async () => {
  try { return await import("../../scripts/lib/race-track.js"); }
  catch (e) { throw new Error(`These tests read the world's .yml files, which needs Bun >= 1.3 for YAML module imports (this is Bun ${Bun.version}). Install one with: npm i -g bun  —  underlying error: ${e.message}`); }
})();
const SIM = await (async () => {
  try { return await import("../../places/main/sim.js"); }
  catch (e) { throw new Error(`These tests read the world's .yml files, which needs Bun >= 1.3 for YAML module imports (this is Bun ${Bun.version}). Install one with: npm i -g bun  —  underlying error: ${e.message}`); }
})();
const { POINTS, dist, nearestOnTrack, lineFrame, trackProgress, arcOfPoint, lapArc, LOOP_LEN, LINE_S } = RT;
const { CP_GAP_MIN, CREDIT_M } = SIM;
const TRACK = TRACK_YAML;

test("the suite can read the world's data files", () => {
  expect(TRACK.points?.length).toBeGreaterThan(4);
  expect(LOOP_LEN).toBeGreaterThan(0);
});

const CPS = TRACK.checkpoints;
const CP_ARC = CPS.map((i) => lapArc(arcOfPoint(i)));

test("the loop closes and is as long as the design says", () => {
  expect(POINTS.length).toBe(TRACK.points.length);
  expect(LOOP_LEN).toBeGreaterThan(900);
  expect(LOOP_LEN).toBeLessThan(1200);
});

test("every checkpoint is a real point on the loop", () => {
  for (const i of CPS) expect(POINTS[i]).toBeDefined();
});

test("nearestOnTrack finds the centreline from a point beside it", () => {
  const p = { x: 5, z: -10 };
  const n = nearestOnTrack(p);
  expect(n.on).toBe("loop");
  expect(n.d).toBeLessThan(6); // 5 m off a point that sits on the centreline
  expect(Math.abs(n.tz)).toBeGreaterThan(0.9); // heading is roughly along -Z there
});

test("the tangent is a unit vector", () => {
  const n = nearestOnTrack({ x: -30, y: 0, z: 120 });
  expect(Math.hypot(n.tx, n.tz)).toBeCloseTo(1, 5);
});

test("lineFrame reads ahead of the line on the driving side", () => {
  // startLine faces -Z, so -Z is past the line and +Z is behind it
  expect(lineFrame({ x: 0, z: -10 }).along).toBeGreaterThan(0);
  expect(lineFrame({ x: 0, z: 10 }).along).toBeLessThan(0);
  expect(lineFrame({ x: 0, z: -10 }).lateral).toBeCloseTo(0, 5);
  expect(lineFrame({ x: 9, z: -10 }).lateral).toBeCloseTo(9, 5); // lateral is +x with yaw 0 (rx = -fz = 1)
});

test("lapArc is 0 at the start line and wraps into 0..LOOP_LEN", () => {
  expect(lapArc(LINE_S)).toBeCloseTo(0, 3);
  for (const p of POINTS) {
    const a = lapArc(trackProgress(p).s);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(LOOP_LEN);
  }
});

test("lapArc agrees with the track length for the whole loop", () => {
  const before = lapArc(0);
  const after = lapArc(LOOP_LEN);
  expect(Math.abs(after - before)).toBeLessThan(0.001);
});

test("dist measures plain metres", () => {
  expect(dist({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(5);
});

// --- the rescue credit rule -----------------------------------------------------
// A rescue credits checkpoints inside (spot - CREDIT_M, spot]. If that window is ever wider than the
// shortest gap between two checkpoints, one rescue can award two of them.

function credited(r, nextStart, credit) {
  let next = nextStart, n = 0;
  while (next < CP_ARC.length && r >= CP_ARC[next] && r - CP_ARC[next] < credit) { next++; n++; }
  return n;
}

test("the credit window never exceeds the shortest gap between checkpoints", () => {
  expect(CREDIT_M).toBeLessThanOrEqual(CP_GAP_MIN);
  expect(CREDIT_M).toBeGreaterThan(0);
});

test("no spot on the circuit can be credited two checkpoints by one rescue", () => {
  let worst = 0;
  for (let step = 0; step < 20000; step++) {
    const r = (step / 20000) * LOOP_LEN;
    for (let next = 0; next < CP_ARC.length; next++) {
      const c = credited(r, next, CREDIT_M);
      if (c > worst) worst = c;
    }
  }
  expect(worst).toBe(1);
});

test("the old hand-set window would have allowed two (this is the regression we fixed)", () => {
  let worst = 0;
  for (let step = 0; step < 20000; step++) {
    const r = (step / 20000) * LOOP_LEN;
    for (let next = 0; next < CP_ARC.length; next++) {
      const c = credited(r, next, 160);
      if (c > worst) worst = c;
    }
  }
  expect(worst).toBe(2); // documents why the constant is now derived
});