import * as THREE from "three";
import { damp, clamp } from "../core/mathx.js";

const DEG = Math.PI / 180;

/**
 * The points the shot has to hold, in draw order. This is the whole contract:
 * the whole cottage, the whole board with room for a plant standing in every
 * cell, the parked lawnmowers, and the near lip of the foreground.
 *
 * A box around all of that would be wrong. The fit is driven by whichever point
 * spreads widest, and a box forces the cottage's *near-bottom* corner to be
 * framed — which is a point that does not exist. Naming the real corners lets
 * the solve buy back the ~5% of frame width that a box costs.
 */
function buildFitSpec(f) {
  const spec = [];
  // The cottage, complete: left eave at ground and at the ridge, and the right
  // eave at the porch step. Its roof is allowed to run off the TOP of frame
  // (that is where the HUD bar lives) but never off the left.
  spec.push([f.houseX0, 0, f.houseZ]);
  spec.push([f.houseX0, f.houseTop, f.houseZ]);
  spec.push([f.houseX0, f.houseTop, f.houseZBack]);
  spec.push([f.houseX1, f.houseTop, f.houseZFront]);
  spec.push([f.houseX1, 0, f.houseZFront]);
  // The board: every column, every lane, with headroom for a full-height plant
  // in the furthest and nearest lanes alike.
  for (const z of [f.boardZ0, f.boardZ1]) {
    spec.push([f.boardX0, f.yTop, z]);
    spec.push([f.edgeX, f.yTop, z]);
    spec.push([f.boardX0, 0, z]);
    spec.push([f.edgeX, 0, z]);
  }
  // The near lip of the foreground. The flower strip below it is a crop, not
  // content: nothing out there is ever clicked.
  spec.push([0, 0, f.foreZ]);
  return spec;
}

/**
 * Camera rig — the shot.
 *
 * PvZ frames a lane game almost like a diorama: a long lens pulled far back so
 * the five lanes are the same size on screen, the lawn filling the middle of the
 * picture with the house hard against the left edge and the zombie entry strip
 * against the right.
 *
 * So this rig is *authored*, never free. It:
 *   - keeps a long, shallow lens (15 deg) at a distance that keeps the scene
 *     inside the atmosphere fog, which is what kills near/far lane divergence;
 *   - auto-fits an explicit list of must-be-visible points at any aspect ratio
 *     by solving the distance numerically, so 16:9, 16:10, 4:3 and ultrawide all
 *     keep the whole cottage, all five lanes and all nine columns;
 *   - keeps a slow idle breath and the event-shake API the rest of the game
 *     already calls.
 */
export class CameraRig {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(15, 16 / 9, 1.5, 160);

    /* ------------------------------------------------------------------ */
    /* composition                                                        */
    /* ------------------------------------------------------------------ */

    /**
     * The world the shot is built around, in board units. This is a *content
     * list*, not a rectangle: a single box around the board AND the cottage
     * over-constrains badly, because the board is wide and flat while the
     * cottage is narrow and tall, and the fit is driven by whichever point
     * spreads widest. Naming the pieces lets each one be fitted honestly —
     * see `this._fitSpec` below.
     *
     * WHAT THE CONTENT LIST COSTS, because it is not obvious. At 16:9 the
     * horizontal half-angle (0.234) is wider than the vertical (0.132), so it is
     * always the x spread that binds and the vertical has slack to spare — which
     * means the lawn's share of the frame is set by exactly one number:
     *
     *     lawnWidthFrac ~= 0.953 * 9 / (|houseX0| + edgeX)
     *
     * and everything else in the shot — the cottage's height, how far back it
     * sits, the foreground lip, the plant headroom — is free. Measured, by
     * projecting the board's four corners with `ZOO.worldToScreen` at 1280x720,
     * 1600x900 and 1920x1080 (all 16:9, so all three agree exactly):
     *
     *     houseX0 -2.2  ->  lawn 0.7034, strip left of the lawn 0.1952
     *     houseX0 -1.4  ->  lawn 0.7511, strip left of the lawn 0.1411
     *
     * The strip is NOT proportional to |houseX0| the way the lawn is: its width
     * is set by the board's left edge in the NEAR lane, where perspective has
     * widened the world span behind it, so shrinking the cottage buys less than
     * the linear model predicts and stops buying anything at all below about
     * -0.9. The cottage's right eave cannot go past -0.55 either, because that
     * is WORLD.LOSE_X and a zombie has to be gone before it clips the wall.
     *
     * `edgeX` is the other lever and it is NOT this file's to spend on its own:
     * zombies spawn at COLS + 0.6 and the parked mowers live at COLS + 1.15,
     * both in src/game/. Dropping edgeX buys roughly a point of lawn per 0.1
     * and pushes the spawn point toward the frame edge, so it belongs to whoever
     * owns those two systems.
     */
    this.frame = {
      /* the nine columns and five lanes: the correctness requirement */
      boardX0: 0,
      boardX1: 9,
      boardZ0: 0,
      boardZ1: 5,
      yTop: 1.45, // plant height: nothing on the lawn may clip the top of frame
      /* the cottage, complete, hard against the left edge */
      houseX0: -1.4, // left eave — the single most expensive number in this file
      houseX1: -0.74, // right eave, clear of column 0 and of WORLD.LOSE_X
      houseTop: 1.25, // ridge + chimney cap at HOUSE_SCALE 0.46
      houseZ: 0.62, // its front wall
      houseZBack: -0.9,
      houseZFront: 1.2, // the porch step
      /* the rest of the picture */
      /**
       * edgeX — READ THIS BEFORE CHANGING IT. The comment this replaced said
       * "past the parked lawnmowers", which was the opposite of the truth and
       * cost more than it looks. The mowers park at `grid.width + 1.15` =
       * 10.15 (src/game/lawnmowers.js), so at edgeX = 10.0 they sit 0.15
       * OUTSIDE this boundary and the top mowers are visibly clipped at the
       * right edge of frame. That is not an oversight to be tidied up: the
       * composition has already been paid for out of the mowers' framing, and
       * the strip right of the lawn (0.1078 of frame width) is what was bought
       * with it.
       *
       * Raising edgeX to "restore" the mowers takes that strip straight out of
       * the lawn again, at about one point of lawn per 0.1 of edgeX. Lowering it
       * below SPAWN_X (COLS + 0.6 = 9.6) puts the opening of a wave outside the
       * right edge of frame, which is the defect round 3 fixed by pulling
       * SPAWN_X in to 9.6. So 10.0 is the number to leave alone: it is the only
       * value that holds the spawn point AND spends nothing else.
       *
       * The real fix is upstream and is gameplay, not framing: in PvZ the
       * mowers park just left of column 0 and run RIGHT when triggered, which
       * would free roughly 0.7 units here — about seven points of lawn. That is
       * src/game/lawnmowers.js, it moves the breach trigger, and it has to be
       * re-verified against the balance gate.
       */
      edgeX: 10.0,
      foreZ: 5.55, // near lip of the flower strip — the rest is cropped
    };

