// Shared-layer i18n bridge — the layering partner of local/src/i18n/index.js.
//
// WHY THIS FILE EXISTS
//   scripts/game.js is loaded two ways: as an ES module by local/src/main.js,
//   and as a STRING PATH ("scripts/game.js") by templates/player.js for the
//   world engine's scripted-behavior loader. A string-path load has no bundler,
//   so NOTHING under scripts/ may import upward into local/src — including the
//   dictionaries, which live in local/src/i18n/locales/ per the site-wide
//   convention (zombie-attack / cargo-deck).
//
//   So the host injects them instead: local/src/i18n/index.js calls
//   bridgeI18n() once at boot with both dictionaries and its locale getter.
//   From then on every scripts/ module reads strings through tr(), which is
//   the same contract as the standard t(): {name} placeholders, missing keys
//   return the key loudly and land in missingKeys.
//
//   If the host never calls bridgeI18n (a bare scripted-behavior host), tr()
//   degrades to returning the key — visible immediately, never a crash.
//
// langOf() survives as a legacy shim: game.js used it to translate pop texts
// from state.lang. Pop texts are now resolved at spawn through tr(), so
// langOf only answers "which language is this run's mirror in" for callers
// that still hold a state object.

/** Local names for the switch button's aria label. Data, not translations. */
export const NATIVE = { zh: "中文", en: "English" };

/** Every key that could not be resolved this session. Surfaced by tools/i18n-check via the console, and asserted empty by the boot check. */
export const missingKeys = new Set();

let DICTS = null; // { zh: {...}, en: {...} }
let GET = null; // () => "zh" | "en"

/** Called once by local/src/i18n/index.js at boot. */
export function bridgeI18n(dicts, getLang) {
  DICTS = dicts;
  GET = getLang;
}

/** The active locale code. Falls back to "zh" until the host bridges. */
export function curLang() {
  const c = GET ? GET() : "zh";
  return c === "en" ? "en" : "zh";
}

/** Fill {name} slots. A missing param leaves its placeholder in place — a gap you can see beats a silently wrong sentence. */
export function interpolate(s, params) {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : m));
}

/** The standard translation lookup for the shared layer. Missing key => the key itself, loudly. */
export function tr(key, params) {
  const dict = (DICTS && DICTS[curLang()]) || (DICTS && DICTS.en) || null;
  const s = dict ? dict[key] : undefined;
  if (s === undefined) {
    missingKeys.add(key);
    return interpolate(key, params); // the key usually IS legible prose for a developer
  }
  return interpolate(s, params);
}

/** Does the active dictionary define this key? For fallback chains (level names). */
export function has(key) {
  const dict = (DICTS && DICTS[curLang()]) || null;
  return !!(dict && dict[key] !== undefined);
}

/** Legacy shim: the language a run's state mirror is in, else the live locale. */
export function langOf(state) {
  return state?.lang === "zh" || state?.lang === "en" ? state.lang : curLang();
}
