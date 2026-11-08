// builtin/physics — raycast and the input ray, plus the dynamic-body integrator the tanks run on.
// A raycast returns {id, position, normal, distance} or null. It is the same call the engine's physics
// module offers, so the game scripts are unchanged.
//
// Deliberately free of imports from ../engine/world.js: the runtime imports this module, and world.js
// needs nothing from here. The two world-space helpers below are the only ones the integrator needs.

const D2R = Math.PI / 180;

// A child's feet in world space: ride the parent chain, applying each parent's yaw.
function worldFeet(obj) {
  let x = obj.feetPosition.x, y = obj.feetPosition.y, z = obj.feetPosition.z;
  let p = obj.parent;
  while (p) {
    const yaw = p.rotation?.yaw ?? 0;
    const c = Math.cos(yaw * D2R), s = Math.sin(yaw * D2R);
    const rx = x * c + z * s, rz = -x * s + z * c;
    x = p.feetPosition.x + rx; y = p.feetPosition.y + y; z = p.feetPosition.z + rz;
    p = p.parent;
  }
  return { x, y, z };
}

function rayDir(d) {
  const l = Math.hypot(d.x, d.y, d.z) || 1;
  return { x: d.x / l, y: d.y / l, z: d.z / l };
}

// Ray vs the terrain height field: march, then bisect for the crossing. Returns the hit point + normal.
export function raycastTerrain(rt, origin, dir, maxDist) {
  const step = Math.max(0.25, maxDist / 220);
  let prevT = 0;
  let prevAbove = origin.y - rt.terrainHeightAt(origin.x, origin.z);
  if (prevAbove < 0) prevAbove = 1e-4; // started underground: still march
  for (let t = step; t <= maxDist; t += step) {
    const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
    const above = y - rt.terrainHeightAt(x, z);
    if (above <= 0) {
      // Bisect between the last two samples for a clean surface point.
      let lo = prevT, hi = t;
      for (let i = 0; i < 12; i++) {
        const m = (lo + hi) / 2;
        const mx = origin.x + dir.x * m, my = origin.y + dir.y * m, mz = origin.z + dir.z * m;
        if (my - rt.terrainHeightAt(mx, mz) > 0) lo = m; else hi = m;
      }
      const hx = origin.x + dir.x * hi, hy = origin.y + dir.y * hi, hz = origin.z + dir.z * hi;
      return { position: { x: hx, y: hy, z: hz }, normal: rt.terrainNormalAt(hx, hz), distance: hi, terrain: true };
    }
    prevT = t; prevAbove = above;
  }
  return null;
}

// A physics body as an oriented box (the hull) or a sphere. Ray vs OBB in the body's local frame.
// `pad` inflates the box on every side: a shell's bore has a width, so a shot that passes inside it
// connects even if it misses the hull centre. It also has to lift the box's centre, or padding only grows
// the far side and a shot along the near face still slips through.
function rayBody(obj, origin, dir, maxDist, pad = 0) {
  const phys = obj.physics;
  if (!phys) return null;
  if (phys.body === "kinematic" || phys.body === "dynamic" || phys.body === "character") {
    // Treat every moving body as a box of the authored size (default the tank's hull).
    const h0 = bodyHalf(obj);
    const half = { x: h0.x + pad, y: h0.y + pad, z: h0.z + pad };
    const feet = worldFeet(obj);
    // Build the local frame from the hull's yaw (pitched bodies use their up too, approximated by yaw).
    const rot = obj.rotation;
    const cosY = Math.cos((rot.yaw ?? 0) * Math.PI / 180), sinY = Math.sin((rot.yaw ?? 0) * Math.PI / 180);
    const toLocal = (p) => {
      const dx = p.x - feet.x, dy = p.y - feet.y, dz = p.z - feet.z;
      return { x: dx * cosY - dz * sinY, y: dy, z: dx * sinY + dz * cosY };
    };
    const lo = toLocal(origin);
    const ld = { x: dir.x * cosY - dir.z * sinY, y: dir.y, z: dir.x * sinY + dir.z * cosY };
    // Slab test against the box centred at (0, half.y, 0) in local space (feet at the bottom).
    const c = { x: 0, y: half.y, z: 0 };
    const hit = slabHit(lo, ld, c, half, maxDist);
    if (hit == null) return null;
    return {
      id: obj.id,
      distance: hit.t,
      position: { x: origin.x + dir.x * hit.t, y: origin.y + dir.y * hit.t, z: origin.z + dir.z * hit.t },
      normal: { x: 0, y: 1, z: 0 },
    };
  }
  if (phys.body === "static") return rayStatic(obj, origin, dir, maxDist, pad);
  return null;
}

