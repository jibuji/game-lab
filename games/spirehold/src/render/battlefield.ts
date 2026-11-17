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
import { Stage, disposeTree } from './stage';
import { cellToWorld, type PathLane } from '../game/board';
import { Combat } from '../game/combat';
import { TOWER_MAP } from '../game/content';
import type { CombatEnemy, CombatTower, RunState, TowerClass } from '../game/types';
import type { RunController } from '../game/run-controller';
import { contactShadow, faceCamera, makeUnitSprite, applyArmour, setContourHue, spriteForTower, spriteForEnemy, spriteFailures, type SpriteKey } from './sprites';
import { Ground } from './ground';
import { C } from '../design/tokens';
import type { Ticker } from '../core/tween';
import { Rng } from '../core/rng';

/** Per-class accent, kept in sync with TOWERS[].accent via content.ts. */
const TOWER_ACCENT: Record<TowerClass, number> = {
  warden: 0x7fd4ff,
  pyromancer: 0xff6b1a,
  frostbinder: 0x6fd4ff,
  arcanist: 0xc06cff,
};

/**
 * How tall a unit is drawn, in world units, on a 1.0 cell.
 *
 * These are staging numbers and they are the whole difference between "a
 * character on a board" and "a sticker on a lawn". Measured at the battle
 * framing (1600x900): the first pass used 1.95 / 2.15, which drew a tower at
 * 102px and a grunt at 118px — 11-13% of frame height, where the gate cannot
 * tell a character from a speck. The second pass overcorrected to 2.95 / 2.70
 * and drew a tower at ~300px, 33% of frame height, which is nearly twice the
 * reference and starts crowding the units out of each other's silhouette.
 *
 * The bar, read off `reference/sts2-0.jpg`: the golem spans y455-735 of 1080,
 * so 25% of frame height; the Ironclad the same. At this framing 102px of quad
 * is 1 world unit, so a tower wants ~2.45 and a size-1.0 enemy ~1.95. Both are
 * still scaled by `spec.size`, so a brute is genuinely bigger than a husk.
 */
const TOWER_HEIGHT = 2.45;
const ENEMY_HEIGHT = 1.95;

/**
 * The muzzle flash, budgeted rather than guessed.
 *
 * `MAX_FLASH` is the peak `PointLight` intensity at the crown. What makes it a
 * budget and not a taste call is `decay = 2`: illuminance at distance `d` is
 * `I / d²`, and the nearest surface the light reaches is the plinth top about
 * 0.4 units below the crown, so the peak it can put on the board scales as
 * `MAX_FLASH / 0.16`. Every value above roughly 0.7 stops being a flash and
 * becomes a lit crater under the tower that the bloom pass then smears across a
 * third of the frame. Verified by forcing every tower on the board to fire at
 * once and measuring the focus tier: see TRACK-REPORT.md.
 */
