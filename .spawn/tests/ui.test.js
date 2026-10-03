// Race HUD checks. Pure — no room, no engine, no browser. Run: bun test './.spawn/tests/'
//
// The HUD is memoised in three places (how-to-play card, standings board, results table), so these cover both
// that it still renders and that each memo is keyed on everything the block actually reads — a memo that
// misses a dependency shows a stale HUD forever, and one that over-reads throws away the saving.
import { test, expect } from "bun:test";

const { default: render } = await (async () => {
  try { return await import("../../scripts/ui.js"); }
  catch (e) { throw new Error(`These tests read the world's .yml files, which needs Bun >= 1.3 for YAML module imports (this is Bun ${Bun.version}). Install one with: npm i -g bun  —  underlying error: ${e.message}`); }
})();

const NOW = 100000;
const mk = (n = 3) =>
  [...Array(n)].map((_, i) => ({
    id: "i" + i, name: "Driver" + i, color: "#d9483b", bot: i > 0,
    pos: i + 1, lap: 2, next: 4, prog: 400 - i * 10,
    finishedAt: null, time: null, bestLap: 55210, lapStartAt: 90000,
  }));

function ctxWith(standings, raceOver = {}) {
  const roster = standings.map((s) => ({ id: s.id, name: s.name, bot: s.bot, pid: s.id === "i0" ? "p0" : null }));
  return {
    now: () => NOW,
    place: {
      state: { race: { phase: "racing", raceNo: 7, startAt: 88000, laps: 3, nextAt: NOW + 4000, resultsAt: NOW - 1000, winner: null, standings, ...raceOver }, roster },
      objects: Object.fromEntries(standings.map((s) => [s.id, { feetPosition: { x: 10, y: 0, z: 20 }, state: {} }])),
    },
  };
}
const me = { id: "p0", displayName: "Driver0", state: { tankId: "i0", helpOpen: true } };

test("the HUD renders a full race screen", () => {
  const s = mk();
  const out = render(ctxWith(s), me);
  expect(typeof out).toBe("string");
  expect(out.length).toBeGreaterThan(200);
  expect(out).toContain("HOW TO PLAY");
  expect(out).toContain("first across the line wins");
  expect(out).toContain("<svg"); // minimap
});

test("every racer appears on the board", () => {
  const s = mk(6);
  const out = render(ctxWith(s), me);
  for (const r of s) expect(out).toContain(r.name);
});

test("the board is byte-identical on a re-render with nothing changed", () => {
  const s = mk();
  expect(render(ctxWith(s), me)).toBe(render(ctxWith(s), me));
});

test("the board is rebuilt when the order changes", () => {
  const s = mk();
  const before = render(ctxWith(s), me);
  const t = s[2]; s[2] = s[0]; s[0] = t; // swap first and third
  expect(render(ctxWith(s), me)).not.toBe(before);
});

test("the how-to-play card can be dismissed and comes back", () => {
  const s = mk();
  const open = render(ctxWith(s), me);
  const closed = render(ctxWith(s), { ...me, state: { ...me.state, helpOpen: false } });
  expect(open).toContain("first across the line wins");
  expect(closed).not.toContain("first across the line wins");
  expect(closed).toContain("sendAction('help')"); // the ? toggle is still offered
});

test("the card lists every item the race hands out", () => {
  const out = render(ctxWith(mk()), me);
  for (const item of ["TURBO BOOST", "HOMING SHELL", "MINE", "OIL SLICK", "SHIELD", "SMOKE"]) {
    expect(out).toContain(item);
  }
});

test("a room waiting on racers says so, and says it differently with and without a tank", () => {
  const s = mk();
  // a viewer who already has a tank is told the room is waiting for racers
  expect(render(ctxWith(s, { phase: "waiting" }), me)).toContain("WAITING FOR RACERS");
  // a viewer on no grid slot at all is told the tanks are still rolling out
  const stranger = { id: "pX", displayName: "Guest", state: { helpOpen: true } };
  expect(render(ctxWith(s, { phase: "waiting" }), stranger)).toContain("ROLLING OUT THE TANKS");
});

test("the results table appears once the race is done", () => {
  const s = mk();
  s.forEach((r, i) => { r.finishedAt = NOW - (3000 - i * 500); r.time = 175000 - i * 1000; });
  const out = render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i0" }), me);
  expect(out).toContain("RESULTS");
  expect(out).toContain("BEST LAP");
});

test("the results table is rebuilt when a time changes", () => {
  const s = mk();
  s.forEach((r, i) => { r.finishedAt = NOW; r.time = 175000 - i * 1000; });
  const before = render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i0" }), me);
  s[0].time -= 750;
  expect(render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i0" }), me)).not.toBe(before);
});

test("a field the results table does not read does not invalidate its memo", () => {
  const s = mk();
  s.forEach((r, i) => { r.finishedAt = NOW; r.time = 175000 - i * 1000; });
  const before = render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i0" }), me);
  // race.winner is never read by results(): changing it must not throw the cache away
  expect(render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i5" }), me)).toBe(before);
});