// A static scenery body (builtins/colliders.js stamps the whitelist scripts; a primitive box/sphere/
// cylinder may also carry physics static). A moving body's contact rays only ask "is something under
// me" and answer with a fixed up normal. A wall needs its real face normal, or the tank would slide
// along a fence as if the fence were the floor.
function rayStatic(obj, origin, dir, maxDist, pad) {
  const feet = worldFeet(obj);
  const rot = obj.rotation;
  const cosY = Math.cos((rot.yaw ?? 0) * Math.PI / 180), sinY = Math.sin((rot.yaw ?? 0) * Math.PI / 180);
  // The same toLocal convention the moving path uses: yaw about the feet, feet at the bottom.
  const lo = {
    x: (origin.x - feet.x) * cosY - (origin.z - feet.z) * sinY,
    y: origin.y - feet.y,
    z: (origin.x - feet.x) * sinY + (origin.z - feet.z) * cosY,
  };
  const ld = { x: dir.x * cosY - dir.z * sinY, y: dir.y, z: dir.x * sinY + dir.z * cosY };
  // A hit's local face normal back to world (the inverse of the yaw rotation above).
  const worldNormal = (nx, ny, nz) => ({ x: nx * cosY + nz * sinY, y: ny, z: -nx * sinY + nz * cosY });
  const hitOf = (t, n) => ({
    id: obj.id,
    distance: t,
    position: { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t },
    normal: n,
  });

  const sc = obj.staticCollider;
  if (sc) {
    // Cull the whole soup with its bounds sphere first, in local space (the soup is authored in the
    // object's own frame). A ray entering the sphere starts at t0; one starting inside starts at 0.
    const b = sc.bounds;
    const ox = lo.x - b.cx, oy = lo.y - b.cy, oz = lo.z - b.cz;
    const bq = ox * ld.x + oy * ld.y + oz * ld.z;
    const cc = ox * ox + oy * oy + oz * oz - b.r * b.r;
    const disc = bq * bq - cc;
    if (disc < 0) return null;
    const t0 = -bq - Math.sqrt(disc);
    if (t0 > maxDist) return null;
    const hit = triSoupHit(sc, lo, ld, t0 > 0 ? t0 : 0, maxDist);
    if (hit == null) return null;
    // A hit whose outward normal points along the ray can only come from inside a closed convex soup
    // (or a backface): that triangle is the far face seen from within, and the wall that matters is
    // behind the origin. Flip it, so the response normal points back out the way the ray came in.
    let { nx, ny, nz } = hit;
    if (nx * ld.x + ny * ld.y + nz * ld.z > 0) { nx = -nx; ny = -ny; nz = -nz; }
    return hitOf(hit.t, worldNormal(nx, ny, nz));
  }

  // Plain primitive statics: the same shapes the renderer builds (feet at the bottom, centred above).
  const p = obj.primitive ?? {};
  if (p.kind === "box" || p.kind === "cylinder") {
    // A cylinder meets rays as the square box around it; a box mirrors buildPrimitive's size spellings.
    const h0 = p.kind === "box" ? boxHalf(p) : { x: p.radius ?? 0.5, y: (p.height ?? 1) / 2, z: p.radius ?? 0.5 };
    const half = { x: h0.x + pad, y: h0.y + pad, z: h0.z + pad };
    const hit = slabHit(lo, ld, { x: 0, y: half.y, z: 0 }, half, maxDist);
    if (hit == null || hit.axis < 0) return null;
    const a = ["x", "y", "z"][hit.axis];
    const n = { x: 0, y: 0, z: 0 };
    // The response normal on the hit axis is always -sign(ld[a]): on an entry face that is the
    // outward face normal; when the origin started inside (slabHit answered the exit face) it is the
    // inward direction that shoves the hull back out the way it came in.
    n[a] = -Math.sign(ld[a]);
    return hitOf(hit.t, worldNormal(n.x, n.y, n.z));
  }
  if (p.kind === "sphere") {
    const r = p.radius ?? 0.5;
    // The renderer's sphere hangs on the feet (buildPrimitive never lifts SphereGeometry), so the
    // collider centres at the feet too: (0, 0, 0) local.
    const ox = lo.x, oy = lo.y, oz = lo.z;
    const bq = ox * ld.x + oy * ld.y + oz * ld.z;
    const cc = ox * ox + oy * oy + oz * oz - r * r;
    const disc = bq * bq - cc;
    if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    const near = -bq - sq;
    // Origin inside the sphere: the near root is behind the ray, so answer the far root and point the
    // radial normal back at the origin — the wall that matters is the one the ray would leave through.
    const t = near >= 0 ? near : -bq + sq;
    const s = near >= 0 ? 1 : -1;
    if (t < 0 || t > maxDist) return null;
    const hx = ox + ld.x * t, hy = oy + ld.y * t, hz = oz + ld.z * t;
    const l = Math.hypot(hx, hy, hz) || 1;
    return hitOf(t, worldNormal((s * hx) / l, (s * hy) / l, (s * hz) / l));
  }
  return null;
}

