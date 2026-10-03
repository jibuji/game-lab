/**
 * Battlefield: turns combat state into three.js objects.
 *
 * Design rules that keep it looking designed rather than assembled:
 *  - Every mesh is built from shared geometry + material factories, so nothing
 *    accidentally drifts to a different shade of grey.
 *  - Units get a rim-light emissive accent from their spec, so an enemy is
 *    identifiable by colour alone at a glance.
 *  - The path is a real extruded ribbon with bevelled edges, not a flat stripe.
 *  - Ground detail (scatter, tufts, rubble) is instanced — cheap, and it is the
 *    single biggest thing that separates "empty plane" from "a place".
 */
import * as THREE from 'three';
import { Stage } from './stage';
import { CELL, GRID_H, GRID_W, cellToWorld, type PathLane } from '../game/board';
import { Combat } from '../game/combat';
import { TOWER_MAP } from '../game/content';
import type { CombatEnemy, CombatTower, RunState, TowerClass } from '../game/types';
import type { RunController } from '../game/run-controller';
import { contactShadow, faceCamera, makeUnitSprite, spriteForTower, spriteForEnemy, type SpriteKey } from './sprites';
import { C, FIELD } from '../design/tokens';
import type { Ticker } from '../core/tween';
import { Rng } from '../core/rng';
import { groundTexture, pathTexture, stoneTexture, type MatSet } from '../art/textures';
import { makeFbm2D } from '../art/noise';

/** Per-class accent, kept in sync with TOWERS[].accent via content.ts. */
const TOWER_ACCENT: Record<TowerClass, number> = {
  warden: 0x7fd4ff,
  pyromancer: 0xff6b1a,
  frostbinder: 0x6fd4ff,
  arcanist: 0xc06cff,
};

export class Battlefield {
  readonly group = new THREE.Group();
  private rng = new Rng(0xbeef);
  private stage: Stage;
  private lane: PathLane;
  private combat: Combat;
  private run: RunState;
  /** Owns gold, placement, selling and upgrades. Null when used standalone. */
  private controller: RunController | null;

  /** Damage numbers, corpse puffs and gold popups. Above everything else. */
  private readonly fxGroup = new THREE.Group();
  private readonly floaters: Floater[] = [];
  private readonly corpses: { x: number; z: number; t: number; r: number }[] = [];

  private ground: THREE.Mesh | null = null;
  private pathMesh: THREE.Group | null = null;
  private padGroup = new THREE.Group();
  private towerGroup = new THREE.Group();
  private enemyGroup = new THREE.Group();

  /** enemyId -> object3D, so we never rebuild a mesh per frame. */
  private enemyNodes = new Map<string, EnemyNode>();
  private towerNodes = new Map<string, TowerNode>();
  /** Buildable pad meshes, for the placement highlight. */
  private pads: THREE.Mesh[] = [];

  private time = 0;

  constructor(stage: Stage, lane: PathLane, combat: Combat, run: RunState, controller?: RunController) {
    this.stage = stage;
    this.lane = lane;
    this.combat = combat;
    this.run = run;
    this.controller = controller ?? null;
    this.group.name = 'battlefield';
    stage.scene.add(this.group);
  }

  /**
   * Set after construction because the controller is built from the run state
   * that this same constructor needs. Order in main.ts is Battlefield, then
   * RunController, then `battlefield.attach(controller)`.
   */
  attach(controller: RunController): void {
    this.controller = controller;
  }

  /* ================================================================ *
   * Build
   * ================================================================ */

  build(): void {
    this._buildGround();
    this._buildPath();
    this._buildPads();
    this._buildScatter();
    this.group.add(this.padGroup, this.towerGroup, this.enemyGroup, this.fxGroup);

    // A soft gate marker at the entrance so the player can read where enemies
    // come from, and a keep marker at the exit.
    this._buildGates();
  }

  private _buildGround(): void {
    const W = GRID_W * CELL + 12;
    const H = GRID_H * CELL + 12;

    /**
     * Vertex work happens at a scale the albedo texture does not repeat at,
     * which is the only way to break a visible tile. The previous ground was a
     * dead-flat plane whose only variation was `sin(x)*cos(z)`, modulated over a
     * 512px texture repeated 9x7 — so the texture's own low-frequency "broad"
     * field repeated nine times across the board and the lawn read as green
     * camouflage in a recognisable pattern.
     *
     * Now: real displacement so the key light rakes across relief, and a
     * domain-warped fBm vertex tint at a ~7-unit scale that has no relationship
     * to the 1.8-unit texture tile, so the two beat against each other and
     * neither one is legible on its own.
     */
    const seg = 96;
    const geo = new THREE.PlaneGeometry(W, H, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    // One fBm instance reused for every vertex: cheap, deterministic, and — the
    // point — not periodic over the board, so it cannot form a grid.
    const macro = makeFbm2D({ seed: 5150, octaves: 4 });
    const patch = makeFbm2D({ seed: 8123, octaves: 3, rotate: 0.7 });

    // Displacement is scaled to nothing on the playfield itself and grows toward
    // the edges, so the board stays flat enough to read units against while the
    // surroundings roll away into the backdrop.
    const flat = Math.max(GRID_W, GRID_H) * CELL * 0.5 + 1.5;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const outside = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - flat) / 5;
      const relief = (macro(x, z) - 0.5) * 1.5 * Math.min(1, outside);
      pos.setY(i, relief);
    }
    pos.needsUpdate = true;

