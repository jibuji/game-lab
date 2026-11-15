// Scatter: cliff-topped vegetation JN (40304), river-side tufts tF (40528),
// outer scatter cF (40960), plus the shared helpers u3/XN/op/KN (40240-40300),
// claim grid QN (40148) and glow props SF (42584).
import { Ke, ci, un, yt, Ht, Pt, Er, yo, gs, li, Ir, x8 } from "../util";
import { ae, vr, type Rgb } from "./builder";
import { Yt } from "../palette";
import type { qz, CliffResult } from "./terrainMap";
import { Fn } from "./terrainMap";
import type { BorderField } from "./border";

export const h3 = 0.4;
export const YN = 0.55;
export const z_ = 0.7;
export const RN = 3.6;
export const b8 = 1.6;
export const _8 = 2.5;

// u3 (40240): glow tint near camps / bases.
export function u3(ctx: qz, x: number, y: number, rng: Ke): Rgb {
  const map = ctx.map;
  for (const camp of map.camps) {
    const d = Math.hypot(x - camp.pos.x, y - camp.pos.y);
    if (d > 13) continue;
    if (camp.monsterType === "frost_golem") return Pt(yt(Yt.env.frost), [0.85, 0.95, 1], rng.range(0, 0.4));
    if (camp.monsterType === "ember_golem") return Pt(yt(16747082), yt(Yt.env.amber), rng.range(0, 0.4));
    if (camp.monsterType === "abyss_drake" && d < 11) return Pt(yt(Yt.env.violet), [0.6, 0.5, 1], rng.range(0, 0.4));
    if (camp.monsterType === "star_colossus" && d < 11) return Pt(yt(Yt.env.starGold), [1, 0.95, 0.8], rng.range(0, 0.4));
  }
  if (ctx.baseDist(x, y, 14) < 9)
    return x - y < 0
      ? Pt(yt(Yt.env.glowCyan), yt(Yt.blue.glow), rng.range(0.4, 0.8))
      : Pt(yt(Yt.env.amber), yt(Yt.red.glow), rng.range(0.3, 0.7));
  return rng.chance(0.62)
    ? Pt(yt(Yt.env.glowCyan), [0.8, 1, 0.95], rng.range(0, 0.35))
    : Pt(yt(Yt.env.violet), yt(Yt.env.glowCyan), rng.range(0, 0.3));
}

// XN (40260): whiten a tint toward pastel.
export function XN(tint: Rgb, k: number): Rgb {
  const max = Math.max(tint[0], tint[1], tint[2]);
  const min = Math.min(tint[0], tint[1], tint[2]) * k;
  const inv = max > min + 1e-4 ? max / (max - min) : 1;
  return [(tint[0] - min) * inv, (tint[1] - min) * inv, (tint[2] - min) * inv];
}

// op (40270): tree canopy tint from world position.
export function op(x: number, y: number, rng: Ke): Rgb {
  const t = (x - y) / 110;
  const n = un(x * 0.06, y * 0.06, 2, 77);
  const a = Math.max(0, t) * 0.22 + (n - 0.5) * 0.3;
  const base = rng.range(0.78, 0.94);
  return [base * (1 + a * 0.5), base * (1 + a * 0.08), base * (1 - a * 0.35)];
}

const h2 = 1 / Math.tan(46 * (Math.PI / 180));

// KN (40282): tree height on a cliff (inset clearance test).
export function KN(ctx: qz, x: number, y: number, topY: number): number {
  const bound = ctx.map.bound;
  let dist = 14;
  for (const lateral of [-1.1, 0, 1.1])
    for (let d = 0.5; d < dist; d += 0.5) {
      const px = x + lateral;
      const py = y - d;
      if (Math.abs(px) > bound || Math.abs(py) > bound) break;
      if (ctx.solidDist(px, py, 2) > 0.05) {
        dist = d;
        break;
      }
    }
  const a = ((dist + z_) / h2 - topY) / RN;
  const b = (dist + z_ - topY * h2) / (b8 * 0.8 + _8 * h2);
  return Math.min(a, b);
}

// QN (40148): claim grid keeping props apart.
export class QN {
  spacing: number;
  cells = new Map<number, [number, number][]>();

  constructor(spacing = 8) {
    this.spacing = spacing;
  }

  private key(cx: number, cz: number): number {
    return (cx + 512) * 4096 + (cz + 512);
  }

  claim(x: number, z: number, radius = this.spacing): boolean {
    const s = this.spacing;
    const cx = Math.floor(x / s);
    const cz = Math.floor(z / s);
    const reach = Math.ceil(radius / s);
    for (let oz = -reach; oz <= reach; oz++)
      for (let ox = -reach; ox <= reach; ox++) {
        const cell = this.cells.get(this.key(cx + ox, cz + oz));
        if (!cell) continue;
        for (const p of cell) if (Math.hypot(p[0] - x, p[1] - z) < radius) return false;
      }
    this.reserve(x, z);
    return true;
  }

