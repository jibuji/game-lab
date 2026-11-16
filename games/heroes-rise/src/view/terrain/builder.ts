// Vertex-builder kit: Be (37944) with rank runs, c_ (38106) spatial cell grid,
// polygon extrusion helpers Px/Jz/y8 (38152-38195), the icosphere cache v8
// (38564) and primitive sculptors Ts/gn/Xo/Ho/Dx (38603-38930).
import {
  BufferGeometry,
  Euler,
  Float32BufferAttribute,
  Matrix3,
  Matrix4,
  Mesh,
  Quaternion,
  Uint16BufferAttribute,
  Uint32BufferAttribute,
  Uint8BufferAttribute,
  Vector3,
} from "three";
import { Ke, g8, Mn, Pt, nn, Qz, type Vec2, type Rgb } from "../util";
export type { Rgb };

export const Dn = Math.PI * 2;
// Rank buckets (37935): -1 hidden, 0 main, 1 secondary, 2 far, 3 optional.
export const Lx = -1;
export const Ir = 0;
export const li = 1;
export const x8 = 2;
export const Ix = 3;
export const l_ = 5;


export class Be {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  fx: number[] = [];
  indices: number[] = [];
  rankRuns: number[] = [];
  rank = Ir;

  setRank(rank: number): void {
    if (rank === this.rank) return;
    this.rank = rank;
    this.rankRuns.push(this.indices.length, rank);
  }

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  get triangleCount(): number {
    return this.indices.length / 3;
  }

  vertex(
    x: number,
    y: number,
    z: number,
    color: number[],
    nx = 0,
    ny = 1,
    nz = 0,
    sway = 0,
    glow = 0,
    tex = 0,
    ao = 1,
  ): number {
    const i = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.colors.push(color[0], color[1], color[2]);
    this.fx.push(sway, glow, tex, ao);
    return i;
  }

  tri(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  // append (37997): merge a built geometry under a matrix.
  append(
    geo: BufferGeometry,
    matrix: Matrix4,
    tint: number[] | null,
    glowMul = 1,
    swayMul = 1,
    maskedTint = false,
  ): void {
    const pos = geo.attributes.position as { count: number; getX: (i: number) => number; getY: (i: number) => number; getZ: (i: number) => number };
    const nor = geo.attributes.normal as (typeof pos) | undefined;
    const col = geo.attributes.color as (typeof pos) | undefined;
    const fxa = geo.attributes.aFx as (typeof pos & { getW: (i: number) => number }) | undefined;
    const base = this.positions.length / 3;
    const nmat = new Matrix3().getNormalMatrix(matrix);
    const v = new Vector3();
    const n = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(matrix);
      this.positions.push(v.x, v.y, v.z);
      if (nor) n.set(nor.getX(i), nor.getY(i), nor.getZ(i)).applyMatrix3(nmat).normalize();
      else n.set(0, 1, 0);
      this.normals.push(n.x, n.y, n.z);
      const r = col ? col.getX(i) : 1;
      const g = col ? col.getY(i) : 1;
      const b = col ? col.getZ(i) : 1;
      const mask = maskedTint ? (fxa ? fxa.getZ(i) : 0) : 1;
      if (tint && mask > 0)
        this.colors.push(r * (1 + (tint[0] - 1) * mask), g * (1 + (tint[1] - 1) * mask), b * (1 + (tint[2] - 1) * mask));
      else this.colors.push(r, g, b);
      if (fxa)
        this.fx.push(fxa.getX(i) * swayMul, fxa.getY(i) * glowMul, 0, fxa.getW(i));
      else this.fx.push(0, 0, 0, 1);
    }
    const index = geo.index;
    if (index)
      for (let i = 0; i < index.count; i++) this.indices.push(base + index.getX(i));
    else for (let i = 0; i < pos.count; i++) this.indices.push(base + i);
  }

