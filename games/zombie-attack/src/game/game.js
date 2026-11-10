import * as THREE from "three";
import { SUN, TIME, WORLD } from "../config.js";
import { bus, EV } from "../core/bus.js";
import { Rng } from "../core/rng.js";
import { Grid } from "./grid.js";

/**
 * The Game object is the single hub every system talks to.
 *
 * Systems are constructed with the game and expose a uniform surface:
 *   new System(game)  ->  .update(dt)  ->  .reset()
 * Nothing else wires them together; if a system needs another, it reaches it
 * through `game.<name>`. That keeps every file independently replaceable, which
 * is what lets a single builder own exactly one file.
 */
export class Game {
  constructor({ scene, camera, renderer, audio, hud, input, fx } = {}) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.audio = audio;
    this.hud = hud;
    this.input = input;
    this.fx = fx;

    this.bus = bus;
    this.rng = new Rng(20240101);
    this.grid = new Grid();

    this.phase = "title"; // title | playing | won | lost
    this.sun = SUN.START;
    this.score = 0;
    this.waveIndex = 0;
    this.timeScale = 1;
    this.elapsed = 0;

    /** Root group for everything gameplay-related; cleared on restart. */
    this.root = new THREE.Group();
    this.root.name = "gameRoot";
    scene.add(this.root);

    // Systems are attached by main.js before start().
    this.systems = [];
  }

  register(name, system) {
    this[name] = system;
    system.game = this;
    this.systems.push(system);
    return system;
  }

  get alive() {
    return this.phase === "playing";
  }

  addSun(amount) {
    this.sun = Math.max(0, Math.round(this.sun + amount));
    this.bus.emit(EV.SUN_CHANGED, this.sun);
    return this.sun;
  }

  spendSun(amount) {
    if (this.sun < amount) return false;
    this.addSun(-amount);
    return true;
  }

  addScore(n) {
    this.score += Math.round(n);
  }

  begin(seed = 20240101) {
    this.phase = "playing";
    this.sun = SUN.START;
    this.score = 0;
    this.waveIndex = 0;
    this.elapsed = 0;
    this.rng.reset(seed);
    this.bus.emit(EV.GAME_START, { seed });
  }

  restart(seed) {
    // Input is not a registered system, so the loop below never clears a held
    // seed, shovel or drag — without this they leak into the new level.
    this.input?.clearSelection?.();
    this.input?.clearDrag?.();
    for (const s of this.systems) s.reset?.();
    if (seed !== null && seed !== undefined) this.rng.reset(seed);
    this.bus.emit(EV.GAME_RESTART, {});
    this.begin(this.rng.seed);
  }

  win() {
    if (this.phase !== "playing") return;
    this.phase = "won";
    this.bus.emit(EV.GAME_WIN, { score: this.score });
  }

  lose() {
    if (this.phase !== "playing") return;
    this.phase = "lost";
    this.bus.emit(EV.GAME_OVER, { score: this.score });
  }

  /** Fixed-step update. Order matters: spawn, act, then clean up. */
  update(dt) {
    if (this.phase !== "playing") {
      // Still tick cosmetic systems so menus do not freeze the world.
      this.fx?.update?.(dt);
      return;
    }
    this.elapsed += dt;
    for (const s of this.systems) {
      if (s.enabled === false) continue;
      s.update?.(dt);
    }
    this.fx?.update?.(dt);
  }

  /** One-off snapshot used by the debug/critic API. Never trust a builder's words. */
  snapshot() {
    return {
      phase: this.phase,
      elapsed: +this.elapsed.toFixed(2),
      sun: this.sun,
      score: this.score,
      wave: this.waveIndex,
      zombies: this.zombies?.zombies?.length ?? 0,
      zombiesAlive: this.zombies?.zombies?.filter((z) => !z.dead).length ?? 0,
      plants: this.plants?.plants?.size ?? 0,
      mowers: this.lawnmowers?.mowers?.filter((m) => m.alive).length ?? 0,
    };
  }
}

export { WORLD, TIME };
