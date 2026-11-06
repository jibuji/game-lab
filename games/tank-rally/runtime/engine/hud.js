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
  // Two cases cannot be reconciled by element position, and both are real frames:
  //   - the new content is text only (a clock, a speed): write it;
  //   - the new content is elements but the old node held text (a banner reading WAITING FOR RACERS…
  //     replaced by the countdown's three lamps): write it too, or the old words stay on screen beside
  //     the new node's children, which is how "ROLLING OUT THE TANKS…" ended up with three lamps on it.
  const newEls = newParent.children.length;
  const staleText = newEls > 0 && [...oldParent.childNodes].some((n) => n.nodeType !== 1);
  if (!newEls || staleText) {
    if (oldParent.innerHTML !== newParent.innerHTML) oldParent.innerHTML = newParent.innerHTML;
    return;
  }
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

// The overlay every plate is laid out by lives in scripts/ui.js; these two rules are the one thing the
// bridge has to add, because the plates' own layout cannot express it.
//
// A plate is drawn with `box-shadow: 0 0 0 3px ink, 4px 4px 0 3px ink`: a 3 px ring all round and a hard
// shadow thrown 4 px right and 4 px down and 3 px thick. So a plate's INK reaches 7 px past its box, down
// and to the right. The HUD's own gaps are `clamp(6px, 1.1vmin, 12px)` — 5.5 px between the three top-left
// plates, 6 px between the top row's columns — so at 1280x720, 1024x640 and on a 390x844 phone one plate's
// edge landed on its neighbour's shadow: the RACER plate sat on the LAP plate's shadow, and on the phone
// the standings board's shadow reached the minimap. The floors below are that 7 px plus air to spare, so
// two plates that should not touch never touch, whatever the viewport. Specificity is one step above the
// layout's own `#rh .tl` so these win without `!important`.
const PLATE_SEPARATION = `#hud #rh .tl{gap:max(calc(var(--gap)*.7),9px)}
#hud #rh .top,#hud #rh .bot{gap:max(var(--gap),10px)}
#hud #rh .centre{gap:max(calc(var(--gap)*.8),10px)}`;

function styleTag(css) {
  const s = document.createElement("style");
  s.textContent = css;
  return s;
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
    this._quit = null;
    if (typeof window !== "undefined") {
      // ESC is the way out of a race the player has lost. It lives here rather than in world.config.yaml
      // because this is the HUD's own key: the QUIT tag and ESC are the same action, and the HUD owns both.
      window.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); this.handleAction("quit"); } });
    }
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
    const hull = this.runtime.controlledObject();
    if (hull) p.controlling = { id: hull.id, state: hull.state };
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
    if (this._quit) { this.stepQuit(); if (this._quit) return; }   // hold the last frame: the place is mid-exit
    if (!this._themeInjected) {
      const theme = this.runtime.world.config?.inputs?.touch?.style;
      if (theme && this.input.touchActive) document.head.appendChild(styleTag(theme));
      document.head.appendChild(styleTag(PLATE_SEPARATION));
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
  handleAction(action) {
    if (action === "quit") { this.beginQuit(); return; }
    this.input.pressed.add(action);
  }

  // --- the way out ---------------------------------------------------------------------------------------
  //
  // A player who has lost a race can be stranded: beached, facing the wrong way, or simply finished last
  // with three laps still to sit through while the referee logs a rescue every few seconds. There has to be
  // a door, and it must not be a dead end.
  //
  // The referee already owns exactly that door. places/main/sim.js has a branch for a place with no human
  // in it: it parks every tank on the grid, clears the race table and drops the phase back to `waiting` —
  // and the moment a human is there again it builds the next grid and starts 3-2-1. That is the same thing
  // that happens when the last player closes the tab, so leaving a race IS that path, and the game carries
  // on by itself afterwards. Nothing here reaches into the referee's tables: the only thing touched is the
  // list of players present, which the referee already reads to decide whether anyone is here at all.
  //
  // The list is restored as soon as the referee has actually taken the exit (its own signature: no humans
  // in, phase waiting, no standings), or after a hard 3 s, so a referee that never ticks can never leave
  // the place with nobody in it.
  beginQuit() {
    const rt = this.runtime;
    const players = rt.place?.players;
    if (!Array.isArray(players) || players.length === 0 || this._quit) return;
    this._quit = { saved: players, until: rt.clock + 3000 };
    rt.place.players = [];
  }

  stepQuit() {
    const rt = this.runtime, q = this._quit;
    const race = rt.place?.state?.race;
    // the referee's own "nobody is here" signature: parked on the grid, phase waiting, no standings left
    const parked = race && race.phase === "waiting" && (race.standings ?? []).length === 0;
    if (parked || rt.clock >= q.until) {
      rt.place.players = q.saved;
      this._quit = null;
      this._last = "";     // the next frame repaints from scratch: the exit changed everything on screen
    }
  }
}
