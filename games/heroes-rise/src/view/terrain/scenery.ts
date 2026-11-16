// Scenery kit CN (39673) + prop builders (38844-39673) + gate kits w_ (39838)
// + ruins kit ZF (44317) + team palettes d3 (39717). All verbatim silhouettes.
import { Matrix4 } from "three";
import { Ke, Pt, yt, Ht, nn } from "../util";
import { Be, Dn, Dx, Ho, Ts, Xo, gn, icosphere, yf } from "./builder";
import { Yt } from "../palette";

export type Rgb = [number, number, number];
export { Be };

const Rh = yt(4863280);
const Ch = yt(Yt.env.trunk);
const na = Yt.env;

// pN (39092): flattened dodecap boulder.
function pN(
  b: Be,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  seed: number,
  detail: number,
  c0: Rgb,
  c1: Rgb,
): void {
  const ico = (function () {
    // Local import avoidance: builder.icosphere is re-exported below.
    return icosphere(detail);
  })();
  const rng = new Ke(seed * 31 + 7);
  const planes: [number, number, number, number][] = [];
  const count = detail > 0 ? 6 : 3;
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Dn);
    const up = i === 0 ? rng.range(0.75, 0.95) : rng.range(-0.1, 0.55);
    const v = Math.sqrt(Math.max(0, 1 - up * up));
    planes.push([Math.cos(a) * v, up, Math.sin(a) * v, rng.range(0.52, 0.82)]);
  }
  const base = b.vertexCount;
  for (let i = 0; i < ico.verts.length; i++) {
    let [vx, vy, vz] = ico.verts[i];
    for (const [px, py, pz, pd] of planes) {
      const d = vx * px + vy * py + vz * pz - pd;
      if (d > 0) {
        vx -= px * d;
        vy -= py * d;
        vz -= pz * d;
      }
    }
    const k = 1 + (nn(i, seed, 71) - 0.5) * 0.1;
    const hy = Math.max(-0.42, vy * k);
    const t = Math.min(1, Math.max(0, (hy + 0.42) / 1.2));
    const color = Ht(Pt(c0, c1, t * t * (3 - 2 * t)), 0.94 + nn(i, seed, 5) * 0.12);
    b.vertex(x + vx * k * sx, y + hy * sy, z + vz * k * sz, color, 0, 1, 0, 0, 0, 0, 0.68 + 0.32 * t);
  }
  for (const [a, bb, c] of ico.tris) b.tri(base + a, base + bb, base + c);
}


// c2 (38848): canopy tree.
function c2(seed: number, opt?: { dark?: number; mid?: number; light?: number }): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const height = rng.range(1.75, 2.15);
  const leanX = rng.range(-0.22, 0.22);
  const leanZ = rng.range(-0.18, 0.18);
  gn(
    b,
    [
      [0, -0.2, 0, 0.3],
      [leanX * 0.3, height * 0.4, leanZ * 0.3, 0.2],
      [leanX * 0.8, height * 0.85, leanZ * 0.8, 0.14],
      [leanX, height + 0.95, leanZ, 0.06],
    ],
    { sides: 5, c0: Rh, c1: Ch, sway0: 0, sway1: 0.15 },
  );
  const dark = yt(opt?.dark ?? na.canopyDark);
  const mid = yt(opt?.mid ?? na.canopy);
  const light = yt(opt?.light ?? na.canopyLight);
  const center: [number, number, number] = [leanX, height + 0.35, leanZ];
  const phase = rng.range(0, Dn);
  for (let i = 0; i < 3; i++) {
    const a = phase + (i / 3) * Dn + rng.range(-0.3, 0.3);
    const r = rng.range(0.56, 0.7);
    const canopyR = rng.range(0.86, 1);
    const px = leanX + Math.cos(a) * r;
    const pz = leanZ + Math.sin(a) * r;
    const py = height + rng.range(-0.05, 0.14);
    if (i < 2)
      gn(
        b,
        [
          [leanX * 0.7, height * 0.72, leanZ * 0.7, 0.08],
          [px * 0.75 + leanX * 0.25, py - 0.12, pz * 0.75 + leanZ * 0.25, 0.04],
        ],
        { sides: 3, c0: Rh, c1: Ch, sway1: 0.2 },
      );
    Ho(b, px, py, pz, canopyR, {
      lobes: 8,
      dark: Ht(dark, 0.9),
      mid: Pt(dark, mid, 0.55),
      light: Pt(dark, mid, 0.95),
      seed: seed + i * 13,
      sway0: 0.3,
      sway1: 0.55,
      puffCenter: center,
      puff: 0.35,
      thick: 0.5,
    });
  }
  const extra = 2 + rng.int(2);
  for (let i = 0; i < extra; i++) {
    const a = phase + Math.PI / 3 + (i / extra) * Dn + rng.range(-0.35, 0.35);
    const r = rng.range(0.32, 0.46);
    const canopyR = rng.range(0.72, 0.86);
    Ho(
      b,
      leanX + Math.cos(a) * r,
      height + rng.range(0.5, 0.64),
      leanZ + Math.sin(a) * r,
      canopyR,
      {
        lobes: 8,
        dark,
        mid,
        light: Pt(mid, light, 0.28),
        seed: seed + 50 + i * 17,
        sway0: 0.4,
        sway1: 0.7,
        puffCenter: center,
        puff: 0.35,
        thick: 0.52,
      },
    );
  }
  Ho(
    b,
    leanX + rng.range(-0.12, 0.12),
    height + rng.range(1.02, 1.14),
    leanZ + rng.range(-0.12, 0.12),
    rng.range(0.6, 0.7),
    {
      lobes: 7,
      dark: Pt(dark, mid, 0.7),
      mid: Pt(mid, light, 0.3),
      light: Pt(mid, light, 0.62),
      seed: seed + 99,
      sway0: 0.55,
      sway1: 0.85,
      puffCenter: center,
      puff: 0.3,
      thick: 0.6,
    },
  );
  return b.build() as BufferGeometryLike;
}

// fN (38931): willow.
function fN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const height = rng.range(2, 2.4);
  const lean = rng.range(-0.3, 0.3);
  gn(
    b,
    [
      [0, -0.2, 0, 0.28],
      [lean * 0.4, height * 0.5, 0, 0.19],
      [lean, height, 0.05, 0.12],
      [lean * 1.1, height + 0.7, 0.05, 0.05],
    ],
    { sides: 5, c0: Rh, c1: Ch, sway1: 0.15 },
  );
  const dark = yt(2779730);
  const mid = yt(5938274);
  const light = yt(11128946);
  const center: [number, number, number] = [lean, height + 0.2, 0];
  const phase = rng.range(0, Dn);
  const lobes: number[][] = [];
  for (let i = 0; i < 3; i++) {
    const a = phase + (i / 3) * Dn + rng.range(-0.25, 0.25);
    const r = rng.range(0.55, 0.7);
    const canopyR = rng.range(0.85, 1);
    const px = lean + Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const py = height + rng.range(0, 0.15);
    lobes.push([px, py, pz, canopyR]);
    Ho(b, px, py, pz, canopyR, {
      lobes: 8,
      dark,
      mid: Pt(dark, mid, 0.7),
      light: mid,
      seed: seed + i * 7,
      sway0: 0.35,
      sway1: 0.6,
      puffCenter: center,
      puff: 0.35,
      thick: 0.5,
    });
  }
  Ho(b, lean, height + 0.68, 0, 0.82, {
    lobes: 8,
    dark: Pt(dark, mid, 0.5),
    mid,
    light,
    seed: seed + 41,
    sway0: 0.5,
    sway1: 0.8,
    puffCenter: center,
    puff: 0.25,
    thick: 0.5,
  });
  const fronds = 9;
  for (let i = 0; i < fronds; i++) {
    const lobe = lobes[i % 3];
    const a = rng.range(0, Dn);
    const px = lobe[0] + Math.cos(a) * lobe[3] * rng.range(0.6, 0.92);
    const pz = lobe[2] + Math.sin(a) * lobe[3] * rng.range(0.6, 0.92);
    const py = lobe[1] + 0.02;
    const drop = rng.range(0.8, 1.35);
    const w = 0.045;
    const nx = Math.cos(a + 1.57) * w;
    const nz = Math.sin(a + 1.57) * w;
    const v0 = b.vertex(px - nx, py, pz - nz, mid, Math.cos(a), 0.3, Math.sin(a), 0.4);
    const v1 = b.vertex(px + nx, py, pz + nz, mid, Math.cos(a), 0.3, Math.sin(a), 0.4);
    const v2 = b.vertex(px - nx * 0.7, py - drop * 0.55, pz - nz * 0.7, Pt(mid, light, 0.5), Math.cos(a), 0.3, Math.sin(a), 0.9);
    const v3 = b.vertex(px + nx * 0.7, py - drop * 0.55, pz + nz * 0.7, Pt(mid, light, 0.5), Math.cos(a), 0.3, Math.sin(a), 0.9);
    const v4 = b.vertex(px, py - drop, pz, light, Math.cos(a), 0.3, Math.sin(a), 1.4);
    b.quad(v0, v1, v3, v2);
    b.tri(v2, v3, v4);
  }
  return b.build() as BufferGeometryLike;
}

