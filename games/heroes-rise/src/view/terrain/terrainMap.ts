// Terrain context qz (37594): distance fields + heightAt over the sim map, and
// the splat bake Kz (37852) with the static shadow mask Xz (37747).
import type { Vector3 } from "three";
import { DataTexture, ClampToEdgeWrapping, LinearFilter, NoColorSpace, RGBAFormat, UnsignedByteType } from "three";
import { Ah, Er, o2, p8, yo, $1, Bf, type PolyBB, type Vec2 } from "../util";
export { Bf };

export const Fn = -0.13; // water level
const Wz = 0.52;
export const mn = 64; // splat field spans +-64 m
export const H1 = { lane: 6, river: 6, solid: 4, base: 6, bush: 3, camp: 6, pad: 6 };
export const Rx = 3.3; // tower pad radius
export const Sm = 6.6; // core pad radius
export const Cx: Record<string, number> = {
  frost_golem: 1,
  ember_golem: 2,
  mossback: 3,
  glimwing: 4,
  abyss_drake: 5,
  star_colossus: 6,
};
export const f3 = 14;
export const jz = 2.6;

export interface TerrainMapDef {
  bound: number;
  half: number;
  lanes: Record<"top" | "mid" | "bot", Vec2[]>;
  laneWidth: number;
  bases: {
    team: number;
    core: Vec2;
    fountain: Vec2;
    fountainRadius: number;
    spawns: Vec2[];
    minionSpawn: Record<string, Vec2>;
    area: Vec2[];
  }[];
  towers: { team: number; lane: string; tier: number; pos: Vec2 }[];
  walls: Vec2[][];
  bushes: Vec2[][];
  camps: {
    id: number;
    side: number;
    monsterType: string;
    pos: Vec2;
    spawns: Vec2[];
    firstSpawn: number;
    respawn: number;
  }[];
  river: Vec2[];
  riverWidth: number;
}

export class qz {
  map: TerrainMapDef;
  walls: PolyBB[];
  bushes: PolyBB[];
  bases: PolyBB[];
  riverLine: Vec2[];
  laneSegs: [Vec2, Vec2][] = [];
  pads: { pos: Vec2; r: number }[] = [];
  tmp = { x: 0, y: 0 };

  constructor(map: TerrainMapDef) {
    this.map = map;
    this.walls = map.walls.map(o2);
    this.bushes = map.bushes.map(o2);
    this.bases = map.bases.map((b) => o2(b.area));
    for (const lane of Object.values(map.lanes))
      for (let i = 1; i < lane.length; i++) this.laneSegs.push([lane[i - 1], lane[i]]);
    const river = map.river;
    const first = river[0];
    const second = river[1];
    const last = river[river.length - 1];
    const prevLast = river[river.length - 2];
    const extend = (from: Vec2, toward: Vec2, dist: number): Vec2 => {
      const dx = from.x - toward.x;
      const dy = from.y - toward.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: from.x + (dx / len) * dist, y: from.y + (dy / len) * dist };
    };
    this.riverLine = [extend(first, second, 40), ...river, extend(last, prevLast, 40)];
    for (const t of map.towers) this.pads.push({ pos: t.pos, r: Rx });
    for (const b of map.bases) this.pads.push({ pos: b.core, r: Sm });
  }

  pt(x: number, y: number): Vec2 {
    this.tmp.x = x;
    this.tmp.y = y;
    return this.tmp;
  }

  laneDist(x: number, y: number): number {
    const p = this.pt(x, y);
    let best = Infinity;
    for (const seg of this.laneSegs) best = Math.min(best, Ah(p, seg[0], seg[1]));
    return best - this.map.laneWidth / 2;
  }

  riverDist(x: number, y: number): number {
    const p = this.pt(x, y);
    let best = Infinity;
    const line = this.riverLine;
    for (let i = 1; i < line.length; i++)
      best = Math.min(best, Ah(p, line[i - 1], line[i]));
    return best - this.map.riverWidth / 2;
  }

  wallDist(x: number, y: number, limit = 8): number {
    const p = this.pt(x, y);
    let best = limit;
    for (const w of this.walls) {
      if (x < w.minX - best || x > w.maxX + best || y < w.minY - best || y > w.maxY + best) continue;
      best = Math.min(best, Er(p, w.poly));
    }
    return best;
  }

  boundDist(x: number, y: number): number {
    return this.map.bound - Math.max(Math.abs(x), Math.abs(y));
  }

  solidDist(x: number, y: number, limit = 8): number {
    return Math.min(this.wallDist(x, y, limit), this.boundDist(x, y));
  }

  baseDist(x: number, y: number, limit = 8): number {
    const p = this.pt(x, y);
    let best = limit;
    for (const b of this.bases) {
      if (x < b.minX - best || x > b.maxX + best || y < b.minY - best || y > b.maxY + best) continue;
      best = Math.min(best, Er(p, b.poly));
    }
    return best;
  }

  bushDist(x: number, y: number, limit = 4): number {
    const p = this.pt(x, y);
    let best = limit;
    for (const b of this.bushes) {
      if (x < b.minX - best || x > b.maxX + best || y < b.minY - best || y > b.maxY + best) continue;
      best = Math.min(best, Er(p, b.poly));
    }
    return best;
  }

  campDist(x: number, y: number): number {
    let best = Infinity;
    for (const camp of this.map.camps)
      best = Math.min(best, Math.hypot(x - camp.pos.x, y - camp.pos.y) - Bf(camp.monsterType));
    return best;
  }

  padDist(x: number, y: number): number {
    let best = Infinity;
    for (const pad of this.pads)
      best = Math.min(best, Math.hypot(x - pad.pos.x, y - pad.pos.y) - pad.r);
    return best;
  }

  fountainDist(x: number, y: number): number {
    let best = Infinity;
    for (const b of this.map.bases)
      best = Math.min(best, Math.hypot(x - b.fountain.x, y - b.fountain.y) - b.fountainRadius);
    return best;
  }

  heightAt(x: number, y: number): number {
    const river = this.riverDist(x, y);
    if (river > 0.4) return 0;
    const laneT = $1(1, -1.5, this.laneDist(x, y));
    return -(Wz * (1 - 0.42 * laneT)) * $1(0.4, -1.9, river);
  }

  inWater(x: number, y: number): boolean {
    return this.heightAt(x, y) < Fn && this.boundDist(x, y) > -1;
  }

  clutterOk(x: number, y: number, laneMin = 0.3): boolean {
    return !(
      this.solidDist(x, y) < 0.15 ||
      this.laneDist(x, y) < laneMin ||
      this.riverDist(x, y) < 0.8 ||
      this.baseDist(x, y) < 0.6 ||
      this.padDist(x, y) < 0.5
    );
  }
}

