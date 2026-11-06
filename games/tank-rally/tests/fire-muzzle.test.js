// bore() reads the barrel through ctx.getObject, which returns a handle.
// handle.feetPosition is already worldFeet() — the parent chain's yaw is
// composed inside the getter (runtime/engine/world.js). The raw object in
// runtime.objects still holds the hull-local mantlet gun() writes.
// Folding that world point through the hull a second time (PR #21) throws
// the shell about one hull-position away from the muzzle.
import { test, expect } from "vitest";
import { add, rotate } from "../runtime/builtins/vec3.js";
import { handle, worldFeet } from "../runtime/engine/world.js";
import T from "../scripts/lib/data/tank.yml";

globalThis.self = globalThis;
const { onInput } = await import("../scripts/tank.js");

const TRUNNION = { x: 0, y: 1.47, z: -1.35 };
const BARREL_LEN = -1.35 - T.muzzle.z; // 3.5 m, same derivation as tank.js

function rig({ id, hullAt, hullYaw, local, barrelYaw }) {
  const hullObj = {
    id,
    tags: ["tank"],
    controller: "p1",
    forces: {},
    feetPosition: { ...hullAt },
    rotation: { yaw: hullYaw, pitch: 0, roll: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
    state: {},
    parent: null,
    children: [],
  };
  const barrelObj = {
    id: `${id}/barrel`,
    feetPosition: { ...local },
    rotation: { yaw: barrelYaw, pitch: 0, roll: 0 },
    parent: hullObj,
    state: {},
    children: [],
  };
  hullObj.children.push(barrelObj);
  const rt = {};
  const hull = handle(hullObj, rt);
  const barrel = handle(barrelObj, rt);
  let shell = null;
  const ctx = {
    now: () => 1_000_000,
    self: hull,
    place: { state: { race: { phase: "racing" } }, players: [], objects: new Map() },
    world: { files: [] },
    objects: new Map(),
    query: () => [],
    getObject: (oid) => (oid === barrelObj.id ? barrel : null),
    spawn: (spec) => {
      if ((spec.tags ?? []).includes("shell")) shell = spec;
      return "shell-1";
    },
    destroy: () => {},
    emit: () => {},
    random: () => 0.5,
    log: () => {},
    terrainHeightAt: () => 0,
    terrainNormalAt: () => ({ x: 0, y: 1, z: 0 }),
  };
  return { hull, hullObj, barrel, barrelObj, ctx, getShell: () => shell };
}

function tipFrom(mantlet, rot) {
  const dir = rotate(rot, { x: 0, y: 0, z: -1 });
  return add(mantlet, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
}

function fire(ctx) {
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
}

test("a handle's feetPosition is the world mantlet, and the raw child stays hull-local", () => {
  const { hull, barrel, barrelObj } = rig({
    id: "api-a",
    hullAt: { x: 40, y: 0.4, z: -80 },
    hullYaw: 0,
    local: { x: 0, y: 1.47, z: -1.35 },
    barrelYaw: 0,
  });
  const world = barrel.feetPosition;
  const raw = barrelObj.feetPosition;
  expect(worldFeet(barrelObj)).toEqual(world);
  expect(Math.hypot(raw.x, raw.z)).toBeLessThan(2);
  expect(Math.hypot(world.x - hull.feetPosition.x, world.z - hull.feetPosition.z)).toBeGreaterThan(1);
  expect(world.x).toBeCloseTo(hull.feetPosition.x + raw.x, 5);
  expect(world.z).toBeCloseTo(hull.feetPosition.z + raw.z, 5);
});

test("a shell leaves the world muzzle when the hull is far from the origin", () => {
  const { hull, barrel, ctx, getShell } = rig({
    id: "fire-a",
    hullAt: { x: 5.2, y: 4.9, z: -85 },
    hullYaw: 0,
    local: { x: -0.47, y: 1.47, z: -1.266 },
    barrelYaw: 20.4,
  });
  fire(ctx);
  const s = getShell();
  expect(s, "fire() must spawn a shell").toBeTruthy();
  const tip = s.feetPosition;
  const want = tipFrom(barrel.feetPosition, barrel.rotation);
  expect(tip.x).toBeCloseTo(want.x, 4);
  expect(tip.y).toBeCloseTo(want.y, 4);
  expect(tip.z).toBeCloseTo(want.z, 4);
  const dHull = Math.hypot(tip.x - hull.feetPosition.x, tip.z - hull.feetPosition.z);
  expect(dHull).toBeGreaterThan(BARREL_LEN * 0.7);
  expect(dHull).toBeLessThan(BARREL_LEN + 3);
  // PR #21 adds the hull again to a point that is already world. That lands
  // near hull + worldMantlet, tens of metres from the gun.
  const doubled = add(hull.feetPosition, rotate(hull.rotation, barrel.feetPosition));
  expect(Math.hypot(tip.x - doubled.x, tip.z - doubled.z)).toBeGreaterThan(40);
});

test("a yawed hull still fires from the composed mantlet, not from a second compose", () => {
  const { hull, barrel, ctx, getShell } = rig({
    id: "fire-yaw",
    hullAt: { x: 40, y: 0.4, z: -80 },
    hullYaw: 35,
    local: { x: 0.42, y: 1.47, z: -1.5 },
    barrelYaw: 35 + 15,
  });
  fire(ctx);
  const tip = getShell().feetPosition;
  const want = tipFrom(barrel.feetPosition, barrel.rotation);
  expect(tip.x).toBeCloseTo(want.x, 4);
  expect(tip.y).toBeCloseTo(want.y, 4);
  expect(tip.z).toBeCloseTo(want.z, 4);
  const doubled = add(hull.feetPosition, rotate(hull.rotation, barrel.feetPosition));
  expect(Math.hypot(tip.x - doubled.x, tip.z - doubled.z)).toBeGreaterThan(40);
});

test("without a barrel child the fallback composition still tracks the hull", () => {
  const { hull, ctx, getShell } = rig({
    id: "fire-b",
    hullAt: { x: 40, y: 0.4, z: -80 },
    hullYaw: 25,
    local: TRUNNION,
    barrelYaw: 25,
  });
  ctx.getObject = () => null;
  fire(ctx);
  const tip = getShell().feetPosition;
  const want = tipFrom(add(hull.feetPosition, rotate(hull.rotation, TRUNNION)), hull.rotation);
  expect(tip.x).toBeCloseTo(want.x, 4);
  expect(tip.y).toBeCloseTo(want.y, 4);
  expect(tip.z).toBeCloseTo(want.z, 4);
  const dHull = Math.hypot(tip.x - hull.feetPosition.x, tip.z - hull.feetPosition.z);
  expect(dHull).toBeGreaterThan(BARREL_LEN * 0.7);
  expect(dHull).toBeLessThan(BARREL_LEN + 3);
});
