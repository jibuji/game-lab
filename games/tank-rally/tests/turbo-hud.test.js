import { test, expect } from "vitest";
import render from "../scripts/ui.js";

const NOW = 100000;
const me = { id: "p0", displayName: "Driver0", state: { tankId: "i0", helpOpen: false } };

function ctx(turbo, speed = 12) {
  return {
    now: () => NOW,
    viewport: { w: 1280, h: 720 },
    place: {
      state: {
        race: {
          phase: "racing",
          raceNo: 1,
          startAt: 88000,
          laps: 3,
          standings: [{
            id: "i0", name: "D", color: "#f00", bot: false, pos: 1, lap: 1,
            lapStartAt: 88000, finishedAt: null, bestLap: null, prog: 100,
          }],
        },
        roster: [{ id: "i0", pid: "p0" }],
      },
      objects: {
        i0: { feetPosition: { x: 0, y: 0, z: 0 }, state: { speed, turbo } },
      },
    },
  };
}

test("turbo meter shows filled segments when state.turbo is 1", () => {
  const out = render(ctx(1), me);
  expect((out.match(/class="on"/g) ?? []).length).toBeGreaterThanOrEqual(10);
});

test("turbo meter shows fewer segments when state.turbo is 0.5", () => {
  const out = render(ctx(0.5), me);
  expect((out.match(/class="on"/g) ?? []).length).toBe(5);
});
