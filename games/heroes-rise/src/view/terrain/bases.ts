// Base builder pF (41334) + fountain rim uF (41201) + brazier helper U_ (41182)
// + lane curbs cN (38481). Verbatim constants and RNG streams.
import { Color, Euler, Matrix3, Matrix4, Quaternion, Vector3 } from "three";
import { Ke, Pt, yt, Ht, xf } from "../util";
import { ae, yf, Be, vr, type BuilderGrid, type Rgb } from "./builder";
import { d3, type GateKit } from "./scenery";
import { wr, m3, M8 } from "./water";
import { g1, _0 } from "./border";
import type { qz, PropsSinkLite, CliffResult } from "./terrainMap";
import type { BorderField } from "./border";

export type CliffLike = CliffResult;

export interface CurbColors {
  aN: Rgb;
  oN: Rgb;
  rN: Rgb;
  h_: Rgb;
}
const curbCols: CurbColors = {
  aN: yt(12169376),
  oN: yt(12891799),
  rN: yt(8682868),
  h_: yt(7180120),
};
const d_ = 0.1;
const iN = 0.28;

// cN (38481): lane curbstones.
export function cN(grid: BuilderGrid, ctx: qz): number {
  const map = ctx.map;
  const half = map.laneWidth / 2 + d_;
  const rng = new Ke(4242);
  let count = 0;
  const m3rot = new Euler();
  const quat = new Quaternion();
  const pos = new Vector3();
  const scale = new Vector3(1, 1, 1);
  const mat = new Matrix4();
  const nmat = new Matrix3();
  for (const lane of Object.values(map.lanes))
    for (const side of [-1, 1]) {
      let carry = rng.range(0, 0.6);
      for (let i = 1; i < lane.length; i++) {
        const a = lane[i - 1];
        const b = lane[i];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / len;
        const uy = (b.y - a.y) / len;
        const nx = -uy * side;
        const nz = ux * side;
        let s = carry;
        for (; s < len; ) {
          const segLen = rng.range(0.9, 1.4);
          const mid = s + segLen / 2;
          const gap = rng.range(0.03, 0.07);
          s += segLen + gap;
          if (mid > len) break;
          const px = a.x + ux * mid + nx * half;
          const pz = a.y + uy * mid + nz * half;
          const r1 = rng.next();
          const r2 = rng.next();
          const r3 = rng.next();
          const r4 = rng.next();
          if (
            Math.abs(ctx.laneDist(px, pz) - d_) > 0.07 ||
            ctx.riverDist(px, pz) < 0.9 ||
            ctx.baseDist(px, pz) < 0.35 ||
            ctx.padDist(px, pz) < 0.45 ||
            ctx.wallDist(px, pz, 2) < 0.14 ||
            ctx.boundDist(px, pz) < 0.25 ||
            r1 < 0.15
          )
            continue;
          const tilted = r2 < 0.1;
          const height = (0.06 + r4 * 0.06) * (tilted ? 0.6 : 1);
          const yaw = Math.atan2(-uy, ux) + (tilted ? (rng.next() - 0.5) * 0.3 : (rng.next() - 0.5) * 0.05);
          m3rot.set(tilted ? (rng.next() - 0.5) * 0.16 : 0, yaw, tilted ? (rng.next() - 0.5) * 0.12 : 0, "YXZ");
          quat.setFromEuler(m3rot);
          pos.set(px, tilted ? -0.02 : 0, pz);
          mat.compose(pos, quat, scale);
          const wear = ctx.solidDist(px, pz, 3) < 1.8 || ctx.riverDist(px, pz) < 3 ? rng.range(0.15, 0.5) : rng.range(0, 0.12);
          const tint = Ht(Pt(Pt(curbCols.aN, curbCols.oN, r3), curbCols.h_, wear), 0.92 + r3 * 0.14);
          const b = grid.at(px, pz, false);
          const before = b.triangleCount;
          curbStone(b, mat, segLen, iN * rng.range(0.9, 1.1), height, tint, Pt(curbCols.rN, curbCols.h_, wear * 0.6));
          count += b.triangleCount - before;
        }
        carry = Math.max(0, s - len);
      }
    }
  void nmat;
  return count;
}