  // computeNormals (38023): smooth or angle-split normals.
  computeNormals(angleDeg = 180): void {
    const pos = this.positions;
    const idx = this.indices;
    const triCount = idx.length / 3;
    const faceN = new Float32Array(triCount * 3);
    const faceDir = new Float32Array(triCount * 3);
    for (let t = 0; t < triCount; t++) {
      const a = idx[t * 3] * 3;
      const b = idx[t * 3 + 1] * 3;
      const c = idx[t * 3 + 2] * 3;
      const abx = pos[b] - pos[a];
      const aby = pos[b + 1] - pos[a + 1];
      const abz = pos[b + 2] - pos[a + 2];
      const acx = pos[c] - pos[a];
      const acy = pos[c + 1] - pos[a + 1];
      const acz = pos[c + 2] - pos[a + 2];
      let x = aby * acz - abz * acy;
      let y = abz * acx - abx * acz;
      let z = abx * acy - aby * acx;
      const len = Math.hypot(x, y, z) || 1;
      faceN[t * 3] = x;
      faceN[t * 3 + 1] = y;
      faceN[t * 3 + 2] = z;
      faceDir[t * 3] = x / len;
      faceDir[t * 3 + 1] = y / len;
      faceDir[t * 3 + 2] = z / len;
    }
    const nor = this.normals;
    if (angleDeg >= 180) {
      nor.fill(0);
      for (let t = 0; t < triCount; t++)
        for (let k = 0; k < 3; k++) {
          const i = idx[t * 3 + k] * 3;
          nor[i] += faceN[t * 3];
          nor[i + 1] += faceN[t * 3 + 1];
          nor[i + 2] += faceN[t * 3 + 2];
        }
      for (let i = 0; i < nor.length; i += 3) {
        const len = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
        nor[i] /= len;
        nor[i + 1] /= len;
        nor[i + 2] /= len;
      }
      return;
    }
    // Angle-split: duplicate vertices across crease boundaries.
    const vertCount = pos.length / 3;
    const vertGroup = new Uint32Array(vertCount);
    const groups = new Map<string, number>();
    let groupCount = 0;
    for (let i = 0; i < vertCount; i++) {
      const key = `${Math.round(pos[i * 3] * 500)},${Math.round(pos[i * 3 + 1] * 500)},${Math.round(pos[i * 3 + 2] * 500)}`;
      let g = groups.get(key);
      if (g === undefined) {
        g = groupCount++;
        groups.set(key, g);
      }
      vertGroup[i] = g;
    }
    const groupStart = new Uint32Array(groupCount + 1);
    for (let i = 0; i < idx.length; i++) groupStart[vertGroup[idx[i]] + 1]++;
    for (let g = 0; g < groupCount; g++) groupStart[g + 1] += groupStart[g];
    const fill = groupStart.slice(0, groupCount);
    const triOfGroup = new Uint32Array(idx.length);
    for (let t = 0; t < triCount; t++)
      for (let k = 0; k < 3; k++) triOfGroup[fill[vertGroup[idx[t * 3 + k]]]++] = t;
    const cosAngle = Math.cos(angleDeg * (Math.PI / 180));
    const acc = new Array<number[] | null>(vertCount).fill(null);
    const splitDone = new Uint8Array(vertCount);
    for (let t = 0; t < triCount; t++) {
      const fx = faceDir[t * 3];
      const fy = faceDir[t * 3 + 1];
      const fz = faceDir[t * 3 + 2];
      for (let k = 0; k < 3; k++) {
        const vert = idx[t * 3 + k];
        let sx = 0;
        let sy = 0;
        let sz = 0;
        const g = vertGroup[vert];
        for (let i = groupStart[g]; i < groupStart[g + 1]; i++) {
          const t2 = triOfGroup[i];
          if (
            faceDir[t2 * 3] * fx + faceDir[t2 * 3 + 1] * fy + faceDir[t2 * 3 + 2] * fz <
            cosAngle
          )
            continue;
          sx += faceN[t2 * 3];
          sy += faceN[t2 * 3 + 1];
          sz += faceN[t2 * 3 + 2];
        }
        const len = Math.hypot(sx, sy, sz) || 1;
        sx /= len;
        sy /= len;
        sz /= len;
        let list = acc[vert];
        if (!list) {
          list = acc[vert] = [];
        }
        let target = -1;
        for (let i = 0; i < list.length; i += 4)
          if (list[i + 1] * sx + list[i + 2] * sy + list[i + 3] * sz > 0.9995) {
            target = list[i];
            break;
          }
        if (target < 0) {
          if (splitDone[vert]) {
            target = this.positions.length / 3;
            this.positions.push(pos[vert * 3], pos[vert * 3 + 1], pos[vert * 3 + 2]);
            this.normals.push(0, 0, 0);
            this.colors.push(this.colors[vert * 3], this.colors[vert * 3 + 1], this.colors[vert * 3 + 2]);
            this.fx.push(this.fx[vert * 4], this.fx[vert * 4 + 1], this.fx[vert * 4 + 2], this.fx[vert * 4 + 3]);
          } else {
            splitDone[vert] = 1;
            target = vert;
          }
          nor[target * 3] = sx;
          nor[target * 3 + 1] = sy;
          nor[target * 3 + 2] = sz;
          list.push(target, sx, sy, sz);
        }
        idx[t * 3 + k] = target;
      }
    }
  }

