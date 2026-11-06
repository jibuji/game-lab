// A help-pause freezes the drive, not the contact forces, so on cambered ground the suspension's lateral
// component used to roll the frozen hull (~0.3 m/s). integrate() pins a frozen dynamic hull's horizontal
// velocity; this drives the real integrator with a sideways force, the way camber presents itself.
import { test, expect } from "vitest";
import { integrate } from "../runtime/builtins/physics.js";

function rig(frozen, body = "dynamic") {
  const hull = {
    id: "h", physics: { body, mass: 1000 }, forces: { camber: { force: { x: 4000, y: 24000, z: 1500 } } },
    feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 }, velocity: { x: 0.38, y: 0, z: -0.07 },
    angularVelocity: { x: 0, y: 0, z: 0 }, state: { frozen },
  };
  const rt = { objects: new Map([["h", hull]]), world: { place: {} }, terrainHeightAt: () => 0 };
  return { hull, rt };
}

test("a frozen dynamic hull does not drift sideways on camber", () => {
  const { hull, rt } = rig(true);
  for (let i = 0; i < 180; i++) integrate(rt, 1 / 60);
  expect(hull.feetPosition.x).toBe(0);
  expect(hull.feetPosition.z).toBe(0);
  expect(hull.velocity.x).toBe(0);
  expect(hull.velocity.z).toBe(0);
});

test("a frozen hull still settles on the terrain under gravity", () => {
  const { hull, rt } = rig(true);
  hull.forces = {}; hull.feetPosition.y = 1;
  for (let i = 0; i < 120; i++) integrate(rt, 1 / 60);
  expect(hull.feetPosition.y).toBe(0);
  expect(hull.grounded).toBe(true);
});

test("an unfrozen hull on the same camber still slides", () => {
  const { hull, rt } = rig(false);
  for (let i = 0; i < 60; i++) integrate(rt, 1 / 60);
  expect(Math.abs(hull.feetPosition.x)).toBeGreaterThan(0.1);
});
