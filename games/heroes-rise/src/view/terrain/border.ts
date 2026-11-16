// Border ring: height field iF (40765), square outline aF (40795), and the
// ring builder lF (40827) — the cliff band + downslope that frames the map.
import { Mesh } from "three";
import { Mn, ci, nn, un, yt, Ht, Pt, type Rgb, type Vec2 } from "../util";
import { Lx, Ir, Px, Be, loft, type OutlinePoint } from "./builder";
import { wr, w8, m3, M8 } from "./water";
import { Yt, as as sunDir } from "../palette";
import type { qz } from "./terrainMap";

const nl = yt(Yt.env.rockDark);
const cr = yt(Yt.env.rock);
const e0 = yt(Yt.env.rockLight);
const rp = yt(Yt.env.rockWarm);
const sl = yt(Yt.env.moss);
const eF = yt(3104576);
const N_ = yt(5211208);
const F_ = yt(4937848);
const nF = yt(7301700);
const sF = yt(Yt.env.fog);
export const g1 = wr + 0.2;
export const _0 = 0.55;
const sunX = sunDir.x;
const sunZ = sunDir.z;

export interface BorderField {
  heightAt: (x: number, z: number) => number;
  southWeight: (x: number, z: number) => number;
  edgeDist: (x: number, z: number) => number;
}

// iF (40765): border height + weights.
export function iF(ctx: qz): BorderField {
  const bound = ctx.map.bound;
  const south = (_x: number, z: number): number => ci(bound - 13, bound - 1.5, z);
  const edge = (x: number, z: number): number => {
    const ang = Math.atan2(z, x);
    return 17.5 + un(Math.cos(ang) * 2.2 + 5, Math.sin(ang) * 2.2 + 5, 3, 91) * 4.5;
  };
  return {
    heightAt: (x: number, z: number): number => {
      const out = Math.max(Math.abs(x), Math.abs(z)) - bound;
      const s = south(x, z);
      const noiseH = (un(x * 0.07 + 3.1, z * 0.07 + 1.7, 3, 57) - 0.35) * 3.2 * ci(1.5, 8, out);
      const edgeD = edge(x, z);
      const rise = ci(edgeD - 5, edgeD, out);
      const up = wr + 0.12 + noiseH * (1 - rise * 0.7) - rise * 0.5;
      const down = w8 - 0.03 * out + (un(x * 0.11, z * 0.11, 2, 61) - 0.5) * 0.5;
      let h = Mn(up, down, s);
      const river = ctx.riverDist(x, z);
      if (river < 2.5) h -= ci(2.5, 0.2, river) * Mn(0, 0.5, s);
      return h;
    },
    southWeight: south,
    edgeDist: edge,
  };
}

// aF (40795): square outline with per-side sample lists.
function squareOutline(bound: number, spacing: number): { pts: Vec2[]; sideStart: number[] } {
  const corners = [
    { x: -bound, y: -bound },
    { x: -bound, y: bound },
    { x: bound, y: bound },
    { x: bound, y: -bound },
  ];
  const pts: Vec2[] = [];
  const sideStart: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.round(len / spacing);
    sideStart.push(pts.length);
    for (let s = 0; s < steps; s++)
      pts.push({ x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps });
  }
  return { pts, sideStart };
}

const rh = 7;
const oF = rh;
const vl = 8;
const rF = rh + vl + 4;

