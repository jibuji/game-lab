#!/usr/bin/env node
/**
 * One-off generator for slice 7: mechanically ports the AUDIO regions of
 * recon/original/bundle.pretty.js into src/audio/generated — the music
 * instrument helpers (Qi/zl/en/... Lo), the 139-recipe table (FS/GS/XS/zS/YS
 * + VS loudness map + r1 registry), the four music track classes with their
 * chord/melody tables (aT/oT/I1, dT/tc/hT/uT, xT/yT, bT/_T, Ky), and the
 * announcer/TTS support tables (MT/kT/TT + DT's key maps ET/AT/RT/CT/LT/Zy).
 * Run: node tools/gen-audio.mjs
 *
 * Same rules as tools/gen-hud.mjs: generated files carry `// @ts-nocheck`
 * (minified-origin code; behavior parity matters more than types there) and
 * keep bundle identifiers verbatim so the text stays diffable. The engine the
 * generated code binds to is hand-written typed glue: src/audio/kit.ts (RS),
 * patch.ts (At/It/L1), music.ts (fm/cm/iT/eT/nT/sT), mixer.ts (Ny), and
 * director.ts (DT).
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const GAME = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const bundle = fs.readFileSync(path.join(GAME, "recon/original/bundle.pretty.js"), "utf8").replace(/\r\n/g, "\n").split("\n");

const DATA = "../../data";

// Engine names the generated code binds to (hand-written typed modules).
const engineAliases = {
  At: { from: "../patch" },
  It: { from: "../patch" },
  Ur: { from: "../patch" },
  fm: { from: "../music" },
  cm: { from: "../music" },
  iT: { from: "../music" },
  eT: { from: "../music" },
  nT: { from: "../music" },
  sT: { from: "../music" },
};

const regions = [
  {
    out: "src/audio/generated/instruments.ts",
    ownerTag: "./instruments",
    parts: [[315, 859]],
    note: "music instrument helpers: horn Qi/zl + bell en + arp Q6 + pad Nl + bass A0 + flute J6 + strum wy + shimmer $3 + kick My + boom Ym + snare Sl/MS + hat kS + ride SS + tick TS + roll rm + swell tM + timp Lo (bundle 315-859)",
    aliases: {},
  },
  {
    out: "src/audio/generated/recipes.ts",
    ownerTag: "./recipes",
    parts: [[1155, 3608], [4359, 7988], [7990, 7992]],
    note: "recipe table: ratio banks i1..pl + announce melody renderer IS/DS/yi + stingers zS + hero attacks FS (2062-3608) + casts GS + loudness map VS + note consts + fx/status/system XS + ui recipes YS + merged registry r1 + KS lookup (bundle 1155-3608, 4359-7987, 7990-7992)",
    aliases: {
      ...engineAliases,
      Se: { from: DATA, as: "heroes", re: /\bSe\b/ },
      yn: { from: DATA, as: "jungleConfig", re: /\byn\b/ },
    },
    // Hillclimb H4: proven unreachable (tools/used-keys.mjs) — no .ui() call
    // site and no data-sf-snd attribute emits them; dead in the upstream
    // bundle itself (RB lists them but nothing assigns them).
    deadKeys: ["ui_countdown"],
  },
  {
    out: "src/audio/generated/musicTracks.ts",
    ownerTag: "./musicTracks",
    parts: [[8279, 8881]],
    note: "music tracks: menu chord/melody tables aT/oT/rT/I1 + track lT + battle tables Fy..dT/tc/hT/uT + perc grids $y..mT + track gT + victory xT/yT/vT + defeat bT/_T/wT + director Ky (bundle 8279-8881)",
    aliases: { ...engineAliases },
  },
  {
    out: "src/audio/generated/announcer.ts",
    ownerTag: "./announcer",
    parts: [[8882, 9061]],
    note: "announcer: TTS texts MT + voice prefs kT + voice picker ST + speech TT + director key maps ET/AT/RT/CT/LT + monster voice idx hu/ag + announce priorities Zy + kill sets eM/IT + cone test PT (bundle 8882-9061)",
    aliases: {},
  },
];

// Mask string, template and regex literal contents with spaces (newlines
// preserved), leaving interpolation expressions raw. Same scanner as gen-hud.
function maskCode(src) {
  const n = src.length;
  const out = src.split("");
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== "\n") out[k] = " "; };
  const isRegexStart = (prevCh) => /[({[,;=:!&|?%^+~*>-]/.test(prevCh);
  const skipString = (i, q) => {
    i++;
    while (i < n) {
      const d = src[i];
      if (d === "\\") { i += 2; continue; }
      i++;
      if (d === q) break;
    }
    return i;
  };
  const skipRegex = (i) => {
    i++;
    let inClass = false;
    while (i < n) {
      const d = src[i];
      if (d === "\\") { i += 2; continue; }
      if (d === "\n") break;
      if (d === "/") { i++; break; }
      if (d === "[") inClass = true;
      else if (d === "]") inClass = false;
      i++;
    }
    return i;
  };
  const prevBefore = (from, to) => {
    let seen = 0;
    for (let k = to - 1; k >= from && seen < 200; k--, seen++) {
      const c = src[k];
      if (c === " " || c === "\t" || c === "\r") continue;
      return c;
    }
    return "";
  };
  const scanTpl = (start) => {
    let j = start;
    for (;;) {
      if (j >= n) return j;
      const d = src[j];
      if (d === "\\") { j += 2; continue; }
      if (d === "$" && src[j + 1] === "{") {
        blank(start, j);
        j += 2;
        let bd = 1;
        const exprStart = j;
        while (j < n && bd > 0) {
          const e = src[j];
          if (e === "\\") { j += 2; continue; }
          if (e === "'" || e === '"') { const e2 = skipString(j, e); blank(j + 1, Math.max(j + 1, e2 - 1)); j = e2; continue; }
          if (e === "`") { j = scanTpl(j + 1); continue; }
          if (e === "/" && src[j + 1] === "/") { const k2 = src.indexOf("\n", j); const e3 = k2 < 0 ? n : k2; blank(j, e3); j = e3; continue; }
          if (e === "/" && isRegexStart(prevBefore(exprStart, j))) { const e3 = skipRegex(j); blank(j + 1, Math.max(j + 1, e3 - 1)); j = e3; continue; }
          if (e === "{") bd++;
          else if (e === "}") { bd--; if (bd === 0) break; }
          j++;
        }
        j++;
        start = j;
        continue;
      }
      j++;
      if (d === "`") { blank(start, j - 1); return j; }
    }
  };
  let i = 0;
  let prev = "";
  while (i < n) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") { const j = src.indexOf("\n", i); const e = j < 0 ? n : j; blank(i, e); i = e; continue; }
    if (c === "/" && src[i + 1] === "*") { const j = src.indexOf("*/", i + 2); const e = j < 0 ? n : j + 2; blank(i, e); i = e; continue; }
    if (c === "'" || c === '"') { const e = skipString(i, c); blank(i + 1, Math.max(i + 1, e - 1)); i = e; prev = '"'; continue; }
    if (c === "`") {
      const after = scanTpl(i + 1);
      blank(i, Math.min(i + 1, n));
      i = after;
      prev = "}";
      continue;
    }
    if (c === "/" && isRegexStart(prev)) { const e = skipRegex(i); blank(i + 1, Math.max(i + 1, e - 1)); i = e; prev = ")"; continue; }
    if (c !== " " && c !== "\t" && c !== "\r") prev = c;
    i++;
  }
  return out.join("");
}

