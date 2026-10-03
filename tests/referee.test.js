// Referee checks: who is on the grid, in what order the race table is published in, and the place a
// finisher is told it took. Pure — no renderer, no browser. Run: npm test
import { describe, test, expect } from "vitest";
import RACE from "../scripts/lib/data/race.yml";
import TRACK from "../scripts/lib/data/track.yml";
import {
  judgeGrid, orderStandings, firstAcross, wrongWayStep, tankIds, sweepOrphans, playerRacerIds, soleController, spareBots,
} from "../places/main/sim.js";

const row = (id, over = {}) => ({ id, name: id, bot: false, lap: 1, next: 0, prog: 0, pos: 0, finishedAt: null, ...over });
const rosterRow = (id, over = {}) => ({ id, bot: false, ...over });

// --- the grid is exactly the field size, and never more ----------------------------------------------

const racer = (id, over = {}) => rosterRow(id, { bot: true, pid: null, slot: 0, ...over });
const me = (id, over = {}) => rosterRow(id, { bot: false, pid: "p0", slot: 3, ...over });

describe("the grid size", () => {
  test("the race is six racers over three laps", () => {
    expect(RACE.racers).toBe(6);
    expect(TRACK.laps).toBe(3);
  });

  test("a full grid of six is trimmed by nobody", () => {
    const rows = [me("p"), ...["a", "b", "c", "d", "e"].map((n) => racer(n))];
    expect(spareBots(rows, RACE.racers)).toEqual([]);
  });

  test("an over-full grid gives its spare bots up, never its player", () => {
    const rows = [me("p"), ...["a", "b", "c", "d", "e", "f", "g"].map((n) => racer(n))];
    expect(spareBots(rows, RACE.racers)).toEqual(["g", "f"]);
    expect(rows.length - spareBots(rows, RACE.racers).length).toBe(6);
    expect(spareBots(rows, RACE.racers)).not.toContain("p");
  });

  test("two players fill two of the six slots, and no bot is trimmed for them", () => {
    const rows = [me("p1", { pid: "p1" }), me("p2", { pid: "p2" }), ...["a", "b", "c", "d"].map((n) => racer(n))];
    expect(spareBots(rows, RACE.racers)).toEqual([]);
    expect(rows.length).toBe(6);
  });
});

describe("the orphan sweep", () => {
  const tank = (id) => ({ id, tags: ["tank", "racer"], state: { raceOwned: true } });

  test("it never spreads ctx.place.objects, which is not iterable", () => {
    // the runtime's object table answers ids but has no length: spreading it throws, which used to abort
    // the whole tick and lose the roster write — the next tick then spawned the entire field a second time
    const ctx = {
      place: { objects: new Proxy({}, { get: (t, k) => (typeof k === "string" ? t[k] : undefined) }) },
      self: null, destroyed: [],
      query: () => ["o-3"], getObject: () => tank("o-3"), destroy(id) { this.destroyed.push(id); },
    };
    expect(() => sweepOrphans(ctx, [])).not.toThrow();
  });

  test("a tank the roster lost is destroyed, a tank on the roster is kept", () => {
    const tanks = ["o-3", "o-4", "o-5"].map(tank);
    const ctx = {
      self: null,
      query: (sel) => tanks.filter((t) => sel.tags.every((x) => t.tags.includes(x))).map((t) => t.id),
      getObject: (id) => tanks.find((t) => t.id === id) ?? null,
      destroyed: [], destroy(id) { this.destroyed.push(id); },
    };
    expect(sweepOrphans(ctx, ["o-4"])).toEqual(["o-3", "o-5"]);
    expect(ctx.destroyed).toEqual(["o-3", "o-5"]);
  });

  test("twelve tanks on a six-tank grid lose exactly the six the roster never claimed", () => {
    const all = Array.from({ length: 12 }, (_, i) => tank(`o-${i + 3}`));
    const roster = all.slice(6).map((t) => t.id);          // the second spawn won the roster
    const ctx = {
      self: null,
      query: (sel) => all.filter((t) => sel.tags.every((x) => t.tags.includes(x))).map((t) => t.id),
      getObject: (id) => all.find((t) => t.id === id) ?? null,
      destroyed: [], destroy(id) { this.destroyed.push(id); },
    };
    expect(sweepOrphans(ctx, roster)).toEqual(all.slice(0, 6).map((t) => t.id));
    expect(ctx.destroyed.length).toBe(6);
  });

  test("a tank that is not the ctx's own object is still swept", () => {
    const me0 = { id: "o-9", tags: ["tank", "racer"], state: { raceOwned: true } };
    const ctx = { self: me0, query: () => [], getObject: () => me0, destroyed: [], destroy(id) { this.destroyed.push(id); } };
    expect(tankIds(ctx)).toContain("o-9");                // ctx.query skips self; the sweep must not
    expect(sweepOrphans(ctx, [])).toEqual(["o-9"]);
  });
});

