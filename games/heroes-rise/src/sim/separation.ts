import type { Sim, Unit } from "./types";

const SEP_DIST_FACTOR = 0.85;
const PUSH_FACTOR = 0.5;
const PUSH_CAP = 0.12;
const GOLDEN_ANGLE = 2.399963;

function separable(u: Unit): boolean {
  return u.alive && u.kind !== "tower" && u.kind !== "core" && u.rt.dash === null;
}

/**
 * Pairwise push apart (original `hW`, bundle 73404). Only pairs with
 * `l.id > a.id` are processed; immovable units (weight 0) receive no push;
 * total push per unit is capped at 0.12/tick.
 */
export function separation(sim: Sim): void {
  const units = sim.units;
  const grid = sim.grid;
  const scratch: Unit[] = [];
  for (let i = 0; i < units.length; i++) {
    const a = units[i];
    if (!separable(a)) continue;
    const count = grid.query(a.pos.x, a.pos.y, a.radius, scratch);
    for (let j = 0; j < count; j++) {
      const b = scratch[j];
      if (b.id <= a.id || !separable(b)) continue;
      const wa = a.rt.weight;
      const wb = b.rt.weight;
      if (wa === 0 && wb === 0) continue;
      let dx = a.pos.x - b.pos.x;
      let dy = a.pos.y - b.pos.y;
      const minDist = (a.radius + b.radius) * SEP_DIST_FACTOR;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist * minDist) continue;
      let d = Math.sqrt(d2);
      if (d < 1e-4) {
        const angle = (a.id * GOLDEN_ANGLE + b.id) % (Math.PI * 2);
        dx = Math.cos(angle);
        dy = Math.sin(angle);
        d = 1;
      }
      const overlap = (minDist - d) * PUSH_FACTOR;
      const shareB = wa === 0 ? 0 : wb === 0 ? 1 : wb / (wa + wb);
      const shareA = wb === 0 ? 0 : wa === 0 ? 1 : wa / (wa + wb);
      const nx = dx / d;
      const ny = dy / d;
      a.rt.pushX += nx * overlap * shareB;
      a.rt.pushY += ny * overlap * shareB;
      b.rt.pushX -= nx * overlap * shareA;
      b.rt.pushY -= ny * overlap * shareA;
    }
  }
  const nav = sim.nav;
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const rt = u.rt;
    if (rt.pushX === 0 && rt.pushY === 0) continue;
    let px = rt.pushX;
    let py = rt.pushY;
    rt.pushX = 0;
    rt.pushY = 0;
    if (!u.alive) continue;
    const len = Math.hypot(px, py);
    if (len > PUSH_CAP) {
      px = (px / len) * PUSH_CAP;
      py = (py / len) * PUSH_CAP;
    }
    nav.moveWithCollision(u.pos, px, py, rt.navR);
  }
}
