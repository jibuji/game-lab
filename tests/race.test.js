// Race lane checks: the track math and the rescue credit rule. Pure — no renderer, no browser.
// Run: npm test
//
// These cover places/main/sim.js and scripts/lib/race-track.js against the real track.yml, so a reshape
// of the circuit that reopens a hole fails here rather than in a race.
import { describe, test, expect } from "vitest";
import TRACK from "../scripts/lib/data/track.yml";
import RACE from "../scripts/lib/data/race.yml";
import * as RT from "../scripts/lib/race-track.js";
import { CP_GAP_MIN, CREDIT_M, LAPS } from "../places/main/sim.js";

const { POINTS, dist, nearestOnTrack, lineFrame, trackProgress, arcOfPoint, lapArc, LOOP_LEN, LINE_S } = RT;

describe("track math", () => {
  test("the suite can read the world's data files", () => {
    expect(TRACK.points?.length).toBeGreaterThan(4);
    expect(LOOP_LEN).toBeGreaterThan(0);
  });

  test("the loop closes and is as long as the design says", () => {
    expect(POINTS.length).toBe(TRACK.points.length);
    expect(LOOP_LEN).toBeGreaterThan(900);
    expect(LOOP_LEN).toBeLessThan(1200);
  });

  test("every checkpoint is a real point on the loop", () => {
    for (const i of TRACK.checkpoints) expect(POINTS[i]).toBeDefined();
  });

  test("nearestOnTrack finds the centreline from a point beside it", () => {
    const n = nearestOnTrack({ x: 5, z: -10 });
    expect(n.on).toBe("loop");
    expect(n.d).toBeLessThan(6);
    expect(Math.abs(n.tz)).toBeGreaterThan(0.9);
  });

  test("the tangent is a unit vector", () => {
    const n = nearestOnTrack({ x: -30, y: 0, z: 120 });
    expect(Math.hypot(n.tx, n.tz)).toBeCloseTo(1, 5);
  });

  test("lineFrame reads ahead of the line on the driving side", () => {
    expect(lineFrame({ x: 0, z: -10 }).along).toBeGreaterThan(0);
    expect(lineFrame({ x: 0, z: 10 }).along).toBeLessThan(0);
    expect(lineFrame({ x: 0, z: -10 }).lateral).toBeCloseTo(0, 5);
    expect(lineFrame({ x: 9, z: -10 }).lateral).toBeCloseTo(9, 5);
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
    expect(Math.abs(lapArc(LOOP_LEN) - lapArc(0))).toBeLessThan(0.001);
  });

  test("dist measures plain metres", () => {
    expect(dist({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(5);
  });
});

// --- the race contract ----------------------------------------------------------------------------
// What a player is promised: six tanks, a countdown that leaves room for three numbers, three laps, and a
// line wide enough to count the whole road. These are the numbers several lanes read, so they are pinned
// here rather than trusted to race.yml alone.

describe("the race contract", () => {
  test("six racers, and the grid has a slot for each of them", () => {
    expect(RACE.racers).toBe(6);
    expect(TRACK.grid.length).toBeGreaterThanOrEqual(RACE.racers);
  });

  test("three laps", () => {
    expect(TRACK.laps).toBe(3);
    expect(LAPS).toBe(3);
  });

  test("there are enough rivals to fill the grid around the player", () => {
    expect(RACE.bots.length).toBeGreaterThanOrEqual(RACE.racers - 1);
    expect(new Set(RACE.bots.map((b) => b.name)).size).toBe(RACE.bots.length);   // no two rivals share a name
  });

  test("the countdown leaves room for 3-2-1 after the ready beat", () => {
    // race.yml counts the whole window from GO back: 4500 ms is a 1.5 s READY beat, then 3, 2, 1.
    expect(RACE.countdownMs).toBeGreaterThanOrEqual(3000 + 500);
  });

  test("the results screen is on for long enough to read, then the next race starts itself", () => {
    expect(RACE.resultsMs).toBeGreaterThan(1000);
    expect(RACE.graceMs).toBeGreaterThanOrEqual(RACE.resultsMs);
  });

  test("the finish line spans the whole road, so nobody is refused a lap off the tarmac", () => {
    expect(RACE.lineHalfWidth).toBeGreaterThanOrEqual(TRACK.width / 2);
  });

  test("a checkpoint is reachable from the road, and a racer cannot skip one by standing still", () => {
    expect(RACE.checkpointRadius).toBeGreaterThan(0);
    expect(RACE.checkpointRadius).toBeLessThan(CP_GAP_MIN);
  });

  test("nobody is ever eliminated: a racer finishes its own race, and a tank waits for a reconnect", () => {
    expect(LAPS).toBe(3);
    expect(RACE.leaveGraceMs).toBeGreaterThan(0);
  });
});

// --- the rescue credit rule -----------------------------------------------------
// A rescue credits checkpoints inside (spot - CREDIT_M, spot]. If that window is ever wider than the
// shortest gap between two checkpoints, one rescue can award two of them.

const CP_ARC = TRACK.checkpoints.map((i) => lapArc(arcOfPoint(i)));

function credited(r, nextStart, credit) {
  let next = nextStart, n = 0;
  while (next < CP_ARC.length && r >= CP_ARC[next] && r - CP_ARC[next] < credit) { next++; n++; }
  return n;
}

describe("the rescue credit rule", () => {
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

  test("the old hand-set window would have allowed two (the regression this guards)", () => {
    let worst = 0;
    for (let step = 0; step < 20000; step++) {
      const r = (step / 20000) * LOOP_LEN;
      for (let next = 0; next < CP_ARC.length; next++) {
        const c = credited(r, next, 160);
        if (c > worst) worst = c;
      }
    }
    expect(worst).toBe(2);
  });
});
