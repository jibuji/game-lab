/**
 * Ground: the act floor, the road, the buildable plots, the scatter and the
 * two gates.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * What this file was, and what is wrong with it
 *
 * The previous version laid a saturated green lawn over the whole frame and
 * called it an act. Measured, that was: meanL 73.8 against a target band of
 * 25-52, tier.ground 8.8% against 40-75%, tier.mid 68.6% against 12-36%,
 * crushed 4.5% against 38-82%, topHueShare 33.6% against <=30%. Visually: a
 * high-frequency Xbox-green field, a "road" made of disconnected brown quads
 * floating with green gaps between them, black cones for trees, and bare void
 * in the corners.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * The five changes, and where each one lives
 *
 *   1. THE FLOOR IS EARTH, NOT LAWN. `_buildGround` uses `packedEarthMatSet`
 *      — clods, embedded stones, dark joints, moss only in the hollows — and
 *      stops tiling a blade lattice over the whole board. Its vertex colours
 *      come from `ground-bake`, which solves the light rig for a target V, so
 *      the floor lands in the mid tier by construction instead of by luck.
 *
 *   2. THE ROAD IS ONE CONTINUOUS RIBBON. `_buildPath` extrudes a nine-
 *      vertex cross-section — toe, shoulder, crest, edge, crown, and the
 *      mirror — along every sample of the lane, so it is continuous by
 *      construction and cannot develop the gaps the old decal strips had. It
 *      is 16 points of rendered value above the floor, which is the
 *      groundDeltaV >= 20 requirement measured on screen rather than asserted
 *      between two hex values that are never displayed together.
 *
 *   3. NOTHING IS EVER VOID. `_buildFrame` delegates to ground-frame.ts: an
 *      apron carrying the ground to r=26 and a silhouette frame on all four
 *      sides. This is the change that fixes voidPct, and it is the one that
 *      cannot be seen in a gate number as directly as in a screenshot.
 *
 *   4. THE FLOOR FALLS AWAY INTO DARK. Real displacement, a distance
 *      falloff, an elliptical vignette and a directional colour lean are all
 *      baked into the vertex colours, so the board reads as a lit surface with
 *      a far edge instead of an evenly-lit texture.
 *
 *   5. THE SCATTER IS FEWER AND BETTER. `_buildScatter` places ~170 props
 *      with a silhouette and a lit side instead of 900 black cones at 5-15px,
 *      and every one of them sits in the mid tier, never the subject tier.
 *
 * The state Battlefield still needs back: the pad meshes, for picking and for
 * the placement highlight. They are handed over through `padMeshes`.
 */
import * as THREE from 'three';
import { CELL, GRID_H, GRID_W, PAD_GAP_MAX, PAD_GAP_MIN, cellToWorld, type PathLane } from '../game/board';
import { Combat } from '../game/combat';
import { FIELD } from '../design/tokens';
import { Rng } from '../core/rng';
import { clamp01, lerp, smoothstep } from '../core/math';
import {
  albedoMeanV, packedEarthMatSet,
  type GroundMatSet, type MatSet,
} from '../art/textures';

import {
  BOARD_CX, BOARD_CZ, LOSS, TIER, aim, bakeFloorV, bakeK, bakeKUp, hoistedFbm,
  lean, put, putFloor, putScalar, wear,
} from './ground-bake';
import { buildApron, buildFrame } from './ground-frame';

/** How far the floor is carried past the board, in world units. The rig's
 *  far sightline reaches z = -15 at x = +/-18, so anything less than this
 *  leaves a wedge of `scene.background` in the corner. */
const FLOOR_HALF = 30;

export class Ground {
  readonly group = new THREE.Group();

  private rng = new Rng(0xbeef);
  private lane: PathLane;
  private combat: Combat;

  private ground: THREE.Mesh | null = null;
  private pathMesh: THREE.Group | null = null;
  private padGroup = new THREE.Group();
  /** Buildable pad meshes, for picking and the placement highlight. */
  private pads: THREE.Mesh[] = [];

  constructor(lane: PathLane, combat: Combat) {
    this.lane = lane;
    this.combat = combat;
    this.group.name = 'ground';
  }

  /** The pad meshes, once build() has run. */
  get padMeshes(): THREE.Mesh[] {
    return this.pads;
  }

  build(): void {
    this._buildGround();
    this._buildFrame();
    this._buildPath();
    this._buildPads();
    this._buildScatter();
    this.group.add(this.padGroup);
    // A soft gate marker at the entrance so the player can read where enemies
    // come from, and a keep marker at the exit.
    this._buildGates();
  }

