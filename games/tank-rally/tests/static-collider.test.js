// Wall-like scenery (fence, hedge, barrier, gantry, shortcut gate) becomes solid for rays: the static
// branch of physics.js answers with the real face normal, while every moving body keeps its old answer
// (fixed up normal). The tank-vs-tank contact contract must not move by a byte. The dynamic literals
// below were probed against the pre-change module, so a regression here names itself.
//
// The loader is mocked so the wiring tests run the real gen scripts in plain node: loadModule would
// otherwise import through a web-root URL node cannot resolve.
import { test, expect, vi } from "vitest";
import { raycast } from "../runtime/builtins/physics.js";

const mods = vi.hoisted(() => new Map());
vi.mock("../runtime/loader/tree.js", () => ({ loadModule: (p) => Promise.resolve(mods.get(p)) }));

const { wireStaticColliders, buildStaticCollider } = await import("../runtime/builtins/colliders.js");
const fenceMod = await import("../scripts/gen/fence.js");
const hedgeMod = await import("../scripts/gen/hedge.js");
const barrierMod = await import("../scripts/gen/barrier.js");
const gantryMod = await import("../scripts/gen/gantry.js");
const { update: shellUpdate } = await import("../scripts/tank-shell.js");

// A closed axis-aligned box as a tri soup, the exact shape a staticCollider carries: positions
// (Float32Array of local xyz triplets), indices (Uint32Array triangles), bounds (bounding sphere).
function soupBox(cx, y0, cz, sx, sy, sz) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y1 = y0 + sy, z0 = cz - sz / 2, z1 = cz + sz / 2;
  const v = [
    [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
    [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
  ];
  // quads wound outward (bottom, top, +z, -z, +x, -x), split into tris the way BuildCtx.quad does
  const quads = [[0, 1, 2, 3], [4, 7, 6, 5], [3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4]];
  const positions = new Float32Array(v.flat());
  const indices = new Uint32Array(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]));
  const cy = (y0 + y1) / 2;
  let r = 0;
  for (const [x, y, z] of v) r = Math.max(r, Math.hypot(x - cx, y - cy, z - cz));
  return { positions, indices, bounds: { cx, cy, cz, r } };
}

// The paddock fence's collider slab: a run 8 m long, 1.7 m tall, 0.3 m thick, standing on its feet.
const fenceSoup = () => soupBox(0, -0.5, 0, 8, 1.7, 0.3);

function wall(overrides = {}) {
  return {
    id: "wall", tags: [], primitive: { kind: "scripted", script: "scripts/gen/fence.js" },
    physics: { body: "static" }, staticCollider: fenceSoup(),
    feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 }, ...overrides,
  };
}

function hull(overrides = {}) {
  return {
    id: "h", tags: [], primitive: { kind: "scripted", script: "scripts/gen/tank.js" },
    physics: { body: "dynamic", mass: 2500 },
    feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 }, ...overrides,
  };
}

function rig(...objs) {
  return { objects: new Map(objs.map((o) => [o.id, o])), terrainHeightAt: () => 0 };
}

const probe = (rt, origin, dir, opts = {}) => raycast(rt, origin, dir, { physicsOnly: true, ...opts });

test("a ray into a tri-mesh static hits the face it came in on", () => {
  const hit = probe(rig(wall()), { x: 0, y: 0.5, z: 3 }, { x: 0, y: 0, z: -1 });
  expect(hit.distance).toBeCloseTo(2.85, 6); // the +z face sits 0.15 m off centre
  expect(hit.normal.x).toBeCloseTo(0, 9);
  expect(hit.normal.y).toBeCloseTo(0, 9);
  expect(hit.normal.z).toBeCloseTo(1, 9);
  expect(hit.position.z).toBeCloseTo(0.15, 6);
});

