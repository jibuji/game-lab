#!/usr/bin/env node
/**
 * One-off generator for slice 6b: mechanically ports the DOM-HUD regions of
 * recon/original/bundle.pretty.js into src/ui/generated (CSS kit, SVG icons,
 * portraits stage, settings panel, and the HUD component builders). Run:
 * node tools/gen-hud.mjs
 *
 * Same rules as tools/gen-art.mjs: generated files carry `// @ts-nocheck`
 * (minified-origin code; behavior parity matters more than types there) and
 * keep bundle identifiers verbatim so the text stays diffable. Hand-written
 * glue lives in src/ui (hud.ts / miniAdapter.ts / coachStub.ts) and src/app
 * (settings.ts). Re-run only when re-basing against a new bundle.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const GAME = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const bundle = fs.readFileSync(path.join(GAME, "recon/original/bundle.pretty.js"), "utf8").split("\n");

// Per-region import aliases: local binding -> {from, as?, re?}. `re` forces
// inclusion by regex instead of the word-scan (used for names that only
// appear inside template-literal interpolations or shadowed positions).
const DATA = "../../data";

const portAliases = {
  // sim data tables (extracted names -> src/data exports)
  Se: { from: DATA, as: "heroes", re: /\bSe\b/ },
  ln: { from: DATA, as: "items", re: /\bln\b/ },
  ea: { from: DATA, as: "summoners", re: /\bea\b/ },
  kr: { from: DATA, as: "HERO_IDS", re: /\bkr\b/ },
  yn: { from: DATA, as: "jungleConfig", re: /\byn\b/ },
  rn: { from: DATA, as: "monsters", re: /\brn\b/ },
};

const threeAliases = {
  // vendored three.js class renames used by the portrait stage (58434-58887)
  wM: { from: "three", as: "Scene" },
  Yi: { from: "three", as: "PerspectiveCamera" },
  DM: { from: "three", as: "DirectionalLight" },
  LM: { from: "three", as: "HemisphereLight" },
  PM: { from: "three", as: "SpotLight" },
  cx: { from: "three", as: "WebGLRenderer" },
  ri: { from: "three", as: "SRGBColorSpace" },
  sM: { from: "three", as: "ACESFilmicToneMapping" },
  P1: { from: "three", as: "PCFSoftShadowMap" },
  Ut: { from: "three", as: "Color" },
  Sn: { from: "three", as: "Mesh" },
};

// Hand-written replacements for components that are NOT in this slice.
// (oG landed for real in slice 6c — generated coachUi.)
const stubAliases = {
  hudMini: { from: "../miniAdapter" },
};

const regions = [
  {
    out: "src/ui/generated/uiKit.ts",
    ownerTag: "./uiKit",
    start: 58896,
    end: 59888,
    note: "DOM kit: storage H8/Wx/$8 + CSS unit helpers Jn/_B/bB + injector Zn + svg url jx + theme wB/MB/kB/Qe/SB/TB + element builders z..za + sound qx + tooltip M0/T2/zi + dialog X8 + theme applier Hf (bundle 58896-59888)",
    exportList: ["O8", "B8", "H8", "Wx", "$8", "Jn", "bB", "_B", "G8", "Zn", "jx", "S2", "wB", "MB", "kB", "Qe", "SB", "TB", "z", "b3", "_e", "ro", "po", "T0", "V8", "W8", "EB", "j8", "AB", "za", "RB", "qx", "CB", "q1", "Sf", "q8", "Xx", "Yx", "X8", "Z8", "w0", "Q8", "M0", "zi", "T2", "Fp", "Hf"],
    aliases: {},
  },
  {
    out: "src/ui/generated/skillText.ts",
    ownerTag: "./skillText",
    start: 4263,
    end: 4310,
    note: "skill text helpers: name builder z0, tag labels Br, max level eh, level allocator lm, per-rank getter Nh, number format Cy, desc templating US (bundle 4263-4310)",
    exportList: ["z0", "Br", "eh", "lm", "Nh", "Cy", "US"],
    aliases: portAliases,
  },
  {
    out: "src/ui/generated/portraits3d.ts",
    ownerTag: "./portraits3d",
    start: 58434,
    end: 58887,
    note: "portraits: preview poses cB + framing Ac/a4 + pose params fB + fallback D8/mB + live preview gB + card composer l4 + offscreen stage N8 + idle queue F8 + cache xB/j1 (bundle 58434-58887)",
    exportList: ["cB", "Ac", "a4", "fB", "v3", "uB", "I8", "P8", "pB", "D8", "mB", "gB", "jd", "j1", "l4", "z8", "N8", "F8", "xB", "c4", "k2"],
    forcedImports: [["../../view/models/creatures", ["of"]]],
    aliases: { ...portAliases, ...threeAliases,
      pt: { from: "../../view/models/rig" },
      Qc: { from: "../../view/shaderKit" },
      Ls: { from: "../../view/models/builder" },
      of: { from: "../../view/models/creatures" },
      qc: { from: "../../view/models/creatures" },
      Vx: { from: "../../view/models/creatures" },
      ux: { from: "../../view/unitgl" },
      sh: { from: "../../view/unitgl" },
      Yt: { from: "../../view/palette" },
    },
  },
  {
    out: "src/ui/generated/icons.ts",
    ownerTag: "./icons",
    start: 60482,
    end: 61663,
    prelude: "const ",
    note: "SVG icon kit: item list helpers IB/Yh + reject copy PB + role/lane icons aH/oH + buff copy FB + item icons tH/Po + summoner icons YB/K1 + skill icon builders Ia + glyph registry Vt/rH + text escape ks + tag chips ty/ck/lk + cast text X1/Y1/OB/UB + portrait element Zh + prewarm pH + skill face cH (bundle 60482-61663)",
        aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/hudData.ts",
    ownerTag: "./hudData",
    start: 61664,
    end: 61987,
    note: "skill-tag CSS mH/Jx/lk/ty/ck + item tooltip CSS gH/fk + input mode detect ey + settings model dk/hk/yH/vH + settings form wH/panel ny + slot/key maps I2/MH/kH/SH (bundle 61664-61987)",
        aliases: { ...portAliases },
  },
  // ── slice 6c: menu surfaces, loading, result, tutorial coach ──────────────
  {
    out: "src/ui/generated/menuBackdrop.ts",
    ownerTag: "./menuBackdrop",
    start: 59889,
    end: 60211,
    note: "menu backdrop: palettes d4 (menu/victory/defeat) + PRNG h4 + ridge noise LB + animated canvas2D backdrop Kx (bundle 59889-60211)",
    exportList: ["d4", "h4", "LB", "Kx"],
    aliases: {},
  },
  {
    out: "src/ui/generated/menuSelect.ts",
    ownerTag: "./menuSelect",
    start: 61988,
    end: 62505,
    prelude: "const ",
    note: "hero select: select CSS TH + range fmt A4 + emphasized text R4 + item tooltip uk + recommended build EH + radar AH + hero select RH (bundle 61988-62505; TH/A4 continue the const chain hudData was cut at)",
    exportList: ["TH", "A4", "R4", "uk", "EH", "AH", "RH"],
    aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/menuHowto.ts",
    ownerTag: "./menuHowto",
    start: 62507,
    end: 62694,
    note: "controls help: settings flag reads Xc/E3 + howto CSS CH + keyboard LH + touch IH + win-fig DH + dialog zH (bundle 62507-62694; u8 map summary is hand-glued from src/data/map.json)",
    exportList: ["Xc", "E3", "CH", "Yn", "Pa", "LH", "IH", "Rd", "C4", "L4", "ol", "rl", "DH", "zH"],
    aliases: {
      ...portAliases,
      va: { from: DATA, as: "economy", re: /\bva\b/ },
      u8: { from: "../howtoMap", re: /\bu8\b/ },
    },
  },
  {
    out: "src/ui/generated/menuTitle.ts",
    ownerTag: "./menuTitle",
    start: 62695,
    end: 62936,
    note: "title screen: star mark NH + logo emblem FH + home CSS UH/OH + title BH + lastChoice pk/P2/HH/I4 + menu host $H (bundle 62695-62936)",
    exportList: ["NH", "FH", "UH", "OH", "BH", "pk", "P2", "HH", "I4", "$H"],
    aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/menuLoading.ts",
    ownerTag: "./menuLoading",
    start: 62949,
    end: 63090,
    note: "loading screen: CSS jH + team card qH + loading XH (bundle 62949-63090)",
    exportList: ["jH", "qH", "XH"],
    aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/menuResult.ts",
    ownerTag: "./menuResult",
    start: 63091,
    end: 63380,
    note: "result screen: score scale P4/mk/YH + scoring KH + CSS ZH + cells D4/ll + result QH (bundle 63091-63380)",
    exportList: ["P4", "mk", "YH", "KH", "ZH", "D4", "ll", "QH"],
    aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/coachArrow.ts",
    ownerTag: "./coachArrow",
    start: 65226,
    end: 65373,
    note: "guide arrow B$ (world pin + screen-edge marker) + objective hint state H$ (bundle 65226-65373)",
    exportList: ["B$", "H$"],
    aliases: {},
  },
  {
    out: "src/ui/generated/hintEngine.ts",
    ownerTag: "./hintEngine",
    start: 65374,
    end: 65901,
    note: "objective hint engine: thresholds wk + dist Wi/Id + lane helpers qd/G$/$4/Q1/G4/j$/q$/Rc/Mk/L3/Yp + hint selector X$ + switcher sy/V4/W4/Y$/K$ (bundle 65374-65901)",
    exportList: ["G2", "$$", "wk", "Wi", "Id", "Pd", "qd", "Xd", "G$", "$4", "V$", "W$", "Q1", "G4", "j$", "q$", "Rc", "Mk", "L3", "Yp", "X$", "sy", "V4", "W4", "Y$", "K$"],
    aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/coachLogic.ts",
    ownerTag: "./coachLogic",
    start: 65902,
    end: 66454,
    note: "tutorial coach logic: lessons I3 + steps V2 + lesson idx j4 + thresholds ai + key/bold markup kk/Z$ + dist hr + buff probe Q$ + q4 state machine (bundle 65902-66454)",
    exportList: ["I3", "V2", "j4", "ai", "kk", "Z$", "hr", "Q$", "q4"],
    aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/coachUi.ts",
    ownerTag: "./coachUi",
    start: 66455,
    end: 66800,
    note: "tutorial coach UI: card CSS Sk + card view J$ + highlight targets tG + glow eG + objective CSS nG + pill sG + coach CSS iG + oG component (bundle 66455-66800)",
    exportList: ["Sk", "J$", "tG", "eG", "nG", "sG", "iG", "X4", "aG", "oG"],
    aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/tips.ts",
    ownerTag: "./tips",
    start: 62937,
    end: 62948,
    note: "rotating gameplay tips pool GH + control hints VH + loading mixer WH (bundle 62937-62948)",
    exportList: ["GH", "VH", "WH"],
    aliases: {},
  },
  {
    out: "src/ui/generated/hudA.ts",
    ownerTag: "./hudA",
    start: 63381,
    end: 65224,
    note: "bound setters D2/Ef/vo/Vn/br/is/uo + clock gk + portrait cache JH + face helpers Dl/Na/Rl + overlays CSS t$ + death e$ + toasts i$ + channel a$ + fps o$ + tips l$ + ripple z2 + skills CSS f$ + skill buttons p$ + aim solver Cd/m$/U4/C3/bk/g$/x$ + input CSS y$ + pointer helpers T$/E$ + input A$ + banner CSS R$ + banner D$ + hud base CSS z$/N$ + garrow CSS F$ (bundle 63381-65224)",
        aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/hudB.ts",
    ownerTag: "./hudB",
    start: 66801,
    end: 66938,
    note: "kill feed fG + minimap CSS dG/hG + camp marker tables W2/Y4/uG/j2/pG (bundle 66801-66938)",
        aliases: { ...portAliases },
  },
  {
    out: "src/ui/generated/hudC.ts",
    ownerTag: "./hudC",
    start: 67295,
    end: 69212,
    note: "shop helpers Dm/$f/Gf/zm/Tk/Yd/gG/q2/xG/Ek/Ak/M1/Rk/X2/yG + shop CSS vG + scoreboard bG + shop K4/_G/AG + status CSS RG/IG + topbar CSS PG/DG + hud index NG + root FG (bundle 67295-69212)",
        aliases: { ...portAliases, ...stubAliases },
    replace: [[/\bmG\(l\)/g, "hudMini(l)"]],
  },
];

// Mask string, template and regex literal contents with spaces (newlines
// preserved), leaving interpolation expressions raw. One scanner serves both
// identifier word-hits and bracket-depth scans; a dedicated regex mode is
// required because icon code uses regexes like /"/g whose quotes otherwise
// derail the naive string blanker.
function maskCode(src) {
  const n = src.length;
  const out = src.split("");
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== "\n") out[k] = " "; };
  const isRegexStart = (prevCh) => /[({[,;=:!&|?%^+~*-]/.test(prevCh);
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
    // backward scan capped — a mis-balanced interpolation could otherwise
    // make this quadratic over the whole region
    let seen = 0;
    for (let k = to - 1; k >= from && seen < 200; k--, seen++) {
      const c = src[k];
      if (c === " " || c === "\t" || c === "\r") continue;
      return c;
    }
    return "";
  };
  const scanTpl = (start) => {
    // inside a template literal: blank content until the closing backtick,
    // keeping ${...} expressions raw (processed with the same rules)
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
        // keep scanning THIS template after the interpolation; returning
        // here would leak the rest of the template back into code mode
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

// Top-level declarations of a region body: column-0 const/let/var/function/
// class plus const-chain continuations (4-space `name =` lines while the
// enclosing statement is still open, e.g. `const wB = Jn(...),
//     MB = ...;`).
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

const KEYWORDS = new Set(["of", "in", "do", "if", "as"]);

function wordHits(body, name) {
  if (KEYWORDS.has(name)) return false;
  const pat = `(?<![\\w$-])${name.replace(/\$/g, "\\$")}(?![\\w$-])`;
  return new RegExp(pat).test(body);
}

// Pre-pass: top-level declarations per region -> dynamic owner map (so a
// name like the shop tab table u4 can't be missed by a hand-curated list).
const dynamicOwners = new Map();
for (const region of regions) {
  const raw = bundle.slice(region.start - 1, region.end).join("\n");
  const body = region.prelude ? region.prelude + raw : raw;
  for (const name of topLevelNames(body)) {
    const prev = dynamicOwners.get(name);
    if (prev && prev !== region.ownerTag) console.warn(`duplicate top-level ${name}: ${prev} vs ${region.ownerTag}`);
    dynamicOwners.set(name, region.ownerTag);
  }
}

for (const region of regions) {
  const raw = bundle.slice(region.start - 1, region.end).join("\n");
  let body = region.prelude ? region.prelude + raw : raw;
  // A region may cut a const-chain before its last item (hudData ends at
  // `SH = [...],` because the chain continues into the menu CSS); close it.
  body = body.replace(/,\s*$/, ";\n");
  for (const [pat, rep] of region.replace ?? []) body = body.replace(pat, rep);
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
  for (const [name, spec] of Object.entries(stubAliases)) {
    if (wordHits(scanBody, name) && !definedIn.has(name)) add(spec.from, name, name);
  }
  // keyword-named bundle identifiers ("of", "in", ...) can't go through the
  // word-hit scan; force them in like gen-art does.
  for (const [from, names] of region.forcedImports ?? []) {
    if (!groups.has(from)) groups.set(from, new Map());
    const g = groups.get(from);
    for (const nmFull of names) {
      const parts = nmFull.split(" as ");
      g.set(parts[1] ?? parts[0], parts[0]);
      definedIn.delete(parts[1] ?? parts[0]);
    }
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
// Source: recon/original/bundle.pretty.js lines ${region.start}-${region.end}
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
${importLines.join("\n")}
${exports ? `\n${exports}\n` : ""}
`;

  fs.mkdirSync(path.dirname(path.join(GAME, region.out)), { recursive: true });
  fs.writeFileSync(path.join(GAME, region.out), header + body + "\n");
  console.log(
    `${region.out}: ${region.end - region.start + 1} lines, defs: ${[...dynamicOwners.entries()].filter(([, o]) => o === region.ownerTag).length}, imports: ${[...groups.entries()]
      .map(([f, n]) => `${f}(${n.size})`)
      .join(", ")}`,
  );
}