// dN (39006): far tree (simplified canopy).
function dN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const height = rng.range(1.7, 2.3);
  gn(
    b,
    [
      [0, -0.2, 0, 0.26],
      [0, height + 0.5, 0, 0.1],
    ],
    { sides: 4, c0: Rh, c1: Ch },
  );
  const dark = yt(na.canopyDark);
  const mid = yt(na.canopy);
  const light = yt(na.canopyLight);
  const r = rng.range(1.2, 1.5);
  const center: [number, number, number] = [0, height, 0];
  Ho(b, 0, height, 0, r, {
    lobes: 6,
    dark,
    mid: Pt(dark, mid, 0.7),
    light: mid,
    seed,
    sway0: 0.25,
    sway1: 0.55,
    puffCenter: center,
    puff: 0.3,
    thick: 0.6,
  });
  Ho(b, rng.range(-0.3, 0.3), height + r * 0.5, rng.range(-0.3, 0.3), r * 0.68, {
    lobes: 6,
    dark: Pt(dark, mid, 0.6),
    mid: Pt(mid, light, 0.4),
    light,
    seed: seed + 3,
    sway0: 0.5,
    sway1: 0.8,
    puffCenter: center,
    puff: 0.3,
    thick: 0.6,
  });
  return b.build() as BufferGeometryLike;
}

// hN (39048): pine.
function hN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const height = rng.range(3.2, 4.4);
  gn(
    b,
    [
      [0, -0.2, 0, 0.22],
      [0, height * 0.5, 0, 0.12],
    ],
    { sides: 5, c0: Rh, c1: Ch },
  );
  const tiers = 3;
  const dark = yt(1857096);
  const light = yt(6202722);
  for (let t = 0; t < tiers; t++) {
    const y = height * (0.22 + t * 0.24);
    const tip = y + height * 0.36;
    const spread = (1.25 - t * 0.33) * rng.range(0.9, 1.1);
    const sides = 7;
    const outer = Pt(dark, light, t * 0.18);
    const inner = Pt(dark, light, 0.45 + t * 0.2);
    const apex = b.vertex(0, tip, 0, inner, 0, 1, 0, 0.5 + t * 0.2);
    const ring: number[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Dn + t * 0.4;
      const r = spread * (0.9 + nn(i, t, seed) * 0.2);
      ring.push(
        b.vertex(Math.cos(a) * r, y - (i % 2) * 0.12, Math.sin(a) * r, outer, Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8, 0.3 + t * 0.15),
      );
    }
    for (let i = 0; i < sides; i++) b.tri(ring[i], apex, ring[(i + 1) % sides]);
  }
  return b.build() as BufferGeometryLike;
}

// uN (39084): shrub.
function uN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const dark = yt(na.canopyDark);
  const mid = yt(na.canopy);
  const light = Pt(mid, yt(na.canopyLight), 0.55);
  const puffs = 2 + rng.int(2);
  const center: [number, number, number] = [0, 0.1, 0];
  for (let i = 0; i < puffs; i++) {
    const a = rng.range(0, Dn);
    const off = i === 0 ? 0 : rng.range(0.28, 0.5);
    const r = i === 0 ? rng.range(0.52, 0.66) : rng.range(0.34, 0.46);
    Ho(b, Math.cos(a) * off, r * (i === 0 ? 0.42 : 0.22), Math.sin(a) * off, r, {
      lobes: 6,
      dark,
      mid,
      light,
      seed: seed + i * 5,
      sway0: 0.05,
      sway1: 0.3,
      puffCenter: center,
      puff: 0.35,
      thick: 0.62,
    });
  }
  return b.build() as BufferGeometryLike;
}

// y_ (39139): rock / boulder.
function y_(seed: number, big: boolean): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const dark = yt(na.rockDark);
  const light = yt(na.rockLight);
  const parts = big ? 2 + rng.int(2) : 1;
  for (let i = 0; i < parts; i++) {
    const scale = i === 0 ? 1 : rng.range(0.42, 0.66);
    const a = rng.range(0, Dn);
    const off = i === 0 ? 0 : rng.range(0.68, 0.95);
    pN(
      b,
      Math.cos(a) * off,
      scale * rng.range(0.28, 0.42),
      Math.sin(a) * off,
      scale * rng.range(0.9, 1.2),
      scale * rng.range(0.62, 0.9),
      scale * rng.range(0.8, 1.1),
      seed + i * 7,
      big && i === 0 ? 1 : 0,
      Pt(dark, light, 0.15),
      Pt(dark, light, 0.85),
    );
  }
  b.computeNormals(35);
  return b.build() as BufferGeometryLike;
}

// v_ (39154): crystal cluster.
function v_(seed: number, big: boolean): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const spikes = big ? 5 + rng.int(3) : 3 + rng.int(2);
  for (let i = 0; i < spikes; i++) {
    const main = i === 0;
    const a = rng.range(0, Dn);
    const off = main ? 0 : rng.range(0.22, 0.5) * (big ? 1.5 : 1);
    const h = (main ? rng.range(1.1, 1.5) : rng.range(0.45, 0.95)) * (big ? 1.7 : 1);
    const w = h * rng.range(0.13, 0.18);
    const tilt = main ? rng.range(-0.12, 0.12) : rng.range(0.25, 0.6);
    Xo(b, Math.cos(a) * off, 0, Math.sin(a) * off, h, w, Math.sin(a) * tilt, -Math.cos(a) * tilt, [0.5, 0.5, 0.5], [1, 1, 1], main ? 1 : 0.8, seed + i);
  }
  Ts(b, 0, 0.05, 0, big ? 0.9 : 0.5, 0.22, big ? 0.9 : 0.5, {
    detail: 0,
    bump: 0.2,
    seed,
    bottom: [0.22, 0.24, 0.3],
    top: [0.4, 0.43, 0.5],
    flat: true,
  });
  return b.build() as BufferGeometryLike;
}

