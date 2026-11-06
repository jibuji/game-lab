import { test, expect } from "vitest";
import { raceNow, syncHelpPause, cardOpen, tick } from "../places/main/sim.js";
import TRACK from "../scripts/lib/data/track.yml";

test("raceNow subtracts accumulated and open help pauses", () => {
  const race = { phase: "racing", pauseAccum: 5000, helpPaused: true, pauseOpenAt: 20_000 };
  expect(raceNow(race, 23_000)).toBe(15_000);
  race.helpPaused = false;
  race.pauseOpenAt = null;
  expect(raceNow(race, 23_000)).toBe(18_000);
});

test("syncHelpPause freezes the race clock while help is open mid-race", () => {
  const race = { phase: "racing", pauseAccum: 0 };
  const players = [{ state: { helpOpen: true } }];
  expect(cardOpen(players)).toBe(true);
  expect(syncHelpPause(race, players, 10_000)).toBe(true);
  expect(raceNow(race, 12_000)).toBe(10_000);
  players[0].state.helpOpen = false;
  expect(syncHelpPause(race, players, 15_000)).toBe(false);
  expect(race.pauseAccum).toBe(5000);
  expect(raceNow(race, 20_000)).toBe(15_000);
});

// The freeze the help card engages covers "racing" AND "finished", so the thaw on close must cover both
// too — a field left parked on the results screen loses every straggler's finish to the next countdown.
// Drives the referee's real tick() on a fake place, referee.test.js's fake style.
test("closing help during the results screen unfreezes the field", () => {
  const grid = (id, slot) => ({ id, slot, name: id, color: "#f00", bot: slot > 0, pid: slot === 0 ? "p0" : null });
  const mk = (id, slot) => {
    const g = TRACK.grid[slot];
    return { id, controller: slot === 0 ? "p0" : null,
      feetPosition: { x: g.x, y: 0, z: g.z }, rotation: { yaw: 0 }, velocity: { x: 0, y: 0, z: 0 },
      state: { frozen: false, ...(slot > 0 ? { arcade: true, bot: true } : {}) } };
  };
  const objs = { "fz-me": mk("fz-me", 0), "fz-b1": mk("fz-b1", 1), "fz-b2": mk("fz-b2", 2) };
  let now = 5_000_000;
  const row = (id, finishedAt) => ({ id, name: id, color: "#f00", bot: id !== "fz-me", pid: id === "fz-me" ? "p0" : null,
    lap: 3, next: 0, pos: 0, finishedAt, time: finishedAt != null ? 59_000 : null, lapStartAt: now - 2000,
    lastLap: null, bestLap: null, finalLapAt: null, wrongWay: false, crossing: null, prog: 100 });
  const players = [{ id: "p0", displayName: "P", state: { tankId: "fz-me", helpOpen: true } }];
  const ctx = {
    now: () => now, self: null,
    place: {
      state: {
        roster: [grid("fz-me", 0), grid("fz-b1", 1), grid("fz-b2", 2)],
        race: { phase: "finished", raceNo: 1, goAt: now - 60_000, startAt: now - 60_000, laps: 3,
          winner: "fz-b1", finishAt: now - 1000, resultsAt: now + 20_000, nextAt: null,
          standings: [row("fz-b1", now - 1000), row("fz-me", null), row("fz-b2", null)] },
      },
      players,
    },
    world: { files: ["templates/tank.js", "scripts/tank.js"] },
    getObject: (id) => objs[id] ?? null, query: () => [], destroy: () => {}, spawn: () => "x",
    emit: () => {}, log: () => {},
  };
  tick(ctx);
  expect(ctx.place.state.race.helpPaused).toBe(true);
  expect(objs["fz-me"].state.frozen).toBe(true);      // the card freezes the results screen too
  players[0].state.helpOpen = false; now += 100;
  tick(ctx);
  expect(objs["fz-me"].state.frozen).toBe(false);     // and closing it releases everyone still out there
  expect(objs["fz-b2"].state.frozen).toBe(false);
});
