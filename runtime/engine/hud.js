// The HUD bridge: world.config.yaml's `ui.render` script is called each frame with (ctx, player) and
// returns an HTML string. This mounts that string into the overlay, applies the touch theme, and routes
// the HUD's `sendAction(...)` calls back into the input system.

import { loadModule } from "../loader/tree.js";

// Reconcile the mounted overlay against a freshly parsed copy of the new markup, reusing every node it can.
// Replacing innerHTML outright re-created ~100 elements on every frame, which restarted every CSS animation
// in the HUD on every frame: a blinking warning never blinked, the countdown never animated, the ? tag
// never pulsed. Here a node is reused when it sits in the same slot with the same tag; a node whose id
// encodes a value (id="p4" on the position plate) is replaced when that id changes, so its one-shot
// animation still replays. Everything else — the clock, the speed, a bar — is written straight into the
// live node it is already in.
function syncAttrs(oldEl, newEl) {
  const keep = new Set();
  for (const a of newEl.attributes) {
    keep.add(a.name);
    if (oldEl.getAttribute(a.name) !== a.value) oldEl.setAttribute(a.name, a.value);
  }
  for (const a of [...oldEl.attributes]) if (!keep.has(a.name)) oldEl.removeAttribute(a.name);
}

function patchChildren(oldParent, newParent) {
  const olds = [...oldParent.children];
  const news = [...newParent.children];
  for (let i = 0; i < news.length; i++) {
    const n = news[i], o = olds[i];
    if (o && o.tagName === n.tagName && (!n.id || o.id === n.id)) {
      syncAttrs(o, n);
      if (n.children.length) patchChildren(o, n);
      else if (o.innerHTML !== n.innerHTML) o.innerHTML = n.innerHTML;
    } else {
      if (o) o.replaceWith(n); else oldParent.appendChild(n);
    }
  }
  while (oldParent.children.length > news.length) oldParent.lastElementChild.remove();
}

export class Hud {
  constructor(runtime, root, input) {
    this.runtime = runtime;
    this.root = root;
    this.input = input;
    this.render = null;
    this._last = "";
    this._themeInjected = false;
    this._scratch = typeof document === "undefined" ? null : document.createElement("div");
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
  //
  // The how-to-play flag is not on this handle: scripts/player.js toggles it on the player's own body (the
  // object tagged "player"), which is a different object from runtime.place.players[0]. Nothing copied it
  // across, so H and the card's own GOT IT button both wrote a flag the HUD never read and the card could
  // not be dismissed. Mirror it here, at the one seam that reads both.
  get player() {
    const rt = this.runtime;
    const p = rt.place.players[0] ?? { id: "p0", displayName: "Driver", state: {} };
    const flag = this.helpFlag();
    if (flag !== undefined && p.state.helpOpen !== flag) p.state.helpOpen = flag;
    return p;
  }

  helpFlag() {
    for (const o of this.runtime.objects.values()) {
      if ((o.tags ?? []).includes("player") && typeof o.state?.helpOpen === "boolean") return o.state.helpOpen;
    }
    return undefined;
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
    if (html === this._last) return;
    this._last = html;
    if (!this._scratch) { this.root.innerHTML = html; return; }
    this._scratch.innerHTML = html;
    patchChildren(this.root, this._scratch);
  }

  // The HUD reads ctx.place.state.race, ctx.place.objects[id], ctx.now(), ctx.place.players and the size of
  // the window it is drawing into.
  ctxForHud() {
    const rt = this.runtime;
    const cv = rt.renderer?.renderer?.domElement ?? null;
    const w = cv?.clientWidth || (typeof innerWidth === "number" ? innerWidth : 0);
    const h = cv?.clientHeight || (typeof innerHeight === "number" ? innerHeight : 0);
    return {
      now: () => rt.now(),
      viewport: { w, h },
      place: { state: rt.place.state, objects: rt.placeObjects, players: rt.place.players },
      world: rt.worldState,
      self: rt.getObject(rt.controlledObject()?.id),
    };
  }

  // The HUD's buttons call sendAction('help'); wire it to the input's pressed set.
  handleAction(action) { this.input.pressed.add(action); }
}
