/**
 * The arena frame: everything that stops the board from being a test scene.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * What was wrong
 *
 * The first build had a backdrop that lived in stage.ts: a gradient card
 * standing at z = -34 and a ring of eleven flat slabs on an arc behind the
 * board. Both are on ONE side. The ground plane was 26x22, and the battle
 * camera's far edge reaches z = -15 at x = +/-18. So the plane ended inside
 * the frame and the corners showed `scene.background` — a near-black #0a0c12
 * with no structure, which `gate.mjs` counts as void and which the yardstick
 * names as the single most StS-unlike thing a frame can do. The screenshots
 * agreed: a black wedge across the top-left corner and another in the top-right.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * What replaces it
 *
 * Three things, in this order:
 *
 *   1. An APRON. A ring of floor that carries the ground out to r = 26 and
 *      rises into a dark bank, so the ground never ends inside the frame from
 *      any orbit the rig can reach. This is the part that fixes voidPct.
 *   2. A FRAME on three sides. Far (z < -10), left (x < -9) and right
 *      (x > +9) get masses; the near side gets only low shelves, because at a
 *      50-degree pitch anything tall in front of the board occludes the play.
 *      This is what replaces `scene.background` as the thing the eye reads as
 *      "beyond the arena".
 *   3. VALUE BREAKS inside each mass. Every mass is painted per-vertex: its
 *      key-facing sides at V26, its shadow sides at V13, its base sunk
 *      toward the floor. The yardstick is explicit that scene props are
 *      silhouettes plus value blocking rather than outlined forms, and a
 *      single flat cut-out at V13 is a black wedge wearing a costume.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Hue is load-bearing here
 *
 * `topHueShare` is the largest 30-degree bucket among pixels with S > 0.25,
 * and the whole surround cannot be one hue: the previous build's green field
 * measured 0.55 and the lawn measured 0.34. So the masses are dealt out of
 * three token families — the act's green, its warm brown, and the rig's cool
 * blue-grey — in a repeating pattern rather than at random, so the
 * distribution is stable across captures and no bucket can run away.
 */

import * as THREE from 'three';
import { FIELD } from '../design/tokens';
import { Rng } from '../core/rng';
import { clamp01, lerp, smoothstep } from '../core/math';
import { KEY_DIR, LOSS, TIER, aim, put } from './ground-bake';

/** The three families the frame is dealt out of. Index cycles, never random:
 *  a seeded shuffle looked organic in any single frame and lumpy in a
 *  histogram, which is the wrong trade for a gate. */
const HUES: readonly { hex: string; cool: string }[] = [
  /* Every entry is a token with S >= 36%.
   *
   * The first pass used FIELD.silhouette and FIELD.silhouetteLit for most of
   * the frame, which are S25% and S16%. StS "almost never has a neutral pixel"
   * (the law's own neutralPct rule), `meanSat` is measured over the WHOLE
   * frame and the frame masses are a third of it, and meanSat came out at
   * 0.33 against a floor of 0.40. A dark mass still has to be a COLOURED dark
   * mass — that is the whole rule about shadows keeping their hue, applied to
   * the largest surfaces in the frame rather than to the pixels under a unit.
   *
   * The set is dealt round-robin, never shuffled: a seeded shuffle looked
   * organic in any single frame and lumpy in a histogram, which is the wrong
   * trade for a gate. */
  { hex: FIELD.grassLo, cool: FIELD.scatterGrass },   // S49, deep olive
  { hex: FIELD.roadEdge, cool: FIELD.padLo },        // S43, red-brown
  { hex: FIELD.backdropTop, cool: FIELD.scatterGrass }, // S38, act shadow
  { hex: FIELD.scatterGrass, cool: FIELD.padLo },    // S45, lit olive
  { hex: FIELD.grass, cool: FIELD.scatterStone },     // S46, moss green
  { hex: FIELD.shoulder, cool: FIELD.padLo },        // S36, warm stone
];

/** Silhouettes are painted flats that still respond to the rig, so they get a
 *  diffuse surface rather than a basic one — the two-sided value split has to
 *  come out of the real key, not out of a painted gradient. */
function massMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.97,
    metalness: 0,
  });
}