// b_ (39179): pillar.
function b_(seed: number, tall: boolean): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const lightCol = yt(12170924);
  const darkCol = yt(8223874);
  const height = tall ? rng.range(2.3, 3.2) : rng.range(0.9, 1.6);
  const r = 0.34;
  gn(
    b,
    [
      [0, -0.2, 0, r * 1.75],
      [0, 0.22, 0, r * 1.75],
      [0, 0.34, 0, r * 1.25],
    ],
    { sides: 4, c0: darkCol, c1: lightCol, cap: false },
  );
  const segs = Math.max(2, Math.round(height / 0.7));
  let y = 0.34;
  for (let i = 0; i < segs; i++) {
    const segH = (height - 0.34) / segs;
    const lean = i === 0 ? 0 : rng.range(-0.03, 0.03);
    gn(
      b,
      [
        [lean, y, lean, r * 1.02],
        [lean, y + segH * 0.1, lean, r],
        [lean, y + segH * 0.9, lean, r * 0.98],
        [lean, y + segH, lean, r * 1.02],
      ],
      { sides: 8, c0: Pt(darkCol, lightCol, 0.3 + i * 0.12), c1: lightCol, cap: i === segs - 1 },
    );
    y += segH;
  }
  const bandY = 0.34 + (height - 0.34) * 0.62;
  gn(
    b,
    [
      [0, bandY, 0, r * 1.06],
      [0, bandY + 0.1, 0, r * 1.06],
    ],
    { sides: 8, c0: [1, 1, 1], c1: [1, 1, 1], glow: 1 },
  );
  Ts(b, rng.range(-0.1, 0.1), height + 0.08, rng.range(-0.1, 0.1), r * 0.9, 0.2, r * 0.8, {
    detail: 0,
    bump: 0.25,
    seed,
    bottom: darkCol,
    top: lightCol,
    flat: true,
  });
  return b.build() as BufferGeometryLike;
}

// mN (39232): mushrooms.
function mN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const caps = 2 + rng.int(2);
  const stemCol: Rgb = [0.78, 0.74, 0.64];
  for (let i = 0; i < caps; i++) {
    const a = rng.range(0, Dn);
    const off = i === 0 ? 0 : rng.range(0.24, 0.42);
    const height = i === 0 ? rng.range(0.42, 0.58) : rng.range(0.2, 0.36);
    const px = Math.cos(a) * off;
    const pz = Math.sin(a) * off;
    const lean = rng.range(-0.08, 0.08);
    gn(
      b,
      [
        [px, -0.05, pz, height * 0.15],
        [px + lean * 0.5, height * 0.6, pz + lean * 0.5, height * 0.1],
        [px + lean, height, pz + lean, height * 0.12],
      ],
      { sides: 5, c0: Ht(stemCol, 0.7), c1: stemCol },
    );
    const capR = height * rng.range(0.52, 0.68);
    const cx = px + lean;
    const cz = pz + lean;
    const under = b.vertex(cx, height - capR * 0.1, cz, Ht(stemCol, 0.9) as Rgb, 0, -1, 0);
    const ring: number[] = [];
    for (let s = 0; s < 7; s++) {
      const t = (s / 7) * Dn;
      ring.push(
        b.vertex(cx + Math.cos(t) * capR * 0.96, height + capR * 0.1, cz + Math.sin(t) * capR * 0.96, Ht(stemCol, 1.08), Math.cos(t) * 0.4, -0.8, Math.sin(t) * 0.4),
      );
    }
    for (let s = 0; s < 7; s++) b.tri(under, ring[s], ring[(s + 1) % 7]);
    Ts(b, cx, height + capR * 0.1, cz, capR, capR * 0.52, capR, {
      detail: 1,
      bump: 0.03,
      seed: seed + i,
      bottom: [0.55, 0.55, 0.55],
      top: [1, 1, 1],
      glow: 0.35,
      team: 1,
      cutBelow: -0.05,
    });
    for (let d = 0; d < 3; d++) {
      const da = rng.range(0, Dn);
      const dotR = capR * rng.range(0.3, 0.6);
      const dotY =
        height + capR * 0.1 + capR * 0.52 * Math.sqrt(Math.max(0, 1 - (dotR * dotR) / (capR * capR))) + 0.006;
      const dotX = cx + Math.cos(da) * dotR;
      const dotZ = cz + Math.sin(da) * dotR;
      const dotS = capR * rng.range(0.1, 0.16);
      const dotCol = [1, 0.97, 0.86];
      const q0 = b.vertex(dotX - dotS, dotY, dotZ, dotCol, 0, 1, 0);
      const q1 = b.vertex(dotX, dotY, dotZ + dotS, dotCol, 0, 1, 0);
      const q2 = b.vertex(dotX + dotS, dotY, dotZ, dotCol, 0, 1, 0);
      const q3 = b.vertex(dotX, dotY, dotZ - dotS, dotCol, 0, 1, 0);
      b.quad(q0, q1, q2, q3);
    }
  }
  return b.build() as BufferGeometryLike;
}

// gN (39359): wall bracket.
function gN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const arms = 2 + rng.int(2);
  for (let i = 0; i < arms; i++) {
    const y = i * rng.range(0.16, 0.24);
    const r = rng.range(0.2, 0.32) * (1 - i * 0.15);
    const z = rng.range(-0.15, 0.15);
    const darkCol = [0.45, 0.45, 0.45];
    const litCol = [0.86, 0.86, 0.86];
    const root = b.vertex(-0.03, y + 0.07, z, darkCol, 0.2, 1, 0, 0, 0, 1, 0.7);
    const ring: number[] = [];
    const sides = 6;
    for (let s = 0; s <= sides; s++) {
      const a = -Math.PI / 2 + (s / sides) * Math.PI;
      ring.push(
        b.vertex(Math.cos(a) * r, y, z + Math.sin(a) * r * 1.2, litCol, Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5, 0, 0.5, 1),
      );
    }
    for (let s = 0; s < sides; s++) b.tri(root, ring[s + 1], ring[s]);
    const back = b.vertex(-0.03, y - 0.07, z, [0.7, 0.66, 0.56], 0, -1, 0);
    for (let s = 0; s < sides; s++) b.tri(back, ring[s], ring[s + 1]);
  }
  return b.build() as BufferGeometryLike;
}

// __ (39406): lantern (or bell when bell=true).
function __(seed: number, warm: Rgb, bright: Rgb, glow: number, bell = false): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const postDark = yt(3107397);
  const postLit = yt(5938262);
  const arms = 2 + rng.int(2);
  const k = bell ? 0.6 : 1;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Dn + rng.range(-0.5, 0.5);
    const height = rng.range(0.9, 1.5) * k;
    const off = rng.range(0.35, 0.6) * k;
    const px = Math.cos(a) * off;
    const pz = Math.sin(a) * off;
    gn(
      b,
      [
        [0, -0.05, 0, 0.05 * k],
        [px * 0.25, height * 0.6, pz * 0.25, 0.04 * k],
        [px * 0.7, height, pz * 0.7, 0.03 * k],
        [px, height * 0.86, pz, 0.02 * k],
      ],
      { sides: 3, c0: postDark, c1: postLit, sway0: 0, sway1: 0.5 },
    );
    const r = rng.range(0.13, 0.18) * (bell ? 0.75 : 1);
    Ts(b, px, height * 0.86 - r * 1.1, pz, r, r * 1.25, r, {
      detail: 1,
      seed: seed + i,
      bottom: warm,
      top: bright,
      glow,
      swayBottom: 0.55,
      swayTop: 0.5,
      team: bell ? 1 : 0,
    });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Dn + rng.range(-0.3, 0.3);
    Dx(b, 0, 0.02, 0, Math.cos(a), Math.sin(a), 0.36 * k, 0.07 * k, 0.14 * k, 0.06, postDark, postLit, 0.15, 2);
  }
  return b.build() as BufferGeometryLike;
}

// xN (39471): ferns.
function xN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const stem = yt(3107400);
  const leaf = yt(8368730);
  const blades = 5 + rng.int(3);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Dn + rng.range(-0.35, 0.35);
    const len = rng.range(0.42, 0.7);
    Dx(b, 0, 0, 0, Math.cos(a), Math.sin(a), len, rng.range(0.07, 0.1), len * rng.range(0.45, 0.7), len * 0.3, stem, Pt(leaf, [0.7, 0.9, 0.5], rng.next() * 0.4), 0.6);
  }
  return b.build() as BufferGeometryLike;
}

