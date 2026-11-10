import * as THREE from "three";
import { MOWER } from "../config.js";
import { EV } from "../core/bus.js";
import { makeMowerMesh } from "../art/props.js";
import { clamp01, damp } from "../core/mathx.js";

/**
 * LawnmowerSystem — one mower per lane, the last line of defence, and the owner
 * of the loss condition.
 *
 * Rules this file enforces (PvZ parity):
 *  - A breach in a lane whose mower is still ARMED fires that mower.  Nothing
 *    else happens; the player keeps the lane.
 *  - A breach in a lane whose mower is spent is a zombie in the house:
 *    `game.lose()` fires — exactly once, ever.
 *  - A mower is used once and never comes back.  The moment it fires it is
 *    spent, whether or not it has left the lawn yet.
 *
 * The art of a mower belongs to the props owner.  This file only ever writes
 * `mower.group`'s transform, so the run can be re-skinned without a merge: a
 * real rev-up, a constant chassis rumble, a roll that leans into the lane, and
 * a lurch on every kill.
 */

/** Blade reach ahead of and behind the mower (tiles). */
const BLADE_FRONT = 0.45;
const BLADE_WAKE = 1.9;
/** Rev-up time constant for the launch from rest. */
const REV_LAMBDA = 5.5;
/**
 * A single breach can reach `trigger` more than once (zombies.js calls it
 * directly and main.js also listens for ZOMBIE_ESCAPED).  Within this window a
 * repeat call for the same lane is treated as the same breach, so the duplicate
 * cannot be misread as "this lane is now defenseless".
 */
const BREACH_GRACE = 0.6;

export class LawnmowerSystem {
  constructor(game) {
    this.game = game;
    this.mowers = [];
    this._offEscaped = null;
    this.reset();
  }

  reset() {
    for (const m of this.mowers) this.game.root.remove(m.group);
    this.mowers.length = 0;
    for (let row = 0; row < this.game.grid.rows; row++) {
      const group = new THREE.Group();
      group.add(makeMowerMesh());
      // Park clear of WORLD.SPAWN_X (COLS + 0.6). At +0.62 the two were 0.02
      // tiles apart, so every zombie spawned standing inside a lawnmower.
      const homeX = this.game.grid.width + 1.15;
      group.position.set(homeX, 0, this.game.grid.cellCenterZ(row));
      this.game.root.add(group);
      this.mowers.push(new Mower(this.game, row, group, homeX));
    }

    // Own the breach outright. Depending on someone else to relay
    // ZOMBIE_ESCAPED means the lane silently stops being defended if their
    // listener list ever changes; `trigger()` is idempotent inside BREACH_GRACE,
    // so an extra caller costs nothing.
    this._offEscaped?.();
    this._offEscaped = this.game.bus.on(EV.ZOMBIE_ESCAPED, (payload) => {
      const row = payload?.row ?? payload?.zombie?.row;
      if (row !== undefined && row !== null) this.trigger(row);
    });
  }

  /** Mowers that have not been spent yet. */
  get armed() {
    return this.mowers.filter((m) => m.armed).length;
  }

  /**
   * Respond to a breach in `row`.
   *
   * Returns "saved" when a mower covered the breach, "lost" when the lane was
   * already defenseless and the game is over, "ignored" when the level is not
   * running.  Repeat calls inside BREACH_GRACE are absorbed, which is what makes
   * the loss fire exactly once no matter how many callers there are.
   */
  trigger(row) {
    if (this.game.phase !== "playing") return "ignored";

    const mower = this.mowers[row];
    if (mower && mower.armed) {
      mower.start();
      this.game.bus.emit(EV.MOWER_TRIGGERED, { row });
      this.game.bus.emit(EV.SHAKE, 0.28);
      this.game.audio?.play?.("mower");
      return "saved";
    }

    // A running sweep still covers the lane: the blade kills everything in
    // its path, so a second breach mid-sweep is not a zombie in the house.
    if (mower && (mower.running || this.game.elapsed - mower.savedAt < BREACH_GRACE)) return "saved";

    // No mower left for this lane: a zombie is in the house.  Game.lose()
    // itself refuses to run twice, so the phase flips to "lost" exactly once.
    this.game.lose();
    return "lost";
  }