// Ray vs the tri soup (Möller–Trumbore). Triangles are wound outward by scripts/lib/mesh.js face(), so
// a hit from outside carries the front face's outward normal; a ray that starts inside the closed soup
// first meets the far face, whose outward normal points along the ray, and rayStatic flips it back at
// the origin. Skips everything before the bounds entry point and never looks past tMax; returns the
// nearest {t, nx, ny, nz} or null.
function triSoupHit(sc, o, d, tMin, tMax) {
  const pos = sc.positions, idx = sc.indices;
  let best = null;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
    const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
    const hx = d.y * e2z - d.z * e2y, hy = d.z * e2x - d.x * e2z, hz = d.x * e2y - d.y * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (det > -1e-9 && det < 1e-9) continue;
    const f = 1 / det;
    const sx = o.x - pos[a], sy = o.y - pos[a + 1], sz = o.z - pos[a + 2];
    const u = f * (sx * hx + sy * hy + sz * hz);
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = f * (d.x * qx + d.y * qy + d.z * qz);
    if (v < 0 || u + v > 1) continue;
    const t = f * (e2x * qx + e2y * qy + e2z * qz);
    if (t < tMin || t > tMax) continue;
    if (best == null || t < best.t) {
      const l = Math.hypot(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x) || 1;
      best = { t, nx: (e1y * e2z - e1z * e2y) / l, ny: (e1z * e2x - e1x * e2z) / l, nz: (e1x * e2y - e1y * e2x) / l };
    }
  }
  return best;
}

function bodyHalf(obj) {
  const p = obj.primitive ?? {};
  if (p.kind === "sphere") return { x: p.radius, y: p.radius, z: p.radius };
  if (p.kind === "box") return { x: (p.size?.x ?? p.size ?? 1) / 2, y: (p.size?.y ?? p.size ?? 1) / 2, z: (p.size?.z ?? p.size ?? 1) / 2 };
  // The racing tank's authored hull (templates/tank.js) — used for its contact rays and ramming.
  return { x: 1.6, y: 1.1, z: 3.0 };
}

// Half extents of a STATIC box primitive, spelled the way buildPrimitive resolves them: `size` (number
// or {x,y,z}) or `{width, height, depth}`. The progress board is authored in the latter, and bodyHalf
// would read it as a 1 m cube. Kept off bodyHalf so no moving-body surface changes with it.
function boxHalf(p) {
  const s = p.size ?? { x: p.width, y: p.height, z: p.depth };
  const dims = typeof s === "number" ? { x: s, y: s, z: s } : s;
  return { x: (dims?.x ?? 1) / 2, y: (dims?.y ?? 1) / 2, z: (dims?.z ?? 1) / 2 };
}

