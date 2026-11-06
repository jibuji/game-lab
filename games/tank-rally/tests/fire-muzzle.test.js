// Firing: the shell must leave from the muzzle in world space. ctx.getObject / child() returns a handle
// whose feetPosition getter is worldFeet (runtime/engine/world.js) — not the raw child feet in the object
// table. Tests must mimic that or they approve a double-compose bug (e.g. add hull + world again).
import { describe, test, expect } from "vitest";
import { add, rotate } from "../runtime/builtins/vec3.js";
import { handle, worldFeet } from "../runtime/engine/world.js";
import T from "../scripts/lib/data/tank.yml";

// tank.js pulls three; the WebGPU build expects global `self` in Node (see three.webgpu.js)
if (typeof globalThis.self === "undefined") globalThis.self = globalThis;
const { onInput } = await import("../scripts/tank.js");

const HULL_POS = { x: 40, y: 0.4, z: -80 };
const TRUNNION = { x: 0, y: 1.47, z: -1.35 };
const BARREL_LEN = -1.35 - T.muzzle.z;

/** @returns {{ hull: object, barrel: object, ctx: object, getShell: () => object | null }} */
function makeTankCtx(hullId) {
  const hull = {
    id: hullId,
    tags: ["tank"],
    controller: "p1",
    forces: {},
    feetPosition: { ...HULL_POS },
    rotation: { yaw: 0, pitch: 0, roll: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
    state: {},
    parent: null,
  };
  const barrel = {
    id: `${hull.id}/barrel`,
    feetPosition: { ...TRUNNION },
    rotation: { yaw: 0, pitch: 0, roll: 0 },
    parent: hull,
  };

  let shell = null;
  const rt = {}; // only needed for handle(); feetPosition does not use it
  const selfHandle = handle(hull, rt);
  const ctx = {
    now: () => 1_000_000,
    self: selfHandle,
    place: { state: { race: { phase: "racing" } }, players: [], objects: new Map() },
    world: { files: [] },
    objects: new Map(),
    query: () => [],
    getObject: (id) => {
      if (id === hull.id) return selfHandle;
      if (id === barrel.id) return handle(barrel, rt);
      return null;
    },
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
  return { hull, barrel, ctx, getShell: () => shell };
}

describe("fire muzzle (handle semantics)", () => {
  test("shell spawns at the muzzle tip in world space when the barrel is a handle", () => {
    const { hull, barrel, ctx, getShell } = makeTankCtx("fire-handle-a");
    onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
    const s = getShell();
    expect(s, "fire() must spawn a shell").toBeTruthy();

    const rot = hull.rotation;
    const dir = rotate(barrel.rotation, { x: 0, y: 0, z: -1 });
    const mantletWorld = worldFeet(barrel);
    const tipExpected = add(mantletWorld, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });

    expect(s.feetPosition.x).toBeCloseTo(tipExpected.x, 5);
    expect(s.feetPosition.y).toBeCloseTo(tipExpected.y, 5);
    expect(s.feetPosition.z).toBeCloseTo(tipExpected.z, 5);

    const dHull = Math.hypot(s.feetPosition.x - hull.feetPosition.x, s.feetPosition.z - hull.feetPosition.z);
    expect(dHull).toBeGreaterThan(BARREL_LEN * 0.7);
    expect(dHull).toBeLessThan(BARREL_LEN + 3);
  });

  test("regression: double-composing hull + barrel world feet would move the muzzle far from the truth", () => {
    const { hull, barrel, ctx, getShell } = makeTankCtx("fire-handle-b");
    const mantWorld = worldFeet(barrel);
    const bad = add(hull.feetPosition, rotate(hull.rotation, mantWorld));
    onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
    const s = getShell();
    expect(s).toBeTruthy();
    const distBad = Math.hypot(s.feetPosition.x - bad.x, s.feetPosition.y - bad.y, s.feetPosition.z - bad.z);
    expect(distBad).toBeGreaterThan(10);
  });

  test("without a barrel, fallback uses TRUNNION in the hull frame", () => {
    const { hull, ctx, getShell } = makeTankCtx("fire-no-barrel");
    ctx.getObject = () => null;
    onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
    const s = getShell();
    expect(s).toBeTruthy();
    const rot = hull.rotation;
    const dir = rotate(rot, { x: 0, y: 0, z: -1 });
    const mantlet = add(hull.feetPosition, rotate(rot, TRUNNION));
    const tipExpected = add(mantlet, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
    expect(s.feetPosition.x).toBeCloseTo(tipExpected.x, 5);
    expect(s.feetPosition.z).toBeCloseTo(tipExpected.z, 5);
  });
});
