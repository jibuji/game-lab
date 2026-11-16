// Cliff builder $N (39944) with sun-facing depth UN (39906), ramp k_ (39876),
// and the niche placement JF (44337). Verbatim constants and layout.
import { Ke, Mn, ci, nn, yt, Er, un, Ht, Pt, yo, type Rgb, type Vec2 } from "../util";
import { Lx, Px, loft, roundedResampled, type Be, type OutlinePoint } from "./builder";
import type { qz } from "./terrainMap";
import { Yt } from "../palette";

const Gc = 0.8;
const M_ = [Gc, 1.3, 1.95, 2.8, 3.9, 5.3, 7.2, 30];
const FN: [number, number][] = [
  [Gc, 0],
  [1.5, 0.08],
  [2.6, 0.22],
  [4.2, 0.36],
  [7, 0.46],
  [30, 0.48],
];

function rampK(d: number): number {
  const table = FN;
  if (d <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++)
    if (d <= table[i][0])
      return Mn(table[i - 1][1], table[i][1], (d - table[i - 1][0]) / (table[i][0] - table[i - 1][0]));
  return table[table.length - 1][1];
}

// UN (39906): how deep the wall solid is along the outward normal.
function wallDepth(poly: Vec2[], pt: OutlinePoint): { maxD: number; k: number } {
  const probe = { x: 0, y: 0 };
  let maxD = 0;
  let at = 0;
  const step = 0.12;
  for (let d = step; d < 16; d += step) {
    probe.x = pt.x + pt.nx * d;
    probe.y = pt.z + pt.nz * d;
    const inside = -Er(probe, poly);
    if (inside > maxD) {
      maxD = inside;
      at = d;
    } else if (inside < maxD - 0.02) break;
  }
  return { maxD: Math.max(maxD, 0.05), k: at > 0 ? at / Math.max(maxD, 0.05) : 1 };
}

const Wl = Yt.env;
const S_ = yt(Wl.rockDark);
const fd = yt(Wl.rock);
const el = yt(Wl.rockLight);
const T_ = yt(Wl.rockWarm);
const f2 = yt(Wl.moss);
const d2 = yt(Wl.cliffGrass);
const ON = yt(Wl.cliffGrassLight);
const BN = yt(9411154);
const HN = yt(7037254);
const E_ = 0.12;
const A_ = 0.85;
const ap = 1;