  // build (38114): produce a BufferGeometry with rank draw ranges.
  build(): BufferGeometry {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    geo.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    const fxBytes = new Uint8Array(this.fx.length);
    for (let i = 0; i < fxBytes.length; i++) fxBytes[i] = Math.round(g8(this.fx[i]) * 255);
    geo.setAttribute("aFx", new Uint8BufferAttribute(fxBytes, 4, true));
    const total = this.indices.length;
    let index = this.indices;
    const rankEnds = [0, total, total, total, total];
    if (this.rankRuns.length > 0) {
      const buckets: number[][] = Array.from({ length: l_ }, () => []);
      let rank = Ir;
      let from = 0;
      for (let r = 0; r <= this.rankRuns.length; r += 2) {
        const to = r < this.rankRuns.length ? this.rankRuns[r] : total;
        const bucket = buckets[Math.min(Ix, Math.max(Lx, rank)) + 1];
        for (let i = from; i < to; i++) bucket.push(index[i]);
        from = to;
        if (r < this.rankRuns.length) rank = this.rankRuns[r + 1];
      }
      const merged: number[] = [];
      for (let b = 0; b < l_; b++) {
        for (const i of buckets[b]) merged.push(i);
        rankEnds[b] = merged.length;
      }
      index = merged;
    }
    geo.userData.rankEnds = rankEnds;
    const vertCount = this.positions.length / 3;
    geo.setIndex(vertCount > 65535 ? new Uint32BufferAttribute(index, 1) : new Uint16BufferAttribute(index, 1));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

// c_ (38106): spatial hash of builders keyed by world cell + shadow flag.
export class BuilderGrid {
  cell: number;
  cells = new Map<string, Be>();

  constructor(cell = 32) {
    this.cell = cell;
  }

  builder(x: number, z: number, shadow: boolean): Be {
    const key = `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)},${shadow ? 1 : 0}`;
    let b = this.cells.get(key);
    if (!b) {
      b = new Be();
      this.cells.set(key, b);
    }
    return b;
  }

  add(
    geo: unknown,
    matrix: Matrix4,
    opts: {
      shadow?: boolean;
      rank?: number;
      tint?: number[] | null;
      glow?: number;
      sway?: number;
      maskedTint?: boolean;
    } = {},
  ): void {
    const e = matrix.elements;
    const shadow = opts.shadow ?? true;
    const b = this.builder(e[12], e[14], shadow);
    b.setRank(opts.rank ?? (shadow ? Ir : li));
    b.append(geo as BufferGeometry, matrix, opts.tint ?? null, opts.glow ?? 1, opts.sway ?? 1, opts.maskedTint ?? false);
  }

  at(x: number, y: number, shadow = true, rank = shadow ? Ir : li): Be {
    const b = this.builder(x, y, shadow);
    b.setRank(rank);
    return b;
  }

  get triangleCount(): number {
    let n = 0;
    for (const b of this.cells.values()) n += b.triangleCount;
    return n;
  }

  // build (38127): instantiate meshes per cell.
  build(
    shadowMat: unknown,
    nonShadowMat: unknown,
    group: { add: (m: unknown) => void },
    name: string,
    smoothNormalsAngle = 0,
  ): Mesh[] {
    const meshes: Mesh[] = [];
    for (const [key, b] of this.cells) {
      if (b.vertexCount === 0) continue;
      if (smoothNormalsAngle > 0) b.computeNormals(smoothNormalsAngle);
      const isShadow = key.endsWith(",1");
      const mesh = new Mesh(b.build(), (isShadow ? shadowMat : nonShadowMat) as Mesh["material"]);
      mesh.name = `${name}:${key}`;
      mesh.castShadow = isShadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      meshes.push(mesh);
    }
    this.cells.clear();
    return meshes;
  }
}

// --- polygon extrusion -------------------------------------------------------
// Jz (38157): round polygon corners, resample with jittered spacing.
export function roundedResampled(
  poly: Vec2[],
  spacing: number,
  bevel: number,
  jitter: (i: number) => number,
): OutlinePoint[] {
  const src = Qz(poly) < 0 ? [...poly].reverse() : [...poly];
  const n = src.length;
  const rounded: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const prev = src[(i + n - 1) % n];
    const cur = src[i];
    const next = src[(i + 1) % n];
    const d1x = prev.x - cur.x;
    const d1y = prev.y - cur.y;
    const d2x = next.x - cur.x;
    const d2y = next.y - cur.y;
    const l1 = Math.hypot(d1x, d1y);
    const l2 = Math.hypot(d2x, d2y);
    const convex = -d1x * d2y + d1y * d2x > 1e-6;
    const k = Math.min(bevel, l1 * 0.3, l2 * 0.3);
    if (!convex || k < 0.05) {
      rounded.push({ x: cur.x, y: cur.y });
      continue;
    }
    const a = { x: cur.x + (d1x / l1) * k, y: cur.y + (d1y / l1) * k };
    const b = { x: cur.x + (d2x / l2) * k, y: cur.y + (d2y / l2) * k };
    for (const t of [0, 0.5, 1]) {
      const w = 1 - t;
      rounded.push({
        x: w * w * a.x + 2 * w * t * cur.x + t * t * b.x,
        y: w * w * a.y + 2 * w * t * cur.y + t * t * b.y,
      });
    }
  }
  const out: { x: number; y: number }[] = [];
  let s = 0;
  for (let i = 0; i < rounded.length; i++) {
    const a = rounded[i];
    const b = rounded[(i + 1) % rounded.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.round(len / spacing));
    for (let step = 0; step < steps; step++) {
      let t = step / steps;
      if (step > 0) t += (jitter(s) - 0.5) * (0.5 / steps);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      s++;
    }
  }
  return Px(out as { x: number; y: number }[]);
}

// Px (38192): compute per-point normals + arc length + miter scale.
export interface OutlinePoint {
  x: number;
  z: number;
  nx: number;
  nz: number;
  s: number;
  miter: number;
}

export function Px(poly: { x: number; y: number }[]): OutlinePoint[] {
  const n = poly.length;
  const out: OutlinePoint[] = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const prev = poly[(i + n - 1) % n];
    const cur = poly[i];
    const next = poly[(i + 1) % n];
    let d1x = cur.x - prev.x;
    let d1y = cur.y - prev.y;
    let d2x = next.x - cur.x;
    let d2y = next.y - cur.y;
    const l1 = Math.hypot(d1x, d1y);
    const l2 = Math.hypot(d2x, d2y);
    if (l1 < 1e-6) {
      d1x = d2x;
      d1y = d2y;
    }
    if (l2 < 1e-6) {
      d2x = d1x;
      d2y = d1y;
    }
    const len1 = Math.hypot(d1x, d1y) || 1;
    const len2 = Math.hypot(d2x, d2y) || 1;
    let nx = -d1y / len1;
    let nz = d1x / len1;
    let nx2 = -d2y / len2;
    let nz2 = d2x / len2;
    let sx = nx + nx2;
    let sz = nz + nz2;
    const slen = Math.hypot(sx, sz) || 1;
    sx /= slen;
    sz /= slen;
    const cos = Math.max(0.35, sx * nx + sz * nz);
    if (i > 0) s += Math.hypot(cur.x - poly[i - 1].x, cur.y - poly[i - 1].y);
    out.push({ x: cur.x, z: cur.y, nx: sx, nz: sz, s, miter: 1 / cos });
  }
  return out;
}