// yN (39543): vines.
function yN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const vine = yt(3828286);
  const leafA = yt(7317584);
  const leafB = yt(10274918);
  const segs = 4;
  const w = 0.045;
  const phase = rng.range(0, Dn);
  const ribbon: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const bend = Math.sin(phase + t * 4) * 0.07 * t;
    const x = 0.06 + 0.03 * Math.sin(phase * 2 + t * 3);
    const y = -t;
    const halfW = w * (1 - t * 0.7);
    ribbon.push(b.vertex(x, y, bend - halfW, vine, 1, 0.2, 0, t * 0.5));
    ribbon.push(b.vertex(x, y, bend + halfW, vine, 1, 0.2, 0, t * 0.5));
  }
  for (let i = 0; i < segs; i++)
    b.quad(ribbon[i * 2], ribbon[i * 2 + 1], ribbon[i * 2 + 3], ribbon[i * 2 + 2]);
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.6) / 6.4;
    const side = i % 2 === 0 ? 1 : -1;
    const bend = Math.sin(phase + t * 4) * 0.07 * t;
    const size = rng.range(0.09, 0.14);
    const leafCol = Pt(leafA, leafB, rng.next());
    const v0 = b.vertex(0.07, -t, bend, Ht(leafCol, 0.8), 1, 0.3, 0, t * 0.6);
    const v1 = b.vertex(0.1, -t - size * 0.25, bend + side * size, leafCol, 1, 0.3, 0, t * 0.8);
    const v2 = b.vertex(0.09, -t - size * 1.2, bend + side * size * 0.35, leafCol, 1, 0.3, 0, t * 0.9);
    b.tri(v0, v1, v2);
  }
  return b.build() as BufferGeometryLike;
}

// vN (39603): hanging drapes.
function vN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const grass = yt(na.cliffGrass);
  const tip = yt(10668128);
  const strands = 3 + rng.int(2);
  for (let i = 0; i < strands; i++) {
    const a = rng.range(-0.7, 0.7);
    const len = rng.range(0.34, 0.6);
    Dx(
      b,
      rng.range(-0.1, 0.05),
      0.02,
      rng.range(-0.25, 0.25),
      Math.cos(a),
      Math.sin(a),
      len,
      rng.range(0.05, 0.075),
      len * 0.3,
      len * rng.range(0.7, 1.1),
      Ht(grass, rng.range(0.85, 1.05)),
      tip,
      1,
      2,
    );
  }
  return b.build() as BufferGeometryLike;
}

// bN (39633): reeds.
function bN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const stem = yt(4880956);
  const tip = yt(11059046);
  for (let i = 0; i < 6; i++) {
    const a = rng.range(0, Dn);
    const px = Math.cos(a) * rng.range(0, 0.16);
    const pz = Math.sin(a) * rng.range(0, 0.16);
    const height = rng.range(0.7, 1.25);
    const lean = rng.range(0.05, 0.3);
    const w = rng.range(0.03, 0.045);
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    const v0 = b.vertex(px - uz * w, 0, pz + ux * w, stem, 0, 1, 0, 0);
    const v1 = b.vertex(px + uz * w, 0, pz - ux * w, stem, 0, 1, 0, 0);
    const v2 = b.vertex(px + ux * lean * 0.4 - uz * w * 0.7, height * 0.6, pz + uz * lean * 0.4 + ux * w * 0.7, Pt(stem, tip, 0.6), 0, 1, 0, 0.45);
    const v3 = b.vertex(px + ux * lean * 0.4 + uz * w * 0.7, height * 0.6, pz + uz * lean * 0.4 - ux * w * 0.7, Pt(stem, tip, 0.6), 0, 1, 0, 0.45);
    const v4 = b.vertex(px + ux * lean, height, pz + uz * lean, tip, 0, 1, 0, 1);
    b.quad(v0, v1, v3, v2);
    b.tri(v2, v3, v4);
  }
  const cattail = yt(6964784);
  for (let i = 0; i < 2; i++) {
    const a = rng.range(0, Dn);
    const px = Math.cos(a) * 0.1;
    const pz = Math.sin(a) * 0.1;
    const height = rng.range(1, 1.4);
    gn(
      b,
      [
        [px, 0, pz, 0.018],
        [px, height, pz, 0.014],
      ],
      { sides: 3, c0: stem, c1: Pt(stem, tip, 0.5), sway0: 0, sway1: 0.6 },
    );
    gn(
      b,
      [
        [px, height - 0.02, pz, 0.045],
        [px, height + 0.22, pz, 0.045],
        [px, height + 0.3, pz, 0.012],
      ],
      { sides: 4, c0: cattail, c1: Ht(cattail, 1.25), sway0: 0.6, sway1: 0.75 },
    );
  }
  return b.build() as BufferGeometryLike;
}

// _N (39637): flowers.
function _N(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const stem = yt(5214280);
  const count = 3;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Dn + rng.range(-0.4, 0.4);
    const r = rng.range(0.08, 0.2);
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const height = rng.range(0.12, 0.22);
    const s0 = b.vertex(px - 0.012, 0, pz, Ht(stem, 0.7), 0, 1, 0, 0);
    const s1 = b.vertex(px + 0.012, 0, pz, Ht(stem, 0.7), 0, 1, 0, 0);
    const s2 = b.vertex(px, height, pz, stem, 0, 1, 0, 0.5);
    b.tri(s0, s1, s2);
    const petalR = rng.range(0.1, 0.13);
    const core = b.vertex(px, height + 0.025, pz, [1, 0.85, 0.4], 0, 1, 0, 0.5);
    const phase = rng.range(0, Dn);
    for (let p = 0; p < 5; p++) {
      const t = phase + (p / 5) * Dn;
      const w = 0.42;
      const p0 = b.vertex(px + Math.cos(t - w) * petalR * 0.75, height + 0.012, pz + Math.sin(t - w) * petalR * 0.75, [0.92, 0.92, 0.92], 0, 1, 0, 0.5, 0, 1);
      const p1 = b.vertex(px + Math.cos(t) * petalR, height + 0.004, pz + Math.sin(t) * petalR, [1, 1, 1], 0, 1, 0, 0.5, 0, 1);
      const p2 = b.vertex(px + Math.cos(t + w) * petalR * 0.75, height + 0.012, pz + Math.sin(t + w) * petalR * 0.75, [0.92, 0.92, 0.92], 0, 1, 0, 0.5, 0, 1);
      b.quad(core, p2, p1, p0);
    }
  }
  return b.build() as BufferGeometryLike;
}

// wN (39501): grass tufts.
function wN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const dark = yt(5212740);
  const mid = yt(8368206);
  const light = yt(11849576);
  const blades = 3;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Dn + rng.range(-0.6, 0.6);
    const height = rng.range(0.2, 0.36);
    const w = rng.range(0.035, 0.05);
    const lean = rng.range(0.08, 0.2);
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    const v0 = b.vertex(ux * 0.03 + uz * w, 0, uz * 0.03 - ux * w, dark, 0, 1, 0, 0);
    const v1 = b.vertex(ux * 0.03 - uz * w, 0, uz * 0.03 + ux * w, dark, 0, 1, 0, 0);
    const v2 = b.vertex(ux * lean * 0.5 + uz * w * 0.7, height * 0.6, uz * lean * 0.5 - ux * w * 0.7, mid, 0, 1, 0, 0.5);
    const v3 = b.vertex(ux * lean * 0.5 - uz * w * 0.7, height * 0.6, uz * lean * 0.5 + ux * w * 0.7, mid, 0, 1, 0, 0.5);
    const v4 = b.vertex(ux * lean, height, uz * lean, light, 0, 1, 0, 1);
    b.quad(v0, v1, v3, v2);
    b.tri(v2, v3, v4);
  }
  return b.build() as BufferGeometryLike;
}

