// Wall-niche props eU (44402) + ruins kit ZF (44317) with builders XF/q_/X_/
// YF/Y_/KF/K_ (43975-44316). Verbatim silhouettes and RNG streams.
import { Matrix4 } from "three";
import { Ke, Pt, yt, Ht, nn, Ah, type Vec2 } from "../util";
import { Be, Dn, Ts, gn, Xo, yf, ae, vr, type BuilderGrid, type Rgb } from "./builder";
import { Yt } from "../palette";
import type { qz, PropsSinkLite } from "./terrainMap";
import type { CliffResult } from "./terrainMap";

const xs = yt(11775136);
const Oo = yt(8223356);
const ef = yt(13023644);
const x3 = yt(Yt.env.amber);
const _f = yt(14264650);
const place = new Matrix4();

// j_ (43975): yf box centered on a point.
function j_(
  b: Be,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  topColor: Rgb,
  sideColor: Rgb,
  glow = 0,
): void {
  place.makeTranslation(x, y - sy / 2 + 0.04, z);
  yf(b, place, sx, sz, sy, 0, topColor, sideColor, glow);
}

// XF (43980): star lamp.
function XF(): BufferLike {
  const b = new Be();
  gn(
    b,
    [
      [0, -0.1, 0, 0.36],
      [0, 0.1, 0, 0.36],
      [0, 0.14, 0, 0.3],
      [0, 0.24, 0, 0.3],
      [0, 0.28, 0, 0.2],
    ],
    { sides: 8, c0: Oo, c1: xs },
  );
  gn(
    b,
    [
      [0, 0.28, 0, 0.15],
      [0, 0.82, 0, 0.11],
      [0, 0.86, 0, 0.17],
      [0, 0.93, 0, 0.19],
    ],
    { sides: 8, c0: Pt(Oo, xs, 0.5), c1: xs, cap: true },
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Dn + Math.PI / 4;
    const px = Math.cos(a) * 0.16;
    const pz = Math.sin(a) * 0.16;
    gn(
      b,
      [
        [px, 0.93, pz, 0.03],
        [px, 1.2, pz, 0.03],
      ],
      { sides: 4, c0: Oo, c1: xs },
    );
  }
  Xo(b, 0, 0.95, 0, 0.26, 0.085, 0, 0, Ht(x3, 0.85), [1, 0.86, 0.55], 1, 7);
  gn(
    b,
    [
      [0, 1.19, 0, 0.27],
      [0, 1.23, 0, 0.29],
      [0, 1.3, 0, 0.17],
      [0, 1.44, 0, 0.045],
      [0, 1.52, 0, 0.03],
    ],
    { sides: 8, c0: Oo, c1: Pt(xs, ef, 0.5), cap: true },
  );
  Ts(b, 0, 1.55, 0, 0.045, 0.045, 0.045, {
    detail: 0,
    seed: 3,
    bottom: _f,
    top: Ht(_f, 1.2),
    glow: 0.2,
  });
  return b.build() as BufferLike;
}

