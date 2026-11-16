import type { Unit } from "./types";

const CELL = 4;
const ORIGIN = -60;
const CELLS = 30;
const PAD_QUERY = 2.6 + 1.2;

/**
 * Uniform spatial hash (original `yq`, bundle 76479): cell 4, 30x30 grid over
 * -60..60, queries padded by 3.8. `rebuild` walks units in reverse order so
 * query results come back in reverse insertion order, matching the original.
 */
export class Grid {
  head = new Int32Array(CELLS * CELLS).fill(-1);
  next = new Int32Array(256);
  items: Unit[] = [];

  index(x: number, y: number): number {
    let cx = ((x - ORIGIN) / CELL) | 0;
    let cy = ((y - ORIGIN) / CELL) | 0;
    if (cx < 0) cx = 0;
    else if (cx >= CELLS) cx = CELLS - 1;
    if (cy < 0) cy = 0;
    else if (cy >= CELLS) cy = CELLS - 1;
    return cy * CELLS + cx;
  }

  push(u: Unit): void {
    const items = this.items;
    const at = items.length;
    if (at >= this.next.length) {
      const grown = new Int32Array(this.next.length * 2);
      grown.set(this.next);
      this.next = grown;
    }
    items.push(u);
    const cell = this.index(u.pos.x, u.pos.y);
    this.next[at] = this.head[cell];
    this.head[cell] = at;
  }

  rebuild(units: Unit[]): void {
    this.head.fill(-1);
    this.items.length = 0;
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i];
      if (u.alive) this.push(u);
    }
  }

  insert(u: Unit): void {
    this.push(u);
  }

  query(x: number, y: number, r: number, out: Unit[]): number {
    out.length = 0;
    const reach = r + PAD_QUERY;
    let c0 = ((x - reach - ORIGIN) / CELL) | 0;
    let c1 = ((x + reach - ORIGIN) / CELL) | 0;
    let r0 = ((y - reach - ORIGIN) / CELL) | 0;
    let r1 = ((y + reach - ORIGIN) / CELL) | 0;
    if (c0 < 0) c0 = 0;
    if (r0 < 0) r0 = 0;
    if (c1 >= CELLS) c1 = CELLS - 1;
    if (r1 >= CELLS) r1 = CELLS - 1;
    const head = this.head;
    const next = this.next;
    const items = this.items;
    for (let row = r0; row <= r1; row++)
      for (let col = c0; col <= c1; col++)
        for (let at = head[row * CELLS + col]; at >= 0; at = next[at]) out.push(items[at]);
    return out.length;
  }
}
