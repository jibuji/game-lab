// Referee checks: who is on the grid, in what order the race table is published in, and the place a finisher
// is told it took. Pure — no room, no engine, no client. Run: bun test './.spawn/tests/'
import { test, expect } from "bun:test";

const { judgeGrid, orderStandings } = await (async () => {
  try { return await import("../../places/main/sim.js"); }
  catch (e) { throw new Error(`These tests read the world's .yml files, which needs Bun >= 1.3 for YAML module imports (this is Bun ${Bun.version}). Install one with: npm i -g bun  —  underlying error: ${e.message}`); }
})();

const row = (id, over = {}) => ({ id, name: id, bot: false, lap: 1, next: 0, prog: 0, pos: 0, finishedAt: null, ...over });
const rosterRow = (id, over = {}) => ({ id, bot: false, ...over });

test("rows whose racer has left the roster are dropped", () => {
  const live = judgeGrid([row("a"), row("b"), row("c")], [rosterRow("a"), rosterRow("c")], () => false);
  expect(live.map((s) => s.id)).toEqual(["a", "c"]);
});

test("an empty roster empties the table", () => {
  expect(judgeGrid([row("a"), row("b")], [], () => false)).toEqual([]);
});

test("rows keep the order of the published table, not the roster", () => {
  const live = judgeGrid([row("b"), row("a")], [rosterRow("a"), rosterRow("b")], () => false);
  expect(live.map((s) => s.id)).toEqual(["b", "a"]);
});

test("a racer already across the line is not judged again", () => {
  let calls = 0;
  judgeGrid([row("a", { finishedAt: 5 })], [rosterRow("a")], () => { calls++; return true; });
  expect(calls).toBe(0);
});

test("the first racer across is told place 1, not 0 (the win cue bug)", () => {
  const places = [];
  judgeGrid([row("a"), row("b"), row("c")], [rosterRow("a"), rosterRow("b"), rosterRow("c")], (s, r, finishers) => {
    places.push([s.id, finishers]);
    s.finishedAt = 100;
    return true;
  });
  expect(places).toEqual([["a", 0], ["b", 1], ["c", 2]]);
});

test("three racers crossing in the same tick get 1, 2, 3", () => {
  const places = [];
  judgeGrid([row("a"), row("b"), row("c")], [rosterRow("a"), rosterRow("b"), rosterRow("c")], (s, r, finishers) => {
    places.push(finishers + 1);
    s.finishedAt = 100; // same instant for all three
    return true;
  });
  expect(places).toEqual([1, 2, 3]);
});

test("a racer already counted across still advances the running count", () => {
  const places = [];
  judgeGrid(
    [row("a", { finishedAt: 90 }), row("b"), row("c")],
    [rosterRow("a"), rosterRow("b"), rosterRow("c")],
    (s, r, finishers) => { places.push(finishers + 1); s.finishedAt = 100; return true; },
  );
  expect(places).toEqual([2, 3]); // 'a' was already across from a previous tick
});

test("a judge that does not finish anyone hands out no places", () => {
  const places = [];
  judgeGrid([row("a"), row("b")], [rosterRow("a"), rosterRow("b")], (s, r, finishers) => { places.push(finishers); return false; });
  expect(places).toEqual([0, 0]);
});

// --- the published order ---------------------------------------------------------

test("racers across the line sort by the moment they crossed", () => {
  const rows = [row("a", { finishedAt: 300 }), row("b", { finishedAt: 100 }), row("c", { finishedAt: 200 })];
  expect([...rows].sort((a, b) => orderStandings(a, b, {})).map((s) => s.id)).toEqual(["b", "c", "a"]);
});

test("anyone still on track sorts behind everyone who has finished", () => {
  const rows = [row("running", { lap: 9, next: 9, prog: 900 }), row("done", { finishedAt: 100 })];
  expect([...rows].sort((a, b) => orderStandings(a, b, {})).map((s) => s.id)).toEqual(["done", "running"]);
});

test("on track, the leader is first: lap, then checkpoint, then metres gained", () => {
  const rows = [
    row("third", { lap: 1, next: 2, prog: 300 }),
    row("first", { lap: 2, next: 4, prog: 100 }),
    row("second", { lap: 1, next: 5, prog: 100 }),
  ];
  expect([...rows].sort((a, b) => orderStandings(a, b, {})).map((s) => s.id)).toEqual(["first", "second", "third"]);
});

test("level on lap, checkpoint and progress, the one nearer its next marker leads", () => {
  const tanks = { near: { d: 10 }, far: { d: 90 } };
  const rows = [row("far", { lap: 2, next: 3, prog: 250 }), row("near", { lap: 2, next: 3, prog: 250 })];
  expect([...rows].sort((a, b) => orderStandings(a, b, tanks)).map((s) => s.id)).toEqual(["near", "far"]);
});

test("a racer with no progress yet does not outrank one that has moved", () => {
  const rows = [row("stuck", { lap: 1, next: 1 }), row("moved", { lap: 1, next: 1, prog: 40 })];
  expect([...rows].sort((a, b) => orderStandings(a, b, {})).map((s) => s.id)).toEqual(["moved", "stuck"]);
});