// yf-based curbstone (same helper shape as original).
function curbStone(b: Be, matrix: Matrix4, sx: number, sy: number, sz: number, topColor: Rgb, sideColor: Rgb): void {
  yf(b, matrix, sx, sy, sz, 0.035, topColor, sideColor);
}

// U_ (41182): braziers with glow + spark motes.
export function U_(
  grid: BuilderGrid,
  kit: KitLike & { brazier: unknown; brazierCrystal: unknown },
  pal: { stone: Rgb; crystalTint: Rgb; crystalGlow: number; glow: Rgb },
  x: number,
  y: number,
  z: number,
  scale: number,
  props: PropsSinkLite,
  motes: unknown[],
): void {
  grid.add(kit.brazier, ae(x, y, z, 0.4, scale), { tint: pal.stone });
  grid.add(kit.brazierCrystal, ae(x, y, z, 0.9, scale), { tint: pal.crystalTint, glow: pal.crystalGlow });
  props.glows.push({ x, z, y: y + 0.06, r: 2.6 * scale, color: pal.glow });
  motes.push({ x, y: y + 2.2 * scale, z, radius: 0.5, color: pal.glow, count: 3, mode: 1, range: 1.6, size: 0.8 });
}

// uF (41201): fountain paving ring.
export function uF(
  grid: BuilderGrid,
  x: number,
  y: number,
  radius: number,
  pal: { stone: Rgb; stoneDark: Rgb },
  bound: number,
): void {
  const b = grid.at(x, y, false);
  const segs = 40;
  const inner = radius * 0.875;
  const outer = radius * 0.985;
  const topY = 0.1;
  const lightCol = Pt(pal.stone, [1, 1, 1], 0.06);
  const darkCol = pal.stoneDark;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const mid = (a0 + a1) / 2;
    if (Math.max(Math.abs(x + Math.cos(mid) * outer), Math.abs(y + Math.sin(mid) * outer)) > bound - 0.05)
      continue;
    const k = 0.92 + ((i * 7) % 5) * 0.03;
    const col = Ht(lightCol, k);
    const eps = 0.012;
    const w0 = Math.cos(a0 + eps);
    const w1 = Math.sin(a0 + eps);
    const v0 = Math.cos(a1 - eps);
    const v1 = Math.sin(a1 - eps);
    const vert = (r: number, ca: number, sa: number, yy: number, c: Rgb, ny: number, nz: number, nnx: number): number =>
      b.vertex(x + ca * r, yy, y + sa * r, c, ny, nz, nnx);
    b.quad(
      vert(inner + 0.02, w0, w1, topY, col, 0, 1, 0),
      vert(inner + 0.02, v0, v1, topY, col, 0, 1, 0),
      vert(outer - 0.02, v0, v1, topY, col, 0, 1, 0),
      vert(outer - 0.02, w0, w1, topY, col, 0, 1, 0),
    );
    const ca = Math.cos(mid);
    const sa = Math.sin(mid);
    const q0 = b.vertex(x + ca * outer, -0.02, y + sa * outer, darkCol, ca, 0.3, sa);
    const q1 = b.vertex(x + (outer - 0.02) * ca, topY, y + (outer - 0.02) * sa, col, ca, 0.3, sa);
    const q2 = b.vertex(x + (outer - 0.02) * v0, topY, y + (outer - 0.02) * v1, col, ca, 0.3, sa);
    const q3 = b.vertex(x + v0 * outer, -0.02, y + v1 * outer, darkCol, ca, 0.3, sa);
    b.quad(q0, q1, q2, q3);
    const p0 = b.vertex(x + inner * v0, -0.02, y + inner * v1, darkCol, -ca, 0.3, -sa);
    const p1 = b.vertex(x + (inner + 0.02) * v0, topY, y + (inner + 0.02) * v1, col, -ca, 0.3, -sa);
    const p2 = b.vertex(x + (inner + 0.02) * w0, topY, y + (inner + 0.02) * w1, col, -ca, 0.3, -sa);
    const p3 = b.vertex(x + inner * w0, -0.02, y + inner * w1, darkCol, -ca, 0.3, -sa);
    b.quad(p0, p1, p2, p3);
  }
}