  reserve(x: number, z: number): void {
    const k = this.key(Math.floor(x / this.spacing), Math.floor(z / this.spacing));
    const cell = this.cells.get(k);
    if (cell) cell.push([x, z]);
    else this.cells.set(k, [[x, z]]);
  }
}

export const p3: Rgb[] = [
  yt(Yt.env.petalWhite),
  yt(16770720),
  yt(Yt.env.petalPink),
  yt(13623551),
  yt(14731519),
  yt(16764832),
];

export interface ScatterKit {
  trees: unknown[];
  accentTrees: unknown[];
  willows: unknown[];
  farTrees: unknown[];
  pines: unknown[];
  shrubs: unknown[];
  rocks: unknown[];
  boulders: unknown[];
  crystals: unknown[];
  bigCrystals: unknown[];
  pillars: unknown[];
  tallPillars: unknown[];
  mushrooms: unknown[];
  brackets: unknown[];
  lanterns: unknown[];
  bells: unknown[];
  ferns: unknown[];
  vines: unknown[];
  drapes: unknown[];
  reeds: unknown[];
  flowers: unknown[];
  tufts: unknown[];
  ruinStones: unknown[];
  lilyPads: unknown[];
  lotusBud: unknown;
  banner: unknown;
  brazier: unknown;
  brazierCrystal: unknown;
  dispose(): void;
}

export interface PropsSink {
  glows: { x: number; z: number; y: number; r: number; color: Rgb }[];
  aoBlobs: { x: number; y: number; z: number; r: number; strength: number }[];
  casters: { x: number; z: number; height: number; radius: number; strength: number }[];
  ripples: { x: number; z: number; r: number }[];
}

interface KitLike {
  trees: unknown[];
  accentTrees: unknown[];
  willows: unknown[];
  farTrees: unknown[];
  pines: unknown[];
  shrubs: unknown[];
  rocks: unknown[];
  boulders: unknown[];
  crystals: unknown[];
  bigCrystals: unknown[];
  pillars: unknown[];
  tallPillars: unknown[];
  mushrooms: unknown[];
  brackets: unknown[];
  lanterns: unknown[];
  bells: unknown[];
  ferns: unknown[];
  vines: unknown[];
  drapes: unknown[];
  reeds: unknown[];
  flowers: unknown[];
  tufts: unknown[];
  ruinStones: unknown[];
  lilyPads: unknown[];
  lotusBud: unknown;
  banner: unknown;
  brazier: unknown;
  brazierCrystal: unknown;
}

type Grid = {
  add(
    geo: unknown,
    m: unknown,
    opts?: {
      shadow?: boolean;
      rank?: number;
      tint?: Rgb | null;
      glow?: number;
      maskedTint?: boolean;
    },
  ): void;
  at(x: number, y: number, shadow?: boolean): { triangleCount: number };
};