// Ray vs an axis-aligned box. Returns {t, axis, exit}: an origin outside gets the entry crossing; an
// origin that starts inside (the entry tmin never rose above 0, so axis stays -1) gets the exit
// crossing instead. axis names the slab of whichever face was returned, so a caller can name the face
// it hit. The moving path reads only t: an outside probe answers exactly what it always did, and an
// inside probe now carries the far wall where it used to read 0.
function slabHit(o, d, c, half, maxDist) {
  let tmin = 0, tmax = maxDist, axis = -1, exitAxis = -1;
  const axes = ["x", "y", "z"];
  for (let ai = 0; ai < 3; ai++) {
    const a = axes[ai];
    const oa = o[a] - c[a], da = d[a];
    if (Math.abs(da) < 1e-8) { if (Math.abs(oa) > half[a]) return null; continue; }
    const inv = 1 / da;
    let t1 = (-half[a] - oa) * inv, t2 = (half[a] - oa) * inv;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    if (t1 > tmin) { tmin = t1; axis = ai; }
    if (t2 < tmax) { tmax = t2; exitAxis = ai; }
    if (tmin > tmax) return null;
  }
  if (tmin >= 0 && axis >= 0) return { t: tmin, axis, exit: false };
  // Origin inside: tmin never rose, so the first face the ray can still meet is the far wall.
  if (tmax >= 0) return { t: tmax, axis: exitAxis, exit: true };
  return null;
}

// The public raycast: terrain always, bodies when asked. Honours ignoreEntities / excludeTags /
// physicsOnly / bodies:"all" exactly as the tree's calls pass them.
//
// Two flags name the surfaces explicitly, because "physicsOnly" on its own is ambiguous: the wall probes in
// scripts/tank.js use it to mean "walls, not the floor they stand on", while the hull's six belt-contact
// rays need the opposite — the floor, and not the bodies it is standing next to.
//   terrain: include the height field. Defaults to !physicsOnly.
//   bodies:  "all" | "none" | undefined. "none" skips the object table entirely.
export function raycast(ctx, origin, direction, opts = {}) {
  const rt = ctx.__runtime ?? ctx;
  const dir = rayDir(direction);
  const maxDist = opts.distance ?? 100;
  const ignore = new Set(toIds(opts.ignoreEntities));
  const exclude = new Set(opts.excludeTags ? toArray(opts.excludeTags) : []);

  let best = null;
  if (opts.terrain ?? !opts.physicsOnly) {
    const th = raycastTerrain(rt, origin, dir, maxDist);
    if (th) best = th;
  }
  const wantBodies = opts.bodies === "all" ? true
    : opts.bodies === "none" ? false
    : opts.physicsOnly || opts.bodies !== "static";
  // `radius` fattens the BODY test and nothing else: a projectile with a bore has a physical width, and a
  // near miss inside it should still connect. It never invents a hit against the ground. An earlier
  // version walked the ray and called anything within `radius` of the height field a terrain hit, which
  // meant a shell fired level from a muzzle two metres up found "ground" on its second sample and died
  // less than a metre from its own gun.
  const fatten = Number.isFinite(opts.radius) ? Math.max(0, opts.radius) : 0;
  if (wantBodies) {
    for (const obj of rt.objects.values()) {
      if (obj.dead) continue;
      if (ignore.has(obj.id)) continue;
      if (obj.tags.length && [...exclude].some((t) => obj.tags.includes(t))) continue;
      // A body with no primitive draws nothing, so there is nothing there to hit. The player's avatar is
      // exactly this: a character controller with a collider and no mesh, left on the circuit at the origin
      // where it stood before it took a tank. Raycasts were stopping on it — a shell died 2.5 m from its own
      // muzzle, and a tank crossing the start line could scrape a wall nobody can see. Hit what is visible.
      if (!obj.primitive) continue;
      const b = rayBody(obj, origin, dir, maxDist, fatten);
      if (b && (best == null || b.distance < best.distance)) best = b;
    }
  }
  return best;
}

function toIds(v) {
  if (!v) return [];
  return (Array.isArray(v) ? v : [v]).map((x) => (typeof x === "string" ? x : x?.id)).filter(Boolean);
}
function toArray(v) { return Array.isArray(v) ? v : [v]; }