test("the face normal turns with the object's yaw", () => {
  const hit = probe(rig(wall({ rotation: { yaw: 90 } })), { x: 3, y: 0.5, z: 0 }, { x: -1, y: 0, z: 0 });
  expect(hit.distance).toBeCloseTo(2.85, 6);
  expect(hit.normal.x).toBeCloseTo(1, 9);
  expect(hit.normal.y).toBeCloseTo(0, 9);
  expect(hit.normal.z).toBeCloseTo(0, 9);
});

test("a ray that never meets the wall misses even inside the bounds test", () => {
  const rt = rig(wall());
  // straight up beside the wall: inside the bounds sphere's reach, but no triangle sits at z = 3
  expect(probe(rt, { x: 0, y: 0.5, z: 3 }, { x: 0, y: 1, z: 0 })).toBeNull();
  // skimming past at z = 5: closest approach to the bounds centre (~6.8 m) exceeds its radius (~4.1 m)
  expect(probe(rt, { x: 0, y: 0.5, z: 5 }, { x: 1, y: 0, z: 0 })).toBeNull();
});

test("a moving hull keeps the pre-change answer, with a wall in the world too", () => {
  // Literals probed against the pre-change module: 7.0 clean, 6.84 with a 0.16 bore, 8.4 yawed.
  const rt = rig(hull(), wall({ id: "far-wall", feetPosition: { x: 0, y: 0, z: 100 } }));
  const hit = probe(rt, { x: 0, y: 1.1, z: 10 }, { x: 0, y: 0, z: -1 });
  expect(hit.id).toBe("h");
  expect(hit.distance).toBe(7);
  expect(hit.normal).toEqual({ x: 0, y: 1, z: 0 });
  expect(hit.position.z).toBe(3);
  expect(probe(rt, { x: 0, y: 1.1, z: 10 }, { x: 0, y: 0, z: -1 }, { radius: 0.16 }).distance).toBe(6.84);
  const yawed = rig(hull({ id: "h2", feetPosition: { x: 5, y: 0, z: 0 }, rotation: { yaw: 90 } }));
  const yh = probe(yawed, { x: 5, y: 1.1, z: 10 }, { x: 0, y: 0, z: -1 });
  expect(yh.distance).toBe(8.4);
  expect(yh.normal).toEqual({ x: 0, y: 1, z: 0 });
});

test("a primitive box static answers the real per-side face normal", () => {
  const board = {
    id: "board", tags: [], primitive: { kind: "box", size: { x: 2, y: 4, z: 2 } },
    physics: { body: "static" }, feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 },
  };
  const rt = rig(board);
  const side = probe(rt, { x: 5, y: 2, z: 0 }, { x: -1, y: 0, z: 0 });
  expect(side.distance).toBe(4);
  expect(side.normal).toEqual({ x: 1, y: 0, z: 0 });
  const back = probe(rt, { x: 0, y: 2, z: -5 }, { x: 0, y: 0, z: 1 });
  expect(back.distance).toBe(4);
  expect(back.normal).toEqual({ x: 0, y: 0, z: -1 });
  // the same box yawed a quarter turn: the local +x face now greets world -z
  const turned = { ...board, id: "turned", rotation: { yaw: 90 } };
  const fromZ = probe(rig(turned), { x: 0, y: 2, z: -5 }, { x: 0, y: 0, z: 1 });
  expect(fromZ.distance).toBe(4);
  // cos(90 deg) is 6.1e-17 in floating point, so the on-axis components are compared as near-zero
  expect(fromZ.normal.x).toBeCloseTo(0, 9);
  expect(fromZ.normal.y).toBeCloseTo(0, 9);
  expect(fromZ.normal.z).toBeCloseTo(-1, 9);
});

test("a box static authored as width/height/depth is not a unit cube", () => {
  // the progress board's spelling: 6 x 4.2 x 0.2. bodyHalf would have read it as a 1 m cube
  const board = {
    id: "board", tags: [], primitive: { kind: "box", width: 6, height: 4.2, depth: 0.2 },
    physics: { body: "static" }, feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 },
  };
  const hit = probe(rig(board), { x: 0, y: 2.1, z: 3 }, { x: 0, y: 0, z: -1 });
  expect(hit.distance).toBeCloseTo(2.9, 9);
  expect(hit.normal).toEqual({ x: 0, y: 0, z: 1 });
});