// lF (40827): border ring mesh.
export function lF(
  ctx: qz,
  field: BorderField,
  group: { add: (m: Mesh) => void },
  material: unknown,
): Mesh[] {
  const meshes: Mesh[] = [];
  const bound = ctx.map.bound;
  const { pts, sideStart } = squareOutline(bound, 1.25);
  const outline = Px(pts);
  const count = outline.length;
  const blueStone: Rgb = yt(Yt.blue.stone);
  const blueDark: Rgb = yt(Yt.blue.stoneDark);
  const grayStone: Rgb = yt(6969954);
  const redDark: Rgb = yt(Yt.red.stoneDark);
  const palAt = (red: boolean): { top: Rgb; face: Rgb; outer: Rgb; foot: Rgb } => {
    const top = red ? grayStone : blueStone;
    const dark = red ? redDark : blueDark;
    const boost = red ? 1 : 0.8;
    return {
      top: Ht(Pt(dark, top, red ? 0.75 : 0.45), boost),
      face: Ht(Pt(dark, top, red ? 0.55 : 0.3), boost),
      outer: Ht(dark, red ? 0.9 : 0.75),
      foot: Ht(dark, red ? 0.7 : 0.58),
    };
  };
  const pals: { top: Rgb; face: Rgb; outer: Rgb; foot: Rgb }[] = [palAt(false), palAt(true)];
  const row = (
    p: OutlinePoint,
    idx: number,
    layer: number,
  ): { t: number; y: number; color: Rgb; ao?: number; tex?: number } => {
    const s = field.southWeight(p.x, p.z);
    const gridId = idx * 13 + 7;
    const nA = (nn(gridId, layer, 5) - 0.5) * 0.1;
    const bump = nn(idx, 77, 3) < 0.15 ? 1 : 0;
    const nearBase = ctx.baseDist(p.x - p.nx * 0.5, p.z - p.nz * 0.5) < 0.4;
    const river = ci(0.6, -0.8, ctx.riverDist(p.x, p.z));
    const southRiver = river * s;
    const northRiver = river * (1 - s);
    const baseTop = nearBase ? g1 : Mn(wr + (un(p.s * 0.2, 3.3, 3, 15) - 0.5) * 0.8, wr, northRiver);
    const baseFoot = Mn(0.9 + (un(p.s * 0.45, 8.1, 2, 21) - 0.5) * 0.9, m3, northRiver);
    const isRedSide = p.x - p.z > 0;
    const pal = pals[isRedSide ? 1 : 0];
    let t: number;
    let y: number;
    let color: Rgb;
    let ao = 1;
    let tex = 1;
    const edgeK = idx % 2 === 0 ? 1.06 : 0.93;
    const pale = nn(Math.floor(idx / 3), 41, 17) < 0.3;
    if (layer < rh) {
      const flagK = !nearBase && nn(idx, 53, 29) < 0.2 ? 1 : 0;
      const jitterY = nearBase ? 0 : (nn(idx, 19, 77) - 0.5) * 0.6 + flagK * 0.3 * (1 - northRiver);
      const north = nearBase
        ? [
            [0, -0.05],
            [0.03, 0.13],
            [_0 - 0.07, 0.15],
            [_0, baseTop * 0.5],
            [_0 + 0.01, baseTop - 0.2],
            [_0 + 0.02, baseTop - 0.03],
            [_0 + 0.12, baseTop],
          ]
        : [
            [0, -0.05 - northRiver * 0.7],
            [Math.max(0.04, 0.08 + nA * 0.6 + bump * 0.1 + jitterY * 0.25), baseFoot - 0.1],
            [Math.max(0.2, 0.28 + nA + bump * 0.08 + jitterY * 0.6), baseFoot + 0.06],
            [Math.max(0.26, 0.36 + nA + bump * 0.14 + jitterY), Mn(baseFoot, baseTop, 0.5)],
            [Math.max(0.34, 0.46 + nA + bump * 0.12 + jitterY), Mn(baseFoot, baseTop, 0.82)],
            [Math.max(0.42, 0.56 + nA + bump * 0.1 + jitterY * 0.8), baseTop - 0.12],
            [0.98 + Math.max(0, jitterY * 0.4), baseTop],
          ];
      const southTop = 0.42 * (1 - southRiver);
      const south = [
        [0, -0.05],
        [0.05, southTop * 0.9 - southRiver * 0.3],
        [0.2, southTop - southRiver * 0.32],
        [0.48, southTop - southRiver * 0.34],
        [0.57, southTop - 0.1 - southRiver * 0.4],
        [0.6, southTop - 0.17 - southRiver * 0.45],
        [0.72, Mn(-0.9, w8, 0.82)],
      ];
      t = Mn(north[layer][0], south[layer][0], s);
      y = Mn(north[layer][1], south[layer][1], s);
      const warmColor = pale ? Pt(e0, rp, 0.55) : Pt(sl, N_, 0.5);
      const litK = 0.92 + nn(idx >> 1, 7, 63) * 0.16;
      const rockMain: Rgb[] = [
        Pt(nl, cr, 0.2),
        Pt(nl, cr, 0.65 - bump * 0.3),
        Pt(e0, sl, nn(idx, 5, 51) * 0.4),
        Ht(cr, litK),
        Ht(Pt(cr, nl, 0.25), 2 - litK),
        pale ? Pt(cr, e0, 0.45) : Pt(cr, sl, 0.55),
        warmColor,
      ];
      const baseMain: Rgb[] = [
        pal.foot,
        Ht(pal.face, edgeK),
        Ht(pal.face, 0.9),
        Ht(pal.face, edgeK),
        Ht(pal.face, edgeK * 1.04),
        Ht(pal.top, edgeK),
        pal.top,
      ];
      const kk = un(p.s * 0.31, 5.7, 2, 19);
      const utCol = Pt(Pt(e0, rp, 0.6), sl, ci(0.5, 0.75, kk) * 0.6);
      const rockAlt: Rgb[] = [
        Ht(cr, 0.8),
        Pt(e0, sl, kk * 0.5),
        utCol,
        Ht(utCol, 1.04),
        Ht(Pt(e0, rp, 0.7), 0.8),
        Ht(nl, 0.66 * edgeK),
        Ht(nl, 0.5 * edgeK),
      ];
      const baseAlt: Rgb[] = [
        pal.foot,
        Ht(pal.face, edgeK),
        Ht(pal.top, edgeK),
        Ht(pal.top, edgeK),
        Ht(pal.top, 1.06),
        Ht(pal.outer, edgeK),
        Ht(pal.foot, edgeK),
      ];
      const mainK = ci(0.1, 0.6, -(p.nx * sunX + p.nz * sunZ));
      const midBand = layer >= 1 && layer <= 5;
      const jCol: Rgb = nearBase ? baseMain[layer] : midBand ? Ht(rockMain[layer], 0.82 * Mn(1, 0.8, mainK) * (1 - flagK * 0.2)) : rockMain[layer];
      const aCol = nearBase ? baseAlt[layer] : rockAlt[layer];
      color = Pt(jCol, aCol, s);
      if (layer === 0) ao = Mn(nearBase ? 0.6 : 0.72, 0.72, s);
      else if (midBand && !nearBase) ao = Mn(1 - mainK * 0.27 - flagK * 0.2, layer >= 5 ? 0.7 : 1, s);
      else if (nearBase && layer === 2) ao = 0.75;
      if (layer === rh - 1) ao = Mn(ao, 0.55, s);
      if (nearBase) tex = 0.3;
      if (northRiver > 0 && layer >= 3) {
        y -= northRiver * (layer === 3 ? 0.1 : M8);
        color = Pt(color, [0.2, 0.36, 0.5], northRiver * 0.6);
      }
      if (northRiver > 0 && layer < 3) color = Pt(color, [0.1, 0.2, 0.28], northRiver * 0.7);
    } else {
      const edgeD = field.edgeDist(p.x, p.z) * Mn(1, 0.93, s);
      const stops = [2, 3.6, 5.6, 8, 10.6, 13.2, edgeD - 2.2, edgeD];
      const i = layer - oF;
      if (i < vl) {
        t = stops[i];
        if (i < vl - 2) t = Math.min(t, edgeD - 3 - (vl - 2 - i) * 0.4);
        const px = p.x + p.nx * t * p.miter;
        const pz = p.z + p.nz * t * p.miter;
        y = field.heightAt(px, pz);
        const n1 = un(px * 0.16, pz * 0.16, 3, 33);
        const n2 = un(px * 0.05 + 4, pz * 0.05, 2, 71);
        let c = Pt(eF, N_, n1);
        c = Pt(c, nF, ci(0.55, 0.75, n2) * 0.6);
        c = Ht(c, Mn(1, 0.6, s));
        c = Pt(c, sF, ci(4, 40, t) * 0.55);
        if (i === 0) c = pale ? Pt(Pt(e0, sl, 0.6 + s * 0.3), c, 0.5) : Pt(sl, c, 0.6);
        if (i === vl - 1) c = Pt(e0, rp, 0.5);
        if (nearBase && i === 0) c = Pt(Pt(pal.top, c, 0.45), c, s);
        color = c;
        tex = i === vl - 1 ? 1 : i === 0 ? 0.6 : 0.4;
      } else {
        const k = i - vl;
        const far = [
          [0.9, -3.5],
          [2.4, -14],
          [3.2, -30],
          [5.5, -52],
        ][k];
        t = edgeD + far[0] + (nn(gridId, layer, 81) - 0.5) * 0.9;
        y =
          field.heightAt(p.x + p.nx * edgeD * p.miter, p.z + p.nz * edgeD * p.miter) +
          far[1] +
          (nn(gridId, layer, 83) - 0.5) * 2.5;
        color = ([cr, Pt(cr, nl, 0.6), Pt(nl, F_, 0.5), F_] as Rgb[])[k];
      }
    }
    return { t: t * p.miter, y, color: Ht(color as Rgb, 0.9 + nn(idx, 31, 9) * 0.2), ao, tex };
  };
  for (let side = 0; side < 4; side++) {
    const start = sideStart[side];
    const end = side === 3 ? count : sideStart[side + 1];
    const seg: OutlinePoint[] = [];
    const segIdx: number[] = [];
    for (let i = start; i <= end; i++) {
      seg.push(outline[i % count]);
      segIdx.push(i % count);
    }
    const b = new Be();
    loft(
      b,
      seg,
      false,
      rF,
      (p, i, layer) => row(p, segIdx[i], layer),
      (l) => (l < rh - 1 ? Ir : Lx),
    );
    b.computeNormals(24);
    const mesh = new Mesh(b.build(), material as Mesh["material"]);
    mesh.name = `border:${side}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

export type { Vec2 };