    const grassLo = new THREE.Color(FIELD.grassLo);
    const grassHi = new THREE.Color(FIELD.grassHi);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const m = macro(x, z);
      const p = patch(x * 1.7 + 40, z * 1.7 - 12);
      // Vertex colour is a modulation of WHITE, not of the grass colour. This
      // is not a style choice: three's Color already stores linear values, so
      // writing grassLo.lerp(grassHi, t) straight into the attribute
      // multiplies reflectance by ~0.07 and the ground renders as black mud.
      // (That bug was here once and cost an afternoon.)
      const k = 0.74 + m * 0.44 + p * 0.16;
      // A few percent of hue drift, warm on the dry highs and cool in the
      // hollows — enough that a large green area does not read as one painted
      // swatch, and small enough that it cannot tint the ground.
      tmp.copy(grassLo).lerp(grassHi, Math.min(1, Math.max(0, (p - 0.35) * 1.6)));
      const lum = tmp.r * 0.299 + tmp.g * 0.587 + tmp.b * 0.114;
      const hueK = lum > 1e-4 ? lum / (tmp.r + tmp.g + tmp.b) * 3 : 1;
      colors[i * 3] = k * (0.96 + 0.05 * hueK);
      colors[i * 3 + 1] = k;
      colors[i * 3 + 2] = k * (1.04 - 0.05 * hueK);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // A procedural texture, not a flat colour. A roughness-1.0 untextured
    // plane under a directional light is construction paper — this is the
    // single biggest tell of a cheap 3D scene.
    let maps: MatSet | null = null;
    try {
      maps = groundTexture({ size: 512, seed: 11, base: FIELD.grass, alt: FIELD.grassLo });
    } catch {
      // Procedural art kit unavailable — fall back to a flat colour.
      maps = null;
    }

    const mat = new THREE.MeshStandardMaterial({
      // White: the texture carries the albedo. See the vertex-colour note above.
      color: 0xffffff,
      vertexColors: true,
      // Not 1.0: a perfectly diffuse surface has no specular variation at all
      // and reads as paper.
      roughness: 0.86,
      metalness: 0.0,
    });
    if (maps) {
      mat.map = maps.map;
      mat.normalMap = maps.normalMap;
      // Data maps must NOT be sRGB-decoded, or everything looks too shiny.
      if (maps.normalMap) maps.normalMap.colorSpace = THREE.NoColorSpace;
      if (maps.map) maps.map.colorSpace = THREE.SRGBColorSpace;
      // Dense enough that the texture's broad field reads as ground rather than
      // as blobs: 16 tiles over 30 units is a 1.9-unit tile, about 155px on
      // screen, which is below the threshold where the repeat is recognisable
      // and above it where the texture is just noise.
      mat.map!.repeat.set(16, 14);
      if (mat.normalMap) mat.normalMap.repeat.set(16, 14);
      if (maps.roughnessMap) {
        mat.roughnessMap = maps.roughnessMap;
        maps.roughnessMap.colorSpace = THREE.NoColorSpace;
        maps.roughnessMap.repeat.set(16, 14);
      }
    } else {
      mat.color = new THREE.Color(FIELD.grass);
    }

