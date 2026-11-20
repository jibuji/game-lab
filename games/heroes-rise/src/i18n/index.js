/**
 * LOCALISATION — zh source of truth, en overlay, one runtime.
 *
 * WHY THIS ONE LOOKS DIFFERENT FROM zombie-attack's
 *   zombie-attack is hand-written JS whose strings are English literals, so its
 *   t() rewires every literal through a key. This game is a behavioral port:
 *   its UI lives in large generated @ts-nocheck modules extracted verbatim from
 *   the original 星陨战纪 bundle, and those modules write zh literals
 *   everywhere — in innerHTML templates, in text nodes built with helper z(),
 *   in SVG markup, in aria attributes. Rewiring them all through t() keys would
 *   be a huge, fragile diff against generated code whose whole value is being
 *   diffable against the bundle.
 *
 *   So the translation is an OVERLAY instead: zh stays the source of truth,
 *   and one pass walks the mounted DOM and swaps text zh -> en from a
 *   dictionary. The dictionary has two layers:
 *
 *     1. EXACT — full node text maps to its translation ("开始对战" ->
 *        "Start match"). This is how generated code usually renders: one
 *        helper call, one text node.
 *     2. TEMPLATE — strings that rendered as a single text node but carry
 *        interpolated values ("冷却 3.2 秒", "我方樊哙"). Their zh entries
 *        contain {1}..{9} slots; the runtime compiles them to anchored regexes,
 *        captures the spans, translates each capture (exact map, one nesting
 *        level — hero names, lane names, seconds), and interpolates. That is
 *        what makes `敌方${z0(heroId)}` come out as "Enemy Fan Kuai · Tank"
 *        rather than half-zh soup.
 *
 *   Canvas-baked text cannot be walked; the only canvas-baked UI string is the
 *   level-up floater in src/view/overlayGen.ts, which goes through tr()
 *   instead (see that one-line edit). The minimap labels are SVG/DOM text
 *   nodes, so the normal pass covers them. CSS `content` strings cannot be
 *   walked either; the one that exists (对手难度 · ) is swapped by an
 *   injected CSS rule below.
 *
 * LOCALE RESOLUTION — shared site-wide (hub + every game), canonical order:
 *   1. localStorage["gl.locale"] — an explicit choice beats detection.
 *   2. navigator.languages — first tag that matches a shipped locale; any
 *      zh* tag maps to Simplified Chinese.
 *   3. "en" — the catch-all.
 *
 * MISSING KEYS ARE A BUG, NOT A BLANK SPACE — t() of an unknown key returns
 * the key and records it; tools/i18n-check.mjs proves the dictionary covers
 * every zh literal the generated UI can show, so an untranslated screen fails
 * the build instead of shipping.
 */

import enChrome from "./locales/en.js";
import zhChrome from "./locales/zh.js";
import { COPY_EN, COPY_ZH } from "./generated-copy.js";

/* Shared site-wide (hub + every game), so one click follows the player. */
const STORAGE_KEY = "gl.locale";

const CHROME_ZH = { ...zhChrome, ...COPY_ZH };
const CHROME_EN = { ...enChrome, ...COPY_EN };

/* ------------------------------------------------------------------ */
/* locale state                                                        */
/* ------------------------------------------------------------------ */

let current = "en";
const listeners = new Set();

function readStored() {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "zh" || v === "en" ? v : null;
  } catch {
    return null;
  }
}

function writeStored(code) {
  try {
    window.localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* private mode: the choice still works for this session */
  }
}

export function detectLocale(tags = null) {
  const list = tags ?? (typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : []);
  for (const tag of list) {
    if (!tag) continue;
    return /^zh([-_]|$)/i.test(String(tag).toLowerCase()) ? "zh" : "en";
  }
  return "en";
}

export function resolveInitialLocale() {
  return readStored() ?? detectLocale();
}

export function getLocale() {
  return current;
}

/** Resolve `key` in the active locale. Placeholders are {name}. */
export function t(key, params) {
  let s = current === "zh" ? CHROME_ZH[key] : CHROME_EN[key];
  if (s === undefined) {
    s = CHROME_EN[key] ?? CHROME_ZH[key] ?? key;
  }
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  return s;
}