// JN (40304): vegetation on top of cliffs.
export function JN(
  grid: Grid,
  kit: KitLike,
  ctx: qz,
  cliffs: CliffResult[],
  props: PropsSink,
  claims: QN,
): void {
  cliffs.forEach((cliff, ci2) => {
    const rng = new Ke(5000 + ci2 * 31);
    const poly = cliff.poly;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of poly) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const probe = { x: 0, y: 0 };
    const ridge = cliff.kind === "ridge";
    const wide = cliff.inradius > 3.1;
    const nearBase = ctx.baseDist((minX + maxX) / 2, (minY + maxY) / 2, 20) < 10;
    const step = wide ? 2.3 : 1.8;
    const planted: [number, number, number][] = [];
    const inNiche = (x: number, z: number): boolean =>
      cliff.niches.some((n) => Math.hypot(n.x - x, n.z - z) < 1.6);
    for (let y = minY; y <= maxY; y += step)
      for (let x = minX; x <= maxX; x += step) {
        probe.x = x + rng.range(-0.5, 0.5) * step;
        probe.y = y + rng.range(-0.5, 0.5) * step;
        if (!yo(probe, poly)) continue;
        const inside = -Er(probe, poly);
        if (inside < (ridge ? 1.2 : 1.35)) continue;
        const px = probe.x;
        const pz = probe.y;
        if (inNiche(px, pz)) continue;
        const topY = cliff.topY(inside) - 0.04;
        const roll = rng.next();
        const scale = Math.min(ridge ? 0.72 : nearBase ? 0.9 : 1.08, (wide ? rng.range(0.82, 1.08) : rng.range(0.62, 0.8)) * Math.min(1.1, 0.7 + inside * 0.12));
        const treeH = inside >= (wide ? 1.9 : 1.55) ? KN(ctx, px, pz, topY) : 0;
        if (treeH >= YN && roll < (ridge ? 0.22 : wide ? (nearBase ? 0.5 : 0.64) : 0.45)) {
          let ok = true;
          for (const p of planted) if (Math.hypot(p[0] - px, p[1] - pz) < (p[2] + 1) * 1.15) ok = false;
          if (ok) {
            const s = Math.min(scale, treeH);
            const sy = s * rng.range(0.95, 1.1);
            const pick = rng.next();
            const nearRiver = ctx.riverDist(px, pz) < 6;
            if (pick < 0.09)
              grid.add(kit.accentTrees[pick < 0.05 ? 0 : 1], ae(px, topY, pz, rng.range(0, 6.28), s, sy), { tint: Ht([1, 1, 1], rng.range(0.92, 1.04)) });
            else if (nearRiver && pick < 0.6)
              grid.add(rng.pick(kit.willows), ae(px, topY, pz, rng.range(0, 6.28), s, sy), { tint: op(px, pz, rng) });
            else if (wide && inside > 3 && pick > 0.9 && treeH > 1)
              grid.add(rng.pick(kit.pines), ae(px, topY, pz, rng.range(0, 6.28), s * 0.85, sy * 0.85), { tint: op(px, pz, rng) });
            else grid.add(rng.pick(kit.trees), ae(px, topY, pz, rng.range(0, 6.28), s, sy), { tint: op(px, pz, rng) });
            planted.push([px, pz, s]);
            props.aoBlobs.push({ x: px, y: topY + 0.06, z: pz, r: 2 * s, strength: 0.38 });
            props.casters.push({ x: px, z: pz, height: topY + _8 * s, radius: b8 * s * 1.05, strength: 0.72 });
            continue;
          }
        }
        if (roll < 0.86) {
          const pick = rng.next();
          if (pick < 0.3) {
            const s = rng.range(0.75, 1.2);
            grid.add(rng.pick(kit.shrubs), ae(px, topY, pz, rng.range(0, 6.28), s), { tint: op(px, pz, rng), rank: li });
            props.aoBlobs.push({ x: px, y: topY + 0.06, z: pz, r: 0.95 * s, strength: 0.3 });
          } else if (pick < (ridge ? 0.62 : 0.46)) {
            const s = rng.range(0.45, 0.85) * (ridge ? 1.15 : 1);
            grid.add(rng.pick(kit.boulders), ae(px, topY + 0.05, pz, rng.range(0, 6.28), s, s * rng.range(0.8, 1.2)), { tint: Ht([1, 1, 1], rng.range(0.9, 1.1)), rank: li });
            props.aoBlobs.push({ x: px, y: topY + 0.06, z: pz, r: 1.3 * s, strength: 0.34 });
          } else if (pick < 0.6 && inside > 0.95 && !ridge) {
            if (claims.claim(px, pz)) {
              const tint = u3(ctx, px, pz, rng);
              const s = rng.range(0.75, 1.2);
              const big = wide && inside > 2.2 && rng.chance(0.3);
              grid.add(rng.pick(big ? kit.bigCrystals : kit.crystals), ae(px, topY, pz, rng.range(0, 6.28), s), { tint, glow: rng.range(0.75, 1), rank: li });
              props.glows.push({ x: px, z: pz, y: topY + 0.05, r: big ? 3.2 : 2, color: tint });
              props.aoBlobs.push({ x: px, y: topY + 0.06, z: pz, r: big ? 1.5 : 0.9, strength: 0.25 });
            } else
              grid.add(rng.pick(kit.ferns), ae(px, topY, pz, rng.range(0, 6.28), rng.range(1.1, 1.6)), { shadow: false, rank: gs(px, pz) });
          } else if (pick < 0.68) {
            if (claims.claim(px, pz)) {
              const s = rng.range(0.9, 1.3);
              grid.add(rng.pick(kit.lanterns), ae(px, topY, pz, rng.range(0, 6.28), s), { rank: li });
              props.glows.push({ x: px, z: pz, y: topY + 0.05, r: 1.6, color: yt(Yt.env.amber) });
            } else
              grid.add(rng.pick(kit.ferns), ae(px, topY, pz, rng.range(0, 6.28), rng.range(1, 1.5)), { shadow: false, rank: gs(px, pz) });
          } else if (pick < 0.75 && inside < 1.9 && !ridge) {
            const tall = rng.chance(0.4);
            grid.add(rng.pick(tall ? kit.tallPillars : kit.pillars), ae(px, topY - 0.05, pz, rng.range(0, 6.28), rng.range(0.9, 1.1), 1, rng.range(-0.05, 0.05), rng.range(-0.05, 0.05)), { tint: Ht([1, 0.99, 0.95], rng.range(0.85, 1)), glow: 0.5 });
            props.aoBlobs.push({ x: px, y: topY + 0.06, z: pz, r: 0.85, strength: 0.34 });
          } else if (pick < 0.8)
            grid.add(rng.pick(kit.flowers), ae(px, topY + 0.02, pz, rng.range(0, 6.28), rng.range(1.5, 2.2)), { tint: rng.pick(p3), shadow: false, maskedTint: true, rank: gs(px, pz, 0.55, 0.25) });
          else if (pick < 0.92)
            grid.add(rng.pick(kit.ferns), ae(px, topY, pz, rng.range(0, 6.28), rng.range(1, 1.6)), { shadow: false, rank: gs(px, pz) });
          else
            grid.add(rng.pick(kit.tufts), ae(px, topY, pz, rng.range(0, 6.28), rng.range(1.3, 2)), { shadow: false, rank: gs(px, pz) });
        }
      }
    if (!ridge)
      for (let y = minY; y <= maxY; y += 0.95)
        for (let x = minX; x <= maxX; x += 0.95) {
          probe.x = x + rng.range(-0.45, 0.45);
          probe.y = y + rng.range(-0.45, 0.45);
          if (!yo(probe, poly)) continue;
          const inside = -Er(probe, poly);
          if (inside < 1.35 || !rng.chance(0.3)) continue;
          grid.add(rng.pick(kit.tufts), ae(probe.x, cliff.topY(inside) - 0.03, probe.y, rng.range(0, 6.28), rng.range(1.2, 1.9)), { shadow: false, tint: [0.95, 1, 0.9], rank: gs(probe.x, probe.y) });
        }
    for (const r of cliff.rim) {
      const facing = r.oz;
      const yaw = vr(r.ox, r.oz);
      const px = r.x - r.ox * r.inset;
      const pz = r.z - r.oz * r.inset;
      if (!r.bare && facing > -0.75 && !ridge) {
        const hang = rng.chance(0.75) ? 2 : 1;
        for (let i = 0; i < hang; i++) {
          const off = rng.range(-0.45, 0.45);
          grid.add(rng.pick(kit.drapes), ae(px - r.oz * off + r.ox * 0.04, r.y - 0.05, pz + r.ox * off + r.oz * 0.04, yaw + rng.range(-0.25, 0.25), rng.range(0.9, 1.35)), { shadow: false, tint: Ht([1, 1, 0.94], rng.range(0.88, 1.06)), rank: gs(px + i * 0.37, pz - i * 0.21, 0.5, 0.25) });
        }
      }
      const vineK = facing > 0.3 || r.ox < -0.3 ? 0.2 : facing > -0.5 ? 0.06 : 0;
      if (!ridge && rng.chance(vineK)) {
        const inset = Math.max(0.02, r.inset - 0.26);
        grid.add(rng.pick(kit.vines), ae(r.x - r.ox * inset, r.y - 0.12, r.z - r.oz * inset, yaw, rng.range(0.9, 1.25), rng.range(0.7, Math.max(0.8, Math.min(1.7, r.y - 0.9)))), { shadow: false, tint: Ht([1, 1, 1], rng.range(0.85, 1.08)), rank: gs(r.x, r.z, 0.5, 0.3) });
      }
      if (facing > -0.2 && rng.chance(0.07)) {
        const claimed = claims.claim(r.x, r.z, 10);
        const tint = claimed ? XN(u3(ctx, r.x, r.z, rng), 0.7) : yt(14262384);
        grid.add(rng.pick(kit.brackets), ae(r.x - r.ox * 0.06, rng.range(0.25, 0.42), r.z - r.oz * 0.06, yaw, rng.range(0.9, 1.4)), { shadow: false, tint, maskedTint: true, glow: claimed ? 0.45 : 0, rank: claimed ? li : gs(r.x, r.z) });
        if (claimed) props.glows.push({ x: r.x + r.ox * 0.4, z: r.z + r.oz * 0.4, y: 0.03, r: 1, color: tint });
      }
      if (rng.chance(0.4)) {
        const s = rng.range(0.28, 0.5);
        const off = rng.range(-0.4, 0.4);
        const rx = r.x - r.ox * 0.22 - r.oz * off;
        const rz = r.z - r.oz * 0.22 + r.ox * off;
        if (ctx.riverDist(rx, rz) > 0.2)
          grid.add(rng.pick(kit.rocks), ae(rx, -0.04, rz, rng.range(0, 6.28), s, s * rng.range(0.7, 1.05)), { tint: Ht([1, 1, 1], rng.range(0.82, 1.05)), rank: gs(rx, rz, 0.5, 0.25) });
      }
    }
  });
}

