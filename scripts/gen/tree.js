// A chunky toy-like tree: params.kind "pine" (stacked cones), "oak" (lumpy canopy) or "bush" (no trunk).
// Seeded per object in the single placed form. The scatter form — params.items = [[kind, x, z, yaw,
// scale, seed], …], with params.go = [x,z] saying where groundY samples from — lays a whole copse
// through ONE Batch off a fixed palette of greens: a hillside of forty trees costs a dozen draw groups
// instead of two hundred, which is the only reason a circuit this size can be planted at all.
import { cyl, blob, Batch } from "../lib/mesh.js";

// Four named greens per species. A jittered colour per crown is what used to cost a draw group per tree;
// what a player reads at 60 m is WHICH green, not how many shades of it there are.
const PINE = ["oklch(0.34 0.09 154)", "oklch(0.40 0.10 150)", "oklch(0.46 0.11 146)", "oklch(0.29 0.08 156)"];
const OAK = ["oklch(0.50 0.13 128)", "oklch(0.57 0.14 122)", "oklch(0.44 0.11 136)", "oklch(0.62 0.13 118)"];
const BUSH = ["oklch(0.44 0.12 134)", "oklch(0.51 0.13 128)", "oklch(0.38 0.10 140)"];
const TRUNK = "oklch(0.42 0.06 55)";
const KIND = ["pine", "oak", "bush"];
const PAL = [PINE, OAK, BUSH];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// A drawing context carrying one position, one yaw and one scale, so the three kinds below are written
// once and used both for a single placed tree and for one item in a scatter.
function at(ctx, x, y, z, yawDeg, s) {
  const a = (yawDeg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  const t = (v) => {
    const out = [];
    for (let i = 0; i < v.length; i += 3) {
      const lx = v[i] * s, ly = v[i + 1] * s, lz = v[i + 2] * s;
      out.push(x + lx * c + lz * sn, y + ly, z - lx * sn + lz * c);
    }
    return out;
  };
  return { tri: (...v) => ctx.tri(...t(v)), quad: (...v) => ctx.quad(...t(v)), noise3d: (a, b, d) => ctx.noise3d(a, b, d) };
}
const pick = (pal, r) => pal[Math.min(pal.length - 1, Math.floor((r < 0 ? r + 1 : r) * pal.length))];
// which palette entry a tree wears, decided by its seed alone — so the colour layers can be built first
// and the geometry that belongs to each one found afterwards
const leafOf = (kind, seed) => {
  const h = Math.imul((seed | 0) + 1, 2654435761) >>> 0;
  return pick(PAL[kind], ((h >>> 8) % 1000) / 1000);
};

// the foliage of one tree, drawn into an already-placed context at ground height `g`
function drawLeaf(c, g, kind, r, lo) {
  if (kind === "bush") {
    const n = lo ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = i ? 0.7 + r() * 0.4 : 0, s = i ? 0.8 + r() * 0.3 : 1.2;
      blob(c, Math.cos(a) * d, g + s * 0.55, Math.sin(a) * d, s * 1.1, s * 0.8, s, lo ? 0 : 1, 0.3, r() * 50, -0.6);
    }
  } else if (kind === "pine") {
    const h = 7 + r() * 4, tiers = lo ? 2 : 4;
    for (let i = 0; i < tiers; i++) {
      const f = i / tiers, y = g + h * (0.22 + f * 0.62), rad = (2.6 - f * 1.9) * (0.9 + r() * 0.2);
      cyl(c, 0, y, 0, rad, 0, h * 0.42, lo ? 6 : 9, false, true);
    }
  } else {
    const h = 4.5 + r() * 2, n = lo ? 1 : 4;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = i ? 1.2 + r() * 0.6 : 0, s = i ? 1.7 + r() * 0.6 : 2.6;
      blob(c, Math.cos(a) * d, g + h + (i ? r() * 0.8 - 0.3 : 0.5), Math.sin(a) * d, s, s * 0.82, s, lo ? 0 : 1, 0.28, r() * 50);
    }
  }
}
function drawTrunk(c, g, kind, lo) {
  if (kind === "bush") return;
  if (kind === "pine") cyl(c, 0, g - 0.3, 0, 0.32, 0.18, 3.1, lo ? 5 : 7);
  else cyl(c, 0, g - 0.3, 0, 0.42, 0.28, 3.6, lo ? 5 : 7);
}