// MN (40292): banner.
function MN(): BufferGeometryLike {
  const b = new Be();
  const pole = yt(5915446);
  const cloth = yt(15251530);
  const height = 4.2;
  gn(
    b,
    [
      [0, -0.2, 0, 0.09],
      [0, height, 0, 0.07],
    ],
    { sides: 6, c0: Ht(pole, 0.7), c1: pole },
  );
  gn(
    b,
    [
      [-0.62, height - 0.35, 0, 0.045],
      [0.62, height - 0.35, 0, 0.045],
    ],
    { sides: 5, c0: cloth, c1: cloth },
  );
  Xo(b, 0, height - 0.05, 0, 0.5, 0.11, 0, 0, cloth, Ht(cloth, 1.3), 0.25, 5);
  const cols = 4;
  const rows = 6;
  const width = 1.1;
  const drop = 2.5;
  const top = height - 0.38;
  const grid: number[][] = [];
  for (let r = 0; r <= rows; r++) {
    const line: number[] = [];
    const t = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const x = (u - 0.5) * width;
      const taper = r === rows ? Math.abs(u - 0.5) * 2 * 0.36 - 0.36 : 0;
      const y = top - t * drop - taper;
      const edge = Math.abs(u - 0.5) > 0.38;
      const shade = 0.82 + 0.18 * (1 - t) + (edge ? 0.06 : 0);
      const color = edge || r === 0 ? cloth : [shade, shade, shade];
      line.push(b.vertex(x, y, 0.06, color, 0, 0.15, 1, t * t * 0.9, 0, edge || r === 0 ? 0 : 1, 1));
    }
    grid.push(line);
  }
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      b.quad(grid[r][c], grid[r + 1][c], grid[r + 1][c + 1], grid[r][c + 1]);
  const emblemY = top - drop * 0.42;
  const d = 0.2;
  const e0v = b.vertex(0, emblemY + d * 1.5, 0.075, cloth, 0, 0, 1, 0.16, 0.3);
  const e1v = b.vertex(-d, emblemY, 0.075, cloth, 0, 0, 1, 0.2, 0.3);
  const e2v = b.vertex(0, emblemY - d * 1.5, 0.075, cloth, 0, 0, 1, 0.26, 0.3);
  const e3v = b.vertex(d, emblemY, 0.075, cloth, 0, 0, 1, 0.2, 0.3);
  b.quad(e0v, e1v, e2v, e3v);
  return b.build() as BufferGeometryLike;
}

// kN (40312): brazier bowl.
function kN(): BufferGeometryLike {
  const b = new Be();
  gn(
    b,
    [
      [0, -0.2, 0, 0.5],
      [0, 0.25, 0, 0.5],
      [0, 0.4, 0, 0.3],
      [0, 1.5, 0, 0.24],
      [0, 1.65, 0, 0.42],
      [0, 1.85, 0, 0.46],
    ],
    { sides: 6, c0: [0.6, 0.62, 0.68], c1: [1, 1, 1], cap: true },
  );
  const rim = yt(15251530);
  gn(
    b,
    [
      [0, 1.86, 0, 0.5],
      [0, 1.96, 0, 0.5],
    ],
    { sides: 6, c0: rim, c1: rim, cap: true },
  );
  return b.build() as BufferGeometryLike;
}

// SN (40330): brazier crystal.
function SN(): BufferGeometryLike {
  const b = new Be();
  Xo(b, 0, 2.25, 0, 0.95, 0.2, 0, 0, [0.75, 0.75, 0.75], [1, 1, 1], 1, 3);
  Xo(b, 0, 2.3, 0, 0.42, 0.2, Math.PI, 0, [0.75, 0.75, 0.75], [1, 1, 1], 1, 4);
  return b.build() as BufferGeometryLike;
}

// TN (40366): ruin stone.
function TN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const top = yt(11118240);
  const bottom = yt(7302776);
  const a = rng.range(0.4, 0.7);
  const o = rng.range(0.22, 0.45);
  const r = rng.range(0.28, 0.4);
  Ts(b, 0, o * 0.45, 0, a, o, r, {
    detail: 0,
    bump: 0.12,
    seed,
    bottom,
    top,
    flat: true,
  });
  return b.build() as BufferGeometryLike;
}

// EN (40398): lily pad.
function EN(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const dark = yt(4165461);
  const mid = yt(7977058);
  const light = yt(5216848);
  const notches = 10;
  const r = rng.range(0.45, 0.8);
  const center = b.vertex(0, 0.012, 0, dark, 0, 1, 0);
  const inner: number[] = [];
  const outer: number[] = [];
  for (let i = 0; i <= notches; i++) {
    const a = r * 0.5 + (i / notches) * (Dn - r);
    const wobble = 0.94 + 0.06 * Math.sin(i * 2.1 + seed);
    inner.push(b.vertex(Math.cos(a) * 0.55, 0.014, Math.sin(a) * 0.55, i % 2 === 0 ? mid : light, 0, 1, 0));
    outer.push(b.vertex(Math.cos(a) * wobble, 0.03, Math.sin(a) * wobble, Ht(mid, 0.92), Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3));
  }
  for (let i = 0; i < notches; i++) {
    b.tri(center, inner[i + 1], inner[i]);
    b.quad(inner[i], inner[i + 1], outer[i + 1], outer[i]);
  }
  return b.build() as BufferGeometryLike;
}

// AN (40456): lotus bud.
function AN(): BufferGeometryLike {
  const b = new Be();
  gn(
    b,
    [
      [0, -0.1, 0, 0.02],
      [0, 0.22, 0, 0.018],
    ],
    { sides: 3, c0: yt(4160072), c1: yt(5938262), sway1: 0.3 },
  );
  const petals = 5;
  const tip = b.vertex(0, 0.5, 0, [1, 1, 1], 0, 1, 0, 0.4, 0.15, 1);
  const base = b.vertex(0, 0.2, 0, [0.75, 0.75, 0.75], 0, -1, 0, 0.3, 0, 1);
  const ring: number[] = [];
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Dn;
    ring.push(b.vertex(Math.cos(a) * 0.1, 0.31, Math.sin(a) * 0.1, [0.9, 0.9, 0.9], Math.cos(a), 0.3, Math.sin(a), 0.35, 0.1, 1));
  }
  for (let i = 0; i < petals; i++) {
    b.tri(ring[i], tip, ring[(i + 1) % petals]);
    b.tri(base, ring[i], ring[(i + 1) % petals]);
  }
  return b.build() as BufferGeometryLike;
}

// yF (41910): frost shrub.
function yF(seed: number): BufferGeometryLike {
  const b = new Be();
  Ho(b, 0, 0.22, 0, 0.55, {
    lobes: 5,
    dark: yt(4156026),
    mid: yt(9418952),
    light: yt(15267071),
    seed,
    sway0: 0.05,
    sway1: 0.2,
    thick: 0.6,
  });
  Ho(b, 0.4, 0.14, 0.2, 0.36, {
    lobes: 5,
    dark: yt(4156026),
    mid: yt(10274004),
    light: yt(15923711),
    seed: seed + 3,
    sway0: 0.05,
    sway1: 0.2,
    thick: 0.6,
  });
  return b.build() as BufferGeometryLike;
}

// xF (41986): mossback nest roots.
function xF(seed: number, height: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const light = yt(4864556);
  const dark = yt(8020552);
  const roots = 3;
  for (let i = 0; i < roots; i++) {
    const a = (i - 1) * rng.range(0.45, 0.7);
    const c = a + rng.range(-0.35, 0.35);
    const w = rng.range(0.09, 0.14);
    gn(
      b,
      [
        [-0.75, height + 0.05, a * 0.6, w * 0.8],
        [-0.25, height + 0.22, a * 0.8, w],
        [-0.02, height - 0.25, a, w],
        [-0.08, height * 0.5, (a + c) / 2, w * 0.9],
        [-0.05, 0.3, c, w * 0.8],
        [-0.02, -0.1, c + rng.range(-0.15, 0.15), w * 0.55],
      ],
      { sides: 5, c0: dark, c1: light },
    );
  }
  return b.build() as BufferGeometryLike;
}