// y8 (38208): loft a series of profiles along an outline.
export function loft(
  builder: Be,
  outline: OutlinePoint[],
  closed: boolean,
  layers: number,
  layerAt: (pt: OutlinePoint, i: number, layer: number) => { t: number; y: number; color: number[]; ao?: number; glow?: number; tex?: number },
  rankAt: ((layer: number) => number) | null,
): void {
  const n = outline.length;
  const rings: number[][] = [];
  for (let l = 0; l < layers; l++) {
    const ring: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = outline[i];
      const spec = layerAt(p, i, l);
      ring.push(
        builder.vertex(
          p.x + p.nx * spec.t,
          spec.y,
          p.z + p.nz * spec.t,
          spec.color,
          0,
          1,
          0,
          0,
          spec.glow ?? 0,
          spec.tex ?? 0,
          spec.ao ?? 1,
        ),
      );
    }
    rings.push(ring);
  }
  const segs = closed ? n : n - 1;
  for (let l = 0; l < layers - 1; l++) {
    if (rankAt) builder.setRank(rankAt(l));
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % n;
      builder.quad(rings[l][i], rings[l + 1][i], rings[l + 1][j], rings[l][j]);
    }
  }
  if (rankAt) builder.setRank(Ir);
}

// v8 (38564): icosphere subdivision cache.
export function icosphere(detail: number): { verts: number[][]; tris: [number, number, number][] } {
  const cached = icoCache.get(detail);
  if (cached) return cached;
  const phi = (1 + Math.sqrt(5)) / 2;
  let verts: number[][] = [
    [-1, phi, 0],
    [1, phi, 0],
    [-1, -phi, 0],
    [1, -phi, 0],
    [0, -1, phi],
    [0, 1, phi],
    [0, -1, -phi],
    [0, 1, -phi],
    [phi, 0, -1],
    [phi, 0, 1],
    [-phi, 0, -1],
    [-phi, 0, 1],
  ].map((v) => {
    const len = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / len, v[1] / len, v[2] / len];
  });
  let tris: [number, number, number][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  for (let d = 0; d < detail; d++) {
    const cache = new Map<number, number>();
    const mid = (a: number, b: number): number => {
      const key = a < b ? a * 1e5 + b : b * 1e5 + a;
      let m = cache.get(key);
      if (m === undefined) {
        const va = verts[a];
        const vb = verts[b];
        const x = va[0] + vb[0];
        const y = va[1] + vb[1];
        const z = va[2] + vb[2];
        const len = Math.hypot(x, y, z);
        m = verts.length;
        verts.push([x / len, y / len, z / len]);
        cache.set(key, m);
      }
      return m;
    };
    const next: [number, number, number][] = [];
    for (const [a, b, c] of tris) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    tris = next;
  }
  const result = { verts, tris };
  icoCache.set(detail, result);
  return result;
}
const icoCache = new Map<number, { verts: number[][]; tris: [number, number, number][] }>();