/**
 * Localize a zh string for non-DOM surfaces (canvas-baked sprites). Accepts
 * the zh template with {1}..{9} slots plus the substitutions, or a plain zh
 * string with no slots. Unknown strings pass through untouched — a miss here
 * is visible in a capture, and tools/i18n-check.mjs guards the templates.
 */
export function tr(zh, ...subs) {
  if (current !== "en") {
    return zh.replace(/\{(\d+)\}/g, (m, i) => String(subs[Number(i) - 1] ?? m));
  }
  const enTemplate = templateEn.get(zh.trim());
  if (enTemplate === undefined) {
    const exact = exactZh2En.get(zh.trim());
    return exact ?? zh.replace(/\{(\d+)\}/g, (m, i) => String(subs[Number(i) - 1] ?? m));
  }
  let i = 0;
  return enTemplate.replace(/\{(\d+)\}/g, () => String(subs[i++] ?? ""));
}

export function onLocaleChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setLocale(code, { persist = true } = {}) {
  if ((code !== "zh" && code !== "en") || code === current) return false;
  current = code;
  if (persist) writeStored(code);
  applyDocumentLang();
  applyCssOverrides();
  translateDocument();
  updateChips();
  for (const fn of [...listeners]) {
    try {
      fn(code);
    } catch (err) {
      console.error("[i18n] locale listener threw", err);
    }
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* the overlay: zh <-> en pair maps                                    */
/* ------------------------------------------------------------------ */

/** zh -> en for full-node text. */
const exactZh2En = new Map();
/** en -> zh for restoring when the player switches back. */
const exactEn2Zh = new Map();
/** zh template -> en template. */
const templateEn = new Map();
/** compiled patterns, longest zh first so "已有{1} · 稍后升级" wins over "已有{1}". */
let patternsZh = [];
let patternsEn = [];

function buildMaps() {
  exactZh2En.clear();
  exactEn2Zh.clear();
  templateEn.clear();
  const tplZh = [];
  for (const key of Object.keys(CHROME_ZH)) {
    const zh = CHROME_ZH[key];
    const enV = CHROME_EN[key];
    if (enV === undefined) continue;
    if (/\{[^{}]+\}/.test(zh) || /\{[^{}]+\}/.test(enV)) {
      tplZh.push([zh, enV]);
      templateEn.set(zh.trim(), enV);
      continue;
    }
    // Lookups always see the trimmed node body (walkText/walkAttrs), so the
    // maps must be keyed trimmed or a value with edge whitespace is a dead key.
    const zhT = zh.trim(), enT = enV.trim();
    if (!exactZh2En.has(zhT)) exactZh2En.set(zhT, enV);
    if (!exactEn2Zh.has(enT)) exactEn2Zh.set(enT, zh);
  }
  // Slots are named captures: {1}..{9} and the skill-desc names
  // ({damage}, {adRatio%}, …) compile alike; captures are labelled by the
  // zh slot names so en slots resolve by name, not by position.
  const slotNames = (tpl) => [...tpl.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]);
  const compile = (tpl) => {
    // mask {name} slots so the escape pass cannot touch their braces
    const masked = tpl.replace(/\{([^{}]+)\}/g, "\u0000$1\u0000");
    const esc = masked.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("^" + esc.replace(/\u0000([^\u0000]+)\u0000/g, "([\\s\\S]*?)") + "$");
  };
  patternsZh = tplZh
    .filter(([zh]) => /\{[^{}]+\}/.test(zh))
    .map(([zh, enV]) => ({ re: compile(zh.trim()), slots: slotNames(zh), en: enV, zh }))
    .sort((a, b) => b.zh.length - a.zh.length);
  patternsEn = tplZh
    .filter(([zh, enV]) => /\{[^{}]+\}/.test(enV))
    .map(([zh, enV]) => ({ re: compile(enV.trim()), slots: slotNames(enV), zh, en: enV }))
    .sort((a, b) => b.en.length - a.en.length);
}

const CJK = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]/;

/** Try to translate one trimmed string recursively (captures inside). Depth 2
 *  lets compound captures resolve (我方+上路+一塔 in one label). */
