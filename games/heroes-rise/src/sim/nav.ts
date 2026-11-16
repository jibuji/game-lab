import type { MapRT, Vec } from "./types";

const NAV_SPAN = 58;
const CELL = 0.5;
const CELL_PER_UNIT = 2;
const CLEAR_MARGIN = 0.06;
const HEURISTIC_WEIGHT = 1.12;
const MOVE_SUBSTEP = 0.3;
const OBSTACLE_PAD = 6;
const MAX_EXPANSIONS = 4e4;
const SQRT2 = Math.SQRT2;

function clearanceField(map: MapRT, n: number): Float32Array {
  const field = new Float32Array(n * n);
  const walls = map.walls;
  const bbs = walls.map((poly) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of poly) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX, minY, maxX, maxY };
  });
  const point = { x: 0, y: 0 };
  for (let row = 0; row < n; row++) {
    const y = -NAV_SPAN + row * CELL;
    for (let col = 0; col < n; col++) {
      const x = -NAV_SPAN + col * CELL;
      let c = Math.min(map.bound - Math.abs(x), map.bound - Math.abs(y), OBSTACLE_PAD);
      point.x = x;
      point.y = y;
      for (let w = 0; w < walls.length; w++) {
        const bb = bbs[w];
        const ox = Math.max(bb.minX - x, 0, x - bb.maxX);
        const oy = Math.max(bb.minY - y, 0, y - bb.maxY);
        if ((ox > 0 || oy > 0) && Math.hypot(ox, oy) >= c) continue;
        const d = pointPolyDistStatic(point, walls[w]);
        const signed = pointInPolyStatic(point, walls[w]) ? -d : d;
        if (signed < c) c = signed;
      }
      field[row * n + col] = c;
    }
  }
  return field;
}

