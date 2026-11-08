// Static colliders for wall-like scenery (issue #31, option A2). The gen scripts already export
// collider() functions that draw the solid volume through the same BuildCtx API their geometry uses;
// this module runs them headlessly, stamps the tri soup on the object, and flips its physics to a
// real static body, which physics.js rayBody then answers with the face it hit.
//
// Whitelist on purpose: only fence, hedge, barrier, gantry and shortcut gate stand where a tank
// drives. Everything else (countryside tiles, farms, cottages, grandstands, town rows, bridges,
// ramps, trees, crowds) stays pass-through exactly as it is today, collider export or not.
//
// Free of imports from ../engine/renderer.js: the physics side must not lean on the engine. The only
// machinery shared with the renderer is the tree loader, so a gen script resolves identically in both.
//
// One-shot by contract: wireStaticColliders runs once from placeStatics after settle(). Objects spawned
// later never get soups — no live spawner creates whitelisted scenery today — so a late arrival of
// these scripts stays pass-through until the next place load.

import { loadModule } from "../loader/tree.js";

const WHITELIST = new Set([
  "scripts/gen/fence.js",
  "scripts/gen/hedge.js",
  "scripts/gen/barrier.js",
  "scripts/gen/gantry.js",
  "scripts/gen/shortcut-gate.js",
]);

// A headless stand-in for BuildCtx, carrying only what the whitelisted colliders call (verified by
// reading all five): params, lod, groundY, and the tri/quad emitters the mesh helpers draw through.
// Material methods stay renderer-only. A collider that strays hits a TypeError, and the object is
// logged and skipped rather than half-stamped.
function colliderCtx(rt, params) {
  const positions = [];
  const indices = [];
  return {
    params,
    lod: 0,
    positions,
    indices,
    groundY(x, z) { return rt.terrainHeightAt(x, z); },
    tri(a0, a1, a2, b0, b1, b2, c0, c1, c2) {
      const base = positions.length / 3;
      positions.push(a0, a1, a2, b0, b1, b2, c0, c1, c2);
      indices.push(base, base + 1, base + 2);
    },
    quad(a0, a1, a2, b0, b1, b2, c0, c1, c2, d0, d1, d2) {
      const base = positions.length / 3;
      positions.push(a0, a1, a2, b0, b1, b2, c0, c1, c2, d0, d1, d2);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    },
  };
}

// Run one script's collider() and pack its triangles. The soup lives in the object's local frame, the
// same space the visual mesh occupies: both run the same script with the same params, lod and groundY.
// Returns null for an empty soup.
export function buildStaticCollider(rt, mod, params) {
  const fn = mod.collider;
  if (typeof fn !== "function") throw new Error("no collider() export");
  const ctx = colliderCtx(rt, params);
  fn(ctx);
  if (!ctx.indices.length) return null;
  const pos = new Float32Array(ctx.positions);
  const idx = new Uint32Array(ctx.indices);
  // Bounding sphere: the axis-aligned box's centre, radius out to the farthest vertex. Non-finite
  // vertices poison both, so they fail loudly here instead of becoming a collider nothing hits.
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    if (pos[i] < minX) minX = pos[i];
    if (pos[i] > maxX) maxX = pos[i];
    if (pos[i + 1] < minY) minY = pos[i + 1];
    if (pos[i + 1] > maxY) maxY = pos[i + 1];
    if (pos[i + 2] < minZ) minZ = pos[i + 2];
    if (pos[i + 2] > maxZ) maxZ = pos[i + 2];
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
  if (!Number.isFinite(cx + cy + cz)) throw new Error("collider produced non-finite vertices");
  let r = 0;
  for (let i = 0; i < pos.length; i += 3) {
    r = Math.max(r, Math.hypot(pos[i] - cx, pos[i + 1] - cy, pos[i + 2] - cz));
  }
  return { positions: pos, indices: idx, bounds: { cx, cy, cz, r } };
}

// Scene YAML speaks `physics: static` (a bare string) where bodies are objects; normalise to the body
// shape, keeping any fields an authored object already carried.
function staticPhysics(v) {
  if (v && typeof v === "object") return { ...v, body: "static" };
  return { body: "static" };
}

// Stamp every object that should meet a tank as a wall. Runs once from placeStatics after settle(),
// so feet are resolved and template children have landed. Safe to run again: it rebuilds the same
// soup and rewrites physics to the same shape.
export async function wireStaticColliders(runtime) {
  for (const obj of runtime.objects.values()) {
    if (obj.dead) continue;
    const prim = obj.primitive;
    const script = prim?.script;
    if (script) {
      if (!WHITELIST.has(script)) continue;
      const phys = obj.physics;
      // An authored moving body stays moving: the soup is scenery-only, and stamping would flip a
      // dynamic hull to static. Skip the object entirely, physics and soup alike.
      if (phys && typeof phys === "object" && phys.body && phys.body !== "static") {
        runtime.log("static collider skips moving body", script, obj.id);
        continue;
      }
      try {
        const mod = await loadModule(script);
        const soup = buildStaticCollider(runtime, mod, prim.params ?? {});
        if (soup) obj.staticCollider = soup;
        else runtime.log("static collider empty", script, obj.id);
      } catch (e) {
        runtime.log("static collider build failed", script, obj.id, String(e));
      }
      obj.physics = staticPhysics(obj.physics);
      continue;
    }
    // A plain primitive may carry physics static itself (the progress board's box). Box, sphere and
    // cylinder meet rays through physics.js's primitive paths, so they need no soup. Unknown kinds
    // stay untouched.
    const phys = obj.physics;
    const isStatic = phys === "static" || (phys && typeof phys === "object" && phys.body === "static");
    if (!isStatic) continue;
    if (prim?.kind === "box" || prim?.kind === "sphere" || prim?.kind === "cylinder") {
      obj.physics = staticPhysics(phys);
    }
  }
}