test("cylinder and sphere statics take the shapes their primitives name", () => {
  const cyl = {
    id: "cyl", tags: [], primitive: { kind: "cylinder", radius: 1, height: 3 },
    physics: { body: "static" }, feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 },
  };
  const ch = probe(rig(cyl), { x: 5, y: 1.5, z: 0 }, { x: -1, y: 0, z: 0 });
  expect(ch.distance).toBe(4); // the square box around it: r*2 wide, so the face is 1 m off centre
  expect(ch.normal).toEqual({ x: 1, y: 0, z: 0 });
  const ball = {
    id: "ball", tags: [], primitive: { kind: "sphere", radius: 1 },
    physics: { body: "static" }, feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 },
  };
  // the drawn sphere is centred on the feet (buildPrimitive never lifts SphereGeometry), so a ray at
  // feet height meets the equator head-on, and one a full r above the top passes over and misses
  const bh = probe(rig(ball), { x: 5, y: 0, z: 0 }, { x: -1, y: 0, z: 0 });
  expect(bh.distance).toBe(4);
  expect(bh.normal).toEqual({ x: 1, y: 0, z: 0 });
  expect(probe(rig(ball), { x: 5, y: 2, z: 0 }, { x: -1, y: 0, z: 0 })).toBeNull();
  // started inside: the far face answers, its radial normal pointing back at the origin (negating
  // the zero components yields -0, so compare per component)
  const inHit = probe(rig(ball), { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  expect(inHit.distance).toBe(1);
  expect(inHit.normal.x).toBe(-1);
  expect(inHit.normal.y).toBeCloseTo(0, 9);
  expect(inHit.normal.z).toBeCloseTo(0, 9);
});

test("a static body without a mesh or a known primitive stays ghost", () => {
  const ghost = { id: "g", tags: [], physics: { body: "static" }, primitive: { kind: "plane" },
    feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 } };
  expect(probe(rig(ghost), { x: 0, y: 1, z: 3 }, { x: 0, y: 0, z: -1 })).toBeNull();
  const noPrim = { id: "np", tags: [], physics: { body: "static" },
    feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 } };
  expect(probe(rig(noPrim), { x: 0, y: 1, z: 3 }, { x: 0, y: 0, z: -1 })).toBeNull();
});

test("a ray from inside a soup static answers the far face, normal back at the origin", () => {
  // the origin sits inside the fence slab: the only triangle left ahead of the ray is its far face,
  // whose outward normal points along the ray, so the flip turns it back at the origin
  const dir = { x: 0, y: 0, z: 1 };
  const hit = probe(rig(wall()), { x: 0, y: 0.5, z: 0 }, dir);
  expect(hit.distance).toBeCloseTo(0.15, 6);
  expect(hit.normal.x).toBeCloseTo(0, 9);
  expect(hit.normal.y).toBeCloseTo(0, 9);
  expect(hit.normal.z).toBeCloseTo(-1, 9);
  expect(hit.normal.x * dir.x + hit.normal.y * dir.y + hit.normal.z * dir.z).toBeLessThan(0);
});

test("a ray from inside a box static answers the far face with the inward normal", () => {
  const board = {
    id: "board", tags: [], primitive: { kind: "box", size: { x: 2, y: 4, z: 2 } },
    physics: { body: "static" }, feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 },
  };
  const dir = { x: 0, y: 0, z: 1 };
  // origin inside at z = -0.5: the far +z wall sits 1.5 away, and the normal shoves back out -z
  const hit = probe(rig(board), { x: 0, y: 2, z: -0.5 }, dir);
  expect(hit.distance).toBeCloseTo(1.5, 9);
  expect(hit.normal).toEqual({ x: 0, y: 0, z: -1 });
  expect(hit.normal.x * dir.x + hit.normal.y * dir.y + hit.normal.z * dir.z).toBeLessThan(0);
  // the far wall beyond the ray's reach stays a miss
  expect(probe(rig(board), { x: 0, y: 2, z: -0.5 }, { x: 0, y: 0, z: 1 }, { distance: 1 })).toBeNull();
});

