// A countryside hedgerow run: a clipped leafy body with lumpy crowns and a few taller hawthorns.
// Origin at the run's centre on the ground, length along local X. params.len (m), seed shapes it.
//
// The scatter form — params.items = [[x, z, yaw, len, h, seed], …] with params.go = [x,z] — lays a
// whole field edge through one Batch off a fixed palette. Each run's plan is rolled ONCE from its seed
// and then walked by every colour layer, so the hawthorn in row 7 has its trunk under the trunk colour
// and its blossom under the blossom colour instead of the whole tree arriving in one tint.
import { box, blob, cyl, Batch } from "../lib/mesh.js";

const HEDGE = ["oklch(0.47 0.11 140)", "oklch(0.53 0.13 132)", "oklch(0.42 0.10 148)"];
const CROWN = ["oklch(0.50 0.12 132)", "oklch(0.57 0.14 126)", "oklch(0.44 0.11 142)"];
const TRUNK = "oklch(0.4 0.05 55)";
const BLOSSOM = "oklch(0.95 0.03 350)";

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function at(ctx, x, y, z, yawDeg) {
  const a = (yawDeg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  const t = (v) => {
    const out = [];
    for (let i = 0; i < v.length; i += 3) out.push(x + v[i] * c + v[i + 2] * sn, y + v[i + 1], z - v[i] * sn + v[i + 2] * c);
    return out;
  };
  return { tri: (...v) => ctx.tri(...t(v)), quad: (...v) => ctx.quad(...t(v)), noise3d: (a, b, d) => ctx.noise3d(a, b, d) };
}
const pick = (pal, r) => pal[Math.min(pal.length - 1, Math.floor((r < 0 ? r + 1 : r) * pal.length))];

// Roll one run into a draw list — pure data, no ctx — so every colour layer sees the same shapes.
function plan(len, h, r, lod) {
  const n = lod >= 3 ? Math.ceil(len / 4) : Math.ceil(len / 1.8);
  const lumps = [];
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * (len / n) + (r() - 0.5) * 0.6, s = 0.8 + r() * 0.35;
    lumps.push({ x, z: (r() - 0.5) * 0.25, rx: (len / n) * 0.72, ry: s * 0.62, seed: r() * 40, col: pick(CROWN, r()) });
  }
  const thorn = lod <= 3 && r() < 0.6 ? { x: (r() - 0.5) * len * 0.7, seed: r() * 40 } : null;
  const blossom = [];
  if (thorn && lod <= 2) for (let k = 0; k < 6; k++) {
    const a = r() * 6.28;
    blossom.push([thorn.x + Math.cos(a) * 1.1, h + 0.8 + r() * 0.9, Math.sin(a) * 1.0]);
  }
  return { lumps, thorn, blossom };
}

export function geometry(ctx) {
  const { len = 8, h = 1.7, w = 1.5 } = ctx.params, r = ctx.random, lod = ctx.lod;
  ctx.roughness(0.95);
  const items = ctx.params.items;
  if (!items?.length) {
    ctx.color(HEDGE[0]);
    box(ctx, 0, -0.6, 0, len, h * 0.75 + 0.6, w);      // sunk, so a slope never shows daylight under it
    if (lod >= 5) return;
    const p = plan(len, h, r, lod);
    for (const L of p.lumps) {
      ctx.color(L.col);
      blob(ctx, L.x, h * 0.72, L.z, L.rx, L.ry, w * 0.62, lod >= 3 ? 0 : 1, 0.3, L.seed, -0.5);
    }
    if (p.thorn) {
      ctx.color(TRUNK); cyl(ctx, p.thorn.x, 0.8, 0, 0.14, 0.1, 1.6, 5);
      ctx.color(CROWN[0]); blob(ctx, p.thorn.x, h + 1.1, 0, 1.3, 1.1, 1.2, lod >= 2 ? 0 : 1, 0.3, p.thorn.seed, -0.5);
      ctx.color(BLOSSOM);
      for (const [x, y, z] of p.blossom) box(ctx, x, y, z, 0.18, 0.18, 0.18);
    }
    return;
  }

  const [gx, gz] = ctx.params.go ?? [0, 0];
  const gy0 = ctx.groundY(gx, gz);
  const atOf = (c, it) => at(c, it[0], ctx.groundY(it[0] + gx, it[1] + gz) - gy0, it[1], it[2]);
  const rolled = items.map((it) => ({ it, p: plan(it[3], it[4], rng((it[5] ?? 1) * 9176 + 13), lod) }));
  const b = new Batch(ctx);
  b.add("body", { color: HEDGE[0], roughness: 0.95 }, (c) => {
    // box(ctx, cx, y0, cz, sx, sy, sz). Dropping the leading 0 shifted every later argument, and `sy`/`sz`
    // arrived as undefined: the body came out as NaN vertices, whose bounding sphere three.js refuses, so
    // every scattered hedge silently had no body at all.
    for (const it of items) box(atOf(c, it), 0, -0.6, 0, it[3], it[4] * 0.75 + 0.6, w);
  });
  if (lod >= 5) { b.flush(); return; }
  for (const key of CROWN) {
    b.add("crown:" + key, { color: key, roughness: 0.95 }, (c) => {
      for (const r0 of rolled) {
        for (const L of r0.p.lumps) {
          if (L.col !== key) continue;
          blob(atOf(c, r0.it), L.x, r0.it[4] * 0.72, L.z, L.rx, L.ry, w * 0.62, lod >= 3 ? 0 : 1, 0.3, L.seed, -0.5);
        }
      }
    });
  }
  if (rolled.some((r0) => r0.p.thorn)) {
    b.add("twig", { color: TRUNK, roughness: 0.95 }, (c) => {
      for (const r0 of rolled) if (r0.p.thorn) cyl(atOf(c, r0.it), r0.p.thorn.x, 0.8, 0, 0.14, 0.1, 1.6, 5);
    });
    b.add("hawthorn", { color: CROWN[0], roughness: 0.95 }, (c) => {
      for (const r0 of rolled) if (r0.p.thorn) blob(atOf(c, r0.it), r0.p.thorn.x, r0.it[4] + 1.1, 0, 1.3, 1.1, 1.2, lod >= 2 ? 0 : 1, 0.3, r0.p.thorn.seed, -0.5);
    });
    if (lod <= 2) {
      b.add("blossom", { color: BLOSSOM, roughness: 0.95 }, (c) => {
        for (const r0 of rolled) for (const [x, y, z] of r0.p.blossom) box(atOf(c, r0.it), x, y, z, 0.18, 0.18, 0.18);
      });
    }
  }
  b.flush();
}

export function collider(ctx) {
  const { len = 8, h = 1.7, w = 1.5 } = ctx.params;
  const items = ctx.params.items;
  if (!items?.length) {
    box(ctx, 0, -0.6, 0, len, h * 0.75 + 0.6, w);
    return;
  }
  // One body box per scattered item, the same anchor, lift and size the body layer in geometry()
  // draws (ground sampled through the run's go point, sunk 0.6 into it). Crowns are leaves. A tank
  // meets the trunk wall.
  const [gx, gz] = ctx.params.go ?? [0, 0];
  const gy0 = ctx.groundY(gx, gz);
  for (const it of items) {
    const y = ctx.groundY(it[0] + gx, it[1] + gz) - gy0;
    box(ctx, it[0], y - 0.6, it[1], it[3], it[4] * 0.75 + 0.6, w, (it[2] * Math.PI) / 180);
  }
}
