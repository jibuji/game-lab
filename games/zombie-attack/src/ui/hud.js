import { PLANTS } from "../config.js";
import { EV } from "../core/bus.js";
import { sunTexture } from "../render/textures.js";
import { getLocale, localeList, onLocaleChange, plantParams, setLocale, t, tPlant, tZombie } from "../i18n/index.js";
// The plant pictures moved to their own module when the help almanac needed the
// SAME drawings the seed packets use — two copies of 200 lines of SVG drift
// apart the moment either one is edited. See src/ui/plant-art.js.
import { INK, MINI_SUN, SVGNS, plantArt } from "./plant-art.js";
import { renderHelp } from "./help.js";

/**
 * The interface: seed bank, sun counter, level progress, wave banners and the
 * full set of screens (title, seed chooser, pause, victory, defeat).
 *
 * DESIGN.md §4 puts two hard requirements on this file:
 *   · "seed packets must be readable at a glance — cost readable from arm's
 *      length, cooldown unmistakable, 'can't afford' unmistakable"
 *   · "placement feedback … turns red when the placement is illegal"
 *
 * Everything is drawn procedurally — inline SVG, CSS gradients and the game's
 * own sun texture. No external asset files exist and none are added.
 *
 * TIMING RULE (do not regress): every transient HUD element expires on GAME
 * time, not wall-clock. `ZOO.advance()` steps the fixed-timestep loop
 * synchronously without real time passing, so a setTimeout-based removal never
 * fires during a fast-forward and every banner ever shown would pile up on the
 * screen at once. `_expire()` samples `game.elapsed`, which moves in both real
 * play and fast-forward, with a wall-clock backstop so a paused game still
 * clears its banners.
 *
 * LOCALISATION (see src/i18n/index.js for the locale resolution order)
 *   Every player-facing string here goes through `t()`. Two rules keep it honest:
 *   · A screen is built by ONE method and rebuilt wholesale by `applyLocale()`
 *     when the language changes. Nothing is patched in place, because a partially
 *     translated screen is worse than an untranslated one.
 *   · Plant and zombie names resolve through `tPlant`/`tZombie`, never through
 *     `def.name` — that string is a stable id for the debug API and the scenario
 *     harness, and must not change under a test.
 *   Banners and toasts resolve at the instant they are created, so one already
 *   on screen when the player switches keeps the language it was born in and the
 *   next one is in the new one.
 */

const DEFAULT_SEEDS = [
  "sunflower", "peashooter", "wallnut", "snowpea",
  "repeater", "potatomine", "cherrybomb", "squash",
];

/** PvZ day levels give you a limited seed bag. This is ours. */
export const SEED_SLOTS = 8;

/** Order the chooser lays plants out in: the classic eight first, then the rest. */
const CHOOSER_ORDER = [
  ...DEFAULT_SEEDS,
  "chomper", "jalapeno", "threepeater", "torchwood", "tallnut",
].filter((id) => !!PLANTS[id]);


/** The zombie head that crawls the progress bar. */
const ZOMBIE_HEAD = `<svg viewBox="0 0 32 32" ${SVGNS} aria-hidden="true">
  <path d="M6 9 C6 4 13 2.5 16.5 3 C21 2.4 26 4.5 26 9 L26 17
           C26 24 21.5 28.5 16 28.5 C10.5 28.5 6 24 6 17 Z"
        fill="#9db07f" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
  <path d="M7.5 8.5 C5 6 3.5 4 5 2.5 C7 3.5 8.5 5 9.5 6.5 M12 5.5 C10.5 2.5 11 0.8 12.8 1.4
           C13.8 2.8 14 4 14.2 5.2 M18 4.6 C18.4 2 19.6 0.6 21 1.8 C21 3.2 20.4 4.4 20 5.6"
        fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
  <ellipse cx="11.4" cy="14" rx="3.6" ry="3.9" fill="#2a2b1c"/>
  <ellipse cx="20.8" cy="14" rx="3.6" ry="3.9" fill="#2a2b1c"/>
  <circle cx="12.2" cy="12.8" r="1" fill="#8fa06a"/>
  <circle cx="21.6" cy="12.8" r="1" fill="#8fa06a"/>
  <path d="M11 21.5 L21 21.5 L20 25.5 L12 25.5 Z" fill="#2a2b1c" stroke="${INK}" stroke-width="1.3"
        stroke-linejoin="round"/>
  <path d="M13 21.6 l1 3 M16 21.6 l0.6 3 M18.6 21.6 l-0.6 3" stroke="#8fa06a" stroke-width="1"/>
</svg>`;

/** Flag marker planted where a huge wave lands. */
function flagSvg() {
  return `<svg viewBox="0 0 14 22" ${SVGNS} aria-hidden="true">
    <path d="M4 21 L4 3" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M5.4 3.4 L12.6 6.2 L5.4 9 Z" fill="#d8402f" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="8" cy="6" r="1.1" fill="#ffe9e0"/>
  </svg>`;
}

const SHOVEL_ICON = `<svg viewBox="0 0 24 24" ${SVGNS} aria-hidden="true">
  <path d="M11 3 L14 3 L14 13 L19 13 A2 2 0 0 1 21 15 L21 20 A2 2 0 0 1 19 22
           L6 22 A2 2 0 0 1 4 20 L4 15 A2 2 0 0 1 6 13 L11 13 Z"
        fill="#c9c2b2" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M12.5 1.5 L12.5 13" stroke="#8a5a2f" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M6.5 15 L6.5 20 M18.5 15 L18.5 20" stroke="#8f887a" stroke-width="1.6" stroke-linecap="round"/>
</svg>`;

