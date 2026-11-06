// Regression: bore() must use ctx.getObject / child() handles. Handle feetPosition is
// worldFeet(raw) (runtime/engine/world.js); raw storage on the barrel is hull-local.
// Tests that only stub getObject with raw objects make br.feetPosition look "local" and
// wrongly bless a second add(hull, rotate(hull, local)) composition (PR #21).
import { test, expect } from "vitest";
import { rotate, add } from "../runtime/builtins/vec3.js";

globalThis.self = globalThis;
const { onInput } = await import("../scripts/tank.js");

const HULL = { x: 40, y: 0.4, z: -80 };
const LOCAL_MANTLET = { x: 0, y: 1.47, z: -1.35 };
const BARREL_LEN = 3.5; // matches scripts/tank.js: -1.35 - T.muzzle.z

/** Same transform chain as runtime/engine/world.js `worldFeet`. */
function worldFeet(obj) {
  let x = obj.feetPosition.x, y = obj.feetPosition.y, z = obj.feetPosition.z;
  let p = obj.parent;
  while (p) {
    const pr = p.rotation ?? { yaw: 0, pitch: 0, roll: 0 };
    const cy = Math.cos(((pr.yaw ?? 0) * Math.PI) / 180), sy = Math.sin(((pr.yaw ?? 0) * Math.PI) / 180);
    const rx = x * cy + z * sy, rz = -x * sy + z * cy;
    x = p.feetPosition.x + rx;
    y = p.feetPosition.y + y;
    z = p.feetPosition.z + rz;
    p = p.parent;
  }
  return { x, y, z };
}

function objectHandle(raw) {
  return {
    get id() {
      return raw.id;
    },
    get feetPosition() {
      return worldFeet(raw);
    },
    set feetPosition(v) {
      raw.feetPosition = { ...v };
    },
    get rotation() {
      return raw.rotation;
    },
    set rotation(v) {
      Object.assign(raw.rotation, v);
    },
  };
}

function make(id) {
  const h = {
    id,
    parent: null,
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
    parent: h,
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
    getObject: (oid) => {
      if (oid === barrel.id) return objectHandle(barrel);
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
  return { h, ctx, barrel, getShell: () => shell };
}

test("handle path: shell spawns at muzzle in world space (not double-composed)", () => {
  const { h, ctx, barrel, getShell } = make("fire-a");
  const mantWorld = worldFeet(barrel);
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const s = getShell();
  expect(s, "fire() must spawn a shell").toBeTruthy();
  const tip = s.feetPosition;
  const dir = rotate(barrel.rotation, { x: 0, y: 0, z: -1 });
  const expectTip = add(mantWorld, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
  expect(Math.hypot(tip.x - expectTip.x, tip.y - expectTip.y, tip.z - expectTip.z)).toBeLessThan(0.05);
  const dHull = Math.hypot(tip.x - h.feetPosition.x, tip.z - h.feetPosition.z);
  expect(dHull).toBeGreaterThan(BARREL_LEN * 0.7);
  expect(dHull).toBeLessThan(BARREL_LEN + 3);
});

test("without a barrel child the fallback still uses hull frame + TRUNNION", () => {
  const { h, ctx, getShell } = make("fire-b");
  ctx.getObject = () => null;
  onInput(ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const s = getShell();
  expect(s).toBeTruthy();
  const tip = s.feetPosition;
  const rot = h.rotation;
  const mant = add(h.feetPosition, rotate(rot, { x: 0, y: 1.47, z: -1.35 }));
  const dir = rotate({ ...rot, yaw: (rot.yaw ?? 0) }, { x: 0, y: 0, z: -1 });
  const expectTip = add(mant, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
  expect(Math.hypot(tip.x - expectTip.x, tip.y - expectTip.y, tip.z - expectTip.z)).toBeLessThan(0.05);
});