// tF (40528): river-side tufts, lilies, reeds.
export function tF(
  grid: Grid,
  kit: KitLike,
  ctx: qz,
  density: number,
  props: PropsSink,
  claims: QN,
): void {
  const map = ctx.map;
  const bound = map.bound;
  const rng = new Ke(777);
  const step = 1.05;
  for (let y = -bound; y <= bound; y += step)
    for (let x = -bound; x <= bound; x += step) {
      const px = x + rng.range(-0.5, 0.5) * step;
      const pz = y + rng.range(-0.5, 0.5) * step;
      const roll = rng.next();
      const n = un(px * 0.11, pz * 0.11, 3, 19);
      if (!ctx.clutterOk(px, pz, 0.9) || ctx.bushDist(px, pz) < 0.3 || ctx.campDist(px, pz) < -0.6) continue;
      const k = (ctx.solidDist(px, pz, 4) < 1.6 ? 0.55 : 0.16 + Math.max(0, n - 0.45) * 1.5) * density;
      if (roll > k) continue;
      const py = ctx.heightAt(px, pz) - 0.02;
      const roll2 = rng.next();
      const n2 = un(px * 0.07 + 31, pz * 0.07, 2, 23);
      if (roll2 < 0.05 + Math.max(0, n2 - 0.52) * 0.7)
        grid.add(rng.pick(kit.flowers), ae(px, py, pz, rng.range(0, 6.28), rng.range(1.3, 1.9)), { tint: p3[Math.floor(n2 * 5.99 + rng.range(0, 0.8)) % p3.length], shadow: false, maskedTint: true, rank: gs(px, pz, 0.55, 0.25) });
      else {
        const shade = 0.88 + n * 0.24;
        grid.add(rng.pick(kit.tufts), ae(px, py, pz, rng.range(0, 6.28), rng.range(0.9, 1.6)), { shadow: false, tint: [shade * 0.97, shade, shade * 0.9], rank: gs(px, pz) });
      }
    }
  map.walls.forEach((poly, wi) => {
    const rngW = new Ke(8800 + wi * 13);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = (b.y - a.y) / len;
      const nz = -(b.x - a.x) / len;
      const mid = { x: (a.x + b.x) / 2 + nx * 0.2, y: (a.y + b.y) / 2 + nz * 0.2 };
      const sign = yo(mid, poly) ? -1 : 1;
      for (let s = rngW.range(0.3, 1.2); s < len; s += rngW.range(0.7, 1.9)) {
        const off = rngW.range(0.05, 0.42);
        const px = a.x + ((b.x - a.x) * s) / len + nx * sign * off;
        const pz = a.y + ((b.y - a.y) * s) / len + nz * sign * off;
        if (ctx.solidDist(px, pz) < 0.02 || ctx.laneDist(px, pz) < 0.6 || ctx.riverDist(px, pz) < 0.3 || ctx.baseDist(px, pz) < 0.3 || ctx.padDist(px, pz) < 0.3) continue;
        const py = ctx.heightAt(px, pz);
        const roll = rngW.next();
        if (roll < 0.34) {
          const size = rngW.range(0.16, 0.34) * (off < 0.2 ? 1.25 : 1);
          grid.add(rngW.pick(kit.rocks), ae(px, py, pz, rngW.range(0, 6.28), size, size * rngW.range(0.7, 1.1)), { shadow: false, tint: Ht([1, 1, 1], rngW.range(0.85, 1.08)), rank: gs(px, pz, 0.5, 0.25) });
        } else if (roll < 0.56)
          grid.add(rngW.pick(kit.ferns), ae(px, py - 0.02, pz, rngW.range(0, 6.28), rngW.range(0.8, 1.25)), { shadow: false, tint: Ht([1, 1, 1], rngW.range(0.85, 1.05)), rank: gs(px, pz) });
        else if (roll < 0.66) {
          const claimed = rngW.chance(0.4) && claims.claim(px, pz);
          const tint = claimed ? Pt(u3(ctx, px, pz, rngW), [1, 1, 1], 0.2) : rngW.pick([yt(14182458), yt(14725232), yt(13208170)]);
          grid.add(rngW.pick(kit.mushrooms), ae(px, py, pz, rngW.range(0, 6.28), rngW.range(1, 1.5)), { shadow: false, tint, maskedTint: true, glow: claimed ? 1 : 0, rank: claimed ? li : gs(px, pz, 0.4, 0.3) });
          if (claimed) props.glows.push({ x: px, z: pz, y: py + 0.03, r: 1.1, color: tint });
        } else if (roll < 0.7 && off > 0.15) {
          if (claims.claim(px, pz)) {
            grid.add(rngW.pick(kit.lanterns), ae(px, py, pz, rngW.range(0, 6.28), rngW.range(0.5, 0.68)), { shadow: false });
            props.glows.push({ x: px, z: pz, y: py + 0.03, r: 1.3, color: yt(Yt.env.amber) });
          }
        } else if (roll < 0.86)
          grid.add(rngW.pick(kit.tufts), ae(px, py - 0.02, pz, rngW.range(0, 6.28), rngW.range(1.3, 2)), { shadow: false, rank: gs(px, pz) });
      }
    }
  });
  const line = ctx.riverLine;
  const first = line[0];
  const last = line[line.length - 1];
  const len = Math.hypot(last.x - first.x, last.y - first.y);
  const ux = (last.x - first.x) / len;
  const uy = (last.y - first.y) / len;
  const rngR = new Ke(1212);
  const half = map.riverWidth / 2;
  for (let s = 0; s < len; s += 2.6) {
    const lateral = (rngR.chance(0.5) ? 1 : -1) * rngR.range(half - 3.2, half - 1.2);
    const px = first.x + ux * s - uy * lateral;
    const pz = first.y + uy * s + ux * lateral;
    if (ctx.boundDist(px, pz) < 0.8 || ctx.laneDist(px, pz) < 1.6 || ctx.campDist(px, pz) < 0.8) continue;
    const roll = rngR.next();
    if (roll < 0.42) {
      const pads = 3 + rngR.int(3);
      let maxR = 0;
      for (let i = 0; i < pads; i++) {
        const a = rngR.range(0, 6.28);
        const off = i === 0 ? 0 : rngR.range(0.55, 1.25);
        const lx = px + Math.cos(a) * off;
        const lz = pz + Math.sin(a) * off;
        if (ctx.heightAt(lx, lz) > Fn - 0.08) continue;
        const size = i === 0 ? rngR.range(0.55, 0.7) : rngR.range(0.35, 0.55);
        maxR = Math.max(maxR, size);
        grid.add(rngR.pick(kit.lilyPads), ae(lx, Fn + 0.012, lz, rngR.range(0, 6.28), size, 1), { shadow: false, tint: Ht([1, 1, 1], rngR.range(0.85, 1.08)) });
        if (i === 1)
          grid.add(kit.lotusBud, ae(lx, Fn, lz, rngR.range(0, 6.28), rngR.range(0.9, 1.2)), { shadow: false, tint: yt(Yt.env.petalPink), maskedTint: true });
      }
      if (maxR > 0 && rngR.chance(0.6)) props.ripples.push({ x: px, z: pz, r: 1.3 });
    } else if (roll < 0.5) {
      if (claims.claim(px, pz, 10)) {
        const tint = Pt(yt(Yt.env.glowCyan), [1, 1, 1], rngR.range(0.1, 0.4));
        const size = rngR.range(0.2, 0.4);
        grid.add(rngR.pick(kit.crystals), ae(px, ctx.heightAt(px, pz) - 0.02, pz, rngR.range(0, 6.28), size, size, rngR.range(-0.3, 0.3), rngR.range(-0.3, 0.3)), { shadow: false, tint, glow: 1 });
        props.glows.push({ x: px, z: pz, y: Fn + 0.02, r: 1.5, color: tint });
        props.ripples.push({ x: px, z: pz, r: 0.8 });
      }
    } else if (roll < 0.66) {
      const rocks = 1 + rngR.int(3);
      for (let i = 0; i < rocks; i++) {
        const size = rngR.range(0.25, 0.5) * (i === 0 ? 1.2 : 0.8);
        const rx = px + rngR.range(-0.6, 0.6) * i;
        const rz = pz + rngR.range(-0.6, 0.6) * i;
        grid.add(rngR.pick(kit.rocks), ae(rx, ctx.heightAt(rx, rz) + 0.04, rz, rngR.range(0, 6.28), size, size * 0.8), { shadow: false, tint: [0.8, 0.86, 0.92] });
      }
      if (rngR.chance(0.5)) props.ripples.push({ x: px, z: pz, r: 0.9 });
    }
  }
  const rngB = new Ke(2323);
  for (let s = 0; s < len; s += 4.5) {
    const lateral = (rngB.chance(0.5) ? 1 : -1) * (half + rngB.range(0.7, 1.3));
    const px = first.x + ux * s - uy * lateral;
    const pz = first.y + uy * s + ux * lateral;
    const size = rngB.range(0.5, 0.62);
    const yaw = rngB.range(0, 6.28);
    if (ctx.boundDist(px, pz) < 1 || ctx.laneDist(px, pz) < 1.5 || ctx.solidDist(px, pz) < 0.4 || ctx.bushDist(px, pz) < 0.4 || ctx.campDist(px, pz) < 0.5 || !claims.claim(px, pz, 9)) continue;
    const tint = Pt(yt(Yt.env.glowCyan), [1, 1, 1], 0.25);
    grid.add(rngB.pick(kit.bells), ae(px, ctx.heightAt(px, pz) - 0.02, pz, yaw, size), { shadow: false, tint, maskedTint: true, glow: 1 });
    props.glows.push({ x: px, z: pz, y: 0.03, r: 1.1, color: tint });
  }
  map.walls.forEach((poly, wi) => {
    const rngW = new Ke(6100 + wi * 7);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = (b.y - a.y) / len;
      const nz = -(b.x - a.x) / len;
      const mid = { x: (a.x + b.x) / 2 + nx * 0.2, y: (a.y + b.y) / 2 + nz * 0.2 };
      const sign = yo(mid, poly) ? 1 : -1;
      for (let s = rngW.range(0.2, 0.9); s < len; s += rngW.range(0.8, 1.5)) {
        const px = a.x + ((b.x - a.x) * s) / len + nx * sign * 0.14;
        const pz = a.y + ((b.y - a.y) * s) / len + nz * sign * 0.14;
        if (ctx.riverDist(px, pz) > 1 || ctx.laneDist(px, pz) < 1.2) continue;
        if (!(rngW.chance(0.8))) continue;
        grid.add(rngW.pick(kit.reeds), ae(px, Math.min(0, ctx.heightAt(px, pz)) - 0.05, pz, rngW.range(0, 6.28), rngW.range(0.85, 1.3)), { shadow: false, tint: Ht([1, 1, 1], rngW.range(0.85, 1.05)), rank: gs(px, pz, 0.55, 0.25) });
      }
    }
  });
}