const MENU_ICON = `<svg viewBox="0 0 24 24" ${SVGNS} aria-hidden="true">
  <g stroke="#f2e6c8" stroke-width="2.6" stroke-linecap="round">
    <path d="M4 6.5 L20 6.5"/><path d="M4 12 L20 12"/><path d="M4 17.5 L20 17.5"/>
  </g>
</svg>`;

/** The house, eaten — defeat screen art. */
const HOUSE_ART = `<svg viewBox="0 0 320 150" ${SVGNS} aria-hidden="true">
  <rect x="0" y="96" width="320" height="54" fill="#2f4a18"/>
  <path d="M96 96 L160 34 L224 96 Z" fill="#a8452f" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M118 58 L160 22 L202 58" fill="none" stroke="#7c2f1f" stroke-width="4" stroke-linejoin="round"/>
  <rect x="112" y="96" width="96" height="54" fill="#d9c39a" stroke="${INK}" stroke-width="3"/>
  <rect x="132" y="112" width="26" height="38" fill="#6b4a2f" stroke="${INK}" stroke-width="2.4"/>
  <rect x="168" y="112" width="26" height="24" fill="#8fd0f0" stroke="${INK}" stroke-width="2.4"/>
  <path d="M181 112 L181 136 M168 124 L194 124" stroke="${INK}" stroke-width="1.8"/>
  <g fill="#9db07f" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round">
    <path d="M40 150 C40 132 50 122 62 122 C74 122 82 132 82 150 Z"/>
    <ellipse cx="52" cy="118" rx="11" ry="10"/>
    <path d="M58 112 L70 108"/>
  </g>
  <g fill="#9db07f" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round">
    <path d="M232 150 C232 136 240 128 250 128 C260 128 268 136 268 150 Z"/>
    <ellipse cx="242" cy="124" rx="10" ry="9"/>
    <path d="M234 118 L224 114"/>
  </g>
  <g fill="#2a2b1c">
    <ellipse cx="47" cy="117" rx="2.6" ry="2.9"/><ellipse cx="57" cy="117" rx="2.6" ry="2.9"/>
    <ellipse cx="238" cy="123" rx="2.4" ry="2.7"/><ellipse cx="247" cy="123" rx="2.4" ry="2.7"/>
  </g>
  <path d="M44 128 L54 130 M242 133 L251 132" stroke="#d8402f" stroke-width="2.6" stroke-linecap="round"/>
  <g fill="#d8402f" stroke="${INK}" stroke-width="1.2">
    <circle cx="196" cy="72" r="4.5"/><circle cx="214" cy="52" r="3"/><circle cx="180" cy="50" r="2.6"/>
  </g>
</svg>`;

/* ==================================================================== *
 *  Hud
 * ==================================================================== */

export class Hud {
  constructor(root, game) {
    this.root = root;
    this.game = game;
    this.seedTypes = DEFAULT_SEEDS.slice();
    this.chosen = new Set(this.seedTypes);
    this.selected = null;
    this.packets = new Map();

    /** Progress: a target from WAVE_PROGRESS, written straight to the DOM. */
    this._progressTarget = 0;
    this._progressPct = -1;
    this._flags = [];

    /** Elements with a game-time lifetime. */
    this._transients = [];
    this._lastSun = game.sun;

    /** True while THIS hud put the loop on pause, so only we resume it. */
    this._uiPaused = false;
    this._uiToggledPause = false;
    this._loopRef = null;

    this.build();
    this.wire();
    this.resetLevelState();
    // Live switching: the i18n layer owns resolution order, this only redraws.
    onLocaleChange(() => this.applyLocale());
  }

  /**
   * The main loop, if we can reach it.
   *
   * The integrator owns main.js and does not currently hang the loop off the
   * game hub; until they add `game.loop = loop`, the debug API is the only
   * handle on it. Resolved lazily and cached, and every caller treats null as
   * "cannot pause" rather than crashing. Correct fix is one line in main.js.
   */
  _loop() {
    if (this._loopRef) return this._loopRef;
    const l =
      this.game.loop ??
      (typeof window !== "undefined" ? window.ZOO?.loop ?? window.__ZOO__?.loop : null);
    if (l) this._loopRef = l;
    return l ?? null;
  }

  /**
   * Pause / resume the simulation for a menu.
   *
   * Without this the pause menu is a lie: the overlay comes up and the zombies
   * keep walking behind it, so a player can open the menu to think, close it,
   * and find the level already lost. Every path that opens a menu pauses and
   * every path that closes one resumes — see closeScreen/clearScreens — so a
   * level can never inherit a pause it did not ask for.
   */
  /** True while a menu (pause / help) owns the pause. Read by InputSystem. */
  get uiPaused() {
    return this._uiPaused;
  }

  setPaused(on) {
    const loop = this._loop();
    this._uiPaused = !!on;
    if (!loop) return false;
    if (on) {
      // If something already had it paused, do not toggle it back on.
      this._uiToggledPause = !loop.paused;
      if (this._uiToggledPause) loop.togglePause();
      return loop.paused;
    }
    if (this._uiToggledPause && loop.paused) loop.togglePause();
    this._uiToggledPause = false;
    return loop.paused;
  }

  /**
   * Everything about a level that survives into the next one unless it is
   * cleared here: the progress bar, its flag markers and the wave label.
   * Called from beginLevel() AND from GAME_RESTART, because "Play again" and
   * the pause menu's "Restart" call game.restart() directly — and because
   * setProgress() is monotonic, a stale target can never be pulled back down.
   */
  resetLevelState() {
    this._progressTarget = 0;
    this._progressPct = -1;
    this.progressFill.style.width = "0%";
    this.progressHead.style.left = "0%";
    for (const f of this._flags) f.el.remove();
    this._flags.length = 0;
    this._lastSun = this.game.sun;
    this.sunCount.textContent = String(this.game.sun);
    // Always 0, not game.waveIndex: GAME_RESTART is emitted before begin()
    // zeroes it, so reading the hub here would leave a stale "Wave 10 / 12".
    this.setWaveLabel(0);
  }

