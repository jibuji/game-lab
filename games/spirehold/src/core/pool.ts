/**
 * Object pool. Projectiles, particles, damage numbers and enemies churn hard
 * during a wave; allocating them per-spawn causes GC hitches that show up as
 * stutter. Everything transient in the game comes from a pool.
 */
export class Pool<T> {
  private free: T[] = [];
  private live = new Set<T>();
  private readonly factory: () => T;
  private readonly reset: (item: T) => void;

  constructor(factory: () => T, reset: (item: T) => void, prewarm = 0) {
    this.factory = factory;
    this.reset = reset;
    for (let i = 0; i < prewarm; i++) this.free.push(factory());
  }

  acquire(): T {
    const item = this.free.pop() ?? this.factory();
    this.live.add(item);
    return item;
  }

  release(item: T): void {
    if (!this.live.delete(item)) return;
    this.reset(item);
    this.free.push(item);
  }

  releaseAll(): void {
    for (const item of this.live) { this.reset(item); this.free.push(item); }
    this.live.clear();
  }

  get active(): ReadonlySet<T> { return this.live; }
  get activeCount(): number { return this.live.size; }
  get freeCount(): number { return this.free.length; }
  get total(): number { return this.live.size + this.free.length; }
}