  update(dt) {
    for (const m of this.mowers) m.update(dt);
  }
}

class Mower {
  constructor(game, row, group, homeX) {
    this.game = game;
    this.row = row;
    this.group = group;
    this.homeX = homeX;
    this.x = homeX;
    this.z = game.grid.cellCenterZ(row);
    /** Armed = still available to save the lane.  Spent the instant it fires. */
    this.armed = true;
    /** Still on the lawn.  Read by game.snapshot(), debug.js and main.js. */
    this.alive = true;
    this.running = false;
    this.speed = 0;
    this.time = 0;
    this.savedAt = -1e9;
    this.kills = 0;
  }

  start() {
    if (this.running || !this.armed) return false;
    this.armed = false; // spent: never reusable
    this.running = true;
    this.time = 0;
    this.speed = 0;
    this.savedAt = this.game.elapsed;
    this.group.visible = true;
    return true;
  }

  /** Rumble: three incommensurate sines, so it never reads as a loop. */
  rumble(amount) {
    const t = this.time;
    return (
      Math.sin(t * 37.3) * 0.55 + Math.sin(t * 61.7) * 0.3 + Math.sin(t * 23.1) * 0.15
    ) * amount;
  }

  update(dt) {
    if (!this.running) {
      this.idle(dt);
      return;
    }

    this.time += dt;

    // Rev up: a mower does not teleport to full speed, and the lurch sells it.
    this.speed = damp(this.speed, MOWER.speed, REV_LAMBDA, dt);

    // Everything in the blade's path dies, including the crowd that came
    // through behind the zombie which triggered it.
    let kick = 0;
    for (const z of this.game.zombies.zombies) {
      if (z.dead || z.row !== this.row) continue;
      const d = z.x - this.x;
      if (d > -BLADE_WAKE && d < BLADE_FRONT) {
        z.kill();
        this.kills++;
        kick += 0.045;
      }
    }

    this.x -= this.speed * dt;
    this.drive(clamp01(this.speed / MOWER.speed), kick);
  }

  /** Idle life so a parked mower is not a dead prop. */
  idle(dt) {
    this.time += dt;
    const p = this.row;
    this.group.position.set(this.x, Math.sin(this.time * 1.4 + p) * 0.008, this.z);
    this.group.rotation.set(
      Math.sin(this.time * 0.9 + p) * 0.012,
      Math.sin(this.time * 0.7 + p * 2) * 0.02,
      Math.sin(this.time * 1.1 + p) * 0.014,
    );
  }

  /**
   * Write the run to `group` only.  The props owner can rebuild the mesh without
   * this file noticing, because nothing here reaches inside it.
   */
  drive(throttle, kick) {
    // The launch lurch decays as it comes up to speed; the kill lurch is a
    // separate, momentary jolt each time the blade finds something.
    const launch = Math.exp(-this.time * 4.5);
    const jolt = kick > 0 ? Math.min(0.09, kick) : 0;
    const amt = 0.035 * throttle * (0.6 + 0.4 * launch) + jolt;
    const r = this.rumble(amt);

    this.group.position.x = this.x + r * 0.5;
    this.group.position.y = Math.abs(r) * 0.45 + launch * 0.02;
    this.group.position.z = this.z + this.rumble(amt * 0.35) * 0.6;

    // Roll: lean into the lane off the line, plus constant chatter.
    const lean = -0.055 * throttle * (0.4 + 0.6 * launch);
    this.group.rotation.set(
      this.rumble(amt * 2.2) * 0.35,
      this.rumble(amt * 1.7) * 0.5 + lean * 0.8,
      lean + this.rumble(amt * 1.4) * 0.5,
    );

    if (this.x < this.game.grid.loseX - 1.2) {
      this.running = false;
      this.alive = false;
      this.group.visible = false;
      this.group.rotation.set(0, 0, 0);
      this.group.position.set(this.x, 0, this.z);
    }
  }
}