export function geometry(ctx) {
  const lo = ctx.lod >= 4;
  ctx.roughness(0.95);
  const items = ctx.params.items;
  if (!items?.length) {
    // the single placed tree, exactly as it was: a fresh random per piece, one crown colour per crown
    const kind = ctx.params.kind ?? "pine";
    const r = ctx.random;
    if (kind === "bush") {
      const n = lo ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const a = r() * 6.28, d = i ? 0.7 + r() * 0.4 : 0, s = i ? 0.8 + r() * 0.3 : 1.2;
        ctx.color(pick(BUSH, r()));
        blob(ctx, Math.cos(a) * d, s * 0.55, Math.sin(a) * d, s * 1.1, s * 0.8, s, lo ? 0 : 1, 0.3, r() * 50, -0.6);
      }
      return;
    }
    ctx.color(TRUNK);
    if (kind === "pine") {
      const h = 7 + r() * 4;
      cyl(ctx, 0, -0.3, 0, 0.32, 0.18, h * 0.35, lo ? 5 : 7);
      const tiers = lo ? 2 : 4;
      for (let i = 0; i < tiers; i++) {
        const f = i / tiers, y = h * (0.22 + f * 0.62), rad = (2.6 - f * 1.9) * (0.9 + r() * 0.2);
        ctx.color(pick(PINE, f * 0.6 + r() * 0.4));
        cyl(ctx, 0, y, 0, rad, 0, h * 0.42, lo ? 6 : 9, false, true);
      }
    } else {
      const h = 4.5 + r() * 2;
      cyl(ctx, 0, -0.3, 0, 0.42, 0.28, h * 0.62, lo ? 5 : 7);
      const n = lo ? 1 : 4;
      for (let i = 0; i < n; i++) {
        const a = r() * 6.28, d = i ? 1.2 + r() * 0.6 : 0, s = i ? 1.7 + r() * 0.6 : 2.6;
        ctx.color(pick(OAK, r()));
        blob(ctx, Math.cos(a) * d, h + (i ? r() * 0.8 - 0.3 : 0.5), Math.sin(a) * d, s, s * 0.82, s, lo ? 0 : 1, 0.28, r() * 50);
      }
    }
    return;
  }

  // --- the scatter form ---------------------------------------------------------------------------
  const [gx, gz] = ctx.params.go ?? [0, 0];
  const gy0 = ctx.groundY(gx, gz);
  const ground = (it) => ctx.groundY(it[1] + gx, it[2] + gz) - gy0;
  const b = new Batch(ctx);
  b.add("trunk", { color: TRUNK, roughness: 0.95 }, (c) => {
    for (const it of items) drawTrunk(at(c, it[1], ground(it), it[2], it[3], it[4] ?? 1), 0, it[0], lo);
  });
  for (let k = 0; k < KIND.length; k++) {
    for (const key of PAL[k]) {
      b.add("leaf:" + key, { color: key, roughness: 0.95 }, (c) => {
        for (const it of items) {
          if (it[0] !== k || leafOf(k, it[5] ?? 1) !== key) continue;
          const r = rng((it[5] ?? 1) * 9176 + 13);
          drawLeaf(at(c, it[1], ground(it), it[2], it[3], it[4] ?? 1), 0, k, r, lo);
        }
      });
    }
  }
  b.flush();
}

export function collider(ctx) {
  // A scatter is planted off the racing line, behind a barrier: a copse is scenery, not something a tank
  // can hit, and forty trunk colliders per run is forty bodies the physics step would rather not carry.
  if (ctx.params.items?.length) return null;
  if (ctx.params.kind === "bush") return null;
  cyl(ctx, 0, -0.5, 0, 0.45, 0.45, 4, 6, true, true);
}