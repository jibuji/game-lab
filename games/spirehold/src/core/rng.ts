/**
 * Deterministic RNG. Every run is reproducible from a single seed, which makes
 * bug reports ("same seed, same wave") meaningful and lets the visual review
 * harness capture identical frames across iterations.
 */

/** mulberry32 — small, fast, good enough distribution for gameplay. */
export class Rng {
  private s: number;

  constructor(seed: number | string = 1) {
    this.s = typeof seed === 'string' ? Rng.hash(seed) : seed >>> 0;
    if (this.s === 0) this.s = 0x9e3779b9;
  }

  static hash(str: string): number {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /** Float in [0,1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Float in [min,max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Integer in [min,max] inclusive. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** Pick with per-item weights. Returns the item, not the index. */
  weighted<T>(items: readonly T[], weight: (item: T) => number): T {
    let total = 0;
    for (const it of items) total += Math.max(0, weight(it));
    if (total <= 0) return this.pick(items);
    let r = this.next() * total;
    for (const it of items) {
      r -= Math.max(0, weight(it));
      if (r <= 0) return it;
    }
    return items[items.length - 1];
  }

  /** In-place Fisher-Yates. Returns the same array for chaining. */
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** Gaussian via Box-Muller, clamped to +/-3 sigma. */
  gaussian(mean = 0, sd = 1): number {
    const u = Math.max(1e-9, this.next());
    const v = this.next();
    const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    return mean + z * sd;
  }

  /** Point uniformly inside a unit disc (uniform by area, not by radius). */
  inDisc(): { x: number; y: number } {
    const r = Math.sqrt(this.next());
    const a = this.next() * Math.PI * 2;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  }

  /** Fork a child stream so adding a system never shifts another one's rolls. */
  fork(salt: string | number): Rng {
    return new Rng((this.s ^ Rng.hash(String(salt))) >>> 0);
  }

  get state(): number { return this.s; }
  set state(v: number) { this.s = v >>> 0; }
}

/** Shared global stream for cosmetic randomness (VFX jitter, etc.). */
export const cosmeticRng = new Rng(0xc0ffee);
