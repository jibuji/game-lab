#!/usr/bin/env node
/**
 * i18n COVERAGE CHECK — static, no browser, well under a second.
 *
 * Adapted from games/zombie-attack/tools/i18n-check.mjs to THIS game's shape.
 * The shape is inverted: here zh is the source of truth (the generated UI
 * modules write zh verbatim) and en is an overlay dictionary, so the questions
 * this asks are:
 *
 *   1. do locales/en.js and locales/zh.js define exactly the same key set?
 *   2. is every zh string the generated UI can show covered by the zh side
 *      (chrome dictionary or generated copy)? Scanned: src/ui/** (generated
 *      modules ARE user-visible, so their literals are required here),
 *      src/main.ts, index.html. Comments never count; CSS/HTML markup is
 *      unwrapped down to its text and quoted chunks first, and an inline
 *      script is scanned as source.
 *   3. is any zh value byte-identical to its en value? (a paste-across is a
 *      FAILURE — unless the zh value carries no Chinese at all, which is only
 *      possible for structural templates like "{1} · {2}").
 *   4. do zh and en templates carry the same {1}..{9} slot count?
 *   5. does one zh value map to two different en values anywhere (chrome,
 *      copy, data)? That would make the DOM overlay ambiguous.
 *   6. is generated-copy.js in sync with src/data + tools/copy-en.json?
 *      (Re-derives the keys exactly like tools/gen-i18n.mjs.)
 *
 * DELIBERATELY OUT OF SCOPE
 *   - src/audio/**: the announcer TTS table (MT) is ENGLISH IN THE ORIGINAL —
 *     spoken English by design; the audio recipe labels are engine debug
 *     names, never rendered.
 *   - src/view/**, src/sim/**, src/app/loop.ts: error/console strings and
 *     canvas VFX internals, not UI — except the two user-visible surfaces the
 *     scan does pull from src/view: tr() calls (canvas text) and aria-label /
 *     title attributes.
 *   - "dead key" check: in a key-rewired game (zombie-attack) an unused key is
 *     a leftover; in an overlay dictionary the KEY is just the pair's name —
 *     the VALUE is what the runtime consumes, and Q2 above is the coverage
 *     direction that matters. Reported, not failed.
 *
 * WHAT IT CANNOT DO
 *   Judge translation quality. It proves nothing was MISSED — the half that is
 *   mechanical. A reviewer still reads en.js.
 *
 * Run: node tools/i18n-check.mjs   (wired as `npm run i18n`)
 */

import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const failures = [];
const notes = [];
const fail = (msg) => failures.push(msg);
const zhRe = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]/;
const hasZh = (s) => zhRe.test(s);
const trim = (s) => s.replace(/\s+/g, " ").trim();

/* ------------------------------------------------------------------ */
/* load dictionaries + generated copy                                  */
/* ------------------------------------------------------------------ */

const { COPY_ZH, COPY_EN } = await import(pathToFileURL(join(ROOT, "src/i18n/generated-copy.js")));
const en = (await import(pathToFileURL(join(ROOT, "src/i18n/locales/en.js")))).default;
const zh = (await import(pathToFileURL(join(ROOT, "src/i18n/locales/zh.js")))).default;

const enAll = { ...en, ...COPY_EN };
const zhAll = { ...zh, ...COPY_ZH };

/* ------------------------------------------------------------------ */
/* 1. key parity + emptiness                                           */
/* ------------------------------------------------------------------ */

const enKeys = Object.keys(en).sort();
const zhKeys = Object.keys(zh).sort();
for (const k of enKeys) if (!(k in zh)) fail(`zh: missing key "${k}"`);
for (const k of zhKeys) if (!(k in en)) fail(`en: missing key "${k}" (present only in zh)`);
for (const [name, dict] of [["en", en], ["zh", zh]]) {
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v !== "string" || v.trim() === "") fail(`${name}: "${k}" is empty`);
  }
}
for (const [name, dict] of [["en", COPY_EN], ["zh", COPY_ZH]]) {
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v !== "string" || v.trim() === "") fail(`${name} (copy): "${k}" is empty`);
  }
}