// --- primitives --------------------------------------------------------------
// Ts (38603): icosphere crystal/blob sculptor.
export interface CrystalOpts {
  detail?: number;
  seed?: number;
  bump?: number;
  bottom: number[];
  top: number[];
  glow?: number;
  team?: number;
  ao?: number;
  flat?: boolean;
  swayBottom?: number;
  swayTop?: number;
  puffCenter?: [number, number, number];
  puff?: number;
  cutBelow?: number;
}

export function Ts(
  b: Be,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  opts: CrystalOpts,
): void {
  const ico = icosphere(opts.detail ?? 1);
  const seed = opts.seed ?? 1;
  const bump = opts.bump ?? 0;
  const verts: number[][] = [];
  const normals: number[][] = [];
  for (let i = 0; i < ico.verts.length; i++) {
    const v = ico.verts[i];
    const k = 1 + (nn(i, seed, 71) - 0.5) * 2 * bump;
    const px = x + v[0] * rx * k;
    const py = y + v[1] * ry * k;
    const pz = z + v[2] * rz * k;
    verts.push([px, py, pz]);
    let nx = v[0] / rx;
    let ny = v[1] / ry;
    let nz = v[2] / rz;
    let len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    if (opts.puffCenter && opts.puff) {
      let dx = px - opts.puffCenter[0];
      let dy = py - opts.puffCenter[1];
      let dz = pz - opts.puffCenter[2];
      len = Math.hypot(dx, dy, dz) || 1;
      dx /= len;
      dy /= len;
      dz /= len;
      nx = Mn(nx, dx, opts.puff);
      ny = Mn(ny, dy, opts.puff);
      nz = Mn(nz, dz, opts.puff);
      len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
    }
    normals.push([nx, ny, nz]);
  }
  const colorAt = (i: number): number[] => {
    const h = Math.min(1, Math.max(0, (ico.verts[i][1] + 1) / 2));
    const c = Pt(opts.bottom, opts.top, h * h * (3 - 2 * h));
    return HtMul(c, 0.93 + nn(i, seed, 5) * 0.14);
  };
  const swayAt = (i: number): number => Mn(opts.swayBottom ?? 0, opts.swayTop ?? 0, (ico.verts[i][1] + 1) / 2);
  if (opts.flat) {
    for (const [a, bb, c] of ico.tris) {
      const va = verts[a];
      const vb = verts[bb];
      const vc = verts[c];
      const abx = vb[0] - va[0];
      const aby = vb[1] - va[1];
      const abz = vb[2] - va[2];
      const acx = vc[0] - va[0];
      const acy = vc[1] - va[1];
      const acz = vc[2] - va[2];
      let nx = aby * acz - abz * acy;
      let ny = abz * acx - abx * acz;
      let nz = abx * acy - aby * acx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const lit = 0.86 + 0.2 * Math.max(0, ny) + (nn(a + bb * 7, c, seed) - 0.5) * 0.12;
      const pa = b.vertex(va[0], va[1], va[2], HtMul(colorAt(a), lit), nx, ny, nz, 0, opts.glow ?? 0, opts.team ?? 0, opts.ao ?? 1);
      const pbv = b.vertex(vb[0], vb[1], vb[2], HtMul(colorAt(bb), lit), nx, ny, nz, 0, opts.glow ?? 0, opts.team ?? 0, opts.ao ?? 1);
      const pc = b.vertex(vc[0], vc[1], vc[2], HtMul(colorAt(c), lit), nx, ny, nz, 0, opts.glow ?? 0, opts.team ?? 0, opts.ao ?? 1);
      b.tri(pa, pbv, pc);
    }
  } else {
    const base = b.vertexCount;
    for (let i = 0; i < verts.length; i++)
      b.vertex(verts[i][0], verts[i][1], verts[i][2], colorAt(i), normals[i][0], normals[i][1], normals[i][2], swayAt(i), opts.glow ?? 0, opts.team ?? 0, opts.ao ?? 1);
    const cut = opts.cutBelow ?? -2;
    for (const [a, bb, c] of ico.tris)
      if (!(ico.verts[a][1] < cut && ico.verts[bb][1] < cut && ico.verts[c][1] < cut))
        b.tri(base + a, base + bb, base + c);
  }
}

function HtMul(c: number[], k: number): number[] {
  return [c[0] * k, c[1] * k, c[2] * k];
}

