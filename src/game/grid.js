import * as THREE from "three";
import { GRID, WORLD } from "../config.js";
import { clamp } from "../core/mathx.js";

/**
 * Grid <-> world mapping and lane queries.
 *
 * World layout: the lawn spans x in [0, COLS*CELL_W] with the house to the left
 * (x < 0) and zombies entering from the right. Rows run from far (row 0, top of
 * screen) to near (row ROWS-1, bottom of screen) along +z.
 */
export class Grid {
  constructor() {
    this.cols = GRID.COLS;
    this.rows = GRID.ROWS;
    this.cellW = GRID.CELL_W;
    this.cellH = GRID.CELL_H;
  }

  cellCenter(col, row) {
    return new THREE.Vector3(
      (col + 0.5) * this.cellW,
      0,
      (row + 0.5) * this.cellH,
    );
  }

  cellCenterX(col) {
    return (col + 0.5) * this.cellW;
  }

  cellCenterZ(row) {
    return (row + 0.5) * this.cellH;
  }

  /** Convert a world x/z to grid indices, or null when off-lawn. */
  worldToCell(x, z) {
    const col = Math.floor(x / this.cellW);
    const row = Math.floor(z / this.cellH);
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return null;
    return { col, row };
  }

  inBounds(col, row) {
    return col >= 0 && col < this.cols && row >= 0 && row < this.rows;
  }

  clampCell(col, row) {
    return {
      col: clamp(col, 0, this.cols - 1),
      row: clamp(row, 0, this.rows - 1),
    };
  }

  /** Full width/height of the lawn in world units. */
  get width() {
    return this.cols * this.cellW;
  }

  get height() {
    return this.rows * this.cellH;
  }

  get center() {
    return new THREE.Vector3(this.width * 0.5, 0, this.height * 0.5);
  }

  key(col, row) {
    return `${col},${row}`;
  }

  get spawnX() {
    return WORLD.SPAWN_X;
  }

  get loseX() {
    return WORLD.LOSE_X;
  }

  /** Nearest row index for a world z (used when a projectile crosses lanes). */
  rowAt(z) {
    return clamp(Math.floor(z / this.cellH), 0, this.rows - 1);
  }
}

export const grid = new Grid();