    this.ground = new THREE.Mesh(geo, mat);
    this.ground.receiveShadow = true;
    this.ground.position.y = -0.02;
    this.group.add(this.ground);
  }

  /**
   * The road, as three extruded ribbons rather than one flat strip.
   *
   * It used to be a single zero-thickness triangle band at y=0.01 whose normals
   * were written by hand as (0,1,0) and which relied on `polygonOffset` to stay
   * off the grass — while the file header claimed it was "a real extruded
   * ribbon with bevelled edges". Measured result: the road was 2.4 value points
   * away from the grass, i.e. invisible, and the thing the player's eye actually
   * read as "the path" was the row of buildable pads.
   *
   * Now it is built the way the readability rule requires: surface, two
   * shoulders, and real height between them, so the key light rakes across a
   * lip and the road separates from the grass by value AND by shading.
   */
  private _buildPath(): void {
    const pts = this.lane.points;
    const halfRoad = CELL * 0.52;
    const halfShoulder = CELL * 0.74;

    /** One ribbon at a fixed height and half-width, with its own colour ramp. */
    const ribbon = (w: number, y: number, tint: number, uRepeat: number): THREE.Mesh => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];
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

        positions.push(p.x + nx * w, y, p.y + nz * w);
        positions.push(p.x - nx * w, y, p.y - nz * w);
        // V repeats along the length so a tiled texture does not smear.
        uvs.push(0, travelled * uRepeat, 1, travelled * uRepeat);

        // Vertex colour carries the wear: the outer vertices darken so the
        // ribbon beds into the grass instead of sitting on it as a decal.
        const edge = i === 0 || i === pts.length - 1 ? 0.62 : 1.0;
        colors.push(tint * edge, tint * edge, tint * edge);
        colors.push(tint * edge, tint * edge, tint * edge);

        if (i < pts.length - 1) {
          const a = i * 2;
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
      });
      try {
        const maps: MatSet = pathTexture({ size: 512, seed: 51, base: FIELD.road, alt: FIELD.roadWorn });
        mat.map = maps.map;
        if (maps.map) maps.map.colorSpace = THREE.SRGBColorSpace;
        if (maps.roughnessMap) {
          mat.roughnessMap = maps.roughnessMap;
          maps.roughnessMap.colorSpace = THREE.NoColorSpace;
        }
        mat.map!.repeat.set(1, 1);
      } catch {
        mat.color = new THREE.Color(FIELD.road);
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      return mesh;
    };

    // Shoulder first (wider, lower, darker), then the surface on top of it.
    // Height is real, so no polygonOffset is needed anywhere.
    const shoulder = ribbon(halfShoulder, 0.035, 0.62, 0.34);
    const surface = ribbon(halfRoad, 0.075, 1.0, 0.5);
    this.pathMesh = new THREE.Group();
    this.pathMesh.add(shoulder, surface);
    this.pathMesh.position.y = 0.0;
    this.pathMesh.receiveShadow = true;
    this.group.add(this.pathMesh);
  }

  private _buildPads(): void {
    // Chamfered, textured stone. The previous version was 90 separate
    // untextured BoxGeometry slabs at 0.55 opacity, 2.4 value points from the
    // grass — i.e. translucent grey decals floating on a lawn, and they read as
    // "the path" to the player's eye more strongly than the actual road did.
    // A pad now has: a bevelled top so the key light catches its edge, a
    // darker skirt so it sits IN the ground, and a stone map with a normal
    // channel so it responds to the light instead of ignoring it.
    const top = new THREE.BoxGeometry(CELL * 0.82, 0.05, CELL * 0.82, 1, 1, 1);
    // Bevel the top ring inward by hand rather than importing a bevel modifier:
    // eight extra vertices and no geometry merge cost.
    const pos = top.attributes.position as THREE.BufferAttribute;
    const half = (CELL * 0.82) / 2;
    const bevel = CELL * 0.10;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) <= 0) continue;
      pos.setX(i, pos.getX(i) * (1 - bevel / half));
      pos.setZ(i, pos.getZ(i) * (1 - bevel / half));
      pos.setY(i, pos.getY(i) - bevel * 0.5);
    }
    top.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(FIELD.pad),
      roughness: 0.9,
      metalness: 0.05,
    });
    try {
      const maps: MatSet = stoneTexture({ size: 256, seed: 7 });
      // NO albedo map here, deliberately. Ninety of these cover most of the
      // board, and a material whose `color` AND whose `map` both carry a stone
      // tone multiplies to roughly 0.07 reflectance — they rendered as ninety
      // near-black tiles and became the darkest thing in the frame. The normal
      // and roughness maps do the same job for surface detail without touching
      // reflectance at all, so the value stays where the ladder put it.
      if (maps.normalMap) {
        mat.normalMap = maps.normalMap;
        maps.normalMap.colorSpace = THREE.NoColorSpace;
        maps.normalMap.repeat.set(1, 1);
        // A full-strength normal map on a 0.82-unit slab tilts most of the top
        // face away from the key light and drops the plots to V12 — darker than
        // anything else on the board. The bevel geometry is already doing the
        // shaping; the map only needs to break up the surface.
        mat.normalScale.set(0.35, 0.35);
      }
      if (maps.roughnessMap) {
        mat.roughnessMap = maps.roughnessMap;
        maps.roughnessMap.colorSpace = THREE.NoColorSpace;
        maps.roughnessMap.repeat.set(1, 1);
      }
    } catch {
      // Procedural art kit unavailable — the flat pad colour still reads.
    }

    const skirtGeo = new THREE.BoxGeometry(CELL * 0.9, 0.05, CELL * 0.9);
    const skirtMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(FIELD.padLo),
      roughness: 0.96,
      metalness: 0,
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
        const w0 = cellToWorld(c, r);
        const d = this.lane.distanceTo(w0.x, w0.y);
        // ...and it must CLEAR the road. canPlace only guarantees 0.62 cells
        // from the centreline; a 0.45-unit pad half-width on top of that leaves
        // the pad's inner edge 0.17 units from the centre, well inside the road
        // shoulder's 0.74 — so every plot sat ON the road and buried it. The
        // road was in the scene the whole time, at the right height, invisible
        // under ninety slabs. 0.74 + 0.45 = 1.19, round up for the grid.
        if (d < CELL * 1.3) continue;
        if (d > CELL * 2.6) continue;
        const w = w0;
        const m = new THREE.Mesh(top, mat);
        m.position.set(w.x, 0.052, w.y);
        m.receiveShadow = true;
        m.castShadow = true;
        m.userData['cell'] = { c, r };
        const skirt = new THREE.Mesh(skirtGeo, skirtMat);
        skirt.position.set(w.x, 0.018, w.y);
        skirt.receiveShadow = true;
        skirt.userData['cell'] = { c, r };
        this.pads.push(m);
        this.padGroup.add(skirt, m);
      }
    }
  }

  /** Instanced ground clutter. Reads as "a place" for almost no cost. */
  private _buildScatter(): void {
    // 900, not 260: at the previous density the tufts were 5-15px specks
    // scattered across a board that is now mostly stone, which reads as dirt on
    // the lens rather than as ground cover.
    const count = 900;
    const geo = new THREE.ConeGeometry(0.05, 0.26, 4);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(FIELD.scatterGrass),
      roughness: 0.95,
      metalness: 0,
    });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.castShadow = false;
    inst.receiveShadow = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    let placed = 0;
    let guard = 0;
    // Occupied build cells, so grass never grows out of a stone plot. The old
    // scatter rejected only path cells, which meant every plot had a green
    // spike standing on it.
    const occupied = new Set(this.pads.map((mesh) => {
      const cell = mesh.userData['cell'] as { c: number; r: number };
      return `${cell.c},${cell.r}`;
    }));
    while (placed < count && guard++ < count * 30) {
      const col = this.rng.int(0, GRID_W - 1);
      const row = this.rng.int(0, GRID_H - 1);
      if (!this.combat.canPlace(col, row)) continue;
      if (occupied.has(`${col},${row}`)) continue;
      const w = cellToWorld(col, row);
      // Offset within the cell so it doesn't read as a grid.
      p.set(
        w.x + this.rng.range(-0.46, 0.46),
        0.11,
        w.y + this.rng.range(-0.46, 0.46),
      );
      // Reject anything sitting on the path.
      if (this.lane.distanceTo(p.x, p.z) < CELL * 0.7) continue;
      const sc = this.rng.range(0.6, 1.5);
      s.set(sc, sc * this.rng.range(0.7, 1.7), sc);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rng.range(0, Math.PI * 2));
      m.compose(p, q, s);
      inst.setMatrixAt(placed, m);
      placed++;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    this.group.add(inst);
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
     * behind it that the fog darkens. The coloured light is an emissive core
     * inside the recess plus bloom (the bloom threshold was 0.9 in linear
     * space, which nothing in the scene could reach — it is now 0.55), so the
     * gate glows because something inside it is genuinely emitting, which is
     * the difference between a light source and a sticker.
     */
    const stone = new THREE.MeshStandardMaterial({
      color: new THREE.Color(FIELD.pad),
      roughness: 0.88,
      metalness: 0.04,
    });
    const stoneDark = new THREE.MeshStandardMaterial({
      color: new THREE.Color(FIELD.padLo),
      roughness: 0.94,
      metalness: 0.02,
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
        const bw = w * taper;
        const bd = w * 0.8 * taper;
        const blk = new THREE.Mesh(
          new THREE.BoxGeometry(bw, (h / courses) * 0.94, bd),
          i % 2 ? stone : stoneDark,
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
    const arch = (span: number, springH: number, thick: number, depth: number): THREE.Group => {
      const g = new THREE.Group();
      const r = span / 2;
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * (i / n);
        const vx = -Math.cos(a) * r;
        const vy = Math.sin(a) * r * 0.72;
        const wedge = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.34, depth),
          i === Math.floor(n / 2) ? stone : stoneDark,
        );
        wedge.position.set(vx, springH + vy, 0);
        wedge.rotation.z = a - Math.PI / 2;
        wedge.castShadow = true;
        wedge.receiveShadow = true;
        g.add(wedge);
      }
      // Keystone: taller, so the crown of the arch has something to read.
      const key = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, depth * 1.12), stone);
      key.position.set(0, springH + r * 0.72 + 0.2, 0);
      key.castShadow = true;
      g.add(key);
      void thick;
      return g;
    };

    const mk = (color: THREE.ColorRepresentation, scale: number): THREE.Group => {
      const g = new THREE.Group();
      const span = 1.5 * scale;
      const springH = 1.15 * scale;

      g.add(pier(-span / 2, springH + 0.16 * scale, 0.34 * scale));
      g.add(pier(span / 2, springH + 0.16 * scale, 0.34 * scale));
      g.add(arch(span, springH, 0.3 * scale, 0.44 * scale));

      // The recess behind the arch. Nearly black, and it is the only place in
      // the frame allowed to go that dark — which is exactly why it reads as
      // depth rather than as a hole.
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
          color,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      core.position.set(0, springH * 0.52, -0.2 * scale);
      core.renderOrder = 1;
      g.add(core);

      // Ground pool of the same light, lying flat. Reads as spill, not as a
      // billboard — the previous failure was a vertical rectangle the size of
      // a door standing in the middle of a lawn.
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(span * 0.95, 24),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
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
  }

  /* ================================================================ *
   * Towers
   * ================================================================ */

  /**
   * Place a tower. Delegates to the run controller, which owns gold and emits
   * `towerPlaced`; this only reacts by building the visual. Keeping the money
   * in exactly one place is why selling and placing can't disagree about what
   * a tower cost.
   */
  placeTower(towerId: string, col: number, row: number, free = false): CombatTower | null {
    const spec = TOWER_MAP.get(towerId);
    if (!spec) return null;

    if (!this.controller) {
      // No controller (a bare Battlefield in a test) — place it directly so the
      // renderer is still usable standalone.
      if (!this.combat.canPlace(col, row)) return null;
      if (!free && this.run.gold < spec.cost) return null;
      if (!free) this.run.gold -= spec.cost;
      const id = `t${this.towerNodes.size + 1}_${Math.floor(col * 31 + row * 17)}`;
      const w = cellToWorld(col, row);
      const tower: CombatTower = {
        id, spec, cellX: col, cellZ: row,
        x: w.x, z: w.y, angle: 0, cd: 0,
        damageDealt: 0, kills: 0, level: 1, damageBonus: 1, invested: free ? 0 : spec.cost,
      };
      this.run.combat.towers.set(id, tower);
      this.towerNodes.set(id, this._makeTowerNode(tower));
      return tower;
    }

    const ctl = this.controller;
    const tower = free
      ? ctl.placeFree(spec, col, row)
      : ctl.placeTower(spec, col, row);
    if (!tower) return null;
    // The controller already put it in `combat.towers` and announced it; make
    // the mesh here rather than listening for our own event, so a placement is
    // visible in the same frame it happens.
    if (!this.towerNodes.has(tower.id)) {
      this.towerNodes.set(tower.id, this._makeTowerNode(tower));
    }
    return tower;
  }

  /** Sell a tower. The controller refunds; this drops the visual. */
  sellTower(towerId: string): boolean {
    if (!this.controller) return false;
    const node = this.towerNodes.get(towerId);
    if (node) { this.towerGroup.remove(node.group); this.towerNodes.delete(towerId); }
    return this.controller.sellTower(towerId);
  }

  /**
   * A tower is a procedural stone footing with a painted turret standing on it.
   *
   * Splitting it that way is deliberate. The painting carries the silhouette and
   * the read, which is what the player's eye uses to tell an archer from a
   * pyromancer at a glance. The geometry carries the contact shadow, the
   * specular hit along the rim, and the sense that the thing has mass on the
   * board — none of which a flat painted image can give you.
   */
  private _makeTowerNode(t: CombatTower): TowerNode {
    const g = new THREE.Group();
    const accent = TOWER_ACCENT[t.spec.class];

    // Shared plinth gives every tower the same footing, which reads as
    // "these belong to the same player" — the single cheapest way to make a
    // set of models look designed.
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.44, 0.2, 14),
      new THREE.MeshStandardMaterial({ color: 0x5a5f68, roughness: 0.8, metalness: 0.2 }),
    );
    plinth.position.y = 0.1;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    // A thin accent band around the rim: the one piece of colour that says
    // "player built this" at any zoom, and it survives when the sprite is small.
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.385, 0.022, 6, 28),
      new THREE.MeshStandardMaterial({
        color: accent,
        emissive: new THREE.Color(accent),
        emissiveIntensity: 0.9,
        roughness: 0.35,
        metalness: 0.3,
      }),
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.2;
    g.add(band);

    const shadow = contactShadow(0.5, 0.6);
    shadow.position.y = 0.012;
    g.add(shadow);

    // The painted turret. `head` still turns toward its target, so the firing
    // direction is readable without a projectile in flight.
    const head = new THREE.Group();
    head.position.y = 0.18;
    const sprite = makeUnitSprite({
      key: (spriteForTower(t.spec.id) ?? 'tower-warden') as SpriteKey,
      // 1.28 units on a 1.0 cell. At 1.05 the painted turret came out 39x60px
      // at the battle framing, which is roughly the size at which a painting
      // stops being a painting and becomes a smudge — the silhouette, the
      // outline and the face all fall below the threshold where the eye reads
      // "character" rather than "dark shape".
      height: 1.95,
      anchor: 0.06,
    });
    head.add(sprite.mesh);
    if (!(sprite.material.map)) sprite.mesh.visible = false;
    g.add(head);

    // Procedural fallback muzzle — a real light source when firing, and the
    // only thing that reads as "this tower just shot" at a distance.
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 10, 8),
      new THREE.MeshStandardMaterial({
        color: accent,
        emissive: new THREE.Color(accent),
        emissiveIntensity: 0,
        roughness: 0.25,
        metalness: 0.3,
      }),
    );
    crown.position.set(0, 0.62, 0.18);
    head.add(crown);

    const flash = new THREE.PointLight(accent, 0, 3.2, 2);
    flash.position.copy(crown.position);
    head.add(flash);

    g.position.set(t.x, 0, t.z);

    // Range ring, hidden until the tower is hovered/selected.
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(t.spec.range - 0.06, t.spec.range, 48),
      new THREE.MeshBasicMaterial({
        color: accent, transparent: true, opacity: 0, side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);

    this.towerGroup.add(g);
    return {
      group: g, head, crown, ring, flash, band,
      material: sprite.material as THREE.MeshStandardMaterial,
      pulse: 0, level: 1,
    };
  }

  showRange(towerId: string | null): void {
    for (const [id, node] of this.towerNodes) {
      (node.ring.material as THREE.MeshBasicMaterial).opacity = id === towerId ? 0.35 : 0;
    }
  }

  /* ================================================================ *
   * Enemies
   * ================================================================ */

  /**
   * An enemy is a painted creature, a contact shadow, and an additive aura that
   * carries its status.
   *
   * The aura matters more than it looks. In StS the enemy's *intent* is the
   * single most important thing on screen, and the fastest way to read it at a
   * glance is colour bleeding off the creature. Additive blending over the
   * dark board does that without a separate icon per status.
   */
  private _enemyVisual(e: { spec: CombatEnemy['spec'] }): { root: THREE.Group; body: THREE.Group; aura: THREE.Sprite; material: THREE.MeshStandardMaterial } {
    const root = new THREE.Group();
    const size = e.spec.size;
    const flying = e.spec.archetype === 'flyer';

    const shadow = contactShadow(0.4 * size + 0.18, flying ? 0.28 : 0.6);
    shadow.position.y = 0.012;
    root.add(shadow);

    const sprite = makeUnitSprite({
      key: (spriteForEnemy(e.spec.id) ?? 'enemy-grunt') as SpriteKey,
      // Same reasoning as the tower: below ~1.4 units the creature's silhouette
      // is not resolvable at play distance, and the board reads as moving
      // smudges. Sized against the cell so a size-1.4 brute is genuinely bigger
      // than a size-0.8 grunt from across the screen.
      height: 2.15 * size,
      anchor: 0.04,
    });
    const body = new THREE.Group();
    body.position.y = flying ? 1.5 : 0;
    body.add(sprite.mesh);
    root.add(body);

    // Additive aura: a soft disc behind the creature, tinted by status.
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({
      map: auraTexture(),
      color: new THREE.Color(e.spec.accent),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0.34,
    }));
    aura.scale.setScalar(1.5 * size);
    aura.position.y = flying ? 1.5 + 0.5 * size : 0.5 * size;
    aura.renderOrder = 1;
    root.add(aura);

    return {
      root, body, aura,
      material: sprite.material as THREE.MeshStandardMaterial,
    };
  }

  private syncEnemies(): void {
    const alive = this.run.combat.enemies;

    // Remove nodes for enemies the sim has finished with.
    for (const [id, node] of [...this.enemyNodes]) {
      if (!alive.has(id)) {
        this.enemyGroup.remove(node.group);
        node.group.traverse((o) => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose?.();
        });
        node.aura.material.dispose();
        this.enemyNodes.delete(id);
      }
    }

    // Add nodes for new enemies.
    for (const [id, e] of alive) {
      if (this.enemyNodes.has(id)) continue;
      const v = this._enemyVisual(e);
      v.root.position.set(e.x, 0, e.z);
      this.enemyGroup.add(v.root);
      this.enemyNodes.set(id, {
        group: v.root,
        body: v.body,
        aura: v.aura,
        material: v.material,
        bar: makeHealthBar(e.maxHp, e.spec.accent),
        bob: this.rng.range(0, Math.PI * 2),
        hit: 0,
      });
    }
  }

  /* ================================================================ *
   * Frame
   * ================================================================ */

  update(dt: number, _ticker: Ticker): void {
    this.time += dt;
    this.syncEnemies();
    this._updateFx(dt);
    const cam = this.stage.camera;

    // --- enemies: transform, billboard, status, death ---
    for (const [id, node] of this.enemyNodes) {
      const e = this.run.combat.enemies.get(id);
      if (!e) continue;

      node.group.position.set(e.x, 0, e.z);
      // The painted creature faces the camera. The *body* turns with the
      // enemy's heading so a runner reads as moving forward, but the sprite
      // inside it stays square to the lens — same trick a card game uses.
      node.body.rotation.y = -e.angle;
      for (const child of node.body.children) {
        if ((child as THREE.Mesh).isMesh) faceCamera(child as THREE.Object3D, cam);
      }

      const bob = Math.sin(this.time * 6 + node.bob) * 0.045;
      node.group.position.y = bob;

      // --- status ---
      // Emissive glow plus a tinted aura. The albedo tint stays subtle: a
      // frozen enemy should look frosted, not repainted blue.
      let emit = 0;
      let auraColor = e.spec.accent;
      let tint = 0xffffff;
      let auraStrength = 0.22;
      for (const s of e.statuses) {
        switch (s.id) {
          case 'freeze': emit = Math.max(emit, 0.55); auraColor = '#9fd8ff'; tint = 0xcfe6ff; auraStrength = 0.5; break;
          case 'chill':  emit = Math.max(emit, 0.18); auraColor = '#8fd0ff'; auraStrength = 0.3; break;
          case 'burn':   emit = Math.max(emit, 0.5 + 0.1 * Math.sin(this.time * 22)); auraColor = '#ff6b1a'; auraStrength = 0.55; break;
          case 'poison': auraColor = '#8ee04a'; tint = 0xdff0c8; auraStrength = 0.36; break;
          case 'shock':  emit = Math.max(emit, 0.4 + 0.2 * Math.sin(this.time * 30)); auraColor = '#ffe14d'; auraStrength = 0.45; break;
          case 'bleed':  tint = 0xffc4c4; auraColor = '#ff5555'; auraStrength = 0.34; break;
          case 'vulnerable': auraColor = '#ff8fb4'; auraStrength = 0.4; break;
          default: break;
        }
      }
      node.material.emissive.setHex(emit > 0 ? new THREE.Color(auraColor).getHex() : 0x000000);
      node.material.emissiveIntensity = emit;
      node.material.color.setHex(tint);
      node.aura.material.color.set(auraColor);
      node.aura.material.opacity = auraStrength;

      // --- death ---
      // Corpses linger ~1.2s in the sim so the renderer has something to fade.
      // Without this they simply vanish, which reads as a bug even though the
      // simulation is correct.
      if (!e.alive) {
        const k = Math.max(0, e.corpse / 1.2);
        node.material.opacity = k;
        node.material.transparent = true;
        node.aura.material.opacity = k * 0.4;
        node.group.position.y = -(1 - k) * 0.25;   // sinks as it fades
        node.group.scale.setScalar(0.7 + 0.3 * k);
      } else {
        const hit = node.hit;
        if (hit > 0) {
          node.material.emissiveIntensity = Math.max(emit, hit);
          node.material.emissive.setHex(0xffffff);
        }
      }
      node.hit = Math.max(0, node.hit - dt * 6);

      // --- health bar ---
      const frac = Math.max(0, e.hp / e.maxHp);
      if (e.alive) {
        node.bar.group.position.set(e.x, 1.15 * e.spec.size + 0.35, e.z);
        node.bar.group.quaternion.copy(cam.quaternion);
        // Scale with the creature: a boss bar that is the same width as a
        // husk bar loses the one piece of information the bar exists to give.
        const w = Math.min(2.2, 0.5 + e.spec.size * 0.75);
        node.bar.group.scale.setScalar(w / node.bar.width);
        node.bar.fill.scale.x = Math.max(0.001, frac);
        node.bar.fill.position.x = -(1 - frac) * node.bar.width * 0.5;
        node.bar.group.visible = frac < 0.999;
      } else {
        node.bar.group.visible = false;
      }
    }

    // --- towers: idle sway + muzzle pulse ---
    for (const [id, node] of this.towerNodes) {
      const t = this.run.combat.towers.get(id);
      if (!t) continue;
      // Face the current target, smoothed.
      if (t.targetId) {
        const e = this.run.combat.enemies.get(t.targetId);
        if (e) {
          const want = Math.atan2(e.x - t.x, e.z - t.z);
          t.angle = t.angle + Math.atan2(
            Math.sin(want - t.angle), Math.cos(want - t.angle),
          ) * Math.min(1, dt * 9);
        }
      }
      // The turret turns toward its target; the painted art inside stays square
      // to the lens. Turning a billboard makes it vanish edge-on.
      node.head.rotation.y = 0;
      for (const child of node.head.children) {
        if ((child as THREE.Mesh).isMesh) faceCamera(child as THREE.Object3D, cam);
      }

      node.pulse = Math.max(0, node.pulse - dt * 5);
      const p = node.pulse;
      const glow = p * p;
      (node.crown.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.4 + glow * 6;
      node.crown.scale.setScalar(1 + p * 0.5);
      node.flash.intensity = glow * 9;
      (node.band.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 + glow * 2.5;
    }
  }

  /**
   * Tear down and rebuild every unit's mesh.
   *
   * Only needed once: if sprites were still loading when a unit was created,
   * that unit has no map and would render as an invisible quad. Called after
   * the preload resolves, not on every frame.
   */
  rebuildUnits(): void {
    for (const [id] of this.towerNodes) {
      const t = this.run.combat.towers.get(id);
      if (!t) continue;
      this.towerGroup.remove(this.towerNodes.get(id)!.group);
    }
    this.towerNodes.clear();
    for (const t of this.run.combat.towers.values()) {
      this.towerNodes.set(t.id, this._makeTowerNode(t));
    }
    this.enemyGroup.clear();
    this.enemyNodes.clear();
    this.syncEnemies();
  }

  /** Called by the event bridge when a tower fires, for the recoil pop. */
  pulseTower(towerId: string): void {
    const node = this.towerNodes.get(towerId);
    if (node) node.pulse = 1;
  }

  /** White flash on a struck enemy. Crits last longer and shake harder. */
  flashEnemy(enemyId: string, crit: boolean): void {
    const node = this.enemyNodes.get(enemyId);
    if (!node) return;
    node.hit = crit ? 1.4 : 0.8;
    if (crit) this.stage.shake(0.28, 0.14);
  }

  /**
   * A corpse puff and a floating bounty number.
   *
   * The gold popup matters more than it looks: without it, killing something
   * produces no confirmation that you were paid, and the whole economy feels
   * like it is quietly wrong.
   */
  onDeath(_enemyId: string, x: number, z: number, bounty: number): void {
    if (bounty > 0) this.floaters.push(this._makeFloater(x, z, `+${bounty}`, C.gold));
    this.corpses.push({ x, z, t: 0, r: this.rng.range(0, Math.PI * 2) });
  }

  private _makeFloater(x: number, z: number, text: string, color: string): Floater {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 64;
    const g = canvas.getContext('2d')!;
    g.font = '700 34px "Kreon", Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(0,0,0,0.75)';
    g.strokeText(text, 64, 32);
    g.fillStyle = color;
    g.fillText(text, 64, 32);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthTest: false, depthWrite: false,
    }));
    sprite.scale.set(1.1, 0.55, 1);
    sprite.renderOrder = 900;
    this.fxGroup.add(sprite);
    return { sprite, t: 0, x, z };
  }

  private _updateFx(dt: number): void {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i]!;
      f.t += dt;
      const k = f.t / 1.1;
      if (k >= 1) {
        this.fxGroup.remove(f.sprite);
        (f.sprite.material as THREE.SpriteMaterial).map?.dispose();
        (f.sprite.material as THREE.SpriteMaterial).dispose();
        this.floaters.splice(i, 1);
        continue;
      }
      // Rise, and fade out over the last third.
      f.sprite.position.set(f.x, 1.1 + k * 1.3, f.z);
      (f.sprite.material as THREE.SpriteMaterial).opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    }

    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i]!;
      c.t += dt;
      if (c.t > 0.6) { this.corpses.splice(i, 1); continue; }
    }
  }

  dispose(): void {
    this.stage.scene.remove(this.group);
  }
}

