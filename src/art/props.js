import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { toonMat, outlineTree } from "../render/toon.js";

/**
 * Board props: the lawnmower.
 *
 * A recognisable push mower — red deck and cowl, a blade housing you can see
 * turning under the front, four wheels, a bent handle and a crossbar — modelled
 * facing -x, because that is the way it travels.
 *
 * Animation contract: LawnmowerSystem owns the entity and moves it, so the
 * "cutting" wobble is driven from inside the mesh. The hook fires only once a
 * frame per mower, reads the clock itself, allocates nothing, and detects the
 * run from the entity's tilt (LawnmowerSystem tips the group when it starts).
 * It still honours an explicit `setRunning()` if that system ever grows one.
 */

const RED = 0xd93b2c;
const RED_DARK = 0xa52a20;
const RED_LIGHT = 0xef5b41;
const METAL = 0x53565f;
const METAL_DARK = 0x33353c;
const RUBBER = 0x22242b;

const t0 = { v: 0 };

/**
 * @returns {THREE.Group} the mower, pointing down -x.
 */
export function makeMowerMesh() {
  const root = new THREE.Group();
  root.name = "mower";

  /* ---------------------------------------------------------------- */
  /* static pieces                                                     */
  /* ---------------------------------------------------------------- */

  const chassis = new THREE.Group();
  chassis.name = "mowerChassis";

  // Deck: the red slab you actually push.
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.11, 0.36), toonMat(RED, { steps: 3 }));
  deck.position.set(0, 0.15, 0);
  chassis.add(deck);

  // Cowl over the engine.
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.3), toonMat(RED_LIGHT, { steps: 3 }));
  cowl.position.set(0.02, 0.28, 0);
  chassis.add(cowl);

  // Engine block + air filter + exhaust, all the dark bits that make it a mower
  // and not a toy.
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.22), toonMat(METAL, { steps: 3 }));
  engine.position.set(0.0, 0.43, 0);
  chassis.add(engine);

  const filter = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.14), toonMat(METAL_DARK, { steps: 2 }));
  filter.position.set(-0.02, 0.55, 0.04);
  chassis.add(filter);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.16, 7), toonMat(0x70747d, { steps: 2 }));
  exhaust.position.set(0.1, 0.5, -0.06);
  exhaust.rotation.z = -0.25;
  chassis.add(exhaust);

  // Fuel cap: the little detail that says "machine".
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 8), toonMat(0xf2c14b, { steps: 2 }));
  cap.position.set(-0.06, 0.53, -0.07);
  chassis.add(cap);

  // Handle: two tubes leaning back, joined by a crossbar with a grip. Short and
  // thick — a long thin one reads as an antenna, not something you push.
  const handleParts = [];
  const lean = 0.58;
  const handleLen = 0.56;
  for (const hz of [-0.115, 0.115]) {
    const g = new THREE.CylinderGeometry(0.033, 0.033, handleLen, 7);
    g.rotateZ(lean);
    g.translate(0.26, 0.22 + (handleLen / 2) * Math.cos(lean), hz);
    handleParts.push(g);
  }
  const bar = new THREE.CylinderGeometry(0.032, 0.032, 0.3, 7);
  bar.rotateX(Math.PI / 2);
  bar.translate(0.26 + Math.sin(lean) * handleLen, 0.22 + Math.cos(lean) * handleLen + 0.04, 0);
  handleParts.push(bar);
  const grip = new THREE.CylinderGeometry(0.042, 0.042, 0.28, 8);
  grip.rotateX(Math.PI / 2);
  grip.translate(0.26 + Math.sin(lean) * handleLen, 0.22 + Math.cos(lean) * handleLen + 0.04, 0);
  handleParts.push(grip);
  chassis.add(new THREE.Mesh(mergeGeometries(handleParts, false), toonMat(0x3a3d45, { steps: 2 })));

  // Blade chute at the side, so the deck is not a plain red box.
  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.07), toonMat(RED_DARK, { steps: 2 }));
  chute.position.set(0.1, 0.2, 0.2);
  chassis.add(chute);

  root.add(chassis);

  /* ---------------------------------------------------------------- */
  /* blade under the deck — the part that says "this thing cuts"       */
  /* ---------------------------------------------------------------- */

  const bladeHousing = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.3), toonMat(RED_DARK, { steps: 2 }));
  bladeHousing.position.set(-0.27, 0.11, 0);
  root.add(bladeHousing);

  const blade = new THREE.Group();
  blade.name = "mowerBlade";
  const bladeBar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.022, 0.05), toonMat(0xcfd4dc, { steps: 2 }));
  const bladeHub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), toonMat(METAL_DARK, { steps: 2 }));
  blade.add(bladeBar, bladeHub);
  blade.position.set(-0.27, 0.075, 0);
  root.add(blade);

  /* ---------------------------------------------------------------- */
  /* wheels                                                           */
  /* ---------------------------------------------------------------- */

  const wheels = [];
  const wheelSpec = [
    [-0.16, 0.085, 0.19, 0.075],
    [-0.16, 0.085, -0.19, 0.075],
    [0.19, 0.115, 0.185, 0.115],
    [0.19, 0.115, -0.185, 0.115],
  ];
  for (const [wx, wr, wz] of wheelSpec) {
    const g = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.06, 12), toonMat(RUBBER, { steps: 2 }));
    tyre.rotation.x = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.46, wr * 0.46, 0.075, 8), toonMat(0x9aa0ab, { steps: 2 }));
    hub.rotation.x = Math.PI / 2;
    g.add(tyre, hub);
    g.position.set(wx, wr, wz);
    root.add(g);
    wheels.push({ group: g, radius: wr });
  }

  outlineTree(root, 0.022);

  /* ---------------------------------------------------------------- */
  /* the wobble                                                        */
  /* ---------------------------------------------------------------- */

  const state = { running: false, lastX: 0, roll: 0 };

  deck.onBeforeRender = (renderer, scene, camera) => {
    const entity = root.parent;
    // LawnmowerSystem tips its group the instant the mower fires; that is the
    // cheapest honest signal available that this one is running.
    const running = state.running || (!!entity && Math.abs(entity.rotation.z) > 1e-4);
    if (t0.v === 0) t0.v = performance.now();
    const now = (performance.now() - t0.v) / 1000;

    if (running) {
      const x = entity ? entity.position.x : 0;
      state.roll -= (x - state.lastX) / 0.1;
      const w = now * 44;
      chassis.position.y = Math.sin(w) * 0.013;
      chassis.position.z = Math.sin(w * 1.37 + 0.6) * 0.016;
      chassis.rotation.z = Math.sin(w * 0.79) * 0.075;
      chassis.rotation.x = Math.sin(w * 1.11) * 0.05;
      blade.rotation.y = now * 46;
    } else {
      state.lastX = entity ? entity.position.x : 0;
      chassis.position.y = 0;
      chassis.position.z = 0;
      chassis.rotation.set(0, 0, 0);
      blade.rotation.y = 0;
    }
    state.lastX = entity ? entity.position.x : state.lastX;

    // The renderer already built the parent matrices this frame; pushing the
    // new transforms by hand keeps our own parts in step without a scene walk.
    chassis.updateMatrixWorld(true);
    blade.updateMatrixWorld(true);
    for (let i = 0; i < wheels.length; i++) {
      wheels[i].group.rotation.y = state.roll / wheels[i].radius;
      wheels[i].group.updateMatrixWorld(true);
    }
  };

  /** Optional explicit switch for a future system that reports its own state. */
  root.setRunning = (on) => {
    state.running = !!on;
  };
  root.isRunning = () => state.running;

  return root;
}