// Top-level declarations of a region body (same rules as gen-hud).
function topLevelNames(body) {
  const blank = maskCode(body);
  const lines = blank.split("\n");
  const names = new Set();
  const depthAt = new Array(lines.length);
  let depth = 0;
  for (let i = 0; i < lines.length; i++) {
    depthAt[i] = depth;
    for (const c of lines[i]) {
      if (c === "(" || c === "[" || c === "{") depth++;
      else if (c === ")" || c === "]" || c === "}") depth--;
    }
  }
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/);
    if (m && depthAt[i] === 0) { names.add(m[1]); continue; }
    if (depthAt[i] === 0) {
      const c = lines[i].match(/^ {4}([A-Za-z_$][\w$]*)\s*=/);
      if (c && i > 0 && lines[i - 1].trimEnd().endsWith(",")) names.add(c[1]);
    }
  }
  return [...names];
}

// Remove `key: <entry>,` object-literal entries for audited-dead keys. Entry
// end = same-depth comma, or the closer of the containing literal when last.
function stripDeadKeys(body, keys) {
  for (const key of keys) {
    const pat = new RegExp(`\\n(\\s*)${key.replace(/\$/g, "\\$")}\\s*:`);
    let m;
    while ((m = pat.exec(body))) {
      const lineStart = m.index;
      const afterColon = lineStart + m[0].length;
      const scan = maskCode(body);
      let depth = 0, i = afterColon;
      for (; i < scan.length; i++) {
        const c = scan[i];
        if (c === "{" || c === "[" || c === "(") depth++;
        else if (c === "}" || c === "]" || c === ")") {
          if (depth === 0) break;
          depth--;
        } else if (c === "," && depth === 0) { i++; break; }
      }
      let end = i;
      while (end > afterColon && /\s/.test(body[end - 1])) end--;
      body = body.slice(0, lineStart) + body.slice(end);
    }
  }
  return body;
}