// E8 (44033): inlay arcs.
function E8(
  b: Be,
  centerAt: (u: number, v: number, w: number) => [number, number, number],
  _a: number,
  _b: number,
  _c: number,
  radius: number,
  arcs: number,
  seed: number,
): void {
  const cols: Rgb = [0.62, 0.9, 0.95];
  const strip = (ring: [number, number][], w: number): void => {
    for (let i = 0; i < ring.length - 1; i++) {
      const [x0, y0] = ring[i];
      const [x1, y1] = ring[i + 1];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * w;
      const ny = (dx / len) * w;
      const c0 = centerAt(x0 - nx, y0 - ny, 0.012);
      const c1 = centerAt(x0 + nx, y0 + ny, 0.012);
      const c2 = centerAt(x1 + nx, y1 + ny, 0.012);
      const c3 = centerAt(x1 - nx, y1 - ny, 0.012);
      const v0 = b.vertex(c0[0], c0[1], c0[2], cols, _a, _b, _c, 0, arcs, 0, 1);
      const v1 = b.vertex(c1[0], c1[1], c1[2], cols, _a, _b, _c, 0, arcs, 0, 1);
      const v2 = b.vertex(c2[0], c2[1], c2[2], cols, _a, _b, _c, 0, arcs, 0, 1);
      const v3 = b.vertex(c3[0], c3[1], c3[2], cols, _a, _b, _c, 0, arcs, 0, 1);
      b.quad(v0, v1, v2, v3);
      b.quad(v3, v2, v1, v0);
    }
  };
  for (let i = 0; i < 3; i++) {
    const r = radius * (0.42 + i * 0.22);
    const a0 = 0.5 + nn(i, seed, 5) * 0.8;
    const span = 1.5 + nn(i, seed, 9) * 1.2;
    const ring: [number, number][] = [];
    for (let s = 0; s <= 6; s++) {
      const a = a0 + (span * s) / 6;
      ring.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    strip(ring, radius * 0.022);
  }
  const dial: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Dn;
    const r = radius * (i % 2 === 0 ? 0.2 : 0.09);
    dial.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  strip(dial, radius * 0.02);
}

// q_ (44080): stele.
function q_(seed: number): BufferLike {
  const rng = new Ke(seed);
  const b = new Be();
  const w = 1.1;
  const d = 0.2;
  const height = rng.range(1.35, 1.6);
  const lean = rng.range(0.2, 0.45) * (rng.chance(0.5) ? 1 : -1);
  const halfW = w / 2;
  const halfD = d / 2;
  const capH = height - Math.max(0, lean);
  const capY = height + Math.min(0, lean);
  const corners = [
    [-halfD, -0.15, -halfW],
    [halfD, -0.15, -halfW],
    [halfD, -0.15, halfW],
    [-halfD, -0.15, halfW],
    [-halfD * 0.85, capH, -halfW * 0.9],
    [halfD * 0.85, capH, -halfW * 0.9],
    [halfD * 0.85, capY, halfW * 0.9],
    [-halfD * 0.85, capY, halfW * 0.9],
  ];
  const face = (quad: [number, number, number, number], ca: Rgb, cb: Rgb): void => {
    const a = corners[quad[0]];
    const bb = corners[quad[1]];
    const c = corners[quad[2]];
    const e1x = bb[0] - a[0];
    const e1y = bb[1] - a[1];
    const e1z = bb[2] - a[2];
    const e2x = c[0] - a[0];
    const e2y = c[1] - a[1];
    const e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    const ids = quad.map((idx, i) => b.vertex(corners[idx][0], corners[idx][1], corners[idx][2], i < 2 ? ca : cb, nx, ny, nz, 0, 0, 0, i < 2 ? 0.75 : 1));
    b.quad(ids[0], ids[1], ids[2], ids[3]);
  };
  const stoneDark = Pt(Oo, xs, 0.35);
  face([1, 2, 6, 5], stoneDark, xs);
  face([3, 0, 4, 7], stoneDark, Ht(xs, 0.9));
  face([0, 1, 5, 4], stoneDark, xs);
  face([2, 3, 7, 6], stoneDark, xs);
  face([4, 5, 6, 7], ef, ef);
  E8(b, (u, v, w) => [halfD * 0.93 + w, 0.2 + (height - 0.35) * 0.52 + v, u], 1, 0, 0, 0.42, 0.4, seed);
  Ts(b, 0, 0.02, 0.1, 0.34, 0.14, 0.62, {
    detail: 0,
    bump: 0.2,
    seed,
    bottom: Oo,
    top: xs,
    flat: true,
  });
  return b.build() as BufferLike;
}

// X_ (44176): fallen stele.
function X_(seed: number): BufferLike {
  const rng = new Ke(seed);
  const b = new Be();
  const size = rng.range(1.1, 1.5);
  place.makeRotationZ(rng.range(0.03, 0.09)).setPosition(0, 0.02, 0);
  yf(b, place, size, 0.95, 0.16, 0.03, xs, Pt(Oo, xs, 0.4));
  E8(b, (u, v, w) => [u, 0.185 + w + u * 0.05, v], 0, 1, 0, 0.36, 0.3, seed);
  place.makeRotationY(rng.range(0.3, 0.9)).setPosition(size * 0.5 + 0.32, 0, rng.range(-0.2, 0.2));
  yf(b, place, 0.42, 0.5, 0.13, 0.03, Ht(xs, 0.94), Oo);
  return b.build() as BufferLike;
}

// YF (44227): flag pole + cloth.
function YF(): BufferLike {
  const b = new Be();
  const pole = yt(5915446);
  gn(
    b,
    [
      [0, -0.1, 0, 0.055],
      [0, 2.6, 0, 0.04],
    ],
    { sides: 5, c0: Ht(pole, 0.7), c1: pole },
  );
  Ts(b, 0, 2.66, 0, 0.07, 0.09, 0.07, {
    detail: 0,
    seed: 5,
    bottom: _f,
    top: Ht(_f, 1.25),
    glow: 0.15,
  });
  const rows = 3;
  const startY = 2.52;
  const width = 0.72;
  const drop = 1.05;
  let prev: number[] | null = null;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const halfW = (width / 2) * (1 - t);
    const forward = 0.04 + t * drop;
    const shade = 0.86 + 0.14 * (1 - t);
    const v0 = b.vertex(0, startY - width / 2 + halfW, forward, [shade, shade, shade], 1, 0.1, 0, t * t * 1.1, 0, 1, 1);
    const v1 = b.vertex(0, startY - width / 2 - halfW, forward, [shade * 0.9, shade * 0.9, shade * 0.9], 1, 0.1, 0, t * t * 1.1, 0, 1, 1);
    if (prev) {
      b.quad(prev[0], prev[1], v1, v0);
      b.quad(v0, v1, prev[1], prev[0]);
    }
    prev = [v0, v1];
  }
  return b.build() as BufferLike;
}