/* ------------------------------------------------------------------ */
/* 2. zh == en is a failure (unless the zh carries no Chinese)          */
/* ------------------------------------------------------------------ */

for (const k of enKeys) {
  if (!(k in zh)) continue;
  if (en[k] === zh[k] && hasZh(zh[k])) {
    fail(`zh: "${k}" is byte-identical to English ("${zh[k]}") — untranslated`);
  }
}

/* ------------------------------------------------------------------ */
/* 3. template slot parity                                             */
/* ------------------------------------------------------------------ */

const slots = (s) => (String(s).match(/\{\d+\}/g) ?? []).length;
for (const k of enKeys) {
  if (!(k in zh)) continue;
  const a = slots(zh[k]);
  const b = slots(en[k]);
  if (a !== b) fail(`template "${k}": zh has ${a} {n} slot(s), en has ${b}`);
}

/* ------------------------------------------------------------------ */
/* 4. one zh value -> two different en values is an overlay ambiguity  */
/* ------------------------------------------------------------------ */

{
  const seen = new Map();
  for (const [src, dict] of [["chrome", zh], ["copy", COPY_ZH]]) {
    for (const [k, v] of Object.entries(dict)) {
      const prev = seen.get(v);
      if (prev !== undefined && enAll[prev.key] !== enAll[k]) {
        fail(`zh value "${v}" maps to two en values: "${prev.src}:${prev.key}" => "${enAll[prev.key]}" and "${src}:${k}" => "${enAll[k]}"`);
      } else if (prev === undefined) {
        seen.set(v, { key: k, src });
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* 5. generated-copy.js is in sync with src/data + tools/copy-en.json   */
/* ------------------------------------------------------------------ */

{
  const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
  const heroes = read("src/data/heroes.json");
  const items = read("src/data/items.json");
  const monsters = read("src/data/monsters.json");
  const summoners = read("src/data/summoners.json");
  const minions = read("src/data/minions.json");
  const copyEn = read("tools/copy-en.json");
  const derived = {};
  for (const [id, h] of Object.entries(heroes)) {
    derived[`hero.${id}.name`] = h.name;
    derived[`hero.${id}.title`] = h.title;
    derived[`hero.${id}.roleName`] = h.roleName;
    if (h.lore) derived[`hero.${id}.lore`] = h.lore;
    if (h.tips) derived[`hero.${id}.tips`] = h.tips;
    if (h.passive?.name) {
      derived[`hero.${id}.passive.name`] = h.passive.name;
      if (h.passive.brief) derived[`hero.${id}.passive.brief`] = h.passive.brief;
      if (h.passive.desc) derived[`hero.${id}.passive.desc`] = h.passive.desc;
    }
    for (const [slot, s] of Object.entries(h.skills ?? {})) {
      derived[`hero.${id}.skills.${slot}.name`] = s.name;
      if (s.brief) derived[`hero.${id}.skills.${slot}.brief`] = s.brief;
      if (s.desc) derived[`hero.${id}.skills.${slot}.desc`] = s.desc;
    }
  }
  for (const [id, it] of Object.entries(items)) {
    if (it.name) derived[`item.${id}.name`] = it.name;
    if (it.brief) derived[`item.${id}.brief`] = it.brief;
    if (it.passive?.name) derived[`item.${id}.passive.name`] = it.passive.name;
    if (it.passive?.desc) derived[`item.${id}.passive.desc`] = it.passive.desc;
  }
  for (const [id, m] of Object.entries(monsters)) {
    if (m.name) derived[`monster.${id}.name`] = m.name;
    if (m.alias) derived[`monster.${id}.alias`] = m.alias;
    if (m.reward) derived[`monster.${id}.reward`] = m.reward;
  }
  for (const [id, s] of Object.entries(summoners)) {
    if (s.name) derived[`summoner.${id}.name`] = s.name;
    if (s.brief) derived[`summoner.${id}.brief`] = s.brief;
    if (s.desc) derived[`summoner.${id}.desc`] = s.desc;
  }
  for (const [id, m] of Object.entries(minions)) {
    if (m.name) derived[`minion.${id}.name`] = m.name;
  }
  let stale = 0;
  for (const [k, v] of Object.entries(derived)) {
    if (COPY_ZH[k] !== v) { fail(`generated-copy.js stale for "${k}" — run node tools/gen-i18n.mjs`); stale++; }
    else if (COPY_EN[k] !== copyEn[k]) { fail(`generated-copy.js en drifted from tools/copy-en.json for "${k}" — rerun the generator`); stale++; }
  }
  const extra = Object.keys(COPY_ZH).filter((k) => !(k in derived));
  if (extra.length) fail(`generated-copy.js has ${extra.length} key(s) no longer derived from src/data: ${extra.join(", ")}`);
}

/* ------------------------------------------------------------------ */
/* 6. scan the user-visible sources                                    */
/* ------------------------------------------------------------------ */

/** Values that count as "covered": trimmed zh side of every dictionary entry.
 *  templateSegments additionally holds every static piece of a template value
 *  ("被动 · " for "被动 · {1}"): a text fragment that is one segment of a
 *  pattern-matched node is covered by that pattern. */
const exactValues = new Set();
const templateValues = new Set();
const templateSegments = new Set();
for (const k of Object.keys(zhAll)) {
  const v = trim(zhAll[k]);
  if (/\{\d+\}/.test(v)) {
    templateValues.add(v);
    for (const seg of v.split(/\{\d+\}/)) {
      const s = trim(seg);
      if (s && hasZh(s)) templateSegments.add(s);
    }
  } else exactValues.add(v);
}

/** A small scanner: comments, strings, template literals, and REGEX literals
 *  (coachLogic marks up coach text with a regex containing backticks — without
 *  regex mode those backticks open a phantom template that swallows the file). */
const REGEX_PREV = new Set("(,=:[!&|?{};+-*%<>~^".split("").filter((c) => c !== "]"));
const REGEX_KEYWORDS = new Set(["return", "typeof", "case", "in", "of", "new", "delete", "void", "do", "else", "yield", "await"]);
function scanFile(src) {
  const strings = []; // { kind: "plain"|"tpl", value }
  let mode = "code";
  let quote = "";
  let buf = "";
  let strBuf = ""; // content of the string literal being read inside an expression
  let lastChar = ""; // last significant code char, for regex-vs-divide
  let lastWord = ""; // last identifier/keyword
  const stack = []; // saved modes for nested templates inside ${ }
  const tplBufStack = []; // outer template bodies interrupted by nested templates
  let exprBraces = 0;
  const n = src.length;
  let i = 0;
  const isRegexStart = () =>
    REGEX_KEYWORDS.has(lastWord) || (lastWord === "" && (lastChar === "" || REGEX_PREV.has(lastChar)));
  const noteCodeChar = (c) => {
    if (/\s/.test(c)) return;
    if (/[A-Za-z0-9_$]/.test(c)) lastWord = lastWord + c;
    else { lastWord = ""; lastChar = c; }
  };
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (mode === "code") {
      if (c === "/" && d === "/") { mode = "line"; i += 2; }
      else if (c === "/" && d === "*") { mode = "block"; i += 2; }
      else if (c === "/" && isRegexStart()) {
        // regex literal: scan to an unescaped / outside [...] classes
        let j = i + 1;
        let inClass = false;
        while (j < n) {
          if (src[j] === "\\") { j += 2; continue; }
          if (src[j] === "[") inClass = true;
          else if (src[j] === "]") inClass = false;
          else if (src[j] === "/" && !inClass) break;
          j++;
        }
        j++; // closing /
        while (j < n && /[a-z]/.test(src[j])) j++; // flags
        i = j;
        lastWord = "";
        lastChar = "/";
      }
      else if (c === '"' || c === "'") { mode = "q"; quote = c; buf = ""; i++; }
      else if (c === "`") { mode = "tpl"; buf = ""; i++; }
      else { noteCodeChar(c); i++; }
    } else if (mode === "line") {
      if (c === "\n") mode = "code";
      i++;
    } else if (mode === "block") {
      if (c === "*" && d === "/") { mode = "code"; i += 2; }
      else i++;
    } else if (mode === "q") {
      if (c === "\\") { buf += unescapePair(src.slice(i, i + 2)); i += 2; }
      else if (c === quote) { strings.push({ kind: "plain", value: buf }); mode = "code"; i++; noteCodeChar("x"); }
      else { buf += c; i++; }
    } else if (mode === "tpl") {
      if (c === "\\") { buf += unescapePair(src.slice(i, i + 2)); i += 2; }
      else if (c === "`") { strings.push({ kind: "tpl", value: buf }); mode = "code"; i++; noteCodeChar("x"); }
      else if (c === "$" && d === "{") { buf += "${"; stack.push("tpl"); mode = "expr"; exprBraces = 0; i += 2; }
      else { buf += c; i++; }
    } else if (mode === "expr") {
      // inside ${ }: quotes and backticks are nested tokens; braces count.
      // Expression text stays in buf RAW (the template body tplParts parses
      // keeps its ${...} verbatim); nested strings are collected in their own
      // strBuf (ternaries like `${r?"我方摧毁":"敌方摧毁"}` render one branch
      // verbatim) and nested templates are emitted so their own static text is
      // checked.
      if (c === '"' || c === "'") { mode = "exprq"; quote = c; strBuf = ""; buf += c; i++; }
      else if (c === "`") { mode = "exprt"; tplBufStack.push(buf); buf = ""; buf += c; i++; }
      else if (c === "{") { exprBraces++; buf += c; i++; }
      else if (c === "}") {
        buf += "}";
        if (exprBraces === 0) { mode = stack.pop() ?? "tpl"; }
        else { exprBraces--; }
        i++;
      }
      else { buf += c; i++; }
    } else if (mode === "exprq") {
      if (c === "\\") { strBuf += unescapePair(src.slice(i, i + 2)); buf += src.slice(i, i + 2); i += 2; }
      else if (c === quote) { strings.push({ kind: "plain", value: strBuf, expr: true }); mode = "expr"; strBuf = ""; buf += c; i++; }
      else { strBuf += c; buf += c; i++; }
    } else if (mode === "exprt") {
      if (c === "\\") { buf += unescapePair(src.slice(i, i + 2)); i += 2; }
      else if (c === "$" && d === "{") { stack.push("exprt"); mode = "expr"; exprBraces = 0; buf += "${"; i += 2; }
      else if (c === "`") {
        // closing a nested template: emit it, then splice it — the nested buf
        // already starts with its opening backtick; add the closing one —
        // back into the outer body it was interrupting
        strings.push({ kind: "tpl", value: buf, expr: true });
        const outer = tplBufStack.pop() ?? "";
        buf = outer + buf + "`";
        mode = "expr";
        i++;
      }
      else { buf += c; i++; }
    } else i++;
  }
  return strings;
}

const stripTags = (s) => s.replace(/<[^>]*>/g, " ");
const stripCssComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ");

const UNESCAPE = { n: "\n", t: "\t", r: "\r" };
const unescapePair = (pair) =>
  pair[1] === '"' || pair[1] === "'" || pair[1] === "`" || pair[1] === "\\"
    ? pair[1]
    : UNESCAPE[pair[1]] ?? pair;

/** Decompose a RAW template body into its static text pieces and {n} slots.
 *  Top-level ${...} becomes one slot — unless the expression embeds a nested
 *  template (`：${a}。` inside the coach skill step), in which case the nested
 *  template's own decomposition is inlined, because that is the text the
 *  expression actually contributes at runtime. */
function tplPartsInner(body) {
  const parts = []; // { t:"text", v } | { t:"slot" }
  let run = "";
  let i = 0;
  const flush = () => { if (run) { parts.push({ t: "text", v: run }); run = ""; } };
  const skipQuoted = (j) => {
    // j at opening quote; returns index after closing quote
    const q = body[j];
    let k = j + 1;
    while (k < body.length) {
      if (body[k] === "\\") { k += 2; continue; }
      if (body[k] === q) return k + 1;
      k++;
    }
    return k;
  };
  const skipTemplate = (j) => {
    // j at opening backtick; returns index after closing backtick
    let k = j + 1;
    let depth = 0;
    while (k < body.length) {
      const c = body[k];
      if (c === "\\") { k += 2; continue; }
      if (c === '"' || c === "'") { k = skipQuoted(k); continue; }
      if (c === "$" && body[k + 1] === "{") { depth++; k += 2; continue; }
      if (c === "}" && depth > 0) { depth--; k++; continue; }
      if (c === "`" && depth === 0) return k + 1;
      k++;
    }
    return k;
  };
  while (i < body.length) {
    if (body[i] === "$" && body[i + 1] === "{") {
      flush();
      let depth = 1;
      let j = i + 2;
      while (j < body.length && depth > 0) {
        const c = body[j];
        if (c === "\\") { j += 2; continue; }
        if (c === '"' || c === "'") { j = skipQuoted(j); continue; }
        if (c === "`") { j = skipTemplate(j); continue; }
        if (c === "{") depth++;
        else if (c === "}") depth--;
        j++;
      }
      const expr = body.slice(i + 2, j - 1).trim();
      // does the expression embed a nested TEMPLATE (raw backtick outside
      // string literals)? Backticks INSIDE quoted strings (`按 \`E\` 施放。`
      // in a "..." literal) are ordinary content, not a template.
      const hasTplBacktick = (() => {
        let q = null;
        for (let k = 0; k < expr.length; k++) {
          const ch = expr[k];
          if (ch === "\\") { k++; continue; }
          if (q) { if (ch === q) q = null; }
          else if (ch === '"' || ch === "'") q = ch;
          else if (ch === "`") return true;
        }
        return false;
      })();
      // opening backtick must not be an ESCAPED one; (?<!\\) keeps it honest
      const nested = [...expr.matchAll(/(?<!\\)`((?:[^`\\]|\\.)*)`/g)];
      const single = expr.match(/^(['"])([^'"]*)\1$/s);
      // `cond ? "A" : ""` renders A whenever the condition holds; inline the
      // non-empty branch as static text (both non-empty stays a slot)
      const ternary = expr.match(/^(.*?)\?\s*(['"])([\s\S]*?)\2\s*:\s*(['"])([\s\S]*?)\4$/);
      if (!hasTplBacktick && single) {
        // a lone string literal renders verbatim — inline it as static text
        parts.push({ t: "text", v: single[2].replace(/\\(.)/g, "$1") });
      } else if (!hasTplBacktick && ternary && ternary[5] === "") {
        parts.push({ t: "text", v: ternary[3].replace(/\\(.)/g, "$1") });
      } else if (!hasTplBacktick && ternary && ternary[3] === "") {
        // renders nothing on this branch
      } else if (hasTplBacktick && nested.length) {
        for (const n of nested) parts.push(...tplPartsInner(n[1]).parts);
      } else parts.push({ t: "slot" });
      i = j;
      continue;
    }
    run += body[i];
    i++;
  }
  flush();
  return { parts };
}

/** Public shape: normalized template with {1}..{k} slots + the static runs. */
function tplParts(body) {
  const { parts } = tplPartsInner(body);
  let n = 0;
  let normalized = "";
  const runs = [];
  for (const p of parts) {
    if (p.t === "slot") { n++; normalized += "{" + n + "}"; }
    else { normalized += p.v; runs.push(p.v); }
  }
  return { normalized: trim(stripTags(stripCssComments(normalized))), runs };
}

/** Quoted chunks inside a string (CSS content strings, aria-label values...). */
function quotedChunks(s) {
  const out = [];
  for (const m of s.matchAll(/(['"])((?:\\.|(?!\1).)*)\1/g)) out.push(m[2]);
  return out;
}

/** Extract the zh fragments a rendered string can show, in the shape the DOM
 *  pass actually sees: one text node per inter-element run and per element
 *  inner text, plus quoted attribute/CSS chunks verbatim.
 *  '<em>F</em> 闪现(朝鼠标) · <em>G</em> 疗伤 · <em>B</em> 回城' yields
 *  " 闪现(朝鼠标) · ", " 疗伤 · ", " " and the em inners — which is exactly
 *  what TreeWalker hands the runtime. */
function fragments(s, out = []) {
  const clean = stripCssComments(s);
  // split at the first balanced element: before | inner | after stay separate
  // fragment streams — the DOM never merges text across an element boundary
  const pair = clean.match(/<([a-zA-Z][^\s/>]*)[^>]*>([\s\S]*?)<\/\1>/);
  if (pair) {
    fragments(clean.slice(0, pair.index), out);
    fragments(pair[2], out);
    fragments(clean.slice(pair.index + pair[0].length), out);
    return out;
  }
  const chunks = quotedChunks(clean);
  if (chunks.length) {
    let rest = clean;
    for (const m of clean.matchAll(/(['"])(?:\\.|(?!\1).)*\1/g)) rest = rest.replace(m[0], " ");
    for (const ch of chunks) out.push(ch);
    out.push(rest);
    return out;
  }
  out.push(clean);
  return out;
}

/** Require one fragment; returns the list of uncovered pieces (empty = ok). */
function uncovered(frag) {
  const t = trim(stripTags(frag));
  if (!t || !hasZh(t)) return [];
  if (exactValues.has(t) || templateValues.has(t) || templateSegments.has(t)) return [];
  if (COMPOSED_RUNS.has(t)) return [];
  // last resort for mashed leftovers: every space-separated piece that reads
  // as Chinese must itself be covered
  const words = t.split(" ").filter((w) => w && hasZh(w));
  if (words.length > 1 && words.every((w) => exactValues.has(w) || templateValues.has(w) || templateSegments.has(w))) return [];
  return [t];
}

function walk(dir, exts, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

/** Templates whose middle section is COMPOSED AT RUNTIME from another
 *  template (e.g. coachLogic builds `：${brief}。` in a variable first, then
 *  interpolates it). Static analysis sees only the pieces listed here; the
 *  runtime forms are covered by the dictionary patterns (t.coachSkillKbm,
 *  t.coachSkillTouch and the *Unlocked variants), and the headless en-smoke
 *  asserts the composed strings actually render translated. */
const COMPOSED_RUNS = new Set([
  "按 `Q` 放一技能",
  "按住能看到范围，松开施放。",
  "轻点一技能",
  "按住拖动可以自己瞄准。",
  "：",
  "。",
]);

const files = [
  ...walk(join(ROOT, "src/ui"), [".ts", ".js"]),
  join(ROOT, "src/main.ts"),
  join(ROOT, "index.html"),
];

/** src/view is out of the general scan (VFX/console internals are not UI),
 *  but two of its surfaces ARE user-visible: strings passed to tr() (canvas
 *  text like the level-up floater) and aria-label/title attributes. Pull just
 *  those literals and check them against the same dictionary sets. */
const viewSurface = []; // [relPath, literal]
for (const file of walk(join(ROOT, "src/view"), [".ts"])) {
  const rel = file.slice(ROOT.length + 1);
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/\btr\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g))
    viewSurface.push([rel, m[2]]);
  for (const m of src.matchAll(/setAttribute\(\s*['"](?:aria-label|title)['"]\s*,\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g))
    viewSurface.push([rel, m[2]]);
}

/** index.html down to the tokens the dictionary must cover: text runs,
 *  attribute values, the quoted strings of a style block, and the literals of
 *  an inline script. Comments never count. */
function htmlTokens(src) {
  const tokens = [];
  const markup = src
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/gi, (block, tag, body) => {
      if (tag.toLowerCase() === "script") tokens.push(...scanFile(body));
      else for (const quoted of quotedChunks(stripCssComments(body))) tokens.push({ kind: "plain", value: quoted });
      return "";
    });
  for (const match of markup.matchAll(/<[^>]+>|[^<]+/g)) {
    const values = match[0].startsWith("<") ? quotedChunks(match[0]) : [match[0]];
    for (const value of values) tokens.push({ kind: "plain", value });
  }
  return tokens;
}

let tplChecked = 0;
let fragmentsChecked = 0;
for (const file of files) {
  const rel = file.slice(ROOT.length + 1);
  const src = readFileSync(file, "utf8");
  for (const tok of rel.endsWith(".html") ? htmlTokens(src) : scanFile(src)) {
    if (tok.kind === "plain") {
      if (!hasZh(tok.value)) continue;
      const frags = fragments(tok.value);
      const bad = frags.flatMap((f) => uncovered(f));
      if (bad.length) {
        for (const t of bad) fail(`${rel}: zh string not in the zh dictionary: ${JSON.stringify(t)}`);
      } else fragmentsChecked++;
      continue;
    }
    // template literal; nested-template tokens were already inlined above —
    // their standalone tokens carry no new requirement
    if (tok.expr) continue;
    const { runs, normalized } = tplParts(tok.value);
    const wholeCovered = hasZh(normalized) && templateValues.has(normalized);
    if (wholeCovered) { tplChecked++; continue; }
    let bad = [];
    let firstRun = "";
    for (const run of runs) {
      if (!hasZh(run)) continue;
      if (!firstRun) firstRun = trim(run).slice(0, 60);
      const frags = fragments(run);
      bad.push(...frags.flatMap((f) => uncovered(f)));
    }
    if (bad.length) {
      for (const t of bad) {
        fail(`${rel}: zh string not in the zh dictionary: ${JSON.stringify(t)} (template near ${JSON.stringify(firstRun)})`);
      }
    } else if (hasZh(normalized)) tplChecked++;
  }
}

for (const [rel, lit] of viewSurface) {
  const t = trim(stripTags(lit));
  if (!t || !hasZh(t)) continue;
  if (exactValues.has(t) || templateValues.has(t) || templateSegments.has(t)) continue;
  fail(`${rel}: view-surface zh string not in the zh dictionary: ${JSON.stringify(t)}`);
}

/* ------------------------------------------------------------------ */
/* report                                                              */
/* ------------------------------------------------------------------ */

const chromeExact = Object.keys(zh).filter((k) => !/\{\d+\}/.test(zh[k])).length;
const chromeTpl = enKeys.length - chromeExact;
if (failures.length) {
  console.log("i18n-check FAIL — " + failures.length + " problem(s)\n");
  for (const f of failures) console.log("  - " + f);
  process.exit(1);
}

console.log("i18n-check PASS — " + enKeys.length + "/" + enKeys.length + " chrome key pairs");
console.log("  chrome dictionary: " + chromeExact + " exact + " + chromeTpl + " template keys");
console.log("  generated copy:    " + Object.keys(COPY_ZH).length + " pairs from src/data (+ tools/copy-en.json)");
console.log("  runtime dictionary total: " + (enKeys.length + Object.keys(COPY_ZH).length) + " keys, "
  + exactValues.size + " exact zh values + " + templateValues.size + " templates");
console.log("  scanned " + files.length + " source files; " + tplChecked + " templates + " + fragmentsChecked + " fragments resolved against the dictionary");
console.log("  src/view surface strings (tr() + aria/title): " + viewSurface.length + " checked");
console.log("  out of scope by design: src/audio (announcer TTS is en in the original), src/sim, src/app (error/console/canvas strings)");
for (const n2 of notes) console.log("  note: " + n2);