export interface LatheOpts {
  sides?: number;
  c0: number[];
  c1: number[];
  cap?: boolean;
  sway0?: number;
  sway1?: number;
  glow?: number;
}

// gn (38663): lathe along a profile [(x,y,z,r)...] with per-point radius.
export function gn(b: Be, profile: [number, number, number, number][], opts: LatheOpts): void {
  const sides = opts.sides ?? 6;
  const rings: number[][] = [];
  const n = profile.length;
  for (let i = 0; i < n; i++) {
    const p = profile[i];
    const prev = profile[Math.max(0, i - 1)];
    const next = profile[Math.min(n - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dy = next[1] - prev[1];
    let dz = next[2] - prev[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;
    // tangent-perpendicular basis
    let ax = 1;
    let ay = 0;
    let az = 0;
    if (Math.abs(dx) > 0.9) {
      ax = 0;
      az = 1;
    }
    const dot = ax * dx + ay * dy + az * dz;
    ax -= dx * dot;
    ay -= dy * dot;
    az -= dz * dot;
    const alen = Math.hypot(ax, ay, az) || 1;
    ax /= alen;
    ay /= alen;
    az /= alen;
    const bx = dy * az - dz * ay;
    const by = dz * ax - dx * az;
    const bz = dx * ay - dy * ax;
    const t = n > 1 ? i / (n - 1) : 0;
    const color = Pt(opts.c0, opts.c1, t);
    const sway = Mn(opts.sway0 ?? 0, opts.sway1 ?? 0, t);
    const ring: number[] = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Dn;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = ax * ca + bx * sa;
      const ny = ay * ca + by * sa;
      const nz = az * ca + bz * sa;
      ring.push(
        b.vertex(p[0] + nx * p[3], p[1] + ny * p[3], p[2] + nz * p[3], color, nx, ny, nz, sway, opts.glow ?? 0, 0, 1),
      );
    }
    rings.push(ring);
  }
  for (let i = 0; i < n - 1; i++)
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      b.quad(rings[i][s], rings[i + 1][s], rings[i + 1][sn], rings[i][sn]);
    }
  if (opts.cap) {
    const last = profile[n - 1];
    const tip = b.vertex(last[0], last[1], last[2], HtMul(opts.c1, 1.08), 0, 1, 0, opts.sway1 ?? 0, opts.glow ?? 0, 0, 1);
    for (let s = 0; s < sides; s++) b.tri(rings[n - 1][s], tip, rings[n - 1][(s + 1) % sides]);
  }
}

// Xo (38714): 6-sided crystal spike.
export function Xo(
  b: Be,
  x: number,
  y: number,
  z: number,
  height: number,
  radius: number,
  rotX: number,
  rotZ: number,
  c0: number[],
  c1: number[],
  glow: number,
  seed: number,
): void {
  const m = new Matrix4().makeRotationFromEuler(new Euler(rotX, nn(seed, 3, 9) * Dn, rotZ)).setPosition(x, y, z);
  const tmp = new Vector3();
  const tx = (px: number, py: number, pz: number): number[] => {
    tmp.set(px, py, pz).applyMatrix4(m);
    return [tmp.x, tmp.y, tmp.z];
  };
  const mid = radius * 0.72;
  const bottom: number[][] = [];
  const top: number[][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Dn;
    bottom.push(tx(Math.cos(a) * radius * 0.75, -0.15, Math.sin(a) * radius * 0.75));
    top.push(tx(Math.cos(a) * radius, mid, Math.sin(a) * radius));
  }
  const apex = tx(0, height, 0);
  const face = (
    a: number[],
    b2: number[],
    c: number[],
    ca: number[],
    cb: number[],
    cc: number[],
    g: number,
  ): void => {
    const e1x = b2[0] - a[0];
    const e1y = b2[1] - a[1];
    const e1z = b2[2] - a[2];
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
    const va = b.vertex(a[0], a[1], a[2], ca, nx, ny, nz, 0, g * 0.55, 0, 1);
    const vb = b.vertex(b2[0], b2[1], b2[2], cb, nx, ny, nz, 0, g, 0, 1);
    const vc = b.vertex(c[0], c[1], c[2], cc, nx, ny, nz, 0, g, 0, 1);
    b.tri(va, vb, vc);
  };
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const k = 0.8 + nn(i, seed, 17) * 0.4;
    const ca = HtMul(c0, k);
    const cb = HtMul(c1, k);
    face(bottom[i], top[i], top[j], ca, cb, cb, glow);
    face(bottom[i], top[j], bottom[j], ca, cb, ca, glow);
    face(top[i], apex, top[j], cb, HtMul(c1, 1.25), cb, glow);
  }
}