// Y_ (44301): mooring post.
function Y_(seed: number): BufferLike {
  const rng = new Ke(seed);
  const b = new Be();
  const height = rng.range(0.36, 0.44);
  gn(
    b,
    [
      [0, -0.08, 0, 0.17],
      [0, height * 0.5, 0, 0.14],
      [0, height * 0.56, 0, 0.115],
      [0, height * 0.66, 0, 0.115],
      [0, height * 0.72, 0, 0.15],
      [0, height, 0, 0.13],
    ],
    { sides: 6, c0: Oo, c1: xs, cap: true },
  );
  return b.build() as BufferLike;
}

// KF (44320): watcher statue.
function KF(): BufferLike {
  const b = new Be();
  const stoneMid = Pt(Oo, xs, 0.3);
  j_(b, 0, 0.34, 0, 0.82, 0.38, 0.82, xs, stoneMid);
  j_(b, 0, 0.46, 0, 0.66, 0.12, 0.66, ef, xs);
  gn(
    b,
    [
      [0, 0.46, 0, 0.3],
      [0, 0.9, 0, 0.25],
      [0, 1.45, 0, 0.23],
      [0.01, 1.82, 0, 0.3],
      [0.02, 1.96, 0, 0.2],
    ],
    { sides: 8, c0: stoneMid, c1: xs, cap: true },
  );
  Ts(b, 0.04, 2.12, 0, 0.22, 0.26, 0.21, {
    detail: 1,
    bump: 0.03,
    seed: 11,
    bottom: Pt(stoneMid, xs, 0.5),
    top: ef,
    puffCenter: [0, 2, 0],
    puff: 0.3,
  });
  const eyeCol: Rgb = [0.06, 0.06, 0.09];
  const eyeBase = b.vertex(0.2, 2.08, 0, eyeCol, 1, 0, 0);
  const ring: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Dn;
    ring.push(b.vertex(0.215, 2.08 + Math.sin(a) * 0.15, Math.cos(a) * 0.11, Ht(eyeCol, 1.6), 1, 0, 0));
  }
  for (let i = 0; i < 7; i++) b.tri(eyeBase, ring[i], ring[(i + 1) % 7]);
  for (const side of [-1, 1])
    gn(
      b,
      [
        [0.02, 1.8, side * 0.27, 0.085],
        [0.14, 1.55, side * 0.3, 0.075],
        [0.3, 1.42, side * 0.14, 0.06],
      ],
      { sides: 5, c0: xs, c1: Pt(xs, ef, 0.5), cap: true },
    );
  const halo = (axis: "x" | "z"): void => {
    const pts: [number, number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Dn;
      const ca = Math.cos(a) * 0.2;
      const sa = Math.sin(a) * 0.2;
      pts.push(axis === "x" ? [0.36, 1.46 + sa, ca, 0.02] : [0.36 + ca, 1.46 + sa * 0.35, sa * 0.94, 0.02]);
    }
    gn(b, pts, { sides: 4, c0: _f, c1: Ht(_f, 1.15), glow: 0.12 });
  };
  halo("x");
  halo("z");
  Ts(b, 0.36, 1.46, 0, 0.055, 0.055, 0.055, {
    detail: 0,
    seed: 2,
    bottom: [0.7, 0.95, 1],
    top: [0.9, 1, 1],
    glow: 0.9,
  });
  return b.build() as BufferLike;
}