    /** How much of the picture the fitted content occupies. */
    this.fill = 0.985;
    /**
     * Pitch of the diorama. Steeper than a flat elevation on purpose: it gives
     * the five lanes vertical room so the board fills the picture instead of
     * leaving a flat green band top and bottom, and a steeper view shortens the
     * ground distance between lanes, which *reduces* the near/far size
     * divergence a player reads as unfairness. 37 deg also pushes each lane to
     * 7.5-9% of frame height, comfortably more than the mow stripes need to
     * separate them.
     */
    this.elevation = 37 * DEG;
    /** Nominal lens. Long, because perspective divergence reads as unfairness. */
    this.baseFov = 15 * DEG;
    this.minFov = 10 * DEG;
    this.maxFov = 30 * DEG;
    /** Never stand further off than this: scene fog starts biting hard there. */
    this.maxDistance = 30.5;
    this.minDistance = 16;
    /** Look-at height. Lifting it drops the lawn into the lower two thirds. */
    this.targetY = 1.5;
    /** Look-at depth: the centre of the five lanes, not the centre of the props. */
    this.targetZ = 2.5;

    this.target = new THREE.Vector3();
    this.baseTarget = new THREE.Vector3();
    this.home = new THREE.Vector3();

    this._offset = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._quaternion = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 1, 0);

    /** Scratch camera + corner list for the fit solve. Never allocate per frame. */
    this._probe = new THREE.PerspectiveCamera(15, 16 / 9, 1.5, 160);
    /** The must-fit points, copied into Vector3s so the solve never allocates. */
    this._fitSpec = buildFitSpec(this.frame);
    this._corners = [];
    for (let i = 0; i < this._fitSpec.length; i++) {
      this._corners.push(new THREE.Vector3(this._fitSpec[i][0], this._fitSpec[i][1], this._fitSpec[i][2]));
    }

    this.shake = 0;
    this.shakeDecay = 3.2;
    this.drift = 0;
    this.driftAmount = 0.042;
    this.zoom = 1;
    this.fov = this.baseFov;
    this.fitDistance = 26;
    this.aspect = 16 / 9;

    this.viewportW = 1600;
    this.viewportH = 900;
    this.setViewport(1600, 900);
  }

  /**
   * Smallest camera distance at which the must-fit points exactly fill `fill`
   * of the picture. Solved numerically because a tilted perspective frustum does
   * not scale linearly with distance.
   */
  solveDistance(fov, aspect) {
    const cam = this._probe;
    cam.fov = fov / DEG;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    this._dir.set(0, Math.sin(this.elevation), Math.cos(this.elevation));
    // The orientation has to come from a camera that is genuinely displaced
    // along the view direction: lookAt() with eye === target is degenerate and
    // yields a garbage basis, which silently parks the solve at its ceiling.
    cam.position.copy(this.baseTarget).addScaledVector(this._dir, 10);
    cam.lookAt(this.baseTarget);
    cam.updateMatrixWorld(true);
    this._quaternion.copy(cam.quaternion);
    if (!Number.isFinite(this._quaternion.x + this._quaternion.y + this._quaternion.z + this._quaternion.w)) {
      throw new Error("CameraRig: degenerate view basis");
    }

    const CEILING = 200;
    let lo = 5;
    let hi = CEILING;
    for (let iter = 0; iter < 34; iter++) {
      const d = (lo + hi) * 0.5;
      cam.position.copy(this.baseTarget).addScaledVector(this._dir, d);
      cam.quaternion.copy(this._quaternion);
      cam.updateMatrixWorld(true);
      let m = 0;
      for (let i = 0; i < this._fitSpec.length; i++) {
        const p = this._fitSpec[i];
        // Re-seed the scratch vector from the pristine spec every time:
        // Vector3.project() is destructive, and the bisection revisits these
        // points 34 times.
        const v = this._corners[i].set(p[0], p[1], p[2]).project(cam);
        const ax = Math.abs(v.x);
        const ay = Math.abs(v.y);
        if (ax > m) m = ax;
        if (ay > m) m = ay;
      }
      if (m > this.fill) lo = d;
      else hi = d;
    }
    const dist = (lo + hi) * 0.5;
    // A solve that ran into the ceiling framed empty sky. Fail loudly instead.
    if (dist >= CEILING - 1) {
      throw new Error(`CameraRig: composition never fit (d=${dist.toFixed(1)} of ${CEILING})`);
    }
    return dist;
  }

  /** Recompute the camera so the whole composition holds at any window shape. */
  setViewport(width, height) {
    this.viewportW = Math.max(1, width);
    this.viewportH = Math.max(1, height);
    const aspect = this.viewportW / this.viewportH;
    this.aspect = aspect;

    const f = this.frame;
    this.baseTarget.set((f.houseX0 + f.edgeX) * 0.5, this.targetY, this.targetZ);
    this.target.copy(this.baseTarget);

    let fov = this.baseFov;
    let dist = this.solveDistance(fov, aspect);
    if (dist > this.maxDistance) {
      // Too far for the fog budget: buy the same framing back with a wider lens.
      fov = clamp(
        2 * Math.atan(Math.tan(fov / 2) * dist / this.maxDistance),
        this.baseFov,
        this.maxFov,
      );
      dist = this.solveDistance(fov, aspect);
    } else if (dist < this.minDistance) {
      fov = clamp(
        2 * Math.atan(Math.tan(fov / 2) * dist / this.minDistance),
        this.minFov,
        this.baseFov,
      );
      dist = this.solveDistance(fov, aspect);
    }

    this.fov = fov;
    this.fitDistance = dist;
    this.camera.fov = fov / DEG;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.applyHome();
    this.camera.position.copy(this.home);
    this.camera.lookAt(this.target);
    return this;
  }

  applyHome() {
    const d = this.fitDistance / this.zoom;
    this.home.set(
      this.baseTarget.x,
      this.baseTarget.y + Math.sin(this.elevation) * d,
      this.baseTarget.z + Math.cos(this.elevation) * d,
    );
  }

  addShake(amount) {
    this.shake = Math.min(1.4, this.shake + amount);
  }

  update(dt) {
    this.shake = Math.max(0, this.shake - this.shakeDecay * dt * (0.6 + this.shake));
    this.drift += dt * 0.13;
    const breathe = Math.sin(this.drift) * this.driftAmount;
    const breatheY = Math.sin(this.drift * 0.63) * this.driftAmount * 0.55;
    const s = this.shake * this.shake * 0.45;
    this._offset.set(
      Math.sin(this.drift * 7.3) * s + breathe * 0.45,
      Math.cos(this.drift * 9.1) * s * 0.7 + breatheY,
      Math.sin(this.drift * 5.7) * s,
    );
    this.camera.position.copy(this.home).add(this._offset);
    this.camera.lookAt(this.target);
  }

  /** Smoothly nudge the look-at point (used for wave banners and big events). */
  focusOn(x, z, weight = 0.35) {
    this.target.x = damp(this.target.x, this.baseTarget.x + x, 2.2 * weight, 1 / 60);
    this.target.z = damp(this.target.z, this.baseTarget.z + z, 2.2 * weight, 1 / 60);
  }

  resetFocus() {
    this.target.copy(this.baseTarget);
  }

  /**
   * A gentle dolly. Clamped so it can never push a lane off screen — the board
   * framing is a correctness requirement, not a director's choice. The floor is
   * `fill`: at zoom 1 the fitted content occupies `fill` of the picture, so any
   * closer than that and the outermost fitted point crosses the frame edge.
   */
  setZoom(z) {
    this.zoom = clamp(z, this.fill, 1.12);
    this.applyHome();
    this.resetFocus();
    return this.zoom;
  }
}