export interface CanopyOpts {
  lobes: number;
  dark: number[];
  mid: number[];
  light: number[];
  seed: number;
  sway0: number;
  sway1: number;
  thick?: number;
  puffCenter?: [number, number, number];
  puff?: number;
  team?: number;
}

// Ho (38758): foliage canopy — lobed ellipsoid with ground-facing underbelly.
export function Ho(
  b: Be,
  x: number,
  y: number,
  z: number,
  radius: number,
  opts: CanopyOpts,
): void {
  const lobes = opts.lobes;
  const rng = new Ke(opts.seed * 31 + 7);
  const thick = (opts.thick ?? 0.42) * radius;
  const phase = rng.range(0, Dn);
  const squash = rng.range(-0.06, 0.06);
  const scale2d = (c: number[], k: number): number[] => [c[0] * k * (1 + squash), c[1] * k, c[2] * k * (1 - squash)];
  const sway0 = opts.sway0 ?? 0.3;
  const sway1 = opts.sway1 ?? 0.7;
  const vert = (
    dx: number,
    dy: number,
    dz: number,
    color: number[],
    nx: number,
    ny: number,
    nz: number,
    sway: number,
  ): number => {
    let tx = nx;
    let ty = ny;
    let tz = nz;
    if (opts.puffCenter && opts.puff) {
      let px = x + dx - opts.puffCenter[0];
      let py = y + dy - opts.puffCenter[1];
      let pz = z + dz - opts.puffCenter[2];
      const len = Math.hypot(px, py, pz) || 1;
      px /= len;
      py /= len;
      pz /= len;
      tx = Mn(tx, px, opts.puff);
      ty = Mn(ty, py, opts.puff);
      tz = Mn(tz, pz, opts.puff);
    }
    const len = Math.hypot(tx, ty, tz) || 1;
    return b.vertex(x + dx, y + dy, z + dz, color, tx / len, ty / len, tz / len, sway, 0, opts.team ?? 0, 1);
  };
  // Winding that keeps outward-facing triangles (p 38776).
  const wind = (a: number, bb: number, c: number, outward: boolean): void => {
    const pos = b.positions;
    const ex = pos[bb * 3] - pos[a * 3];
    const ez = pos[bb * 3 + 2] - pos[a * 3 + 2];
    const fx = pos[c * 3] - pos[a * 3];
    const fz = pos[c * 3 + 2] - pos[a * 3 + 2];
    if (ez * fx - ex * fz > 0 === outward) b.tri(a, bb, c);
    else b.tri(a, c, bb);
  };
  const apex = vert(
    rng.range(-0.05, 0.05) * radius,
    thick,
    rng.range(-0.05, 0.05) * radius,
    scale2d(opts.light, 1),
    0,
    1,
    0,
    sway1,
  );
  const outer: number[] = [];
  const midRing: number[] = [];
  const rimRing: number[] = [];
  const bellyRing: number[] = [];
  for (let i = 0; i < lobes; i++) {
    const a = phase + (i / lobes) * Dn;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const r = radius * 0.42 * rng.range(0.92, 1.08);
    outer.push(
      vert(ca * r, thick * rng.range(0.86, 0.94), sa * r, scale2d(Pt(opts.mid, opts.light, 0.62), rng.range(0.96, 1.04)), ca * 0.3, 0.95, sa * 0.3, Mn(sway0, sway1, 0.8)),
    );
    const b2 = a + Math.PI / lobes;
    const cb = Math.cos(b2);
    const sb = Math.sin(b2);
    const r2 = radius * 0.78 * rng.range(0.94, 1.06);
    midRing.push(
      vert(cb * r2, thick * rng.range(0.52, 0.64), sb * r2, scale2d(opts.mid, rng.range(0.94, 1.04)), cb * 0.62, 0.78, sb * 0.62, Mn(sway0, sway1, 0.45)),
    );
  }
  for (let i = 0; i < lobes * 2; i++) {
    const a = phase + (i / (lobes * 2)) * Dn;
    const isMain = i % 2 === 0;
    const r = radius * (isMain ? rng.range(0.97, 1.05) : rng.range(0.86, 0.9));
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const dy = thick * (isMain ? rng.range(0.06, 0.14) : rng.range(0.16, 0.24));
    rimRing.push(
      vert(ca * r, dy, sa * r, scale2d(isMain ? Pt(opts.dark, opts.mid, 0.72) : Pt(opts.dark, opts.mid, 0.4), 1), ca * 0.86, 0.5, sa * 0.86, sway0),
    );
    bellyRing.push(
      vert(ca * r * 0.7, -thick * 0.32, sa * r * 0.7, scale2d(opts.dark, 0.7), ca * 0.5, -0.85, sa * 0.5, sway0),
    );
  }
  for (let i = 0; i < lobes; i++) {
    const next = (i + 1) % lobes;
    const prev = (i + lobes - 1) % lobes;
    wind(apex, outer[i], outer[next], true);
    wind(outer[i], midRing[prev], midRing[i], true);
    wind(outer[i], midRing[i], outer[next], true);
    const k = i * 2;
    const kn = (i * 2 + 2) % (lobes * 2);
    wind(midRing[i], rimRing[k], rimRing[k + 1], true);
    wind(midRing[i], rimRing[k + 1], rimRing[kn], true);
    wind(midRing[i], rimRing[kn], midRing[next], true);
  }
  for (let i = 0; i < lobes * 2; i++) {
    const next = (i + 1) % (lobes * 2);
    wind(rimRing[i], rimRing[next], bellyRing[next], false);
    wind(rimRing[i], bellyRing[next], bellyRing[i], false);
  }
}

