import { vision } from "../data/index";
import { pointInPoly } from "./map";
import type { MapRT, Sim, Unit, Vec } from "./types";

/** Bush index containing the point, or -1 (original `qk`). */
export function bushAt(map: MapRT, p: Vec): number {
  for (let i = 0; i < map.bushesBB.length; i++) {
    const bb = map.bushesBB[i];
    if (p.x < bb.minX || p.x > bb.maxX || p.y < bb.minY || p.y > bb.maxY) continue;
    if (pointInPoly(p, map.bushes[i])) return i;
  }
  return -1;
}

/** Vision update, every 6 ticks (original `x6`, bundle 72429). */
export function updateVision(sim: Sim): void {
  const units = sim.units;
  const map = sim.map;
  const now = sim.state.time;
  const bushReveal2 = vision.bushReveal * vision.bushReveal;
  for (const u of units) {
    if (u.kind === "hero" || u.kind === "minion" || u.kind === "monster") u.bushId = u.alive ? bushAt(map, u.pos) : -1;
  }
  for (const team of [0, 1] as const) {
    const observers: Unit[] = [];
    for (const u of units) if (u.alive && u.team === team && u.rt.sight > 0) observers.push(u);
    for (const u of units) {
      if (u.team === team || u.kind === "tower" || u.kind === "core" || u.kind === "monster" || !u.alive) {
        u.visible[team] = true;
        continue;
      }
      const hiddenInBush = u.bushId >= 0 && u.rt.revealUntil <= now;
      const ux = u.pos.x;
      const uy = u.pos.y;
      let seen = false;
      for (const obs of observers) {
        const dx = obs.pos.x - ux;
        const dy = obs.pos.y - uy;
        const d2 = dx * dx + dy * dy;
        const sight = obs.rt.sight;
        if (d2 > sight * sight) continue;
        if (hiddenInBush && obs.bushId !== u.bushId && d2 > bushReveal2) continue;
        seen = true;
        break;
      }
      u.visible[team] = seen;
      if (seen && u.kind === "hero") {
        const snap = sim.lastSeen[team][u.h!.index];
        snap.x = ux;
        snap.y = uy;
        snap.time = now;
      }
    }
  }
}
