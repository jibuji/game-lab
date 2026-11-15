#!/usr/bin/env node
/**
 * One-off generator for slice 6a2: mechanically ports the art regions of
 * recon/original/bundle.pretty.js into src/view (models / units / fx /
 * overlay / unitgl). Run: node tools/gen-art.mjs
 *
 * The generated files are `// @ts-nocheck` (the source is minified-origin
 * code; behavior parity matters more than types there). Hand-written glue
 * stays fully typed. Re-run only when re-basing against a new bundle.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const GAME = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const bundle = fs
  .readFileSync(path.join(GAME, "recon/original/bundle.pretty.js"), "utf8")
  .split("\n");

// name -> { from: module specifier, as?: imported binding, re?: regex override }
const THREE = "three";
const KIT = "./shaderKit";
const PAL = "./palette";

const aliases = {
  // three.js classes the bundle renames
  Ke: { from: THREE, as: "Matrix4" },
  Ri: { from: THREE, as: "Quaternion" },
  sa: { from: THREE, as: "Euler" },
  dt: { from: THREE, as: "Vector3" },
  Ut: { from: THREE, as: "Color" },
  Ee: { from: THREE, as: "Vector2" },
  kn: { from: THREE, as: "Vector4" },
  On: { from: THREE, as: "BufferAttribute" },
  hm: { from: THREE, as: "Uint16BufferAttribute" },
  um: { from: THREE, as: "Uint32BufferAttribute" },
  Ae: { from: THREE, as: "Float32BufferAttribute" },
  Bn: { from: THREE, as: "BufferGeometry" },
  nx: { from: THREE, as: "ShapeUtils" },
  An: { from: THREE, as: "ShaderMaterial" },
  Sn: { from: THREE, as: "Mesh" },
  Cf: { from: THREE, as: "InstancedBufferGeometry" },
  Qs: { from: THREE, as: "InstancedBufferAttribute" },
  Pi: { from: THREE, as: "DynamicDrawUsage" },
  Fh: { from: THREE, as: "CustomBlending" },
  Cr: { from: THREE, as: "OneFactor" },
  mo: { from: THREE, as: "OneMinusSrcAlphaFactor" },
  pi: { from: THREE, as: "BackSide" },
  Rr: { from: THREE, as: "FrontSide" },
  ph: { from: THREE, as: "GreaterDepth" },
  ti: { from: THREE, as: "NearestFilter" },
  fo: { from: THREE, as: "FloatType" },
  Gs: { from: THREE, as: "RGBAFormat" },
  zr: { from: THREE, as: "DataTexture" },
  mi: { from: THREE, as: "UnsignedByteType" },
  Ji: { from: THREE, as: "Group" },
  No: { from: THREE, as: "InterleavedBufferAttribute" },
  MM: { from: THREE, as: "InterleavedBuffer" },
  rx: { from: THREE, as: "InstancedInterleavedBuffer" },
  uf: { from: THREE, as: "CylinderGeometry" },
  mm: { from: THREE, as: "ConeGeometry" },
  sx: { from: THREE, as: "IcosahedronGeometry" },
  ix: { from: THREE, as: "OctahedronGeometry" },
  Gl: { from: THREE, as: "PlaneGeometry" },
  xm: { from: THREE, as: "SphereGeometry" },
  kM: { from: THREE, as: "InstancedMesh" },
  fi: { from: THREE, as: "DoubleSide" },
  co: { from: THREE, as: "ClampToEdgeWrapping" },
  Ns: { from: THREE, as: "LinearFilter" },
  Fo: { from: THREE, as: "LinearMipmapLinearFilter" },
  Ki: { from: THREE, as: "NoColorSpace" },
  b0: { from: THREE, as: "AddEquation" },
  gm: { from: THREE, as: "PolyhedronGeometry" },
  nn: { from: "../util" },
  un: { from: "../util" },
  ke: { from: "../util", as: "Ke" },
  ui: { from: "../data", as: "vision" },
  // shader kit chunks (only used inside ${...} template interpolations)
  Pf: { from: KIT, re: /\$\{Pf\}/ },
  Nf: { from: KIT, re: /\$\{Nf\}/ },
  Df: { from: KIT, re: /\$\{Df\}/ },
  If: { from: KIT, re: /\$\{If\}/ },
  VM: { from: KIT, re: /\$\{VM\}/ },
  vm: { from: KIT, re: /\$\{vm\}/ },
  Vl: { from: KIT, re: /\$\{Vl\}/ },
  WM: { from: KIT, re: /\$\{WM\}/ },
  zf: { from: KIT, re: /\$\{zf\}/ },
  aa: { from: KIT, re: /\$\{aa\}/ },
  Ff: { from: KIT },
  // palette
  fs: { from: PAL },
  Yt: { from: PAL },
  BM: { from: PAL },
  as: { from: PAL },
  // sim data tables
  Se: { from: "../data", as: "heroes", re: /\bSe\b/ },
  rn: { from: "../data", as: "monsters", re: /\brn\b/ },
  yn: { from: "../data", as: "jungleConfig", re: /\byn\b/ },
};

// name -> local module that exports it (generated siblings)
const localOwners = {
  // rig.ts (45310-46230)
  ch: "./models/rig",
  Wa: "./models/rig",
  sw: "./models/rig",
  bU: "./models/rig",
  y1: "./models/rig",
  Ua: "./models/rig",
  Da: "./models/rig",
  gU: "./models/rig",
  xU: "./models/rig",
  Tm: "./models/rig",
  u2: "./models/rig",
  Fx: "./models/rig",
  Em: "./models/rig",
  _U: "./models/rig",
  Ct: "./models/rig",
  Xe: "./models/rig",
  Gn: "./models/rig",
  Kn: "./models/rig",
  wf: "./models/rig",
  Qo: "./models/rig",
  Di: "./models/rig",
  Am: "./models/rig",
  Gh: "./models/rig",
  he: "./models/rig",
  hi: "./models/rig",
  ma: "./models/rig",
  Fi: "./models/rig",
  ho: "./models/rig",
  Vh: "./models/rig",
  jl: "./models/rig",
  nf: "./models/rig",
  ge: "./models/rig",
  md: "./models/rig",
  A8: "./models/rig",
  zs: "./models/rig",
  ta: "./models/rig",
  G1: "./models/rig",
  P0: "./models/rig",
  S0: "./models/rig",
  Un: "./models/rig",
  Rm: "./models/rig",
  ow: "./models/rig",
  Mf: "./models/rig",
  Wh: "./models/rig",
  jh: "./models/rig",
  Yo: "./models/rig",
  sf: "./models/rig",
  yp: "./models/rig",
  Lh: "./models/rig",
  fh: "./models/rig",
  Ux: "./models/rig",
  Xi: "./models/rig",
  bt: "./models/rig",
  Qn: "./models/rig",
  pt: "./models/rig",
  K: "./models/rig",
  En: "./models/rig",
  wU: "./models/rig",
  lw: "./models/rig",
  cw: "./models/rig",
  vp: "./models/rig",
  p2: "./models/rig",
  // builder.ts (46230-47267)
  Ls: "./models/builder",
  Bl: "./models/builder",
  Zi: "./models/builder",
  Li: "./models/builder",
  Js: "./models/builder",
  MU: "./models/builder",
  qh: "./models/builder",
  Cm: "./models/builder",
  bp: "./models/builder",
  Xh: "./models/builder",
  Ox: "./models/builder",
  Wd: "./models/builder",
  af: "./models/builder",
  Bx: "./models/builder",
  R8: "./models/builder",
  _p: "./models/builder",
  Ko: "./models/builder",
  ne: "./models/builder",
  kU: "./models/builder",
  fw: "./models/builder",
  wp: "./models/builder",
  Co: "./models/builder",
  // creatures.ts (47269-57598)
  SU: "./models/creatures",
  TU: "./models/creatures",
  AU: "./models/creatures",
  CU: "./models/creatures",
  LU: "./models/creatures",
  PU: "./models/creatures",
  FU: "./models/creatures",
  UU: "./models/creatures",
  jU: "./models/creatures",
  $U: "./models/creatures",
  KU: "./models/creatures",
  ZU: "./models/creatures",
  QU: "./models/creatures",
  JU: "./models/creatures",
  lO: "./models/creatures",
  fO: "./models/creatures",
  pO: "./models/creatures",
  yO: "./models/creatures",
  MO: "./models/creatures",
  CO: "./models/creatures",
  Ec: "./models/creatures",
  Xw: "./models/creatures",
  Yw: "./models/creatures",
  of: "./models/creatures",
  Gx: "./models/creatures",
  Zw: "./models/creatures",
  qc: "./models/creatures",
  Vx: "./models/creatures",
  DO: "./models/creatures",
  zO: "./models/creatures",
  NO: "./models/creatures",
  FO: "./models/creatures",
  UO: "./models/creatures",
  Qw: "./models/creatures",
  Md: "./models/creatures",
  IO: "./models/creatures",
  PO: "./models/creatures",
  // unitgl.ts (26784-27455)
  sh: "./unitgl",
  ux: "./unitgl",
  kL: "./unitgl",
  SL: "./unitgl",
  TL: "./unitgl",
  EL: "./unitgl",
  AL: "./unitgl",
  RL: "./unitgl",
  // fxkit.ts (29406-36401)
  l8: "./fx/fxkit",
  cz: "./fx/fxkit",
  Lt: "./fx/fxkit",
  ws: "./fx/fxkit",
  W: "./fx/fxkit",
  Jr: "./fx/fxkit",
  // overlayGen.ts (36402-37303)
  Nz: "./overlayGen",
};

const regions = [
  {
    out: "src/view/unitgl.ts",
    ownerTag: "./unitgl",
    exclude: ["fw", "of"],
    exportList: ["sh", "ux", "kL", "TL", "SL", "AL", "EL", "RL"],
    replace: [[/\.\.\.N0\.clone\(ee\.fog\)/g, "...UniformsUtils.clone(UniformsLib.fog)"]],
    forcedImports: [["three", ["UniformsUtils", "UniformsLib"]]],
    start: 26784,
    end: 27455,
    note: "unit skinned material + GPU batcher ux (bundle 26784-27455)",
    extraFrom: ["./shaderKit", "./palette"],
    extraNames: [],
  },
  {
    out: "src/view/models/rig.ts",
    ownerTag: "./models/rig",
    exclude: ["wp", "ws", "of"],
    start: 45311,
    end: 46229,
    note: "skeleton Wa / pose sw / solver bU / humanoid Gh / anim helpers (bundle 45311-46229)",
    prelude: "const ch = Math.PI / 180;\n",
    exportList: Object.entries(localOwners)
      .filter(([, m]) => m === "./models/rig")
      .map(([n]) => n),
  },
  {
    out: "src/view/models/builder.ts",
    ownerTag: "./models/builder",
    importFrom: { "./models/rig": "./rig" },
    exclude: ["of"],
    start: 46230,
    end: 47267,
    note: "procedural mesh builder Ls + face/hair/cloth helpers (bundle 46230-47267)",
    exportList: Object.entries(localOwners)
      .filter(([, m]) => m === "./models/builder")
      .map(([n]) => n),
  },
  {
    out: "src/view/models/creatures.ts",
    ownerTag: "./models/creatures",
    importFrom: {
      "./palette": "../palette",
      "./models/rig": "./rig",
      "./models/builder": "./builder",
      "../data": "../../data",
    },
    exclude: ["cz", "lw", "sa", "ph"],
    start: 47269,
    end: 57598,
    note: "hero/minion/monster/tower/core/ruin model builders + pose libs + registry Gx (bundle 47269-57598)",
    exportList: Object.entries(localOwners)
      .filter(([, m]) => m === "./models/creatures")
      .map(([n]) => n),
  },
  {
    out: "src/view/units.ts",
    ownerTag: "./units-self",
    exclude: ["lw"],
    // `of` and `as` are keywords for the scanner but genuine identifiers here.
    forcedImports: [
      ["three", ["UniformsUtils", "UniformsLib"]],
      ["./fx/fxkit", ["xo"]],
      ["./models/creatures", ["of"]],
      ["./palette", ["as"]],
    ],
    start: 57599,
    end: 58433,
    note: "unit-views module lB + decal/shield batchers GO/jO (bundle 57599-58433)",
    exportList: ["lB", "GO", "jO", "oB", "eB", "f0", "qO", "Np", "XO"],
    replace: [
      // UniformsLib alias: bundle used N0 = UniformsUtils-shaped {clone, merge}
      [/\.\.\.N0\.clone\(ee\.fog\)/g, "...UniformsUtils.clone(UniformsLib.fog)"],
    ],
  },
  {
    out: "src/view/fx/fxkit.ts",
    ownerTag: "./fx/fxkit",
    importFrom: {
      "./shaderKit": "../shaderKit",
      "./palette": "../palette",
      "../data": "../../data",
    },
    exclude: ["wp", "of", "lw", "fw"],
    forcedImports: [["three", ["Vector3 as dt", "InstancedInterleavedBuffer as rx", "AddEquation as b0"]], ["../shaderKit", ["Qc"]]],
    start: 29406,
    end: 36401,
    note: "fx kit l8 + particles/ribbons/decals/glow/sprites + projectiles/areas/statuses/aim/ambience + $D table + cz (bundle 29406-36401)",
    exportList: ["cz", "l8", "Lt", "ws", "W", "Jr", "MP", "AP", "HP", "rz", "QD", "WD", "Qu", "Bb", "XM", "xo", "Xt", "$I", "$n"],
  },
  {
    out: "src/view/overlayGen.ts",
    ownerTag: "./overlayGen",
    exclude: ["of"],
    forcedImports: [["./fx/fxkit", ["Xt", "$I", "$n"]]],
    start: 36402,
    end: 37303,
    note: "overlay module Nz + text cache fz + numeric atlas dz + hp bars yz + floaters Ez + marks Dz (bundle 36402-37303)",
    exportList: ["Nz"],
  },
];

const KEYWORDS = new Set(["of", "in", "do", "if", "as"]);

function wordHits(body, name) {
  if (KEYWORDS.has(name)) return false;
  return new RegExp(`(?<![\\w$])${name.replace(/\$/g, "\\$")}(?![\\w$])`).test(body);
}

// Blank out template-literal contents (GLSL) so shader locals don't collide
// with JS identifiers; keeps ${...} interpolation expressions intact.
function stripTemplates(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  let depth = 0;
  while (i < n) {
    const c = src[i];
    if (depth === 0 && c === "`") {
      out += "`";
      i++;
      for (;;) {
        if (i >= n) break;
        const d = src[i];
        if (d === "\\") {
          i += 2;
          continue;
        }
        if (d === "`") {
          out += "`";
          i++;
          break;
        }
        if (d === "$" && src[i + 1] === "{") {
          out += "${";
          i += 2;
          depth++;
          continue;
        }
        i++;
      }
      continue;
    }
    if (depth > 0 && c === "{") {
      depth++;
      out += c;
      i++;
      continue;
    }
    if (depth > 0 && c === "}") {
      depth--;
      if (depth === 0) continue;
      out += c;
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

for (const region of regions) {
  const raw = bundle.slice(region.start - 1, region.end).join("\n");
  let body = region.prelude ? region.prelude + raw : raw;
  for (const [pat, rep] of region.replace ?? []) body = body.replace(pat, rep);
  const scanBody = stripTemplates(body);

  // Resolve imports: aliases + local owners, minus names defined inside this region.
  const definedIn = new Set();
  for (const m of body.matchAll(/(?:^|\n)(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g))
    definedIn.add(m[1]);
  // const chains: `const a = 1,\n    b = 2;` — walk chain items after commas at line starts
  for (const m of body.matchAll(/(?:^|\n)\s+([A-Za-z_$][\w$]*)\s*=/g)) definedIn.add(m[1]);

  const groups = new Map();
  const add = (from, localName, importedName) => {
    if (definedIn.has(localName)) return;
    if (!groups.has(from)) groups.set(from, new Map());
    groups.get(from).set(localName, importedName);
  };
  const excluded = new Set(region.exclude ?? []);
  for (const [name, spec] of Object.entries(aliases)) {
    if (excluded.has(name)) continue;
    const hit = spec.re ? spec.re.test(body) : wordHits(scanBody, name);
    if (hit) add(spec.from, name, spec.as ?? name);
  }
  for (const [name, owner] of Object.entries(localOwners)) {
    if (owner === region.ownerTag) continue;
    if (excluded.has(name)) continue;
    if (wordHits(scanBody, name) && !definedIn.has(name)) add(owner, name, name);
  }

  for (const [from, names] of region.forcedImports ?? []) {
    if (!groups.has(from)) groups.set(from, new Map());
    const g = groups.get(from);
    for (const nmFull of names) {
      // "Imported as local" — local is the bundle-side binding name.
      const parts = nmFull.split(" as ");
      const local = parts[1] ?? parts[0];
      const imported = parts[0];
      g.set(local, imported);
      definedIn.delete(local);
    }
  }
  const importLines = [];
  const bare = [];
  for (const [from, names] of groups) {
    const list = [...names.entries()].map(([local, imp]) => (local === imp ? imp : `${imp} as ${local}`));
    const fromFixed = region.importFrom?.[from] ?? from;
    importLines.push(`import { ${list.sort().join(", ")} } from "${fromFixed}";`);
  }
  for (const extra of region.extraFrom ?? []) bare.push(`import "${extra}";`);

  const exports = (region.exportList ?? [])
    .filter((n) => definedIn.has(n))
    .map((n) => `export { ${n} };`)
    .join("\n");

  const header = `// GENERATED FILE — mechanical port of ${region.note}.
// Source: recon/original/bundle.pretty.js lines ${region.start}-${region.end}
// (regenerate with: node tools/gen-art.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
${importLines.join("\n")}
${exports ? `\n${exports}\n` : ""}
`;

  fs.mkdirSync(path.dirname(path.join(GAME, region.out)), { recursive: true });
  fs.writeFileSync(path.join(GAME, region.out), header + body + "\n");
  console.log(
    `${region.out}: ${region.end - region.start + 1} lines, imports: ${[...groups.entries()]
      .map(([f, n]) => `${f}(${n.size})`)
      .join(", ")}`,
  );
}
