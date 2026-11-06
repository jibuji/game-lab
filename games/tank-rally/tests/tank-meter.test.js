// The turbo meter's freeze contract (scripts/tank.js): full at a grid park and at the GO after it, and
// bit-for-bit still through a help-pause freeze/thaw. The meter lives in the script's per-hull memory
// above the physics, so update() runs on a minimal hull — flat ground, no bodies, a grid slot from the
// real track.yml — and the referee's side of the contract (parkOnGrid's writes) is stated as state.
import { test, expect } from "vitest";
import TRACK from "../scripts/lib/data/track.yml";

globalThis.self = globalThis; // three.webgpu (builtin/tsl, via material-tread) reads `self` at import time
const { onInput, update } = await import("../scripts/tank.js");

const SLOT = TRACK.grid[0];
let clock = 1_000_000;
function hull(id) {
  return {
    id, tags: ["tank"], controller: "p1", forces: {},
    feetPosition: { x: SLOT.x, y: 0.4, z: SLOT.z },
    rotation: { yaw: TRACK.startLine.yaw ?? 0, pitch: 0, roll: 0 },
    velocity: { x: 0, y: 0, z: 0 }, angularVelocity: { x: 0, y: 0, z: 0 },
    state: { slot: 0 },
  };
}
function ctxFor(h) {
  return {
    now: () => clock, self: h,
    place: { state: { race: { phase: "racing" } }, players: [], objects: new Map() },
    world: { files: [] }, objects: new Map(),
    query: () => [], getObject: () => null, spawn: () => "x", destroy: () => {},
    emit: () => {}, random: () => 0.5, log: () => {},
    terrainHeightAt: () => 0, terrainNormalAt: () => ({ x: 0, y: 1, z: 0 }),
  };
}
const frame = (ctx, dt = 0.016) => { clock += dt * 1000; update(ctx, dt); };
const drive = (ctx, boost) => onInput(ctx, { axes: { moveZ: 1, moveX: 0 }, held: boost ? { boost: true } : {} });

test("a help-pause freeze/thaw mid-race leaves the meter unchanged", () => {
  const h = hull("meter-a"), ctx = ctxFor(h);
  drive(ctx, true);
  for (let i = 0; i < 90; i++) frame(ctx);            // 1.44 s of boost: the meter at 0.28
  const drained = h.state.turbo;
  expect(drained).toBeLessThan(0.5);
  drive(ctx, false);
  h.state.frozen = true;                              // the referee's help-pause freeze: no grid park
  for (let i = 0; i < 125; i++) frame(ctx);           // 2 s paused
  expect(h.state.turbo).toBe(drained);                // not 1, not refilled: still the drained meter
  h.state.frozen = false;                             // help closed
  frame(ctx);
  expect(h.state.turbo).toBe(drained);                // the thaw edge grants nothing either
});

test("the meter does not refill while frozen", () => {
  const h = hull("meter-b"), ctx = ctxFor(h);
  drive(ctx, true);
  for (let i = 0; i < 100; i++) frame(ctx);           // the meter at 0.2
  drive(ctx, false);
  h.state.frozen = true;
  for (let i = 0; i < 188; i++) frame(ctx);           // 3 s: 0.375 of passive refill if the meter moved
  expect(h.state.turbo).toBe(0.2);
});

test("a grid park and the GO after it grant a full meter", () => {
  const h = hull("meter-c"), ctx = ctxFor(h);
  drive(ctx, true);
  for (let i = 0; i < 200; i++) frame(ctx);           // drain to empty
  expect(h.state.turbo).toBe(0);
  h.state.frozen = true; h.state.gridPark = true; h.state.turbo = 1;   // what parkOnGrid writes
  frame(ctx);
  expect(h.state.turbo).toBe(1);
  h.state.frozen = false;                             // GO
  frame(ctx);
  expect(h.state.turbo).toBe(1);
  expect(h.state.gridPark).toBe(false);               // the grant is consumed at GO
  h.state.frozen = true; frame(ctx); h.state.frozen = false; frame(ctx); // a help cycle on top of GO
  expect(h.state.turbo).toBeLessThan(1);              // re-grants nothing: it is a drain frame, not a full one
});

test("state.turbo drops every frame under boost at a 100 ms dt", () => {
  const h = hull("meter-d"), ctx = ctxFor(h);
  drive(ctx, true);
  let prev = 1, drops = 0;
  for (let i = 0; i < 20; i++) { frame(ctx, 0.1); if (h.state.turbo < prev) drops++; prev = h.state.turbo; }
  expect(drops).toBe(20);
});
