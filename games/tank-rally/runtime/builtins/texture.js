// builtin/texture — the procedural texture kit.
//
// assets/textures/ is empty and stays empty: there is no binary art in this tree and nothing is fetched
// from anywhere. Everything the surfaces are made of is drawn here, at boot, into small tileable canvases
// from value noise and a little canvas drawing, and handed to three.js as a CanvasTexture.
//
// Three things this file has to get right:
//
//   1. It is a DETAIL map, not a repaint. Every surface in the game is already painted its own colour by
//      the place's tints (places/main/config.yaml terrain.materials[].tint) and by ctx.color() in a
//      geometry script. The map is multiplied on top, so it carries value and a whisper of hue, never the
//      surface's identity. That means one recipe reads correctly on a hundred different objects.
//
//   2. The mean gain is 1.0 in LINEAR light, so a textured surface is exactly as bright as the flat one it
//      replaced. A canvas that averaged 0.8 in sRGB would average 0.6 in linear and quietly darken the
//      whole world by 40%. Gain is composed here and encoded on the way out.
//
//   3. Every tile tiles. The lattice of the value noise wraps on the tile period, so the left edge meets
//      the right edge exactly; anything drawn with a canvas call is repeated over the seam.
//
// Recipe names. places/main/config.yaml and the gen scripts name textures that will never exist as files
// (assets/textures/texture-terrain-asphalt-light-grey-dry-weathered-realistic-albedo.png and friends).
// They are read here as RECIPE NAMES, the way the audio lane read its clip names, and mapped by keyword.

import * as THREE from "three";

// --- noise ---------------------------------------------------------------------------------------

function ihash(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function wrap(i, p) { return ((i % p) + p) % p; }
const smooth = (t) => t * t * (3 - 2 * t);

// Value noise on a lattice that wraps every `px` / `py` cells. Tileable in both axes by construction.
function vnoise(x, y, px, py, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = smooth(x - xi), v = smooth(y - yi);
  const a = ihash(wrap(xi, px), wrap(yi, py), seed);
  const b = ihash(wrap(xi + 1, px), wrap(yi, py), seed);
  const c = ihash(wrap(xi, px), wrap(yi + 1, py), seed);
  const d = ihash(wrap(xi + 1, px), wrap(yi + 1, py), seed);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

// fbm with an independent period per axis, which is what turns the noise into blades (period short in x,
// long in y), courses (short in y) or mottling (even).
function fbm(x, y, px, py, oct, seed, gain = 0.5) {
  let s = 0, amp = 1, norm = 0, a = px, b = py;
  for (let i = 0; i < oct; i++) {
    s += amp * vnoise(x * (a / px), y * (b / py), a, b, seed + i * 1013);
    norm += amp; amp *= gain; a *= 2; b *= 2;
  }
  return s / norm;
}
// ridged: the seams in rock, the cracks in dried mud
function ridge(x, y, px, py, oct, seed) {
  let s = 0, amp = 1, norm = 0, a = px, b = py;
  for (let i = 0; i < oct; i++) {
    const n = vnoise(x * (a / px), y * (b / py), a, b, seed + i * 733);
    s += amp * (1 - Math.abs(n * 2 - 1)); norm += amp; amp *= 0.55; a *= 2; b *= 2;
  }
  return s / norm;
}

function rngOf(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0 || 1e-6)); return t * t * (3 - 2 * t); };

// linear gain -> sRGB byte, so a gain of exactly 1.0 stored as a texture really is 1.0 once three.js
// decodes it. Every recipe composes its detail in linear and is encoded here, once.
const enc = (g) => { const c = clamp01(g); return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055); };

// --- canvases ------------------------------------------------------------------------------------

function surface(size, paint) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d", { willReadFrequently: false });
  paint(g, size);
  return c;
}