export type { CliffResult } from "./terrainMap";
import type { CliffResult } from "./terrainMap";
// $N (39944): build the cliff profile rows into the builder.
export function $N(
  builder: Be,
  poly: Vec2[],
  seed: number,
  opts: { niches?: Vec2[] } = {},
): CliffResult {
  const outline = roundedResampled(poly, 1.1, 0.85, (i) => nn(i, seed, 3));
  const rng = new Ke((seed * 7919 + 13) | 0);
  const count = outline.length;
  const marks: { col: number; groove: number; niche: number }[] = [];
  const points: { x: number; y: number }[] = [];
  let col = 0;
  let grooveCountdown = 1 + rng.int(4);
  for (let i = 0; i < count; i++) {
    const p = outline[i];
    if (grooveCountdown-- <= 0 && i > 0 && i < count - 1) {
      const prev = outline[i - 1];
      const next = outline[i + 1];
      const dPrev = Math.hypot(p.x - prev.x, p.z - prev.z) || 1;
      const dNext = Math.hypot(next.x - p.x, next.z - p.z) || 1;
      const insetP = Math.min(E_, dPrev * 0.3);
      const insetN = Math.min(E_, dNext * 0.3);
      points.push({ x: p.x + ((prev.x - p.x) / dPrev) * insetP, y: p.z + ((prev.z - p.z) / dPrev) * insetP });
      marks.push({ col, groove: 0, niche: 0 });
      points.push({ x: p.x, y: p.z });
      marks.push({ col, groove: 1, niche: 0 });
      col++;
      points.push({ x: p.x + ((next.x - p.x) / dNext) * insetN, y: p.z + ((next.z - p.z) / dNext) * insetN });
      marks.push({ col, groove: 0, niche: 0 });
      grooveCountdown = 1 + rng.int(4);
    } else {
      points.push({ x: p.x, y: p.z });
      marks.push({ col, groove: 0, niche: 0 });
    }
  }
  const cols = col + 1;
  const pts = Px(points);
  const n = pts.length;
  const depths = pts.map((p) => wallDepth(poly, p));
  let inradius = 0;
  for (const d of depths) inradius = Math.max(inradius, d.maxD);
  const kind = inradius < 2.62 ? "ridge" : nn(seed, 11, 5) < 0.5 ? "terrace" : "steep";
  const height = kind === "ridge" ? 1.75 + nn(seed, 7, 1) * 0.35 : 2.3 + Math.min(0.7, inradius * 0.13) + nn(seed, 7, 1) * 0.35;
  const nicheIdx: number[] = [];
  for (const niche of opts.niches ?? []) {
    let best = -1;
    let bestDist = 2.5;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(pts[i].x - niche.x, pts[i].z - niche.y);
      if (d < bestDist && depths[i].maxD > ap + 0.9) {
        bestDist = d;
        best = i;
      }
    }
    if (best < 0) continue;
    nicheIdx.push(best);
    for (let o = -3; o <= 3; o++) {
      const i = (best + o + n) % n;
      const w = Math.abs(o) <= 1 ? 1 : Math.abs(o) === 2 ? 0.65 : 0.2;
      marks[i].niche = Math.max(marks[i].niche, w);
    }
  }
  const colSpec: {
    inset: number;
    rimDy: number;
    ledgeY: number;
    shelf: number;
    tone: number;
    bare: boolean;
    moss: number;
    batter: number;
    groove: number;
  }[] = [];
  for (let i = 0; i < cols; i++) {
    const terrace = kind === "terrace";
    const ledge = rng.chance(terrace ? 0.15 : 0.35);
    colSpec.push({
      inset: rng.range(0, terrace ? 0.34 : 0.22),
      rimDy: (rng.next() - 0.5) * (kind === "ridge" ? 0.9 : 0.7),
      ledgeY: ledge ? rng.range(0.35, 0.6) : Mn(0.55, height * 0.68, rng.next()),
      shelf: ledge ? rng.range(0.02, 0.06) : terrace ? rng.range(0.25, 0.6) : rng.range(0.1, 0.3),
      tone: rng.range(0.86, 1.12),
      bare: rng.chance(0.28),
      moss: rng.next(),
      batter: rng.range(0, 0.16),
      groove: rng.range(0.08, 0.3),
    });
  }
  const rimY = (i: number): number => {
    const m = marks[i];
    const spec = colSpec[m.col];
    const jitter = (un(pts[i].s * 0.16, seed * 0.37, 2, seed) - 0.5) * 0.5;
    return height + spec.rimDy + jitter - m.groove * 0.14;
  };
  const keptLayers = M_.filter((d, i) => i < 3 || d < inradius - 0.25 || i === M_.length - 1);
  const layers = 7 + keptLayers.length;
  loft(
    builder,
    pts,
    true,
    layers,
    (p, i, layer): { t: number; y: number; color: Rgb; ao: number; tex: number } => {
      const depth = depths[i];
      const m = marks[i];
      const spec = colSpec[m.col];
      const groove = m.groove;
      const niche = m.niche;
      const jitterY = (nn(i * 7 + layer, seed, 41) - 0.5) * 0.13 * (1 - niche);
      const jitterX = (nn(i * 5 + layer, seed, 43) - 0.5) * 0.16 * (1 - niche);
      const g = spec.groove;
      const top = rimY(i);
      const ledge = Mn(spec.ledgeY, A_, niche);
      const inset = 0.1 + Mn(spec.shelf, ap, niche) + spec.inset * (1 - niche) + groove * g;
      const baseInset = Math.max(Gc, inset + 0.3 + spec.batter);
      let t: number;
      let y: number;
      let color: Rgb;
      let ao = 1;
      let tex = 1;
      switch (layer) {
        case 0:
          t = 0;
          y = -0.05;
          color = Pt(S_, fd, 0.25);
          ao = 0.62;
          break;
        case 1:
          t = 0.05 + Math.max(0, jitterY) + groove * g;
          y = ledge - 0.13 + jitterX * 0.5;
          color = Pt(S_, el, 0.42);
          ao = 0.92 - groove * 0.3;
          break;
        case 2:
          t = 0.1 + groove * g;
          y = ledge;
          color = Pt(fd, el, 0.6);
          ao = 1 - groove * 0.35;
          break;
        case 3:
          t = inset - 0.03;
          y = ledge + 0.04;
          color = Pt(Pt(fd, el, 0.45), f2, ci(0.35, 0.8, spec.moss) * 0.6 * (1 - niche));
          ao = 0.72 - groove * 0.15;
          tex = 0.75;
          break;
        case 4:
          t = inset + 0.03 + jitterY + spec.batter * 0.5;
          y = Mn(ledge, top, 0.5) + jitterX;
          color = Pt(fd, el, 0.3);
          ao = 0.95 - groove * 0.35;
          break;
        case 5:
          t = inset + 0.07 + jitterY * 0.6 + spec.batter;
          y = top - 0.2;
          color = Pt(fd, el, spec.bare ? 0.7 : 0.45);
          ao = 1 - groove * 0.4;
          break;
        case 6:
          t = inset + 0.2 + spec.batter;
          y = top - 0.03;
          color = spec.bare ? Pt(el, T_, 0.7) : Pt(f2, d2, 0.45);
          ao = 1 - groove * 0.4;
          tex = spec.bare ? 1 : 0.35;
          break;
        default: {
          const idx = layer - 7;
          t = idx === 0 ? baseInset : Math.max(keptLayers[idx], baseInset + idx * 0.12);
          const dist = Math.min(t, depth.maxD);
          const px = p.x + p.nx * dist * depth.k;
          const pz = p.z + p.nz * dist * depth.k;
          const mixK = ci(0, 1, (dist - Gc) / Math.max(0.25, Math.min(1.8, depth.maxD - Gc)));
          y = Mn(top, height, mixK) + rampK(dist);
          const n1 = un(px * 0.22, pz * 0.22, 2, seed);
          const n2 = un(px * 0.5 + 7.1, pz * 0.5 + 1.3, 2, seed + 3);
          let grass = Pt(d2, ON, ci(0.3, 0.7, n1));
          grass = Pt(grass, BN, ci(0.58, 0.8, n2) * 0.6);
          grass = Pt(grass, HN, ci(0.7, 0.85, 1 - n2) * ci(0.5, 0.7, n1) * 0.55);
          const up = Math.min(1, (dist - Gc) / 0.7);
          color = spec.bare ? Pt(Pt(el, T_, 0.5), grass, 0.45 + 0.55 * up) : Pt(Pt(f2, d2, 0.6), grass, up);
          tex = spec.bare ? 0.4 + (1 - up) * 0.4 : 0.4;
          ao = idx === 0 ? 1 - groove * 0.3 : 1;
          return { t: dist * depth.k, y, color: idx === 0 ? Ht(color, spec.tone) : color, ao, tex };
        }
      }
      return { t: Math.min(t, depth.maxD) * depth.k, y, color: Ht(color, spec.tone * (1 - groove * 0.22)), ao, tex };
    },
    (layer) => (layer < 6 ? 0 : Lx),
  );
  const rim: CliffResult["rim"] = [];
  for (let i = 0; i < n; i++) {
    const m = marks[i];
    if (m.groove) continue;
    const spec = colSpec[m.col];
    const p = pts[i];
    const inset = 0.1 + Mn(spec.shelf, ap, m.niche) + spec.inset * (1 - m.niche) + spec.batter;
    rim.push({
      x: p.x,
      z: p.z,
      ox: -p.nx,
      oz: -p.nz,
      y: rimY(i),
      inset: (inset + 0.2) * depths[i].k,
      bare: spec.bare || m.niche > 0.1,
    });
  }
  const niches = nicheIdx.map((i) => {
    const p = pts[i];
    const inset = 0.1 + ap * 0.5;
    return {
      x: p.x + p.nx * inset * depths[i].k,
      y: A_ + 0.04,
      z: p.z + p.nz * inset * depths[i].k,
      ox: -p.nx,
      oz: -p.nz,
    };
  });
  return { poly, kind, height, inradius, topY: (d: number) => height + rampK(d), rim, niches };
}