// --- wiring (runtime/builtins/colliders.js) ------------------------------------------------------

const scripted = (id, script, params, physics) => ({
  id, tags: [], primitive: { kind: "scripted", script, params: params ?? {} },
  physics: physics ?? null, feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 },
});

function runtimeWith(...objs) {
  const log = [];
  const rt = {
    objects: new Map(objs.map((o) => [o.id, o])),
    terrainHeightAt: () => 0,
    log: (...a) => log.push(a.join(" ")),
  };
  return { rt, log };
}

const SCATTER = { go: [0, 0], items: [[-10, 0, 0, 10, 1.8, 1], [0, 2, 30, 10, 1.8, 2], [10, -2, 60, 10, 1.8, 3]] };

test("wireStaticColliders stamps the whitelist and leaves every other script ghost", async () => {
  mods.set("scripts/gen/fence.js", fenceMod);
  mods.set("scripts/gen/hedge.js", hedgeMod);
  const fence = scripted("fence-0", "scripts/gen/fence.js", { len: 16 });
  const hedge = scripted("hedge-0", "scripts/gen/hedge.js", SCATTER);
  const tree = scripted("tree-0", "scripts/gen/tree.js", {});
  const cty = scripted("cty-0", "scripts/gen/countryside.js", {}, "static");
  const { rt, log } = runtimeWith(fence, hedge, tree, cty);
  await wireStaticColliders(rt);
  await wireStaticColliders(rt); // idempotent: the second pass stamps the same shapes
  expect(fence.physics).toEqual({ body: "static" });
  expect(fence.staticCollider.indices.length).toBeGreaterThan(0);
  expect(fence.staticCollider.bounds.r).toBeGreaterThan(8); // a 16 m run reaches 8 m out
  expect(hedge.physics).toEqual({ body: "static" });
  // end to end: the stamped fence answers a raycast through the real physics module (x = 6 stays
  // clear of the hedge boxes this rig also carries)
  const hit = probe(rt, { x: 6, y: 0.5, z: 3 }, { x: 0, y: 0, z: -1 });
  expect(hit.id).toBe("fence-0");
  expect(hit.distance).toBeCloseTo(2.85, 6);
  expect(hit.normal.z).toBeCloseTo(1, 6);
  expect(tree.physics).toBeNull();
  expect(tree.staticCollider).toBeUndefined();
  expect(cty.physics).toBe("static"); // the string form is left exactly as the scene wrote it
  expect(cty.staticCollider).toBeUndefined();
  expect(log).toEqual([]);
});

test("the string physics form becomes a body-static object, and primitive statics normalise too", async () => {
  mods.set("scripts/gen/barrier.js", barrierMod);
  const barrier = scripted("barrier-0", "scripts/gen/barrier.js", { pts: [[0, 0], [10, 0]] }, "static");
  const board = {
    id: "board", tags: [], primitive: { kind: "box", width: 6, height: 4.2, depth: 0.2 },
    physics: "static", feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 },
  };
  const ball = {
    id: "ball", tags: [], primitive: { kind: "sphere", radius: 1 },
    physics: { body: "static", mass: 5 }, feetPosition: { x: 0, y: 0, z: 0 }, rotation: { yaw: 0 },
  };
  await wireStaticColliders(runtimeWith(barrier, board, ball).rt);
  expect(barrier.physics).toEqual({ body: "static" });
  expect(board.physics).toEqual({ body: "static" });
  expect(board.staticCollider).toBeUndefined(); // primitive statics need no soup
  expect(ball.physics).toEqual({ body: "static", mass: 5 }); // authored fields survive
});

