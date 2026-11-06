// Issue #17: bore() must spawn the shell from the muzzle in WORLD space.
// The barrel child's feetPosition is hull-local; reading it as world pins
// the shot near the origin whenever the hull is elsewhere.
import { test, expect } from "vitest";

globalThis.self = globalThis;
const { onInput } = await import("../scripts/tank.js");

const HULL = { x: 40, y: 0.4, z: -80 };
const LOCAL_MANTLET = { x: 0, y: 1.47, z: -1.35 };
const BARREL_LEN = 3.5; // -1.35 - muzzle.z from tank.yml

function make(id) {
  const h = {
    id,
    tags: ["tank"],
    controller: "p1",
    forces: {},
    feetPosition: { ...HULL },
    rotation: { yaw: 0, pitch: 0, roll: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
    state: {},
  };
  const barrel = {
    id: `${h.id}/barrel`,
    feetPosition: { ...LOCAL_MANTLET },
    rotation: { yaw: 0, pitch: 0, roll: 0 },
  };
  let shell = null;
  const ctx = {
    now: () => 1_000_000,
    self: h,
    place: { state: { race: { phase: "racing" } }, players: [], objects: new Map() },
    world: { files: [] },
    objects: new Map(),
    query: () => [],
    getObject: (id) => (id === barrel.id ? barrel : null),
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
  return { h, ctx, getShell: () => shell };
}

test("a shell leaves the muzzle near the hull, not the world origin", () => {
  const { h, ctx, getShell } = make("fire-a");
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const s = getShell();
  expect(s, "fire() must spawn a shell").toBeTruthy();
  const tip = s.feetPosition;
  const dHull = Math.hypot(tip.x - h.feetPosition.x, tip.z - h.feetPosition.z);
  const dOrigin = Math.hypot(tip.x, tip.z);
  // Correct: tip is about BARREL_LEN ahead of the hull mantlet (~4.85 m horizontal).
  expect(dHull).toBeGreaterThan(BARREL_LEN * 0.7);
  expect(dHull).toBeLessThan(BARREL_LEN + 3);
  // Bug: tip lands near the origin while the hull sits far away.
  expect(dOrigin).toBeGreaterThan(50);
});

test("without a barrel child the fallback composition still tracks the hull", () => {
  const { h, ctx, getShell } = make("fire-b");
  ctx.getObject = () => null;
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const s = getShell();
  expect(s).toBeTruthy();
  const tip = s.feetPosition;
  const dHull = Math.hypot(tip.x - h.feetPosition.x, tip.z - h.feetPosition.z);
  expect(dHull).toBeGreaterThan(BARREL_LEN * 0.7);
  expect(dHull).toBeLessThan(BARREL_LEN + 3);
});