// --- camp-specific builders (41608-42255) -----------------------------------
function O_(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const dark = yt(5922674);
  const light = yt(14216447);
  const height = rng.range(1.3, 1.7);
  const lean = rng.range(-0.25, 0.25);
  gn(
    b,
    [
      [0, -0.15, 0, 0.12],
      [lean * 0.5, height * 0.55, 0.05, 0.08],
      [lean, height, 0.1, 0.04],
    ],
    { sides: 5, c0: Ht(dark, 0.8), c1: Pt(dark, light, 0.5) },
  );
  const twigs = 3 + rng.int(2);
  for (let i = 0; i < twigs; i++) {
    const a = (i / twigs) * Dn + rng.range(-0.4, 0.4);
    const off = height * rng.range(0.4, 0.8);
    const len = rng.range(0.45, 0.8);
    const x = lean * (off / height);
    gn(
      b,
      [
        [x, off, 0.05, 0.05],
        [x + Math.cos(a) * len * 0.6, off + len * 0.45, Math.sin(a) * len * 0.6, 0.03],
        [x + Math.cos(a) * len, off + len * 0.8, Math.sin(a) * len, 0.012],
      ],
      { sides: 3, c0: dark, c1: light },
    );
    Xo(b, x + Math.cos(a) * len, off + len * 0.72, Math.sin(a) * len, 0.2, 0.035, rng.range(-0.4, 0.4), rng.range(-0.4, 0.4), [0.6, 0.8, 1], [0.9, 0.97, 1], 0.5, seed + i);
  }
  return b.build() as BufferGeometryLike;
}

function B_(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const dark = yt(2761252);
  const light = yt(5917770);
  const height = rng.range(0.7, 1.15);
  gn(
    b,
    [
      [0, -0.15, 0, 0.36],
      [0.02, height * 0.4, 0, 0.27],
      [0.05, height * 0.85, 0.02, 0.22],
      [0.1, height, 0.06, 0.12],
    ],
    { sides: 7, c0: dark, c1: light },
  );
  Ts(b, 0.05, height * 0.86, 0.02, 0.17, 0.07, 0.17, {
    detail: 0,
    seed,
    bottom: [1, 0.35, 0.08],
    top: [1, 0.62, 0.2],
    glow: 0.8,
  });
  for (let i = 0; i < 2; i++) {
    const a = rng.range(0, Dn);
    const off = 0.3;
    const w = 0.03;
    const px = Math.cos(a) * off;
    const pz = Math.sin(a) * off;
    const nx = -Math.sin(a) * w;
    const nz = Math.cos(a) * w;
    const ember = [1, 0.42, 0.1];
    const v0 = b.vertex(px - nx, 0.08, pz - nz, ember, Math.cos(a), 0, Math.sin(a), 0, 0.9);
    const v1 = b.vertex(px + nx, 0.08, pz + nz, ember, Math.cos(a), 0, Math.sin(a), 0, 0.9);
    const v2 = b.vertex(px * 0.82, height * 0.6, pz * 0.82, ember, Math.cos(a), 0, Math.sin(a), 0, 0.5);
    b.tri(v0, v1, v2);
    b.tri(v0, v2, v1);
  }
  const a = rng.range(0, Dn);
  gn(
    b,
    [
      [0.05, height * 0.7, 0, 0.07],
      [Math.cos(a) * 0.4, height * 0.95, Math.sin(a) * 0.4, 0.03],
    ],
    { sides: 3, c0: dark, c1: light },
  );
  return b.build() as BufferGeometryLike;
}

function mF(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const dark = yt(2365980);
  const light = yt(5913140);
  gn(
    b,
    [
      [0, -0.06, 0, 0.42],
      [0, 0.14, 0, 0.3],
      [0, 0.26, 0, 0.19],
      [0, 0.2, 0, 0.13],
    ],
    { sides: 7, c0: dark, c1: light },
  );
  Ts(b, 0, 0.17, 0, 0.13, 0.04, 0.13, {
    detail: 0,
    seed,
    bottom: [1, 0.4, 0.1],
    top: [1, 0.75, 0.3],
    glow: 1,
  });
  for (let i = 0; i < 3; i++) {
    const a = rng.range(0, Dn);
    Ts(b, Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4, 0.13, 0.1, 0.11, {
      detail: 0,
      bump: 0.25,
      seed: seed + i,
      bottom: dark,
      top: light,
      flat: true,
    });
  }
  return b.build() as BufferGeometryLike;
}

function gF(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const dark = yt(5917242);
  const light = yt(8022608);
  const len = rng.range(1.9, 2.4);
  const r = 0.36;
  gn(
    b,
    [
      [-len / 2, r * 0.9, 0, r],
      [-len * 0.15, r * 0.92, 0.04, r * 0.96],
      [len * 0.2, r * 0.88, -0.03, r * 0.92],
      [len / 2, r * 0.86, 0, r * 0.86],
    ],
    { sides: 8, c0: dark, c1: light },
  );
  for (const side of [-1, 1]) {
    const x = (side * len) / 2;
    const branchR = (side < 0 ? r : r * 0.86) * 0.78;
    const branchY = side < 0 ? r * 0.9 : r * 0.86;
    const cut = b.vertex(x - side * 0.12, branchY, 0, [0.03, 0.025, 0.02], side, 0, 0);
    const ring: number[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Dn;
      ring.push(b.vertex(x + side * 0.005, branchY + Math.sin(a) * branchR, Math.cos(a) * branchR, [0.14, 0.11, 0.08], side, 0, 0));
    }
    for (let i = 0; i < 8; i++)
      if (side > 0) b.tri(cut, ring[i], ring[(i + 1) % 8]);
      else b.tri(cut, ring[(i + 1) % 8], ring[i]);
  }
  Ts(b, rng.range(-0.4, 0.4), r * 1.72, 0, 0.5, 0.09, 0.3, {
    detail: 0,
    bump: 0.2,
    seed,
    bottom: yt(5212744),
    top: yt(9420632),
  });
  Ts(b, len * 0.28, r * 1.75, 0.06, 0.12, 0.07, 0.12, {
    detail: 0,
    seed: seed + 1,
    bottom: yt(12081198),
    top: yt(14711368),
  });
  return b.build() as BufferGeometryLike;
}

function H_(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const stem = yt(4160072);
  const height = rng.range(0.55, 0.8);
  const lean = 0.28;
  gn(
    b,
    [
      [0, -0.1, 0, 0.06],
      [0.08, height * 0.6, 0, 0.05],
      [lean, height, 0, 0.04],
    ],
    { sides: 4, c0: Ht(stem, 0.7), c1: stem, sway1: 0.3 },
  );
  for (const side of [-1, 1]) {
    const v0 = b.vertex(0, 0, 0, Ht(stem, 0.8), 0, 1, 0, 0);
    const v1 = b.vertex(0.1, 0.22, side * 0.3, stem, 0, 1, 0, 0.3);
    const v2 = b.vertex(0.3, 0.1, side * 0.42, yt(7317584), 0, 1, 0, 0.5);
    b.tri(v0, v1, v2);
    b.tri(v0, v2, v1);
  }
  const anchor = b.vertex(lean, height, 0, [0.85, 0.8, 0.7], 0.3, 1, 0, 0.4, 0.2, 1);
  for (let p = 0; p < 5; p++) {
    const t = (p / 5) * Dn + seed;
    const w = 0.5;
    const petal = (a: number, r: number, lift: number): number =>
      b.vertex(lean + Math.cos(a) * r, height + lift, Math.sin(a) * r, [1, 1, 1], Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4, 0.5, 0.25, 1);
    const p0 = petal(t - w, 0.62 * 0.3, 0.06);
    const p1 = petal(t, 0.3, 0.16);
    const p2 = petal(t + w, 0.62 * 0.3, 0.06);
    b.quad(anchor, p2, p1, p0);
    b.quad(p0, p1, p2, anchor);
  }
  Ts(b, lean, height + 0.1, 0, 0.11, 0.11, 0.11, {
    detail: 1,
    seed,
    bottom: [1, 0.72, 0.3],
    top: [1, 0.9, 0.55],
    glow: 1,
    swayBottom: 0.4,
    swayTop: 0.4,
  });
  return b.build() as BufferGeometryLike;
}

