/**
 * The opening loadout: which towers a run starts with and where they stand.
 *
 * The cells come from a scan, not constants — issue #46: the lane is generated
 * from the same seed as the board, so a hardcoded cell can sit on the lane
 * itself (seed 12345 put it through (4,6)), `placeFree` refused the tower and
 * every run silently opened a tower short. This picks cells the way the
 * balance bot does: the legal cell that covers the most lane.
 */
import { GRID_W, GRID_H, type PathLane, laneCoverage } from './board';
import { TOWER_MAP } from './content';
import type { TowerSpec } from './types';

/** The intended opening loadout, in placement order. */
export const OPENING_TOWERS = ['warden', 'pyromancer', 'frostbinder'] as const;

/**
 * Pick a cell per opening tower: among cells `canPlace` accepts and no earlier
 * pick took, the one with the most lane coverage for that tower's range.
 * Row-major iteration keeps the first maximum, so the result is deterministic.
 * Stops early if a tower finds no legal cell.
 */
export function openingLoadout(
  lane: PathLane,
  canPlace: (col: number, row: number) => boolean,
): { spec: TowerSpec; col: number; row: number }[] {
  const taken = new Set<number>();
  const picks: { spec: TowerSpec; col: number; row: number }[] = [];
  for (const id of OPENING_TOWERS) {
    const spec = TOWER_MAP.get(id)!;
    let best: { col: number; row: number } | null = null;
    let bestCover = -1;
    for (let row = 0; row < GRID_H; row++) {
      for (let col = 0; col < GRID_W; col++) {
        if (taken.has(row * GRID_W + col) || !canPlace(col, row)) continue;
        const cover = laneCoverage(lane, col, row, spec.range);
        if (cover > bestCover) { bestCover = cover; best = { col, row }; }
      }
    }
    if (!best) break;
    taken.add(best.row * GRID_W + best.col);
    picks.push({ spec, col: best.col, row: best.row });
  }
  return picks;
}
