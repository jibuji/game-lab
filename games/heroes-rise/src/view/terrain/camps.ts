// Camp builder _F (41920): per-camp themed dressing, with cliff rim picking
// vF (41984) / dd (41996), camp colors bF (42602) and decal seeds SF (42584).
import { Ke, Pt, yt, Ht, nn, xf, Bf } from "../util";
import { ae, vr, type BuilderGrid, type Rgb } from "./builder";
import { frostBranch, frostShrub, charStump, vent, log, lampFlower, starArc, meteor, rune } from "./scenery";
import { Yt } from "../palette";
import { Cx, Fn, type qz, type PropsSinkLite, type CliffResult } from "./terrainMap";
import type { QN, KitLike } from "./scatter";

const Zs = 6.283185307179586;
const x1 = Yt.env;

const bF: Record<string, Rgb> = {
  1: yt(10477823),
  2: yt(16747068),
  3: yt(13166736),
  4: yt(x1.amber),
  5: yt(11832575),
  6: yt(16767104),
};

// vF (41984): cliff rim points around a camp center.
function vF(cliffs: CliffResult[], x: number, z: number, reach: number): { rp: CliffResult["rim"][number]; cliff: CliffResult; dist: number }[] {
  const out: { rp: CliffResult["rim"][number]; cliff: CliffResult; dist: number }[] = [];
  for (const cliff of cliffs)
    for (const rp of cliff.rim) {
      const dx = x - rp.x;
      const dz = z - rp.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach || dist < 0.5) continue;
      if ((dx / dist) * rp.ox + (dz / dist) * rp.oz < 0.35) continue;
      out.push({ rp, cliff, dist });
    }
  return out.sort((a, b) => a.dist - b.dist);
}

// dd (41996): pick spaced rim points.
function dd(list: ReturnType<typeof vF>, count: number, spacing: number, rng: Ke): ReturnType<typeof vF> {
  const picked: ReturnType<typeof vF> = [];
  for (const item of list) {
    if (picked.length >= count) break;
    if (picked.some((p) => Math.hypot(p.rp.x - item.rp.x, p.rp.z - item.rp.z) < spacing)) continue;
    if (rng.chance(0.25)) continue;
    picked.push(item);
  }
  return picked;
}

interface Grid extends BuilderGrid {}
interface Kit extends KitLike {
  ruinStones: unknown[];
  mushrooms: unknown[];
  crystals: unknown[];
  bigCrystals: unknown[];
  lanterns: unknown[];
  ferns: unknown[];
  tufts: unknown[];
  rocks: unknown[];
}

const tl = {
  warm: yt(16771519),
  cold: yt(13954293),
  steam: yt(16773590),
  violet: yt(Yt.env.violet),
};

type Motes = { x: number; y: number; z: number; radius: number; color: Rgb; count: number; mode: number; range: number; size: number }[];
type Fogs = { kind: string; x: number; y: number; z: number; width: number; color: Rgb; alpha: number; length?: number }[];

