import type { Lane } from "../map";
import type { LaneName, MapRT, Vec } from "../types";

const LANES: LaneName[] = ["top", "mid", "bot"];

/** Team-aware lane geometry used by the coach and lane tasks (original `tV`,
 * bundle 70075). Progress runs from each team's own base outward. */
export class LaneGeo {
  lateral = 0;
  private lanes: Record<LaneName, Lane>;

  constructor(map: MapRT) {
    this.lanes = map.lanes;
  }

  total(lane: LaneName): number {
    return this.lanes[lane].total;
  }

  /** Arc progress from `team`'s own base; also sets `lateral`. */
  prog(team: number, lane: LaneName, x: number, y: number): number {
    const l = this.lanes[lane];
    const p = l.project(x, y);
    this.lateral = l.lateral;
    return team === 0 ? p : l.total - p;
  }

  /** Point at arc distance s (from own base), offset laterally by `side`. */
  point(team: number, lane: LaneName, s: number, out: Vec, side = 0): Vec {
    const l = this.lanes[lane];
    l.pointAt(team === 0 ? s : l.total - s, out);
    if (side !== 0) {
      const r = team === 0 ? 1 : -1;
      out.x += -l.ty * r * side;
      out.y += l.tx * r * side;
    }
    return out;
  }

  nearestLane(x: number, y: number): LaneName {
    let best: LaneName = "mid";
    let bestD = Infinity;
    for (const lane of LANES) {
      const l = this.lanes[lane];
      l.project(x, y);
      if (l.lateral < bestD) {
        bestD = l.lateral;
        best = lane;
      }
    }
    this.lateral = bestD;
    return best;
  }
}