function xlate(text, depth = 0) {
  const exact = exactZh2En.get(text);
  if (exact !== undefined) return exact;
  if (depth >= 2) return null;
  for (const p of patternsZh) {
    const m = text.match(p.re);
    if (!m) continue;
    const subs = {};
    m.slice(1).forEach((cap, i) => {
      subs[p.slots[i]] = xlate(cap.trim(), depth + 1) ?? cap;
    });
    return p.en.replace(/\{([^{}]+)\}/g, (tok, name) => subs[name] ?? tok);
  }
  return null;
}

/** Reverse: en -> zh (for switching back). Depth 2 mirrors xlate. */
function xlateBack(text, depth = 0) {
  const exact = exactEn2Zh.get(text);
  if (exact !== undefined) return exact;
  if (depth >= 2) return null;
  for (const p of patternsEn) {
    const m = text.match(p.re);
    if (!m) continue;
    const subs = {};
    m.slice(1).forEach((cap, i) => {
      subs[p.slots[i]] = xlateBack(cap.trim(), depth + 1) ?? cap;
    });
    return p.zh.replace(/\{([^{}]+)\}/g, (tok, name) => subs[name] ?? tok);
  }
  return null;
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "CODE", "PRE", "TEXTAREA", "NOSCRIPT"]);
const zhTextByNode = new WeakMap();

function walkText(root, dir) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentNode;
      if (!parent || SKIP_TAGS.has(parent.nodeName)) return NodeFilter.FILTER_REJECT;
      // our own chip must never be walked
      if (parent.closest?.(".sf-lang-chip")) return NodeFilter.FILTER_REJECT;
      const text = node.nodeValue ?? "";
      return CJK.test(text) || (dir === "zh" && /[A-Za-z]/.test(text))
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT;
    },
  });
  const targets = [];
  while (walker.nextNode()) targets.push(walker.currentNode);
  for (const node of targets) {
    const original = node.nodeValue;
    if (dir === "zh") {
      const zh = zhTextByNode.get(node);
      if (zh !== undefined && zh !== original) node.nodeValue = zh;
      continue;
    }
    const lead = original.match(/^\s*/)[0];
    const trail = original.match(/\s*$/)[0];
    const body = original.slice(lead.length, original.length - trail.length);
    if (!body) continue;
    const swap = xlate(body);
    if (swap !== null && swap !== body) {
      const targetLead = swap.match(/^\s*/)[0];
      const targetTrail = swap.match(/\s*$/)[0];
      zhTextByNode.set(node, original);
      node.nodeValue = (targetLead || lead) + swap.trim() + (targetTrail || trail);
    }
  }
}

function walkAttrs(root, dir) {
  const x = dir === "en" ? xlate : xlateBack;
  for (const el of root.querySelectorAll("[aria-label],[title]")) {
    for (const attr of ["aria-label", "title"]) {
      const v = el.getAttribute(attr);
      if (!v) continue;
      const body = v.trim();
      if (!body) continue;
      const swap = x(body);
      if (swap !== null && swap !== body) el.setAttribute(attr, v.replace(body, swap));
    }
  }
}

function translateIn(root, dir) {
  if (!root || root.nodeType !== 1) return;
  walkText(root, dir);
  walkAttrs(root, dir);
}

function translateDocument() {
  translateIn(document.body, current === "en" ? "en" : "zh");
}

/* ------------------------------------------------------------------ */
/* document chrome: lang, title, meta description                      */
/* ------------------------------------------------------------------ */

export function applyDocumentLang() {
  const html = document.documentElement;
  html.lang = current === "zh" ? "zh-CN" : "en";
  html.dataset.locale = current;
  document.title = current === "zh" ? CHROME_ZH["meta.title"] : CHROME_EN["meta.title"];
  const meta = document.querySelector('meta[name="description"]');
  if (meta) {
    const desc = current === "zh" ? CHROME_ZH["meta.desc"] : CHROME_EN["meta.desc"];
    meta.setAttribute("content", desc);
  }
}

/* The one CSS `content` string in the UI (hero-select difficulty caption).
 * Text walking cannot reach pseudo-elements; swap it with a rule instead. */
