/**
 * LOCALISATION — the host-side authority, following the game-lab standard
 * (zombie-attack, cargo-deck), adapted to bounce-hero's two-layer layout.
 *
 * HOW THE LOCALE IS CHOSEN, in order:
 *   1. localStorage["gl.locale"]  — an explicit choice, sticky forever, and the
 *      SAME key every game on the site reads: one click follows the player.
 *   2. the legacy pick             — "bh-local-player".lang, the pre-i18n home
 *      of this game's language switch, so a player who chose English before
 *      this module existed is not silently flipped back to detection.
 *   3. navigator.languages         — the browser's ordered preference list;
 *      any zh* tag maps to Simplified Chinese ("if it is Chinese, default to
 *      Chinese"; a half-translated Traditional UI is worse than a correct
 *      Simplified one — one-line change if Traditional is ever wanted).
 *   4. "en"                        — anything we do not ship.
 *
 * WHY THE DICTIONARIES ARE STATIC IMPORTS, NOT A FETCH
 *   A fetch at boot would hold the first paint on the network, and a missing
 *   file would be a blank game instead of an English one. Both locales ship in
 *   the bundle; switching is synchronous, which is what makes live switching
 *   (HUD rebuild + fresh pop texts) possible at all.
 *
 * WHY scripts/ CANNOT IMPORT THIS MODULE
 *   scripts/game.js is also loaded as a string path by templates/player.js
 *   (no bundler there), so the shared layer must stay import-free. This module
 *   therefore hands the dictionaries and the locale getter DOWN through
 *   bridgeI18n() (scripts/lib/i18n.js); game.js and ui.js read tr() from there.
 *   Two entry points, one implementation, one set of dictionaries.
 *
 * MISSING KEYS ARE A BUG, NOT A BLANK SPACE
 *   An unknown key returns the key itself, loudly, and lands in missingKeys;
 *   the boot check asserts that set is empty, so a gap fails loudly instead of
 *   shipping into the middle of a fight.
 */

import en from "./locales/en.js";
import zh from "./locales/zh.js";
import { bridgeI18n, curLang, interpolate, missingKeys } from "../../../scripts/lib/i18n.js";

export { missingKeys };

const STORAGE_KEY = "gl.locale";
const LEGACY_KEY = "bh-local-player"; // the pre-i18n store: JSON with a .lang field

/**
 * `match(tag)` answers "is this browser tag a speaker of this locale?".
 * Written as data rather than a branch per locale so a third locale is one
 * entry here plus one file in ./locales.
 */
export const LOCALES = {
  en: {
    code: "en",
    dict: en,
    match: () => true, // the catch-all: anything we do not ship reads English
  },
  zh: {
    code: "zh",
    dict: zh,
    match: (tag) => tag === "zh" || tag.startsWith("zh-") || tag.startsWith("zh_"),
  },
};

export const LOCALE_CODES = Object.keys(LOCALES);
const FALLBACK = "en";

let current = FALLBACK;
const listeners = new Set();

/* ------------------------------------------------------------------ */
/* detection                                                           */
/* ------------------------------------------------------------------ */

/** Read a persisted choice without ever throwing — private mode has no storage. */
function readStored() {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v && LOCALES[v] ? v : null;
  } catch {
    return null;
  }
}

/** One-time respect for the old switch: "bh-local-player".lang. */
function readLegacy() {
  try {
    const row = JSON.parse(window.localStorage.getItem(LEGACY_KEY) || "{}");
    return row && LOCALES[row.lang] ? row.lang : null;
  } catch {
    return null;
  }
}

function writeStored(code) {
  try {
    window.localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* nothing we can do, and the choice still works for this session */
  }
}

/** The ordered list of language tags the environment is asking for. */
function browserTags() {
  const out = [];
  const nav = typeof navigator !== "undefined" ? navigator : null;
  if (!nav) return out;
  if (Array.isArray(nav.languages)) out.push(...nav.languages);
  if (nav.language) out.push(nav.language);
  // Some embedded WebViews only expose the Accept-Language-ish header value.
  try {
    const header = window.navigator?.userLanguage;
    if (header) out.push(header);
  } catch {
    /* not present everywhere */
  }
  return out.filter((t) => typeof t === "string" && t.length > 0).map((t) => t.toLowerCase());
}

/**
 * Which locale the ENVIRONMENT wants, ignoring any stored choice.
 *
 * `en` is the CATCH-ALL, so it is consulted LAST: walk the tags in preference
 * order and take the first one a shipped locale matches. If the user's primary
 * preference is a language we cannot serve, the answer is English.
 */
export function detectLocale(tags = browserTags()) {
  for (const tag of tags) {
    for (const code of LOCALE_CODES) {
      if (code === FALLBACK) continue; // the catch-all is a LAST resort, not a first
      if (LOCALES[code].match(tag)) return code;
    }
    return FALLBACK; // this tag IS the user's preference; we just do not have it
  }
  return FALLBACK;
}