const KEYWORDS = new Set(["of", "in", "do", "if", "as"]);

function wordHits(body, name) {
  if (KEYWORDS.has(name)) return false;
  // `.` joins the left-deny set: a hit after `.` is a member access (n.fm),
  // never a reference to the module-scope name.
  const pat = `(?<![\\w$.\\-])${name.replace(/\$/g, "\\$")}(?![\\w$-])`;
  return new RegExp(pat).test(body);
}

// Pre-pass: top-level declarations per region -> dynamic owner map.
const dynamicOwners = new Map();
for (const region of regions) {
  const body = region.parts.map(([a, b]) => bundle.slice(a - 1, b).join("\n")).join("\n");
  for (const name of topLevelNames(body)) {
    const prev = dynamicOwners.get(name);
    if (prev && prev !== region.ownerTag) console.warn(`duplicate top-level ${name}: ${prev} vs ${region.ownerTag}`);
    dynamicOwners.set(name, region.ownerTag);
  }
}

for (const region of regions) {
  // Join parts, closing any const-chain each part cut mid-declaration (a part
  // that stops at a `},` chain continuation gets a terminating `;`).
  let body = region.parts
    .map(([a, b]) => bundle.slice(a - 1, b).join("\n").replace(/,\s*$/, ";\n"))
    .join("\n");
  if (region.deadKeys) body = stripDeadKeys(body, region.deadKeys);
  const scanBody = maskCode(body);

  const definedIn = new Set();
  for (const m of body.matchAll(/(?:^|\n)(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g))
    definedIn.add(m[1]);
  for (const m of body.matchAll(/(?:^|\n)\s+([A-Za-z_$][\w$]*)\s*=/g)) definedIn.add(m[1]);

  const groups = new Map();
  const add = (from, localName, importedName) => {
    if (definedIn.has(localName)) return;
    if (!groups.has(from)) groups.set(from, new Map());
    groups.get(from).set(localName, importedName);
  };
  for (const [name, spec] of Object.entries(region.aliases ?? {})) {
    const hit = spec.re ? spec.re.test(body) : wordHits(scanBody, name);
    if (hit) add(spec.from, name, spec.as ?? name);
  }
  for (const [name, owner] of dynamicOwners) {
    if (owner === region.ownerTag) continue;
    if (wordHits(scanBody, name) && !definedIn.has(name)) add(owner, name, name);
  }

  const importLines = [];
  for (const [from, names] of groups) {
    const list = [...names.entries()].map(([local, imp]) => (local === imp ? imp : `${imp} as ${local}`));
    importLines.push(`import { ${list.sort().join(", ")} } from "${from}";`);
  }

  const exports = [...dynamicOwners.entries()]
    .filter(([, owner]) => owner === region.ownerTag)
    .map(([n]) => `export { ${n} };`)
    .join("\n");

  const header = `// GENERATED FILE — mechanical port of ${region.note}.
// Source: recon/original/bundle.pretty.js parts ${region.parts.map(([a, b]) => `${a}-${b}`).join(", ")}
// (regenerate with: node tools/gen-audio.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
${importLines.join("\n")}
${exports ? `\n${exports}\n` : ""}
`;

  fs.mkdirSync(path.dirname(path.join(GAME, region.out)), { recursive: true });
  fs.writeFileSync(path.join(GAME, region.out), header + body + "\n");
  console.log(
    `${region.out}: ${region.parts.reduce((s, [a, b]) => s + b - a + 1, 0)} lines, defs: ${[...dynamicOwners.entries()].filter(([, o]) => o === region.ownerTag).length}, imports: ${[...groups.entries()]
      .map(([f, n]) => `${f}(${n.size})`)
      .join(", ")}`,
  );
}
