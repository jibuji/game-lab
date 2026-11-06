import { test, expect } from "vitest";
import { raceNow, syncHelpPause, cardOpen } from "../places/main/sim.js";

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