test("the hedge collider scatters one body box per item, like the drawn body layer", () => {
  const { rt } = runtimeWith();
  const soup = buildStaticCollider(rt, hedgeMod, SCATTER);
  expect(soup.indices.length).toBe(90); // 3 items x one sunk body box (30 indices each)
  expect(soup.positions.length).toBe(180);
  // the stub this replaces drew a single box at the origin. The scatter reaches every item's anchor
  expect(soup.bounds.r).toBeGreaterThan(15);
  const ys = [];
  for (let i = 1; i < soup.positions.length; i += 3) ys.push(soup.positions[i]);
  expect(Math.min(...ys)).toBeCloseTo(-0.6, 6); // sunk 0.6 into the sampled ground (flat 0 stub)
});

test("the hedge collider's boxes land on each item's anchor with the item's own yaw", () => {
  // two items on the flat 0 stub: an unyawed 8 x 2.3 run at the origin, and one yawed 90 degrees at
  // x = 10. Hand-computed literals from collider(): base 0.6 under the ground, width 1.5, top at
  // h * 0.75 (the +0.6 in the box height cancels the 0.6 it is sunk by), yaw degrees to radians
  // about the item's own anchor.
  const { rt } = runtimeWith();
  const soup = buildStaticCollider(rt, hedgeMod, { go: [0, 0], items: [[0, 0, 0, 8, 2.3, 1], [10, 0, 90, 8, 1.7, 2]] });
  const region = (lo, hi) => {
    const r = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (let i = 0; i < soup.positions.length; i += 3) {
      const x = soup.positions[i];
      if (x < lo || x > hi) continue;
      r.minX = Math.min(r.minX, x); r.maxX = Math.max(r.maxX, x);
      r.minY = Math.min(r.minY, soup.positions[i + 1]); r.maxY = Math.max(r.maxY, soup.positions[i + 1]);
      r.minZ = Math.min(r.minZ, soup.positions[i + 2]); r.maxZ = Math.max(r.maxZ, soup.positions[i + 2]);
    }
    return r;
  };
  // item 0: box(0, -0.6, 0, 8, 2.3 * 0.75 + 0.6, 1.5), yaw 0
  const a = region(-5, 5);
  expect(a.minX).toBeCloseTo(-4, 6);
  expect(a.maxX).toBeCloseTo(4, 6);
  expect(a.minY).toBeCloseTo(-0.6, 6);
  expect(a.maxY).toBeCloseTo(2.3 * 0.75, 6);
  expect(a.minZ).toBeCloseTo(-0.75, 6);
  expect(a.maxZ).toBeCloseTo(0.75, 6);
  // item 1: the 90-degree yaw swaps the run's long axis onto z, anchored at x = 10 — a degrees-vs-
  // radians slip or an anchor swap shows up here
  const b = region(5, 15);
  expect(b.minX).toBeCloseTo(10 - 0.75, 6);
  expect(b.maxX).toBeCloseTo(10 + 0.75, 6);
  expect(b.minY).toBeCloseTo(-0.6, 6);
  expect(b.maxY).toBeCloseTo(1.7 * 0.75, 6);
  expect(b.minZ).toBeCloseTo(-4, 6);
  expect(b.maxZ).toBeCloseTo(4, 6);
});

test("a whitelisted script carrying an authored moving body keeps it and gets no soup", async () => {
  const moving = scripted("moving-0", "scripts/gen/fence.js", { len: 16 }, { body: "dynamic", mass: 900 });
  const { rt, log } = runtimeWith(moving);
  await wireStaticColliders(rt);
  expect(log.some((l) => l.includes("static collider skips moving body"))).toBe(true);
  expect(moving.physics).toEqual({ body: "dynamic", mass: 900 }); // untouched, not flipped to static
  expect(moving.staticCollider).toBeUndefined();
});

