// Input: keyboard, mouse and touch, mapped to the action/axis names world.config.yaml declares.
// A frame is delivered as { axes, held, pressed, actionData, pointer, touchActive } — the shape
// scripts/tank.js and scripts/player.js read.

export class Input {
  constructor(canvas, config) {
    this.canvas = canvas;
    this.cfg = config?.inputs ?? {};
    this.held = new Set();
    this.pressed = new Set();
    this.axes = { moveX: 0, moveZ: 0, aimX: 0, aimY: 0, lookX: 0 };
    this.pointer = null;          // NDC (-1..1) of the cursor
    this.touchActive = false;
    this.actionData = {};
    this.keys = new Set();
    this._bind();
  }

  _bind() {
    const keyActions = {}, keyAxes = {};
    // An action's `keys` is a list ("- space"); an axis's `keys` is a slash list written "a/d", where
    // the entries alternate negative/positive in pairs — "a/d" steers, "a/d/arrowleft/arrowright" lets
    // the arrows steer the same way. Normalise both into arrays.
    const keyList = (v) => (v == null ? [] : Array.isArray(v) ? v.map(String) : String(v).split(/[/\s]+/).filter(Boolean));
    for (const [action, def] of Object.entries(this.cfg.actions ?? {})) {
      for (const k of keyList(def.keys)) (keyActions[k] ??= new Set()).add(action);
    }
    for (const [axis, def] of Object.entries(this.cfg.axes ?? {})) {
      keyList(def.keys).forEach((k, i) => { if (k) (keyAxes[k] ??= []).push([axis, i % 2 ? 1 : -1]); });
    }
    this.keyActions = keyActions; this.keyAxes = keyAxes;
    // the axes that keyboard keys drive; frame() relaxes exactly these to 0 when nothing holds them
    this.axisDirs = Object.keys(keyAxes).flatMap((k) => keyAxes[k].map(([axis]) => axis)).filter((v, i, a) => a.indexOf(v) === i);

    addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (this.keyActions[k] || this.keyAxes[k]) e.preventDefault();
      if (this.keys.has(k)) return;
      this.keys.add(k);
      for (const a of keyActions[k] ?? []) this.pressed.add(a);
      for (const a of keyActions[k] ?? []) this.held.add(a);
    });
    addEventListener("keyup", (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      for (const a of keyActions[k] ?? []) this.held.delete(a);
    });

    // Mouse aim: NDC position for the click-to-fire ray.
    this.canvas.addEventListener("pointermove", (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.pointer = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 };
    });
    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      for (const [action, def] of Object.entries(this.cfg.actions ?? {})) {
        if (def.mouse === "left" && e.button === 0) { this.pressed.add(action); this.held.add(action); this._mouseAction = action; }
        if (def.mouse === "right" && e.button === 2) { this.pressed.add(action); this.held.add(action); this._mouseAction = action; }
      }
    });
    addEventListener("pointerup", () => { if (this._mouseAction) { this.held.delete(this._mouseAction); this._mouseAction = null; } });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    // Touch: a left stick drives, buttons fire actions. The stick maps thumb direction to axes.
    // Every finger is tracked by its identifier so a second finger can work the buttons while the
    // first keeps steering; only the stick's own liftoff cancels the stick.
    this.touch = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this._touchBtns = new Map();   // touch identifier -> action name, while that finger is down
    this.canvas.addEventListener("touchstart", (e) => this._touch(e, "start"), { passive: false });
    this.canvas.addEventListener("touchmove", (e) => this._touch(e, "move"), { passive: false });
    this.canvas.addEventListener("touchend", (e) => this._touch(e, "end"), { passive: false });
    this.canvas.addEventListener("touchcancel", (e) => this._touch(e, "end"), { passive: false });
  }

  _touch(e, phase) {
    e.preventDefault();
    this.touchActive = e.touches.length > 0;
    const r = this.canvas.getBoundingClientRect();
    // Left half = driving stick, right half = action buttons (fire/boost/item/reset by position).
    for (const t of e.changedTouches) {
      const x = t.clientX - r.left, y = t.clientY - r.top;
      if (phase === "start") {
        if (x < r.width * 0.5 && !this.touch.active) {
          this.touch.active = true; this.touch.id = t.identifier; this.touch.ox = x; this.touch.oy = y; this.touch.x = x; this.touch.y = y;
        } else {
          // a tap on the right: map to the nearest action button
          const btn = this._touchButton(x, y, r);
          if (btn) { this.pressed.add(btn); this.held.add(btn); this._touchBtns.set(t.identifier, btn); }
        }
      } else if (phase === "move") {
        if (this.touch.active && t.identifier === this.touch.id) { this.touch.x = x; this.touch.y = y; }
      } else {
        if (this.touch.active && t.identifier === this.touch.id) { this.touch.active = false; this.axes.moveX = 0; this.axes.moveZ = 0; }
        const btn = this._touchBtns.get(t.identifier);
        if (btn !== undefined) { this.held.delete(btn); this._touchBtns.delete(t.identifier); }
      }
    }
  }
  _touchButton(x, y, r) {
    const slots = { fire: { sx: 0.78, sy: 0.72, rad: 0.13 }, boost: { sx: 0.9, sy: 0.5, rad: 0.1 }, item: { sx: 0.78, sy: 0.28, rad: 0.1 }, reset: { sx: 0.9, sy: 0.86, rad: 0.09 } };
    for (const [name, b] of Object.entries(slots)) {
      const dx = (x / r.width - b.sx), dy = (y / r.height - b.sy);
      if (Math.hypot(dx, dy) < b.rad) return name;
    }
    return null;
  }

  // Build the frame. `consumePressed` returns the pressed set once, then clears it.
  frame() {
    // keyboard axes: every held key contributes its direction, summed and clamped — aliases (w and
    // arrowup both drive moveZ) then share a direction cleanly, opposing keys cancel, and an axis
    // with nothing held relaxes to 0. The per-key value memo this used before ("if the axis still
    // holds my value, zero it") was fine while each direction had one key, and with aliases it let
    // a RELEASED alias silence the held one every frame.
    const dirs = {};
    for (const [key, list] of Object.entries(this.keyAxes)) {
      if (!this.keys.has(key)) continue;
      for (const [axis, dir] of list) dirs[axis] = (dirs[axis] ?? 0) + dir;
    }
    for (const axis of this.axisDirs) this.axes[axis] = Math.max(-1, Math.min(1, dirs[axis] ?? 0));
    // touch stick overrides the keyboard axes
    if (this.touch.active) {
      const dx = this.touch.x - this.touch.ox, dy = this.touch.y - this.touch.oy;
      const max = 60, mag = Math.hypot(dx, dy);
      const k = mag > max ? max / mag : 1;
      this.axes.moveX = (dx * k) / max;
      this.axes.moveZ = (-dy * k) / max; // up on screen = forward
    }
    const frame = {
      axes: { ...this.axes },
      held: Object.fromEntries([...this.held].map((a) => [a, true])),
      pressed: Object.fromEntries([...this.pressed].map((a) => [a, true])),
      actionData: { ...this.actionData },
      pointer: this.pointer,
      touchActive: this.touchActive,
    };
    this.pressed.clear();
    return frame;
  }
}