// getInputRay(ctx, input) — the camera-to-cursor ray, or null with no pointer. The shot follows it.
export function getInputRay(ctx, input) {
  const rt = ctx.__runtime ?? ctx;
  const r = rt.renderer;
  if (!r) return null;
  return r.inputRay(input) ?? null;
}

// --- integration --------------------------------------------------------------------------------

// Semi-implicit Euler with the authored force/torque entries and gravity. Dynamic and kinematic bodies
// both run it; a kinematic body simply has its forces cleared each tick (the bot driver moves it).
// Forces first, then body-vs-body shoving, then poses: a shove applied after the poses would move a hull
// that has already spent this tick's velocity.
export function integrate(rt, dt) {
  const gravity = rt.world.place?.gravity ?? { x: 0, y: -24, z: 0 };
  for (const obj of rt.objects.values()) {
    if (obj.dead) continue;
    const body = obj.physics?.body;
    if (!body || body === "static") continue; // scenery never integrates: gravity would jitter it against the clamp

    if (body === "kinematic") {
      // Driven by script: clear any forces and just apply gravity + keep the pose.
      obj.forces = {};
      obj.velocity = { ...obj.velocity, y: obj.velocity.y + gravity.y * dt };
      continue;
    }

    const mass = Math.max(1, obj.physics.mass ?? 1000);
    let fx = 0, fy = gravity.y * mass, fz = 0;
    let tx = 0, ty = 0, tz = 0;
    for (const entry of Object.values(obj.forces)) {
      if (!entry) continue;
      if (entry.force) { fx += entry.force.x; fy += entry.force.y; fz += entry.force.z; }
      if (entry.torque) { tx += entry.torque.x; ty += entry.torque.y; tz += entry.torque.z; }
    }
    // linearDamping / angularDamping slow the hull like the authored tank numbers ask.
    const ld = obj.physics.linearDamping ?? 0, ad = obj.physics.angularDamping ?? 0;
    obj.velocity = {
      x: (obj.velocity.x + (fx / mass) * dt) * (1 - ld * dt),
      y: (obj.velocity.y + (fy / mass) * dt) * (1 - ld * dt),
      z: (obj.velocity.z + (fz / mass) * dt) * (1 - ld * dt),
    };
    // Torque uses inertia; approximate with mass for the tank's spin servo to bite.
    const inertia = mass;
    obj.angularVelocity = {
      x: (obj.angularVelocity.x + (tx / inertia) * dt) * (1 - ad * dt),
      y: (obj.angularVelocity.y + (ty / inertia) * dt) * (1 - ad * dt),
      z: (obj.angularVelocity.z + (tz / inertia) * dt) * (1 - ad * dt),
    };
  }
  shove(rt, dt);
  for (const obj of rt.objects.values()) {
    if (obj.dead || !obj.physics?.body || obj.physics.body === "static") continue;
    // A frozen hull (the help-pause) is pinned on the ground plane. Its suspension forces must keep running
    // or it would fall through the terrain, but on camber their lateral component outruns the side-grip cap
    // and rolls it. Pinned after the shove so that path is covered too; y stays so gravity still settles it.
    if (obj.physics.body === "dynamic" && obj.state?.frozen) {
      obj.velocity = { ...obj.velocity, x: 0, z: 0 };
    }
    applyPose(rt, obj, dt);
  }
}

// --- one body leaning on another -------------------------------------------------------------------
// Nothing else in the tree exchanges force between two moving bodies, so without this six tanks on a
// twenty-metre road drive straight through each other. This is a shove, not a bounce: the two hulls are
// separated along whichever XZ axis they overlap least, with a spring on the overlap and a dashpot on the
// closing speed, and the force is CAPPED so a pile-up can never fire a tank across the map. Only dynamic
// bodies are moved here: a bot is kinematic and scripts/bot-drive.js owns it, so a bot is never pushed.
const SHOVE = { k: 120000, c: 12000, cap: 11000, stack: 3 }; // N/m, N per m/s, N ceiling, overlaps summed
const MOVING = new Set(["dynamic", "kinematic", "character"]);