  /* ------------------------------------------------------------------ */
  /* shell                                                               */
  /* ------------------------------------------------------------------ */

  build() {
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="sun-bank" id="sunBank" title="${t("hud.sunTitle")}">
          <div class="sun-icon" id="sunIcon"></div>
          <div class="sun-count" id="sunCount">0</div>
        </div>
        <div class="bank-stack">
          <div class="seed-bank" id="seedBank"></div>
          <div class="progress-wrap">
            <div class="progress-track" id="progressTrack">
              <div class="progress-fill" id="progressFill"></div>
              <div class="progress-head" id="progressHead"><div class="head-inner">${ZOMBIE_HEAD}</div></div>
            </div>
            <div class="progress-label" id="progressLabel">${t("hud.levelBase")}</div>
          </div>
        </div>
        <div class="hud-tools">
          ${this.langButtonHtml()}
          <button class="tool-btn shovel-btn" id="shovelBtn" title="${t("hud.shovelTitle")}">
            ${SHOVEL_ICON}<span class="tool-label">${t("hud.shovelLabel")}</span>
          </button>
          <button class="tool-btn menu-btn" id="menuBtn" title="${t("hud.menuTitle")}">${MENU_ICON}<span class="tool-label">${t("hud.menuLabel")}</span></button>
        </div>
      </div>
      <div class="banner-layer" id="bannerLayer"></div>
      <div class="toast-layer" id="toastLayer"></div>
      <div class="screen-layer" id="screenLayer"></div>
    `;
    this.sunCount = this.root.querySelector("#sunCount");
    this.seedBank = this.root.querySelector("#seedBank");
    this.shovelBtn = this.root.querySelector("#shovelBtn");
    this.menuBtn = this.root.querySelector("#menuBtn");
    this.progressFill = this.root.querySelector("#progressFill");
    this.progressHead = this.root.querySelector("#progressHead");
    this.progressTrack = this.root.querySelector("#progressTrack");
    this.progressLabel = this.root.querySelector("#progressLabel");
    this.bannerLayer = this.root.querySelector("#bannerLayer");
    this.toastLayer = this.root.querySelector("#toastLayer");
    this.screenLayer = this.root.querySelector("#screenLayer");
    this.langBtn = this.root.querySelector("#langBtn");

    const icon = this.root.querySelector("#sunIcon");
    if (icon) icon.style.backgroundImage = `url(${sunTexture().image.toDataURL()})`;

    this.sunCount.textContent = String(this.game.sun);
    this.setSeeds(this.seedTypes);
  }

  /** Rebuild the in-game seed bank. Order follows the chooser's order. */
  setSeeds(ids) {
    const list = (Array.isArray(ids) ? ids : []).filter((id) => !!PLANTS[id]);
    this.seedTypes = list.length ? list.slice() : DEFAULT_SEEDS.slice();
    this.seedBank.innerHTML = "";
    this.packets.clear();
    this.selected = null;
    for (const id of this.seedTypes) this.addPacket(id);
  }

  addPacket(id) {
    const def = PLANTS[id];
    if (!def) return;
    const el = document.createElement("button");
    el.className = "seed-packet";
    el.dataset.id = id;
    el.type = "button";
    el.title = `${tPlant(id)} — ${def.cost} ${t("hud.sunTitle")}`;
    el.innerHTML = `
      <span class="packet-art">${plantArt(id)}</span>
      <span class="packet-plate">${MINI_SUN}<span class="packet-cost">${def.cost}</span></span>
      <span class="packet-name">${tPlant(id)}</span>
      <span class="packet-cd"></span>
    `;
    el.addEventListener("click", () => this.onPacketClick(id));
    el.addEventListener("pointerenter", () => this.showTooltip(id, el));
    el.addEventListener("pointerleave", () => this.hideTooltip());
    this.seedBank.appendChild(el);
    this.packets.set(id, {
      el,
      cd: el.querySelector(".packet-cd"),
      def,
      cdPct: -1,
      poor: false,
      cooling: false,
      blocked: false,
    });
  }

  /* ------------------------------------------------------------------ */
  /* events                                                              */
  /* ------------------------------------------------------------------ */

  wire() {
    const bus = this.game.bus;
    const game = this.game;

    bus.on(EV.SUN_CHANGED, (n) => {
      const grew = n > this._lastSun;
      this._lastSun = n;
      this.sunCount.textContent = String(n);
      const cls = grew ? "bump" : "spend";
      this.sunCount.classList.remove("bump", "spend");
      void this.sunCount.offsetWidth;
      this.sunCount.classList.add(cls);
    });

    bus.on(EV.SEED_SELECTED, ({ type }) => {
      this.selected = type;
      for (const [id, p] of this.packets) p.el.classList.toggle("selected", id === type);
    });
    bus.on(EV.SEED_DESELECTED, () => {
      this.selected = null;
      for (const p of this.packets.values()) p.el.classList.remove("selected");
    });
    bus.on(EV.SHOVEL_TOGGLED, ({ active }) => {
      this.shovelBtn.classList.toggle("selected", active);
      if (active) this.hideTooltip();
    });

    bus.on(EV.WAVE_START, ({ wave, huge, final }) => {
      // A flag wave gets ONE banner, from WAVE_HUGE. The final wave is not
      // necessarily a flag wave (12 % 10 !== 0), so it is announced here.
      if (huge) {
        this.addFlag();
      } else if (final) {
        this.banner(t("hud.banner.final"), "final", {
          life: 3.8,
          sub: t("hud.banner.finalSub"),
        });
        this.addFlag();
      } else {
        this.banner(t("hud.banner.wave", { wave }), "wave");
      }
      if (!huge) this.game.audio?.play?.("waveStart");
      this.setWaveLabel(wave);
    });
    bus.on(EV.WAVE_HUGE, ({ wave, final }) => {
      this.banner(final ? t("hud.banner.final") : t("hud.banner.huge"), final ? "final" : "huge", {
        life: final ? 3.8 : 3.2,
        sub: final ? t("hud.banner.finalSub") : t("hud.banner.hugeSub"),
      });
      this.addFlag();
    });

    bus.on(EV.WAVE_PROGRESS, ({ progress }) => this.setProgress(progress));
    // Emitters publish BOTH a translation key and an English `text` (see
    // src/i18n/index.js). The key wins so the toast follows the player's language;
    // `text` is the fallback for any emitter that has not been converted yet, and
    // is what the scenario harness asserts on.
    bus.on(EV.MESSAGE, ({ text, key, params }) => this.toast(key ? t(key, params) : text));

    bus.on(EV.GAME_OVER, () => {
      game.audio?.play?.("lose");
      this.dismissTransient("banner");
      clearTimeout(this._endScreenTimer);
      this._endScreenTimer = setTimeout(() => {
        this._endScreenTimer = null;
        if (this.game.phase === "lost") this.showEndScreen(false);
      }, 900);
    });
    bus.on(EV.GAME_WIN, () => {
      game.audio?.play?.("win");
      this.dismissTransient("banner");
      clearTimeout(this._endScreenTimer);
      this._endScreenTimer = setTimeout(() => {
        this._endScreenTimer = null;
        if (this.game.phase === "won") this.showEndScreen(true);
      }, 700);
    });

    // A new level must never be left staring through a stale full-screen overlay:
    // after a loss the defeat screen is still mounted, and it dims and blurs the
    // whole board. The end screen is also mounted on a delay, so the pending
    // timer has to be cancelled too — otherwise a fast restart re-mounts the
    // defeat screen over live play.
    this._endScreenTimer = null;
    const clearScreens = () => {
      if (this._endScreenTimer) {
        clearTimeout(this._endScreenTimer);
        this._endScreenTimer = null;
      }
      // A new level must never inherit the pause a menu asked for.
      this.setPaused(false);
      this.resetLevelState();
      this.screenLayer.classList.remove("visible");
      this.screenLayer.innerHTML = "";
      this.root.classList.remove("menu-open");
      this.hideTooltip();
      this.dismissTransient("banner");
    };
    bus.on(EV.GAME_START, clearScreens);
    bus.on(EV.GAME_RESTART, clearScreens);

    this.shovelBtn.addEventListener("click", () => this.game.input?.toggleShovel());
    this.menuBtn.addEventListener("click", () => this.showMenu());
    // Delegated: applyLocale() rebuilds this button's markup wholesale, so a
    // listener bound to the original node would die on the first switch.
    this.langBtn?.addEventListener("click", () => this.cycleLocale());

    // Escape is ONE unambiguous "get me out of this". InputSystem already owns
    // Escape for "drop what I am holding"; only when there is nothing held does
    // it reach the pause menu. Without this gate, cancelling a seed popped a
    // modal over the lawn whose pointer-events:auto swallowed the next click.
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (this.root.classList.contains("menu-open")) return;
      if (this.game.phase !== "playing") return;
      const input = this.game.input;
      if (input?.selected != null || input?.shovelActive) return; // let input cancel it
      this.showMenu();
    });
  }

  /* ------------------------------------------------------------------ */
  /* seed packet interaction                                             */
  /* ------------------------------------------------------------------ */

  onPacketClick(id) {
    const game = this.game;
    if (!game.input || game.phase !== "playing") return;
    const p = this.packets.get(id);
    if (!p) return;

    // "A player must never waste a click on a cooling or unaffordable packet."
    // Refuse it here, visibly, rather than selecting a seed that cannot be used.
    const left = game.plants?.cooldownLeft(id) ?? 0;
    if (left > 0) {
      this.flashSeed(id);
      // Toast here OR via the MESSAGE event, never both: the bus listener below
      // toasts again, so a single refused click produced two stacked toasts and
      // rapid clicking produced six on screen at once.
      game.bus.emit(EV.MESSAGE, {
        text: `${p.def.name} is recharging — ${left.toFixed(1)}s`,
        key: "hud.msg.recharging",
        params: { name: tPlant(id), sec: left.toFixed(1) },
      });
      return;
    }
    if (game.sun < p.def.cost) {
      this.flashSeed(id);
      game.bus.emit(EV.MESSAGE, {
        text: `Not enough sun for ${p.def.name} (${p.def.cost})`,
        key: "hud.msg.tooPoor",
        params: { name: tPlant(id), cost: p.def.cost },
      });
      return;
    }

    if (game.input.selected === id) game.input.clearSelection();
    else game.input.select(id);
  }

  showTooltip(id, anchor) {
    const def = PLANTS[id];
    if (!def) return;
    // Remembered so a language switch can re-render the open tooltip in place
    // instead of leaving it in the language it was born in.
    this._tooltipFor = id;
    let tip = this.root.querySelector(".seed-tooltip");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "seed-tooltip";
      this.root.appendChild(tip);
    }
    tip._anchor = anchor;
    tip.innerHTML =
      `<div class="tip-head">${MINI_SUN}<span>${tPlant(id)}</span></div>` +
      `<div class="tip-blurb">${tPlant(id, "blurb", plantParams(id))}</div>` +
      `<div class="tip-stats"><span>${t("tip.costs", { cost: def.cost })}</span>` +
      `<span>${t("tip.recharges", { sec: def.recharge })}</span></div>`;
    const r = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = r.left + r.width / 2;
    left = Math.max(150, Math.min(vw - 150, left));
    // Anchor below the whole top stack, not just the packet: dropping straight
    // under the card would put the tooltip on top of the progress bar.
    const stack = this.root.querySelector(".bank-stack");
    const stackBottom = stack ? stack.getBoundingClientRect().bottom : r.bottom;
    const below = Math.max(r.bottom, stackBottom) + 12;
    tip.style.left = `${left}px`;
    tip.style.top = below + 160 > vh ? `${Math.max(8, r.top - 12)}px` : `${below}px`;
    tip.classList.toggle("flip", below + 160 > vh);
    tip.classList.add("visible");
  }

  hideTooltip() {
    this._tooltipFor = null;
    this.root.querySelector(".seed-tooltip")?.classList.remove("visible");
  }

  flashSeed(id) {
    const p = this.packets.get(id);
    if (!p) return;
    p.el.classList.remove("denied");
    void p.el.offsetWidth;
    p.el.classList.add("denied");
  }

  /* ------------------------------------------------------------------ */
  /* transient elements — GAME time, not wall clock                      */
  /* ------------------------------------------------------------------ */

  /**
   * @param life  seconds of lifetime
   * `born` is stamped on BOTH clocks: `game.elapsed` so a fast-forward retires a
   * banner the instant the sim moves past it, and `performance.now()` so a
   * paused game (game.elapsed frozen) still clears its own stack.
   */
  _spawn(layer, el, life, kind) {
    const t = {
      layer,
      el,
      kind,
      bornGame: this.game.elapsed ?? 0,
      bornWall: performance.now(),
      life,
      // Held so an element that expires inside a fast-forward — before the next
      // animation frame ever ran — can never be faded IN afterwards.
      raf: requestAnimationFrame(() => {
        t.raf = 0;
        el.classList.add("show");
      }),
    };
    this._transients.push(t);
    layer.appendChild(el);
  }

  /** Drop every transient of a kind (banners before an end screen, say). */
  dismissTransient(kind) {
    for (let i = this._transients.length - 1; i >= 0; i--) {
      const t = this._transients[i];
      if (kind && t.kind !== kind) continue;
      if (t.raf) cancelAnimationFrame(t.raf);
      t.el.remove();
      this._transients.splice(i, 1);
    }
  }

  /** Called every frame from main. Cheap, and allocation-free in the steady state. */
  _expire() {
    if (!this._transients.length) return;
    const nowGame = this.game.elapsed ?? 0;
    const nowWall = performance.now();
    for (let i = this._transients.length - 1; i >= 0; i--) {
      const t = this._transients[i];
      // Game time is the primary clock (it moves during a fast-forward); the
      // wall clock is the backstop for a paused game, where game.elapsed freezes.
      const done = nowGame - t.bornGame >= t.life || (nowWall - t.bornWall) / 1000 >= t.life + 2.5;
      if (!done) continue;
      if (t.raf) cancelAnimationFrame(t.raf);
      t.el.classList.remove("show");
      const el = t.el;
      setTimeout(() => el.remove(), 320);
      this._transients.splice(i, 1);
    }
  }

  banner(text, kind = "wave", { life = 1.8, sub = "" } = {}) {
    const el = document.createElement("div");
    el.className = `banner banner-${kind}`;
    el.innerHTML = `${text}${sub ? `<div class="banner-sub">${sub}</div>` : ""}`;
    this._spawn(this.bannerLayer, el, life, "banner");
  }

  toast(text, life = 2.0) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = text;
    this._spawn(this.toastLayer, el, life, "toast");
  }

  /* ------------------------------------------------------------------ */
  /* progress bar                                                         */
  /* ------------------------------------------------------------------ */

  setProgress(p) {
    const v = Math.max(0, Math.min(1, p || 0));
    // Monotonic by contract, and enforced here: the bar must never jump back.
    this._progressTarget = Math.max(this._progressTarget, v);
  }

  setWaveLabel(wave) {
    const total = this.waveTotal();
    const label = !wave
      ? t("hud.levelBase")
      : total
        ? t("hud.levelWave", { wave, total })
        : t("hud.levelWaveOpen", { wave });
    if (this.progressLabel && this.progressLabel.textContent !== label) this.progressLabel.textContent = label;
  }

  /**
   * How many waves this level has. The director is the only source, so this
   * tolerates it being unset or malformed rather than printing "Wave 4 / NaN".
   */
  waveTotal() {
    const t = this.game.director?.totalWaves;
    return Number.isFinite(t) && t > 0 ? t : 0;
  }

  /** Plant a flag where this wave landed, so the spikes stay on the bar. */
  addFlag() {
    if (this._flags.length >= 3) return;
    // WAVE_START and WAVE_HUGE both describe the same wave: one flag, not two.
    const at = this._progressTarget;
    const last = this._flags[this._flags.length - 1];
    if (last && Math.abs(last.at - at) < 0.015) return;
    const el = document.createElement("div");
    el.className = "progress-flag";
    el.innerHTML = flagSvg();
    el.style.left = `${(at * 100).toFixed(2)}%`;
    this.progressTrack.appendChild(el);
    this._flags.push({ el, at });
  }

  /**
   * Drive the bar straight from the event value.
   *
   * The director already emits WAVE_PROGRESS pre-smoothed (it eases toward the
   * true resolved fraction and ticks at 10Hz), so easing it again here made the
   * head visibly trail the action — up to ~5% of the level. All that is left
   * is a short linear CSS transition on the two properties, which keeps the
   * 10Hz steps from reading as a staircase without adding lag.
   */
  _tickProgress() {
    const pct = this._progressTarget * 100;
    if (Math.abs(pct - this._progressPct) < 0.05) return;
    this._progressPct = pct;
    this.progressFill.style.width = `${pct.toFixed(2)}%`;
    this.progressHead.style.left = `${pct.toFixed(2)}%`;
  }

  /* ------------------------------------------------------------------ */
  /* screens                                                              */
  /* ------------------------------------------------------------------ */

  _openScreen(html, kind = null, rebuild = null) {
    this.screenLayer.innerHTML = html;
    this.screenLayer.classList.add("visible");
    this.root.classList.add("menu-open");
    this.hideTooltip();
    // Remembered so a language switch can rebuild exactly what is on screen,
    // instead of leaving a half-translated menu up.
    this._screenKind = kind;
    this._screenRebuild = rebuild;
    this._wireLanguagePicker();
  }

  /**
   * The always-present switcher: one button per locale, native name on it.
   *
   * Native names rather than "中文 / English" flag labels, because a player who
   * cannot read the current language can still recognise their OWN — which is
   * the only label that helps them. `aria-current` marks the active one so a
   * screen reader announces it as the state, not as another button.
   */
  languagePickerHtml() {
    const cur = getLocale();
    const opts = localeList()
      .map(
        (l) =>
          `<button class="lang-opt${l.code === cur ? " on" : ""}" type="button" data-locale="${l.code}"${
            l.code === cur ? ' aria-current="true"' : ""
          }>${l.native}</button>`,
      )
      .join("");
    return `<div class="lang-picker" role="group" aria-label="${t("lang.label")}">${opts}</div>`;
  }

  /** Delegated on screenLayer, so it survives every screen's innerHTML swap. */
  _wireLanguagePicker() {
    this.screenLayer.onclick = (e) => {
      const btn = e.target.closest?.(".lang-opt");
      if (!btn) return;
      e.stopPropagation();
      setLocale(btn.dataset.locale);
    };
  }

  /** The compact HUD button: name the OTHER language, because that is the action. */
  langButtonHtml() {
    const cur = getLocale();
    const others = localeList().filter((l) => l.code !== cur);
    if (!others.length) return "";
    const label = others.map((l) => l.native).join(" / ");
    return `<button class="tool-btn lang-btn" id="langBtn" type="button" title="${t("lang.switchTo", {
      name: label,
    })}">${label}</button>`;
  }

  cycleLocale() {
    const list = localeList();
    const i = list.findIndex((l) => l.code === getLocale());
    setLocale(list[(i + 1) % list.length].code);
  }

  /**
   * Re-resolve everything that is already on screen. Called by the i18n layer
   * whenever the locale changes, live, mid-level.
   *
   * The static shell is PATCHED rather than rebuilt: shovel/menu/lang carry
   * listeners bound at wire() time, and replacing their nodes would silently
   * break the buttons. Seed packets are patched for the same reason — a rebuild
   * would drop the current selection highlight and its cooldown fill.
   */
  applyLocale() {
    const setLabel = (el, key, titleKey, titleArg) => {
      if (!el) return;
      const label = el.querySelector(".tool-label");
      if (label) label.textContent = t(key);
      if (titleKey) el.title = t(titleKey, titleArg);
    };
    setLabel(this.shovelBtn, "hud.shovelLabel", "hud.shovelTitle");
    setLabel(this.menuBtn, "hud.menuLabel", "hud.menuTitle");
    const sunBank = this.root.querySelector("#sunBank");
    if (sunBank) sunBank.title = t("hud.sunTitle");
    this.setWaveLabel(this.game.waveIndex || 0);

    for (const [id, p] of this.packets) {
      const name = p.el.querySelector(".packet-name");
      if (name) name.textContent = tPlant(id);
      p.el.title = `${tPlant(id)} — ${p.def.cost} ${t("hud.sunTitle")}`;
    }
    const tip = this.root.querySelector(".seed-tooltip");
    if (tip?.classList.contains("visible") && this._tooltipFor) this.showTooltip(this._tooltipFor, tip._anchor);

    // The compact switcher is regenerated markup, so it needs replacing — and
    // the replacement has to be re-wired by hand since wire() already ran.
    if (this.langBtn?.parentNode) {
      const tmp = document.createElement("div");
      tmp.innerHTML = this.langButtonHtml();
      const next = tmp.firstElementChild;
      this.langBtn.replaceWith(next);
      this.langBtn = next;
      this.langBtn.addEventListener("click", () => this.cycleLocale());
    }

    // The open screen is rebuilt wholesale. `menu-open` has to come off first:
    // showMenu() guards on it and would return early, leaving the old English
    // pause menu up after the player switched to Chinese.
    this.root.classList.remove("menu-open");
    this._screenRebuild?.();
  }

  closeScreen() {
    this.setPaused(false);
    this.screenLayer.classList.remove("visible");
    this.screenLayer.innerHTML = "";
    this.root.classList.remove("menu-open");
    this._screenKind = null;
    this._screenRebuild = null;
  }

  /** PvZ's first screen: name, a start button, and something moving. */
  showTitle() {
    // The sim is frozen behind the menu; begin() ran first in main.js.
    this.setPaused(false);
    this.game.phase = "title";
    this.dismissTransient("banner");
    this._openScreen(`
      <div class="screen title-screen">
        <div class="title-rays"></div>
        <div class="title-vignette"></div>
        <h1 class="game-title">${t("title.line1")}<br>${t("title.line2")}</h1>
        <div class="title-tag">${t("title.tagline")}</div>
        <div class="title-packets">
          ${this.seedTypes.map((id) => `<div class="tp">${plantArt(id)}</div>`).join("")}
        </div>
        <p class="title-hint">
          ${t("title.hint1")} ${t("title.hint2")}
          <strong>${t("title.hintSlots", { slots: SEED_SLOTS })}</strong>${t("title.hintSlotsTail")}
        </p>
        <div class="btn-row">
          <button class="big-btn ghost" id="titleHelp">${t("help.open")}</button>
          <button class="big-btn sun" id="titleStart">${t("title.start")}</button>
        </div>
        <div class="keyhint">${t("title.keyhint")}</div>
        ${this.languagePickerHtml()}
      </div>
    `, "title", () => this.showTitle());
    this.screenLayer.querySelector("#titleStart").addEventListener("click", () => this.showSeedChooser());
    this.screenLayer.querySelector("#titleHelp").addEventListener("click", () => this.showHelp("title"));
  }

  /** The defining PvZ pre-level decision: what am I allowed to plant? */
  showSeedChooser() {
    this.game.phase = "title";
    const grid = CHOOSER_ORDER.map((id) => {
      const def = PLANTS[id];
      return `
        <button class="chooser-packet" data-id="${id}" type="button" title="${tPlant(id, "blurb")}">
          <span class="slot-badge"></span>
          <span class="cp-art">${plantArt(id)}</span>
          <span class="cp-cost">${MINI_SUN}<b>${def.cost}</b></span>
          <span class="cp-name">${tPlant(id)}</span>
        </button>`;
    }).join("");

    this._openScreen(`
      <div class="screen chooser">
        <h1>${t("chooser.heading")}</h1>
        <h2>${t("chooser.sub", { slots: SEED_SLOTS })}</h2>
        <div class="chooser-grid" id="chooserGrid">${grid}</div>
        <div class="chooser-preview" id="chooserPreview"></div>
        <div class="btn-row">
          <div class="slot-count" id="slotCount"></div>
        </div>
        <div class="btn-row">
          <button class="big-btn ghost" id="chooserRandom">${t("chooser.randomise")}</button>
          <button class="big-btn ghost" id="chooserBack">${t("chooser.back")}</button>
          <button class="big-btn sun" id="chooserStart">${t("chooser.start")}</button>
        </div>
        ${this.languagePickerHtml()}
      </div>
    `, "chooser", () => this.showSeedChooser());

    const gridEl = this.screenLayer.querySelector("#chooserGrid");
    const countEl = this.screenLayer.querySelector("#slotCount");
    const previewEl = this.screenLayer.querySelector("#chooserPreview");
    const startBtn = this.screenLayer.querySelector("#chooserStart");

    const refresh = () => {
      const n = this.chosen.size;
      const full = n >= SEED_SLOTS;
      for (const el of gridEl.querySelectorAll(".chooser-packet")) {
        const id = el.dataset.id;
        const on = this.chosen.has(id);
        el.classList.toggle("chosen", on);
        el.classList.toggle("locked", !on && full);
        const badge = el.querySelector(".slot-badge");
        if (on) badge.textContent = String(this.orderedSeeds().indexOf(id) + 1);
      }
      countEl.innerHTML = `${t("chooser.slots")} &nbsp;<b>${n}</b> / ${SEED_SLOTS}`;
      countEl.classList.toggle("full", full);
      startBtn.disabled = n === 0;
      previewEl.textContent = n === 0
        ? t("chooser.needOne")
        : `${this.orderedSeeds().map((id) => tPlant(id)).join("  ·  ")}`;
    };

    gridEl.addEventListener("click", (e) => {
      const el = e.target.closest(".chooser-packet");
      if (!el) return;
      const id = el.dataset.id;
      if (this.chosen.has(id)) this.chosen.delete(id);
      else if (this.chosen.size < SEED_SLOTS) this.chosen.add(id);
      else {
        el.classList.remove("denied");
        void el.offsetWidth;
        el.classList.add("denied");
        return;
      }
      this.game.audio?.play?.("click");
      refresh();
    });

    this.screenLayer.querySelector("#chooserRandom").addEventListener("click", () => {
      const bag = CHOOSER_ORDER.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = bag[i];
        bag[i] = bag[j];
        bag[j] = t;
      }
      // Always leave the player an economy: a bag of pure shooters loses.
      if (!bag.slice(0, SEED_SLOTS).includes("sunflower")) bag[0] = "sunflower";
      this.chosen = new Set(bag.slice(0, SEED_SLOTS));
      refresh();
    });

    this.screenLayer.querySelector("#chooserBack").addEventListener("click", () => this.showTitle());
    startBtn.addEventListener("click", () => this.beginLevel());
    refresh();
  }

  /** The chosen set, in chooser order, capped at the slot limit. */
  orderedSeeds() {
    return CHOOSER_ORDER.filter((id) => this.chosen.has(id)).slice(0, SEED_SLOTS);
  }

  /**
   * Start a level with exactly `seedTypes` in the bank.
   * This is the seam other systems and the harness drive; main.js can call it
   * straight from a title screen and the level starts clean.
   */
  beginLevel(seedTypes, seed = null) {
    const ids = Array.isArray(seedTypes) && seedTypes.length ? seedTypes : this.orderedSeeds();
    if (ids.length) {
      this.chosen = new Set(ids);
      this.setSeeds(ids);
    }
    this.closeScreen();
    this.resetLevelState();
    this.dismissTransient(null);

    // main.js already called game.begin() before the title screen appeared, so
    // the director has been running behind the menu: restart() (which resets the
    // systems and then begins) is what guarantees a full-length level.
    //
    // The seed must reach begin(). Calling `begin()` with no argument silently
    // fell back to the default, so an A/B that pinned a seed through startLevel
    // was comparing two different levels and the difference showed up as noise.
    if (seed !== null && seed !== undefined) this.game.restart(seed);
    else if (this.game.elapsed > 0 || this.game.waveIndex > 0) this.game.restart();
    else this.game.begin();
    return this.seedTypes.slice();
  }

  /**
   * The help page. Reachable from the title screen and the pause menu.
   *
   * `from` is remembered so Back returns to the screen you actually came from.
   * The pause menu is the awkward one: showMenu() guards on `menu-open` and
   * would return early if the class were still set, leaving the help page
   * covering a paused game forever. `leave()` drops the class first — the same
   * reason applyLocale() does it.
   */
  showHelp(from) {
    const origin = from ?? this._screenKind ?? "title";
    this._helpFrom = origin === "menu" ? "menu" : "title";
    this.setPaused(true);
    this._openScreen(
      `
      <div class="screen help-screen">
        ${renderHelp({ seedSlots: SEED_SLOTS })}
        <div class="btn-row">
          <button class="big-btn ghost" id="helpBack">${t("help.back")}</button>
        </div>
        ${this.languagePickerHtml()}
      </div>
    `,
      "help",
      () => this.showHelp(this._helpFrom),
    );
    this.screenLayer.querySelector("#helpBack").addEventListener("click", () => {
      const back = this._helpFrom;
      this.root.classList.remove("menu-open");
      if (back === "menu") this.showMenu();
      else this.showTitle();
    });
  }

  showMenu() {
    if (this.root.classList.contains("menu-open")) return;
    // Stop the world before the overlay goes up: a pause menu that does not
    // pause lets the player be defeated while they are reading it.
    this.setPaused(true);
    this._openScreen(`
      <div class="screen screen-menu">
        <h1>${t("menu.heading")}</h1>
        <h2>${t("menu.sub", { n: this.game.waveIndex || 0 })}</h2>
        <div class="stat-row">
          <div class="stat-box"><div class="stat-k">${t("menu.statSun")}</div><div class="stat-v">${this.game.sun}</div></div>
          <div class="stat-box"><div class="stat-k">${t("menu.statScore")}</div><div class="stat-v">${this.game.score}</div></div>
        </div>
        <div class="btn-row">
          <button class="big-btn sun" id="resumeBtn">${t("menu.resume")}</button>
          <button class="big-btn ghost" id="restartBtn">${t("menu.restart")}</button>
          <button class="big-btn ghost" id="helpBtn">${t("help.open")}</button>
          <button class="big-btn ghost" id="quitBtn">${t("menu.quit")}</button>
        </div>
        ${this.languagePickerHtml()}
      </div>
    `, "menu", () => this.showMenu());
    this.screenLayer.querySelector("#resumeBtn").addEventListener("click", () => this.closeScreen());
    this.screenLayer.querySelector("#helpBtn").addEventListener("click", () => this.showHelp("menu"));
    this.screenLayer.querySelector("#restartBtn").addEventListener("click", () => {
      this.closeScreen();
      this.game.restart();
    });
    this.screenLayer.querySelector("#quitBtn").addEventListener("click", () => {
      this.closeScreen(); // closes AND resumes — the pause menu owns the pause
      this.showTitle();
    });
  }

  showEndScreen(won) {
    const wave = this.game.waveIndex || 0;
    const total = this.waveTotal();
    const waves = total ? `${wave} / ${total}` : `${wave}`;
    this._openScreen(`
      <div class="screen ${won ? "screen-win" : "screen-lose"}">
        ${won ? "" : `<div class="defeat-tint"></div>`}
        ${won ? "" : `<div class="end-art">${HOUSE_ART}</div>`}
        <h1>${won ? t("end.winTitle") : t("end.loseTitle")}</h1>
        <h2>${won ? t("end.winSub") : t("end.loseSub")}</h2>
        <div class="final-score">${t("end.finalScore", { score: this.game.score })}</div>
        <div class="stat-row">
          <div class="stat-box"><div class="stat-k">${t("end.statWaves")}</div><div class="stat-v">${waves}</div></div>
          <div class="stat-box"><div class="stat-k">${t("end.statSun")}</div><div class="stat-v">${this.game.sun}</div></div>
          <div class="stat-box"><div class="stat-k">${t("end.statSeeds")}</div><div class="stat-v">${this.seedTypes.length}</div></div>
        </div>
        <div class="btn-row">
          <button class="big-btn sun" id="againBtn">${won ? t("end.playAgain") : t("end.tryAgain")}</button>
          <button class="big-btn ghost" id="menuEndBtn">${t("end.mainMenu")}</button>
        </div>
        ${this.languagePickerHtml()}
      </div>
    `, won ? "end-win" : "end-lose", () => this.showEndScreen(won));
    this.screenLayer.querySelector("#againBtn").addEventListener("click", () => {
      this.closeScreen();
      this.game.restart();
    });
    this.screenLayer.querySelector("#menuEndBtn").addEventListener("click", () => this.showTitle());
  }

  /* ------------------------------------------------------------------ */
  /* frame                                                               */
  /* ------------------------------------------------------------------ */

  /** Called every frame from main. Cheap, and allocation-free in the steady state. */
  update() {
    this._expire();
    this._tickProgress();
    const game = this.game;
    if (!game.plants) return;
    const sun = game.sun;
    for (const p of this.packets.values()) {
      const left = game.plants.cooldownLeft(p.def.id);
      const cooling = left > 0;
      if (p.cooling !== cooling) {
        p.cooling = cooling;
        p.el.classList.toggle("cooling", cooling);
      }
      if (cooling) {
        const pct = Math.min(100, Math.max(0, (left / p.def.recharge) * 100));
        if (Math.abs(pct - p.cdPct) > 0.4) {
          p.cdPct = pct;
          p.cd.style.height = `${pct.toFixed(1)}%`;
        }
      } else if (p.cdPct !== 0) {
        p.cdPct = 0;
        p.cd.style.height = "0%";
      }
      const poor = sun < p.def.cost;
      if (p.poor !== poor) {
        p.poor = poor;
        p.el.classList.toggle("poor", poor);
      }
      const blocked = cooling || poor;
      if (p.blocked !== blocked) {
        p.blocked = blocked;
        p.el.classList.toggle("blocked", blocked);
      }
    }
  }
}

export default Hud;