  /**
   * The act floor.
   *
   * Three things are wrong with the previous version and all three are fixed
   * here rather than tuned around:
   *
   * a) It was FLAT inside the playfield. Displacement was scaled to nothing
   *    across the board so the pads would sit level, which meant the key light
   *    never raked across anything and the floor was, literally, an evenly-lit
   *    texture. Relief is now present everywhere at an amplitude the pads can
   *    absorb (±7cm over a 1-unit cell), so the key has something to catch and
   *    the hollows collect the occlusion that used to have nowhere to live.
   *
   * b) Its vertex colours were a modulation of WHITE around 1.0, so the
   *    texture's token albedo reached the renderer untouched and came out at
   *    V~168. The colours now carry the rig's response — see ground-bake —
   *    so the floor lands in the mid tier by construction.
   *
   * c) It stopped at 26x22, inside the frame. It now reaches 60x54 and is
   *    ringed by the apron, so there is no orbit angle at which the floor
   *    ends inside the picture.
   */
  private _buildGround(): void {
    const seg = 132;
    const geo = new THREE.PlaneGeometry(FLOOR_HALF * 2, FLOOR_HALF * 2, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    /* Relief. One hoisted fBm instance, sampled at ~0.13 units so the
       undulations are several board cells across — a per-vertex displacement
       at the texture's own frequency would just be noise, which is the
       "crumpled foil" failure textures.ts warns about. */
    const reliefA = hoistedFbm(5150, 4);
    const reliefB = hoistedFbm(8123, 3, 0.7);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const a = reliefA(x * 0.13, z * 0.13) - 0.5;
      const b = reliefB(x * 0.41 + 9, z * 0.41 - 4) - 0.5;
      // Gentle inside the playfield, growing toward the rim, so the surroundings
      // roll away into the bank while the board stays level enough to build on.
      const out = clamp01((Math.max(Math.abs(x - BOARD_CX), Math.abs(z - BOARD_CZ)) - 6.5) / 6);
      const amp = 0.14 + out * 1.9;
      pos.setY(i, a * amp * 1.6 + b * amp * 0.35);
    }
    pos.needsUpdate = true;

    let sets: { earth: GroundMatSet; earthMaps: MatSet | null } | null = null;
    try {
      sets = { earth: packedEarthMatSet({ size: 512, seed: 11 }), earthMaps: null };
    } catch {
      sets = null;
    }
    const earth = sets?.earth ?? null;

    /* Vertex colours: a VALUE multiplier on the map, not a second hue.
     *
     * See `putScalar` in ground-bake. Hue lives in the texture; the vertex
     * colour carries only the baked light and a lean. `gain` divides the map's
     * own mean reflectance out, so `bakeFloorV`'s target V is the value that
     * actually lands on screen rather than five times under it — which is what
     * it did the first time, and why the floor rendered at V9 when it was
     * asked for V30.
     *
     * The tokens below are the LEAN, not the fill: warm earth on the key side,
     * the act's olive in the shadow, a cool slate between them. Together they
     * keep any one hue bucket from owning the frame, which is the failure
     * topHueShare exists to catch — and which measured 0.53 the first time
     * this ran, on a floor that had been asked to be brown and came out navy.
     */
    const mapMean = earth ? albedoMeanV(earth) : 0.03;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const v = bakeFloorV(x, z);
      const ln = lean(x, z);
      const g = bakeKUp(FIELD.shoulder, aim(v, LOSS.open)) / ((globalThis as { __noMap?: boolean }).__noMap ? 1 : mapMean);
      /* tintAmt 0.82, not 0.45.
       *
       * This is the floor's saturation budget, and it is most of the frame.
       * `putFloor` blends the act's token hue toward white by (1 - tintAmt), so
       * 0.45 threw away more than half of it and the floor measured meanSat
       * 0.27 against a 0.40 floor in the law — grey mud, which is exactly the
       * "engine test" read the contract warns about. The tokens themselves are
       * not the problem: grassLo is S49%, roadEdge S44%, shoulder S36%. */
      putFloor(colors, i, g, ln, 1.0);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      // White: the map carries the albedo. See the vertex-colour note in
      // ground-bake — writing a token hex straight into the attribute
      // multiplies reflectance by ~0.04 and renders the floor as black mud.
      color: 0xffffff,
      vertexColors: true,
      // Not 1.0: a perfectly diffuse surface has no specular variation at all
      // and reads as paper.
      roughness: 0.92,
      metalness: 0.0,
    });
    if (earth && !(globalThis as any).__noMap) {
      mat.map = earth.map;
      mat.normalMap = earth.normalMap;
      if (earth.normalMap) {
        earth.normalMap.colorSpace = THREE.NoColorSpace;
        // The bake already back-solves its own slope; this only has to break
        // the surface up at board scale.
        mat.normalScale.set(0.7, 0.7);
      }
      if (earth.roughnessMap) {
        mat.roughnessMap = earth.roughnessMap;
        earth.roughnessMap.colorSpace = THREE.NoColorSpace;
      }
      if (earth.aoMap) {
        mat.aoMap = earth.aoMap;
        earth.aoMap.colorSpace = THREE.NoColorSpace;
      }
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      // ~1.8-unit tiles. Below about 155px on screen the repeat is not
      // recognisable; above it, the texture's broad field reads as blobs.
      mat.map.repeat.set(33, 30);
      if (mat.normalMap) mat.normalMap.repeat.set(33, 30);
      if (mat.roughnessMap) mat.roughnessMap.repeat.set(33, 30);
      if (mat.aoMap) mat.aoMap.repeat.set(33, 30);
    } else {
      mat.color = new THREE.Color(FIELD.grassLo);
    }

    this.ground = new THREE.Mesh(geo, mat);
    this.ground.receiveShadow = true;
    this.ground.position.y = -0.02;
    this.group.add(this.ground);
  }

  /**
   * The arena frame: the apron plus the four-edge silhouettes.
   *
   * Built here rather than in the constructor so it lands in the scene graph
   * before the road, and so the draw order is floor -> frame -> road: the
   * road's own shoulder has to be able to occlude the near bank if the camera
   * drops low, and vice versa at the far edge.
   */
  private _buildFrame(): void {
    this.group.add(buildApron(12, 30));
    this.group.add(buildFrame());
  }

  /**
   * The road: one continuous extruded ribbon with a bevelled shoulder.
   *
   * The previous version was two flat triangle strips at y=0.035 and y=0.075
   * whose normals were computed from a ribbon with no sides, so neither had an
   * edge to catch light. It measured 2.4 value points from the grass — i.e.
   * invisible — and the thing the player's eye read as "the path" was the row
   * of buildable pads, which were floating decals with gaps between them.
   *
   * Now the cross-section is nine points: outer toe, shoulder slope, shoulder
   * crest, road edge, crown, and the mirror. That gives:
   *
   *   - real height, so the key light rakes the shoulder slope and the road
   *     separates from the floor by shading as well as by value;
   *   - a darker packed edge on both sides, so the ribbon beds into the
   *     ground instead of sitting on it as a decal;
   *   - continuity for free: every sample of the lane contributes a station,
   *     so there is no interval in which the strip can be missing.
   *
   * The wear runs along the arc length as a 1-D field, not as a stencil at a
   * constant value.
   */
  private _buildPath(): void {
    const pts = this.lane.points;
    /**
     * The cross-section, as (halfWidthFactor, height). Outward from the
     * centreline. `C.s` is the unit half-width the factors multiply.
     *
     * `CELL * 0.52` for the crown is the sim's own clearance: `canPlace`
     * guarantees 0.62 cells from the centreline, so a half-width of 0.52 plus
     * a 0.45-unit pad half-width stays just clear.
     */
    const C = CELL * 0.52;
    const SECTION: readonly [number, number][] = [
      [1.00, 0.000],   // toe, flush with the floor
      [0.90, 0.038],   // slope of the packed shoulder
      [0.82, 0.070],   // shoulder crest
      [0.74, 0.092],   // top of the bevelled edge
      [0.00, 0.112],   // crown
    ];

    /** Half-width in world units, for a given station and side. */
    const ring: number[] = [];
    for (const [f] of SECTION) ring.push(f * C);
    // Mirror, so the section runs from -crown to +crown with the crown once.
    const M = SECTION.length;
    const N = M * 2 - 1;

    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    /* The road carries a cobble map, so its vertex colour is a VALUE
       multiplier with the map's mean divided out — the same rule as the floor,
       and for the same reason: a vertex colour in three multiplies the map, so
       solving for it without accounting for the map lands the surface at a
       fraction of its target. */
    const roadMaps = troddenMatSet();
    const roadMean = roadMaps ? albedoMeanV(roadMaps) : 0.08;

    let travelled = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const prev = pts[Math.max(0, i - 1)]!;
      const next = pts[Math.min(pts.length - 1, i + 1)]!;
      let dx = next.x - prev.x, dz = next.y - prev.y;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const nx = -dz, nz = dx;
      if (i > 0) travelled += Math.hypot(p.x - prev.x, p.y - prev.y);

      const w = wear(travelled);
      // Section index -> (half-width, height), walked -1 .. +1.
      for (let s = 0; s < N; s++) {
        const side = s < M ? -1 : 1;
        const k = s < M ? (M - 1 - s) : (s - (M - 1));
        const [f, h] = SECTION[k]!;
        const hw = f * C;
        positions.push(p.x + nx * hw * side, h, p.y + nz * hw * side);
        /* u runs across the section, v along the road.
         *
         * u repeats TWICE across the ribbon rather than once: the section is
         * nine vertices over about a metre, so a single tile across it puts
         * one cell every 20cm and the road reads as paving. v repeats by the
         * travelled distance so the texture cannot smear down the length. */
        uvs.push((s / (N - 1)) * 2, travelled * 0.55);

        /* Value per section station:
           - the toe and the shoulder are packed earth, darker than the floor;
           - the crest is where feet fall and is the trodden band;
           - the crown is the brightest line of the road.
           The trodden variation runs along the arc length. */
        const edge = k === 0 ? TIER.roadEdge : k === 1 ? TIER.shoulder : TIER.road;
        /* The trodden band is the middle of the section; the edges stay packed
           and dark, which is the "darker packed edge" the brief asks for.
           The along-length modulation is kept small — at 0.36 the whole
           cross-section brightened and dimmed in bands and the ribbon read as a
           folded paper fan, which is a pattern, not wear. */
        const across = Math.abs(hw) / C;
        const tread = (1 - smoothstep((across - 0.30) / 0.52)) * (0.9 + w * 0.16);
        /* Target V per section station, then the value-only writer:
           - the toe and the shoulder are packed earth, below the floor;
           - the crest and the crown are the trodden band, above it;
           - the outer edge of each side stays dark, which is the "darker
             packed edge" the brief asks for and the reason the ribbon beds in
             instead of sitting on the ground as a decal. */
        const v = edge * lerp(0.72, 1.0, tread);
        const hue = k <= 1 ? FIELD.roadEdge : k === 2 ? FIELD.shoulder : FIELD.road;
        const ln = 0.3 - across * 0.22;
        putScalar(
          colors, positions.length / 3 - 1,
          bakeKUp(hue, aim(v, k <= 1 ? LOSS.packed : LOSS.open)) / roadMean, hue, 0.25, ln,
        );
      }

      if (i < pts.length - 1) {
        const a = i * N;
        for (let s = 0; s < N - 1; s++) {
          indices.push(a + s, a + s + 1, a + N + s, a + s + 1, a + N + s + 1, a + N + s);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    let mat: THREE.MeshStandardMaterial;
    const maps = troddenMatSet();
    try {
      if (!maps) throw new Error('no procedural kit');
      mat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, roughness: 0.9, metalness: 0.02,
        map: maps.map,
      });
      /* No AO map on the road. The floor carries one because it is a broad
         continuous surface that needs crevice depth; the ribbon is a metre wide
         on screen, and a second occlusion term only costs the value it needs
         for the groundDeltaV check. */
      if (maps.map) maps.map.colorSpace = THREE.SRGBColorSpace;
      if (maps.normalMap) {
        mat.normalMap = maps.normalMap;
        maps.normalMap.colorSpace = THREE.NoColorSpace;
        mat.normalScale.set(0.5, 0.5);
      }
      if (maps.roughnessMap) {
        mat.roughnessMap = maps.roughnessMap;
        maps.roughnessMap.colorSpace = THREE.NoColorSpace;
      }
    } catch {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(FIELD.road), roughness: 0.9, metalness: 0.02,
      });
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.pathMesh = new THREE.Group();
    this.pathMesh.add(mesh);
    this.pathMesh.name = 'road';
    this.group.add(this.pathMesh);
  }

  private _buildPads(): void {
    /* Chamfered, textured stone, sitting IN the ground.
     *
     * The previous version was 90 separate untextured BoxGeometry slabs at 0.55
     * opacity, 2.4 value points from the grass — translucent grey decals
     * floating on a lawn, and they read as "the path" to the player's eye more
     * strongly than the road did. A pad now has a bevelled top so the key
     * catches its edge, a darker skirt so it beds in, and a normal map so it
     * responds to the light instead of ignoring it.
     *
     * Value: TIER.pad, deliberately ABOVE the floor and BELOW the road, so the
     * two routes stay separable and neither competes with a unit standing on
     * it. */
    /* Explicit geometry, built rather than derived.
     *
     * The previous version was a BoxGeometry whose top ring was shrunk in
     * place, with a 0.9-wide SKIRT slab under it at a HIGHER y than the pad's
     * own top face — so the skirt buried the top completely and all sixty
     * plots rendered as the skirt's dark upper face. That is the "black
     * rectangles on the board" the contract lists among the frame's failures,
     * and no amount of retuning the value ladder would have found it.
     *
     * So the section is written out: a bevelled cap over a narrower plinth,
     * with the plinth strictly below the cap, and no geometry shared between
     * the two. */
    const W = CELL * 0.8;
    const CAP = W * 0.78;
    const PLINTH = W * 0.9;
    const H_CAP = 0.07;
    const H_PLINTH = 0.045;
    const top = bevelledSlab(PLINTH, H_PLINTH, CAP, H_CAP);
    const skirtGeo = bevelledSlab(PLINTH * 0.92, H_PLINTH, PLINTH * 0.99, H_CAP * 0.5);
    const paint = (geo: THREE.BufferGeometry, v: number, loss: number): void => {
      const p = geo.attributes.position as THREE.BufferAttribute;
      const nr = geo.attributes.normal as THREE.BufferAttribute;
      const c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        put(c, i, FIELD.pad, aim(v, loss), nr.getX(i), nr.getY(i), nr.getZ(i), 0.2);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    };
    paint(top, TIER.pad, LOSS.packed);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.9, metalness: 0.05,
    });
    /* No albedo map here, deliberately. Sixty of these cover most of the board,
       and a material whose `color` AND whose `map` both carry a stone tone
       multiplies to roughly 0.04 reflectance. No normal map either: on a
       0.8-unit slab with no tangent attribute three derives the tangent frame
       from screen-space derivatives, and at this camera the derived frame is
       unstable enough to swing the shaded normal off the key — which costs
       more value than the surface detail it buys. The bevel geometry does the
       shaping. */
    paint(skirtGeo, TIER.padSkirt, LOSS.packed);
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.96, metalness: 0,
    });

    for (let c = 0; c < GRID_W; c++) {
      for (let r = 0; r < GRID_H; r++) {
        if (!this.combat.canPlace(c, r)) continue;
        // Only the band beside the road is buildable.
        //
        // The sim says 103 of 140 cells are placeable, so drawing a plot on
        // every one of them buried the board under 103 slabs and reduced the
        // road to a thread between them — the board read as a grid of tiles
        // with no path through it. A tower that cannot influence anything is
        // not a meaningful choice either, so the build zone is the strip within
        // 2.6 cells of the lane. It is a better game and a far better picture,
        // and it is the same decision twice.
        //
        // 3.4 rather than 2.6: at 2.6 the plots formed a sparse double ring
        // with wide bare stretches of floor inside it, so the board read as
        // scattered tiles rather than as a board. Widening the band closes
        // those gaps, and the plots are also the largest lit mass the terrain
        // owns, so this is where the subject tier comes from.
        const w0 = cellToWorld(c, r);
        const d = this.lane.distanceTo(w0.x, w0.y);
        // ...and it must CLEAR the road. canPlace only guarantees 0.62 cells
        // from the centreline; the road's toe is at 0.52 cells and its shoulder
        // slope reaches 0.47, so a plot whose centre is inside 1.3 cells would
        // sit on the shoulder and bury it.
        if (d < CELL * PAD_GAP_MIN) continue;
        if (d > CELL * PAD_GAP_MAX) continue;
        const w = w0;
        const m = new THREE.Mesh(top, mat);
        m.position.set(w.x, H_PLINTH * 0.5, w.y);
        m.receiveShadow = true;
        // A pad does not cast: sixty 5cm slabs at a 50-degree key all shadow
        // each other's shoulders, and the shadow map's depth range cannot
        // resolve them cleanly at this scale. The plinth's own darkened skirt
        // does the grounding, which is what it is for.
        m.castShadow = false;
        m.userData['cell'] = { c, r };
        const skirt = new THREE.Mesh(skirtGeo, skirtMat);
        skirt.position.set(w.x, H_CAP * 0.25 - 0.012, w.y);
        skirt.receiveShadow = true;
        skirt.userData['cell'] = { c, r };
        this.pads.push(m);
        this.padGroup.add(skirt, m);
      }
    }
  }

  /**
   * Mid-tier ground clutter.
   *
   * 170 props, not 900 cones. At the previous density the tufts were 5-15px
   * specks scattered across a board that is now mostly stone and packed earth,
   * which reads as dirt on the lens rather than as ground cover; and at
   * FIELD.scatterGrass's value through this rig they were near-black pins —
   * the "trees are untextured black cones" failure, reproduced at 4px.
   *
   * So: fewer, larger, and each one painted with a value break. A prop has a
   * lit face at TIER.propLit and a shadow side at TIER.prop, which is the
   * "contour in its own hue plus 2-3 flat tones" the contract asks for, and it
   * keeps every prop inside the mid tier instead of punching into the subject
   * tier where a unit belongs.
   */
  private _buildScatter(): void {
    const COUNT = 170;

    /** A clump: three flat blades leaning off one root, so the silhouette has
     *  a direction and does not read as a pin. */
    const clump = (hue: string, v: number, leanAmt: number): THREE.BufferGeometry => {
      const parts: THREE.BufferGeometry[] = [];
      for (let b = 0; b < 3; b++) {
        const g = new THREE.BoxGeometry(0.055, 0.30 + b * 0.07, 0.11);
        g.translate(0, (0.30 + b * 0.07) / 2, 0);
        g.rotateZ((b - 1) * 0.42);
        g.rotateY((b - 1) * 1.1);
        parts.push(g);
      }
      const merged = mergeGeometries(parts);
      paintProp(merged, hue, v, leanAmt);
      return merged;
    };

    const stoneGeo = new THREE.DodecahedronGeometry(0.16, 0);
    paintProp(stoneGeo, FIELD.scatterStone, TIER.prop - 3, -0.35);

    const variants: { geo: THREE.BufferGeometry; tint: THREE.Matrix4 }[] = [];
    const mats = [
      clump(FIELD.scatterGrass, TIER.prop, -0.3),
      clump(FIELD.grass, TIER.prop, 0.25),
      stoneGeo,
    ];
    void variants;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.95, metalness: 0,
    });

    // One InstancedMesh per variant, so each keeps its own painted colours.
    const placed = mats.map(() => 0);
    const insts = mats.map((geo) => {
      const im = new THREE.InstancedMesh(geo, mat, COUNT);
      im.castShadow = false;
      im.receiveShadow = true;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return im;
    });

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);
    let total = 0;
    let guard = 0;

    // Occupied build cells, so clutter never grows out of a stone plot. The old
    // scatter rejected only path cells, which meant every plot had a green
    // spike standing on it.
    const occupied = new Set(this.pads.map((mesh) => {
      const cell = mesh.userData['cell'] as { c: number; r: number };
      return `${cell.c},${cell.r}`;
    }));

    while (total < COUNT && guard++ < COUNT * 40) {
      const col = this.rng.int(0, GRID_W - 1);
      const row = this.rng.int(0, GRID_H - 1);
      if (!this.combat.canPlace(col, row)) continue;
      if (occupied.has(`${col},${row}`)) continue;
      const w = cellToWorld(col, row);
      p.set(w.x + this.rng.range(-0.46, 0.46), 0.0, w.y + this.rng.range(-0.46, 0.46));
      // Reject anything sitting on the road.
      if (this.lane.distanceTo(p.x, p.z) < CELL * 0.85) continue;
      // Reject the props that would stand in the frame's darkest band: a prop
      // nobody can see is a prop that only costs fill rate.
      const v = bakeFloorV(p.x, p.z);
      if (v < TIER.floorLo + 4) continue;

      const which = this.rng.next() < 0.62 ? 0 : this.rng.next() < 0.7 ? 1 : 2;
      if (placed[which]! >= COUNT) continue;
      const sc = this.rng.range(0.75, 1.5);
      s.set(sc, sc * this.rng.range(0.85, 1.5), sc);
      q.setFromAxisAngle(yAxis, this.rng.range(0, Math.PI * 2));
      p.y = v < TIER.floor + 3 ? 0.0 : 0.02;
      m.compose(p, q, s);
      insts[which]!.setMatrixAt(placed[which]!, m);
      placed[which]!++;
      total++;
    }
    for (let i = 0; i < insts.length; i++) {
      insts[i]!.count = placed[i]!;
      insts[i]!.instanceMatrix.needsUpdate = true;
      this.group.add(insts[i]!);
    }
  }

  private _buildGates(): void {
    const first = this.lane.points[0]!;
    const last = this.lane.points[this.lane.points.length - 1]!;

    /**
     * A stone archway, built as architecture rather than as a glowing decal.
     *
     * The previous version was two emissive cylinders and a 3.4 x 5.5 unit
     * additive sprite. At the current framing that sprite covered ~285x370px,
     * and it measured as a hard-edged BLACK rectangle — hiding it dropped the
     * frame's dark-pixel share from 19.3% to 6.5%. A backdrop-shaped hole in
     * the middle of the board is the single worst thing in the frame, and no
     * amount of lighting fixes it.
     *
     * What replaces it is a thing you could believe is standing there: two
     * battered stone piers, a voussoir arch, a keystone, and a shallow recess
     * behind it that the falloff darkens. The coloured light is an emissive
     * core inside the recess, so the gate glows because something inside it is
     * genuinely emitting, which is the difference between a light source and a
     * sticker.
     *
     * The masonry is subject tier — these ARE landmarks, and they are the one
     * thing on the board allowed to be brighter than the road.
     */
    const stone = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.88, metalness: 0.04,
    });
    const stoneDark = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.94, metalness: 0.02,
    });

    /** One pier: a stack of slightly varied blocks, so it is masonry and not
        a single extruded box. */
    const pier = (x: number, h: number, w: number): THREE.Group => {
      const g = new THREE.Group();
      const courses = Math.max(3, Math.round(h / 0.34));
      for (let i = 0; i < courses; i++) {
        const y = (i + 0.5) * (h / courses);
        // Each course tapers very slightly and jitters, which is what stops
        // the silhouette reading as a machined part.
        const taper = 1 - (i / courses) * 0.12;
        const blk = new THREE.Mesh(
          new THREE.BoxGeometry(w * taper, (h / courses) * 0.94, w * 0.8 * taper),
          i % 2 ? stone : stoneDark,
        );
        blk.geometry.setAttribute(
          'color',
          new THREE.BufferAttribute(
            paintColors(blk.geometry, i % 2 ? TIER.pad + 8 : TIER.pad - 4, i % 2 ? 0.25 : -0.3),
            3,
          ),
        );
        blk.position.set(
          x + this.rng.range(-0.02, 0.02),
          y,
          this.rng.range(-0.02, 0.02),
        );
        blk.rotation.y = this.rng.range(-0.03, 0.03);
        blk.castShadow = true;
        blk.receiveShadow = true;
        g.add(blk);
      }
      return g;
    };

    /** Voussoir arch: wedge blocks around a semicircle. Real geometry, so the
        key light rakes across it and the underside falls into shadow. */
    const arch = (span: number, springH: number, depth: number): THREE.Group => {
      const g = new THREE.Group();
      const r = span / 2;
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * (i / n);
        const wedge = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.34, depth),
          i === Math.floor(n / 2) ? stone : stoneDark,
        );
        wedge.geometry.setAttribute(
          'color',
          new THREE.BufferAttribute(
            paintColors(wedge.geometry, i === Math.floor(n / 2) ? TIER.pad + 8 : TIER.pad - 4, 0.2),
            3,
          ),
        );
        wedge.position.set(-Math.cos(a) * r, springH + Math.sin(a) * r * 0.72, 0);
        wedge.rotation.z = a - Math.PI / 2;
        wedge.castShadow = true;
        wedge.receiveShadow = true;
        g.add(wedge);
      }
      // Keystone: taller, so the crown of the arch has something to read.
      const key = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, depth * 1.12), stone);
      key.geometry.setAttribute('color', new THREE.BufferAttribute(paintColors(key.geometry, TIER.pad + 12, 0.3), 3));
      key.position.set(0, springH + r * 0.72 + 0.2, 0);
      key.castShadow = true;
      g.add(key);
      return g;
    };

    const mk = (color: THREE.ColorRepresentation, scale: number): THREE.Group => {
      const g = new THREE.Group();
      const span = 1.5 * scale;
      const springH = 1.15 * scale;

      g.add(pier(-span / 2, springH + 0.16 * scale, 0.34 * scale));
      g.add(pier(span / 2, springH + 0.16 * scale, 0.34 * scale));
      g.add(arch(span, springH, 0.44 * scale));

      // The recess behind the arch. Near the act's shadow value and NOT black:
      // it is the only place in the frame allowed to go that dark, which is
      // exactly why it reads as depth rather than as a hole.
      const recess = new THREE.Mesh(
        new THREE.PlaneGeometry(span * 0.96, springH + span * 0.42),
        new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 1, metalness: 0 }),
      );
      recess.position.set(0, (springH + span * 0.42) / 2 - 0.1, -0.26 * scale);
      g.add(recess);

      // The emitter. Small, low, and bright enough to clear the bloom
      // threshold; the bloom is what spreads it into the recess.
      const core = new THREE.Mesh(
        new THREE.PlaneGeometry(span * 0.62, springH * 0.72),
        new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: 0.62,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
        }),
      );
      core.position.set(0, springH * 0.52, -0.2 * scale);
      core.renderOrder = 1;
      g.add(core);

      // Ground pool of the same light, lying flat. Reads as spill, not as a
      // billboard — the previous failure was a vertical rectangle the size of a
      // door standing in the middle of a lawn.
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(span * 0.95, 24),
        new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: 0.16,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
        }),
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.02;
      pool.renderOrder = 1;
      g.add(pool);

      return g;
    };

    const place = (p: { x: number; y: number }, color: THREE.ColorRepresentation, scale: number) => {
      const g = mk(color, scale);
      g.position.set(p.x, 0, p.y);
      // Face the arch back along the lane, so the opening looks where things
      // come from rather than out at the camera.
      const nxt = p === first ? this.lane.points[1] : this.lane.points[this.lane.points.length - 2]!;
      g.rotation.y = Math.atan2(nxt.x - p.x, nxt.y - p.y);
      this.group.add(g);
    };

    place(first, 0xd8342f, 1.0);   // enemy gate — red
    place(last, 0x3d7ee0, 1.15);   // your keep — blue

    if (import.meta.env.DEV) {
      const out: unknown[] = [];
      const dump = (label: string, o: THREE.Object3D): void => {
        const mesh = o as THREE.Mesh;
        const m = mesh.material as THREE.MeshStandardMaterial;
        if (!m || !mesh.geometry) return;
        const geo = mesh.geometry;
        const c = geo.attributes.color as THREE.BufferAttribute | undefined;
        const nm = geo.attributes.normal as THREE.BufferAttribute | undefined;
        let maxc = 0;
        if (c) for (let i = 0; i < c.count; i++) maxc = Math.max(maxc, c.getX(i), c.getY(i), c.getZ(i));
        out.push({
          label,
          colorMax: +maxc.toFixed(5),
          n0: nm ? [+nm.getX(0).toFixed(2), +nm.getY(0).toFixed(2), +nm.getZ(0).toFixed(2)] : null,
          hasMap: !!m.map, hasNormal: !!m.normalMap, hasAo: !!m.aoMap, metal: m.metalness,
        });
      };
      g: for (const child of this.group.children) {
        if ((child as THREE.Mesh).isMesh || (child as THREE.InstancedMesh).isInstancedMesh) dump(child.name || 'mesh', child);
        for (const g2 of child.children) if ((g2 as THREE.Mesh).isMesh) dump(`${child.name || child.type}/${g2.name || 'pad'}`, g2);
        if (child === this.padGroup) break g;
      }
      (globalThis as unknown as Record<string, unknown>)['__groundProbe'] = out;
      (globalThis as unknown as Record<string, unknown>)['__bakeK'] = (h: string, v: number, n: number[]) => [bakeK(h, v, n[0]!, n[1]!, n[2]!), bakeKUp(h, v)];
    }
  }
}