const CSS_ID = "sf-i18n-css";
function applyCssOverrides() {
  let style = document.getElementById(CSS_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = CSS_ID;
    document.head.appendChild(style);
  }
  const chipCss = `
.sf-lang-chip { display: inline-flex; align-items: center; gap: 6u; flex: none; padding: 0 4u; align-self: center;
  min-height: max(32px, 34u); border-radius: 99px; background: rgba(150, 178, 235, 0.1);
  box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.4); }
.sf-lang-chip button { border: 0; background: none; cursor: pointer; padding: 0 10u; height: 100%;
  font: inherit; font-size: var(--sf-fs-sm, 13px); font-weight: 700; letter-spacing: 0.06em;
  color: var(--sf-c-text-2, #9db4d8); border-radius: 99px; }
.sf-lang-chip button[aria-pressed="true"] { color: #2b1a04; background: var(--sf-grad-gold, linear-gradient(180deg,#fff4d6,#e0b160)); }
.sf-lang-chip .sf-lang-chip__sep { color: var(--sf-c-text-4, #5a6a8c); }
`;
  const diff = current === "en" ? `html[data-locale="en"] .sf-select__diff-desc::before { content: "Opponent difficulty · "; }` : "";
  style.textContent = chipCss + diff;
}

/* ------------------------------------------------------------------ */
/* the 中 / EN chip in the settings panel footer                        */
/* ------------------------------------------------------------------ */

function makeChip() {
  const chip = document.createElement("div");
  chip.className = "sf-lang-chip";
  chip.setAttribute("role", "group");
  chip.setAttribute("aria-label", "语言 / Language");
  const zh = document.createElement("button");
  zh.type = "button";
  zh.dataset.l = "zh";
  zh.textContent = "中";
  const sep = document.createElement("span");
  sep.className = "sf-lang-chip__sep";
  sep.textContent = "/";
  const enB = document.createElement("button");
  enB.type = "button";
  enB.dataset.l = "en";
  enB.textContent = "EN";
  for (const b of [zh, enB]) {
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      setLocale(b.dataset.l);
    });
  }
  chip.append(zh, sep, enB);
  updateChip(chip);
  return chip;
}

function updateChip(chip) {
  for (const b of chip.querySelectorAll("button[data-l]")) {
    b.setAttribute("aria-pressed", b.dataset.l === current ? "true" : "false");
    b.title = "语言 / Language";
  }
}

function updateChips() {
  for (const chip of document.querySelectorAll(".sf-lang-chip")) updateChip(chip);
}

/* The settings footer is built by the generated ny()/wH() panel each time a
 * settings dialog opens (menu settings, match pause). Rather than editing
 * generated code, the observer below injects the chip whenever a fresh
 * .sf-settings__foot mounts. */
function injectChips(root) {
  for (const foot of root.querySelectorAll(".sf-settings__foot")) {
    if (foot.querySelector(".sf-lang-chip")) continue;
    foot.prepend(makeChip());
  }
}

/* ------------------------------------------------------------------ */
/* live DOM: MutationObserver over the whole app                       */
/* ------------------------------------------------------------------ */

let scheduled = false;
function schedulePass() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    translateDocument();
    injectChips(document.body);
  });
}

const observer = new MutationObserver((mutations) => {
  for (const m of mutations) {
    if (m.type === "childList") {
      for (const node of m.addedNodes) {
        if (node.nodeType === 1 && (CJK.test(node.textContent ?? "") || node.querySelector?.(".sf-settings__foot"))) {
          schedulePass();
          return;
        }
        if (node.nodeType === 3 && CJK.test(node.nodeValue ?? "")) {
          schedulePass();
          return;
        }
      }
    } else if (m.type === "characterData" && CJK.test(m.target.nodeValue ?? "")) {
      schedulePass();
      return;
    }
  }
});

/* ------------------------------------------------------------------ */
/* init — runs at import, before the app builds its first screen       */
/* ------------------------------------------------------------------ */

export function initLocale(override) {
  current = override === "zh" || override === "en" ? override : resolveInitialLocale();
  buildMaps();
  applyDocumentLang();
  applyCssOverrides();
  return current;
}

export function installDomI18n() {
  buildMaps();
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  translateDocument();
  injectChips(document.body);
}

initLocale();