// Dx (38850): grass blade / leaf sheet pair.
export function Dx(
  b: Be,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  len: number,
  width: number,
  bend: number,
  droop: number,
  c0: number[],
  c1: number[],
  sway: number,
  segs = 3,
): void {
  const nx = -dy * width;
  const ny = dx * width;
  const pts: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const px = x + dx * len * t;
    const pz = z + dy * len * t;
    const py = y + Math.sin(t * Math.PI * 0.6) * bend - t * t * droop;
    const spread = i === segs ? 0 : 1 - t * 0.55;
    const color = Pt(c0, c1, t);
    if (i === segs) {
      pts.push(b.vertex(px, py, pz, color, 0, 1, 0, sway * t));
    } else {
      pts.push(b.vertex(px - nx * spread, py, pz - ny * spread, color, 0, 1, 0, sway * t));
      pts.push(b.vertex(px + nx * spread, py, pz + ny * spread, color, 0, 1, 0, sway * t));
    }
  }
  for (let i = 0; i < segs - 1; i++)
    b.quad(pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 3], pts[i * 2 + 2]);
  b.tri(pts[(segs - 1) * 2], pts[(segs - 1) * 2 + 1], pts[segs * 2]);
}

// ae (40228): compose a placement matrix.
const aeQ = new Quaternion();
const aeE = new Euler();
const aeP = new Vector3();
const aeS = new Vector3();
const aeM = new Matrix4();

export function ae(
  x: number,
  y: number,
  z: number,
  yaw: number,
  scale: number,
  scaleY = scale,
  tiltX = 0,
  tiltZ = 0,
): Matrix4 {
  aeE.set(tiltX, yaw, tiltZ, "YXZ");
  aeQ.setFromEuler(aeE);
  aeP.set(x, y, z);
  aeS.set(scale, scaleY, scale);
  return aeM.compose(aeP, aeQ, aeS).clone();
}

export const vr = (x: number, y: number): number => Math.atan2(-y, x);

// yf (38492): beveled box slab under a placement matrix.
const yfN = new Matrix3();
const yfP = new Vector3();
const yfDir = new Vector3();

export function yf(
  b: Be,
  matrix: Matrix4,
  sx: number,
  sy: number,
  sz: number,
  bevel: number,
  topColor: number[],
  sideColor: number[],
  glow = 0,
): void {
  const halfX = sx / 2;
  const halfZ = sz / 2;
  const innerX = halfX - bevel;
  const innerZ = halfZ - bevel;
  const y0 = -0.04;
  const corners = [
    [-halfX, y0, -halfZ],
    [-halfX, y0, halfZ],
    [halfX, y0, halfZ],
    [halfX, y0, -halfZ],
    [-innerX, sy, -innerZ],
    [-innerX, sy, innerZ],
    [innerX, sy, innerZ],
    [innerX, sy, -innerZ],
  ];
  yfN.getNormalMatrix(matrix);
  const slope = bevel / Math.max(0.02, sy);
  const face = (
    quad: [number, number, number, number],
    ny: number,
    nz: number,
    ca: number[],
    cb: number[],
  ): void => {
    const ids: number[] = [];
    quad.forEach((idx, i) => {
      const p = corners[idx];
      yfP.set(p[0], p[1], p[2]).applyMatrix4(matrix);
      yfDir.set(0, ny, nz).applyMatrix3(yfN).normalize();
      ids.push(b.vertex(yfP.x, yfP.y, yfP.z, i < 2 ? ca : cb, yfDir.x, yfDir.y, yfDir.z, 0, glow, 0, i < 2 ? 0.7 : 1));
    });
    b.quad(ids[0], ids[1], ids[2], ids[3]);
  };
  face([4, 5, 6, 7], 1, 0, topColor, topColor);
  face([1, 2, 6, 5], slope, 1, sideColor, topColor);
  face([3, 0, 4, 7], slope, -1, sideColor, topColor);
  face([0, 1, 5, 4], -1, slope, sideColor, topColor);
  face([2, 3, 7, 6], 1, slope, sideColor, topColor);
}