// --- splat bake --------------------------------------------------------------
// o_ (37690): stamp the min distance-to-segment field in a bounded box.
function stampSeg(
  field: Float32Array,
  size: number,
  a: Vec2,
  b: Vec2,
  pad: number,
): void {
  const scale = size / (mn * 2);
  const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - pad + mn) * scale));
  const x1 = Math.min(size - 1, Math.ceil((Math.max(a.x, b.x) + pad + mn) * scale));
  const y0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - pad + mn) * scale));
  const y1 = Math.min(size - 1, Math.ceil((Math.max(a.y, b.y) + pad + mn) * scale));
  const p = { x: 0, y: 0 };
  for (let gy = y0; gy <= y1; gy++) {
    p.y = (gy + 0.5) / scale - mn;
    for (let gx = x0; gx <= x1; gx++) {
      p.x = (gx + 0.5) / scale - mn;
      const d = Ah(p, a, b);
      const i = gy * size + gx;
      if (d < field[i]) field[i] = d;
    }
  }
}

// r2 (37706): stamp signed polygon distance.
function stampPoly(field: Float32Array, size: number, bb: PolyBB, pad: number): void {
  const scale = size / (mn * 2);
  const x0 = Math.max(0, Math.floor((bb.minX - pad + mn) * scale));
  const x1 = Math.min(size - 1, Math.ceil((bb.maxX + pad + mn) * scale));
  const y0 = Math.max(0, Math.floor((bb.minY - pad + mn) * scale));
  const y1 = Math.min(size - 1, Math.ceil((bb.maxY + pad + mn) * scale));
  const p = { x: 0, y: 0 };
  for (let gy = y0; gy <= y1; gy++) {
    p.y = (gy + 0.5) / scale - mn;
    for (let gx = x0; gx <= x1; gx++) {
      p.x = (gx + 0.5) / scale - mn;
      const d = Er(p, bb.poly);
      const i = gy * size + gx;
      if (d < field[i]) field[i] = d;
    }
  }
}