// K_ (44301 area): inlay arc slab.
function K_(seed: number): BufferLike {
  const rng = new Ke(seed);
  const b = new Be();
  const inner = 0.95;
  const outer = 1.3;
  const span = rng.range(1.2, 1.9);
  const cols: Rgb = [0.62, 0.9, 0.95];
  const rows: number[][] = [];
  for (let i = 0; i <= 7; i++) {
    const a = -span / 2 + (span * i) / 7;
    const shade = 0.9 + nn(i, seed, 3) * 0.18;
    rows.push([
      b.vertex(Math.cos(a) * inner, 0.035, Math.sin(a) * inner, Ht(xs, shade), 0, 1, 0),
      b.vertex(Math.cos(a) * outer, 0.035, Math.sin(a) * outer, Ht(xs, shade * 0.95), 0, 1, 0),
    ]);
  }
  for (let i = 0; i < 7; i++) b.quad(rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]);
  for (let i = 0; i < 7; i++) {
    const a = -span / 2 + (span * (i + 0.5)) / 7;
    const w = 0.02;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const g0 = b.vertex(ca * (inner + 0.08) + sa * w, 0.043, sa * (inner + 0.08) - ca * w, cols, 0, 1, 0, 0, 0.3, 0, 1);
    const g1 = b.vertex(ca * (outer - 0.08) + sa * w, 0.043, sa * (outer - 0.08) - ca * w, cols, 0, 1, 0, 0, 0.3, 0, 1);
    const g2 = b.vertex(ca * (outer - 0.08) - sa * w, 0.043, sa * (outer - 0.08) + ca * w, cols, 0, 1, 0, 0, 0.3, 0, 1);
    const g3 = b.vertex(ca * (inner + 0.08) - sa * w, 0.043, sa * (inner + 0.08) + ca * w, cols, 0, 1, 0, 0, 0.3, 0, 1);
    b.quad(g0, g1, g2, g3);
  }
  return b.build() as BufferLike;
}

export interface RuinsKit {
  starLamp: BufferLike;
  steles: BufferLike[];
  fallenSteles: BufferLike[];
  flag: BufferLike;
  mooringPosts: BufferLike[];
  watcher: BufferLike;
  inlayArcs: BufferLike[];
  dispose(): void;
}

// ZF (44317): ruins kit.
export function ZF(): RuinsKit {
  const kit: Record<string, BufferLike | BufferLike[]> = {
    starLamp: XF(),
    steles: [q_(61), q_(67)],
    fallenSteles: [X_(71), X_(73)],
    flag: YF(),
    mooringPosts: [Y_(79), Y_(83)],
    watcher: KF(),
    inlayArcs: [K_(89), K_(97)],
  };
  const all: BufferLike[] = [];
  for (const v of Object.values(kit)) if (Array.isArray(v)) all.push(...v); else all.push(v);
  return {
    ...(kit as unknown as RuinsKit),
    dispose: () => all.forEach((g) => g.dispose()),
  };
}

// tU (44383): nearest lane point.
function laneProject(ctx: qz, p: Vec2): Vec2 {
  let best = Infinity;
  const out = { x: p.x, y: p.y };
  for (const lane of Object.values(ctx.map.lanes))
    for (let i = 1; i < lane.length; i++) {
      const a = lane[i - 1];
      const b = lane[i];
      const d = Ah(p, a, b);
      if (d < best) {
        best = d;
        const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2));
        out.x = a.x + (b.x - a.x) * t;
        out.y = a.y + (b.y - a.y) * t;
      }
    }
  return out;
}

interface KitLike {
  watcher: unknown;
  steles: unknown[];
  fallenSteles: unknown[];
  flag: unknown;
  mooringPosts: unknown[];
  inlayArcs: unknown[];
  starLamp: unknown;
}

type Grid = BuilderGrid;

