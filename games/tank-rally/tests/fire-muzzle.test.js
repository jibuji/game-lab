// bore() reads the barrel through ctx.getObject. That handle's feetPosition is worldFeet() —
// gun() stores the mantlet in the child's local frame, and the getter composes the parent chain.
// A stand-in that returns the raw child (local feet, no handle) asks for a second compose and
// goes green on the change that throws the live shot about a hull away from the muzzle.
import { test, expect } from "vitest";
import { add, rotate } from "../runtime/builtins/vec3.js";
import { handle, worldFeet } from "../runtime/engine/world.js";

globalThis.self = globalThis; // three.webgpu (builtin/tsl, via material-tread) reads `self` at import time
const { onInput } = await import("../scripts/tank.js");

const HULL = { x: 40, y: 0.4, z: -80 };
const TRUNNION = { x: 0, y: 1.47, z: -1.35 }; // scripts/tank.js mantlet, hull-local
const BARREL_LEN = 3.5;                       // -1.35 - muzzle.z from tank.yml

// What gun() writes into the child's local feet: the mantlet swung by turret yaw.
function localMantlet(turretYaw) {
  const y = (turretYaw * Math.PI) / 180, c = Math.cos(y), sn = Math.sin(y);
  return { x: TRUNNION.x * c + TRUNNION.z * sn, y: TRUNNION.y, z: -TRUNNION.x * sn + TRUNNION.z * c };
}

function make(id, { hullYaw = 0, turretYaw = 0, barrel = true } = {}) {
  const hull = {
    id, tags: ["tank"], controller: "p1", forces: {},
    feetPosition: { ...HULL },
    rotation: { yaw: hullYaw, pitch: 0, roll: 0 },
    velocity: { x: 0, y: 0, z: 0 }, angularVelocity: { x: 0, y: 0, z: 0 },
    state: {}, parent: null, children: [],
  };
  const objects = new Map([[hull.id, hull]]);
  let raw = null;
  if (barrel) {
    raw = {
      id: `${id}/barrel`,
      feetPosition: localMantlet(turretYaw),
      rotation: { yaw: hullYaw + turretYaw, pitch: 0, roll: 0 },
      parent: hull, children: [], state: {}, tags: [],
    };
    hull.children.push(raw);
    objects.set(raw.id, raw);
  }
  const rt = { objects };
  let shell = null;
  const ctx = {
    now: () => 1_000_000,
    self: handle(hull, rt),
    place: { state: { race: { phase: "racing" } }, players: [], objects: new Map() },
    world: { files: [] }, objects: new Map(),
    query: () => [],
    // The live verb. A plain `{ feetPosition: local }` here is a different API.
    getObject: (oid) => { const o = objects.get(oid); return o ? handle(o, rt) : null; },
    spawn: (spec) => { if ((spec.tags ?? []).includes("shell")) shell = spec; return "shell-1"; },
    destroy: () => {}, emit: () => {}, random: () => 0.5, log: () => {},
    terrainHeightAt: () => 0, terrainNormalAt: () => ({ x: 0, y: 1, z: 0 }),
  };
  return { hull, raw, ctx, getShell: () => shell };
}

// The muzzle bore() should report: the handle's world mantlet, then BARREL_LEN down the bore.
function muzzleOf(hull, raw) {
  const at = worldFeet(raw);
  const dir = rotate(raw.rotation, { x: 0, y: 0, z: -1 });
  return add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
}

// PR #21's compose, applied to a handle: world feet rotated again and added to the hull.
function doubled(hull, raw) {
  const at = add(worldFeet(hull), rotate(hull.rotation, worldFeet(raw)));
  const dir = rotate(raw.rotation, { x: 0, y: 0, z: -1 });
  return add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
}

function expectAtMuzzle(hull, raw, shell) {
  const tip = muzzleOf(hull, raw);
  const bad = doubled(hull, raw);
  expect(shell.feetPosition.x).toBeCloseTo(tip.x, 4);
  expect(shell.feetPosition.y).toBeCloseTo(tip.y, 4);
  expect(shell.feetPosition.z).toBeCloseTo(tip.z, 4);
  const dHull = Math.hypot(shell.feetPosition.x - hull.feetPosition.x, shell.feetPosition.z - hull.feetPosition.z);
  const dBad = Math.hypot(shell.feetPosition.x - bad.x, shell.feetPosition.z - bad.z);
  expect(dHull).toBeGreaterThan(BARREL_LEN * 0.7);
  expect(dHull).toBeLessThan(BARREL_LEN + 3);
  // The second compose lands about a hull away. The shot must not.
  expect(dBad).toBeGreaterThan(40);
}

test("a handle's feetPosition is world, and the raw child stays hull-local", () => {
  const { hull, raw } = make("read-a", { hullYaw: 20, turretYaw: 15 });
  const seen = handle(raw, { objects: new Map([[raw.id, raw]]) }).feetPosition;
  expect(seen.x).toBeCloseTo(worldFeet(raw).x, 6);
  expect(seen.z).toBeCloseTo(worldFeet(raw).z, 6);
  expect(Math.abs(raw.feetPosition.x)).toBeLessThan(2);
  expect(Math.abs(raw.feetPosition.z)).toBeLessThan(2);
  // Same child, two numbers: the raw record is the mantlet in the hull, the handle is that point in the world.
  expect(Math.hypot(seen.x - raw.feetPosition.x, seen.z - raw.feetPosition.z)).toBeGreaterThan(50);
  expect(Math.hypot(seen.x - hull.feetPosition.x, seen.z - hull.feetPosition.z)).toBeLessThan(3);
});

test("a shell leaves the world muzzle when the hull is far from the origin", () => {
  const { hull, raw, ctx, getShell } = make("fire-a");
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const s = getShell();
  expect(s, "fire() must spawn a shell").toBeTruthy();
  expectAtMuzzle(hull, raw, s);
  // The misread: shell.x byte-for-byte the barrel's local x. Local x is ~0; the shot is at the hull.
  expect(Math.abs(s.feetPosition.x - raw.feetPosition.x)).toBeGreaterThan(20);
});

test("turret yaw is composed once, through the handle, with the hull's own yaw", () => {
  const { hull, raw, ctx, getShell } = make("fire-b", { hullYaw: 40, turretYaw: -25 });
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  expectAtMuzzle(hull, raw, getShell());
});

test("without a barrel child the fallback composition still tracks the hull", () => {
  const { hull, ctx, getShell } = make("fire-c", { barrel: false, hullYaw: 30 });
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const s = getShell();
  expect(s).toBeTruthy();
  const at = add(worldFeet(hull), rotate(hull.rotation, TRUNNION));
  const dir = rotate(hull.rotation, { x: 0, y: 0, z: -1 });
  const tip = add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
  expect(s.feetPosition.x).toBeCloseTo(tip.x, 4);
  expect(s.feetPosition.z).toBeCloseTo(tip.z, 4);
  const dHull = Math.hypot(s.feetPosition.x - hull.feetPosition.x, s.feetPosition.z - hull.feetPosition.z);
  expect(dHull).toBeGreaterThan(BARREL_LEN * 0.7);
  expect(dHull).toBeLessThan(BARREL_LEN + 3);
});