// JF (44337): pick up to 3 wall-edge spots per wall for props (steles/lamps).
const QF = 9;

export function JF(ctx: qz): Vec2[][] {
  const map = ctx.map;
  const result: Vec2[][] = map.walls.map(() => []);
  map.walls.forEach((poly, wi) => {
    const candidates: { p: Vec2; score: number }[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 6.5) continue;
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      let nx = uy;
      let ny = -ux;
      if (
        yo({ x: (a.x + b.x) / 2 + nx * 0.2, y: (a.y + b.y) / 2 + ny * 0.2 }, poly)
      ) {
        nx = -nx;
        ny = -ny;
      }
      if (ny < -0.35) continue;
      for (let s = 2.6; s <= len - 2.6; s += 1.3) {
        const p = { x: a.x + ux * s, y: a.y + uy * s };
        const ox = p.x + nx * 1.2;
        const oy = p.y + ny * 1.2;
        if (
          ctx.riverDist(ox, oy) < 1.5 ||
          ctx.baseDist(ox, oy) < 2 ||
          ctx.padDist(ox, oy) < 1 ||
          ctx.bushDist(ox, oy) < 0.5 ||
          ctx.boundDist(p.x, p.y) < 3
        )
          continue;
        const lane = ctx.laneDist(ox, oy);
        const camp = ctx.campDist(ox, oy);
        let score = 0;
        if (lane > -0.5 && lane < 7) score = 2 - lane * 0.15;
        else if (camp < 7) score = 1 - camp * 0.05;
        if (score <= 0) continue;
        score += ny * 0.4 + nn(Math.round(p.x * 3), Math.round(p.y * 3), 17) * 0.3;
        candidates.push({ p, score });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    let taken = 0;
    for (const c of candidates) {
      if (taken >= 3) break;
      if (result.some((r) => r.some((p) => Math.hypot(p.x - c.p.x, p.y - c.p.y) < QF))) continue;
      result[wi].push(c.p);
      taken++;
    }
  });
  return result;
}