// _F (41920): camp dressing.
export function _F(
  grid: Grid,
  kit: Kit,
  ctx: qz,
  cliffs: CliffResult[],
  props: PropsSinkLite,
  claims: QN,
  motes: Motes,
  fogs: Fogs,
): void {
  const campKit: Record<string, unknown | unknown[]> = {
    frostBranch: [frostBranch(401), frostBranch(409)],
    frostShrub: frostShrub(419),
    charStump: [charStump(421), charStump(431)],
    vent: vent(433),
    log: log(439),
    lampFlower: [lampFlower(443), lampFlower(449)],
    starArc: [starArc(457), starArc(461)],
    meteor: [meteor(463), meteor(467)],
    rune: [rune(479), rune(487)],
  };
  const bakedRims = new Map<number, unknown>();
  const bakedList: unknown[] = [];
  const rimAt = (item: ReturnType<typeof vF>[number], inset: number): [number, number, number] => {
    const d = item.rp.inset + inset;
    return [item.rp.x - item.rp.ox * d, item.cliff.topY(d) - 0.03, item.rp.z - item.rp.oz * d];
  };
  for (const camp of ctx.map.camps) {
    const kind = Cx[camp.monsterType];
    const rng = new Ke(4400 + camp.id * 7);
    const radius = Bf(camp.monsterType);
    const cx = camp.pos.x;
    const cz = camp.pos.y;
    const tint = bF[kind];
    const epic = kind >= 5;
    const rims = vF(cliffs, cx, cz, radius + (epic ? 9 : 7));
    claims.reserve(cx, cz);
    const ringCount = Math.round(radius * (kind === 1 ? 1.4 : 3.2));
    for (let i = 0; i < ringCount; i++) {
      if (kind !== 1 && rng.chance(0.4)) continue;
      const a =
        kind === 1
          ? Math.PI * (0.15 + (0.7 * i) / Math.max(1, ringCount - 1)) + Math.PI
          : (i / ringCount) * Zs + rng.range(-0.08, 0.08);
      const dist = radius + rng.range(-0.1, 0.25);
      const px = cx + Math.cos(a) * dist;
      const pz = cz + Math.sin(a) * dist;
      if (ctx.solidDist(px, pz) < 0.25 || ctx.laneDist(px, pz) < 0.6) continue;
      const py = ctx.heightAt(px, pz);
      if (kind === 1) {
        grid.add(rng.pick(campKit.rune as unknown[]), ae(px, py - 0.03, pz, vr(cx - px, cz - pz) - Math.PI / 2, rng.range(0.95, 1.15)), { shadow: false, tint: Pt(tint, [1, 1, 1], 0.2), maskedTint: true, glow: 1 });
      } else {
        const s = rng.range(0.8, 1.2) * (epic ? 1.15 : 1);
        grid.add(rng.pick(kit.ruinStones), ae(px, py - 0.05, pz, -a + Math.PI / 2 + rng.range(-0.25, 0.25), s, s * (epic ? 1.1 : 1), rng.range(-0.12, 0.12), rng.range(-0.12, 0.12)), { shadow: false, tint: kind === 2 ? [0.42, 0.36, 0.36] : epic ? [0.78, 0.82, 0.98] : [0.95, 0.95, 0.9] });
        if (epic && rng.chance(0.25)) props.ripples.push({ x: px, z: pz, r: 0.8 });
      }
    }
    switch (kind) {
      case 1: {
        for (const item of dd(rims, 4, 2.6, rng)) {
          const [px, py, pz] = rimAt(item, rng.range(0.5, 1.1));
          const roll = rng.next();
          if (roll < 0.45) {
            const big = rng.chance(0.4);
            const tintIce = Pt(yt(x1.frost), [0.9, 0.97, 1], rng.range(0.1, 0.5));
            grid.add(rng.pick(big ? kit.bigCrystals : kit.crystals), ae(px, py, pz, rng.range(0, Zs), rng.range(0.7, 1)), { tint: tintIce, glow: 0.85 });
            claims.reserve(px, pz);
            props.glows.push({ x: px, z: pz, y: py + 0.05, r: big ? 2.6 : 1.8, color: tintIce });
            props.aoBlobs.push({ x: px, y: py + 0.06, z: pz, r: big ? 1.3 : 0.9, strength: 0.25 });
          } else if (roll < 0.75) {
            grid.add(rng.pick(campKit.frostBranch as unknown[]), ae(px, py, pz, rng.range(0, Zs), rng.range(0.9, 1.15)), { glow: 1 });
            props.aoBlobs.push({ x: px, y: py + 0.06, z: pz, r: 0.8, strength: 0.3 });
          } else grid.add(campKit.frostShrub, ae(px, py, pz, rng.range(0, Zs), rng.range(0.9, 1.3)));
        }
        fogs.push({ kind: "fog", x: cx, y: 0.35, z: cz, width: 10, color: tl.cold, alpha: 0.11 });
        motes.push({ x: cx, y: 0.15, z: cz, radius: radius * 0.95, color: Ht(tint, 1.05), count: 14, mode: 1, range: 2, size: 0.7 });
        break;
      }
      case 2: {
        for (const item of dd(rims, 3, 2.8, rng)) {
          const [px, py, pz] = rimAt(item, rng.range(0.5, 1));
          grid.add(rng.pick(campKit.charStump as unknown[]), ae(px, py, pz, rng.range(0, Zs), rng.range(0.9, 1.2)), { glow: 1 });
          props.aoBlobs.push({ x: px, y: py + 0.06, z: pz, r: 0.9, strength: 0.34 });
        }
        for (let i = 0; i < 3; i++) {
          const a = rng.range(0, Zs);
          const dist = radius * rng.range(0.82, 1);
          const px = cx + Math.cos(a) * dist;
          const pz = cz + Math.sin(a) * dist;
          if (ctx.solidDist(px, pz) < 0.5 || ctx.laneDist(px, pz) < 0.8) continue;
          grid.add(campKit.vent, ae(px, 0, pz, rng.range(0, Zs), rng.range(0.8, 1)), { shadow: false, glow: 1 });
          props.glows.push({ x: px, z: pz, y: 0.03, r: 1.2, color: tint });
          motes.push({ x: px, y: 0.2, z: pz, radius: 0.25, color: tint, count: 3, mode: 1, range: 2.2, size: 0.7 });
        }
        motes.push({ x: cx, y: 0.1, z: cz, radius: radius * 0.9, color: Ht(tint, 1.1), count: 12, mode: 1, range: 2.6, size: 0.7 });
        break;
      }
      case 3: {
        const first = rims[0];
        if (first) {
          const key = Math.round(first.rp.y * 10) / 10;
          let roots = bakedRims.get(key);
          if (!roots) {
            roots = nestRoots(491 + key * 10, first.rp.y);
            bakedRims.set(key, roots);
            bakedList.push(roots);
          }
          grid.add(roots, ae(first.rp.x - first.rp.ox * (first.rp.inset - 0.12), 0, first.rp.z - first.rp.oz * (first.rp.inset - 0.12), vr(first.rp.ox, first.rp.oz), 1));
          const other = rims.find((c) => Math.hypot(c.rp.x - first.rp.x, c.rp.z - first.rp.z) > 2.5) ?? first;
          const [px, py, pz] = rimAt(other, 1);
          grid.add(campKit.log, ae(px, py, pz, vr(other.rp.ox, other.rp.oz) + Math.PI / 2 + rng.range(-0.3, 0.3), 0.95));
          props.aoBlobs.push({ x: px, y: py + 0.06, z: pz, r: 1.3, strength: 0.36 });
        }
        for (let i = 0; i < 4; i++) {
          const a = rng.range(0, Zs);
          const dist = radius * rng.range(0.85, 1.05);
          const px = cx + Math.cos(a) * dist;
          const pz = cz + Math.sin(a) * dist;
          if (ctx.solidDist(px, pz) < 0.3 || ctx.laneDist(px, pz) < 0.6) continue;
          grid.add(rng.pick(kit.mushrooms), ae(px, 0, pz, rng.range(0, Zs), rng.range(0.8, 1.2)), { shadow: false, tint: rng.pick([yt(14182458), yt(14725232)]), maskedTint: true, glow: 0 });
        }
        motes.push({ x: cx, y: 0.2, z: cz, radius: radius * 0.9, color: Ht(tint, 0.9), count: 6, mode: 0, range: 1.2, size: 0.6 });
        break;
      }
      case 4: {
        for (const item of dd(rims, 4, 1.7, rng)) {
          const [px, py, pz] = rimAt(item, rng.range(0.1, 0.35));
          const tintPetal = Pt(yt(x1.petalPink), yt(x1.petalWhite), rng.next());
          grid.add(rng.pick(campKit.lampFlower as unknown[]), ae(px, py, pz, vr(item.rp.ox, item.rp.oz) + rng.range(-0.4, 0.4), rng.range(0.9, 1.25)), { tint: tintPetal, maskedTint: true, glow: 1 });
          claims.reserve(px, pz);
          props.glows.push({ x: px, z: pz, y: py + 0.05, r: 1.4, color: tint });
          motes.push({ x: px, y: py + 0.8, z: pz, radius: 0.5, color: tint, count: 2, mode: 0, range: 0.7, size: 0.6 });
        }
        motes.push({ x: cx, y: 0.5, z: cz, radius: radius, color: Ht(tint, 0.9), count: 7, mode: 0, range: 1.4, size: 0.6 });
        break;
      }
      case 5: {
        for (const item of dd(rims, 4, 4.2, rng)) {
          const [px, py, pz] = rimAt(item, rng.range(0.7, 1.2));
          grid.add(rng.pick(campKit.starArc as unknown[]), ae(px, py, pz, vr(item.rp.ox, item.rp.oz) + rng.range(-0.4, 0.4), rng.range(0.85, 1.1)), { glow: 1 });
          props.aoBlobs.push({ x: px, y: py + 0.06, z: pz, r: 0.9, strength: 0.32 });
        }
        fogs.push({ kind: "fog", x: cx, y: Fn + 0.35, z: cz, width: 12, color: Pt(tl.cold, tl.violet, 0.3), alpha: 0.11 });
        fogs.push({ kind: "beam", x: cx - 1.5, y: Fn, z: cz + 1, width: 3.6, length: 11, color: Pt(tl.warm, tl.violet, 0.35), alpha: 0.06 });
        motes.push({ x: cx, y: Fn + 0.05, z: cz, radius: radius * 0.95, color: Ht(tint, 1.1), count: 20, mode: 1, range: 2.4, size: 0.9 });
        break;
      }
      default: {
        for (const item of dd(rims, 4, 3.6, rng)) {
          const [px, py, pz] = rimAt(item, rng.range(0.6, 1.2));
          grid.add(rng.pick(campKit.meteor as unknown[]), ae(px, py - 0.22, pz, rng.range(0, Zs), rng.range(0.9, 1.3), undefined, rng.range(-0.2, 0.2), rng.range(-0.2, 0.2)), { glow: 1 });
          claims.reserve(px, pz);
          props.glows.push({ x: px, z: pz, y: py + 0.05, r: 1.5, color: tint });
          props.aoBlobs.push({ x: px, y: py + 0.06, z: pz, r: 1.1, strength: 0.34 });
        }
        fogs.push({ kind: "fog", x: cx, y: Fn + 0.3, z: cz, width: 11, color: tl.steam, alpha: 0.09 });
        fogs.push({ kind: "beam", x: cx + 1.2, y: Fn, z: cz - 0.8, width: 3.8, length: 12, color: tl.warm, alpha: 0.075 });
        motes.push({ x: cx, y: Fn + 0.05, z: cz, radius: radius * 0.9, color: Ht(tint, 1.1), count: 20, mode: 1, range: 3, size: 0.85 });
      }
    }
  }
  for (const v of Object.values(campKit)) if (Array.isArray(v)) v.forEach((g) => (g as { dispose(): void }).dispose()); else (v as { dispose(): void }).dispose();
  bakedList.forEach((g) => (g as { dispose(): void }).dispose());
  void xf;
  void nn;
}

// Mossback nest roots builder (xF at 41986, built per rim height).
function nestRoots(seed: number, height: number): unknown {
  // Imported lazily from scenery to keep this file's top clean.
  return nestRootsImpl(seed, height);
}

import { xF as nestRootsImpl } from "./scenery";
