// The racing line, built once per module from a polyline: minimum-curvature smoothing held inside the road
// corridor, the corner-speed cap read off its radius, braking baked backwards so a cap reads "slow here by now".
// Shared by the arcade bot driver (scripts/bot-drive.js). Units m, m/s.
const cl = (v, a, b) => Math.max(a, Math.min(b, v));

export function buildPath(pts, closed, halfW, L, vmax) {
  const DS = L.step;
  const C = [], SEG = [], n = pts.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n], k = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / DS));
    for (let j = 0; j < k; j++) { C.push({ x: a.x + ((b.x - a.x) * j) / k, z: a.z + ((b.z - a.z) * j) / k }); SEG.push(i); }
  }
  if (!closed) { C.push({ ...pts[n - 1] }); SEG.push(segs - 1); }
  const N = C.length, idx = (i) => (closed ? ((i % N) + N) % N : cl(i, 0, N - 1));
  const nx = new Float32Array(N), nz = new Float32Array(N), off = new Float32Array(N), cap = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = C[idx(i - 2)], b = C[idx(i + 2)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    nx[i] = -(b.z - a.z) / d; nz[i] = (b.x - a.x) / d; // right-hand normal
  }
  const maxOff = Math.max(0, halfW - L.margin);
  const X = Float64Array.from(C, (c) => c.x), Z = Float64Array.from(C, (c) => c.z);
  const near = (i, x, z) => {
    let best = null;
    for (let d = -1; d <= 1; d++) {
      let g = SEG[i] + d; if (closed) g = ((g % segs) + segs) % segs; else if (g < 0 || g >= segs) continue;
      const a = pts[g], b = pts[(g + 1) % n], dx = b.x - a.x, dz = b.z - a.z;
      const t = cl(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1), px = a.x + dx * t, pz = a.z + dz * t, dd = Math.hypot(x - px, z - pz);
      if (!best || dd < best.d) best = { d: dd, px, pz };
    }
    return best;
  };
  for (let it = 0; it < L.iterations; it++) for (let i = 0; i < N; i++) {
    if (!closed && (i < 2 || i > N - 3)) continue;
    const a = idx(i - 2), b = idx(i - 1), c = idx(i + 1), d = idx(i + 2);
    X[i] += ((-X[a] + 4 * X[b] + 4 * X[c] - X[d]) / 6 - X[i]) * L.relax;
    Z[i] += ((-Z[a] + 4 * Z[b] + 4 * Z[c] - Z[d]) / 6 - Z[i]) * L.relax;
    const q = near(i, X[i], Z[i]);
    if (q && q.d > maxOff) { X[i] = q.px + ((X[i] - q.px) * maxOff) / q.d; Z[i] = q.pz + ((Z[i] - q.pz) * maxOff) / q.d; }
  }
  for (let i = 0; i < N; i++) if (!Number.isFinite(X[i]) || !Number.isFinite(Z[i])) { X[i] = C[i].x; Z[i] = C[i].z; }
  for (let i = 0; i < N; i++) off[i] = cl((X[i] - C[i].x) * nx[i] + (Z[i] - C[i].z) * nz[i], -maxOff, maxOff);
  const S = L.curveSpan;
  for (let i = 0; i < N; i++) {
    const a = idx(i - S), b = idx(i + S);
    const A = Math.hypot(X[i] - X[b], Z[i] - Z[b]), B = Math.hypot(X[a] - X[b], Z[a] - Z[b]), Cc = Math.hypot(X[a] - X[i], Z[a] - Z[i]);
    const area = Math.abs((X[i] - X[a]) * (Z[b] - Z[a]) - (Z[i] - Z[a]) * (X[b] - X[a])) / 2;
    const R = area < 1e-6 ? 1e4 : (A * B * Cc) / (4 * area);
    const cv = Math.min(vmax, Math.sqrt(L.latAccel * R));
    cap[i] = Number.isFinite(cv) ? cv : 12;
  }
  for (let pass = 0; pass < (closed ? 2 : 1); pass++) for (let i = N - 2 + (closed ? 1 : 0); i >= 0; i--) {
    const j = idx(i + 1); cap[i] = Math.min(cap[i], Math.sqrt(cap[j] * cap[j] + 2 * L.brake * DS));
  }
  return { C, nx, nz, off, cap, N, closed, maxOff, halfW, idx, DS, len: closed ? N * DS : (N - 1) * DS };
}

// nearest sample: a window around the hint, the whole path when lost. lat = m right of the centreline
export function project(path, p, hint) {
  const { C, N, idx } = path;
  let bi = 0, bd = Infinity;
  const scan = (from, to) => { for (let k = from; k <= to; k++) { const i = idx(k), d = (C[i].x - p.x) ** 2 + (C[i].z - p.z) ** 2; if (d < bd) { bd = d; bi = i; } } };
  if (hint != null) scan(hint - 20, hint + 30);
  if (hint == null || bd > 225) { bd = Infinity; scan(0, N - 1); }
  const lat = (p.x - C[bi].x) * path.nx[bi] + (p.z - C[bi].z) * path.nz[bi];
  return { i: bi, d: Math.sqrt(bd), lat };
}

// a point u metres along the path, interpolated: centreline x,z, right normal, line offset, cap
export function sampleAt(path, u) {
  const { C, N, DS } = path;
  let f = u / DS;
  if (path.closed) f = ((f % N) + N) % N; else f = cl(f, 0, N - 1.0001);
  const i = Math.floor(f), j = path.closed ? (i + 1) % N : Math.min(N - 1, i + 1), t = f - i;
  const lerp = (a, b) => a + (b - a) * t;
  let nx = lerp(path.nx[i], path.nx[j]), nz = lerp(path.nz[i], path.nz[j]); const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
  return { x: lerp(C[i].x, C[j].x), z: lerp(C[i].z, C[j].z), nx, nz, off: lerp(path.off[i], path.off[j]), cap: lerp(path.cap[i], path.cap[j]) };
}
