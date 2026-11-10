import * as THREE from "three";
import { EV } from "../core/bus.js";
import { makePlantMesh } from "../art/plants.js";
import { OUTLINE_MATERIAL } from "../render/toon.js";
import { clamp } from "../core/mathx.js";

/* ==================================================================== *
 *  Feel constants — the difference between "it works" and "it plays".
 * ==================================================================== */

/** Pixels a packet press must travel before it counts as a drag, not a click. */
const DRAG_SLOP = 5;
/** How translucent the held-plant preview is. Solid enough to read the silhouette. */
const GHOST_ALPHA = 0.6;
/**
 * Illegal placements get a nearly-opaque preview. The cell mark under it is a
 * translucent red wash over green grass, which mixes to a muddy brown — the
 * preview is what has to carry "this one is not allowed" at a glance.
 */
const GHOST_ALPHA_BAD = 0.93;
/** Seconds for the preview to spring up to full size when it is picked up. */
const GHOST_POP = 0.16;
/** How far the preview bobs while it is held — it reads as "held", not "placed". */
const GHOST_BOB = 0.028;
const GHOST_BOB_RATE = 2.7;

/** Colour the preview is multiplied to when the placement is illegal. */
const GHOST_BAD = new THREE.Color(0xff3b22);

/* ==================================================================== *
 *  InputSystem — pointer to intent.
 *
 *  Responsibilities:
 *   - raycast the pointer onto the ground plane to find the hovered cell
 *   - hold a selected seed packet, and place it on click
 *   - show exactly where it will land: cell highlight (red when illegal) plus a
 *     translucent ghost of the plant itself (PvZ's held plant)
 *   - drag planting: press a packet, drag across the lawn, release to plant
 *   - collect sun on click (sun wins over planting, like PvZ)
 *   - keyboard: 1-9 pick packets straight off the DOM seed bank, S is the
 *     shovel, Esc cancels, arrows + Enter place
 *
 *  Contract (do not change — other systems call these):
 *   selected: string|null  (plant id)
 *   shovelActive: boolean
 *   hovered: {col,row}|null
 *   pointerWorld: THREE.Vector3
 *   select(typeId) / toggleShovel() / clearSelection() / update() / dispose()
 *
 *  ── WHAT THIS FILE OWNS VS WHAT IT DRIVES ──────────────────────────────
 *   OWNS:   the held-plant preview (a wrapper group around makePlantMesh),
 *           the drag state, the keyboard cursor, the click/sun arbitration.
 *   DRIVES: the cell highlight + lane band, via Lawn.showHighlight(col,row,ok).
 *           src/render/lawn.js owns that object; this file only calls it, and
 *           main.js calls it again from the render loop with the same answer.
 *
 *  ── ART OWNERSHIP ───────────────────────────────────────────────────────
 *   makePlantMesh() returns a view that owns its own internal transforms
 *   (breathing, recoil, its entrance pop). We never write view.scale — the
 *   preview is wrapped in ghostRoot, and only ghostRoot is scaled.
 *
 *  ── CONTRACT THIS FILE NEEDS FROM FILES IT DOES NOT OWN ─────────────────
 *   src/game/plants.js — canPlant(col,row,typeId) -> {ok, reason} is the single
 *           source of truth for legality; place()/remove() are the only writes.
 *   src/render/lawn.js — showHighlight(col,row,ok); ok === false is the red
 *           state, and it also draws the lane band.
 *   src/ui/hud.js — .seed-packet[data-id] elements, in DOM order, are what the
 *           number keys bind to. They are read live so the bindings follow
 *           whatever seed list the HUD ends up shipping.
 * ==================================================================== */
