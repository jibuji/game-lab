/**
 * LOCALISATION — one entry point, two locales, no fetch.
 *
 * Pattern copied from zombie-attack (the game-lab standard), with the
 * game-lab-wide storage key "gl.locale": the last language a player picked in
 * ANY game on the site is honoured here too. Both locales ship in the bundle,
 * so switching is synchronous — which is what makes live switching (HUD band
 * repaint, card-face re-bake) possible at all.
 *
 * spirehold's twist: the entire UI is canvas-baked. Nothing here touches the
 * painters — modules that bake text (hud.ts, card.ts) call t()/tc() at paint
 * time, and main.ts listens for locale changes to trigger the repaint.
 *
 * MISSING KEYS ARE A BUG, NOT A BLANK SPACE
 *   `t()` returns the key itself, loudly, and lands in `missingKeys`.
 *   `tc()` additionally accepts the canonical English string from the content
 *   rosters (cards.ts / content.ts stay English-as-data), so a lagging
 *   translation degrades to the real name instead of a raw key mid-fight —
 *   but still lands in `missingKeys`, and tools/i18n-check.mjs fails a build
 *   that has gaps.
 */
import en from './locales/en';
import zh from './locales/zh';

export type Locale = 'en' | 'zh';

type Dict = Record<string, string>;

const STORAGE_KEY = 'gl.locale';

const LOCALES: Record<Locale, { dict: Dict }> = {
  en: { dict: en },
  zh: { dict: zh },
};

let current: Locale = 'en';
const listeners = new Set<(code: Locale) => void>();

/** Keys resolved against a fallback instead of the active dictionary. */
export const missingKeys = new Set<string>();

/* ------------------------------------------------------------------ */
/* initial locale                                                      */
/* ------------------------------------------------------------------ */

function readStored(): Locale | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'en' || v === 'zh' ? v : null;
  } catch {
    return null;
  }
}

function writeStored(code: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // Private-mode storage: switching still works, it just does not persist.
  }
}

/** accept-language-ish: the first zh* tag in the browser's list wins. */
function detectLocale(): Locale {
  if (typeof navigator === 'undefined') return 'en';
  for (const tag of navigator.languages ?? []) {
    if (/^zh([-$]|$)/i.test(tag)) return 'zh';
  }
  return 'en';
}

function resolveInitialLocale(): Locale {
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
export function t(key: string, params?: Record<string, string | number>): string {
  const dict = LOCALES[current].dict;
  const s = dict[key];
  if (s === undefined) {
    if (current !== 'en' && en[key] !== undefined) {
      missingKeys.add(key); // English is a real fallback — but log the gap
      return interpolate(en[key]!, params);
    }
    missingKeys.add(key);
    return key;
  }
  return interpolate(s, params);
}

/**
 * `t()` with a content fallback: resolve `key`, and when it is missing from
 * BOTH dictionaries return `fallback` — the canonical English string the
 * content roster carries. A card whose zh copy lags still shows its real name,
 * never a raw key in the middle of a fight.
 */
export function tc(key: string, fallback: string, params?: Record<string, string | number>): string {
  const dict = LOCALES[current].dict;
  const s = dict[key];
  if (s !== undefined) return interpolate(s, params);
  if (current !== 'en' && en[key] !== undefined) {
    missingKeys.add(key);
    return interpolate(en[key]!, params);
  }
  return fallback;
}

function interpolate(s: string, params?: Record<string, string | number>): string {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) =>
    Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : m,
  );
}

/* ------------------------------------------------------------------ */
/* switching                                                           */
/* ------------------------------------------------------------------ */

export function getLocale(): Locale {
  return current;
}

/**
 * Switch language and tell everyone.
 *
 * Returns true when the locale actually changed. Listeners rebuild what they
 * own: main.ts repaints the HUD band (captions, End Turn, the lang switch
 * itself) and re-bakes every card face — all canvas text that cannot follow
 * a variable.
 */
export function setLocale(code: Locale, { persist = true } = {}): boolean {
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
export function onLocaleChange(fn: (code: Locale) => void): () => boolean {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Keep the document in sync: `lang` drives the browser's own font fallback
 * (which is where every CJK glyph in the canvas stacks comes from), and the
 * title is the one user-visible string that lives in static index.html.
 */
export function applyDocumentLang(): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.lang = current === 'zh' ? 'zh-CN' : 'en';
  html.dataset.locale = current;
  const title = LOCALES[current].dict['meta.title'];
  if (title) document.title = title;
}

/**
 * Init once, at module load, so the first paint is already in the right
 * language and nothing ever renders twice. Any module can just call t().
 */
export function initLocale(override?: Locale): Locale {
  current = override && LOCALES[override] ? override : resolveInitialLocale();
  applyDocumentLang();
  return current;
}

/* Initialised on import. */
initLocale();