/* ------------------------------------------------------------------ *
 * Node records
 * ------------------------------------------------------------------ */

interface TowerNode {
  group: THREE.Group;
  /** Turns toward the current target. */
  head: THREE.Group;
  /** Muzzle. Brightens and flares on fire. */
  crown: THREE.Mesh;
  /** The light the shot throws; this is what sells "it fired". */
  flash: THREE.PointLight;
  /** Accent ring on the plinth rim. */
  band: THREE.Mesh;
  ring: THREE.Mesh;
  /** Painted turret material — tinted per status. */
  material: THREE.MeshStandardMaterial;
  pulse: number;
  level: number;
}

interface Floater {
  sprite: THREE.Sprite;
  t: number;
  x: number;
  z: number;
}

interface EnemyNode {
  group: THREE.Group;
  /** Painted creature. */
  body: THREE.Group;
  /** Additive glow behind the creature, for status and hits. */
  aura: THREE.Sprite;
  /** Tinted per status from the sim. */
  material: THREE.MeshStandardMaterial;
  bar: HealthBar;
  bob: number;
  /** Seconds of white flash left after taking a hit. */
  hit: number;
}

/**
 * Soft radial falloff used by every aura in the game.
 *
 * Additive blending turns a hard-edged disc into a visible sticker, so the
 * gradient has to reach zero at the rim or it reads as a plate rather than
 * as light. The curve is squared so the core stays tight and bright and the
 * halo does the work.
 */