function $_(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const light = yt(9078678);
  const dark = yt(5196898);
  const a = rng.range(1.5, 2.1);
  const span = rng.range(1.2, 1.6);
  const segs = 6;
  const profile: [number, number, number, number][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = -0.15 + (span * i) / segs;
    profile.push([0, Math.sin(t) * a, -Math.cos(t) * a + a * 0.75, 0.19 - i * 0.008]);
  }
  gn(b, profile, { sides: 4, c0: dark, c1: light, cap: true });
  for (let i = 0; i < segs; i++) {
    const t = -0.15 + (span * (i + 0.5)) / segs;
    const y = Math.sin(t) * a;
    const z = -Math.cos(t) * a + a * 0.75;
    const rune = [0.75, 0.55, 1];
    const r0 = b.vertex(0.2, y - 0.07, z - 0.02, rune, 1, 0, 0, 0, 0.7);
    const r1 = b.vertex(0.2, y + 0.07, z + 0.02, rune, 1, 0, 0, 0, 0.7);
    const r2 = b.vertex(0.2, y + 0.05, z + 0.09, rune, 1, 0, 0, 0, 0.7);
    const r3 = b.vertex(0.2, y - 0.09, z + 0.05, rune, 1, 0, 0, 0, 0.7);
    b.quad(r0, r1, r2, r3);
    b.quad(r3, r2, r1, r0);
  }
  Ts(b, 0, 0.06, -a * 0.26, 0.42, 0.2, 0.36, {
    detail: 0,
    bump: 0.22,
    seed,
    bottom: dark,
    top: light,
    flat: true,
  });
  return b.build() as BufferGeometryLike;
}

function G_(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const dark = yt(2763840);
  const light = yt(5725054);
  const a = rng.range(0.55, 0.85);
  Ts(b, 0, a * 0.3, 0, a, a * 0.72, a * 0.9, {
    detail: 0,
    bump: 0.32,
    seed,
    bottom: Ht(dark, 0.7),
    top: light,
    flat: true,
  });
  Ts(b, a * 0.85, a * 0.08, a * 0.3, a * 0.42, a * 0.32, a * 0.36, {
    detail: 0,
    bump: 0.3,
    seed: seed + 3,
    bottom: dark,
    top: light,
    flat: true,
  });
  const shards = 5 + rng.int(3);
  for (let i = 0; i < shards; i++) {
    const t = (i / shards) * Dn + rng.range(-0.3, 0.3);
    const r = a * rng.range(0.7, 0.95);
    Xo(b, Math.cos(t) * r, a * rng.range(0.25, 0.55), Math.sin(t) * r, a * rng.range(0.5, 0.8), a * 0.09, Math.sin(t) * 0.9, -Math.cos(t) * 0.9, [1, 0.72, 0.3], [1, 0.9, 0.6], 0.9, seed + i);
  }
  return b.build() as BufferGeometryLike;
}

function V_(seed: number): BufferGeometryLike {
  const rng = new Ke(seed);
  const b = new Be();
  const top = yt(10133684);
  const bottom = yt(6317696);
  const height = rng.range(0.28, 0.38);
  Ts(b, 0, height * 0.42, 0, 0.26, height * 0.62, 0.19, {
    detail: 0,
    bump: 0.14,
    seed,
    bottom,
    top,
    flat: true,
  });
  const glow = [1, 1, 1];
  const r0 = b.vertex(-0.03, 0.06, 0.2, glow, 0, 0.2, 1, 0, 0.8, 1);
  const r1 = b.vertex(0.03, 0.06, 0.2, glow, 0, 0.2, 1, 0, 0.8, 1);
  const r2 = b.vertex(0.025, height * 0.72, 0.15, glow, 0, 0.2, 1, 0, 0.8, 1);
  const r3 = b.vertex(-0.025, height * 0.72, 0.15, glow, 0, 0.2, 1, 0, 0.8, 1);
  b.quad(r0, r1, r2, r3);
  return b.build() as BufferGeometryLike;
}

// --- gate kits (39742-39876) -------------------------------------------------
export interface TeamPalette {
  stone: Rgb;
  stoneDark: Rgb;
  trim: Rgb;
  glow: Rgb;
  crystal: [Rgb, Rgb];
  crystalTint: Rgb;
  crystalGlow: number;
  cloth: Rgb;
}

export const d3: TeamPalette[] = [
  {
    stone: yt(Yt.blue.stone),
    stoneDark: yt(Yt.blue.stoneDark),
    trim: yt(Yt.blue.trim),
    glow: yt(Yt.blue.glow),
    crystal: [Ht(yt(Yt.blue.glow), 0.7), Pt(yt(Yt.blue.glow), [1, 1, 1], 0.35)],
    crystalTint: yt(Yt.blue.glow),
    crystalGlow: 1,
    cloth: yt(3108832),
  },
  {
    stone: yt(6969954),
    stoneDark: yt(Yt.red.stoneDark),
    trim: yt(Yt.red.trim),
    glow: yt(Yt.red.glow),
    crystal: [yt(14039574), yt(15882790)],
    crystalTint: yt(15222814),
    crystalGlow: 0.4,
    cloth: yt(14169388),
  },
];

const ip = new Ke(0);
void ip;

function LN(pal: TeamPalette): BufferGeometryLike {
  const b = new Be();
  const dark = pal.stoneDark;
  const light = pal.stone;
  gn(
    b,
    [
      [0, -0.2, 0, 0.92],
      [0, 0.45, 0, 0.92],
      [0, 0.55, 0, 0.78],
      [0, 0.8, 0, 0.78],
      [0, 0.9, 0, 0.62],
      [0, 3.1, 0, 0.54],
      [0, 3.22, 0, 0.72],
      [0, 3.5, 0, 0.76],
      [0, 3.6, 0, 0.6],
    ],
    { sides: 4, c0: dark, c1: light, cap: true },
  );
  for (const y of [1.25, 2.75])
    gn(
      b,
      [
        [0, y, 0, 0.64],
        [0, y + 0.14, 0, 0.63],
      ],
      { sides: 4, c0: pal.trim, c1: Ht(pal.trim, 1.15) },
    );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Dn + Math.PI / 4;
    const ox = Math.cos(a);
    const oz = Math.sin(a);
    const w = 0.05;
    const nx = -oz * w;
    const nz = ox * w;
    const glow = pal.glow;
    const v0 = b.vertex(ox * 0.415 - nx, 1.55, oz * 0.415 - nz, glow, ox, 0, oz, 0, 0.35);
    const v1 = b.vertex(ox * 0.415 + nx, 1.55, oz * 0.415 + nz, glow, ox, 0, oz, 0, 0.35);
    const v2 = b.vertex(ox * 0.395 + nx, 2.6, oz * 0.395 + nz, glow, ox, 0, oz, 0, 0.35);
    const v3 = b.vertex(ox * 0.395 - nx, 2.6, oz * 0.395 - nz, glow, ox, 0, oz, 0, 0.35);
    b.quad(v0, v1, v2, v3);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Dn;
    Xo(b, Math.cos(a) * 0.5, 3.55, Math.sin(a) * 0.5, 0.38, 0.09, 0, 0, pal.trim, Ht(pal.trim, 1.2), 0.1, i);
  }
  return b.build() as BufferGeometryLike;
}