// l2 (37720): stamp distance-to-circle.
function stampCircle(
  field: Float32Array,
  size: number,
  center: Vec2,
  radius: number,
  pad: number,
): void {
  const scale = size / (mn * 2);
  const x0 = Math.max(0, Math.floor((center.x - radius - pad + mn) * scale));
  const x1 = Math.min(size - 1, Math.ceil((center.x + radius + pad + mn) * scale));
  const y0 = Math.max(0, Math.floor((center.y - radius - pad + mn) * scale));
  const y1 = Math.min(size - 1, Math.ceil((center.y + radius + pad + mn) * scale));
  for (let gy = y0; gy <= y1; gy++) {
    const py = (gy + 0.5) / scale - mn;
    for (let gx = x0; gx <= x1; gx++) {
      const px = (gx + 0.5) / scale - mn;
      const d = Math.hypot(px - center.x, py - center.y) - radius;
      const i = gy * size + gx;
      if (d < field[i]) field[i] = d;
    }
  }
}

function sunBasis(dir: Vector3): { hx: number; hz: number; cot: number } {
  const len = Math.hypot(dir.x, dir.z) || 1;
  return { hx: dir.x / len, hz: dir.z / len, cot: len / Math.max(0.05, dir.y) };
}

// Xz (37747): static shadow mask baked into splat b.b — samples the solid
// distance field along the sun ray to find what a cliff would occlude.
function shadowMask(
  solid: Float32Array,
  size: number,
  bound: number,
  sun: Vector3,
): Float32Array {
  const { hx, hz, cot } = sunBasis(sun);
  const reach = jz * cot;
  const scale = size / (mn * 2);
  const mask = new Float32Array(size * size).fill(1);
  const steps = 7;
  for (let gy = 0; gy < size; gy++) {
    const py = (gy + 0.5) / scale - mn;
    for (let gx = 0; gx < size; gx++) {
      const px = (gx + 0.5) / scale - mn;
      const idx = gy * size + gx;
      const d = solid[idx];
      const distToBound = bound - Math.max(Math.abs(px), Math.abs(py));
      if (d <= 0 || distToBound < -1 || (d > reach + 0.6 && distToBound > reach + 0.6)) continue;
      let shadow = 0;
      for (let step = 1; step <= steps; step++) {
        const dist = (reach * step) / steps;
        const sx = px + hx * dist;
        const sy = py + hz * dist;
        let k = 0;
        if (Math.max(Math.abs(sx), Math.abs(sy)) > bound + 0.25) {
          if (sy < bound - 9) k = 1;
        } else {
          const tx = Math.min(size - 1, Math.max(0, Math.floor((sx + mn) * scale)));
          const ty = Math.min(size - 1, Math.max(0, Math.floor((sy + mn) * scale)));
          k = Math.min(1, Math.max(0, (-solid[ty * size + tx] - 0.05) / 0.3));
        }
        k *= 1 - 0.55 * $1(0.55, 1, step / steps);
        if (k > shadow) shadow = k;
      }
      mask[idx] = 1 - shadow;
    }
  }
  // Box blur twice (in-place as in the original).
  const tmp = new Float32Array(size * size);
  for (let pass = 0; pass < 2; pass++) {
    for (let gy = 0; gy < size; gy++)
      for (let gx = 0; gx < size; gx++) {
        const xl = Math.max(0, gx - 1);
        const xr = Math.min(size - 1, gx + 1);
        tmp[gy * size + gx] =
          (mask[gy * size + xl] + mask[gy * size + gx] + mask[gy * size + xr]) / 3;
      }
    for (let gy = 0; gy < size; gy++) {
      const yu = Math.max(0, gy - 1);
      const yd = Math.min(size - 1, gy + 1);
      for (let gx = 0; gx < size; gx++)
        mask[gy * size + gx] = (tmp[yu * size + gx] + tmp[gy * size + gx] + tmp[yd * size + gx]) / 3;
    }
  }
  return mask;
}

export function Yz(
  splatB: { image: { data: Uint8ClampedArray; width: number }; needsUpdate: boolean },
  casters: { x: number; z: number; height: number; radius: number; strength: number }[],
  sun: Vector3,
): void {
  const img = splatB.image;
  const data = img.data;
  const size = img.width;
  const { hx, hz, cot } = sunBasis(sun);
  const scale = size / (mn * 2);
  for (const c of casters) {
    const cx = c.x - hx * c.height * cot;
    const cy = c.z - hz * c.height * cot;
    const r = c.radius;
    const x0 = Math.max(0, Math.floor((cx - r + mn) * scale));
    const x1 = Math.min(size - 1, Math.ceil((cx + r + mn) * scale));
    const y0 = Math.max(0, Math.floor((cy - r + mn) * scale));
    const y1 = Math.min(size - 1, Math.ceil((cy + r + mn) * scale));
    for (let gy = y0; gy <= y1; gy++) {
      const py = (gy + 0.5) / scale - mn;
      for (let gx = x0; gx <= x1; gx++) {
        const px = (gx + 0.5) / scale - mn;
        const t = Math.hypot(px - cx, py - cy) / r;
        if (t >= 1) continue;
        const s = 1 - c.strength * (1 - $1(0.55, 1, t));
        const idx = (gy * size + gx) * 4 + 2;
        data[idx] = Math.min(data[idx], Math.round(255 * s));
      }
    }
  }
  splatB.needsUpdate = true;
}