describe("the controller", () => {
  // the handles are one object per id, so a write the referee makes is visible afterwards
  const ctxOver = (ctrl) => {
    const tanks = Object.fromEntries(Object.keys(ctrl).map((id) => [id, { id, controller: ctrl[id] }]));
    return { self: null, getObject: (id) => tanks[id] ?? null, tanks };
  };

  test("the player's tank is the only racer that keeps a controller", () => {
    const roster = [me("o-9"), racer("o-10"), racer("o-11")];
    const ctx = ctxOver({ "o-9": "p0", "o-10": "p0", "o-11": null }); // two objects claim the player
    expect(soleController(ctx, roster, new Set(["p0"]))).toEqual(["o-10"]);
    expect(ctx.tanks["o-9"].controller).toBe("p0");
    expect(ctx.tanks["o-10"].controller).toBeNull();
  });

  test("with nobody here, no tank is controlled", () => {
    const roster = [me("o-9"), racer("o-10")];
    const ctx = ctxOver({ "o-9": "p0", "o-10": null });
    expect(soleController(ctx, roster, new Set())).toEqual(["o-9"]);
    expect(ctx.tanks["o-9"].controller).toBeNull();
    expect(playerRacerIds(roster, new Set())).toEqual([]);
  });

  test("the player's racer is the human one, and there is only one of them", () => {
    const roster = [racer("o-3"), me("o-9"), racer("o-10")];
    expect(playerRacerIds(roster, new Set(["p0"]))).toEqual(["o-9"]);
  });
});

describe("first across the line", () => {
  const crossing = (id, at, along) => row(id, { crossing: { at, along } });

  test("two tanks crossing in the same tick are ordered by the line, not by the table", () => {
    const rows = [crossing("behind", 1000, 3), crossing("ahead", 1000, 9)];
    expect(firstAcross(rows).map((s) => s.id)).toEqual(["ahead", "behind"]);
  });

  test("the tank that sat past the line first wins even if it is further back now", () => {
    const rows = [crossing("sat", 900, 2), crossing("just", 1000, 9)];
    expect(firstAcross(rows).map((s) => s.id)).toEqual(["sat", "just"]);
  });

  test("one crossing on its own is itself", () => {
    expect(firstAcross([crossing("solo", 1000, 4)]).map((s) => s.id)).toEqual(["solo"]);
  });
});

describe("wrong way", () => {
  // the segment at the start line runs north: tangent (0,-1). 1 m per tick at 0.1 s = 10 m/s.
  const back = (wrong) => wrongWayStep(wrong, 0, 1, 1, 0.1, 0, -1, 8);   // moving south, against the track
  const fwd = (wrong) => wrongWayStep(wrong, 0, -1, 1, 0.1, 0, -1, 8);  // moving north, with it

  test("driving against the track for the whole window raises the flag", () => {
    let w = 0;
    for (let i = 0; i < 8; i++) w = back(w);
    expect(w).toBeGreaterThanOrEqual(8);
  });

  test("driving with the race never raises it", () => {
    let w = 0;
    for (let i = 0; i < 20; i++) w = fwd(w);
    expect(w).toBe(0);
  });

  test("a crawl is not going backwards", () => {
    // lining up a shot at a rival: 0.2 m a tick is under the 4 m/s floor
    let w = 0;
    for (let i = 0; i < 20; i++) w = wrongWayStep(w, 0, 0.02, 0.02, 0.1, 0, -1, 8);
    expect(w).toBe(0);
  });

  test("the flag winds down as soon as the racer turns round", () => {
    let w = 0;
    for (let i = 0; i < 8; i++) w = back(w);
    w = fwd(w);
    expect(w).toBe(6);
  });

  test("a long fight against the track is capped, so it cannot latch on", () => {
    let w = 0;
    for (let i = 0; i < 60; i++) w = back(w);
    expect(w).toBe(16);
  });
});

// --- the race table -----------------------------------------------------------------------------

describe("the race table", () => {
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

  test("the first racer across is told place 1, not 0", () => {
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
      s.finishedAt = 100;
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
    expect(places).toEqual([2, 3]);
  });

  test("a judge that does not finish anyone hands out no places", () => {
    const places = [];
    judgeGrid([row("a"), row("b")], [rosterRow("a"), rosterRow("b")], (s, r, finishers) => { places.push(finishers); return false; });
    expect(places).toEqual([0, 0]);
  });
});

describe("the published order", () => {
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
});
