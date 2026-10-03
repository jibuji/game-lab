// Track geometry the race lane reads (and any lane may import): the closed loop of track.yml plus its
// shortcuts as segments, the nearest point on them with the driving tangent, and the start line's frame.
import TRACK from "./data/track.yml";

export const POINTS = TRACK.points.map(([x, z]) => ({ x, z }));
const SEGS = [];
for (let i = 0; i < POINTS.length; i++) SEGS.push([POINTS[i], POINTS[(i + 1) % POINTS.length], "loop", i]);
for (const sc of TRACK.shortcuts ?? []) {
  const pts = sc.points.map(([x, z]) => ({ x, z }));
  for (let i = 0; i < pts.length - 1; i++) SEGS.push([pts[i], pts[i + 1], sc.name, i]);
}

export function dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

// nearest segment of the loop or a shortcut: { d (m off the centreline), tx, tz (unit driving direction), on, seg }
export function nearestOnTrack(p) {
  let best = null;
  for (const [a, b, on, seg] of SEGS) {
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
    const d = Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
    if (!best || d < best.d) { const L = Math.sqrt(L2); best = { d, tx: dx / L, tz: dz / L, on, seg, t, px: a.x + dx * t, pz: a.z + dz * t }; }
  }
  return best;
}

// the start/finish line's frame: along > 0 is past the line in the driving direction, lateral is m off its centre
export function lineFrame(p) {
  const s = TRACK.startLine, y = ((s.yaw ?? 0) * Math.PI) / 180;
  const fx = -Math.sin(y), fz = -Math.cos(y), rx = -fz, rz = fx;
  const dx = p.x - s.x, dz = p.z - s.z;
  return { along: dx * fx + dz * fz, lateral: dx * rx + dz * rz };
}

// arc length along the loop (0 at points[0]); a shortcut maps onto the stretch of loop it replaces
const CUM = [0];
for (let i = 0; i < POINTS.length; i++) CUM.push(CUM[i] + dist(POINTS[i], POINTS[(i + 1) % POINTS.length]));
export const LOOP_LEN = CUM[POINTS.length];
const wrap = (s) => ((s % LOOP_LEN) + LOOP_LEN) % LOOP_LEN;
const CUTS = {};
for (const sc of TRACK.shortcuts ?? []) {
  const pts = sc.points.map(([x, z]) => ({ x, z })), cum = [0];
  for (let i = 0; i < pts.length - 1; i++) cum.push(cum[i] + dist(pts[i], pts[i + 1]));
  const from = CUM[sc.from], to = CUM[sc.to] < from ? CUM[sc.to] + LOOP_LEN : CUM[sc.to];
  CUTS[sc.name] = { pts, cum, total: cum.at(-1) || 1, from, span: to - from };
}
// { s: loop arc of p, d: m off the centreline, px, pz: the centreline point, tx, tz: driving direction, on }
export function trackProgress(p) {
  const n = nearestOnTrack(p);
  let s;
  if (n.on === "loop") s = CUM[n.seg] + n.t * (CUM[n.seg + 1] - CUM[n.seg]);
  else { const c = CUTS[n.on]; s = c.from + ((c.cum[n.seg] + n.t * (c.cum[n.seg + 1] - c.cum[n.seg])) / c.total) * c.span; }
  return { ...n, s: wrap(s) };
}
export function arcOfPoint(i) { return CUM[i]; }
export const LINE_S = trackProgress(TRACK.startLine).s;
// metres past the start/finish line, 0..LOOP_LEN
export function lapArc(s) { return wrap(s - LINE_S); }