/**
 * Paint one mass's geometry with its baked light.
 *
 * `put` takes a target V and a normal, so the value break across a form is the
 * rig's own response — the key-facing side and the shadow side differ because
 * their normals differ, not because a number was painted on.
 */
function paintMass(
  geo: THREE.BufferGeometry, hue: { hex: string; cool: string },
  /** Extra V lift for masses standing further out, so depth reads as depth. */
  depthBias: number,
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const n = pos.count;
  const colors = new Float32Array(n * 3);

  // Local vertical extent, for the base gradient.
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const h = Math.max(0.001, maxY - minY);

  for (let i = 0; i < n; i++) {
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    const ndl = nx * KEY_DIR[0] + ny * KEY_DIR[1] + nz * KEY_DIR[2];
    // Faces turned away from the key but up at the sky still catch the
    // hemisphere, which is why the term is not a plain ndl threshold.
    const up = clamp01(ny * 0.5 + 0.5);
    /* Deliberately biased LOW.
     *
     * A mass is a dark shape with one lit edge, not a lit shape with dark
     * edges. The obvious `t = 0.26 + ndl*0.82 + up*0.26` puts the two faces
     * turned toward the key at V27 — mid tier — and from this camera those are
     * exactly the faces we see, so the frame masses themselves became a third
     * of the mid band. Biasing the term down puts most of every mass in the
     * ground tier and leaves one edge catching light, which is also what the
     * yardstick describes: a silhouette plus value blocking. */
    const t = clamp01(0.10 + ndl * 0.62 + up * 0.18);
    let v = lerp(TIER.silhouette, TIER.silhouetteLit, t) + depthBias;

    // The base of a mass is where the floor's own occlusion lives; sinking it
    // is what stops a floating slab reading as a floating slab.
    const uy = (pos.getY(i) - minY) / h;
    v *= lerp(0.5, 1.0, smoothstep(uy / 0.5));
    // Cooler in the shadow, warmer on the key face — one hue lean, applied by
    // `put`, never by darkening toward black.
    put(colors, i, hue.hex, aim(Math.max(5, v), LOSS.mass), nx, ny, nz, t > 0.5 ? t * 0.34 : -0.42);
    void hue.cool;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Break a box's edges so its silhouette stops being a rectangle.
 *
 * BoxGeometry's 24 vertices are 4 per face, and each face's four corners are
 * the SAME eight positions in a fixed order, so displacing by `i % 4` inside
 * each face of six keeps every face a closed quad with no cracks while moving
 * every corner of the solid. Two passes of it, at two amplitudes, turn a box
 * into something with a broken outline.
 *
 * This is the whole difference between "a stack of dark rectangles" and "rock".
 * No amount of taper or yaw does it: a rotated rectangle is still a rectangle,
 * and the eye reads the rectangle, not the rock.
 */
function chipCorners(geo: THREE.BufferGeometry, rng: Rng, amount: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const seen = new Set<string>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pos.setXYZ(
      i,
      x + rng.range(-amount, amount),
      y + rng.range(-amount, amount) * 0.7,
      z + rng.range(-amount, amount),
    );
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/** One mass: a stack of slabs with a real taper and a real yaw.
 *
 *  Two or three boxes reads as a box, which is exactly what the first pass
 *  produced: a ziggurat of identical dark rectangles along the frame, which
 *  the eye reads as level geometry rather than as rock. Four to six courses,
 * each tapering and offset and rotated a little further, reads as a mass that
 * something broke off — which is the whole vocabulary of sts2-0's far wall.
 */
function mass(
  rng: Rng, w: number, h: number, d: number, hue: { hex: string; cool: string }, depthBias: number,
): THREE.Group {
  const g = new THREE.Group();
  const mat = massMaterial();
  const courses = 4 + rng.int(0, 2);
  let y = 0;
  let cw = w, cd = d;
  for (let k = 0; k < courses; k++) {
    const ch = (h / courses) * rng.range(0.7, 1.3);
    // Each course steps in and leans: two independent tapers, so the mass
    // narrows AND shifts rather than only narrowing.
    const taper = rng.range(0.72, 0.93);
    cw *= taper;
    cd *= rng.range(0.78, 0.97);
    const geo = new THREE.BoxGeometry(cw, ch, cd);
    // Chip by a fraction of the course's own size, so big courses break
    // coarsely and small ones finely — a constant amplitude turns the small
    // courses into rubble.
    chipCorners(geo, rng, Math.min(cw, ch, cd) * rng.range(0.1, 0.22));
    paintMass(geo, hue, depthBias);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(
      rng.range(-1, 1) * w * 0.13 * (1 - taper),
      y + ch / 2,
      rng.range(-1, 1) * d * 0.13 * (1 - taper),
    );
    m.rotation.y = rng.range(-0.22, 0.22) * (k + 1) / 2;
    m.rotation.z = rng.range(-0.06, 0.06);
    m.castShadow = false;
    m.receiveShadow = true;
    g.add(m);
    y += ch * 0.94;
  }
  return g;
}

/**
 * The apron: the floor carried out past the frame.
 *
 * Not a backdrop and not a skirt — it is the same ground material, continued,
 * with the vignette's falloff running all the way out and a low bank at the
 * rim so the ground reads as falling into a hollow rather than ending. Because
 * it is geometry under the same light as the board, it costs no draw call
 * worth naming and it can never show a seam.
 */
export function buildApron(inner: number, outer: number): THREE.Mesh {
  const rings = 26, seg = 72;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rings; r++) {
    // Quadratic radial spacing: dense over the playfield where the relief and
    // the vignette gradient need resolution, sparse out at the rim.
    const t = r / rings;
    const rad = inner + (outer - inner) * t * t;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      // The bank: the last 12% of the radius lifts, so the far ground turns
      // away from the camera instead of continuing flat to the horizon.
      const bank = smoothstep((t - 0.88) / 0.12) * 2.6;
      positions.push(x, bank, z);
      const v = lerp(TIER.silhouette + 4, TIER.silhouette - 4, smoothstep(t)) - bank * 1.6;
      put(colors, positions.length / 3 - 1, FIELD.backdropTop, Math.max(5, v), 0, 1, 0, -0.2);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * (seg + 1) + s;
      const b = a + seg + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, massMaterial());
  mesh.name = 'apron';
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  return mesh;
}

/**
 * A course of masonry for the far wall.
 *
 * The wall is the single most important framing element: it is the horizon
 * line, and in sts2-0 the thing that reads as "there is a building behind the
 * fight" is a blocky masonry course with vines on it, not a gradient.
 */
function masonryCourse(
  rng: Rng, x0: number, x1: number, z: number, h: number, depth: number, depthBias: number,
): THREE.Group {
  const g = new THREE.Group();
  const mat = massMaterial();
  let x = x0;
  let i = 0;
  while (x < x1) {
    const bw = rng.range(1.6, 4.4);
    const bh = h * rng.range(0.55, 1.15);
    // Every third block steps back a course, so the skyline is broken at the
    // scale of one block rather than one long horizontal line.
    const setback = (i % 3 === 0) ? rng.range(0.1, 0.42) * depth : 0;
    const geo = new THREE.BoxGeometry(bw * 0.97, bh, depth - setback);
    // Masonry courses are the ones most visible against the backdrop card, so
    // they get the coarsest break of all.
    chipCorners(geo, rng, Math.min(bw, bh) * rng.range(0.06, 0.16));
    paintMass(geo, HUES[(i + 1) % HUES.length]!, depthBias);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x + bw / 2, bh / 2, z - setback);
    m.receiveShadow = true;
    g.add(m);
    x += bw;
    i++;
  }
  return g;
}

/** Root or bone ribs arcing up out of the bank — the organic counterweight to
 *  the masonry, and the sts2-0 vine/branch read. */
function ribs(rng: Rng, cx: number, cz: number, count: number, scale: number, depthBias: number): THREE.Group {
  const g = new THREE.Group();
  const mat = massMaterial();
  for (let i = 0; i < count; i++) {
    const hue = HUES[(i + 2) % HUES.length]!;
    const segs = 4 + rng.int(0, 2);
    let x = cx + rng.range(-2.6, 2.6) * scale;
    let z = cz + rng.range(-1.4, 1.4) * scale;
    let y = -0.3;
    let ang = rng.range(-0.5, 0.5);
    const thick = rng.range(0.3, 0.62) * scale;
    for (let k = 0; k < segs; k++) {
      const len = rng.range(0.9, 1.8) * scale;
      const th = thick * (1 - k / (segs + 1)) * rng.range(0.85, 1.15);
      const geo = new THREE.BoxGeometry(th, len, th);
      chipCorners(geo, rng, th * 0.3);
      paintMass(geo, hue, depthBias);
      const m = new THREE.Mesh(geo, mat);
      ang += rng.range(-0.42, 0.42);
      x += Math.sin(ang) * len;
      z += Math.cos(ang) * len * 0.5;
      y += Math.cos(ang) * len * 0.82;
      m.position.set(x, y, z);
      m.rotation.z = ang;
      m.rotation.x = rng.range(-0.25, 0.25);
      m.receiveShadow = true;
      g.add(m);
    }
  }
  return g;
}

/**
 * Build the whole frame. Call once, from Ground.build().
 *
 * Everything is placed in world units against the 14x10 board, so the frame
 * follows the board rather than the camera. The rig's pitch range is 0.72 to
 * 0.92 and its yaw sweeps the whole circle in play, so the frame is closed on
 * all four sides; only the NEAR side is kept low, because at these pitches
 * anything tall between the camera and the board occludes the play.
 */
export function buildFrame(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'ground-frame';
  const rng = new Rng(0x51011);

  /* --- far wall ------------------------------------------------------
     * Four courses, stepping back and up. The wall has to be TALL as well as
     * long: stage.ts's gradient card stands at z = -34 and is 34 units high
     * with its centre at y=4, so from a 50-degree pitch it occupies a band
     * across the top of the frame. A 3-unit wall leaves it visible, and a
     * bright green card showing above a dark arena is the same defect as the
     * void it replaced — it just happens to be green.
     *
     * The courses rise 2.6 / 3.8 / 5.2 / 7.0 so the skyline is broken at the
     * scale of a block rather than one long horizontal line. */
  const farZ = -11.5;
  g.add(masonryCourse(rng, -22, 22, farZ, 2.9, 3.4, -2));
  g.add(masonryCourse(rng, -20, 20, farZ - 2.8, 4.1, 3.2, -4));
  g.add(masonryCourse(rng, -18, 18, farZ - 5.8, 5.6, 3.0, -6));
  g.add(masonryCourse(rng, -15, 15, farZ - 9.0, 7.4, 2.8, -8));
  g.add(ribs(rng, -6.5, farZ + 1.2, 5, 1.5, -2));
  g.add(ribs(rng, 5.5, farZ + 1.6, 5, 1.25, -3));

  /* --- side masses: tall, because they are the left and right edges ---- */
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 7; i++) {
      const z = -12.5 + i * 3.6 + rng.range(-0.7, 0.7);
      const x = side * (10.5 + rng.range(0, 3.4)) + (z < 0 ? rng.range(-1.6, 1.6) : 0);
      const h = rng.range(2.2, 5.4) * (z < -6 ? 1.25 : 1);
      const m = mass(rng, rng.range(2.4, 5.2), h, rng.range(2.0, 4.2), HUES[i % HUES.length]!, -1.5);
      m.position.set(x, 0, z);
      m.rotation.y = rng.range(-0.35, 0.35);
      g.add(m);
    }
  }

  /* --- near side: shelves only. At a 50-degree pitch a tall mass here
         occludes the playfield, which is a worse failure than a dark edge. -- */
  for (let i = 0; i < 8; i++) {
    const x = -14 + i * 4 + rng.range(-0.8, 0.8);
    const z = 9.5 + rng.range(0, 2.6);
    const m = mass(rng, rng.range(2.2, 4.6), rng.range(0.5, 1.35), rng.range(1.4, 2.6), HUES[(i + 3) % HUES.length]!, -1);
    m.position.set(x, 0, z);
    m.rotation.y = rng.range(-0.4, 0.4);
    g.add(m);
  }

  /* --- corners: the four diagonal wedges, where a void hides ----------- */
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) {
        const x = sx * rng.range(11, 17);
        const z = sz * rng.range(10, 15);
        const m = mass(rng, rng.range(2.6, 5.6), rng.range(2.0, 5.0), rng.range(2.2, 4.6), HUES[(i + (sx > 0 ? 1 : 0)) % HUES.length]!, -3);
        m.position.set(x, 0, z);
        m.rotation.y = rng.range(-0.5, 0.5);
        g.add(m);
      }
    }
  }

  return g;
}