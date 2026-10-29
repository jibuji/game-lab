/**
 * LOCALISATION — one entry point, two locales, no fetch.
 *
 * Pattern copied from zombie-attack (the site-wide standard), with two
 * cargo-deck differences:
 *   · the storage key is "gl.locale" — game-lab-wide, so the last language a
 *     player picked in ANY game on the site is honoured here too;
 *   · the only domain helper is tWeapon(): weapon display names live in the
 *     dictionaries while WEAPONS[x].name stays a stable id that game logic,
 *     savefiles and the check tool can rely on. Locale is presentation and
 *     must not become an identifier that changes under a running match.
 *
 * HOW THE LOCALE IS CHOSEN, in order:
 *   1. localStorage["gl.locale"]   — an explicit choice, sticky forever.
 *   2. navigator.languages          — the browser's ordered preference list.
 *   3. navigator.language           — single-tag fallback for older engines.
 *   4. "en"                         — anything we do not ship.
 *
 * Any `zh*` tag maps to Simplified Chinese, including zh-Hant / zh-TW / zh-HK:
 * "if it is Chinese, default to Chinese". A half-translated Traditional UI is
 * worse than a correct Simplified one; one-line change if Traditional is ever
 * wanted properly.
 *
 * WHY THE DICTIONARIES ARE STATIC IMPORTS, NOT A FETCH
 *   A fetch at boot means the title screen waits on the network and a missing
 *   file is a blank game instead of an English one. Both locales ship in the
 *   bundle, so switching is synchronous — which is what makes live switching
 *   (HUD rebuild, canvas re-bake) possible at all.
 *
 * MISSING KEYS ARE A BUG, NOT A BLANK SPACE
 *   An unknown key returns the key itself, loudly, and lands in `missingKeys`.
 *   tools/i18n-check.mjs fails on a non-empty set, so a gap in the dictionary
 *   fails a build instead of shipping into the middle of a fight.
 */

import { WEAPONS } from '../weapons.js';
import en from './locales/en.js';
import zh from './locales/zh.js';

const STORAGE_KEY = 'gl.locale';

/**
 * `match(tag)` answers "is this browser tag a speaker of this locale?".
 * Written as data rather than a branch per locale so a third locale is one
 * entry here plus one file in ./locales.
 */
export const LOCALES = {
  en: {
    code: 'en',
    dict: en,
    match: () => true, // the catch-all: anything we do not ship reads English
  },
  zh: {
    code: 'zh',
    dict: zh,
    match: (tag) => tag === 'zh' || tag.startsWith('zh-') || tag.startsWith('zh_'),
  },
};

export const LOCALE_CODES = Object.keys(LOCALES);
const FALLBACK = 'en';

let current = FALLBACK;
const listeners = new Set();

/** Every key that could not be resolved this session. Asserted empty by tests. */
export const missingKeys = new Set();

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
  const nav = typeof navigator !== 'undefined' ? navigator : null;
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
  return out.filter((s) => typeof s === 'string' && s.length > 0).map((s) => s.toLowerCase());
}

/**
 * Which locale the ENVIRONMENT wants, ignoring any stored choice.
 *
 * Ordering subtlety: "en" is the catch-all and must be consulted LAST within a
 * tag — but a non-matching first tag still wins over a matching later tag,
 * because the first tag IS the user's primary preference. Walk tags in order;
 * for each, try the locales we actually ship; if none match, that is English.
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

/** The stored choice, else what the browser asks for, else English. */
export function resolveInitialLocale() {
  return readStored() ?? detectLocale();
}

/* ------------------------------------------------------------------ */
/* translation                                                         */
/* ------------------------------------------------------------------ */

/**
 * Resolve `key` in the active locale. Placeholders are `{name}`.
 *
 * An argument with no matching placeholder is left as-is rather than dropped —
 * a mistyped argument is a bug, and a silently discarded one is how it stays
 * a bug.
 */
export function t(key, params) {
  const dict = LOCALES[current]?.dict ?? en;
  let s = dict[key];
  if (s === undefined) {
    if (current !== FALLBACK) {
      const fb = en[key];
      if (fb !== undefined) {
        missingKeys.add(key); // English is a real fallback — but log the gap
        return interpolate(fb, params);
      }
    }
    missingKeys.add(key);
    return key;
  }
  return interpolate(s, params);
}

function interpolate(s, params) {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) =>
    Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : m,
  );
}

/* ------------------------------------------------------------------ */
/* locale state                                                        */
/* ------------------------------------------------------------------ */

export function getLocale() {
  return current;
}

export function getDict() {
  return LOCALES[current]?.dict ?? en;
}

/**
 * Switch language and tell everyone.
 *
 * Returns true when the locale actually changed. Listeners rebuild what they
 * own: the HUD re-renders its DOM, textures.js re-bakes the sign atlas and
 * crate stencils, game.js redraws teammate name tags — all canvas-baked text
 * that cannot follow a variable.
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
      console.error('[i18n] locale listener threw', err);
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
 * line-breaking rules; title and description are the only user-visible bits
 * that live in static index.html.
 */
export function applyDocumentLang() {
  if (typeof document === 'undefined') return;
  const dict = getDict();
  const html = document.documentElement;
  if (html) {
    html.lang = dict['meta.lang'] ?? current;
    html.dataset.locale = current;
  }
  if (dict['meta.title']) document.title = dict['meta.title'];
  const desc = document.querySelector('meta[name="description"]');
  if (desc && dict['meta.desc']) desc.setAttribute('content', dict['meta.desc']);
}

/**
 * Init once, at module load, BEFORE the HUD builds its shell.
 *
 * The ordering matters: hud.js computes its menu markup at module scope, so if
 * the locale were resolved later the first paint would be one language and
 * then jump. main.js imports this module before game.js, which guarantees the
 * order without a bootstrap dance.
 */
export function initLocale(override) {
  current = LOCALES[override] ? override : resolveInitialLocale();
  applyDocumentLang();
  return current;
}

/* ------------------------------------------------------------------ */
/* domain helper                                                       */
/* ------------------------------------------------------------------ */

/**
 * Weapon display name. WEAPONS[x].name stays a stable id (see header), so the
 * UI resolves through the `weapon.<id>` key and only falls back to the config
 * string — a weapon missing from the dictionary still shows its config name
 * instead of a raw key in the middle of a firefight.
 */
export function tWeapon(id) {
  const key = `weapon.${id}`;
  const dict = getDict();
  if (dict[key] !== undefined) return t(key);
  if (en[key] !== undefined) {
    missingKeys.add(key);
    return en[key];
  }
  return WEAPONS[id]?.name ?? String(id ?? '');
}

/* Initialised on import so any module can just call t(). */
initLocale();
