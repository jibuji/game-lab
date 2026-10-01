// The HUD bridge: world.config.yaml's `ui.render` script is called each frame with (ctx, player) and
// returns an HTML string. This mounts that string into the overlay, applies the touch theme, and routes
// the HUD's `sendAction(...)` calls back into the input system.

import { loadModule } from "../loader/tree.js";

export class Hud {
  constructor(runtime, root, input) {
    this.runtime = runtime;
    this.root = root;
    this.input = input;
    this.render = null;
    this._last = "";
    this._themeInjected = false;
  }

  async load() {
    const path = this.runtime.world.config?.ui?.render;
    if (!path) return;
    try {
      const mod = await loadModule(path);
      this.render = mod.default ?? mod.render;
    } catch (e) { this.runtime.log("HUD load failed", path, String(e)); }
  }

  // The local player handle the HUD reads (state.helpOpen, state.tankId).
  get player() {
    const p = this.runtime.place.players[0];
    return p ?? { id: "p0", displayName: "Driver", state: {} };
  }

  frame() {
    if (!this.render) return;
    if (!this._themeInjected) {
      const theme = this.runtime.world.config?.inputs?.touch?.style;
      if (theme && this.input.touchActive) {
        const s = document.createElement("style");
        s.textContent = theme;
        document.head.appendChild(s);
      }
      this._themeInjected = true;
    }
    let html = "";
    try { html = this.render(this.ctxForHud(), this.player) ?? ""; } catch (e) { this.runtime.log("HUD render error", String(e)); return; }
    if (html !== this._last) {
      this.root.innerHTML = html;
      this._last = html;
    }
  }

  // The HUD reads ctx.place.state.race, ctx.place.objects[id], ctx.now() and ctx.place.players.
  ctxForHud() {
    const rt = this.runtime;
    return {
      now: () => rt.now(),
      place: { state: rt.place.state, objects: rt.placeObjects, players: rt.place.players },
      world: rt.worldState,
      self: rt.getObject(rt.controlledObject()?.id),
    };
  }

  // The HUD's buttons call sendAction('help'); wire it to the input's pressed set.
  handleAction(action) { this.input.pressed.add(action); }
}
