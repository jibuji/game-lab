/**
 * LOCALISATION — one entry point, two locales, no fetch. The zombie-attack
 * site-wide pattern, with one tank-rally difference:
 *
 *   · the only domain helper is tRacer(): the bots' callsigns live in
 *     race.yml (authored data), so the dictionaries carry their display
 *     names and anything the dictionaries do not know — a human player's
 *     own name — falls back to itself. Locale is presentation and must
 *     never become an identifier that changes under a running race.
 *
 * HOW THE LOCALE IS CHOSEN, in order:
 *   1. localStorage["gl.locale"]  — an explicit choice, sticky forever, and
 *     shared across every game on the site.
 *   2. navigator.languages          — the browser's ordered preference list.
 *   3. navigator.language           — single-tag fallback.
 *   4. "en"                         — anything we do not ship.
 *
 *   Any `zh*` tag maps to Simplified Chinese: if it is Chinese, default to
 *   Chinese. Detection reads `window` only, so under Node (vitest, tools)
 *   the locale is always "en" and never the CI machine's own OS language.
 *
 * WHY THE DICTIONARIES ARE STATIC IMPORTS, NOT A FETCH
 *   Both locales ship in the bundle, so switching is synchronous — which is
 *   what makes live switching possible at all. The HUD re-renders every
 *   frame, so a switch takes effect on the next frame; ui.js keys its memo
 *   caches on the locale so nothing stale survives. This game has no
 *   canvas-baked text (HUD and nametags are both HTML), so onLocaleChange is
 *   here for any caller that does cache rendered output.
 *
 * MISSING KEYS ARE A BUG, NOT A BLANK SPACE
 *   An unknown key returns the key itself, loudly, and lands in
 *   `missingKeys`. tools/i18n-check.mjs fails on a non-empty set, so a gap
 *   in the dictionary fails the check instead of shipping half-translated.
 */

import en from "./locales/en.js";
import zh from "./locales/zh.js";

const STORAGE_KEY = "gl.locale";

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

/** Every key that could not be resolved this session. Asserted empty by the check tool. */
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

/** The browser's ordered preference list, oldest engines and non-browsers handled. */
function browserTags() {
  if (typeof window === "undefined" || !window.navigator) return [];
  const nav = window.navigator;
  const out = [...(nav.languages ?? [])];
  if (nav.language) out.push(nav.language);
  // Some embedded WebViews only expose the Accept-Language-ish header value.
  try {
    const header = nav.userLanguage;
    if (header) out.push(header);
  } catch {
    /* not present everywhere */
  }
  return out.filter((x) => typeof x === "string" && x.length > 0).map((x) => x.toLowerCase());
}

/**
 * Which locale the ENVIRONMENT wants, ignoring any stored choice.
 *
 * `en` is the CATCH-ALL (`match: () => true`), so it must be consulted LAST:
 * the first tag the environment names that we actually ship wins, and only
 * when no shipped locale matches does English step in.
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

function resolveInitialLocale() {
  return readStored() ?? detectLocale();
}

/* ------------------------------------------------------------------ */
/* translation                                                         */
/* ------------------------------------------------------------------ */

function getDict() {
  return LOCALES[current]?.dict ?? en;
}

/** The active locale code. Read per render — never captured at module load. */
export function locale() {
  return current;
}

/**
 * Resolve `key` in the active locale. Placeholders are `{name}`.
 *
 * An argument with no matching placeholder is left as-is rather than dropped —
 * a mistyped argument is a bug, and a silently discarded one is how it stays
 * a bug.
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

function interpolate(s, params) {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) =>
    Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : m,
  );
}

/* ------------------------------------------------------------------ */
/* switching                                                           */
/* ------------------------------------------------------------------ */

/**
 * Switch language and tell everyone. Returns true when the locale actually
 * changed. The HUD listens by re-rendering (its memo caches are keyed on the
 * locale), so the very next frame is in the new language.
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
 * Keep the document in sync: `lang` drives the browser's own font fallback
 * and line-breaking rules; `title` is the tab the player is racing in.
 */
export function applyDocumentLang() {
  if (typeof document === "undefined") return;
  const dict = getDict();
  const html = document.documentElement;
  if (html) {
    html.lang = dict["meta.lang"] ?? current;
    html.dataset.locale = current;
  }
  if (dict["meta.title"]) document.title = dict["meta.title"];
}

/* ------------------------------------------------------------------ */
/* authored-data names                                                 */
/* ------------------------------------------------------------------ */

/**
 * A racer's display name. The callsigns come from race.yml, so their
 * translations are dictionary entries keyed on the name stripped to letters;
 * anything the dictionaries do not know (a human player's name, a new bot
 * nobody translated yet) reads as itself — a racer whose name has not been
 * translated should still be identifiable on the road.
 */
export function tRacer(name) {
  const raw = String(name ?? "");
  const key = `racer.${raw.toLowerCase().replace(/[^a-z]/g, "")}.name`;
  const dict = getDict();
  if (dict[key] !== undefined) return dict[key];
  if (en[key] !== undefined) return en[key];
  return raw;
}

/** Every locale, for a switcher that wants to list them. */
export function localeList() {
  return LOCALE_CODES.map((code) => ({
    code,
    name: LOCALES[code].dict["meta.name"],
    native: LOCALES[code].dict["meta.native"],
  }));
}

/** Pick the initial locale (stored choice, else detection) and sync the document. */
export function initLocale(override) {
  current = LOCALES[override] ? override : resolveInitialLocale();
  applyDocumentLang();
  return current;
}

/* Initialised on import so any module can just call t(). */
initLocale();