/** The stored choice, else the pre-i18n pick, else what the browser asks for, else English. */
export function resolveInitialLocale() {
  return readStored() ?? readLegacy() ?? detectLocale();
}

/* ------------------------------------------------------------------ */
/* translation                                                         */
/* ------------------------------------------------------------------ */

/**
 * Resolve `key` in the active locale. Placeholders are `{name}`.
 * Thin wrapper over the shared implementation so both layers behave alike.
 */
export function t(key, params) {
  const dict = LOCALES[current]?.dict ?? en;
  const s = dict[key];
  if (s === undefined) {
    missingKeys.add(key);
    return interpolate(key, params);
  }
  return interpolate(s, params);
}

/* ------------------------------------------------------------------ */
/* locale state                                                        */
/* ------------------------------------------------------------------ */

export function getLocale() {
  return current;
}

/**
 * Switch language, persist, sync the document, and tell everyone.
 *
 * Listeners:
 *   · hud.js pushes the choice into the game state ("lang" input), which is
 *     already part of the HUD's re-render signature — so the whole DOM HUD
 *     redraws in the new language on the next tick;
 *   · pop texts need no listener at all: scripts/game.js bakes each transient
 *     pop's SVG at spawn time through tr(), so every pop after the switch is
 *     born in the new language (a pop lives ~1s; nothing is baked at boot).
 */
export function setLocale(code, { persist = true } = {}) {
  if (!LOCALES[code] || code === current) return false;
  current = code;
  if (persist) writeStored(code);
  applyDocumentLang();
  for (const fn of [...listeners]) {
    try {
      fn(code);
    } catch (err) {
      console.error("[i18n] locale listener threw", err);
    }
  }
  return true;
}

/** Subscribe to locale changes. Returns an unsubscribe function. */
export function onLocaleChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Keep the document in sync: `lang` drives the browser's font fallback and
 * line-breaking rules; the title and the HUD region's aria-label follow the
 * dictionary so the tab and screen readers read the chosen language.
 */
export function applyDocumentLang() {
  if (typeof document === "undefined") return;
  const dict = LOCALES[current]?.dict ?? en;
  const html = document.documentElement;
  if (html) {
    html.lang = dict["meta.lang"] ?? current;
    html.dataset.locale = current;
  }
  if (dict["meta.title"]) document.title = dict["meta.title"];
  const host = document.getElementById("hud-host");
  if (host && dict["meta.aria"]) host.setAttribute("aria-label", dict["meta.aria"]);
}

/**
 * The content card at the end of index.html: the zh copy ships in the HTML so
 * a crawler that never runs script still reads the game. This stamps the live
 * locale over those static defaults (the drift-circuit applyStaticText job;
 * it lives here because bounce-hero's HUD mounts elsewhere and the card must
 * be in place before first paint anyway). Keys ride in data-i18n attributes,
 * which tools/i18n-check.mjs collects as references.
 */
function applyStaticCard() {
  if (typeof document === "undefined") return;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
  // the section's aria-label is part of the copy too — swap it with the rest
  document.querySelector(".crawl-card")?.setAttribute("aria-label", t("seo.about"));
}

/**
 * Init once, at module load, BEFORE the HUD mounts. main.js imports this
 * module first, so the first paint is already in the resolved locale.
 */
export function initLocale(override) {
  current = override && LOCALES[override] ? override : resolveInitialLocale();
  // hand the shared layer its dictionaries and the live getter, then keep the
  // doc in sync — before any HUD markup exists.
  bridgeI18n({ en, zh }, () => current);
  applyDocumentLang();
  return current;
}

/** Every locale, for a switcher UI, in display order. */
export function localeList() {
  return LOCALE_CODES.map((code) => ({ code, dict: LOCALES[code].dict }));
}

/** Re-exported so host-side code has one import for "what language is live". */
export { curLang };

/* Initialised on import so any module can just call t(). */
initLocale();
/* The card's static defaults are correct for zh only — stamp the resolved
   locale over them now, and keep following switches for the life of the page. */
applyStaticCard();
onLocaleChange(applyStaticCard);

/* The About button (next to the game-lab chip) opens the card as a fullscreen
   scroll layer; Escape closes it. The Escape listener runs in capture and stops
   propagation while the overlay is open, so the game's own Escape handling
   (pause) never fires behind it; closed, it intercepts nothing. One extra line:
   main.js preventDefaults touchmove at window level, so stop it at the card to
   keep the overlay's default touch scroll alive. */
if (typeof document !== "undefined") {
  const about = document.getElementById("seo-about");
  const card = document.querySelector(".crawl-card");
  if (about && card) {
    const close = () => { card.classList.remove("open"); about.focus(); };
    about.addEventListener("click", () => {
      if (card.classList.contains("open")) { close(); return; }
      card.classList.add("open");
      if (!card.hasAttribute("tabindex")) card.tabIndex = -1;
      card.focus();
    });
    card.addEventListener("touchmove", (e) => e.stopPropagation());
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && card.classList.contains("open")) {
        e.stopPropagation();
        close();
      }
    }, true);
  }
}