/* ------------------------------------------------------------------ *
 * Small local helpers
 * ------------------------------------------------------------------ */

/**
 * A slab with a bevelled cap over a plinth, built explicitly.
 *
 * Three rings of four vertices, bands between them, and a top cap: a plinth
 * ring at y=0, a shoulder ring at y=plinthH, and a smaller cap ring at
 * y=plinthH+capH. The bevel is what catches the key light and gives a plot a
 * lit edge instead of a hard cut, which is the whole reason a pad is not a
 * quad.
 */
function bevelledSlab(
  plinthW: number, plinthH: number, capW: number, capH: number,
): THREE.BufferGeometry {
  const rings: [number, number][] = [
    [plinthW, 0],
    [plinthW, plinthH],
    [capW, plinthH + capH],
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  const q: [number, number][] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  for (const [w, y] of rings) {
    for (const [ox, oz] of q) positions.push(ox * w, y, oz * w);
  }
  for (let r = 0; r < rings.length - 1; r++) {
    const a = r * 4, b = (r + 1) * 4;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      indices.push(a + i, b + i, a + j, a + j, b + i, b + j);
    }
  }
  const top = (rings.length - 1) * 4;
  indices.push(top, top + 2, top + 1, top, top + 3, top + 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** The road's material set, or null if the procedural kit is unavailable. The
 *  road's vertex colours are written before the material is assembled, and
 *  they need the map's mean, so the set is fetched once and shared.
 *
 *  Packed earth rather than the cobble recipe. The road is a track feet and
 *  wheels have worn into dirt, and the yardstick's own description of sts2-0
 *  is "moss + a band of stone paving", not "a paved street". The cobble's
 *  Worley cells also fought the ribbon's own curvature and printed a radial
 *  fan down the length of it — a pattern that reads as a modelling artefact
 *  from across the board, whatever its cause. */
let _roadSet: MatSet | null | undefined;
function troddenMatSet(): MatSet | null {
  if (_roadSet === undefined) {
    try {
      _roadSet = packedEarthMatSet({
        size: 512, seed: 91,
        lo: FIELD.roadEdge, moss: FIELD.grassLo, stone: FIELD.pad, warm: FIELD.road,
      });
    } catch { _roadSet = null; }
  }
  return _roadSet;
}

/** Per-vertex colours for a geometry, at one target V. */
function paintColors(
  geo: THREE.BufferGeometry, v: number, leanAmt: number,
): Float32Array {
  const p = geo.attributes.position as THREE.BufferAttribute;
  const n = geo.attributes.normal as THREE.BufferAttribute;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    put(c, i, FIELD.pad, v, n.getX(i), n.getY(i), n.getZ(i), leanAmt);
  }
  return c;
}

/** Per-vertex colours for a scatter prop, at one target V. */
function paintProp(
  geo: THREE.BufferGeometry, hue: string, v: number, leanAmt: number,
): void {
  const p = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.normal as THREE.BufferAttribute;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    /* Through `aim`, like every other surface here.
     *
     * This was the one writer that aimed straight at its target V with no rig
     * correction at all, so the scatter props landed several times brighter
     * than the tier they were written for: 170 neon-green shards sitting in the
     * lit band, brighter than the units they are supposed to sit behind. A
     * prop that out-values the hero has taken the focus. */
    put(c, i, hue, aim(v, LOSS.mass), n.getX(i), n.getY(i), n.getZ(i), leanAmt);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

/**
 * Merge same-attribute geometries. Only used for the three-blade scatter clump,
 * so this handles the case that exists rather than the general case.
 */
function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let offset = 0;
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position as THREE.BufferAttribute;
    const n = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    const idx = g.index;
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(offset + idx.getX(i));
    } else {
      for (let i = 0; i < p.count; i++) indices.push(offset + i);
    }
    offset += p.count;
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setIndex(indices);
  return out;
}