export class InputSystem {
  constructor(game, { canvas, camera, hud }) {
    this.game = game;
    this.canvas = canvas;
    this.camera = camera;
    this.hud = hud;
    this.enabled = true;

    /* --- selection state (public contract) --- */
    this.selected = null;
    this.shovelActive = false;
    this.hovered = null;
    this.pointerWorld = new THREE.Vector3();

    /* --- pointer plumbing --- */
    this.pointerNdc = new THREE.Vector2();
    this.pointerClientX = 0;
    this.pointerClientY = 0;
    /** False until a real pointer event arrives, so keyboard-only play never
     *  lets a sun intercept a cursor placement. */
    this._sawPointer = false;
    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._rect = canvas.getBoundingClientRect();
    this._rectDirty = true;
    /** Scratch: the ray/plane intersection. Never reallocated per frame. */
    this._hit = new THREE.Vector3();
    /** Reused so update() allocates nothing; `hovered` points at this. */
    this._cell = { col: 0, row: 0 };
    /** Legality of the cell under the pointer, refreshed every frame. */
    this.hoverOk = false;

    /* --- keyboard cursor --- */
    this.keyboardMode = false;
    this.keyCursor = { col: 1, row: 2 };

    /* --- drag planting --- */
    /** {active, seedId, startX, startY, handoff, fromPacket} */
    this.drag = { active: false, seedId: null, startX: 0, startY: 0, handoff: false, fromPacket: false };

    /* --- held-plant preview --- */
    this.ghostRoot = new THREE.Group();
    this.ghostRoot.name = "placement-ghost";
    this.ghostRoot.visible = false;
    /** Set for exactly one click after a drag acted, so it cannot leak. */
    this.dragClickGuard = 0;
    /** The makePlantMesh view. Owned here; rebuilt per pick-up, disposed on drop. */
    this.ghostView = null;
    /** Plant id the preview is currently showing, or null when there is none. */
    this.ghostId = null;
    /** Was the preview showing a legal placement the last time it was checked. */
    this.ghostOk = true;
    this.ghostT = 0;
    this.ghostClock = 0;
    this._ghostMats = [];
    this._ghostOutlineMat = null;
    this._lastTick = 0;

    /* --- scratch used by keyboard placement (no per-press allocation) --- */
    this._cursorWorld = new THREE.Vector3();

    this._onMove = this.onPointerMove.bind(this);
    this._onDown = this.onPointerDown.bind(this);
    this._onUp = this.onPointerUp.bind(this);
    this._onKey = this.onKeyDown.bind(this);
    this._onResize = this.onResize.bind(this);
    this._onBlur = this.onCancelTransient.bind(this);
    this._onContext = (e) => e.preventDefault();
    this._onDocDown = this.onDocumentDown.bind(this);
    this._onDocClick = this.onDocumentClickCapture.bind(this);
    this._onCancel = this.onPointerCancel.bind(this);

    // Pointer position is tracked on the window, not the canvas: a drag that
    // starts on a seed packet moves over the HUD first, and the canvas would
    // never hear about those moves, leaving stale coordinates behind.
    window.addEventListener("pointermove", this._onMove);
    canvas.addEventListener("pointerdown", this._onDown);
    canvas.addEventListener("contextmenu", this._onContext);
    window.addEventListener("pointerup", this._onUp);
    // A cancelled pointer is NOT a pointerup. The browser sends this when it
    // takes a gesture over — a scroll, a pinch, a system edge-swipe — and after
    // that the pointer stream for that finger simply stops. Without this, a
    // drag armed on a seed packet stays armed forever, and the next tap on the
    // lawn is silently swallowed as the tail of a drag the player never
    // finished. On touch this is not an edge case; it is what happens whenever
    // the OS decides it wants the gesture.
    window.addEventListener("pointercancel", this._onCancel);
    window.addEventListener("keydown", this._onKey);
    window.addEventListener("resize", this._onResize);
    window.addEventListener("blur", this._onBlur);
    // Delegated so it survives the HUD rebuilding its seed bank at any time.
    document.addEventListener("pointerdown", this._onDocDown, true);
    document.addEventListener("click", this._onDocClick, true);

    if (game.scene) game.scene.add(this.ghostRoot);
  }

  /* ------------------------------------------------------------------ */
  /* selection                                                          */
  /* ------------------------------------------------------------------ */

  select(typeId) {
    const wasShovel = this.shovelActive;
    this.shovelActive = false;
    this.selected = typeId;
    // Picking up a new seed drops the previous preview immediately.
    this.ghostId = null;
    this.game.bus.emit(EV.SEED_SELECTED, { type: typeId });
    if (wasShovel) this.game.bus.emit(EV.SHOVEL_TOGGLED, { active: false });
  }

