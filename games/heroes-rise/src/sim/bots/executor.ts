import type { BotView } from "../types";

const SAME_GOAL = 0.9;
const STUCK_INTERVAL = 1.4;
const STUCK_MOVE = 0.35;

/**
 * One-action-per-think command executor (original `VG`, bundle 69607). The
 * first move/attack/cast issued after `begin` wins; moveTo respects attack
 * windups and re-paths (with a random nudge) when stuck on the same goal.
 */
export class Executor {
  private v: BotView | null = null;
  goalX = 1e9;
  goalY = 1e9;
  checkX = 0;
  checkY = 0;
  checkAt = 0;
  stuckCount = 0;
  moved = false;
  lastCastAt = -99;

  begin(view: BotView): void {
    this.v = view;
    this.moved = false;
  }

  moveTo(x: number, y: number, force = false): void {
    if (this.moved) return;
    const v = this.v!;
    const hero = v.hero;
    if (!force && v.attackWindup()) {
      this.moved = true;
      return;
    }
    this.moved = true;
    if (Math.hypot(x - hero.pos.x, y - hero.pos.y) < 0.4) {
      this.halt();
      return;
    }
    const now = v.time;
    const same = Math.hypot(x - this.goalX, y - this.goalY) < SAME_GOAL;
    if (v.orderState() === 2 && same) {
      if (now - this.checkAt >= STUCK_INTERVAL) {
        const movedFar = Math.hypot(hero.pos.x - this.checkX, hero.pos.y - this.checkY) > STUCK_MOVE;
        this.checkAt = now;
        this.checkX = hero.pos.x;
        this.checkY = hero.pos.y;
        if (movedFar || v.busy()) this.stuckCount = 0;
        else if (++this.stuckCount >= 2) {
          const angle = v.rng.range(0, Math.PI * 2);
          v.command({
            type: "moveTo",
            pos: v.nearestWalkable({ x: hero.pos.x + Math.cos(angle) * 3, y: hero.pos.y + Math.sin(angle) * 3 }),
          });
          this.goalX = 1e9;
          this.stuckCount = 0;
        } else {
          v.command({ type: "moveTo", pos: v.nearestWalkable({ x, y }) });
        }
      }
      return;
    }
    this.goalX = x;
    this.goalY = y;
    this.checkAt = now;
    this.checkX = hero.pos.x;
    this.checkY = hero.pos.y;
    v.command({ type: "moveTo", pos: { x, y } });
  }

  moveDir(dx: number, dy: number, force = false): void {
    if (this.moved) return;
    const v = this.v!;
    if (!force && v.attackWindup()) {
      this.moved = true;
      return;
    }
    this.moved = true;
    this.goalX = 1e9;
    v.command({ type: "move", dir: { x: dx, y: dy } });
  }

  attack(targetId: number): void {
    if (this.moved) return;
    this.moved = true;
    const v = this.v!;
    if (v.orderState() === 3 && v.orderTargetId() === targetId) return;
    this.goalX = 1e9;
    v.command({ type: "attack", targetId });
  }

  halt(): void {
    if (this.moved) return;
    this.moved = true;
    const v = this.v!;
    if (v.orderState() !== 0 && !v.attackWindup()) v.command({ type: "stop" });
    this.goalX = 1e9;
  }

  castAt(slot: string, p: { x: number; y: number }): void {
    this.lastCastAt = this.v!.time;
    this.v!.command({ type: "cast", slot, pos: { x: p.x, y: p.y } });
  }

  castDir(slot: string, dx: number, dy: number): void {
    this.lastCastAt = this.v!.time;
    this.v!.command({ type: "cast", slot, dir: { x: dx, y: dy } });
  }

  castTarget(slot: string, targetId: number): void {
    this.lastCastAt = this.v!.time;
    this.v!.command({ type: "cast", slot, targetId });
  }

  castSelf(slot: string): void {
    this.lastCastAt = this.v!.time;
    this.v!.command({ type: "cast", slot });
  }

  forget(): void {
    this.goalX = 1e9;
  }
}