interface KitLike {
  watcher: unknown;
  steles: unknown[];
  fallenSteles: unknown[];
  flag: unknown;
  mooringPosts: unknown[];
  inlayArcs: unknown[];
  bigCrystals: unknown[];
  banner: unknown;
  brazier: unknown;
  brazierCrystal: unknown;
  starLamp: unknown;
}

// pF (41334): bases — walls, gates, fountain, banners.
export function pF(
  grid: BuilderGrid,
  kit: KitLike,
  gates: GateKit[],
  ctx: qz,
  field: BorderField,
  props: PropsSinkLite,
  claims: { reserve(x: number, z: number): void },
  motes: unknown[],
  cliffs: CliffLike[],
  fogs: { kind: string; x: number; y: number; z: number; width: number; length?: number; color: Rgb; alpha: number }[],
): void {
  const map = ctx.map;
  const bound = map.bound;
  for (const base of map.bases) {
    const pal = d3[base.team];
    const gate = gates[base.team];
    const rng = new Ke(600 + base.team);
    const sides = [
      { ax: -bound, az: -bound, dx: 0, dz: 1, nx: -1, nz: 0 },
      { ax: -bound, az: bound, dx: 1, dz: 0, nx: 0, nz: 1 },
      { ax: bound, az: bound, dx: 0, dz: -1, nx: 1, nz: 0 },
      { ax: bound, az: -bound, dx: -1, dz: 0, nx: 0, nz: -1 },
    ];
    for (const side of sides) {
      const inBase = (px: number, pz: number): boolean =>
        ctx.baseDist(px - side.nx * 0.6, pz - side.nz * 0.6) < -0.5 &&
        (base.team === 0 ? px - pz < 0 : px - pz > 0);
      const yaw = vr(-side.nx, -side.nz);
      for (let s = 0.9; s < bound * 2 - 0.5; s += 1.45) {
        const px = side.ax + side.dx * s;
        const pz = side.az + side.dz * s;
        if (!inBase(px, pz) || field.southWeight(px, pz) > 0.3) continue;
        const off = _0 + 0.42;
        grid.add(gate.merlon, ae(px + side.nx * off, g1 - 0.04, pz + side.nz * off, yaw + Math.PI / 2, 1, rng.range(0.92, 1.08)), { tint: Ht([1, 1, 1], rng.range(0.92, 1.04)) });
      }
      let step = 0;
      for (let s = 2.2; s < bound * 2 - 1; s += 3) {
        const px = side.ax + side.dx * s;
        const pz = side.az + side.dz * s;
        if (!inBase(px, pz)) continue;
        const south = field.southWeight(px, pz);
        step++;
        if (south > 0.55) {
          if (step % 3 === 0) U_(grid, kit, pal, px + side.nx * 0.3, 0.38, pz + side.nz * 0.3, 0.5, props, motes);
          continue;
        }
        if (south > 0.3) continue;
        const bx = px + side.nx * _0;
        const bz = pz + side.nz * _0;
        if (step % 2 === 0)
          grid.add(gate.buttress, ae(bx, 0.1, bz, yaw, 1, (g1 - 0.25) / 2.4), {});
        else if (step % 4 === 1)
          grid.add(gate.emblem, ae(bx - side.nx * 0.02, g1 * 0.56, bz - side.nz * 0.02, yaw, 1), { glow: 1 });
        const ax = px + side.nx * 1.9;
        const az = pz + side.nz * 1.9;
        const ay = field.heightAt(ax, az) - 0.05;
        if (step % 4 === 2) U_(grid, kit, pal, ax, ay, az, 1, props, motes);
        else if (step % 4 === 0)
          grid.add(kit.banner, ae(ax, ay, az, yaw + Math.PI / 2 + rng.range(-0.12, 0.12), 1.05, rng.range(1, 1.2)), { tint: pal.cloth, maskedTint: true });
      }
    }
    const fx = base.fountain.x;
    const fz = base.fountain.y;
    const fr = base.fountainRadius;
    uF(grid, fx, fz, fr, pal, bound);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i / 4) * Math.PI * 2;
      const lx = fx + Math.cos(a) * fr * 0.93;
      const lz = fz + Math.sin(a) * fr * 0.93;
      if (Math.max(Math.abs(lx), Math.abs(lz)) > bound - 0.3) continue;
      grid.add(gate.lowLamp, ae(lx, 0.08, lz, a, 1), { shadow: false, glow: 1 });
    }
    fogs.push({ kind: "pillar", x: fx, y: 0.05, z: fz, width: 2.6, length: 6, color: pal.glow, alpha: 0.08 });
    claims.reserve(fx, fz);
    const sx = Math.sign(fx);
    const sz = Math.sign(fz);
    for (const dir of [-1, 1]) {
      const wx = sx * (bound + 2.1) - (dir < 0 ? sx * 5.2 : 0);
      const wz = sz * (bound + 2.1) - (dir > 0 ? sz * 5.2 : 0);
      if (field.southWeight(wx, wz) > 0.3) continue;
      const wy = field.heightAt(wx, wz) - 0.05;
      grid.add(kit.watcher, ae(wx, wy, wz, vr(fx - wx, fz - wz), 1.25), { tint: Pt(pal.stone, [1, 1, 1], 0.3) });
    }
    const cx2 = sx * (bound + 3.4);
    const cz2 = sz * (bound + 3.4);
    const southBig = field.southWeight(cx2, cz2);
    const bigY = field.heightAt(cx2, cz2) - 0.3;
    const bigS = southBig > 0.5 ? 1.5 : 2.3;
    grid.add(kit.bigCrystals[base.team % kit.bigCrystals.length], ae(cx2, bigY, cz2, 0.7, bigS), { tint: pal.crystalTint, glow: pal.crystalGlow });
    props.glows.push({ x: cx2, z: cz2, y: bigY + 0.4, r: 7, color: pal.glow });
    motes.push({ x: cx2, y: bigY + 1, z: cz2, radius: 2.4, color: pal.glow, count: 12, mode: 1, range: 5, size: 1.1 });
    motes.push({ x: fx, y: 0.1, z: fz, radius: fr * 0.82, color: pal.glow, count: 40, mode: 1, range: 3.4, size: 1 });
    motes.push({ x: base.core.x, y: 0.2, z: base.core.y, radius: 5.5, color: pal.glow, count: 16, mode: 1, range: 2.6, size: 0.8 });
  }
  // Gate pillars around each base: cliffs whose corners sit near a base area.
  cliffs.forEach((cliff, ci2) => {
    const center = xf(cliff.poly);
    const team = center.x - center.y < 0 ? 0 : 1;
    const pal = d3[team];
    const gate = gates[team];
    const rng = new Ke(900 + ci2);
    for (const p of cliff.poly) {
      if (ctx.baseDist(p.x, p.y, 12) > 6.5) continue;
      const dx = center.x - p.x;
      const dz = center.y - p.y;
      const len = Math.hypot(dx, dz) || 1;
      const inset = 1.55;
      const px = p.x + (dx / len) * inset;
      const pz = p.y + (dz / len) * inset;
      const height = cliff.height + rng.range(1, 1.5);
      const scale = height / 3.6;
      const yaw = rng.range(-0.1, 0.1) + Math.PI / 4;
      grid.add(gate.gatePillar, ae(px, 0, pz, yaw, 1, scale), { tint: Ht([1, 1, 1], rng.range(0.94, 1.03)), glow: 1 });
      grid.add(gate.gateCrystal, ae(px, height + 0.35 - 3.6, pz, yaw, 0.9), { glow: 1 });
      grid.add(kit.banner, ae(px - (dx / len) * 0.5, height - 1.9, pz - (dz / len) * 0.5, rng.range(-0.3, 0.3), 1.05), { tint: pal.cloth, maskedTint: true });
      claims.reserve(px, pz);
      props.glows.push({ x: px, z: pz, y: cliff.topY(1.2) + 0.05, r: 2.4, color: pal.glow });
      props.aoBlobs.push({ x: px, y: cliff.topY(1.2) + 0.06, z: pz, r: 1.4, strength: 0.4 });
      motes.push({ x: px, y: height + 0.6, z: pz, radius: 0.5, color: pal.glow, count: 3, mode: 1, range: 1.6, size: 0.8 });
    }
  });
  void wr;
  void m3;
  void M8;
  void g1;
}

export const _unusedColors = new Color(0);
