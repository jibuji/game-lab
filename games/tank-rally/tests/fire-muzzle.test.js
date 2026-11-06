// Issue #17 / PR #21: bore() must spawn from the muzzle in WORLD space.
// ctx.getObject / child() returns a handle; feetPosition is worldFeet(raw), not the hull-local
// storage gun() writes. A stub that hands bore() a raw local point blesses a second compose
// (add(hull, rotate(hull, local))) that is a regression on the live path (PR #21).
import { test, expect } from "vitest";
import { add, rotate } from "../runtime/builtins/vec3.js";
import { handle, worldFeet } from "../runtime/engine/world.js";
import T from "../scripts/lib/data/tank.yml";

globalThis.self = globalThis; // three.webgpu (via tank.js) reads `self` at import time
const { onInput } = await import("../scripts/tank.js");

const HULL = { x: 40, y: 0.4, z: -80 };
const LOCAL_MANTLET = { x: 0, y: 1.47, z: -1.35 };
const BARREL_LEN = -1.35 - T.muzzle.z; // 3.5 m, same as scripts/tank.js

function make(id, { yaw = 0, local = LOCAL_MANTLET } = {}) {
  const hull = {
    id, tags: ["tank"], controller: "p1", forces: {},
    feetPosition: { ...HULL },
    rotation: { yaw, pitch: 0, roll: 0 },
    velocity: { x: 0, y: 0, z: 0 }, angularVelocity: { x: 0, y: 0, z: 0 },
    state: {}, parent: null, children: [],
  };
  const barrel = {
    id: `${hull.id}/barrel`,
    feetPosition: { ...local },
    rotation: { yaw, pitch: 0, roll: 0 },
    parent: hull, children: [],
  };
  hull.children = [barrel];
  const rt = {};
  const selfH = handle(hull, rt);
  const barrelH = handle(barrel, rt);
  let shell = null;
  const ctx = {
    now: () => 1_000_000,
    self: selfH,
    place: { state: { race: { phase: "racing" } }, players: [], objects: new Map() },
    world: { files: [] }, objects: new Map(),
    query: () => [],
    getObject: (oid) => (oid === barrel.id ? barrelH : oid === hull.id ? selfH : null),
    spawn: (spec) => { if ((spec.tags ?? []).includes("shell")) shell = spec; return "shell-1"; },
    destroy: () => {}, emit: () => {}, random: () => 0.5, log: () => {},
    terrainHeightAt: () => 0, terrainNormalAt: () => ({ x: 0, y: 1, z: 0 }),
  };
  return { hull, barrel, selfH, barrelH, ctx, getShell: () => shell };
}

function expectedTip(barrel) {
  const dir = rotate(barrel.rotation, { x: 0, y: 0, z: -1 });
  const at = worldFeet(barrel);
  return add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
}

// The PR #21 formula: treat handle feet (already world) as hull-local and compose again.
function doubleComposeTip(hull, barrelH) {
  const rot = hull.rotation;
  const at = add(hull.feetPosition, rotate(rot, barrelH.feetPosition));
  const dir = rotate(barrelH.rotation, { x: 0, y: 0, z: -1 });
  return add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
}

test("handle path: the shell leaves the world muzzle, not a second hull compose", () => {
  const { hull, barrel, barrelH, ctx, getShell } = make("fire-a");
  expect(barrel.feetPosition.z).toBeCloseTo(LOCAL_MANTLET.z, 5);     // raw storage is hull-local
  expect(barrelH.feetPosition.z).toBeCloseTo(HULL.z + LOCAL_MANTLET.z, 5); // getter is world
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const s = getShell();
  expect(s, "fire() must spawn a shell").toBeTruthy();
  const want = expectedTip(barrel);
  expect(s.feetPosition.x).toBeCloseTo(want.x, 5);
  expect(s.feetPosition.y).toBeCloseTo(want.y, 5);
  expect(s.feetPosition.z).toBeCloseTo(want.z, 5);
  const dHull = Math.hypot(s.feetPosition.x - hull.feetPosition.x, s.feetPosition.z - hull.feetPosition.z);
  expect(dHull).toBeGreaterThan(BARREL_LEN * 0.7);
  expect(dHull).toBeLessThan(BARREL_LEN + 3);
  const bad = doubleComposeTip(hull, barrelH);
  expect(Math.hypot(s.feetPosition.x - bad.x, s.feetPosition.z - bad.z)).toBeGreaterThan(50);
});

test("handle path still tracks the hull when the hull is yawed", () => {
  const yaw = 35;
  const local = { x: -0.47, y: 1.47, z: -1.266 }; // the live mantlet tc9 misread as world
  const { hull, barrel, barrelH, ctx, getShell } = make("fire-yaw", { yaw, local });
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const s = getShell();
  expect(s).toBeTruthy();
  const want = expectedTip(barrel);
  expect(s.feetPosition.x).toBeCloseTo(want.x, 5);
  expect(s.feetPosition.z).toBeCloseTo(want.z, 5);
  const dHull = Math.hypot(s.feetPosition.x - hull.feetPosition.x, s.feetPosition.z - hull.feetPosition.z);
  expect(dHull).toBeLessThan(BARREL_LEN + 3);
  const bad = doubleComposeTip(hull, barrelH);
  expect(Math.hypot(s.feetPosition.x - bad.x, s.feetPosition.z - bad.z)).toBeGreaterThan(50);
});

test("without a barrel child the fallback composition still tracks the hull", () => {
  const { hull, ctx, getShell } = make("fire-b");
  ctx.getObject = () => null;
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const s = getShell();
  expect(s).toBeTruthy();
  const rot = hull.rotation;
  const dir = rotate(rot, { x: 0, y: 0, z: -1 });
  const at = add(hull.feetPosition, rotate(rot, LOCAL_MANTLET));
  const want = add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
  expect(s.feetPosition.x).toBeCloseTo(want.x, 5);
  expect(s.feetPosition.z).toBeCloseTo(want.z, 5);
});
