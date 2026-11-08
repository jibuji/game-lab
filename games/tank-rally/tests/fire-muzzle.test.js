// The shot leaves the muzzle the player can see. ctx.getObject returns a handle, and a handle's
// feetPosition is worldFeet — the hull-local mantlet gun() stored, with the parent's yaw already
// folded in. bore() must use that world point as the mantlet. Reading the raw local point as world
// pins the shot near the origin. Composing the handle point a second time (hull + rotate(yaw, world))
// adds the hull's position again and throws the shot about as far from the gun as the gun is from the
// origin. Both miss this gate. A stub that hands bore() a raw object with a local feetPosition is not
// the API the game runs, and it greens the second mistake.
import { test, expect } from "vitest";
import T from "../scripts/lib/data/tank.yml";
import { handle, worldFeet } from "../runtime/engine/world.js";
import { add, rotate, sub, normalize, len, clamp, yawToward } from "../runtime/builtins/vec3.js";

globalThis.self = globalThis; // three.webgpu (builtin/tsl, via material-tread) reads `self` at import time
const { onInput } = await import("../scripts/tank.js");

const TRUNNION = { x: 0, y: 1.47, z: -1.35 };
const BARREL_LEN = -1.35 - T.muzzle.z; // 3.5 m, the same span tank.js derives

// What gun() writes onto the raw barrel: the mantlet carried round the hull origin by the drum.
function mantletLocal(turretDeg) {
  const y = (turretDeg * Math.PI) / 180, lz = TRUNNION.z;
  return { x: TRUNNION.x * Math.cos(y) + lz * Math.sin(y), y: TRUNNION.y, z: -TRUNNION.x * Math.sin(y) + lz * Math.cos(y) };
}