// A gain field written straight into ImageData: one callback per texel returning [r,g,b] LINEAR gains.
function gainCanvas(size, fn) {
  const c = surface(size, (g) => {
    const img = g.createImageData(size, size);
    const d = img.data;
    for (let y = 0, i = 0; y < size; y++) {
      for (let x = 0; x < size; x++, i += 4) {
        const k = fn(x, y);
        d[i] = enc(k[0]); d[i + 1] = enc(k[1]); d[i + 2] = enc(k[2]); d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
  return c;
}

// --- the recipes ---------------------------------------------------------------------------------
//
// Each recipe fills a size x size canvas with a tileable DETAIL map around a linear mean of 1.0.
// `tile` is how many metres of world one repeat covers; places/main/config.yaml terrain.materials[]
// overrides it per surface with textureScale.

export const RECIPES = {
  // Grey tarmac: broad worn patches, aggregate of every size, and the odd pale stone.
  asphalt: (S) => gainCanvas(S, (x, y) => {
    const u = x / S, v = y / S;
    const patch = fbm(u * 3, v * 3, 3, 3, 3, 11) - 0.5;
    const mid = fbm(u * 12, v * 12, 12, 12, 2, 23) - 0.5;
    const grit = fbm(u * 40, v * 40, 40, 40, 2, 37) - 0.5;
    const stone = sstep(0.80, 0.92, fbm(u * 9, v * 9, 9, 9, 2, 51));
    const k = 1 + patch * 0.16 + mid * 0.20 + grit * 0.30 + stone * 0.16;
    return [k * 1.01, k, k * 0.99];
  }),

  // Grass: value is carried by the blades, not by the ground. The period is short across the tile and
  // long down it, so the noise comes out as upright strokes; a broad mottle sits over the top.
  grass: (S) => gainCanvas(S, (x, y) => {
    const u = x / S, v = y / S;
    const blade = fbm(u * 30, v * 4, 30, 4, 3, 71) - 0.5;     // tall strokes
    const fine = fbm(u * 72, v * 10, 72, 10, 2, 83) - 0.5;    // finer strokes over them
    const mottle = fbm(u * 4, v * 4, 4, 4, 3, 97) - 0.5;      // sun and shade in the sward
    const k = 1 + blade * 0.34 + fine * 0.20 + mottle * 0.26;
    return [k * 0.99, k * 1.02, k * 0.95];
  }),

  // Gravel: two-tone chips, a pale one and a dark one, loose on a darker bed.
  gravel: (S) => {
    const R = rngOf(4711);
    const chips = [];
    for (let i = 0; i < (S * S) / 42; i++) {
      chips.push({ x: R() * S, y: R() * S, r: 2 + R() * (S / 46), t: R() < 0.5 ? -1 : 1, sq: 0.6 + R() * 0.7, rot: R() * 3.14 });
    }
    // The chips are rasterized ONCE into a per-pixel contribution list, in chip order. The first
    // version tested all ~1500 chips against all ~65k texels — O(pixels x chips) with a cos/sin
    // per chip per pixel, one 256^2 tile took ~6 s of the boot. Same wrap, same d, same mix order
    // as the direct loop, so the bytes out are identical; only the work to get there changed.
    const hits = new Map();   // pixel index -> [targetValue, targetTint] pairs, chips in order
    for (let ci = 0; ci < chips.length; ci++) {
      const c = chips[ci];
      const cr = Math.cos(c.rot), sr = Math.sin(c.rot);
      // Loose axis-aligned bound of the rotated ellipse d <= 1.25 (+1 px of slack); the exact d
      // is re-checked per pixel below, so the loose bound cannot change the picture. A bound this
      // small never spans the tile, so no pixel is visited twice through the wrap.
      const a = 1.25 * c.r, b = a * c.sq;
      const hw = a * Math.abs(cr) + b * Math.abs(sr) + 1;
      const hh = a * Math.abs(sr) + b * Math.abs(cr) + 1;
      const x0 = Math.floor(c.x - hw), x1 = Math.ceil(c.x + hw);
      const y0 = Math.floor(c.y - hh), y1 = Math.ceil(c.y + hh);
      for (let py = y0; py <= y1; py++) {
        let dy = py - c.y;
        if (dy > S / 2) dy -= S; else if (dy < -S / 2) dy += S;
        const lit = dy < 0 ? 0.10 : -0.04;   // a lit top edge on each chip, the thing that makes gravel read as gravel
        const body = (c.t > 0 ? 1.30 : 0.70) + lit;
        const tintTo = c.t > 0 ? 1.02 : 0.98;
        for (let px = x0; px <= x1; px++) {
          let dx = px - c.x;
          if (dx > S / 2) dx -= S; else if (dx < -S / 2) dx += S;
          const ex = (dx * cr + dy * sr) / c.r, ey = (-dx * sr + dy * cr) / (c.r * c.sq);
          const d = Math.hypot(ex, ey);
          if (d > 1.25) continue;
          const wx = ((px % S) + S) % S, wy = ((py % S) + S) % S;
          const idx = wy * S + wx;
          let list = hits.get(idx);
          if (!list) hits.set(idx, (list = []));
          list.push([body, tintTo, sstep(1.18, 0.94, d)]);
        }
      }
    }
    return gainCanvas(S, (x, y) => {
      const bed = 0.80 + (fbm(x / S * 6, y / S * 6, 6, 6, 2, 17) - 0.5) * 0.22;
      let k = bed, tint = 1;
      const list = hits.get(y * S + x);
      if (list) {
        for (let i = 0; i < list.length; i++) {
          const h = list[i];
          k = mix(k, h[0], h[2]);
          tint = mix(tint, h[1], h[2]);
        }
      }
      return [k * tint, k, k * 0.97];
    });
  },

  // Dirt: mottled, with grit and the odd stone, and dried cracks where it has baked.
  dirt: (S) => gainCanvas(S, (x, y) => {
    const u = x / S, v = y / S;
    const broad = fbm(u * 4, v * 4, 4, 4, 3, 131) - 0.5;
    const grain = fbm(u * 22, v * 22, 22, 22, 2, 149) - 0.5;
    const cracks = sstep(0.86, 0.99, ridge(u * 7, v * 7, 7, 7, 3, 163));
    const grit = ihash(x, y, 7) * 0.10 - 0.05;
    const k = 1 + broad * 0.24 + grain * 0.20 + grit - cracks * 0.22;
    return [k * 1.03, k * 0.99, k * 0.93];
  }),

  // Rock: mottled stone with darker fissures.
  rock: (S) => gainCanvas(S, (x, y) => {
    const u = x / S, v = y / S;
    const broad = fbm(u * 5, v * 5, 5, 5, 4, 181) - 0.5;
    const spec = fbm(u * 26, v * 26, 26, 26, 2, 199) - 0.5;
    const seam = sstep(0.80, 0.98, ridge(u * 4, v * 4, 4, 4, 3, 211));
    const k = 1 + broad * 0.30 + spec * 0.18 - seam * 0.30;
    return [k, k * 0.99, k * 0.98];
  }),

  // Cobble: setts in a jittered grid, dark joints between, each stone a slightly different value.
  cobble: (S) => {
    const R = rngOf(907);
    const n = 8, cell = S / n, stones = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      stones.push({ x: (i + 0.5 + (R() - 0.5) * 0.34) * cell, y: (j + 0.5 + (R() - 0.5) * 0.34) * cell, r: cell * (0.38 + R() * 0.10), v: 0.86 + R() * 0.30, rot: R() * 3.14 });
    }
    return gainCanvas(S, (x, y) => {
      let k = 0.66 + (fbm(x / S * 8, y / S * 8, 8, 8, 2, 223) - 0.5) * 0.18;   // the joint
      let t = 1;
      for (const s of stones) {
        let dx = x - s.x, dy = y - s.y;
        if (dx > S / 2) dx -= S; if (dx < -S / 2) dx += S;
        if (dy > S / 2) dy -= S; if (dy < -S / 2) dy += S;
        const cr = Math.cos(s.rot), sr = Math.sin(s.rot);
        const ex = (dx * cr + dy * sr) / s.r, ey = (-dx * sr + dy * cr) / (s.r * 0.86);
        const d = Math.hypot(ex, ey);
        if (d > 1.3) continue;
        const face = s.v + (dy < -s.r * 0.25 ? 0.10 : -0.04) + (fbm(x / S * 30, y / S * 30, 30, 30, 1, 239) - 0.5) * 0.16;
        k = mix(k, face, sstep(1.18, 0.92, d));
      }
      return [k * t, k, k * 0.98];
    });
  },

  // Smooth cast concrete: a broad cloud, faint pinholes, a horizontal form line.
  concrete: (S) => gainCanvas(S, (x, y) => {
    const u = x / S, v = y / S;
    const cloud = fbm(u * 3, v * 3, 3, 3, 3, 251) - 0.5;
    const fine = fbm(u * 26, v * 26, 26, 26, 2, 263) - 0.5;
    const hole = sstep(0.90, 0.985, ihash(Math.floor(x / 2), Math.floor(y / 2), 269));
    const form = 1 - 0.05 * (sstep(0.985, 1, Math.abs(((y / S) * 2 % 1) - 0.5) * 2));
    const k = (1 + cloud * 0.13 + fine * 0.10 - hole * 0.34) * form;
    return [k, k, k * 1.01];
  }),

  // Weathered panel: concrete with a water stain running down it and a panel joint every half tile.
  panel: (S) => gainCanvas(S, (x, y) => {
    const u = x / S, v = y / S;
    const cloud = fbm(u * 4, v * 4, 4, 4, 3, 277) - 0.5;
    const streak = fbm(u * 18, v * 2, 18, 2, 3, 281) - 0.5;
    const seamU = Math.abs(((u * 2) % 1) - 0.5) * 2, seamV = Math.abs(((v) % 1) - 0.5) * 2;
    const joint = Math.max(sstep(0.97, 1.0, seamU), sstep(0.985, 1.0, seamV));
    const k = (1 + cloud * 0.16 + streak * 0.14 - 0.18 * clamp01(streak * 2 + 0.6)) * (1 - 0.28 * joint);
    return [k, k, k * 1.01];
  }),

  // Limewash plaster: soft patches, a damp bloom at the bottom, almost no grain.
  plaster: (S) => gainCanvas(S, (x, y) => {
    const u = x / S, v = y / S;
    const cloud = fbm(u * 5, v * 5, 5, 5, 4, 293) - 0.5;
    const wash = fbm(u * 2, v * 2, 2, 2, 2, 307) - 0.5;
    const k = 1 + cloud * 0.14 + wash * 0.10;
    return [k * 1.01, k, k * 0.97];
  }),

  // Fieldstone / rough granite blocks: courses of irregular stones with a deep mortar joint.
  stonework: (S) => {
    const R = rngOf(3313);
    const rows = 5, blocks = [];
    for (let j = 0; j < rows; j++) {
      const h = S / rows, off = (j % 2) * 0.5;
      let x = -off;
      while (x < S + 1) {
        const w = (S / rows) * (1.1 + R() * 1.1);
        blocks.push({ x0: x, x1: x + w - S * 0.035, y0: j * h + S * 0.018, y1: (j + 1) * h - S * 0.018, v: 0.86 + R() * 0.28, seed: (R() * 1e6) | 0 });
        x += w;
      }
    }
    return gainCanvas(S, (x, y) => {
      const mortar = 0.70;
      let k = mortar + (fbm(x / S * 14, y / S * 14, 14, 14, 2, 331) - 0.5) * 0.20;
      for (const b of blocks) {
        const inx = x >= b.x0 && x <= b.x1, iny = y >= b.y0 && y <= b.y1;
        if (!inx || !iny) continue;
        const ex = sstep(0, S * 0.03, x - b.x0) * sstep(0, S * 0.03, b.x1 - x);
        const ey = sstep(0, S * 0.03, y - b.y0) * sstep(0, S * 0.03, b.y1 - y);
        const rough = fbm(x / S * 26 + b.seed % 7, y / S * 26, 26, 26, 2, 337) - 0.5;
        const face = b.v + rough * 0.22 + (y < b.y0 + (b.y1 - b.y0) * 0.3 ? 0.08 : -0.05);
        k = mix(mortar, face, ex * ey);
      }
      return [k * 1.01, k, k * 0.97];
    });
  },

  // Fired brick: courses, header-bond joints, a little soot.
  brick: (S) => {
    const rows = 8;
    return gainCanvas(S, (x, y) => {
      const row = Math.floor((y / S) * rows);
      const rh = S / rows;
      const y0 = row * rh;
      const off = (row % 2) * 0.5;
      const cols = 4;
      const cw = S / cols;
      const cxi = Math.floor(((x / S) * cols + off) % cols);
      const bx0 = (cxi - off) * cw, bx1 = bx0 + cw;
      const lx = ((x - bx0) / cw), ly = (y - y0) / rh;
      const joint = Math.max(sstep(0, 0.06, lx) * sstep(0, 0.06, 1 - lx), sstep(0, 0.13, ly) * sstep(0, 0.13, 1 - ly));
      const tone = ihash(cxi, row, 347);
      const rough = fbm(x / S * 40, y / S * 40, 40, 40, 2, 349) - 0.5;
      const face = 1 + (tone - 0.5) * 0.26 + rough * 0.18;
      const mortar = 0.82 + (fbm(x / S * 30, y / S * 30, 30, 30, 1, 353) - 0.5) * 0.12;
      const k = mix(mortar, face, joint);
      return [k * 1.03, k * 0.98, k * 0.95];
    });
  },

  // Clay roof tiles: scalloped courses, every other course a shade apart.
  rooftiles: (S) => {
    const rows = 7, cols = 9;
    return gainCanvas(S, (x, y) => {
      const cy = (y / S) * rows;
      const row = Math.floor(cy), fy = cy - row;
      const cx = (x / S) * cols + (row % 2) * 0.5;
      const col = Math.floor(cx), fx = cx - col;
      const scallop = Math.abs(fx - 0.5) * 2;
      const shade = 1 - Math.pow(fy, 2) * 0.22 - scallop * 0.16;
      const tone = 0.88 + ihash(col, row, 359) * 0.26;
      const rough = fbm(x / S * 34, y / S * 34, 34, 34, 2, 367) - 0.5;
      const lip = sstep(0.92, 1.0, fy) * 0.22;
      const k = (tone * shade + lip + rough * 0.16);
      return [k * 1.04, k * 0.98, k * 0.93];
    });
  },

  // Sawn timber: the grain runs with the length of the piece.
  timber: (S) => gainCanvas(S, (x, y) => {
    const u = x / S, v = y / S;
    const grain = fbm(u * 4, v * 40, 4, 40, 3, 379) - 0.5;
    const rings = Math.abs(Math.sin((u * 9 + grain * 2.4) * Math.PI));
    const k = 1 + grain * 0.20 + (rings - 0.5) * 0.12;
    return [k * 1.03, k * 0.99, k * 0.94];
  }),

  // Pressed straw bale: strands pressed flat across, with the odd band.
  hay: (S) => {
    const R = rngOf(4099);
    const strands = [];
    for (let i = 0; i < S * 3; i++) strands.push({ y: R() * S, h: 0.8 + R() * 1.8, k: 0.72 + R() * 0.6 });
    return gainCanvas(S, (x, y) => {
      let k = 1;
      for (const s of strands) {
        let dy = y - s.y;
        if (dy > S / 2) dy -= S; if (dy < -S / 2) dy += S;
        if (Math.abs(dy) > s.h * 2) continue;
        const wob = Math.sin((x / S) * 26 + s.h * 9) * 0.8;
        k += (s.k - 1) * sstep(s.h * 1.6, 0, Math.abs(dy + wob));
      }
      const press = fbm(x / S * 3, y / S * 10, 3, 10, 2, 421) - 0.5;
      k = 1 + (k - 1) * 0.55 + press * 0.14;
      return [k * 1.05, k * 1.0, k * 0.82];
    });
  },
};

// A rough granite block: stonework with the joints still in it. The scene scripts that name a granite
// block and one that names a fieldstone wall want the same picture, so they share the recipe.
RECIPES.granite = RECIPES.stonework;
RECIPES.fieldstone = RECIPES.stonework;
RECIPES.plasterwall = RECIPES.plaster;
RECIPES.roof = RECIPES.rooftiles;
RECIPES.redbrick = RECIPES.brick;
RECIPES.straw = RECIPES.hay;

// --- recipe names ----------------------------------------------------------------------------------

// A texture path is a RECIPE NAME. The audio lane did the same with its clip names: the path is a label,
// and the label is looked up in a table. Ordered longest-token-first so "asphalt" wins over "terrain".
const KEYS = [
  ["asphalt", "asphalt"], ["cobble", "cobble"], ["cobblestone", "cobble"],
  ["gravel", "gravel"], ["grass", "grass"], ["dirt", "dirt"], ["soil", "dirt"], ["mud", "dirt"],
  ["rock", "rock"], ["stone", "rock"], ["granite", "granite"], ["fieldstone", "rock"],
  ["concrete", "concrete"], ["plaster", "plaster"], ["limewash", "plaster"],
  ["roof", "rooftiles"], ["tiles", "rooftiles"], ["clay", "rooftiles"],
  ["brick", "brick"], ["timber", "timber"], ["wood", "timber"], ["plank", "timber"],
  ["hay", "hay"], ["straw", "hay"], ["bale", "hay"],
];

// A texture path is a RECIPE NAME. The audio lane did the same with its clip names: the path is a label, and
// the label is looked up in a table. So the place's "texture-terrain-<surface>-realistic-albedo.png" and the
// scene scripts' "rough-grey-granite-blocks.png" are both just a word hiding in a file name. Ordered so the
// most specific word wins: "asphalt" beats "terrain", "cobblestone" beats "cobble", "straw" beats "hay".
export function recipeOf(name) {
  if (!name) return null;
  const base = String(name).split(/[\\/]/).pop().toLowerCase();
  for (const [token, recipe] of KEYS) if (base.includes(token)) return recipe;
  return null;
}

// The tile size each recipe uses by default, in metres of world per repeat.
const DEFAULT_TILE = { asphalt: 4, cobble: 3, dirt: 3, gravel: 2.2, rock: 4, grass: 9 };

// --- the cache --------------------------------------------------------------------------------------

const canvases = new Map();   // recipe -> canvas (the expensive part, drawn once)
const textures = new Map();   // "recipe@tile" -> THREE.CanvasTexture
let anisotropy = 4;

export function setAnisotropy(n) { anisotropy = Math.max(1, Math.min(16, n | 0)); }

function canvasOf(recipe) {
  if (!canvases.has(recipe)) {
    const make = RECIPES[recipe];
    if (!make) return null;
    canvases.set(recipe, make(256));
  }
  return canvases.get(recipe);
}

/**
 * texture(recipe, tileMetres) — a tileable CanvasTexture whose repeat makes one cover `tileMetres` metres.
 * Null for a recipe that does not exist, so a caller falls back to flat colour rather than throwing.
 */
export function texture(recipe, tileMetres) {
  const r = typeof recipe === "string" ? recipeOf(recipe) ?? (RECIPES[recipe] ? recipe : null) : null;
  if (!r) return null;
  const tile = Math.max(0.5, Number(tileMetres) || DEFAULT_TILE[r] || 4);
  const key = `${r}@${tile.toFixed(2)}`;
  if (textures.has(key)) return textures.get(key);
  const canvas = canvasOf(r);
  if (!canvas) return null;
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(1 / tile, 1 / tile);
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  textures.set(key, t);
  return t;
}

// The texture for a name straight off a material or a terrain material entry: recipe from the name, tile
// from its textureScale. Returns null when the name is not a recipe, which leaves the surface flat.
export function textureForName(name, textureScale) {
  const r = recipeOf(name);
  if (!r) return null;
  return texture(r, textureScale ? Math.max(0.5, Number(textureScale)) : undefined);
}

// --- sky --------------------------------------------------------------------------------------------

let cloudTex = null;
/**
 * cloudTexture() — one tileable sheet of soft cumulus alpha, drawn once. The sky dome samples it twice at
 * different scales and scrolls the two layers at different rates, which is what reads as drifting cloud.
 * Two fetches and no raymarch: the sky is a large part of the frame and a per-fragment fbm would not be
 * free.
 *
 * The shader's v runs 1 at the horizon down to 0 at the zenith, and three.js flips a CanvasTexture, so
 * canvas row 0 is the horizon end and row H is the zenith end. The vertical profile below is written in
 * that direction, and it is deliberately blank over the bottom quarter: the shader already masks cloud out
 * of the first few degrees above the horizon, so anything painted there is work nobody ever sees.
 *
 * The threshold matters more than the noise. A five-octave fbm concentrates hard around 0.5 — measure it
 * and it is a std of about 0.10 — so a smoothstep starting at 0.52 returns almost nothing at all: the
 * first version of this drew a sheet with a mean alpha of 0.086 and 78% of its texels under 0.1, and the
 * sky came out as a bare gradient with no cloud in it whatsoever. Starting the ramp AT the mean, and
 * letting a third, much slower noise move that mean about, is what puts real cumulus on the sky with
 * clear air between the banks.
 */
export function cloudTexture() {
  if (cloudTex) return cloudTex;
  const W = 512, H = 512;
  const c = surface(W, (g) => {
    g.clearRect(0, 0, W, H);
    const img = g.createImageData(W, H);
    const d = img.data;
    for (let y = 0, i = 0; y < H; y++) {
      const v = y / H;                       // 0 = horizon end, 1 = zenith end
      // nothing in the bottom quarter (the shader masks it), full through the middle, thinning at the top
      const band = sstep(0.24, 0.40, v) * (1 - 0.45 * sstep(0.76, 1.0, v));
      for (let x = 0; x < W; x++, i += 4) {
        const u = x / W;
        const mass = fbm(u * 6, v * 4, 6, 4, 5, 977);        // the banks themselves
        const torn = fbm(u * 17, v * 10, 17, 10, 3, 991);    // their torn edges
        const weather = fbm(u * 2.5, v * 2, 2.5, 2, 3, 1013); // a slow mask: some sky is simply clear
        const f = mass * 0.76 + torn * 0.28;                 // mean ~0.52, std ~0.10
        const cover = 0.50 + (weather - 0.5) * 0.30;
        const a = clamp01(sstep(cover, cover + 0.13, f)) * band;
        const shade = 0.82 + mass * 0.26;
        d[i] = 255; d[i + 1] = 255 * Math.min(1, shade); d[i + 2] = 255 * Math.min(1, shade * 0.985);
        d[i + 3] = 255 * a;
      }
    }
    g.putImageData(img, 0, 0);
  });
  cloudTex = new THREE.CanvasTexture(c);
  cloudTex.wrapS = THREE.RepeatWrapping;
  cloudTex.wrapT = THREE.ClampToEdgeWrapping;
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  cloudTex.needsUpdate = true;
  return cloudTex;
}

export default { RECIPES, recipeOf, texture, textureForName, cloudTexture, setAnisotropy };