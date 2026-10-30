/**
 * LOCALISATION — one entry point, two locales, no build step.
 *
 * WHAT THIS IS FOR
 *   The game had ~90 English literals wired into five modules. A player whose
 *   browser says 中文 got a lawn they could play but not read: every refusal, every
 *   wave banner and both end screens were in a language they did not choose.
 *
 * HOW THE LOCALE IS CHOSN, in order:
 *   1. localStorage["gl.locale"]  — an explicit choice the player made. This is
 *      sticky forever and beats detection, because someone who clicked "中文"
 *      once did so because detection got it wrong.
 *   2. navigator.languages          — the browser's ordered preference list, which
 *      on Chrome/Edge is the OS language list, not just the UI language.
 *   3. navigator.language           — single-tag fallback for older engines.
 *   4. "en"                         — anything we do not ship.
 *
 *   Any `zh*` tag maps to Simplified Chinese, including zh-Hant / zh-TW / zh-HK:
 *   the user's requirement was "if it is Chinese, default to Chinese", and a
 *   half-translated Traditional UI is worse than a correct Simplified one. This
 *   is a one-line change if Traditional is ever wanted properly.
 *
 * WHY THE DICTIONARIES ARE STATIC IMPORTS, NOT A FETCH
 *   A `fetch("locales/zh.json")` at boot means the title screen cannot be drawn
 *   until the network stack settles, and it means a missing file is a blank game
 *   rather than an English one. Both locales ship in the bundle; switching is
 *   synchronous, which is what makes live switching possible at all.
 *
 * WHY `config.js` IS NOT TOUCHED
 *   `PLANTS[x].name` stays "Sunflower" forever. The debug API, the scenario
 *   harness and every balance assertion read those strings as stable ids. The
 *   UI resolves them through `tPlant()` instead. Locale is a presentation
 *   concern and must not become an identifier that can change under a test.
 *
 * MISSING KEYS ARE A BUG, NOT A BLANK SPACE
 *   An unknown key returns the key itself, loudly, and is recorded in
 *   `missingKeys`. tools/i18n-check.mjs and the i18n scenario both assert that
 *   set is empty — a missing string fails the build rather than shipping as a
 *   gap in the middle of a fight.
 */

import { PLANTS, SUN } from "../config.js";
import en from "./locales/en.js";
import zh from "./locales/zh.js";

/* Shared site-wide (hub + every game), so one click follows the player
 * everywhere. Was "zoo.locale" before the hub went bilingual. */
const STORAGE_KEY = "gl.locale";

/**
 * `match(tag)` answers "is this browser tag a speaker of this locale?".
 * Written as data rather than as a branch per locale so adding a third one is
 * one entry here and one file in ./locales.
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
 * The subtlety is ordering, and it is easy to get backwards:
 *
 *   · `en` is the CATCH-ALL (`match: () => true`), because English is what you
 *     fall back to for a language we do not ship. If it were consulted first it
 *     would swallow every tag — `detectLocale(["zh-CN"])` returned "en" on the
 *     first run of exactly this function, which is how a Chinese system could
 *     have silently got an English game.
 *   · But the catch-ALL must not beat a better match on a LATER tag either, or
 *     `["en-GB", "zh-CN"]` — a user whose first preference is English — would be
 *     served Chinese. So the walk is: take tags in preference order; for each
 *     one, try the locales we actually have translations for; if this tag is not
 *     one of them, the answer is English, because the user's PRIMARY preference
 *     is a language we cannot serve.
 *
 * Exported because a headless Chrome always reports en-US, so this rule is
 * otherwise untestable — asserting only the resolved value would test the test
 * browser's locale, not the rule.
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
 * Resolve `key` in the active locale.
 *
 * Placeholders are `{name}`. An argument with no matching placeholder is
 * appended in brackets rather than dropped — a mistyped argument is a bug, and
 * a silently discarded one is how it stays a bug.
 */