test("the gantry leg is the 1.8 m plinth below and the 1.0 m lattice above, not one solid box", async () => {
  mods.set("scripts/gen/gantry.js", gantryMod);
  const gantry = scripted("gantry-0", "scripts/gen/gantry.js", {});
  const { rt } = runtimeWith(gantry);
  await wireStaticColliders(rt);
  // The towers stand at x = +/-13.2 (SPAN). A ray 0.7 m off a leg's axis at shaft height meets only
  // drawn lattice beams, which are mostly air: it must pass. Below the plinth top the 1.8 m block
  // the plinth draws is still solid, and inside the 1.0 m shaft the ray still connects.
  expect(probe(rt, { x: 13.9, y: 5, z: -3 }, { x: 0, y: 0, z: 1 })).toBeNull();
  const plinth = probe(rt, { x: 13.9, y: -0.2, z: -3 }, { x: 0, y: 0, z: 1 });
  expect(plinth.id).toBe("gantry-0");
  expect(plinth.distance).toBeCloseTo(2.1, 6); // the plinth -z face keeps its 0.9 m half-depth
  const shaft = probe(rt, { x: 13.5, y: 5, z: -3 }, { x: 0, y: 0, z: 1 });
  expect(shaft.id).toBe("gantry-0");
  expect(shaft.distance).toBeCloseTo(2.5, 6); // the lattice -z face now sits 0.5 m off centre
});

test("a shell that meets a hedge dies on its face, the way tank-shell.js drives the cast", async () => {
  mods.set("scripts/gen/hedge.js", hedgeMod);
  const hedge = scripted("hedge-0", "scripts/gen/hedge.js", { go: [0, 0], items: [[0, 0, 0, 8, 2.3, 1]] });
  const { rt } = runtimeWith(hedge);
  await wireStaticColliders(rt);
  // The real update(): a near-level shot along the run must die on the hedge face, and the scorch
  // decal lands on that face with its normal — what makes the stop read as a hedge hit in play.
  const events = [];
  const ctx = {
    __runtime: rt,
    self: {
      id: "shell-1", tags: ["shell"],
      feetPosition: { x: 0, y: 1.6, z: -4 },
      state: { vel: { x: 0, y: -0.4, z: 20 }, left: 60, ownerId: "owner-1" },
    },
    now: () => 1e6,
    log: () => {},
    getObject: (id) => rt.objects.get(id) ?? null,
    emit: (topic, payload) => events.push([topic, payload]),
    destroy: vi.fn(),
  };
  shellUpdate(ctx, 0.15); // a ~3.0 m step plus the bore's reach crosses the -z face at z = -0.75
  expect(ctx.destroy).toHaveBeenCalledWith("shell-1");
  const decal = events.find(([t]) => t === "decal");
  expect(decal[1].position.z).toBeCloseTo(-0.75, 6);
  expect(decal[1].normal.z).toBeCloseTo(-1, 6);
  expect(events.some(([t]) => t === "fx")).toBe(true);
});

test("a missing or empty collider is logged and the object still turns static", async () => {
  mods.set("scripts/gen/gantry.js", undefined); // loader miss: nothing to build from
  const gantry = scripted("gantry-0", "scripts/gen/gantry.js", {});
  const { rt, log } = runtimeWith(gantry);
  await wireStaticColliders(rt);
  expect(log.some((l) => l.includes("static collider build failed"))).toBe(true);
  expect(gantry.physics).toEqual({ body: "static" }); // inert without a soup, but normalised
  expect(gantry.staticCollider).toBeUndefined();
  mods.set("scripts/gen/shortcut-gate.js", { collider: () => {} }); // whitelisted, but draws nothing
  const gate = scripted("gate-0", "scripts/gen/shortcut-gate.js", {});
  const g = runtimeWith(gate);
  await wireStaticColliders(g.rt);
  expect(g.log.some((l) => l.includes("static collider empty"))).toBe(true);
  expect(gate.staticCollider).toBeUndefined();
});