// Local copies of the map geometry helpers (same math, avoids an import cycle).
function pointInPolyStatic(p: { x: number; y: number }, poly: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function pointPolyDistStatic(p: { x: number; y: number }, poly: Vec[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const b = poly[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
  }
  return best;
}

const fieldCache = new Map<string, Float32Array>();

/**
 * Clearance field over a 0.5-unit grid spanning +-58 plus A* pathfinding,
 * ported from the original `NV`/`zV` (bundle 71958-72308).
 */
export class Nav {
  n: number;
  clear: Float32Array;
  base: Float32Array;
  obstacles: { id: number; x: number; y: number; r: number }[] = [];
  gScore: Float32Array;
  parent: Int32Array;
  opened: Uint32Array;
  closed: Uint32Array;
  heapNode: Int32Array;
  heapKey: Float32Array;
  heapSize = 0;
  gen = 0;
  nodeBuf: Int32Array;
  gx = 0;
  gy = 0;
  stats = { searches: 0, expansions: 0 };
  lastPathPartial = false;

  constructor(map: MapRT) {
    const n = Math.round((NAV_SPAN * 2) / CELL) + 1;
    this.n = n;
    const key = `${map.bound}|${JSON.stringify(map.walls)}`;
    let field = fieldCache.get(key);
    if (!field) {
      field = clearanceField(map, n);
      fieldCache.set(key, field);
    }
    this.base = field;
    this.clear = new Float32Array(this.base);
    const size = n * n;
    this.gScore = new Float32Array(size);
    this.parent = new Int32Array(size);
    this.opened = new Uint32Array(size);
    this.closed = new Uint32Array(size);
    this.heapNode = new Int32Array(size * 2);
    this.heapKey = new Float32Array(size * 2);
    this.nodeBuf = new Int32Array(size);
  }

  sample(field: Float32Array, x: number, y: number): number {
    const n = this.n;
    let fx = (x + NAV_SPAN) * CELL_PER_UNIT;
    let fy = (y + NAV_SPAN) * CELL_PER_UNIT;
    if (fx < 0) fx = 0;
    else if (fx > n - 1) fx = n - 1;
    if (fy < 0) fy = 0;
    else if (fy > n - 1) fy = n - 1;
    let ix = fx | 0;
    let iy = fy | 0;
    if (ix > n - 2) ix = n - 2;
    if (iy > n - 2) iy = n - 2;
    const dx = fx - ix;
    const dy = fy - iy;
    const idx = iy * n + ix;
    const a = field[idx];
    const b = field[idx + 1];
    const c = field[idx + n];
    const d = field[idx + n + 1];
    return (a + (b - a) * dx) * (1 - dy) + (c + (d - c) * dx) * dy;
  }

  clearanceAt(x: number, y: number): number {
    return this.sample(this.clear, x, y);
  }
  isFree(x: number, y: number, r: number): boolean {
    return this.sample(this.clear, x, y) >= r;
  }
  isFreeTerrain(x: number, y: number, r: number): boolean {
    return this.sample(this.base, x, y) >= r;
  }

  gradient(x: number, y: number): void {
    const field = this.clear;
    const dx = this.sample(field, x + 0.25, y) - this.sample(field, x - 0.25, y);
    const dy = this.sample(field, x, y + 0.25) - this.sample(field, x, y - 0.25);
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
      this.gx = 0;
      this.gy = 0;
    } else {
      this.gx = dx / len;
      this.gy = dy / len;
    }
  }

  trace(field: Float32Array, x: number, y: number, tx: number, ty: number, r: number): boolean {
    const dx = tx - x;
    const dy = ty - y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return this.sample(field, x, y) >= r;
    const ux = dx / len;
    const uy = dy / len;
    let s = 0;
    for (;;) {
      const c = this.sample(field, x + ux * s, y + uy * s);
      if (c < r) return false;
      if (s >= len) return true;
      const step = (c - r) * 0.9;
      s += step > 0.2 ? step : 0.2;
      if (s > len) s = len;
    }
  }

  segmentFree(x0: number, y0: number, x1: number, y1: number, r: number): boolean {
    return this.trace(this.clear, x0, y0, x1, y1, r);
  }
  lineOfSight(x0: number, y0: number, x1: number, y1: number): boolean {
    return this.trace(this.base, x0, y0, x1, y1, 0);
  }

  stamp(obs: { id: number; x: number; y: number; r: number }, row0: number, col0: number, row1: number, col1: number): void {
    const n = this.n;
    const rr = obs.r + OBSTACLE_PAD;
    const c0 = Math.max(col0, Math.floor((obs.x - rr + NAV_SPAN) * CELL_PER_UNIT));
    const c1 = Math.min(col1, Math.ceil((obs.x + rr + NAV_SPAN) * CELL_PER_UNIT));
    const r0 = Math.max(row0, Math.floor((obs.y - rr + NAV_SPAN) * CELL_PER_UNIT));
    const r1 = Math.min(row1, Math.ceil((obs.y + rr + NAV_SPAN) * CELL_PER_UNIT));
    for (let row = r0; row <= r1; row++) {
      const dy = -NAV_SPAN + row * CELL - obs.y;
      for (let col = c0; col <= c1; col++) {
        const dx = -NAV_SPAN + col * CELL - obs.x;
        const d = Math.hypot(dx, dy) - obs.r;
        const idx = row * n + col;
        if (d < this.clear[idx]) this.clear[idx] = d;
      }
    }
  }

  addObstacle(id: number, x: number, y: number, r: number): void {
    const obs = { id, x, y, r };
    this.obstacles.push(obs);
    this.stamp(obs, 0, 0, this.n - 1, this.n - 1);
  }

  removeObstacle(id: number): void {
    const idx = this.obstacles.findIndex((o) => o.id === id);
    if (idx < 0) return;
    const obs = this.obstacles[idx];
    this.obstacles.splice(idx, 1);
    const n = this.n;
    const rr = obs.r + OBSTACLE_PAD;
    const c0 = Math.max(0, Math.floor((obs.x - rr + NAV_SPAN) * CELL_PER_UNIT));
    const c1 = Math.min(n - 1, Math.ceil((obs.x + rr + NAV_SPAN) * CELL_PER_UNIT));
    const r0 = Math.max(0, Math.floor((obs.y - rr + NAV_SPAN) * CELL_PER_UNIT));
    const r1 = Math.min(n - 1, Math.ceil((obs.y + rr + NAV_SPAN) * CELL_PER_UNIT));
    for (let row = r0; row <= r1; row++) {
      const base = row * n;
      for (let col = c0; col <= c1; col++) this.clear[base + col] = this.base[base + col];
    }
    for (const o of this.obstacles) this.stamp(o, r0, c0, r1, c1);
  }

  moveWithCollision(pos: Vec, dx: number, dy: number, r: number): boolean {
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) return false;
    const steps = len > MOVE_SUBSTEP ? Math.ceil(len / MOVE_SUBSTEP) : 1;
    const sx = dx / steps;
    const sy = dy / steps;
    let moved = false;
    for (let i = 0; i < steps && this.stepOnce(pos, sx, sy, r); i++) moved = true;
    return moved;
  }

  stepOnce(pos: Vec, dx: number, dy: number, r: number): boolean {
    const field = this.clear;
    let nx = pos.x + dx;
    let ny = pos.y + dy;
    let c = this.sample(field, nx, ny);
    if (c >= r) {
      pos.x = nx;
      pos.y = ny;
      return true;
    }
    for (let i = 0; i < 3; i++) {
      this.gradient(nx, ny);
      if (this.gx === 0 && this.gy === 0) break;
      const push = r - c + 0.004;
      nx += this.gx * push;
      ny += this.gy * push;
      c = this.sample(field, nx, ny);
      if (c >= r) {
        pos.x = nx;
        pos.y = ny;
        return true;
      }
    }
    if (dx !== 0 && this.sample(field, pos.x + dx, pos.y) >= r) {
      pos.x += dx;
      return true;
    }
    if (dy !== 0 && this.sample(field, pos.x, pos.y + dy) >= r) {
      pos.y += dy;
      return true;
    }
    return false;
  }

  moveStraight(pos: Vec, dx: number, dy: number, dist: number, r: number): number {
    const field = this.clear;
    const need = r - 0.05;
    let s = 0;
    for (;;) {
      const step = Math.min(0.2, dist - s);
      if (step <= 0) break;
      if (this.sample(field, pos.x + dx * (s + step), pos.y + dy * (s + step)) < need) break;
      s += step;
    }
    pos.x += dx * s;
    pos.y += dy * s;
    return s;
  }

  nearestNode(x: number, y: number, r: number, rings: number): number {
    const n = this.n;
    const field = this.clear;
    let cx = Math.round((x + NAV_SPAN) * CELL_PER_UNIT);
    let cy = Math.round((y + NAV_SPAN) * CELL_PER_UNIT);
    if (cx < 0) cx = 0;
    else if (cx > n - 1) cx = n - 1;
    if (cy < 0) cy = 0;
    else if (cy > n - 1) cy = n - 1;
    if (field[cy * n + cx] >= r) return cy * n + cx;
    let best = -1;
    let bestD = Infinity;
    let foundRing = -1;
    for (let ring = 1; ring <= rings && !(foundRing >= 0 && ring > foundRing + 2); ring++) {
      const x0 = cx - ring;
      const x1 = cx + ring;
      const y0 = cy - ring;
      const y1 = cy + ring;
      for (let row = y0; row <= y1; row++) {
        if (row < 0 || row >= n) continue;
        const step = row === y0 || row === y1 ? 1 : x1 - x0;
        for (let col = x0; col <= x1; col += step) {
          if (col < 0 || col >= n) continue;
          const idx = row * n + col;
          if (field[idx] < r) continue;
          const dx = -NAV_SPAN + col * CELL - x;
          const dy = -NAV_SPAN + row * CELL - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD) {
            bestD = d2;
            best = idx;
            if (foundRing < 0) foundRing = ring;
          }
        }
      }
    }
    return best;
  }

  nearestFree(x: number, y: number, r: number, out: Vec, maxDist = 12): boolean {
    if (this.sample(this.clear, x, y) >= r) {
      out.x = x;
      out.y = y;
      return true;
    }
    const node = this.nearestNode(x, y, r + 0.02, Math.ceil(maxDist * CELL_PER_UNIT));
    if (node < 0) return false;
    out.x = -NAV_SPAN + (node % this.n) * CELL;
    out.y = -NAV_SPAN + Math.floor(node / this.n) * CELL;
    return true;
  }

  heapPush(node: number, key: number): void {
    const nodes = this.heapNode;
    const keys = this.heapKey;
    let i = this.heapSize++;
    for (; i > 0;) {
      const parent = (i - 1) >> 1;
      if (keys[parent] <= key) break;
      nodes[i] = nodes[parent];
      keys[i] = keys[parent];
      i = parent;
    }
    nodes[i] = node;
    keys[i] = key;
  }

  heapPop(): number {
    const nodes = this.heapNode;
    const keys = this.heapKey;
    const top = nodes[0];
    const last = --this.heapSize;
    if (last > 0) {
      const node = nodes[last];
      const key = keys[last];
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= last) break;
        if (child + 1 < last && keys[child + 1] < keys[child]) child++;
        if (keys[child] >= key) break;
        nodes[i] = nodes[child];
        keys[i] = keys[child];
        i = child;
      }
      nodes[i] = node;
      keys[i] = key;
    }
    return top;
  }

  findPath(x0: number, y0: number, x1: number, y1: number, r: number, avoid?: { x: number; y: number; r: number }[] | null, weight = HEURISTIC_WEIGHT): Vec[] | null {
    const n = this.n;
    const field = this.clear;
    const need = r + CLEAR_MARGIN;
    const blocked = avoid && avoid.length > 0 ? avoid : null;
    const start = this.nearestNode(x0, y0, need, 8);
    const goal = this.nearestNode(x1, y1, need, 40);
    if (start < 0 || goal < 0) return null;
    this.stats.searches++;
    const gx = goal % n;
    const gy = (goal / n) | 0;
    const gen = ++this.gen;
    const g = this.gScore;
    const parent = this.parent;
    const opened = this.opened;
    const closed = this.closed;
    const heapCap = this.heapNode.length - 8;
    this.heapSize = 0;
    g[start] = 0;
    parent[start] = -1;
    opened[start] = gen;
    this.heapPush(start, 0);
    let reached = start === goal;
    let bestNode = start;
    let bestH = Infinity;
    let expansions = 0;
    for (; !reached && this.heapSize > 0;) {
      const node = this.heapPop();
      if (closed[node] === gen) continue;
      closed[node] = gen;
      if (node === goal) {
        reached = true;
        break;
      }
      if (++expansions > MAX_EXPANSIONS || this.heapSize > heapCap) break;
      const col = node % n;
      const row = (node / n) | 0;
      const score = g[node];
      for (let drow = -1; drow <= 1; drow++) {
        const nrow = row + drow;
        if (nrow < 0 || nrow >= n) continue;
        for (let dcol = -1; dcol <= 1; dcol++) {
          if (dcol === 0 && drow === 0) continue;
          const ncol = col + dcol;
          if (ncol < 0 || ncol >= n) continue;
          const next = nrow * n + ncol;
          if (closed[next] === gen || field[next] < need || (blocked && pointInCircles(blocked, -NAV_SPAN + ncol * CELL, -NAV_SPAN + nrow * CELL))) continue;
          const diag = dcol !== 0 && drow !== 0;
          if (diag && (field[row * n + ncol] < need || field[nrow * n + col] < need)) continue;
          const nscore = score + (diag ? SQRT2 : 1);
          if (opened[next] === gen && nscore >= g[next]) continue;
          g[next] = nscore;
          parent[next] = node;
          opened[next] = gen;
          const dc = ncol > gx ? ncol - gx : gx - ncol;
          const dr = nrow > gy ? nrow - gy : gy - nrow;
          const h = dc > dr ? dc + dr * (SQRT2 - 1) : dr + dc * (SQRT2 - 1);
          if (h < bestH) {
            bestH = h;
            bestNode = next;
          }
          this.heapPush(next, nscore + h * weight);
        }
      }
    }
    this.stats.expansions += expansions;
    this.lastPathPartial = !reached;
    const buf = this.nodeBuf;
    let depth = 0;
    for (let node = reached ? goal : bestNode; node >= 0; node = parent[node]) buf[depth++] = node;
    const cells: Vec[] = [];
    for (let i = depth - 1; i >= 0; i--) {
      const node = buf[i];
      cells.push({ x: -NAV_SPAN + (node % n) * CELL, y: -NAV_SPAN + ((node / n) | 0) * CELL });
    }
    if (reached && this.sample(field, x1, y1) >= r) {
      const last = cells[cells.length - 1];
      if (this.trace(field, last.x, last.y, x1, y1, r)) cells.push({ x: x1, y: y1 });
    }
    // String-pulling: keep the farthest cell still reachable in a straight line.
    const out: Vec[] = [];
    let ax = x0;
    let ay = y0;
    let i = 0;
    const len = cells.length;
    for (; i < len;) {
      let far = i;
      for (let j = i + 1; j < len; j++) {
        if (!this.trace(field, ax, ay, cells[j].x, cells[j].y, need) || (blocked && segBlockedByCircles(blocked, ax, ay, cells[j].x, cells[j].y))) break;
        far = j;
      }
      out.push(cells[far]);
      ax = cells[far].x;
      ay = cells[far].y;
      i = far + 1;
    }
    return out;
  }
}

function pointInCircles(circles: { x: number; y: number; r: number }[], x: number, y: number): boolean {
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const dx = x - c.x;
    const dy = y - c.y;
    if (dx * dx + dy * dy < c.r * c.r) return true;
  }
  return false;
}

/** Does the segment cross any avoid circle (original `$k`, bundle 72320)? */
export function segBlockedByCircles(circles: { x: number; y: number; r: number }[], x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    let t = len2 > 1e-9 ? ((c.x - x0) * dx + (c.y - y0) * dy) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = x0 + dx * t - c.x;
    const py = y0 + dy * t - c.y;
    if (px * px + py * py < c.r * c.r) return true;
  }
  return false;
}