function shove(rt, dt) {
  const list = [];
  for (const obj of rt.objects.values()) {
    if (obj.dead || !MOVING.has(obj.physics?.body)) continue;
    const h = bodyHalf(obj), yaw = (obj.rotation?.yaw ?? 0) * D2R;
    list.push({ obj, hx: h.x, hz: h.z, c: Math.cos(yaw), s: Math.sin(yaw) });
  }
  if (list.length < 2) return;
  for (let i = 0; i < list.length; i++) {
    const A = list[i];
    if (A.obj.physics.body !== "dynamic") continue; // a bot is driven kinematically; it is never pushed
    let ax = 0, az = 0, hits = 0;
    for (let j = 0; j < list.length && hits < SHOVE.stack; j++) {
      if (i === j) continue;
      const B = list[j], sh = A.obj.physics.shove ?? SHOVE;
      const dx = B.obj.feetPosition.x - A.obj.feetPosition.x, dz = B.obj.feetPosition.z - A.obj.feetPosition.z;
      if (dx * dx + dz * dz > (A.hx + A.hz + B.hx + B.hz) ** 2) continue; // reject on the bounding circle first
      if (Math.abs(B.obj.feetPosition.y - A.obj.feetPosition.y) > 4) continue; // the other hull is in the air
      // Oriented-box overlap on the ground plane. A hull's own axes in world space: local x -> (c, -s),
      // local z -> (s, c); the same convention rayBody()'s toLocal() uses.
      const lx = dx * A.c - dz * A.s, lz = dx * A.s + dz * A.c;
      const ex = Math.abs(A.c * B.c + A.s * B.s) * (A.hx + B.hx) + Math.abs(A.c * B.s - A.s * B.c) * (A.hz + B.hz);
      const ez = Math.abs(A.s * B.c - A.c * B.s) * (A.hx + B.hx) + Math.abs(A.s * B.s + A.c * B.c) * (A.hz + B.hz);
      const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
      if (px <= 0 || pz <= 0) continue; // clear on at least one axis: not touching
      hits++;
      // separate along the axis they overlap least, which is the direction a shove actually reads as
      const onX = px <= pz, pen = onX ? px : pz, n = (onX ? Math.sign(lx) : Math.sign(lz)) || 1;
      const ux = onX ? A.c : A.s, uz = onX ? -A.s : A.c; // that axis, in world
      const rel = (A.obj.velocity.x - B.obj.velocity.x) * ux + (A.obj.velocity.z - B.obj.velocity.z) * uz; // closing
      // Two dynamic hulls each take the force and separate at 2f/m. A kinematic partner cannot move at all
      // (scripts/bot-drive.js owns it), so the same RELATIVE separation means this hull takes twice the force.
      // The cap is applied after that doubling, so a bot ramming a tank shoves it at most 2 x cap.
      const share = B.obj.physics.body === "dynamic" ? 1 : 2;
      const f = Math.min(sh.cap, sh.k * pen + sh.c * Math.min(0, rel)) * share;
      ax -= ux * f * n; az -= uz * f * n;
    }
    if (ax || az) {
      const m = Math.max(1, A.obj.physics.mass ?? 1000);
      A.obj.velocity = { ...A.obj.velocity, x: A.obj.velocity.x + (ax / m) * dt, z: A.obj.velocity.z + (az / m) * dt };
    }
  }
}

function applyPose(rt, obj, dt) {
  const v = obj.velocity, w = obj.angularVelocity;
  obj.feetPosition = { x: obj.feetPosition.x + v.x * dt, y: obj.feetPosition.y + v.y * dt, z: obj.feetPosition.z + v.z * dt };
  obj.rotation = {
    ...obj.rotation,
    yaw: (obj.rotation.yaw ?? 0) + (w.y * 180) / Math.PI * dt,
    pitch: (obj.rotation.pitch ?? 0) + (w.x * 180) / Math.PI * dt,
    roll: (obj.rotation.roll ?? 0) + (w.z * 180) / Math.PI * dt,
  };
  // Ground: a body below the terrain is set on it and its downward velocity killed (simple, stable).
  const gy = rt.terrainHeightAt(obj.feetPosition.x, obj.feetPosition.z);
  if (obj.feetPosition.y <= gy) {
    obj.feetPosition.y = gy;
    if (v.y < 0) obj.velocity = { ...v, y: 0 };
    obj.grounded = true;
  } else obj.grounded = false;
}