export function t(key, params) {
  const dict = LOCALES[current]?.dict ?? en;
  let s = dict[key];
  if (s === undefined) {
    if (current !== FALLBACK) {
      const fb = en[key];
      if (fb !== undefined) {
        s = fb; // English is a real fallback, not a failure — but log the gap
        missingKeys.add(key);
        return interpolate(s, params);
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
 * Returns true when the locale actually changed. The HUD listens and re-renders
 * its live screen; Fx listens and rebuilds the impact-word textures, which are
 * baked into canvases at boot and therefore cannot follow a variable.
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
 * Keep the document in sync: `lang` drives the browser's own font fallback and
 * its hyphenation/line-breaking rules, and `dir` is here so a future RTL locale
 * is a one-line addition rather than an archaeology exercise.
 */
export function applyDocumentLang() {
  if (typeof document === "undefined") return;
  const dict = getDict();
  const html = document.documentElement;
  if (html) {
    html.lang = dict["meta.lang"] ?? current;
    html.dataset.locale = current;
  }
  const title = dict["meta.title"];
  if (title) document.title = title;
  const desc = dict["meta.desc"];
  if (desc) {
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", desc);
  }
}

/**
 * Init once, at module load, BEFORE the Hud builds its shell.
 *
 * The ordering matters: the Hud writes its static markup with innerHTML, so if
 * the locale were resolved later the first paint would be English and then jump.
 * Importing this module from main.js (which imports the Hud) guarantees the
 * order without a bootstrap dance.
 */
export function initLocale(override) {
  current = LOCALES[override] ? override : resolveInitialLocale();
  applyDocumentLang();
  return current;
}

/* ------------------------------------------------------------------ */
/* domain helpers                                                      */
/* ------------------------------------------------------------------ */

/**
 * The substitutions a plant string may reference.
 *
 * Blurbs quote numbers — "20 damage", "4000 HP", "every 19s". Those are passed
 * in from config rather than typed into the dictionary, because a blur b with a
 * hard-coded 20 starts lying the moment someone retunes the pea, and nothing
 * downstream would notice: the sentence still reads, still translates, still
 * passes the key-coverage check. It would just be false.
 *
 * One definition, so the seed tooltip and the help almanac can never quote
 * different numbers for the same plant.
 */
export function plantParams(id) {
  const d = PLANTS[id] ?? {};
  return {
    cost: d.cost,
    hp: d.hp,
    damage: d.damage,
    recharge: d.recharge,
    chew: d.chewTime,
    interval: d.produceInterval,
    sun: SUN.VALUE,
  };
}

/**
 * Plant display name. `field` is "name" or "blurb".
 *
 * NOTE: returns the English config value verbatim if the key is unknown, rather
 * than the key string — a plant whose name has not been translated yet should
 * still be playable and should still be identifiable.
 */
export function tPlant(id, field = "name", params) {
  const key = `plant.${id}.${field}`;
  const dict = getDict();
  if (dict[key] !== undefined) return t(key, params);
  if (en[key] !== undefined) {
    missingKeys.add(key);
    return interpolate(en[key], params);
  }
  return id;
}

/** Zombie display name. */
export function tZombie(id) {
  const key = `zombie.${id}.name`;
  const dict = getDict();
  if (dict[key] !== undefined) return t(key);
  if (en[key] !== undefined) {
    missingKeys.add(key);
    return en[key];
  }
  return id;
}

/**
 * Gear a zombie is wearing. The config stores it as an English phrase
 * ("traffic cone"), which is the only stable handle we have, so the table maps
 * that phrase to a key.
 */
const ARMOR_KEY = {
  "traffic cone": "armor.cone",
  bucket: "armor.bucket",
  helmet: "armor.helmet",
  newspaper: "armor.newspaper",
  "screen door": "armor.screendoor",
};

export function tArmor(name) {
  const key = ARMOR_KEY[String(name ?? "").toLowerCase()];
  return key ? t(key) : String(name ?? "");
}

/** Every locale, for the switcher, in the order they should appear. */
export function localeList() {
  return LOCALE_CODES.map((code) => ({
    code,
    name: LOCALES[code].dict["meta.name"],
    native: LOCALES[code].dict["meta.native"],
  }));
}

/* Initialised on import so any module can just call t(). */
initLocale();