export interface SplatPair {
  a: DataTexture;
  b: DataTexture;
}

// Kz (37852): bake the 7 distance fields into two RGBA textures.
export function Kz(ctx: qz, size: number, sun: Vector3): SplatPair {
  const n = size * size;
  const lim = H1;
  const map = ctx.map;
  const halfLane = map.laneWidth / 2;
  const halfRiver = map.riverWidth / 2;
  const lane = new Float32Array(n).fill(halfLane + lim.lane);
  const river = new Float32Array(n).fill(halfRiver + lim.river);
  const solid = new Float32Array(n).fill(lim.solid);
  const base = new Float32Array(n).fill(lim.base);
  const bush = new Float32Array(n).fill(lim.bush);
  const camp = new Float32Array(n).fill(lim.camp);
  const pad = new Float32Array(n).fill(lim.pad);
  for (const lanePoly of Object.values(map.lanes))
    for (let i = 1; i < lanePoly.length; i++)
      stampSeg(lane, size, lanePoly[i - 1], lanePoly[i], halfLane + lim.lane);
  const line = ctx.riverLine;
  for (let i = 1; i < line.length; i++)
    stampSeg(river, size, line[i - 1], line[i], halfRiver + lim.river);
  for (const w of ctx.walls) stampPoly(solid, size, w, lim.solid);
  for (const b of ctx.bases) stampPoly(base, size, b, lim.base);
  for (const b of ctx.bushes) stampPoly(bush, size, b, lim.bush);
  for (const c of map.camps) stampCircle(camp, size, c.pos, Bf(c.monsterType), lim.camp);
  for (const t of map.towers) stampCircle(pad, size, t.pos, Rx, lim.pad);
  for (const b of map.bases) stampCircle(pad, size, b.core, Sm, lim.pad);
  const shadow = shadowMask(solid, size, map.bound, sun);
  const rgbaA = new Uint8Array(n * 4);
  const rgbaB = new Uint8Array(n * 4);
  const encode = (v: number, range: number): number =>
    Math.min(255, Math.max(0, Math.round((v / range) * 127.5 + 127.5)));
  const step = (mn * 2) / size;
  for (let gy = 0; gy < size; gy++) {
    const py = (gy + 0.5) * step - mn;
    for (let gx = 0; gx < size; gx++) {
      const px = (gx + 0.5) * step - mn;
      const i = gy * size + gx;
      const o = i * 4;
      rgbaA[o] = encode(lane[i] - halfLane, lim.lane);
      rgbaA[o + 1] = encode(river[i] - halfRiver, lim.river);
      rgbaA[o + 2] = encode(Math.min(solid[i], map.bound - Math.max(Math.abs(px), Math.abs(py))), lim.solid);
      rgbaA[o + 3] = encode(base[i], lim.base);
      rgbaB[o] = encode(bush[i], lim.bush);
      rgbaB[o + 1] = encode(camp[i], lim.camp);
      rgbaB[o + 2] = Math.round(shadow[i] * 255);
      rgbaB[o + 3] = encode(pad[i], lim.pad);
    }
  }
  const make = (bytes: Uint8Array): DataTexture => {
    const tex = new DataTexture(bytes, size, size, RGBAFormat, UnsignedByteType);
    tex.wrapS = tex.wrapT = ClampToEdgeWrapping;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  return { a: make(rgbaA), b: make(rgbaB) };
}

export { p8, yo };

// Props sink shared by scatter/bases/camps/props builders.
export interface CliffResult {
  poly: Vec2[];
  kind: string;
  height: number;
  inradius: number;
  topY: (d: number) => number;
  rim: { x: number; z: number; ox: number; oz: number; y: number; inset: number; bare: boolean }[];
  niches: { x: number; y: number; z: number; ox: number; oz: number }[];
}

export interface PropsSinkLite {
  glows: { x: number; z: number; y: number; r: number; color: [number, number, number] }[];
  aoBlobs: { x: number; y: number; z: number; r: number; strength: number }[];
  casters: { x: number; z: number; height: number; radius: number; strength: number }[];
  ripples: { x: number; z: number; r: number }[];
}