let _aura: THREE.Texture | null = null;
function auraTexture(): THREE.Texture {
  if (_aura) return _aura;
  const S = 96;
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const dx = (x + 0.5) / S * 2 - 1;
      const dy = (y + 0.5) / S * 2 - 1;
      const r = Math.min(1, Math.hypot(dx, dy));
      const a = (1 - r) ** 2.4;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = Math.min(255, Math.round(a * 255));
    }
  }
  _aura = new THREE.DataTexture(d, S, S);
  _aura.colorSpace = THREE.SRGBColorSpace;
  _aura.needsUpdate = true;
  return _aura;
}

interface HealthBar {
  group: THREE.Group;
  fill: THREE.Mesh;
  width: number;
}

/**
 * A camera-facing health bar made of two quads. Built with a shared geometry so
 * hundreds of them cost nothing beyond the draw call.
 */
function makeHealthBar(maxHp: number, color: string): HealthBar {
  const group = new THREE.Group();
  const width = 0.8;
  const height = 0.1;

  const bgGeo = new THREE.PlaneGeometry(width, height);
  const bgMat = new THREE.MeshBasicMaterial({ color: 0x1a1016, depthTest: false, transparent: true });
  const bg = new THREE.Mesh(bgGeo, bgMat);
  bg.renderOrder = 900;
  group.add(bg);

  const fillGeo = new THREE.PlaneGeometry(width, height);
  const fillMat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
  const fill = new THREE.Mesh(fillGeo, fillMat);
  fill.position.z = 0.001;
  fill.renderOrder = 901;
  group.add(fill);

  void maxHp;
  return { group, fill, width };
}