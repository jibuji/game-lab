// A rain-dark boulder, sunk into the ground. params.size (m across), seeded shape.
//
// The scatter form — params.items = [[x, z, size, seed], …] with params.go = [x,z] — puts a whole
// scree field or a rockery in one Batch off four stone colours, because a boulder is small enough that
// nobody ever notices it is lumpy and large enough that a hundred of them is a hundred draw groups.
import { blob, Batch } from "../lib/mesh.js";

const STONE = ["oklch(0.72 0.015 240)", "oklch(0.80 0.015 255)", "oklch(0.64 0.015 248)"];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function at(ctx, x, y, z) {
  return {
    tri: (...v) => ctx.tri(v[0] + x, v[1] + y, v[2] + z, v[3], v[4], v[5], v[6], v[7], v[8]),
    quad: (...v) => ctx.quad(v[0] + x, v[1] + y, v[2] + z, v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11]),
    noise3d: (a, b, d) => ctx.noise3d(a, b, d),
  };
}
// one boulder at local ground height g, s half-width: the shape rolls out of the seed so every stone
// in a field is a different stone
function stone(c, g, s, r, lod) {
  blob(c, 0, g + s * 0.45, 0, s * (1 + r() * 0.3), s * (0.7 + r() * 0.25), s, lod >= 3 ? 1 : 2, 0.35, r() * 40);
}

export function geometry(ctx) {
  const items = ctx.params.items;
  if (!items?.length) {
    const { size = 1.6 } = ctx.params, s = size / 2, r = rng(ctx.random() * 4294967295);
    ctx.albedo("assets/textures/terrain-rock-realistic-albedo.png");
    ctx.color(STONE[Math.floor(r() * 3)]); ctx.roughness(0.8);
    stone(ctx, 0, s, r, ctx.lod);
    return;
  }
  const [gx, gz] = ctx.params.go ?? [0, 0];
  const gy0 = ctx.groundY(gx, gz);
  const b = new Batch(ctx);
  const rolled = items.map((it) => {
    const pick = rng((it[3] ?? 1) * 2654435761 >>> 8);
    return { it, r: rng((it[3] ?? 1) * 9176 + 13), col: STONE[Math.floor(pick() * STONE.length) % STONE.length] };
  });
  for (const key of STONE) {
    b.add("rock:" + key, { color: key, roughness: 0.8, albedo: "assets/textures/terrain-rock-realistic-albedo.png" }, (c) => {
      for (const q of rolled) {
        if (q.col !== key) continue;
        stone(at(c, q.it[0], ctx.groundY(q.it[0] + gx, q.it[1] + gz) - gy0, q.it[1]), 0, q.it[2] / 2, q.r, ctx.lod);
      }
    });
  }
  b.flush();
}
export function collider(ctx) {
  const items = ctx.params.items;
  if (items?.length) return null;           // a scree field is scenery, not something a tank can hit
  const { size = 1.6 } = ctx.params, s = size / 2;
  blob(ctx, 0, s * 0.45, 0, s * 0.95, s * 0.7, s * 0.9, 0, 0, 0);
}