function make(id, { hull, turretDeg = 0, barrelPitch = 0, withBarrel = true }) {
  const raw = {
    id,
    tags: ["tank"],
    controller: "p1",
    forces: {},
    feetPosition: { x: hull.x, y: hull.y, z: hull.z },
    rotation: { yaw: hull.yaw ?? 0, pitch: hull.pitch ?? 0, roll: hull.roll ?? 0 },
    velocity: { x: 0, y: 0, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
    state: {},
    parent: null,
    children: [],
    scale: { x: 1, y: 1, z: 1 },
  };
  const barrel = {
    id: `${id}/barrel`,
    feetPosition: mantletLocal(turretDeg),
    rotation: { yaw: (raw.rotation.yaw ?? 0) + turretDeg, pitch: barrelPitch, roll: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    parent: raw,
    children: [],
    scale: { x: 1, y: 1, z: 1 },
    state: {},
    tags: [],
  };
  raw.children = withBarrel ? [barrel] : [];
  let shell = null;
  const ctx = {
    now: () => 1_000_000,
    self: handle(raw, {}),
    place: { state: { race: { phase: "racing" } }, players: [], objects: new Map() },
    world: { files: [] },
    objects: new Map(),
    query: () => [],
    getObject: (oid) => (withBarrel && oid === barrel.id ? handle(barrel, {}) : null),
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
  return { raw, barrel, ctx, getShell: () => shell };
}

// The mantlet in the world, then one barrel length down the bore. Independent of bore().
function muzzleTip(barrel) {
  const at = worldFeet(barrel);
  const dir = rotate(barrel.rotation, { x: 0, y: 0, z: -1 });
  return add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
}

function fallbackTip(raw) {
  const at = add(worldFeet(raw), rotate(raw.rotation, TRUNNION));
  const dir = rotate(raw.rotation, { x: 0, y: 0, z: -1 });
  return add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
}

// A shell can spawn at the right muzzle and still fly the wrong way. The position checks cannot see
// that, so every shot also has to agree with the barrel axis it came from.
function expectHeading(shell, dir) {
  const want = normalize({ x: dir.x, y: clamp(dir.y, -0.2, 0.25), z: dir.z });
  const vel = shell.state?.vel;
  expect(vel, "fire() must give the shell a velocity").toBeTruthy();
  const speed = len(vel);
  expect(speed).toBeCloseTo(T.shellSpeed, 4);
  expect(vel.x / speed).toBeCloseTo(want.x, 4);
  expect(vel.y / speed).toBeCloseTo(want.y, 4);
  expect(vel.z / speed).toBeCloseTo(want.z, 4);
  const wantYaw = yawToward(want.x, want.z);
  const delta = ((shell.rotation.yaw - wantYaw + 540) % 360) - 180;
  expect(Math.abs(delta)).toBeLessThan(0.01);
}

function fire(id, spec) {
  const rig = make(id, spec);
  onInput(rig.ctx, { pressed: { fire: true }, axes: {}, held: {} });
  const shell = rig.getShell();
  expect(shell, "fire() must spawn a shell").toBeTruthy();
  const axis = spec.withBarrel === false
    ? rotate(rig.raw.rotation, { x: 0, y: 0, z: -1 })
    : sub(muzzleTip(rig.barrel), worldFeet(rig.barrel));
  expectHeading(shell, normalize(axis));
  return { ...rig, tip: shell.feetPosition };
}

function expectAt(tip, want, hull) {
  expect(tip.x).toBeCloseTo(want.x, 4);
  expect(tip.y).toBeCloseTo(want.y, 4);
  expect(tip.z).toBeCloseTo(want.z, 4);
  const dHull = Math.hypot(tip.x - hull.x, tip.z - hull.z);
  // On the gun: about a barrel length ahead of the hull. Near the origin, or a second compose of the
  // world mantlet, both land tens of metres from the hull.
  expect(dHull).toBeGreaterThan(BARREL_LEN);
  expect(dHull).toBeLessThan(BARREL_LEN + 2);
}

test("a shell leaves the world muzzle when the hull is far from the origin", () => {
  const hull = { x: 40, y: 0.4, z: -80, yaw: 0 };
  const { tip, barrel } = fire("muzzle-far", { hull });
  expectAt(tip, muzzleTip(barrel), hull);
  expect(Math.hypot(tip.x, tip.z)).toBeGreaterThan(50);
});

test("a traversed barrel on a yawed hull still fires from the handle's world feet", () => {
  const hull = { x: 5.5, y: 4.96, z: -84, yaw: 30 };
  const { tip, barrel } = fire("muzzle-yaw", { hull, turretDeg: 20.4 });
  expectAt(tip, muzzleTip(barrel), hull);
  // The handle point is already world. Treating it as hull-local and composing again is the miss.
  const doubled = add(worldFeet(barrel.parent), rotate(barrel.parent.rotation, worldFeet(barrel)));
  expect(Math.hypot(tip.x - doubled.x, tip.z - doubled.z)).toBeGreaterThan(40);
});

test("an elevated barrel fires up on a heading past 90° of world yaw", () => {
  // rotate() must compose like the renderer's YXZ Euler: pitch climbs inside the yawed frame. Composed
  // the other way round it inverts for every heading whose world yaw sits between 90° and 270° — the
  // barrel is drawn +12.6° up and the shell leaves at -9°, straight into the dirt a few metres out.
  const hull = { x: 5, y: 0.2, z: -20, yaw: -148 };
  const { tip, barrel, getShell } = fire("muzzle-elevated", { hull, turretDeg: 12.05, barrelPitch: 12.606 });
  expect(getShell().state.vel.y).toBeGreaterThan(0);
  expectAt(tip, muzzleTip(barrel), hull);
});

test("without a barrel child the fallback still tracks the hull", () => {
  const hull = { x: 40, y: 0.4, z: -80, yaw: 90 };
  const { tip, raw } = fire("muzzle-fallback", { hull, withBarrel: false });
  expectAt(tip, fallbackTip(raw), hull);
});
