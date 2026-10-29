/**
 * LOCALISATION — one entry point, two locales, no fetch.
 *
 * Pattern copied from zombie-attack (the site-wide standard), with the same
 * game-lab-wide storage key "gl.locale": the last language a player picked in
 * ANY game on the site is honoured here too.
 *
 * LIVE SWITCHING
 *   The game bakes text into two kinds of places: DOM (menu, HUD panels) and
 *   canvas textures (racer name tags, trackside billboards, start-gate
 *   banners — see textures.js liveTexture). setLocale() broadcasts
 *   onLocaleChange; main.js re-applies the static DOM and re-renders the menu,
 *   textures.js repaints its live canvases in place. Nothing reads a string
 *   once at boot and keeps it forever.
 *
 * MISSING KEYS ARE A BUG, NOT A BLANK SPACE
 *   An unknown key returns the key itself, loudly, and lands in `missingKeys`.
 *   tools/i18n-check.mjs fails a build on gaps, so a typo never ships into the
 *   middle of a race.
 */

import en from './locales/en.js';
import zh from './locales/zh.js';

/** Shared site-wide (hub + every game). */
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
    match: (tag) => tag === 'en' || tag.startsWith('en-'),
  },
  zh: {
    code: 'zh',
    dict: zh,
    match: (tag) => tag === 'zh' || tag.startsWith('zh-'),
  },
};

const FALLBACK = 'en';
let current = FALLBACK;
const listeners = new Set();
export const missingKeys = new Set();

function readStored() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v && LOCALES[v] ? v : null;
  } catch {
    return null;
  }
}

function writeStored(code) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* private mode etc. — detection still works next boot */
  }
}

/** localStorage > navigator.languages in order > en. */
function detectLocale() {
  const tags = typeof navigator !== 'undefined' && navigator.languages ? navigator.languages : [];
  for (const raw of tags) {
    const tag = String(raw).toLowerCase();
    for (const loc of Object.values(LOCALES)) {
      if (loc.match(tag)) return loc.code;
    }
  }
  return FALLBACK;
}

function resolveInitialLocale() {
  return readStored() ?? detectLocale();
}

export function getLocale() {
  return current;
}

function getDict() {
  return LOCALES[current].dict;
}

function interpolate(s, params) {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
}

/**
 * Resolve `key` in the active locale. Placeholders are `{name}`.
 * An argument with no matching placeholder stays as-is — a mistyped argument
 * is a bug, and a silently discarded one is how it stays a bug.
 */
export function t(key, params) {
  const dict = getDict();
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

/**
 * Racer display name. AI_NAMES stay stable Chinese ids in ai.js (see the
 * i18n-skip marker there); the UI resolves them through `racer.*` keys, so a
 * name missing from the dictionary still shows its id instead of a raw key.
 */
const RACER_KEYS = {
  '我': 'racer.me',
  '小橘子': 'racer.tangerine',
  '秋名山车神': 'racer.akina',
  '漂移少女': 'racer.driftGirl',
  '氮气小王子': 'racer.nitroPrince',
  '风之子': 'racer.windrider',
  '夜の车神': 'racer.nightKing',
  '闪电旋风': 'racer.cyclone',
  '小飞侠': 'racer.dashKid',
};

export function tRacer(name) {
  const key = RACER_KEYS[String(name ?? '')];
  return key ? t(key) : String(name ?? '');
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
 * Init once, at module load, BEFORE the menu/HUD paint, so the first paint is
 * already in the player's language. Importing this module from main.js (which
 * builds everything else) guarantees the order without a bootstrap dance.
 */
export function initLocale(override) {
  current = override && LOCALES[override] ? override : resolveInitialLocale();
  applyDocumentLang();
  return current;
}

/**
 * Switch language and tell everyone.
 * Returns true when the locale actually changed.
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

/* Initialised on import so any module can just call t(). */
initLocale();
