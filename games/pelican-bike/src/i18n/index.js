/**
 * LOCALISATION - one entry point, two locales, no fetch.
 *
 * Pattern shared across game-lab (zombie-attack, cargo-deck). How the locale
 * is chosen, in order:
 *   1. localStorage["gl.locale"] - the player's explicit choice, sticky.
 *   2. navigator.languages       - the browser's ordered preference list.
 *   3. navigator.language        - single-tag fallback for older engines.
 *   4. "en"                      - anything we do not ship.
 *
 * Any zh* tag maps to Simplified Chinese. Both dictionaries ship in the
 * esbuild bundle, so switching is synchronous - that is what makes live
 * switching (DOM re-apply, canvas sign re-bake, GUI rebuild) possible.
 *
 * Missing keys are a bug, not a blank space: an unknown key returns the key
 * itself and lands in `missingKeys`; tools/i18n-check.mjs asserts coverage so
 * a gap fails a check instead of shipping into a screen.
 */

import en from './locales/en.js';
import zh from './locales/zh.js';

const STORAGE_KEY = 'gl.locale';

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

/** Every key that could not be resolved this session. */
export const missingKeys = new Set();

function readStored() {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v && LOCALES[v] ? v : null;
  } catch {
    return null; // private mode has no storage; the choice still works per session
  }
}

function writeStored(code) {
  try {
    window.localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* nothing we can do */
  }
}

function browserTags() {
  const out = [];
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  if (!nav) return out;
  if (Array.isArray(nav.languages)) out.push(...nav.languages);
  if (nav.language) out.push(nav.language);
  try {
    const v = window.navigator?.userLanguage;
    if (v) out.push(v);
  } catch {
    /* not present everywhere */
  }
  return out.filter((s) => typeof s === 'string' && s.length > 0).map((s) => s.toLowerCase());
}

/**
 * Which locale the ENVIRONMENT wants, ignoring any stored choice. The first
 * tag IS the user's primary preference: walk tags in order, prefer a shipped
 * locale, otherwise English. The catch-all must be consulted last within a tag.
 */
export function detectLocale(tags = browserTags()) {
  for (const tag of tags) {
    for (const code of LOCALE_CODES) {
      if (code === FALLBACK) continue;
      if (LOCALES[code].match(tag)) return code;
    }
    return FALLBACK;
  }
  return FALLBACK;
}

/** The stored choice, else what the browser asks for, else English. */
export function resolveInitialLocale() {
  return readStored() ?? detectLocale();
}

/**
 * Resolve `key` in the active locale. Placeholders are `{name}`. An argument
 * with no matching placeholder is left as-is rather than dropped.
 */
export function t(key, params) {
  const dict = LOCALES[current]?.dict ?? en;
  let s = dict[key];
  if (s === undefined) {
    if (current !== FALLBACK) {
      const fb = en[key];
      if (fb !== undefined) {
        missingKeys.add(key); // English is a real fallback - but log the gap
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

export function getLocale() {
  return current;
}

export function getDict() {
  return LOCALES[current]?.dict ?? en;
}

/**
 * Switch language and tell everyone. Returns true when the locale changed.
 * Listeners rebuild what they own: the DOM applier re-writes template text,
 * textures.js re-bakes the road signs, main.js rebuilds the settings panel.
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
 * Keep the document in sync: `lang` drives font fallback and line-breaking;
 * title and description are the only user-visible bits in static index.html.
 * The og:* tags keep their build-time Chinese defaults (crawler view).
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
 * Init once, at module load, before the HUD reads any string. ES module graph
 * order guarantees this runs before main.js's body touches t().
 */
export function initLocale(override) {
  current = LOCALES[override] ? override : resolveInitialLocale();
  applyDocumentLang();
  return current;
}

/* Initialised on import so any module can just call t(). */
initLocale();