const MAX_FLASH = 0.7;
const FLASH_RADIUS = 1.7;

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

  private terrain: Ground | null = null;
  private towerGroup = new THREE.Group();
  private enemyGroup = new THREE.Group();

  /** enemyId -> object3D, so we never rebuild a mesh per frame. */
  private enemyNodes = new Map<string, EnemyNode>();
  private towerNodes = new Map<string, TowerNode>();
  /**
   * Units standing on nothing, because their PNG is missing.
   *
   * Surfaced rather than swallowed: a capture that silently contains a stand-in
   * is not evidence about the painted art, and the number has to be visible in
   * the track report for anyone reading the frame to know which units they are
   * actually judging.
   */
  readonly fallbackUnits = new Set<string>();
  /** Buildable pad meshes, for picking and the placement highlight. */
  private pads: THREE.Mesh[] = [];

  /**
   * The buildable plots, once build() has run.
   *
   * Terrain builds them; this re-exposes them because picking and the
   * placement highlight are unit-layer concerns that read the board, not
   * terrain's own state.
   */
  get padMeshes(): THREE.Mesh[] {
    return this.pads;
  }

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
    this.terrain = new Ground(this.lane, this.combat);
    this.terrain.build();
    this.group.add(this.terrain.group, this.towerGroup, this.enemyGroup, this.fxGroup);
    // The pads are the placement surface and the highlight target, so the
    // terrain owns building them and Battlefield keeps the handles.
    this.pads = this.terrain.padMeshes;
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

    const shadow = contactShadow(0.62, 0.62);
    shadow.position.y = 0.012;
    g.add(shadow);

    // The painted turret, with its contour shell behind it. `head` still turns
    // toward its target, so the firing direction is readable without a
    // projectile in flight.
    const head = new THREE.Group();
    head.position.y = 0.18;
    const sprite = makeUnitSprite({
      key: (spriteForTower(t.spec.id) ?? 'tower-warden') as SpriteKey,
      height: TOWER_HEIGHT,
      anchor: 0.06,
    });
    if (sprite) {
      head.add(sprite.contour, sprite.mesh);
    } else {
      // No art, no stand-in: an empty plinth. That is honest — "unfinished"
      // rather than "a hole in the board" — and it cannot ship unseen because
      // `spriteFailures` and `fallbackUnits` both name it.
      this.fallbackUnits.add(`tower:${t.id}`);
    }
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

    // Range and intensity are both capped, and both caps are the focus budget.
    // The bloom pass runs in LINEAR HDR with threshold 0.55 and the tone map
    // runs at exposure 2.25, which puts the gate's V85 line at a scene
    // luminance of about 0.36 — so a light that looks reasonable in isolation
    // is already over the focus ceiling once two towers fire at once. The old
    // numbers (intensity 9 over a 3.2-unit radius) measured 12% of a capture
    // above V85 against a 5% ceiling. `MAX_FLASH` is the number that keeps a
    // simultaneous volley inside it: a muzzle flash should read as a flash ON
    // the tower, not as a fog bank.
    const flash = new THREE.PointLight(accent, 0, FLASH_RADIUS, 2);
    flash.position.copy(crown.position);
    head.add(flash);

    g.position.set(t.x, 0, t.z);

    // Range ring, hidden until the tower is hovered/selected.
    //
    // `depthWrite: false` is not an optimisation here, it is the same bug as
    // the unit quad in a different costume: this material is `transparent`,
    // and a transparent material that writes depth stamps the ring's whole
    // disc into the depth buffer even at `opacity: 0`, so it punches a hole
    // in the ground for every tower on the board, all the time, whether or not
    // anyone is hovering it. Transparent writes no depth, full stop.
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(t.spec.range - 0.06, t.spec.range, 48),
      new THREE.MeshBasicMaterial({
        color: accent, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);

    this.towerGroup.add(g);
    return {
      group: g, head, crown, ring, flash, band,
      material: sprite?.material ?? null,
      contour: sprite?.contourMaterial ?? null,
      pulse: 0, level: 1,
      // The range the ring geometry was built from, so an upgrade event can
      // tell "range moved" from a re-announce that redraws nothing.
      ringRange: t.spec.range,
    };
  }

  showRange(towerId: string | null): void {
    for (const [id, node] of this.towerNodes) {
      (node.ring.material as THREE.MeshBasicMaterial).opacity = id === towerId ? 0.35 : 0;
    }
  }

  /**
   * `towerPlaced` announces a placement and an upgrade alike. A placement
   * builds its own node in `placeTower` — the controller emits during that
   * call, before a node exists, so the missing-node guard turns this into a
   * no-op there. What reaches this with a live node is an upgrade: the spec
   * changed under an already-built tower, and the ring is the one spec-derived
   * thing the node draws — rebuild it here, or the board keeps showing the
   * range the player just paid to move past (issue #132).
   */
  onTowerPlaced(towerId: string): void {
    const node = this.towerNodes.get(towerId);
    const tower = this.run.combat.towers.get(towerId);
    if (!node || !tower || node.ringRange === tower.spec.range) return;
    // Same dispose-then-replace as the preview ring: replacing the geometry
    // without disposing the old one leaks its vertex buffers to the GPU.
    node.ringRange = tower.spec.range;
    node.ring.geometry.dispose();
    node.ring.geometry = new THREE.RingGeometry(tower.spec.range - 0.06, tower.spec.range, 48);
  }

  /* ================================================================ *
   * Placement preview
   * ================================================================ */

  /** Pad highlight plus range ring for the build flow. Built lazily, hidden when idle. */
  private preview: THREE.Group | null = null;
  private previewRing: THREE.Mesh | null = null;
  private previewRange = 0;

  /**
   * Hover feedback while a tower is waiting to be placed: the pad under the
   * pointer turns green where the sim would accept the tower and red where
   * it would not, with the range ring the tower itself will show — so the
   * purchase is previewed in the visual language of what the player will own.
   */
  setPlacementPreview(cell: { c: number; r: number } | null, range: number, valid: boolean): void {
    if (!cell) {
      if (this.preview) this.preview.visible = false;
      return;
    }
    if (!this.preview) {
      this.preview = new THREE.Group();
      // The flat quad sits above the pad cap (top at y~0.14) and reads as a
      // light on the stone, not as a new slab. `toneMapped: false` for the
      // same reason as the health bars: this is UI, not a lit surface.
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(0.92, 0.92),
        new THREE.MeshBasicMaterial({
          transparent: true, opacity: 0.45, depthWrite: false,
          side: THREE.DoubleSide, toneMapped: false,
        }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.15;
      pad.renderOrder = 2;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(range - 0.06, range, 48),
        new THREE.MeshBasicMaterial({
          transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      this.preview.add(pad, ring);
      this.previewRing = ring;
      this.group.add(this.preview);
    }
    // The ring tracks the tower about to be placed, the way the tower's own
    // ring tracks its spec. Rebuilt only when the range actually changes.
    if (this.previewRange !== range) {
      this.previewRing!.geometry.dispose();
      this.previewRing!.geometry = new THREE.RingGeometry(range - 0.06, range, 48);
      this.previewRange = range;
    }
    const color = valid ? C.good : C.bad;
    for (const child of this.preview.children) {
      ((child as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(color);
    }
    const w = cellToWorld(cell.c, cell.r);
    this.preview.position.set(w.x, 0, w.y);
    this.preview.visible = true;
  }

  clearPlacementPreview(): void {
    if (this.preview) this.preview.visible = false;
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
  private _enemyVisual(e: { spec: CombatEnemy['spec'] }): { root: THREE.Group; body: THREE.Group; aura: THREE.Sprite; material: THREE.MeshStandardMaterial | null; contour: THREE.MeshBasicMaterial | null; contourHue: number } {
    const root = new THREE.Group();
    const size = e.spec.size;
    const flying = e.spec.archetype === 'flyer';

    // A flyer casts a smaller, weaker shadow because it is off the ground;
    // everything else gets one wide enough to read as the unit's footprint at
    // the new scale (the old radius was tuned for a unit half this size and
    // had become smaller than the contact contour).
    const shadow = contactShadow(0.5 * size + 0.26, flying ? 0.26 : 0.62);
    shadow.position.y = 0.012;
    root.add(shadow);

    const sprite = makeUnitSprite({
      key: (spriteForEnemy(e.spec.id) ?? 'enemy-grunt') as SpriteKey,
      height: ENEMY_HEIGHT * size,
      anchor: 0.04,
    });
    const body = new THREE.Group();
    body.position.y = flying ? 1.5 : 0;
    if (sprite) {
      body.add(sprite.contour, sprite.mesh);
    } else {
      // No art, no stand-in: the shadow and the aura are still there and the
      // unit is simply not drawn. Named in `fallbackUnits`.
      this.fallbackUnits.add(`enemy:${e.spec.id}`);
    }
    root.add(body);

    // Additive aura: a soft disc behind the creature, tinted by status. Kept
    // tight — at the old unit scale it was a halo you could see from across the
    // board, and a halo that big stops being a status read and starts being a
    // second focus, which the frame's "one saturated focus" rule forbids.
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({
      map: auraTexture(),
      color: new THREE.Color(e.spec.accent),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0.34,
    }));
    aura.scale.setScalar(1.15 * size);
    aura.position.y = flying ? 1.5 + 0.5 * size : 0.5 * size;
    aura.renderOrder = 1;
    root.add(aura);

    return {
      root, body, aura,
      material: sprite?.material ?? null,
      contour: sprite?.contourMaterial ?? null,
      contourHue: sprite?.contourHue ?? 210,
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
        contour: v.contour,
        contourHue: v.contourHue,
        bar: makeHealthBar(e.maxHp, e.spec.accent),
        // Armour is derived from the instance id, not from the sim: it is a
        // look, not a rule, and it has to be stable for the life of the unit so
        // the player can learn "the pale one is the one that hurts".
        armour: (this.rng.next() * 0.34 + (e.spec.size - 1) * 0.12),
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
      // Hue of the status, in degrees, so the contour line can join it. 0 means
      // "no status", and the line stays in the unit's own hue.
      let lineHue = -1;
      for (const s of e.statuses) {
        switch (s.id) {
          case 'freeze': emit = Math.max(emit, 0.55); auraColor = '#9fd8ff'; tint = 0xcfe6ff; auraStrength = 0.5; lineHue = 202; break;
          case 'chill':  emit = Math.max(emit, 0.18); auraColor = '#8fd0ff'; auraStrength = 0.3; lineHue = 202; break;
          case 'burn':   emit = Math.max(emit, 0.5 + 0.1 * Math.sin(this.time * 22)); auraColor = '#ff6b1a'; auraStrength = 0.55; lineHue = 22; break;
          case 'poison': auraColor = '#8ee04a'; tint = 0xdff0c8; auraStrength = 0.36; lineHue = 92; break;
          case 'shock':  emit = Math.max(emit, 0.4 + 0.2 * Math.sin(this.time * 30)); auraColor = '#ffe14d'; auraStrength = 0.45; lineHue = 50; break;
          case 'bleed':  tint = 0xffc4c4; auraColor = '#ff5555'; auraStrength = 0.34; lineHue = 0; break;
          case 'vulnerable': auraColor = '#ff8fb4'; auraStrength = 0.4; lineHue = 330; break;
          default: break;
        }
      }
      const mat = node.material;
      if (mat) {
        mat.emissive.setHex(emit > 0 ? new THREE.Color(auraColor).getHex() : 0x000000);
        mat.emissiveIntensity = emit;
        // Per-instance armour, then status on top. Order matters: a frosted
        // enemy in plate should read as frost ON plate, not as a third colour.
        applyArmour(mat, tint, e.spec.accent, node.armour);
      }
      // The line follows the status. A frozen husk's outline going cold is the
      // cheapest status read there is, and it costs nothing at draw time; when
      // the status clears the line goes back to the unit's own measured hue.
      if (node.contour) setContourHue(node.contour, lineHue < 0 ? node.contourHue : lineHue);
      node.aura.material.color.set(auraColor);
      node.aura.material.opacity = auraStrength;

      // --- death ---
      // Corpses linger ~1.2s in the sim so the renderer has something to fade.
      // Without this they simply vanish, which reads as a bug even though the
      // simulation is correct.
      //
      // The fade is value and scale, not `opacity`. The body is an opaque-queue
      // alpha cut — that is what stops it punching a depth hole — and dropping
      // `opacity` on it would quietly push texels back under the alpha test
      // while the material still claimed to write depth. Sinking, shrinking and
      // darkening toward the board reads as a corpse and cannot desync the
      // depth buffer from what is on screen.
      if (!e.alive) {
        const k = Math.max(0, e.corpse / 1.2);
        if (mat) {
          const lit = new THREE.Color(e.spec.accent);
          applyArmour(mat, new THREE.Color(0x0b0f0c).lerp(lit, k), lit, 0);
          mat.emissiveIntensity = 0;
        }
        node.aura.material.opacity = k * 0.4;
        node.group.position.y = -(1 - k) * 0.25;   // sinks as it fades
        node.group.scale.setScalar(0.7 + 0.3 * k);
      } else {
        const hit = node.hit;
        if (hit > 0 && mat) {
          mat.emissiveIntensity = Math.max(emit, hit);
          mat.emissive.setHex(0xffffff);
        }
      }
      node.hit = Math.max(0, node.hit - dt * 6);

      // --- health bar ---
      // Width follows the number the bar has to hold, then the creature. A bar
      // for a 4-digit boss that is the same width as a bar for a 2-digit husk
      // either clips its own digits or wastes the space the number needs, and
      // either way the bar stops being a readout.
      //
      // The digits of the CURRENT hp, not the bar's own design width: a boss
      // that drops from 1000 to 999 must not lose a tenth of its bar, and one
      // that drops to 99 must not keep the space it needed at four digits.
      const frac = Math.max(0, e.hp / e.maxHp);
      if (e.alive) {
        node.bar.group.position.set(e.x, 0.52 * e.spec.size + 0.86, e.z);
        node.bar.group.quaternion.copy(cam.quaternion);
        const digits = Math.max(node.bar.digits, String(Math.max(0, Math.ceil(e.hp))).length);
        const w = Math.min(2.4, 0.30 * digits + 0.34 * e.spec.size);
        node.bar.group.scale.set(w / node.bar.width, w / node.bar.width, 1);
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
      // `glow` is p², so the flash rises fast and falls off — that is what
      // makes it read as a shot rather than as a lamp somebody left on.
      (node.crown.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.35 + glow * 1.6;
      node.crown.scale.setScalar(1 + p * 0.35);
      node.flash.intensity = glow * MAX_FLASH;
      (node.band.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 + glow * 0.9;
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
    this.fallbackUnits.clear();
    for (const t of this.run.combat.towers.values()) {
      this.towerNodes.set(t.id, this._makeTowerNode(t));
    }
    this.enemyGroup.clear();
    this.enemyNodes.clear();
    this.syncEnemies();
    // One line, once, after the rebuild — so "the art did not load" is
    // impossible to ship without it appearing in the console of whoever ran
    // the capture and in this report.
    if (this.fallbackUnits.size || spriteFailures.size) {
      console.error(
        `[units] ${this.fallbackUnits.size} unit(s) and ${spriteFailures.size} asset(s) fell back to the ` +
        `procedural standee: ${[...this.fallbackUnits].join(', ') || '(none)'}`,
      );
    }
  }

  /** Units currently standing in for a missing PNG. Read by the capture harness. */
  get fallbacks(): string[] {
    return [...this.fallbackUnits];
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
    // Floaters still mid-flight own their canvases — the same reap _updateFx
    // does on expiry, for the ones the end state cut short.
    for (const f of this.floaters) {
      (f.sprite.material as THREE.SpriteMaterial).map?.dispose();
      f.sprite.material.dispose();
    }
    this.floaters.length = 0;
    disposeTree(this.group);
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
  /** The range the ring geometry was built from; tracks the spec on upgrade. */
  ringRange: number;
  /** Painted turret material — tinted per status. Null when the art is absent. */
  material: THREE.MeshStandardMaterial | null;
  /** The turret's contour line. Null when the art is absent. */
  contour: THREE.MeshBasicMaterial | null;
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
  /** Tinted per status from the sim, over this instance's armour shift. */
  material: THREE.MeshStandardMaterial | null;
  /** This instance's contour line, which follows the status hue. */
  contour: THREE.MeshBasicMaterial | null;
  /** The line's resting hue: the unit's own, measured off its texture. */
  contourHue: number;
  /** 0..1, how far this instance's albedo is pushed toward its accent. */
  armour: number;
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
  /** The quad that holds the digits, kept for scale bookkeeping. */
  digits: number;
}

/**
 * A camera-facing health bar: a dark rounded track and a bright rounded fill.
 *
 * Three things it has to get right, all measured off the reference:
 *
 * 1. **Rounded ends.** The reference bar is a capsule. A hard rectangle at this
 *    size reads as a black box, which is the same defect as the one the unit
 *    quad had — and a 4px-tall black rectangle floating under a creature is far
 *    more noticeable than a 200px one.
 * 2. **No depth writes.** `depthTest: false` so it is never hidden behind a
 *    unit, and `depthWrite: false` so it does not carve a hole in the depth
 *    buffer for everything drawn after it. A transparent material that writes
 *    depth is a bug in every material; the ring was the same bug.
 * 3. **Width follows the number.** Handled per frame by the caller.
 */
function makeHealthBar(maxHp: number, color: string): HealthBar {
  const group = new THREE.Group();
  const width = 0.8;
  const height = 0.1;

  const cap = barCapTexture();
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      // Not black. The bar is the darkest thing in the frame already; a true
      // black here is a hole punched next to a lit creature.
      color: 0x20181d, map: cap, transparent: true,
      depthTest: false, depthWrite: false, toneMapped: false,
    }),
  );
  bg.renderOrder = 900;
  group.add(bg);

  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      // The fill is the one bright thing on a unit, so it is lifted off the
      // species accent rather than being the accent itself: the reference puts
      // its HP bar in the focus tier and nothing else about the golem does.
      color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.32),
      map: cap, transparent: true,
      depthTest: false, depthWrite: false, toneMapped: false,
    }),
  );
  fill.position.z = 0.001;
  fill.renderOrder = 901;
  group.add(fill);

  return { group, fill, width, digits: String(Math.max(1, Math.ceil(maxHp))).length };
}

/**
 * A capsule mask: opaque in the middle, transparent past the rounded caps, and
 * transparent everywhere outside the quad so the bar never shows its own
 * texture rectangle.
 */
let barCap: THREE.Texture | null = null;
function barCapTexture(): THREE.Texture {
  if (barCap) return barCap;
  const W = 64;
  const H = 16;
  const d = new Uint8Array(W * H * 4);
  const r = H / 2 - 1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      // Distance into the capsule: the cap circles are centred at x=r and x=W-r.
      const cx = x < r ? r : x > W - 1 - r ? W - 1 - r : x;
      const cy = H / 2;
      const dist = Math.hypot(x - cx, y - cy);
      const inside = cx === x ? y > 0.5 && y < H - 0.5 : dist <= r;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = inside ? 255 : 0;
    }
  }
  barCap = new THREE.DataTexture(d, W, H);
  barCap.minFilter = THREE.LinearFilter;
  barCap.magFilter = THREE.LinearFilter;
  barCap.generateMipmaps = false;
  barCap.needsUpdate = true;
  return barCap;
}