// eU (44402): place props at cliff niches, tower flags, lane inlays.
export function eU(
  grid: Grid,
  kit: KitLike,
  ctx: qz,
  cliffs: CliffResult[],
  props: PropsSinkLite,
  claims: { reserve(x: number, z: number): void },
  motes: { x: number; y: number; z: number; radius: number; color: Rgb; count: number; mode: number; range: number; size: number }[],
): void {
  const map = ctx.map;
  const rng = new Ke(9091);
  cliffs.forEach((cliff) => {
    for (const n of cliff.niches) {
      const yaw = vr(n.ox, n.oz);
      const px = n.x + n.ox * 1.4;
      const pz = n.z + n.oz * 1.4;
      const nearCamp = ctx.campDist(px, pz) < 6;
      const roll = rng.next();
      const tint: Rgb = Ht([1, 1, 1], rng.range(0.9, 1.04));
      if ((nearCamp && roll < 0.55) || roll < 0.12) {
        grid.add(kit.watcher, ae(n.x - n.ox * 0.08, n.y - 0.04, n.z - n.oz * 0.08, yaw + rng.range(-0.12, 0.12), 0.92), { tint });
        props.aoBlobs.push({ x: n.x, y: n.y + 0.03, z: n.z, r: 0.75, strength: 0.42 });
      } else if (roll < 0.36) {
        grid.add(rng.pick(kit.steles), ae(n.x - n.ox * 0.12, n.y, n.z - n.oz * 0.12, yaw + rng.range(-0.2, 0.2), 0.95, 0.95, 0, rng.range(-0.1, 0.02)), { tint, glow: 1 });
        props.aoBlobs.push({ x: n.x, y: n.y + 0.03, z: n.z, r: 0.8, strength: 0.4 });
      } else {
        grid.add(kit.starLamp, ae(n.x + n.ox * 0.08, n.y - 0.02, n.z + n.oz * 0.08, yaw + Math.PI / 8, 1.08), { tint, glow: 1 });
        props.aoBlobs.push({ x: n.x, y: n.y + 0.03, z: n.z, r: 0.6, strength: 0.38 });
        claims.reserve(n.x, n.z);
        props.glows.push({ x: px - n.ox * 0.3, z: pz - n.oz * 0.3, y: 0.03, r: 1.8, color: x3 });
        motes.push({ x: n.x, y: n.y + 1.2, z: n.z, radius: 0.5, color: x3, count: 2, mode: 0, range: 0.6, size: 0.6 });
      }
    }
  });
  const cloths: Rgb[] = [yt(3108832), yt(14169388)];
  for (const tower of map.towers) {
    const lanePt = laneProject(ctx, tower.pos);
    let dx = tower.pos.x - lanePt.x;
    let dz = tower.pos.y - lanePt.y;
    const len = Math.hypot(dx, dz);
    if (len < 0.3) {
      dx = 0.7;
      dz = 0.7;
    } else {
      dx /= len;
      dz /= len;
    }
    const gx = dx * 0.8;
    const gz = dz * 0.8 - 0.6;
    const glen = Math.hypot(gx, gz) || 1;
    grid.add(kit.flag, ae(tower.pos.x + (gx / glen) * 1.4, 0, tower.pos.y + (gz / glen) * 1.4, rng.range(-0.3, 0.3), 1), { tint: cloths[tower.team], maskedTint: true });
  }
  const posts: Vec2[] = [];
  const bound = map.bound;
  for (let y = -bound + 1; y < bound - 1; y += 0.35)
    for (let x = -bound + 1; x < bound - 1; x += 0.35) {
      const lane = ctx.laneDist(x, y);
      if (lane < 0.3 || lane > 0.65) continue;
      const river = ctx.riverDist(x, y);
      if (river < 0.55 || river > 0.9 || ctx.solidDist(x, y) < 0.5) continue;
      if (posts.some((p) => Math.hypot(p.x - x, p.y - y) < 2.2)) continue;
      posts.push({ x, y });
    }
  for (const p of posts)
    grid.add(rng.pick(kit.mooringPosts), ae(p.x, 0, p.y, rng.range(0, 6.2831853), rng.range(0.95, 1.1), 1, rng.range(-0.06, 0.06), rng.range(-0.06, 0.06)), { tint: Ht([1, 1, 1], rng.range(0.88, 1.02)) });
  for (const lane of Object.values(map.lanes)) {
    let carry = rng.range(4, 9);
    for (let i = 1; i < lane.length; i++) {
      const a = lane[i - 1];
      const b = lane[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      for (; carry < len; carry += rng.range(9, 15)) {
        const side = rng.chance(0.5) ? 1 : -1;
        const off = map.laneWidth / 2 + rng.range(0.75, 1.3);
        const px = a.x + ux * carry - uy * side * off;
        const pz = a.y + uy * carry + ux * side * off;
        const roll = rng.next();
        const yaw = rng.range(0, 6.2831853);
        if (ctx.laneDist(px, pz) < 0.55 || ctx.riverDist(px, pz) < 1.4 || ctx.baseDist(px, pz) < 1 || ctx.padDist(px, pz) < 0.8 || ctx.solidDist(px, pz) < 0.8 || ctx.bushDist(px, pz) < 0.6 || ctx.campDist(px, pz) < 0.5) continue;
        if (roll < 0.45)
          grid.add(rng.pick(kit.fallenSteles), ae(px, 0, pz, yaw, rng.range(0.85, 1)), { shadow: false, tint: Ht([1, 1, 1], rng.range(0.86, 1)), glow: 1 });
        else
          grid.add(rng.pick(kit.inlayArcs), ae(px, 0, pz, yaw, rng.range(0.8, 1.05)), { shadow: false, tint: Ht([1, 1, 1], rng.range(0.82, 0.98)), glow: 1 });
      }
      carry -= len;
    }
  }
}

type BufferLike = ReturnType<Be["build"]>;
export type { Vec2, KitLike, Grid, CliffResult };