  toggleShovel() {
    const had = this.selected;
    this.selected = null;
    this.ghostId = null;
    this.shovelActive = !this.shovelActive;
    if (had) this.game.bus.emit(EV.SEED_DESELECTED, {});
    this.game.bus.emit(EV.SHOVEL_TOGGLED, { active: this.shovelActive });
  }

  /** Esc / right click / a click that landed nowhere: total reset. */
  clearSelection() {
    const wasShovel = this.shovelActive;
    const had = this.selected || wasShovel;
    this.selected = null;
    this.shovelActive = false;
    this.ghostId = null;
    this.dropGhost();
    if (had) this.game.bus.emit(EV.SEED_DESELECTED, {});
    if (wasShovel) this.game.bus.emit(EV.SHOVEL_TOGGLED, { active: false });
  }

  /** Abort a drag in progress without touching the selection. */
  clearDrag() {
    this.drag.active = false;
    this.drag.seedId = null;
    this.drag.handoff = false;
    this.drag.fromPacket = false;
  }

  /* ------------------------------------------------------------------ */
  /* pointer -> cell                                                    */
  /* ------------------------------------------------------------------ */

  /**
   * Project the pointer onto the lawn plane.
   *
   * The grid lookup mirrors Grid.worldToCell rather than calling it: update()
   * runs every frame and must not allocate, and a two-number object literal
   * per frame is exactly the kind of garbage that shows up as GC sawtooth.
   */
  updatePointer() {
    if (this._rectDirty) {
      this._rect = this.canvas.getBoundingClientRect();
      this._rectDirty = false;
    }
    const r = this._rect;
    const w = r.width || 1;
    const h = r.height || 1;
    this.pointerNdc.x = ((this.pointerClientX - r.left) / w) * 2 - 1;
    this.pointerNdc.y = -((this.pointerClientY - r.top) / h) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.plane, this._hit)) {
      this.setHovered(-1, -1);
      return;
    }
    this.pointerWorld.copy(this._hit);
    // The keyboard cursor owns the hover until the mouse moves again.
    if (this.keyboardMode) return;
    const grid = this.game.grid;
    this.setHovered(
      Math.floor(this._hit.x / grid.cellW),
      Math.floor(this._hit.z / grid.cellH),
    );
  }

  /** Mutate the shared cell record instead of allocating a new one. */
  setHovered(col, row) {
    const grid = this.game.grid;
    if (!(col >= 0 && col < grid.cols && row >= 0 && row < grid.rows)) {
      this.hovered = null;
      this.hoverOk = false;
      return;
    }
    if (this._cell.col !== col || this._cell.row !== row || this.hovered !== this._cell) {
      this._cell.col = col;
      this._cell.row = row;
      this.hovered = this._cell;
    }
    this.hoverOk = this.legalityAt(this.hovered, this.heldId());
  }

  onPointerMove(e) {
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this._sawPointer = true;
    this._rectDirty = true;
    // Any real mouse movement takes the hover back from the keyboard cursor.
    this.keyboardMode = false;
  }

  onResize() {
    this._rectDirty = true;
  }

  onCancelTransient() {
    this.clearDrag();
  }

  /* ------------------------------------------------------------------ */
  /* legality + refusal                                                 */
  /* ------------------------------------------------------------------ */

  /** The plant id the player is currently holding, drag or click. */
  heldId() {
    if (this.drag.active && this.drag.handoff) return this.drag.seedId;
    return this.selected;
  }

  /** Is this placement legal? Shovel mode instead asks "is there something to dig". */
  legalityAt(cell, typeId) {
    if (!cell) return false;
    const plants = this.game.plants;
    if (!plants) return false;
    if (this.shovelActive) return !!plants.plantAt(cell.col, cell.row);
    if (!typeId) return true;
    return plants.canPlant(cell.col, cell.row, typeId).ok;
  }

  /** Why a placement was refused, or null when it is fine. */
  refuseReason(cell, typeId) {
    const plants = this.game.plants;
    if (!plants || !cell || !typeId) return null;
    const check = plants.canPlant(cell.col, cell.row, typeId);
    return check.ok ? null : check.reason || "cannot plant here";
  }

  /** The translation key for the refusal, when there is one. */
  refuseKey(cell, typeId) {
    const plants = this.game.plants;
    if (!plants || !cell || !typeId) return null;
    const check = plants.canPlant(cell.col, cell.row, typeId);
    return check.ok ? null : check.reasonKey ?? null;
  }

  /** Tell the player *and* the toast why nothing happened. */
  refuse(cell, typeId) {
    const reason = this.refuseReason(cell, typeId);
    const key = this.refuseKey(cell, typeId);
    this.game.hud?.flashSeed?.(typeId);
    // `text` stays English for the debug API and the harness; the HUD prefers
    // `key`, so the toast follows the player's language and never falls back to
    // a hardcoded phrase living in this file.
    this.game.bus.emit(EV.MESSAGE, { text: reason || "cannot plant here", key: key ?? "hud.msg.cannotPlantHere" });
    return reason;
  }

  /* ------------------------------------------------------------------ */
  /* the one place a click becomes an action                             */
  /* ------------------------------------------------------------------ */

  /**
   * Act on a cell. Every entry point (canvas click, drag release, Enter) funnels
   * through here so the ordering rules can never drift apart.
   *
   * Order is the PvZ order and is the whole point of this method:
   *   1. nothing is clickable while the level is not running
   *   2. sun wins — a click on a sun collects it and NEVER also plants
   *   3. a click that landed off the board clears the selection and stops
   *   4. shovel digs
   *   5. a selected seed plants, or is refused with a reason
   *   6. a click with nothing held just clears
   *
   * Step 2 runs BEFORE step 3 on purpose. The sun test is in screen space, so
   * it answers "was that ball clicked" — but the cell lookup is a ray against
   * the ground plane, and a sun resting on the BACK row is drawn high enough
   * that the ray through it leaves the lawn entirely and resolves to no cell.
   * Asking the grid first meant every sun on the back row was unclickable: the
   * click was discarded, the held seed was silently thrown away, and the sun sat
   * there until it faded. Measured 4 of 20 coins lost this way, all of them
   * row 0. Sun first means the click is spent on the thing under the pointer,
   * and the held seed survives, exactly as if the sun had been in any other row.
   *
   * @param {THREE.Vector3} worldPoint  where the pointer ray met the ground
   */
  commitCell(cell, worldPoint, { typeId = this.selected, keepSelection = false, collect = true } = {}) {
    if (!this.enabled) return false;
    if (this.game.phase !== "playing" || this.hud?.uiPaused) return false;

    // Sun first, and with the real pointer position: a click on a sun collects
    // it and never also plants, whatever the lawn geometry says underneath.
    // `collect` is off for the keyboard path — Enter means "plant here", full
    // stop, and a sun near the cursor must not reinterpret that.
    if (collect && this.game.sunField?.tryCollect?.(this.pointerClient(), this.camera, this._rect)) return true;

    if (!cell) {
      this.clearSelection();
      return false;
    }

    if (this.shovelActive) {
      const plants = this.game.plants;
      const victim = plants?.plantAt(cell.col, cell.row);
      if (!victim) return false; // nothing to dig: PvZ leaves the shovel up
      plants.remove(cell.col, cell.row);
      this.game.audio?.play?.("shovel");
      this.clearSelection();
      return true;
    }

    if (!typeId) {
      this.clearSelection();
      return false;
    }
    if (this.refuseReason(cell, typeId)) {
      this.refuse(cell, typeId);
      return false;
    }
    const planted = this.game.plants?.place(typeId, cell.col, cell.row);
    if (!planted) return false;
    this.game.audio?.play?.("plant");
    // PvZ puts the packet BACK in the seed bank the moment the plant lands —
    // planting consumes the selection, it does not leave the plant in hand.
    // Keeping it selected means every subsequent click on the lawn plants
    // again without the player choosing anything, and a click that was meant to
    // gather a sun turns into an unwanted plant instead.
    if (!keepSelection) this.clearSelection();
    return true;
  }

  /**
   * Where the pointer actually is, in CSS pixels. Null until the page has seen
   * a real pointer event, so a keyboard-only placement can never be hijacked by
   * a sun that happens to be near the cursor.
   */
  pointerClient() {
    if (!this._sawPointer) return null;
    return { x: this.pointerClientX, y: this.pointerClientY };
  }

  /* ------------------------------------------------------------------ */
  /* pointer down / up                                                  */
  /* ------------------------------------------------------------------ */

  /**
   * The browser took the gesture. Abandon the drag without planting.
   *
   * Deliberately does NOT clear the selection: a cancelled pointer says nothing
   * about what the player wants selected, and dropping their seed because the OS
   * decided to scroll would be the game over-reacting to a platform decision.
   * It only makes sure nothing is left half-armed.
   */
  onPointerCancel() {
    this.clearDrag();
    this.dragClickGuard = 0;
  }

  onPointerDown(e) {
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this._sawPointer = true;
    this._rectDirty = true;
    this.keyboardMode = false;
    this.dragClickGuard = 0;
    this.updatePointer();

    // Right click is cancel, never place. It works in every phase so a stuck
    // selection can always be dropped.
    if (e.button === 2) {
      this.clearSelection();
      this.clearDrag();
      return;
    }
    if (!this.enabled || this.game.phase !== "playing") return;
    if (e.button !== 0) return;

    // A press on the seed bank is handled by onDocumentDown(); reaching here
    // with a drag armed means the press started on a packet that then moved
    // back onto the lawn, which we let the drag release handle.
    if (this.drag.active) return;

    this.commitCell(this.hovered, this.pointerWorld);
  }

  /**
   * Window-level pointerup: the end of a drag, if one is armed.
   *
   * Before the pointer has actually travelled onto the lawn this is still a
   * plain click on a packet and the HUD's own click handler owns the selection —
   * input deliberately does not steal it.
   */
  /**
   * Is this point inside any seed packet's box?
   *
   * Layout, not event targeting — see the note in onPointerUp. Returns false
   * when there is no seed bank on screen rather than throwing, because the
   * check runs on every release and a missing packet is a legal state (menus,
   * the title screen, mid-rebuild).
   */
  isOverSeedBank(x, y) {
    const bank = document.querySelector(".seed-packet");
    if (!bank) return false;
    for (const el of document.querySelectorAll(".seed-packet")) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
    }
    return false;
  }

  onPointerUp(e) {
    if (!this.drag.active) return;
    const seedId = this.drag.seedId;
    const moved = this.drag.handoff;
    this.clearDrag();
    if (!moved || !seedId) return;

    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this._sawPointer = true;
    this._rectDirty = true;
    this.updatePointer();

    // Dropping a drag on a packet is a click again; let the HUD have it.
    //
    // This has to be a GEOMETRY test, not an event-target test, and the reason
    // is the single most important difference between a mouse and a finger:
    // a touch pointer's target is LOCKED to the element the touch started on,
    // for the whole life of that touch, no matter where the finger travels. A
    // mouse's pointerup targets whatever is under the cursor at release.
    //
    // So `e.target.closest(".seed-packet")` is permanently true for a touch
    // drag that began on a packet — the finger is over the lawn, the event
    // still says it is over the packet, and the drag returns before it can
    // plant. Measured: elementFromPoint at the release position reported CANVAS
    // while the event target was an SVG <path> inside the packet. The symptom
    // is that tapping works, dragging does nothing at all, and every existing
    // test passed, because every existing test used a mouse.
    if (this.isOverSeedBank(this.pointerClientX, this.pointerClientY)) return;
    // Whatever the click event that follows this release does, it must not be
    // the seed packet re-selecting itself.
    this.dragClickGuard = 1;

    // The drag consumed the seed packet, exactly as picking a plant up in PvZ
    // does — so the selection ends here either way.
    this.commitCell(this.hovered, this.pointerWorld, { typeId: seedId, keepSelection: false });
  }

  /* ------------------------------------------------------------------ */
  /* seed-bank delegation (drag planting)                                */
  /* ------------------------------------------------------------------ */

  /**
   * Capture-phase pointerdown over the whole document, so the press is seen
   * however the HUD happens to be built. A press on a seed packet arms a drag;
   * nothing is selected yet, because a press-and-release on the packet is a
   * plain click that the HUD already handles.
   */
  onDocumentDown(e) {
    if (!this.enabled) return;
    // Every press anywhere clears the click guard, not just presses on the
    // canvas. The guard is set by a drag that ended in a drop, to swallow the
    // synthetic click that follows it; on a mouse that click reliably arrives
    // and consumes the guard, so it never outlives the drop. A browser does not
    // owe you a click after a touch, so on a phone the guard survived — and
    // `onPointerDown` could not reset it, because it is bound to the canvas and
    // a tap on a seed packet never reaches the canvas. The player's next tap on
    // a packet was then silently eaten, which reads as the game ignoring you.
    //
    // This is the one handler that sees every press, including on the HUD, so
    // it is the only place this can be done correctly.
    this.dragClickGuard = 0;

    const el = e.target && e.target.closest ? e.target.closest(".seed-packet[data-id]") : null;
    if (!el) return;
    this.drag.active = true;
    this.drag.fromPacket = true;
    this.drag.handoff = false;
    this.drag.seedId = el.dataset.id || null;
    this.drag.startX = e.clientX;
    this.drag.startY = e.clientY;
  }

  /**
   * A drag that ended by planting (or being refused) must not also fire the
   * seed packet's own click handler — that would re-select the seed we just
   * dropped. Only the click immediately following a drag action is swallowed.
   */
  onDocumentClickCapture(e) {
    if (this.dragClickGuard) {
      this.dragClickGuard = 0;
      e.stopPropagation();
      e.preventDefault();
      return;
    }
    // A seed packet pressed with the mouse must not keep keyboard focus, or
    // Enter/Space would belong to the packet instead of to the lawn and the
    // arrow-key placement path would be dead the moment you click a seed.
    const el = e.target && e.target.closest ? e.target.closest(".seed-packet") : null;
    if (el && document.activeElement === el) el.blur();
  }

  /* ------------------------------------------------------------------ */
  /* keyboard                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * The seed bank as the HUD actually shipped it: every `.seed-packet[data-id]`
   * in DOM order. Rebuilt whenever the list changes, so number keys follow the
   * HUD's seed selection instead of a hardcoded copy of it.
   */
  seedSlots() {
    const els = document.querySelectorAll(".seed-packet[data-id]");
    const n = els.length;
    if (!this._slotIds || this._slotIds.length !== n) {
      this._slotIds = new Array(n);
      for (let i = 0; i < n; i++) this._slotIds[i] = els[i].dataset.id;
      return this._slotIds;
    }
    for (let i = 0; i < n; i++) {
      if (this._slotIds[i] !== els[i].dataset.id) {
        this._slotIds[i] = els[i].dataset.id;
      }
    }
    return this._slotIds;
  }

  /** PvZ-style cell cursor, for playing without a mouse over the lawn. */
  moveCursor(key) {
    const grid = this.game.grid;
    const c = this.keyCursor;
    if (key === "ArrowLeft") c.col -= 1;
    else if (key === "ArrowRight") c.col += 1;
    else if (key === "ArrowUp") c.row -= 1;
    else if (key === "ArrowDown") c.row += 1;
    c.col = clamp(c.col, 0, grid.cols - 1);
    c.row = clamp(c.row, 0, grid.rows - 1);
    this.keyboardMode = true;
    this.setHovered(c.col, c.row);
  }

  onKeyDown(e) {
    // Keys aimed at a text field or editable element belong to it, not to the
    // game — the hub's feedback textarea is mounted outside #hud, so the
    // activeElement/#hud guard below cannot catch it.
    const t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (!this.enabled) return;
    const k = e.key;

    if (k === "Escape") {
      this.clearSelection();
      this.clearDrag();
      return;
    }
    // Every key below is lawn control. While a menu owns the pause or the
    // level is not running, the overlay owns the keyboard — Esc above stays
    // live so a held selection can always be dropped. The gate is the HUD's
    // menu-pause flag, not the loop's paused flag: the debug pause freezes
    // the clock without a menu, and scripted play drives input through it.
    if (this.game.phase !== "playing" || this.hud?.uiPaused) return;
    if (k === "s" || k === "S") {
      this.toggleShovel();
      return;
    }
    if (k >= "1" && k <= "9") {
      const slots = this.seedSlots();
      const id = slots[Number(k) - 1];
      if (!id) return;
      if (this.selected === id) this.clearSelection();
      else this.select(id);
      return;
    }
    if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown") {
      this.moveCursor(k);
      if (this.game.phase === "playing") e.preventDefault?.();
      return;
    }
    if (k === "Enter" || k === " ") {
      // Enter on a focused HUD button belongs to that button, not to the lawn.
      const active = document.activeElement;
      if (active && active.closest && active.closest("#hud")) return;
      if (!this.hovered) return;
      this.keyboardMode = true;
      const grid = this.game.grid;
      this._cursorWorld.set(grid.cellCenterX(this.hovered.col), 0, grid.cellCenterZ(this.hovered.row));
      this.commitCell(this.hovered, this._cursorWorld, { collect: false });
      if (this.game.phase === "playing") e.preventDefault?.();
    }
  }

  /* ------------------------------------------------------------------ */
  /* the held-plant preview                                             */
  /* ------------------------------------------------------------------ */

  /**
   * Build (or rebuild) the preview for `id`.
   *
   * The art layer owns everything inside the view — its own scale, breathing
   * and entrance — so the view is wrapped in ghostRoot and only ghostRoot is
   * ever scaled. Materials are cloned-per-plant by the art layer, so making
   * this one translucent cannot leak into any planted plant; the one material
   * that IS shared (OUTLINE_MATERIAL) is swapped for our own instead.
   */
  takeGhost(id) {
    if (this.ghostId === id && this.ghostView) return;
    this.dropGhost();
    if (!id) return;
    let view;
    try {
      view = makePlantMesh(id);
    } catch {
      // A plant the art layer cannot build must never take the input down.
      view = null;
    }
    if (!view) return;
    this.ghostId = id;
    this.ghostView = view;
    this.ghostT = 0;
    this._ghostMats.length = 0;
    this.ghostRoot.add(view);
    this.ghostRoot.visible = true;

    this._ghostOutlineMat = new THREE.MeshBasicMaterial({
      color: 0x2b1c0f,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      fog: false,
    });

    view.traverse((o) => {
      if (!o.isMesh) return;
      // A preview is not a thing that is there: no shadow, no light response.
      o.castShadow = false;
      o.receiveShadow = false;
      const raw = o.material;
      if (!raw) return;
      if (raw === OUTLINE_MATERIAL) {
        o.material = this._ghostOutlineMat;
        return;
      }
      const mats = Array.isArray(raw) ? raw : [raw];
      for (const m of mats) {
        if (!m || m === OUTLINE_MATERIAL) continue;
        // Remember the authored colour so the illegal tint can be undone.
        if (m.userData && m.userData.ghostBase === undefined) {
          m.userData.ghostBase = m.color ? m.color.clone() : null;
        }
        m.transparent = true;
        m.opacity = GHOST_ALPHA;
        m.depthWrite = false;
        m.needsUpdate = true;
        this._ghostMats.push(m);
      }
    });
  }

  /** Tint the preview for an illegal placement (called only when it flips). */
  paintGhost(ok) {
    if (this.ghostOk === ok) return;
    this.ghostOk = ok;
    for (const m of this._ghostMats) {
      const base = m.userData?.ghostBase;
      if (!m.color) continue;
      if (ok && base) m.color.copy(base);
      else if (ok) m.color.setRGB(1, 1, 1);
      else m.color.copy(GHOST_BAD);
    }
  }

  /** Tear the preview down and give its GPU memory back. */
  dropGhost() {
    const view = this.ghostView;
    if (!view) {
      this.ghostId = null;
      this.ghostRoot.visible = false;
      this.ghostT = 0;
      return;
    }
    this.ghostRoot.remove(view);
    view.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry?.dispose?.();
      const raw = o.material;
      if (!raw) return;
      if (Array.isArray(raw)) {
        for (const m of raw) if (m !== OUTLINE_MATERIAL) m.dispose?.();
      } else if (raw !== OUTLINE_MATERIAL) {
        raw.dispose?.();
      }
    });
    view.dispose?.();
    this._ghostOutlineMat?.dispose?.();
    this._ghostOutlineMat = null;
    this._ghostMats.length = 0;
    this.ghostView = null;
    this.ghostId = null;
    this.ghostOk = true;
    this.ghostT = 0;
    this.ghostRoot.visible = false;
  }

  /* ------------------------------------------------------------------ */
  /* per-frame                                                          */
  /* ------------------------------------------------------------------ */

  update() {
    const now = performance.now();
    let dt = this._lastTick ? (now - this._lastTick) / 1000 : 0;
    this._lastTick = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    if (!this.enabled || this.game.phase !== "playing") {
      this.dropGhost();
      this.game.lawn?.showHighlight?.(null, null);
      return;
    }

    this.updatePointer();
    this.tickDrag();
    this.tickGhost(dt);
    this.tickHighlight();
  }

  /** Promote a packet press to a real drag once the pointer reaches the lawn. */
  tickDrag() {
    const d = this.drag;
    if (!d.active || d.handoff || !d.seedId) return;
    if (!this.hovered) return;
    const dx = this.pointerClientX - d.startX;
    const dy = this.pointerClientY - d.startY;
    if (Math.abs(dx) < DRAG_SLOP && Math.abs(dy) < DRAG_SLOP) return;
    d.handoff = true;
    // Selecting here (rather than on press) keeps the HUD's click-to-toggle
    // path untouched: a press-and-release never reaches this line.
    this.select(d.seedId);
  }

  tickGhost(dt) {
    const id = this.heldId();
    if (!id) {
      if (this.ghostView) this.dropGhost();
      return;
    }
    this.takeGhost(id);
    if (!this.ghostView) return;

    const cell = this.hovered;
    if (!cell) {
      this.ghostRoot.visible = false;
      return;
    }
    this.ghostRoot.visible = true;

    const grid = this.game.grid;
    this.ghostT = Math.min(1, this.ghostT + dt / GHOST_POP);
    this.ghostClock += dt;
    // Pop in with a small overshoot, then hold a gentle hover bob.
    const u = this.ghostT;
    const s = 0.66 + 0.34 * (1 + 1.9 * Math.pow(u - 1, 3) + 0.9 * Math.pow(u - 1, 2));
    this.ghostRoot.scale.setScalar(Math.max(0.05, s));
    this.ghostRoot.position.set(
      grid.cellCenterX(cell.col),
      Math.sin(this.ghostClock * GHOST_BOB_RATE) * GHOST_BOB * u,
      grid.cellCenterZ(cell.row),
    );

    // The view animates itself; it just needs told a frame went past. It is
    // written defensively about a missing logic object, so null is safe.
    this.ghostView.update?.(dt, null);
    this.paintGhost(this.legalityAt(cell, id));
    // Written after update(): the art may set its own opacities, and the held
    // preview must stay one consistent wash.
    const a = this.ghostOk ? GHOST_ALPHA : GHOST_ALPHA_BAD;
    for (const m of this._ghostMats) m.opacity = a;
  }

  /**
   * Drive the cell mark and the lane band. `showHighlight` already draws both,
   * and already turns the whole mark red for `ok === false`.
   */
  tickHighlight() {
    const lawn = this.game.lawn;
    if (!lawn?.showHighlight) return;
    const cell = this.hovered;
    if (!cell) {
      lawn.showHighlight(null, null);
      return;
    }
    lawn.showHighlight(cell.col, cell.row, this.hoverOk);
  }

  /* ------------------------------------------------------------------ */

  dispose() {
    window.removeEventListener("pointermove", this._onMove);
    this.canvas.removeEventListener("pointerdown", this._onDown);
    this.canvas.removeEventListener("contextmenu", this._onContext);
    window.removeEventListener("pointerup", this._onUp);
    window.removeEventListener("pointercancel", this._onCancel);
    window.removeEventListener("keydown", this._onKey);
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("blur", this._onBlur);
    document.removeEventListener("pointerdown", this._onDocDown, true);
    document.removeEventListener("click", this._onDocClick, true);
    this.clearDrag();
    this.dropGhost();
    if (this.ghostRoot.parent) this.ghostRoot.parent.remove(this.ghostRoot);
  }
}