// cF (40960): outer ring scatter beyond the play field.
export function cF(
  grid: Grid,
  kit: KitLike,
  ctx: qz,
  field: BorderField,
  props: PropsSink,
): void {
  const bound = ctx.map.bound;
  const rng = new Ke(31415);
  const reach = bound + 26;
  const step = 2.8;
  const placed: [number, number, number][] = [];
  for (let y = -reach; y <= reach; y += step)
    for (let x = -reach; x <= reach; x += step) {
      const px = x + rng.range(-0.5, 0.5) * step;
      const pz = y + rng.range(-0.5, 0.5) * step;
      const out = Math.max(Math.abs(px), Math.abs(pz)) - bound;
      if (out < 1.4) continue;
      const edgeD = field.edgeDist(px, pz);
      if (out > edgeD - 1.6) continue;
      const south = field.southWeight(px, pz);
      if (ctx.riverDist(px, pz) < 1.6 || (south > 0.5 && out < 3.6) || (ctx.baseDist(px, pz, 12) < 4.2 && out < 3.4)) continue;
      const py = field.heightAt(px, pz);
      const roll = rng.next();
      const n = 0.5 + un(px * 0.05, pz * 0.05, 2, 12) * 0.5;
      if (roll < (0.62 * n + 0.16) * (out < 9 ? 1.3 : 1)) {
        let ok = true;
        for (let i = placed.length - 1; i >= Math.max(0, placed.length - 60); i--) {
          const p = placed[i];
          if (Math.hypot(p[0] - px, p[1] - pz) < 1.7) ok = false;
        }
        if (!ok) continue;
        placed.push([px, pz, 1]);
        const rank = px < -bound && out < 7 ? Ir : out > 9 && gs(px, pz, 0.6, 0.4) !== li ? x8 : li;
        const conifer = rng.chance(0.42 + (pz < 0 ? 0.2 : 0));
        const n2 = un(px * 0.04 + 9, pz * 0.04, 2, 88);
        const sBase = rng.range(0.85, 1.08) * (south > 0.5 ? 0.72 : 1);
        const puff = ci(4, 34, out) * 0.5;
        const tint: Rgb = [
          sBase * (0.95 + n2 * 0.25) * (1 + puff * 0.5),
          sBase * (1 + puff * 0.62),
          sBase * (1 - n2 * 0.25) * (1 + puff * 1.1),
        ];
        if (conifer) {
          const s = rng.range(0.85, 1.35) * (south > 0.5 ? 0.8 : 1);
          grid.add(rng.pick(kit.pines), ae(px, py - 0.1, pz, rng.range(0, 6.28), s, s * rng.range(0.9, 1.2)), { tint, rank });
        } else {
          const s = rng.range(1, 1.55) * (south > 0.5 ? 0.8 : 1);
          grid.add(rng.pick(out < 3.2 ? kit.trees : kit.farTrees), ae(px, py - 0.1, pz, rng.range(0, 6.28), s, s * rng.range(0.95, 1.15)), { tint, rank });
        }
      } else if (roll < 0.74) {
        const s = rng.range(0.7, 1.9);
        grid.add(rng.pick(kit.boulders), ae(px, py - 0.1, pz, rng.range(0, 6.28), s, s * rng.range(0.8, 1.5)), { tint: Ht([1, 1, 1], rng.range(0.9, 1.1)), rank: li });
      } else if (roll < 0.8)
        grid.add(rng.pick(kit.shrubs), ae(px, py - 0.05, pz, rng.range(0, 6.28), rng.range(1, 1.7)), { rank: li });
      else if (roll < 0.815 && out > 4 && south < 0.5) {
        const tint = Pt(yt(Yt.env.crystal), yt(9411839), rng.next());
        const s = rng.range(1.5, 2.6);
        grid.add(rng.pick(kit.bigCrystals), ae(px, py - 0.2, pz, rng.range(0, 6.28), s, s, rng.range(-0.15, 0.15), rng.range(-0.15, 0.15)), { tint, glow: 0.9, rank: li });
        props.glows.push({ x: px, z: pz, y: py + 0.1, r: 5.5, color: tint });
      } else if (roll < 0.83 && south < 0.5)
        grid.add(rng.pick(kit.tallPillars), ae(px, py - 0.1, pz, rng.range(0, 6.28), rng.range(1.2, 1.7), rng.range(1.2, 1.9), rng.range(-0.08, 0.08), rng.range(-0.08, 0.08)), { tint: [0.95, 0.95, 0.92], glow: 0.9, rank: li });
    }
  const rngD = new Ke(16180);
  for (let x = -bound + 0.6; x < bound - 0.6; x += rngD.range(0.4, 1.3)) {
    const z = bound + 0.34;
    if (ctx.riverDist(x, z) < 1.2 || ctx.baseDist(x, bound - 0.6) < 0.3) continue;
    const roll = rngD.next();
    if (roll < 0.7)
      grid.add(rngD.pick(kit.drapes), ae(x, 0.4, z + 0.14, -Math.PI / 2 + rngD.range(-0.3, 0.3), rngD.range(1, 1.5)), { shadow: false, tint: Ht([0.86, 0.92, 0.8], rngD.range(0.62, 0.9)), rank: gs(x, z, 0.5, 0.25) });
    else if (roll < 0.85)
      grid.add(rngD.pick(kit.ferns), ae(x, 0.4, z - 0.04, rngD.range(0, 6.28), rngD.range(0.7, 1)), { shadow: false, rank: gs(x, z) });
    else if (roll < 0.93)
      grid.add(rngD.pick(kit.vines), ae(x, 0.36, z + 0.3, -Math.PI / 2, rngD.range(0.9, 1.2), rngD.range(0.8, 1.5)), { shadow: false });
  }
  const rngR = new Ke(4409);
  for (let x = -bound + 0.8; x < bound - 0.8; x += rngR.range(0.7, 2.1)) {
    const z = bound + 0.78 + rngR.range(0, 0.25);
    if (ctx.riverDist(x, z) < 1.4) continue;
    const s = rngR.range(0.22, 0.48);
    grid.add(rngR.pick(kit.rocks), ae(x, field.heightAt(x, z) + 0.02, z, rngR.range(0, 6.28), s, s * rngR.range(0.7, 1.1)), { shadow: false, tint: Ht([0.8, 0.8, 0.86], rngR.range(0.6, 0.85)), rank: gs(x, z, 0.55, 0.25) });
  }
  [
    [-bound + 1.05, -bound - 1.15, wr0 - 0.45, 0.95],
    [-bound + 4.75, -bound - 1.2, wr0 - 0.45, 0.8],
    [-bound - 1.15, -bound + 1.35, wr0 - 0.45, 0.85],
    [-bound - 1.2, -bound + 4.65, wr0 - 0.45, 0.9],
    [-bound + 1, -bound + 0.3, Fn - 0.1, 0.42],
    [-bound + 4.9, -bound + 0.35, Fn - 0.12, 0.5],
    [-bound + 0.3, -bound + 1.2, Fn - 0.1, 0.4],
    [-bound + 0.35, -bound + 4.9, Fn - 0.12, 0.46],
  ].forEach(([x, z, y, s], i) => {
    grid.add(kit.boulders[i % kit.boulders.length], ae(x, y, z, i * 1.7, s, s * 0.85), { tint: [0.74, 0.8, 0.88], rank: li });
  });
  const rngF = new Ke(27182);
  const fStep = 1.7;
  const flowerTints = [yt(16777215), yt(16769146), yt(16752324), yt(10473727)];
  for (let y = -reach; y <= reach; y += fStep)
    for (let x = -reach; x <= reach; x += fStep) {
      const px = x + rngF.range(-0.5, 0.5) * fStep;
      const pz = y + rngF.range(-0.5, 0.5) * fStep;
      const out = Math.max(Math.abs(px), Math.abs(pz)) - bound;
      if (out < 1.2 || out > field.edgeDist(px, pz) - 1.2 || ctx.riverDist(px, pz) < 1.2 || !rngF.chance(0.7)) continue;
      const py = field.heightAt(px, pz) - 0.04;
      if (rngF.chance(0.06))
        grid.add(rngF.pick(kit.flowers), ae(px, py, pz, rngF.range(0, 6.28), rngF.range(1.6, 2.4)), { tint: rngF.pick(flowerTints), shadow: false, maskedTint: true, rank: gs(px, pz, 0.5, 0.25) });
      else if (rngF.chance(0.55))
        grid.add(rngF.pick(kit.tufts), ae(px, py, pz, rngF.range(0, 6.28), rngF.range(1.5, 2.6)), { shadow: false, tint: [0.8, 0.95, 0.75], rank: gs(px, pz, 0.4, 0.3) });
    }
}

// wr re-import for corner boulders.
import { wr as wr0 } from "./water";

export type { Grid, KitLike };