function IN(pal: TeamPalette): BufferGeometryLike {
  const b = new Be();
  Xo(b, 0, 4, 0, 1.15, 0.26, 0, 0, pal.crystal[0], pal.crystal[1], pal.crystalGlow, 3);
  Xo(b, 0, 4.05, 0, 0.5, 0.26, Math.PI, 0, pal.crystal[0], Pt(pal.crystal[0], pal.crystal[1], 0.6), pal.crystalGlow, 4);
  return b.build() as BufferGeometryLike;
}

function PN(pal: TeamPalette): BufferGeometryLike {
  const b = new Be();
  ipM.identity();
  yf(b, ipM, 0.95, 0.6, 0.62, 0.02, pal.stone, Pt(pal.stoneDark, pal.stone, 0.5));
  ipM.makeTranslation(0, 0.62, 0);
  yf(b, ipM, 1.05, 0.7, 0.12, 0.03, Pt(pal.stone, [1, 1, 1], 0.12), pal.stone);
  return b.build() as BufferGeometryLike;
}

const ipM = new Matrix4();

function DN(pal: TeamPalette): BufferGeometryLike {
  const b = new Be();
  const half = 0.42;
  const dark = pal.stoneDark;
  const light = pal.stone;
  const profile: [number, number][] = [
    [0.5, -0.1],
    [0.5, 0.35],
    [0.38, 0.5],
    [0.3, 1.5],
    [0.18, 1.65],
    [0.1, 2.3],
    [0, 2.4],
  ];
  const quad = (
    a: [number, number, number],
    bb: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    ca: Rgb,
    cc: Rgb,
  ): void => {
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
    const va = b.vertex(a[0], a[1], a[2], ca, nx, ny, nz);
    const vb = b.vertex(bb[0], bb[1], bb[2], ca, nx, ny, nz);
    const vc = b.vertex(c[0], c[1], c[2], cc, nx, ny, nz);
    const vd = b.vertex(d[0], d[1], d[2], cc, nx, ny, nz);
    b.quad(va, vb, vc, vd);
  };
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    const t0 = i / (profile.length - 1);
    const t1 = (i + 1) / (profile.length - 1);
    const c0 = Pt(dark, light, t0);
    const c1 = Pt(dark, light, t1);
    quad([r0, y0, half], [r0, y0, -half], [r1, y1, -half], [r1, y1, half], c0, c1);
    quad([-0.1, y0, half], [r0, y0, half], [r1, y1, half], [-0.1, y1, half], Ht(c0, 0.9), Ht(c1, 0.9));
    quad([r0, y0, -half], [-0.1, y0, -half], [-0.1, y1, -half], [r1, y1, -half], Ht(c0, 0.9), Ht(c1, 0.9));
  }
  quad(
    [0.39, 0.5, half + 0.005],
    [0.39, 0.5, -half - 0.005],
    [0.385, 0.58, -half - 0.005],
    [0.385, 0.58, half + 0.005],
    pal.trim,
    pal.trim,
  );
  return b.build() as BufferGeometryLike;
}

function zN(pal: TeamPalette, flip: boolean): BufferGeometryLike {
  const b = new Be();
  const r = 0.85;
  const sides = 16;
  const hub = b.vertex(0.1, 0, 0, pal.stone, 1, 0, 0);
  const outer: number[] = [];
  const inner: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Dn;
    outer.push(b.vertex(0.1, Math.sin(a) * r * 0.9, Math.cos(a) * r * 0.9, Pt(pal.stoneDark, pal.stone, 0.7), 1, 0, 0));
    inner.push(b.vertex(0, Math.sin(a) * r, Math.cos(a) * r, pal.stoneDark, 0.5, Math.sin(a) * 0.86, Math.cos(a) * 0.86));
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    b.tri(hub, outer[i], outer[j]);
    b.quad(outer[i], inner[i], inner[j], outer[j]);
  }
  const glowCol = Pt(pal.glow, pal.trim, 0.25);
  const depth = 0.115;
  const inset = (ring: [number, number][], w: number): void => {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const [x0, y0] = ring[i];
      const [x1, y1] = ring[(i + 1) % n];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * w;
      const ny = (dx / len) * w;
      const a0 = b.vertex(depth, x0 - nx, y0 - ny, glowCol, 1, 0, 0, 0, 0.4);
      const a1 = b.vertex(depth, x0 + nx, y0 + ny, glowCol, 1, 0, 0, 0, 0.4);
      const b1 = b.vertex(depth, x1 + nx, y1 + ny, glowCol, 1, 0, 0, 0, 0.4);
      const b2 = b.vertex(depth, x1 - nx, y1 - ny, glowCol, 1, 0, 0, 0, 0.4);
      b.quad(a0, a1, b1, b2);
      b.quad(b2, b1, a1, a0);
    }
  };
  const circle: [number, number][] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Dn;
    circle.push([Math.sin(a) * r * 0.72, Math.cos(a) * r * 0.72]);
  }
  inset(circle, 0.03);
  if (flip)
    for (const row of [-1, 0, 1]) {
      const w = row === 0 ? 0.56 : 0.4;
      const y = row * 0.26;
      const x = -0.34;
      inset(
        [
          [x, y - 0.13],
          [x + w * 0.45, y - 0.15 + row * 0.03],
          [x + w, y + row * 0.06],
          [x + w * 0.5, y + 0.13 + row * 0.03],
          [x, y + 0.13],
        ],
        0.028,
      );
    }
  else {
    const star: [number, number][] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Dn;
      const rr = r * (i % 2 === 0 ? 0.6 : 0.27);
      star.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    inset(star, 0.03);
  }
  return b.build() as BufferGeometryLike;
}

function NN(pal: TeamPalette): BufferGeometryLike {
  const b = new Be();
  gn(
    b,
    [
      [0, -0.05, 0, 0.2],
      [0, 0.1, 0, 0.2],
      [0, 0.14, 0, 0.13],
      [0, 0.22, 0, 0.11],
      [0, 0.26, 0, 0.16],
    ],
    { sides: 8, c0: pal.stoneDark, c1: pal.stone, cap: true },
  );
  Ts(b, 0, 0.32, 0, 0.075, 0.09, 0.075, {
    detail: 0,
    seed: 5,
    bottom: pal.glow,
    top: Pt(pal.glow, [1, 1, 1], 0.5),
    glow: 1,
  });
  return b.build() as BufferGeometryLike;
}

export interface GateKit {
  gatePillar: BufferGeometryLike;
  gateCrystal: BufferGeometryLike;
  merlon: BufferGeometryLike;
  buttress: BufferGeometryLike;
  emblem: BufferGeometryLike;
  lowLamp: BufferGeometryLike;
  dispose(): void;
}

// w_ (39838): per-team base gate props.
export function w_(team: number): GateKit {
  const pal = d3[team];
  const kit: Record<string, BufferGeometryLike> = {
    gatePillar: LN(pal),
    gateCrystal: IN(pal),
    merlon: PN(pal),
    buttress: DN(pal),
    emblem: zN(pal, team === 1),
    lowLamp: NN(pal),
  };
  return {
    ...(kit as unknown as GateKit),
    dispose: () => Object.values(kit).forEach((g) => g.dispose()),
  };
}

export {
  c2, fN as willow, dN as farTree, hN as pine, uN as shrub,
  y_ as rock, v_ as crystal, b_ as pillar, mN as mushroom, gN as bracket,
  __ as lantern, xN as fern, yN as vine, vN as drape, bN as reed,
  _N as flower, wN as tuft, MN as banner, kN as brazier, SN as brazierCrystal,
  TN as ruinStone, EN as lilyPad, AN as lotusBud,
  xF, O_ as frostBranch, yF as frostShrub, B_ as charStump, mF as vent, gF as log, H_ as lampFlower, $_ as starArc, G_ as meteor, V_ as rune,
};
export type { BufferGeometryLike };
type BufferGeometryLike = ReturnType<Be["build"]>;
