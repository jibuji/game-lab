/**
 * mulberry32-style RNG with golden-ratio increment, ported from the original
 * `om` class (bundle 75396). `fork()` derives an independent child stream.
 */
export class RNG {
  s: number;
  constructor(seed: number) {
    this.s = seed >>> 0;
  }
  next(): number {
    const s = (this.s = (this.s + 1831565813) >>> 0);
    let e = Math.imul(s ^ (s >>> 15), s | 1);
    e ^= e + Math.imul(e ^ (e >>> 7), e | 61);
    return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: T[]): T {
    return arr[this.int(arr.length)];
  }
  fork(): RNG {
    return new RNG((Math.floor(this.next() * 4294967296) ^ 2654435769) >>> 0);
  }
  get state(): number {
    return this.s;
  }
}
