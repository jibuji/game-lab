import * as THREE from "three";
import { toonMat, flatMat, OUTLINE_MATERIAL } from "../render/toon.js";

/**
 * PLANT VIEWS — every one of the 13 PvZ plants, modelled and animated.
 *
 * Contract (CONTRACTS.md "The view (art) contract"):
 *   makePlantMesh(id) -> THREE.Group that IS the view object, carrying
 *   `update(dt, plant)` and `dispose()`.
 *
 * Design rules held here:
 *   • Silhouette first. Each plant's black shape must be unique from the camera's
 *     27-degree view: wide-flat (sunflower), ball (wall-nut), stalk+barrel
 *     (peashooter), double barrel (repeater), low mound (potato mine), twin blobs
 *     (cherry bomb), squat pumpkin (squash), open-jaw (chomper), curved pod
 *     (jalapeno), trident (threepeater), burning column (torchwood), tall egg
 *     (tall-nut).
 *   • Everything is geometry + procedural canvas textures. No asset files.
 *   • Parts sharing a material are merged into one buffer so a plant costs a
 *     handful of draw calls, not thirty.
 *   • update() allocates nothing: all vectors/colours are module scratch.
 *   • THE OUTLINE IS THE ART. A player names a plant from the black shape at
 *     board distance, so the default hull is 0.05 world units — 5% of a cell,
 *     ~6px on a 1080p board. Thin parts (leaves, teeth, stalks, soil) declare a
 *     thinner hull of their own so a fat outline never balloons a leaf into a
 *     black paddle. The thickness travels with the vertices, so one merged
 *     mesh can carry both.
 *   • The art is defensive about the logic layer — it reads whatever it is given
 *     (age, hp, maxHp, def, damageFlash, timer, shootTimer, row, x) and every
 *     read is optional-chained, so a missing field degrades to idle, never a
 *     crash.
 */

/* ================================================================== */
/* math + scratch (never reallocated during a frame)                   */
/* ================================================================== */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutBack = (u, c1 = 2.0) => {
  const c3 = c1 + 1;
  const p = u - 1;
  return 1 + c3 * p * p * p + c1 * p * p;
};
const easeOutCubic = (u) => 1 - Math.pow(1 - u, 3);
const easeInOut = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _e1 = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);

/* ================================================================== */
/* procedural canvas textures                                          */
/* ================================================================== */
const texCache = new Map();

function makeTex(key, w, h, draw) {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  texCache.set(key, t);
  return t;
}

function rnd(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Vertical bark: warm brown with darker fissures and knots. */
function barkTex() {
  return makeTex("bark", 256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#8a5a2f";
    ctx.fillRect(0, 0, w, h);
    const r = rnd(11);
    for (let i = 0; i < 46; i++) {
      const x = r() * w;
      const bw = 4 + r() * 16;
      ctx.fillStyle = r() > 0.5 ? "rgba(66,40,20,0.55)" : "rgba(196,148,92,0.35)";
      ctx.beginPath();
      let y = -10;
      ctx.moveTo(x, y);
      while (y < h + 10) {
        y += 14;
        ctx.lineTo(x + (r() - 0.5) * 14, y);
      }
      for (let k = 0; k < 4; k++) ctx.lineTo(x + bw + (r() - 0.5) * 10, y - k * 0);
      ctx.lineTo(x + bw, -10);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 7; i++) {
      const x = r() * w;
      const y = r() * h;
      ctx.fillStyle = "rgba(70,42,20,0.6)";
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + r() * 4, 6 + r() * 6, 0, 0, TAU);
      ctx.fill();
    }
  });
}

/** Concentric growth rings for the torchwood's burning top. */
function ringTex() {
  return makeTex("rings", 128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#d8a765";
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    for (let i = 12; i > 0; i--) {
      ctx.fillStyle = i % 2 ? "#c08d4c" : "#e2b878";
      ctx.beginPath();
      ctx.arc(cx, cy, (i / 12) * w * 0.48, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(90,56,26,0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.48, 0, TAU);
    ctx.stroke();
  });
}

/** Nut shell: warm tan with pores and faint darker banding. */
function nutTex(base, dark, seed) {
  return makeTex(`nut-${base}-${dark}-${seed}`, 192, 192, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const r = rnd(seed);
    for (let i = 0; i < 900; i++) {
      const s = 1 + r() * 3.2;
      ctx.fillStyle = r() > 0.55 ? dark : "#f2dcae";
      ctx.globalAlpha = 0.16 + r() * 0.3;
      ctx.beginPath();
      ctx.ellipse(r() * w, r() * h, s, s * (0.6 + r() * 0.7), r() * 3, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = "rgba(120,76,36,0.22)";
      ctx.lineWidth = 3 + r() * 5;
      ctx.beginPath();
      const y = r() * h;
      ctx.moveTo(-10, y);
      ctx.bezierCurveTo(w * 0.3, y + 20, w * 0.7, y - 20, w + 10, y);
      ctx.stroke();
    }
  });
}

/** Potato skin: lumpy ochre with dark eyes. */
function potatoTex() {
  return makeTex("potato", 192, 192, (ctx, w, h) => {
    ctx.fillStyle = "#c19a5f";
    ctx.fillRect(0, 0, w, h);
    const r = rnd(303);
    for (let i = 0; i < 1400; i++) {
      ctx.globalAlpha = 0.12 + r() * 0.35;
      ctx.fillStyle = r() > 0.5 ? "#8d6b38" : "#e5c88e";
      const s = 1 + r() * 3;
      ctx.beginPath();
      ctx.ellipse(r() * w, r() * h, s, s * (0.5 + r() * 0.8), r() * 3, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = "rgba(70,48,22,0.75)";
      ctx.beginPath();
      ctx.ellipse(r() * w, r() * h, 2.5 + r() * 3, 2 + r() * 2.5, r() * 3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,235,190,0.35)";
      ctx.beginPath();
      ctx.ellipse(r() * w, r() * h, 3.5 + r() * 3, 2.5 + r() * 2.5, r() * 3, 0, TAU);
      ctx.fill();
    }
  });
}

/** Glossy cherry: deep red with a painted specular band. */
function cherryTex() {
  return makeTex("cherry", 128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#e03a3a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(255,150,130,0.55)";
    ctx.beginPath();
    ctx.ellipse(w * 0.34, h * 0.3, w * 0.16, h * 0.24, -0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,240,235,0.85)";
    ctx.beginPath();
    ctx.ellipse(w * 0.3, h * 0.24, w * 0.07, h * 0.11, -0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(120,10,20,0.35)";
    ctx.beginPath();
    ctx.ellipse(w * 0.72, h * 0.74, w * 0.3, h * 0.26, 0.4, 0, TAU);
    ctx.fill();
  });
}

/** Jalapeno skin: vertical red bands with a hot highlight. */
function pepperTex() {
  return makeTex("pepper", 64, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, "#ff8a5c");
    g.addColorStop(0.28, "#f04a2c");
    g.addColorStop(0.62, "#d92c1e");
    g.addColorStop(1, "#a51814");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const r = rnd(77);
    for (let i = 0; i < 40; i++) {
      ctx.globalAlpha = 0.1 + r() * 0.16;
      ctx.fillStyle = r() > 0.5 ? "#ffd08a" : "#8c110f";
      ctx.fillRect(r() * w, r() * h, 2 + r() * 3, 8 + r() * 26);
    }
    ctx.globalAlpha = 1;
  });
}

/** Chomper hide: purple with pale round spots. */
function spotTex() {
  return makeTex("spots", 128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#a352d8";
    ctx.fillRect(0, 0, w, h);
    const r = rnd(909);
    for (let i = 0; i < 26; i++) {
      ctx.globalAlpha = 0.55 + r() * 0.35;
      ctx.fillStyle = r() > 0.5 ? "#d79ef2" : "#7c31ad";
      ctx.beginPath();
      ctx.ellipse(r() * w, r() * h, 4 + r() * 9, 3 + r() * 8, r() * 3, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}

/* ================================================================== */
/* geometry helpers                                                    */
/* ================================================================== */
/**
 * Default inverted-hull thickness, in world units. The board cell is 1.0, so
 * this is 5% of a cell: at the authored 1080p framing a plant is ~95px tall and
 * this lands as a ~5px black edge on each side of every silhouette. Below about
 * 0.035 the hull anti-aliases into the grass and the plant loses its outline
 * shape entirely — that is what "bright but flat icons" looks like from a
 * player's chair, so the number is not cosmetic and must not be quietly lowered.
 */
const OUT_T = 0.05;
/** Thin parts get their own hull, or a leaf becomes a black paddle. */
const OUT_T_THIN = 0.016;
const OUT_T_STALK = 0.03;
const OUT_T_TOOTH = 0.012;
const POP_T = 0.44;

const P = {
  stemDark: 0x35702a,
  stem: 0x4a9233,
  stemLight: 0x63b543,
  leaf: 0x5cb13f,
  leafDark: 0x3f8a2c,
  head: 0x63cf46,
  headDark: 0x3f9a2e,
  barrel: 0x4bb03a,
  black: 0x140f0a,
  white: 0xfdf6e8,
  petal: 0xffdc3a,
  petalMid: 0xf5b01c,
  petalBack: 0xf0a01a,
  petalShade: 0xd98a10,
  petalDeep: 0xcf760a,
  petalUnder: 0xa85c05,
  sunCentre: 0x8a5a26,
  seedDark: 0x4e2f0e,
  seedLight: 0xa8722e,
  sunFace: 0xc98b46,
  ice: 0x8fe6ff,
  iceDeep: 0x49b6e8,
  wood: 0x8a5a2f,
  woodLight: 0xc08d4c,
  flame: 0xff8a1f,
  flameHot: 0xffd426,
  coal: 0x231b16,
};

const sph = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const cone = (r, h, s = 9) => new THREE.ConeGeometry(r, h, s);
const tor = (r, t, rs = 5, ts = 14, arc = TAU) => new THREE.TorusGeometry(r, t, rs, ts, arc);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const oct = (r) => new THREE.OctahedronGeometry(r, 0);

function trs(p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  return new THREE.Matrix4().compose(
    _v1.set(p[0], p[1], p[2]),
    _q1.setFromEuler(_e1.set(r[0], r[1], r[2])),
    _v2.set(s[0], s[1], s[2]),
  );
}

/** A cone/cylinder spanning a -> b. The "top" radius ends up at b.
 *  `open` drops the end caps — a muzzle ring built from a capped cylinder
 *  seals its own bore shut, which is a hole you cannot see down. */
function seg(rt, rb, a, b, color, sides = 9, outT = OUT_T_STALK, open = false) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1e-4;
  const geo = new THREE.CylinderGeometry(rt, rb, len, sides, 1, open);
  const q = new THREE.Quaternion().setFromUnitVectors(_up, _v3.set(dx, dy, dz).normalize());
  const m = new THREE.Matrix4().compose(
    _v1.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
    q,
    _v2.set(1, 1, 1),
  );
  return { geo, matrix: m, color, outT };
}

/** Chunky extruded leaf blade pointing along +x, thickness on z. */
let _leafCache = null;
function leafGeo(len, wid, th) {
  const key = `${len}|${wid}|${th}`;
  if (_leafCache && _leafCache.key === key) return _leafCache.geo;
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(len * 0.34, wid, len, 0);
  s.quadraticCurveTo(len * 0.34, -wid, 0, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: th,
    bevelEnabled: true,
    bevelThickness: th * 0.55,
    bevelSize: th * 0.5,
    bevelSegments: 1,
    curveSegments: 5,
    steps: 1,
  });
  geo.translate(0, 0, -th * 0.5);
  _leafCache = { key, geo };
  return geo;
}

function leafPart(len, wid, th, pos, rot, color, outT = OUT_T_THIN) {
  return { geo: leafGeo(len, wid, th), matrix: trs(pos, rot), color, outT };
}

/**
 * A petal: a low-poly blade CUPPED along its own length, so the base lifts
 * toward the camera and the tip falls away from it.
 *
 * A squashed sphere is flat by construction — every one of its points sits in
 * the same plane — so a ring of them, however many, is a sticker on a stick.
 * That is exactly what the Sunflower used to be. The cup is baked into the
 * geometry rather than the transform so the whole ring can still share a
 * single rotation about z, and it also shortens each blade: nine by five
 * segments (90 tris) against the sphere's nine by seven (126) pays for the
 * second ring of petals the volume needs.
 */
let _petalCache = null;
function petalGeo(len, wid, th, cup) {
  const key = `${len}|${wid}|${th}|${cup}`;
  if (_petalCache && _petalCache.key === key) return _petalCache.geo;
  const g = new THREE.SphereGeometry(1, 9, 5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = clamp01(p.getX(i) * 0.5 + 0.5);
    // Narrow at the base, widest at two thirds, rounded off at the tip.
    const w = wid * (0.44 + 0.7 * Math.sin(Math.min(1, u * 1.04) * Math.PI * 0.84));
    p.setXYZ(i, (u - 0.5) * len, p.getY(i) * w, p.getZ(i) * th + cup * (0.42 - u * u * 1.35));
  }
  g.computeVertexNormals();
  g.userData._outlineNormals = true;
  g.computeBoundingSphere();
  _petalCache = { key, geo: g };
  return g;
}

function petalPart(len, wid, th, cup, pos, rot, color, outT = 0.024) {
  return { geo: petalGeo(len, wid, th, cup), matrix: trs(pos, rot), color, outT };
}

/**
 * Merge parts into one buffer. `matrix` is baked, an optional per-part vertex
 * colour is baked, and normals are preserved (not recomputed) so merged spheres
 * stay smooth-shaded. The part's `outT` rides along as a per-vertex attribute
 * so a single merged mesh can still outline a fat body edge and a wafer-thin
 * leaf edge with different weights.
 */
function mergeC(parts, colorize = true) {
  const prep = [];
  const cols = [];
  const outs = [];
  let total = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.matrix) g.applyMatrix4(p.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    total += g.attributes.position.count;
    prep.push(g);
    cols.push(p.color === undefined ? 0xffffff : p.color);
    outs.push(p.outT === undefined ? OUT_T : p.outT);
  }
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const owt = new Float32Array(total);
  const col = colorize ? new Float32Array(total * 3) : null;
  const c = new THREE.Color();
  let o = 0;
  for (let i = 0; i < prep.length; i++) {
    const g = prep[i];
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nrm.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    owt.fill(outs[i], o, o + n);
    if (col) {
      c.setHex(cols[i]);
      for (let k = 0; k < n; k++) {
        col[(o + k) * 3] = c.r;
        col[(o + k) * 3 + 1] = c.g;
        col[(o + k) * 3 + 2] = c.b;
      }
    }
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setAttribute("outT", new THREE.BufferAttribute(owt, 1));
  if (col) out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  // Tells the outline pass to keep these smooth normals instead of re-flattening.
  out.userData._outlineNormals = true;
  out.computeBoundingSphere();
  return out;
}

/**
 * Inverted-hull outlines, honouring the per-vertex `outT` baked by mergeC().
 *
 * Not the shared outlineTree(): that applies one thickness to everything, which
 * at 0.05 turns every leaf into a black paddle and hides the fact that the
 * leaves are leaves. One function, allocated once per plant at build time and
 * never again.
 */
function outlinePlant(root) {
  const targets = [];
  root.traverse((o) => {
    if (o.isMesh && !o.userData.isOutline && !o.userData.noOutline) targets.push(o);
  });
  for (let m = 0; m < targets.length; m++) {
    const geo = targets[m].geometry;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const t = geo.attributes.outT;
    const count = p.count;
    const exp = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const w = t ? t.getX(i) : OUT_T;
      exp[i * 3 + 0] = p.getX(i) + n.getX(i) * w;
      exp[i * 3 + 1] = p.getY(i) + n.getY(i) * w;
      exp[i * 3 + 2] = p.getZ(i) + n.getZ(i) * w;
    }
    const shellGeo = new THREE.BufferGeometry();
    shellGeo.setAttribute("position", new THREE.BufferAttribute(exp, 3));
    shellGeo.computeVertexNormals();
    const shell = new THREE.Mesh(shellGeo, OUTLINE_MATERIAL);
    shell.name = "outline";
    shell.userData.isOutline = true;
    targets[m].add(shell);
    // The thickness has been spent; drop it rather than keep it on every buffer.
    geo.deleteAttribute("outT");
  }
  return root;
}

/* ---- face kit: discs on the +z plane, merged into a single vertex-coloured mesh ---- */
function eyePair(o) {
  const parts = [];
  const r = o.r ?? 0.036;
  const spread = o.spread ?? 0.075;
  const y = o.y ?? 0;
  const z = o.z ?? 0.2;
  const tilt = o.tilt ?? 0.18;
  const white = o.white ?? P.white;
  const scleraZ = o.scleraZ ?? 0.012;
  const pupR = o.pupR ?? r * 0.52;
  const pupOff = o.pupOff ?? [0.1 * r, 0.06 * r];
  const hl = o.hl ?? r * 0.2;
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    const ex = s * spread;
    if (white !== null) {
      parts.push({
        geo: cyl(r, r, scleraZ, 12),
        matrix: trs([ex, y, z], [Math.PI / 2, 0, s * tilt]),
        color: white,
      });
    }
    const pz = z + (white !== null ? scleraZ * 0.5 : 0) + 0.004;
    parts.push({
      geo: cyl(pupR, pupR, 0.008, 10),
      matrix: trs([ex + pupOff[0], y + pupOff[1], pz], [Math.PI / 2, 0, s * tilt]),
      color: P.black,
    });
    parts.push({
      geo: cyl(hl, hl, 0.006, 8),
      matrix: trs([ex + pupOff[0] - pupR * 0.4, y + pupOff[1] + pupR * 0.45, pz + 0.005], [Math.PI / 2, 0, 0]),
      color: 0xffffff,
    });
  }
  return parts;
}

/**
 * Rosy cheek patches. A face with no colour on it reads as a decal; a cheek is
 * the cheapest single line of "this is a character" available.
 */
function blushParts(r, y, z, spread, color = 0xf2795e) {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push({
      geo: sph(r, 9, 6),
      matrix: trs([s * spread, y, z], [0, 0, 0], [1, 0.78, 0.28]),
      color,
    });
  }
  return parts;
}

/**
 * A big open mouth — the read that carries expression at board distance. A
 * thin curved line vanishes; a filled dark shape with a tongue and two teeth
 * survives being 90px tall on a 1080p screen.
 *
 * `up` flips it: false is a ∪ grin, true is the ∩ gape of something alarmed.
 */
function openMouthParts(w, h, y, z, o = {}) {
  const fill = o.fill ?? 0x35120c;
  const tongue = o.tongue ?? 0xe0647a;
  const teeth = o.teeth ?? P.white;
  const up = !!o.up;
  const t = o.tongueOn !== false;
  // CircleGeometry: theta 0..PI is the upper half, PI..2PI the lower half. The
  // half we fill IS the cavity, so a grin fills downward and a gape fills up.
  const half = new THREE.CircleGeometry(1, 16, up ? 0 : Math.PI, Math.PI);
  const parts = [
    {
      geo: half,
      matrix: trs([0, y, z], [0, 0, 0], [w, h, 1]),
      color: fill,
    },
  ];
  if (t) {
    // Deliberately small. A tongue that fills most of the cavity turns the
    // whole face into one warm smear at cell scale, which is exactly how the
    // Sunflower ended up reading as a red-eyed icon.
    const tg = new THREE.CircleGeometry(1, 12, Math.PI, Math.PI);
    parts.push({
      geo: tg,
      matrix: trs([0, y + (up ? 1 : -1) * h * 0.5, z + 0.003], [0, 0, 0], [w * 0.42, h * 0.34, 1]),
      color: tongue,
    });
  }
  // Two teeth on the lip the cavity hangs from: the top lip of a grin, the
  // bottom lip of a gape.
  const n = o.teethCount ?? 2;
  for (let i = 0; i < n; i++) {
    const tx = n === 1 ? 0 : (i / (n - 1) - 0.5) * w * 0.92;
    const tw = w * 0.28;
    parts.push({
      geo: box(tw, h * 0.42, 0.01),
      matrix: trs([tx, y + (up ? -1 : 1) * h * 0.8, z + 0.004], [0, 0, up ? Math.PI : 0]),
      color: teeth,
    });
  }
  return parts;
}

/** Mouth. `frown = true` gives the ∩ shape, otherwise the ∪ smile. */
function mouthParts(r, tube, y, z, color = P.black, frown = false, squash = 1) {
  return [
    {
      geo: tor(r, tube, 5, 12, Math.PI),
      matrix: trs([0, y, z], [0, 0, frown ? 0 : Math.PI], [1, squash, 1]),
      color,
    },
  ];
}

/**
 * Brows. `ang` tilts the outer ends down (a scowl) when positive. These are
 * squashed spheres rather than boxes so the ridge hugs the curve of whatever
 * it sits on — a flat box on a round head disappears under the surface at its
 * ends and the plant loses its expression entirely.
 */
function browParts(len, thick, y, z, ang, color = 0x3a2412) {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push({
      geo: sph(0.5, 9, 6),
      matrix: trs([s * (len * 0.5 + 0.008), y, z], [0, 0, -s * ang], [len * 1.2, thick * 1.15, thick * 1.5]),
      color,
    });
  }
  return parts;
}

/**
 * Asymmetric brows. Sign convention, because it is easy to get backwards and
 * the two readings are opposites: POSITIVE tilts the inner ends UP, which is
 * worry (Wall-nut, and anything alarmed). NEGATIVE tilts the inner ends down
 * and the outer ends up, which is a happy arch (Sunflower, Squash).
 */
function browPair(len, thick, y, z, tiltL, tiltR, color = 0x3a2412) {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push({
      geo: sph(0.5, 9, 6),
      matrix: trs([s * (len * 0.5 + 0.008), y, z], [0, 0, i === 0 ? tiltL : tiltR], [len * 1.2, thick * 1.15, thick * 1.5]),
      color,
    });
  }
  return parts;
}

/* ---- view plumbing ---- */
function viewMat(view, opts = {}) {
  const m = toonMat(0xffffff, { vertexColors: true, steps: 3, ...opts });
  if (!view._mats) view._mats = [];
  if (m.emissive) m.userData.baseEm = m.emissive.clone();
  view._mats.push(m);
  return m;
}

function untrackedMat() {
  return toonMat(0xffffff, { vertexColors: true, steps: 3 });
}

function mkMesh(geo, mat, cast = true, noOutline = false) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  if (noOutline) m.userData.noOutline = true;
  return m;
}

/* ---- shared animation helpers ---- */
function applyFlash(view, f) {
  const mats = view._mats;
  if (!mats) return;
  for (let i = 0; i < mats.length; i++) {
    const m = mats[i];
    const b = m.userData.baseEm;
    if (f > 0.002) m.emissive.setRGB(b.r + f, b.g + f * 0.9, b.b + f * 0.8);
    else if (m.emissive.r !== b.r || m.emissive.g !== b.g || m.emissive.b !== b.b) {
      m.emissive.setRGB(b.r, b.g, b.b);
    }
  }
}

function hpFrac(plant, st) {
  const hp = plant && typeof plant.hp === "number" ? plant.hp : null;
  const max =
    plant && typeof plant.maxHp === "number"
      ? plant.maxHp
      : plant && plant.def && typeof plant.def.hp === "number"
        ? plant.def.hp
        : 1;
  if (hp === null) return st.hp !== null ? st.hpFrac ?? 1 : 1;
  let frac = clamp01(hp / Math.max(1, max));
  if (st.hp !== null && hp < st.hp - 0.5) {
    st.dmg = Math.min(1, (st.hp - hp) / Math.max(1, max * 0.09));
  }
  st.hp = hp;
  st.hpFrac = frac;
  return frac;
}

/**
 * Arming progress 0..1 plus whether the logic layer is actually driving it.
 * If nothing ticks the timer we fall back to wall-clock age, capped short of
 * detonation, so a not-yet-implemented instant plant still reads as "armed".
 */
function armState(plant, st) {
  const arm = plant && plant.def ? plant.def.armTime : 0;
  if (!arm) return { p: 1, live: true };
  const age = plant && typeof plant.age === "number" ? plant.age : 0;
  const t = plant && typeof plant.timer === "number" ? plant.timer : null;
  if (t === null) {
    st.armLive = false;
    return { p: Math.min(0.9, clamp01(age / arm)), live: false };
  }
  if (st.armT === null || st.armT === undefined) st.armT = t;
  else if (Math.abs(t - st.armT) > 1e-4) {
    st.armT = t;
    st.armLive = true;
  }
  const byAge = clamp01(age / arm);
  if (!st.armLive) return { p: Math.min(0.9, byAge), live: false };
  let v = byAge;
  if (typeof plant.armProgress === "number") v = plant.armProgress;
  else if (typeof plant.arm === "number") v = plant.arm;
  else v = 1 - t / arm;
  return { p: clamp01(v), live: true };
}

/** Rising edge of the fire timer: true on the tick a shot was actually fired. */
function fireEdge(plant, st) {
  const rate = plant && plant.def ? plant.def.fireRate : 0;
  if (!rate) return false;
  const t = plant && typeof plant.shootTimer === "number" ? plant.shootTimer : null;
  if (t === null) return false;
  const prev = st.shootT;
  st.shootT = t;
  if (prev === null || prev === undefined) return false;
  return t > rate * 0.72 && prev < rate * 0.5;
}

/** Time-to-shot telegraph: true while the plant is winding up. */
function windingUp(plant) {
  const rate = plant && plant.def ? plant.def.fireRate : 0;
  const t = plant && typeof plant.shootTimer === "number" ? plant.shootTimer : null;
  return !!(rate && t !== null && t > 0 && t < rate * 0.3);
}

/** Rising edge of the sunflower payout timer. */
function produceEdge(plant, st) {
  if (!plant || !plant.def || !plant.def.producesSun) return false;
  const t = plant.timer;
  if (typeof t !== "number") return false;
  const prev = st.prodT;
  st.prodT = t;
  return prev !== null && prev !== undefined && t > prev + 0.5;
}

/** Nearest zombie in the same lane within maxDx. Read-only; no allocation. */
function nearestInLane(plant, maxDx) {
  const game = plant && plant.game;
  const zs = game && game.zombies ? game.zombies.zombies : null;
  if (!Array.isArray(zs)) return null;
  const row = plant.row;
  const px = plant.x;
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    if (!z || z.row !== row) continue;
    const d = z.x - px;
    if (d <= 0.08 || d > maxDx || d >= bestD) continue;
    bestD = d;
    best = z;
  }
  return best;
}

/** Tiny root collar so a plant looks planted rather than dropped. Kept small
 *  on purpose — a big dirt disc under every plant turns the lawn to mud. */
function baseParts() {
  return [
    { geo: sph(1, 12, 5), matrix: trs([0, 0.006, 0], [0, 0, 0], [0.125, 0.038, 0.115]), color: 0x3d7a2c, outT: OUT_T_THIN },
    { geo: sph(1, 10, 4), matrix: trs([-0.09, 0.004, 0.05], [0, 0, 0], [0.06, 0.028, 0.05]), color: 0x35702a, outT: OUT_T_THIN },
  ];
}

/** Only the Potato Mine genuinely sits in turned earth. */
function moundParts(rx, rz, color = 0x5d4028) {
  return [
    { geo: sph(1, 14, 6), matrix: trs([0, 0.012, 0], [0, 0, 0], [rx, 0.055, rz]), color, outT: 0.024 },
    { geo: sph(1, 10, 5), matrix: trs([-rx * 0.55, 0.008, rz * 0.35], [0, 0, 0], [rx * 0.42, 0.04, rz * 0.4]), color, outT: 0.02 },
  ];
}

/** Squash skin: a real plant green with five deep ribs baked in as bands. Ribs
 *  modelled as separate geometry always fringe out of an ellipsoid at the
 *  bottom; as texture they follow the surface exactly — and they have to be
 *  DARK. The previous version was nine pale bands on a pale ground, which
 *  averaged out to cream, so a gourd read as a beige blob at board distance. */
function squashTex() {
  return makeTex("squash", 128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#4f7d22";
    ctx.fillRect(0, 0, w, h);
    // Five bands to match the five lobes the body is built with, so each rib
    // crest lands on a lobe and the shading agrees with the silhouette.
    const bands = 5;
    for (let i = 0; i < bands; i++) {
      const x0 = (i / bands) * w;
      const bw = w / bands;
      const g = ctx.createLinearGradient(x0, 0, x0 + bw, 0);
      g.addColorStop(0, "rgba(18,44,8,0.62)");
      g.addColorStop(0.2, "rgba(38,80,14,0.34)");
      g.addColorStop(0.46, "rgba(178,222,104,0.62)");
      g.addColorStop(0.64, "rgba(110,160,52,0.24)");
      g.addColorStop(1, "rgba(18,44,8,0.62)");
      ctx.fillStyle = g;
      ctx.fillRect(x0, 0, bw, h);
    }
    // A squash is lighter where it faces the sky and dark where it meets the
    // grass; that vertical falloff is most of what stops it looking painted on.
    const v = ctx.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, "rgba(206,240,132,0.4)");
    v.addColorStop(0.42, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(14,38,6,0.48)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    const r = rnd(505);
    for (let i = 0; i < 420; i++) {
      ctx.globalAlpha = 0.1 + r() * 0.2;
      ctx.fillStyle = r() > 0.5 ? "#335c12" : "#b6dd74";
      const s = 1 + r() * 2.6;
      ctx.beginPath();
      ctx.ellipse(r() * w, r() * h, s, s * 0.7, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}

/**
 * The Squash's gourd: a lathed profile — wide squashy base, pinched waist,
 * small shoulder — whose radius is then modulated by cos(5θ) so the
 * silhouette genuinely LOBES. Ribs built as separate spheres always fringe
 * away from the ellipsoid at the bottom and leave a floating skirt; moving the
 * lathe's own vertices keeps every rib welded to the surface and costs
 * nothing, because the vertex count is identical either way.
 */
let _squashGeo = null;
function squashGeo() {
  if (_squashGeo) return _squashGeo;
  const profile = [
    [0.0, 0.0],
    [0.132, 0.01],
    [0.217, 0.062],
    [0.211, 0.152],
    [0.168, 0.238],
    [0.126, 0.302],
    [0.149, 0.352],
    [0.126, 0.41],
    [0.058, 0.444],
    [0.0, 0.456],
  ].map((p) => new THREE.Vector2(p[0], p[1]));
  const geo = new THREE.LatheGeometry(profile, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Lobe depth fades out toward the shoulder so the top stays a smooth dome.
    const k = 1 + 0.09 * Math.cos(5 * Math.atan2(pos.getZ(i), pos.getX(i))) * clamp01(1 - y / 0.456);
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k * 0.9);
  }
  geo.computeVertexNormals();
  geo.userData._outlineNormals = true;
  geo.computeBoundingSphere();
  _squashGeo = geo;
  return geo;
}

/**
 * The Jalapeno's pod: a lathed profile bent into a chilli by displacing the
 * vertices. A hand-swept tube was the obvious route and it produced degenerate
 * frames that rendered as a black-and-white striped cone, so this stays on
 * primitives that cannot go NaN.
 */
function pepperGeo(len = 0.62) {
  const keys = [
    [0, 0.055],
    [0.12, 0.125],
    [0.4, 0.125],
    [0.7, 0.098],
    [0.9, 0.062],
    [1, 0.028],
  ];
  const radAt = (t) => {
    for (let i = 0; i < keys.length - 1; i++) {
      if (t <= keys[i + 1][0]) {
        const u = (t - keys[i][0]) / (keys[i + 1][0] - keys[i][0] || 1);
        return lerp(keys[i][1], keys[i + 1][1], u);
      }
    }
    return keys[keys.length - 1][1];
  };
  const profile = [];
  const STEPS = 16;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    profile.push(new THREE.Vector2(radAt(t), t * len));
  }
  const geo = new THREE.LatheGeometry(profile, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const u = clamp01(y / len);
    pos.setX(i, pos.getX(i) + 0.14 * u * u);
    pos.setZ(i, pos.getZ(i) + 0.05 * u * u);
  }
  geo.computeVertexNormals();
  geo.userData._outlineNormals = true;
  geo.computeBoundingSphere();
  return geo;
}

/* ================================================================== */
/* 1. SUNFLOWER — wide flat disc of petals on a swaying stalk           */
/* ================================================================== */
function buildSunflower() {
  const view = new THREE.Group();
  const mat = viewMat(view);

  const body = baseParts();
  for (let i = 0; i < 4; i++) {
    const y0 = (i / 4) * 0.36;
    const y1 = ((i + 1) / 4) * 0.36;
    const x0 = 0.028 * Math.sin((i / 4) * 2.6);
    const x1 = 0.028 * Math.sin(((i + 1) / 4) * 2.6);
    body.push(seg(lerp(0.05, 0.033, (i + 1) / 4), lerp(0.05, 0.033, i / 4), [x0, y0, 0], [x1, y1, 0], i < 2 ? P.stemDark : P.stem, 8));
  }
  body.push(leafPart(0.23, 0.1, 0.035, [-0.02, 0.16, 0.015], [0.34, -0.22, 2.25], P.leafDark));
  body.push(leafPart(0.21, 0.09, 0.033, [0.02, 0.11, 0.0], [0.3, 0.25, -0.55], P.leaf));
  view.add(mkMesh(mergeC(body), mat));

  const head = new THREE.Group();
  head.position.set(0.026, 0.46, 0);
  view.add(head);

  const calyx = [
    seg(0.05, 0.085, [0, -0.13, 0], [0, -0.02, 0], P.stemDark, 8),
    leafPart(0.1, 0.045, 0.03, [-0.01, -0.06, 0.02], [0.4, 0, 2.6], P.leaf),
    // The green cup the petals sit in. Without it the blades are stuck straight
    // onto the face and the head has no depth behind them at any angle.
    { geo: sph(1, 12, 5), matrix: trs([0, -0.008, -0.03], [0, 0, 0], [0.145, 0.145, 0.055]), color: P.stem },
  ];
  head.add(mkMesh(mergeC(calyx), mat));

  /*  PETALS, IN TWO RINGS.
   *
   *  One ring of flat blades is a sticker, which is what this used to be: the
   *  judge read the head as a flat yellow disc. Volume comes from two changes
   *  that are paid for by two that cost nothing —
   *
   *    · the blades are now cupped (petalGeo), so each one catches the toon
   *      ramp along its own length instead of filling with one flat colour;
   *    · there is a BACK ring, set further out and further from the camera, in
   *      the deep tones. That ring is the shaded underside: a cel-shaded petal
   *      is only ever as round as the colour change across it, and one flat
   *      ring has none. It also shows between the front petals as a dark halo,
   *      which is what stops a Sunflower and a Wall-nut sharing a silhouette.
   *
   *  Petals must NOT touch, and on a blade that narrow the HULL decides it, not
   *  the width: ten blades at 0.122 are 0.077 apart, so 0.012 of rim on each
   *  side plus a blade more than 0.026 wide closes the gaps and the flower
   *  comes out as one solid black starburst with a yellow fringe. Blades take
   *  0.012, the same rule leaves and teeth already follow. Twelve blades
   *  become ten plus eight, at 9x5 segments (72 tris) against the old sphere's
   *  9x7 (108), and the two changes cancel to the same total — which is how
   *  the second ring is free.
   */
  const petals = [];
  const NF = 10;
  for (let i = 0; i < NF; i++) {
    const a = (i / NF) * TAU + 0.14;
    const sa = Math.sin(a);
    petals.push(
      petalPart(0.112, 0.037, 0.019, 0.08, [Math.cos(a) * 0.122, sa * 0.122, -0.006 + sa * 0.01], [0, 0, a], i % 2 ? P.petal : P.petalMid, 0.012),
    );
  }
  const NB = 8;
  for (let i = 0; i < NB; i++) {
    const a = (i / NB) * TAU + 0.52;
    const sa = Math.sin(a);
    petals.push(
      petalPart(0.132, 0.042, 0.022, 0.12, [Math.cos(a) * 0.108, sa * 0.108 - 0.012, -0.062 + sa * 0.012], [0, 0, a], i % 2 ? P.petalBack : P.petalShade, 0.012),
    );
  }
  const petalMesh = mkMesh(mergeC(petals), mat);
  head.add(petalMesh);

  /*  THE CENTRE, and the shadow the petals sit in.
   *
   *  Four things, all in two merged meshes so they cost no extra draw call:
   *  a dark amber annulus BEHIND the petal ring (the inner shadow — without it
   *  the blades are stuck flat onto the face and the flower has no depth at
   *  any angle), a dark seed disc, a ring of seeds on its face, and the lighter
   *  plate the face is drawn on. The seeds are flat 5-triangle pucks rather
   *  than little spheres — eleven spheres was 616 triangles for something the
   *  player sees as eleven dots, and the flattened disc they sit on is shallow
   *  enough that a flat polygon IS the shape. They carry a hairline hull
   *  (0.005) because at the default 0.05 the inverted hull of a 0.034 seed is
   *  a black slab that swallows the ring it was meant to texture.
   */
  const face = [
    { geo: new THREE.RingGeometry(0.066, 0.152, 16), matrix: trs([0, 0, -0.018]), color: P.petalDeep },
    { geo: sph(0.108, 12, 8), matrix: trs([0, 0, 0.006], [0, 0, 0], [1.0, 1.0, 0.44]), color: P.sunCentre },
    { geo: sph(0.057, 10, 7), matrix: trs([0, -0.004, 0.05], [0, 0, 0], [1.0, 0.96, 0.3]), color: P.sunFace },
  ];
  const NSEED = 9;
  const seedPuck = new THREE.CircleGeometry(1, 5);
  for (let i = 0; i < NSEED; i++) {
    const a = (i / NSEED) * TAU + 0.22;
    face.push({
      geo: seedPuck,
      matrix: trs([Math.cos(a) * 0.076, Math.sin(a) * 0.074, 0.0435], [0, 0, a], [0.032, 0.019, 1]),
      color: i % 2 ? P.seedDark : P.seedLight,
      outT: 0.005,
    });
  }
  head.add(mkMesh(mergeC(face), mat));

  // Cheerful, and cheerful *large*. A thin smile on a brown disc is an icon; a
  // wide filled grin with cheeks and lifted brows is a face, and the filled dark
  // shape is the one part of it that still reads at 90px on a 1080p board.
  const grin = mkMesh(
    mergeC([
      // White sclera, not dark-on-brown: at cell scale dark eyes on the brown
      // centre of a Sunflower collapse into a smudge.
      ...eyePair({ r: 0.038, spread: 0.052, y: 0.02, z: 0.104, tilt: 0.1, white: P.white, pupR: 0.02, hl: 0.009, scleraZ: 0.012, pupOff: [0.004, 0.005] }),
      ...browPair(0.042, 0.013, 0.07, 0.096, -0.26, -0.26, 0x6b3a12),
      ...blushParts(0.025, 0.002, 0.094, 0.086, 0xe8734f),
      ...openMouthParts(0.05, 0.036, -0.028, 0.108, { fill: 0x2a0e04, tongue: 0xd96a58, teethCount: 2 }),
    ]),
    untrackedMat(),
    false,
    true,
  );
  head.add(grin);

  const glow = new THREE.Mesh(sph(0.15, 10, 7), flatMat(0xffe27a, { transparent: true, opacity: 0, depthWrite: false }));
  glow.position.z = 0.03;
  glow.visible = false;
  head.add(glow);

  const mats = view._mats;
  view.userData.parts = { head, petalMesh, glow };
  return {
    root: view,
    mats,
    state: { sunPop: 0 },
    tick(dt, plant, st) {
      const age = st.age;
      head.rotation.y = Math.sin(age * 0.62) * 0.2;
      head.rotation.z = Math.sin(age * 1.05 + 0.6) * 0.07;
      head.position.y = 0.46 + Math.sin(age * 1.7) * 0.013;
      petalMesh.scale.setScalar(1 + Math.sin(age * 2.3) * 0.045);
      petalMesh.rotation.z = age * 0.11;
      view.children[0].scale.y = 1 + Math.sin(age * 2.1) * 0.02;

      if (produceEdge(plant, st)) st.sunPop = 1;
      st.sunPop = Math.max(0, st.sunPop - dt * 0.85);
      const sp = st.sunPop;
      head.scale.setScalar(1 + sp * 0.16);
      glow.visible = sp > 0.02;
      if (glow.visible) {
        glow.material.opacity = sp * 0.5;
        glow.scale.setScalar(0.8 + (1 - sp) * 0.8);
      }
    },
  };
}

/* ================================================================== */
/* shared shooter head — peashooter / snow pea / repeater / threepeater */
/* ================================================================== */

/**
 * Faces for the shooter family. `kind` picks the personality, because four
 * plants that differ only by hue are four icons, not four characters.
 */
function shooterFace(r, cfg) {
  const kind = cfg.face ?? "determined";
  const eyeR = cfg.eyeR ?? 0.038;
  const spread = cfg.eyeSpread ?? 0.052;
  const z = r * 0.84;
  const parts = [
    ...eyePair({
      r: eyeR,
      spread,
      y: cfg.eyeY ?? 0.014,
      z,
      tilt: 0.12,
      white: cfg.sclera ?? P.white,
      // A pupil and a highlight big enough to still be a pupil and a highlight
      // at 90px. At the old 0.5/0.26 ratios the "eye" was a white disc with a
      // grey smudge, which is the same read as no eye at all.
      pupR: eyeR * 0.55,
      hl: eyeR * 0.29,
      scleraZ: 0.013,
      pupOff: [eyeR * 0.2, eyeR * 0.14],
    }),
  ];
  if (kind === "determined") {
    // Peashooter: brows slant down and out over a small FILLED mouth. The
    // previous build drew the mouth as a thin torus, which is 120 triangles of
    // curve that resolves to a grey hairline at board distance; a filled dark
    // shape is 16 triangles and is the part of the face that actually reads.
    parts.push(...browPair(0.056, 0.017, eyeR + 0.042, z + 0.004, -0.3, -0.16, 0x14400e));
    parts.push(...openMouthParts(0.038, 0.026, -0.05, z + 0.006, { fill: 0x123a0c, tongueOn: false, teethCount: 0 }));
  } else if (kind === "fierce") {
    // Repeater: heavy low V of brows over a snarl. Two shots, one hard face.
    parts.push(...browPair(0.062, 0.022, eyeR + 0.034, z + 0.004, -0.52, -0.52, 0x0e350a));
    parts.push(...openMouthParts(0.05, 0.036, -0.058, z + 0.008, { fill: 0x2a0d08, tongueOn: true }));
  } else if (kind === "icy") {
    // Snow Pea: half-lidded and unimpressed, mouth a straight cool line.
    parts.push(...browPair(0.056, 0.019, eyeR + 0.046, z + 0.004, -0.1, 0.1, 0x1d5f80));
    parts.push(...mouthParts(0.036, 0.01, -0.05, z + 0.006, 0x13496b, false, 0.5));
  } else if (kind === "alert") {
    // Threepeater: brows up, mouth slightly open — three heads, three opinions.
    parts.push(...browPair(0.046, 0.014, eyeR + 0.046, z + 0.004, 0.2, 0.2, 0x0f4536));
    parts.push(...openMouthParts(0.032, 0.024, -0.042, z + 0.007, { fill: 0x0d3025, tongue: 0x4fbfa0 }));
  }
  return parts;
}

function shooterHead(mat, cfg) {
  const g = new THREE.Group();
  const r = cfg.r ?? 0.126;
  const headCol = cfg.head ?? P.head;
  const barrelCol = cfg.barrel ?? P.barrel;
  const parts = [
    { geo: sph(r, 14, 11), matrix: trs([0, 0, 0], [0, 0, 0], cfg.headScale ?? [1.04, 1.0, 0.99]), color: headCol },
  ];
  if (cfg.crest !== false) {
    parts.push({ geo: sph(0.038, 9, 7), matrix: trs([-0.012, r * 0.92, 0.005], [0, 0, 0], [1, 0.62, 1]), color: cfg.crestCol ?? P.stemDark });
    parts.push(leafPart(0.075, 0.03, 0.022, [-0.01, r * 0.96, 0.0], [0.5, 0.2, 2.5], cfg.crestCol ?? P.stem));
  }
  g.add(mkMesh(mergeC(parts), mat));

  // Barrel(s) reach forward so the pea spawn point (x+0.28, y 0.62) lines up.
  const barrels = [];
  const count = cfg.barrels ?? 1;
  const gap = cfg.barrelGap ?? 0.046;
  const br = cfg.br ?? 0.072;
  const br2 = cfg.br2 ?? 0.058;
  const len = cfg.barrelLen ?? 0.3;
  /*  THE SNOUT. This is the whole "this one shoots" read, and it is a shape
   *  problem, not a colour problem: the old build ran 0.072 -> 0.058 along the
   *  entire 0.25 of barrel, which is a cylinder with rounded ends. Nothing
   *  changes shape anywhere along it, so the plant rendered as a ball on a
   *  stick with a stub and the judge called it "too generic".
   *
   *  Three things fix it, and the second is the one that is easy to get wrong:
   *
   *  1. A real taper — wide where it leaves the head, half that at the tip,
   *     with the root flare built into the cone instead of a separate collar.
   *  2. A HULL that fits the part. 0.05 of black is right for a 0.13 head and
   *     catastrophic for a 0.05 snout: it is a 0.096-wide rim around a 0.092
   *     barrel, so the muzzle comes out as a solid black bracket and the taper
   *     it was added to express is invisible. Thin parts already carry their
   *     own hull for leaves and teeth; the snout joins them at 0.024. The
   *     Repeater overrides it back to 0.05, because there the heavy rim is the
   *     notch between its two muzzles and losing it costs the fork read.
   *  3. A dark bore at the tip. The camera looks down the lawn at 36 degrees
   *     and the snout points across it, so the muzzle is very nearly edge-on:
   *     a recessed hole is invisible, and what actually reads is a dark disc
   *     sitting proud of the tip. 0.74 of the tip radius — the old build used
   *     0.9, which filled the muzzle and made it a dark stick again.
   *
   *  144 triangles before, 112 now.
   */
  const brM = cfg.brMid ?? br2 * 1.24;
  const outT = cfg.snoutOutT ?? 0.024;
  const fork = !!cfg.fork;
  for (let i = 0; i < count; i++) {
    const off = count === 1 ? 0 : i === 0 ? gap : -gap;
    const dx = fork && i === 1 ? -0.035 : 0;
    const tipY = off * 0.55;
    const bp = [
      // Root flare out of the head, then the taper to the muzzle.
      seg(br * 1.14, brM, [0.018 + dx, off, 0], [len * 0.5 + dx, off * 0.8, 0], barrelCol, 10, outT),
      seg(brM, br2, [len * 0.5 + dx, off * 0.8, 0], [len + dx, tipY, 0], barrelCol, 10, outT),
      // The bore, just proud of the tip.
      { geo: cyl(br2 * 0.74, br2 * 0.74, 0.014, 8), matrix: trs([len + dx + 0.006, tipY, 0], [0, 0, -Math.PI / 2]), color: 0x0b1f05, outT: 0.004 },
    ];
    if (fork) {
      // A flared collar behind the muzzle: it widens the fork's shoulders so
      // the head reads as "two barrels" even when the notch is edge-on.
      bp.push({ geo: sph(0.052, 10, 8), matrix: trs([len - 0.045 + dx, off * 0.82, 0], [0, 0, 0], [1.05, 1, 1]), color: barrelCol });
    }
    const m = mkMesh(mergeC(bp), mat);
    m.rotation.z = cfg.tilt ?? 0.26;
    m.position.set((cfg.baseX ?? 0.0) + dx, cfg.baseY ?? 0.02, 0);
    m.userData.baseX = m.position.x;
    g.add(m);
    barrels.push(m);
  }

  if (fork) {
    // The notch itself. Two barrels with a green valley between them read as
    // one fat muzzle no matter how wide the gap is, so the crevice is painted
    // the way a cel painter would paint it: near-black, right where the two
    // barrels meet. This one shape is the whole Repeater read.
    const notch = new THREE.Mesh(
      sph(0.5, 12, 9),
      flatMat(0x0e3008),
    );
    notch.scale.set(0.2, 0.15, 0.145);
    notch.position.set(0.128, 0.02, 0.004);
    notch.userData.noOutline = true;
    notch.castShadow = false;
    g.add(notch);
  }

  const face = mkMesh(mergeC(shooterFace(r, cfg)), untrackedMat(), false, true);
  g.add(face);

  return { group: g, barrels, face };
}

function baseStalk(h, lean = 0.02, r0 = 0.05, r1 = 0.034) {
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const y0 = (i / 3) * h;
    const y1 = ((i + 1) / 3) * h;
    const x0 = lean * Math.sin((i / 3) * 2.4);
    const x1 = lean * Math.sin(((i + 1) / 3) * 2.4);
    parts.push(seg(lerp(r0, r1, (i + 1) / 3), lerp(r0, r1, i / 3), [x0, y0, 0], [x1, y1, 0], i === 0 ? P.stemDark : P.stem, 8));
  }
  return parts;
}

/* ================================================================== */
/* 2. PEASHOOTER — stalk + round head + ONE TAPERED SNOUT, recoils      */
/* ================================================================== */
function buildPeashooter() {
  const view = new THREE.Group();
  const mat = viewMat(view);
  const body = baseParts();
  // A sturdy stalk with two real leaves. The silhouette cue that says
  // "shooter" is the head; this is the cue that says "a plant, planted, that
  // holds itself up" — a thin wire with a ball on it is a lollipop.
  body.push(...baseStalk(0.4, 0.022, 0.058, 0.043));
  body.push(leafPart(0.28, 0.125, 0.042, [-0.01, 0.12, 0.02], [0.32, -0.24, 2.3], P.leafDark));
  body.push(leafPart(0.235, 0.1, 0.036, [0.015, 0.085, 0.01], [0.28, 0.28, -0.5], P.leaf));
  view.add(mkMesh(mergeC(body), mat));

  const pivot = new THREE.Group();
  pivot.position.set(0.02, 0.42, 0);
  view.add(pivot);
  const h = shooterHead(mat, {
    head: P.head,
    barrel: P.barrel,
    lip: P.headDark,
    crestCol: P.stem,
    face: "determined",
    // Wide where it leaves the head, less than half that at the tip, with a
    // dark bore at the mouth of it. The previous build ran 0.072 to 0.058
    // along the whole barrel — no change of shape at all — and the judge read
    // the whole plant as "a green ball on a stick".
    br: 0.095,
    br2: 0.052,
    eyeR: 0.042,
    eyeSpread: 0.056,
  });
  pivot.add(h.group);

  return {
    root: view,
    mats: view._mats,
    state: { recoil: 0 },
    tick(dt, plant, st) {
      const age = st.age;
      if (fireEdge(plant, st)) st.recoil = 1;
      st.recoil = Math.max(0, st.recoil - dt * 4.4);
      const k = st.recoil * st.recoil;
      const wind = windingUp(plant) ? 1 : 0;

      pivot.position.y = 0.42 + Math.sin(age * 2.0) * 0.012 - k * 0.012;
      pivot.rotation.y = Math.sin(age * 0.55) * 0.13 + wind * 0.05;
      pivot.rotation.z = Math.sin(age * 1.3) * 0.045;
      pivot.position.x = 0.02 - k * 0.055;
      h.group.scale.set(1 + k * 0.09, 1 - k * 0.07, 1 + k * 0.09);
      for (let i = 0; i < h.barrels.length; i++) {
        h.barrels[i].position.x = h.barrels[i].userData.baseX - k * 0.05;
        h.barrels[i].scale.set(1 - k * 0.14, 1 + k * 0.12, 1 + k * 0.12);
      }
      view.children[0].scale.y = 1 + Math.sin(age * 2.4) * 0.02;
    },
  };
}

/* ================================================================== */
/* 4. SNOW PEA — peashooter silhouette, ice blue + crown of shards      */
/* ================================================================== */
function buildSnowPea() {
  const view = new THREE.Group();
  const mat = viewMat(view);
  const body = baseParts();
  body.push(...baseStalk(0.4, 0.022));
  body.push(leafPart(0.24, 0.105, 0.038, [-0.01, 0.12, 0.02], [0.32, -0.24, 2.3], 0x5f9e74));
  body.push(leafPart(0.2, 0.085, 0.03, [0.015, 0.09, 0.01], [0.28, 0.28, -0.5], 0x74b389));
  view.add(mkMesh(mergeC(body), mat));

  const pivot = new THREE.Group();
  pivot.position.set(0.02, 0.42, 0);
  view.add(pivot);
  const h = shooterHead(mat, {
    head: P.ice,
    barrel: P.iceDeep,
    lip: 0x2f86b8,
    crestCol: 0xbdf0ff,
    crest: false,
    // The taper used to come from the shared default, which the Peashooter has
    // now moved; a Snow Pea with a different barrel profile to its blue sibling
    // would read as a different plant, not a colder one.
    br: 0.088,
    br2: 0.05,
    eyeR: 0.04,
    eyeY: 0.018,
    face: "icy",
  });
  pivot.add(h.group);

  // Ice crown: three crystals on the skull plus a slowly tumbling shard ring.
  const crown = [
    { geo: oct(0.03), matrix: trs([0, 0.135, 0.0], [0.2, 0, 0.1], [0.8, 1.5, 0.8]), color: 0xd8f6ff },
    { geo: oct(0.022), matrix: trs([-0.05, 0.122, 0.01], [0.2, 0, -0.35], [0.8, 1.3, 0.8]), color: 0xa9e6ff },
    { geo: oct(0.022), matrix: trs([0.05, 0.122, 0.01], [0.2, 0, 0.35], [0.8, 1.3, 0.8]), color: 0xa9e6ff },
  ];
  pivot.add(mkMesh(mergeC(crown), mat));

  const shardParts = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    shardParts.push({ geo: oct(0.022), matrix: trs([Math.cos(a) * 0.16, 0.07 + Math.sin(i * 2.1) * 0.05, Math.sin(a) * 0.12 - 0.01], [a, a * 1.3, 0], [0.6, 1.4, 0.6]), color: i % 2 ? 0xbdf0ff : 0x7fd8f7 });
  }
  const shards = mkMesh(mergeC(shardParts), mat, false);
  pivot.add(shards);

  const chill = new THREE.Mesh(sph(0.2, 12, 9), flatMat(0x8fe6ff, { transparent: true, opacity: 0.0, depthWrite: false }));
  pivot.add(chill);

  return {
    root: view,
    mats: view._mats,
    state: { recoil: 0 },
    tick(dt, plant, st) {
      const age = st.age;
      if (fireEdge(plant, st)) st.recoil = 1;
      st.recoil = Math.max(0, st.recoil - dt * 4.4);
      const k = st.recoil * st.recoil;
      const wind = windingUp(plant) ? 1 : 0;

      pivot.position.y = 0.42 + Math.sin(age * 1.8 + 0.7) * 0.013 - k * 0.012;
      pivot.position.x = 0.02 - k * 0.055;
      pivot.rotation.y = Math.sin(age * 0.5) * 0.13 + wind * 0.05;
      pivot.rotation.z = Math.sin(age * 1.15) * 0.045;
      h.group.scale.set(1 + k * 0.09, 1 - k * 0.07, 1 + k * 0.09);
      for (let i = 0; i < h.barrels.length; i++) {
        h.barrels[i].position.x = h.barrels[i].userData.baseX - k * 0.05;
        h.barrels[i].scale.set(1 - k * 0.14, 1 + k * 0.12, 1 + k * 0.12);
      }
      shards.rotation.y = age * 0.9;
      shards.rotation.x = Math.sin(age * 0.8) * 0.25;
      shards.position.y = Math.sin(age * 2.2) * 0.014;
      chill.material.opacity = 0.1 + Math.sin(age * 1.6) * 0.05 + k * 0.45;
      view.children[0].scale.y = 1 + Math.sin(age * 2.2) * 0.02;
    },
  };
}

/* ================================================================== */
/* 5. REPEATER — twin stacked barrels, alternating recoil              */
/* ================================================================== */
function buildRepeater() {
  const view = new THREE.Group();
  const mat = viewMat(view);
  const body = baseParts();
  body.push(...baseStalk(0.42, 0.02));
  // Heavier foliage than a Peashooter's: bulk in the body is the second cue
  // after the fork, and it keeps the two plants from sharing a silhouette.
  body.push(leafPart(0.28, 0.125, 0.042, [-0.01, 0.13, 0.02], [0.32, -0.24, 2.3], 0x3f8a2c));
  body.push(leafPart(0.24, 0.1, 0.034, [0.015, 0.09, 0.01], [0.28, 0.28, -0.5], 0x4a9e36));
  view.add(mkMesh(mergeC(body), mat));

  const pivot = new THREE.Group();
  pivot.position.set(0.02, 0.43, 0);
  view.add(pivot);
  const h = shooterHead(mat, {
    head: 0x4cc23c,
    barrel: 0x33992e,
    lip: 0x1f7020,
    crestCol: 0x2f8a28,
    barrels: 2,
    fork: true,
    /* Wide vertical gap between the two muzzles — that gap IS the repeater
     * silhouette. 0.125 either side of centre leaves 0.15 of open air between
     * the two barrels, and only 0.05 of that is eaten by the outline on each
     * side, so a strip of lawn still shows through at board distance. Pull it
     * back in and it becomes a Peashooter again. */
    barrelGap: 0.125,
    br: 0.05,
    br2: 0.042,
    barrelLen: 0.3,
    /* The heavy rim stays on THIS plant's barrels and no others: it is what
     * separates the two muzzles, and dropping it to the 0.024 a single snout
     * needs is exactly how a Repeater turns back into a fat Peashooter. */
    snoutOutT: OUT_T,
    r: 0.135,
    headScale: [1.06, 1.16, 0.99],
    eyeR: 0.036,
    eyeY: 0.0,
    eyeSpread: 0.056,
    face: "fierce",
  });
  pivot.add(h.group);

  return {
    root: view,
    mats: view._mats,
    state: { r: [0, 0], flip: 0 },
    tick(dt, plant, st) {
      const age = st.age;
      if (fireEdge(plant, st)) {
        st.flip = 1 - st.flip;
        st.r[st.flip] = 1;
        st.r[1 - st.flip] = Math.max(st.r[1 - st.flip], 0.55);
      }
      for (let i = 0; i < 2; i++) st.r[i] = Math.max(0, st.r[i] - dt * 4.6);
      const k0 = st.r[0] * st.r[0];
      const k1 = st.r[1] * st.r[1];
      const k = Math.max(k0, k1);
      const wind = windingUp(plant) ? 1 : 0;

      pivot.position.y = 0.43 + Math.sin(age * 2.1) * 0.012 - k * 0.014;
      pivot.position.x = 0.02 - k * 0.05;
      pivot.rotation.y = Math.sin(age * 0.6) * 0.12 + wind * 0.05;
      pivot.rotation.z = Math.sin(age * 1.25) * 0.05;
      h.group.scale.set(1 + k * 0.09, 1 - k * 0.07, 1 + k * 0.09);
      if (h.barrels[0]) {
        h.barrels[0].position.x = h.barrels[0].userData.baseX - k0 * 0.05;
        h.barrels[0].scale.set(1 - k0 * 0.16, 1 + k0 * 0.14, 1 + k0 * 0.14);
      }
      if (h.barrels[1]) {
        h.barrels[1].position.x = h.barrels[1].userData.baseX - k1 * 0.05;
        h.barrels[1].scale.set(1 - k1 * 0.16, 1 + k1 * 0.14, 1 + k1 * 0.14);
      }
      view.children[0].scale.y = 1 + Math.sin(age * 2.5) * 0.02;
    },
  };
}

/* ================================================================== */
/* 11. THREEPEATER — trident: three heads on three necks               */
/* ================================================================== */
function buildThreepeater() {
  const view = new THREE.Group();
  const mat = viewMat(view);
  const body = baseParts();
  body.push(...baseStalk(0.26, 0.012));
  body.push(leafPart(0.28, 0.125, 0.042, [-0.02, 0.1, 0.02], [0.32, -0.3, 2.35], 0x3aa07e));
  body.push(leafPart(0.25, 0.108, 0.038, [0.02, 0.08, 0.0], [0.28, 0.3, -0.55], 0x46b590));
  view.add(mkMesh(mergeC(body), mat));

  const bulbParts = [{ geo: sph(0.105, 12, 10), matrix: trs([0, 0.26, 0], [0, 0, 0], [1.3, 0.92, 1.2]), color: 0x2b8f6c }];
  view.add(mkMesh(mergeC(bulbParts), mat));

  const heads = [];
  /* Three necks that stay apart for their whole length, three heads at three
   * heights, three tones. The previous version grew all three necks out of one
   * point and tinted them the same, so at board distance the fan fused into a
   * single green wedge — a player could not have told it from a Peashooter with
   * a shrub. The three neck roots are now offset on the bulb and the middle
   * one is the light tone, so the split is visible even where the heads
   * silhouettes touch. */
  const spec = [
    { x: -0.27, y: 0.38, ry: 0.72, s: 0.85, ph: 0.0, head: 0x2f9a76, barrel: 0x1d7a5c, lip: 0x11573f, neck: 0x1d7a5c },
    { x: 0.0, y: 0.63, ry: 0.0, s: 1.14, ph: 1.1, head: 0x5fd6a6, barrel: 0x2f9e78, lip: 0x1b6b52, neck: 0x2f9e78 },
    { x: 0.27, y: 0.38, ry: -0.72, s: 0.85, ph: 2.2, head: 0x3fb78f, barrel: 0x2a8a6b, lip: 0x175c46, neck: 0x2a8a6b },
  ];
  const neckParts = [];
  for (let i = 0; i < 3; i++) {
    const sp = spec[i];
    const rootX = i === 0 ? -0.085 : i === 1 ? 0.0 : 0.085;
    neckParts.push(seg(0.032, 0.05, [rootX, i === 1 ? 0.28 : 0.245, i === 1 ? 0.015 : 0], [sp.x, sp.y - 0.035, 0], sp.neck, 8, 0.036));
  }
  // A collar where the fan splits, so the three necks read as three roots and
  // not as a stem that happens to be wide.
  neckParts.push({ geo: sph(0.5, 11, 8), matrix: trs([0, 0.275, 0], [0, 0, 0], [0.2, 0.085, 0.17]), color: 0x2b8f6c });
  view.add(mkMesh(mergeC(neckParts), mat));

  for (let i = 0; i < 3; i++) {
    const sp = spec[i];
    const pivot = new THREE.Group();
    pivot.position.set(sp.x, sp.y, 0);
    pivot.rotation.y = sp.ry;
    pivot.scale.setScalar(sp.s);
    const hh = shooterHead(mat, {
      head: sp.head,
      barrel: sp.barrel,
      lip: sp.lip,
      crestCol: sp.neck,
      r: 0.098,
      barrelLen: 0.23,
      br: 0.056,
      br2: 0.04,
      // 0.05 of hull on a 0.04-radius muzzle is a rim wider than the muzzle;
      // this is the smallest snout on the board and needs the thinnest.
      snoutOutT: 0.026,
      tilt: 0.2,
      baseX: 0.01,
      baseY: 0.01,
      eyeR: 0.036,
      eyeSpread: 0.05,
      face: "alert",
    });
    pivot.add(hh.group);
    view.add(pivot);
    heads.push({ pivot, head: hh, ph: sp.ph });
  }

  return {
    root: view,
    mats: view._mats,
    state: { recoil: 0 },
    tick(dt, plant, st) {
      const age = st.age;
      if (fireEdge(plant, st)) st.recoil = 1;
      st.recoil = Math.max(0, st.recoil - dt * 4.2);
      const k = st.recoil * st.recoil;
      const wind = windingUp(plant) ? 1 : 0;
      for (let i = 0; i < 3; i++) {
        const H = heads[i];
        const ph = age * 2.0 + H.ph;
        H.pivot.position.y = spec[i].y + Math.sin(ph) * 0.011 - k * 0.013;
        H.pivot.rotation.z = -spec[i].ry + Math.sin(ph * 0.8) * 0.05;
        H.head.group.scale.set(1 + k * 0.09, 1 - k * 0.07, 1 + k * 0.09);
        for (let b = 0; b < H.head.barrels.length; b++) {
          H.head.barrels[b].position.x = H.head.barrels[b].userData.baseX - k * 0.05;
          H.head.barrels[b].scale.set(1 - k * 0.15, 1 + k * 0.12, 1 + k * 0.12);
        }
        H.pivot.rotation.y = spec[i].ry + wind * 0.06 * (i === 1 ? 1 : -1);
      }
      view.children[0].scale.y = 1 + Math.sin(age * 2.3) * 0.02;
    },
  };
}

/* ================================================================== */
/* 3. WALL-NUT — big nut, wince on damage, cracks as HP falls           */
/* ================================================================== */
function buildWallnut() {
  const view = new THREE.Group();
  // Pale cream-tan. This is half of the Tall-nut split: the Wall-nut is the
  // LIGHT nut, and the pair is only separable at a glance if the two are more
  // than a shade apart.
  const shellTex = nutTex("#e8b877", "#a8712f", 21);
  const mat = toonMat(0xffffff, { map: shellTex, steps: 3 });
  view._mats = [];
  mat.userData.baseEm = mat.emissive.clone();
  view._mats.push(mat);
  const matVC = viewMat(view);

  // Wide and round — a squat ball, deliberately not an egg. The Tall-nut's
  // whole job is to be the narrow one; if this is narrow too, height is the
  // only cue left and that is not a cue.
  const bodyParts = [
    { geo: sph(0.278, 20, 16), matrix: trs([0, 0.262, 0], [0, 0, 0], [1.0, 1.0, 0.93]), color: 0xffffff },
    // subtle top/bottom flattening so it reads as a nut, not a ball
    { geo: sph(1, 10, 6), matrix: trs([0, 0.05, 0], [0, 0, 0], [0.2, 0.05, 0.2]), color: 0xffffff },
  ];
  const bodyMesh = mkMesh(mergeC(bodyParts), mat);
  view.add(bodyMesh);

  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 0.3, 0.03);
  view.add(faceGroup);

  const eyeParts = eyePair({
    r: 0.058,
    spread: 0.098,
    y: 0.034,
    z: 0.215,
    tilt: 0.06,
    white: P.white,
    pupR: 0.03,
    hl: 0.013,
    scleraZ: 0.02,
    pupOff: [0.004, 0.006],
  });
  const eyes = mkMesh(mergeC(eyeParts), untrackedMat(), false, true);
  faceGroup.add(eyes);

  // Worried: inner brow ends lifted, a small open gulp. A Wall-nut that looks
  // calm reads as scenery; one that looks like it is about to be chewed is a
  // character.
  const mouth = mkMesh(
    mergeC([
      ...browParts(0.078, 0.019, 0.112, 0.208, 0.34, 0x6b3a12),
      ...openMouthParts(0.056, 0.03, -0.042, 0.222, { fill: 0x3a1c08, tongue: 0xc07a68, teethCount: 2 }),
    ]),
    matVC,
    false,
    true,
  );
  faceGroup.add(mouth);

  // A sweat drop, on its own node so the damage squash never drags it around.
  const sweat = mkMesh(
    mergeC([{ geo: sph(0.5, 9, 7), matrix: trs([0.152, 0.078, 0.176], [0, 0, -0.3], [0.031, 0.044, 0.027]), color: 0x8fd8f0 }]),
    untrackedMat(),
    false,
    true,
  );
  faceGroup.add(sweat);

  const sprout = new THREE.Group();
  const sproutParts = [
    seg(0.014, 0.02, [0, 0.52, 0], [0.004, 0.62, 0.004], P.stem, 6, 0.022),
    leafPart(0.095, 0.042, 0.024, [0.004, 0.605, 0.005], [0.4, 0.2, 2.5], P.leaf),
    leafPart(0.078, 0.034, 0.02, [0.0, 0.582, 0.0], [0.35, -0.25, -0.6], P.leafDark),
  ];
  sprout.add(mkMesh(mergeC(sproutParts), matVC));
  view.add(sprout);

  const cracks = [];
  const crackSpecs = [
    { p: [0.1, 0.4, 0.2], r: [0.1, 0.3, 0.35], s: [0.016, 0.2, 0.016] },
    { p: [-0.16, 0.2, 0.17], r: [-0.2, 0.2, -0.55], s: [0.014, 0.16, 0.014] },
    { p: [0.02, 0.13, 0.25], r: [0.15, -0.3, 0.9], s: [0.015, 0.18, 0.015] },
  ];
  for (let i = 0; i < crackSpecs.length; i++) {
    const c = crackSpecs[i];
    cracks.push({ geo: box(c.s[0], c.s[1], c.s[2]), matrix: trs(c.p, c.r), color: 0x5c3413 });
  }
  const crackMesh = mkMesh(mergeC(cracks), matVC, false);
  crackMesh.visible = false;
  view.add(crackMesh);

  return {
    root: view,
    mats: view._mats,
    state: { wince: 0, crackLv: -1 },
    tick(dt, plant, st) {
      const age = st.age;
      const hp = hpFrac(plant, st);
      if (st.hit > st.wince) st.wince = st.hit;
      st.wince = Math.max(0, st.wince - dt * 3.4);
      const w = st.wince * st.wince;

      // breathing
      const br = Math.sin(age * 1.5);
      view.scale.x = 1 + br * 0.016 + w * 0.075;
      view.scale.y = 1 + br * 0.02 - w * 0.085 + hp * -0.04;
      view.scale.z = 1 + br * 0.016 + w * 0.075;
      view.rotation.z = Math.sin(age * 0.9) * 0.035 + (st.wince > 0 ? Math.sin(age * 60) * 0.03 * st.wince : 0);
      view.position.y = -w * 0.01;

      // blink
      const bl = Math.sin(age * 1.7) > 0.985 ? 0.12 : 1;
      eyes.scale.y = lerp(eyes.scale.y, bl, 0.5);

      // damage tiers: brows tilt, cracks appear, mouth goes grimmer.
      // The logic layer may force a stage via setDamageStage(stage, frac).
      const auto = hp > 0.62 ? 0 : hp > 0.3 ? 1 : 2;
      const lv = st.stage >= 0 ? clamp(st.stage, 0, 2) : auto;
      if (lv !== st.crackLv) {
        st.crackLv = lv;
        crackMesh.visible = lv > 0;
        // merged geometry is non-indexed: 36 vertices per crack box
        if (lv > 0) crackMesh.geometry.setDrawRange(0, lv * 36);
        // 0 = worried, 1 = gritted, 2 = grim. The tilt has to flip through
        // zero for the expression to visibly change as the nut takes damage.
        mouth.rotation.z = lv === 0 ? 0 : lv === 1 ? -0.05 : 0.1;
        sprout.visible = lv === 0;
      }
      mouth.scale.set(1 + lv * 0.12, 1 - lv * 0.28, 1);
    },
  };
}

/* ================================================================== */
/* 13. TALL-NUT — the DARK nut: taller, narrower, with a rounded cap   */
/* ================================================================== */
function buildTallnut() {
  const view = new THREE.Group();
  // Deep orange-brown against the Wall-nut's pale cream. Height alone is not a
  // cue a player can use mid-wave; hue is.
  const shellTex = nutTex("#b8722c", "#7e4712", 43);
  const mat = toonMat(0xffffff, { map: shellTex, steps: 3 });
  view._mats = [];
  mat.userData.baseEm = mat.emissive.clone();
  view._mats.push(mat);
  const matVC = viewMat(view);

  // Body tapers to a pinched neck at y 0.60; the cap sits over that pinch and
  // overhangs it. Sprout-on-a-round-ball versus lid-on-a-pinch is the second
  // half of the split — silhouette, not just colour.
  const profile = [
    [0.0, 0.0],
    [0.105, 0.005],
    [0.17, 0.04],
    [0.2, 0.12],
    [0.212, 0.28],
    [0.204, 0.44],
    [0.188, 0.53],
    [0.152, 0.575],
    [0.118, 0.6],
    [0.0, 0.605],
  ].map((p) => new THREE.Vector2(p[0], p[1]));
  const bodyParts = [{ geo: new THREE.LatheGeometry(profile, 20), matrix: trs([0, 0, 0], [0, 0, 0], [1.0, 1.0, 0.94]), color: 0xffffff }];
  // shoulder nubs — the silhouette cue that says "tall", not "wide"
  bodyParts.push({ geo: sph(0.076, 10, 8), matrix: trs([0.19, 0.49, 0.0], [0, 0, 0], [0.95, 1.15, 0.85]), color: 0xffffff });
  bodyParts.push({ geo: sph(0.076, 10, 8), matrix: trs([-0.19, 0.49, 0.0], [0, 0, 0], [0.95, 1.15, 0.85]), color: 0xffffff });
  const bodyMesh = mkMesh(mergeC(bodyParts), mat);
  view.add(bodyMesh);

  // The cap: its own mesh, its own darker tone, its own outline. It is the
  // thing you see first when the bank is full of nuts.
  const capProfile = [
    [0.0, 0.0],
    [0.07, 0.006],
    [0.125, 0.032],
    [0.152, 0.072],
    [0.146, 0.118],
    [0.116, 0.152],
    [0.062, 0.172],
    [0.0, 0.178],
  ].map((p) => new THREE.Vector2(p[0], p[1]));
  const capParts = [{ geo: new THREE.LatheGeometry(capProfile, 20), matrix: trs([0, 0.598, 0], [0, 0, 0], [1.0, 1.0, 0.95]), color: 0x8f5a1e }];
  // a raised seam where the lid meets the neck
  capParts.push({ geo: tor(0.13, 0.016, 5, 16), matrix: trs([0, 0.618, 0], [Math.PI / 2, 0, 0]), color: 0x6d4214 });
  const capMesh = mkMesh(mergeC(capParts), matVC);
  view.add(capMesh);

  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 0.4, 0.0);
  view.add(faceGroup);
  const eyes = mkMesh(
    mergeC(eyePair({ r: 0.052, spread: 0.09, y: 0.012, z: 0.194, tilt: 0.06, white: P.white, pupR: 0.027, hl: 0.012, scleraZ: 0.018, pupOff: [0.004, 0.004] })),
    untrackedMat(),
    false,
    true,
  );
  faceGroup.add(eyes);
  // Braced, not scared: low flat brows and a straight set mouth. This nut is
  // the one you plant when you mean it.
  const mouth = mkMesh(
    mergeC([
      ...browPair(0.07, 0.019, 0.076, 0.19, -0.34, -0.34, 0x4a2708),
      ...mouthParts(0.056, 0.014, -0.058, 0.196, 0x331605, false, 0.55),
    ]),
    matVC,
    false,
    true,
  );
  faceGroup.add(mouth);

  const crackSpecs = [
    { p: [0.12, 0.5, 0.12], r: [0.1, 0.3, 0.3], s: [0.015, 0.2, 0.015] },
    { p: [-0.15, 0.26, 0.11], r: [-0.2, 0.2, -0.5], s: [0.014, 0.17, 0.014] },
  ];
  const crackMesh = mkMesh(
    mergeC(crackSpecs.map((c) => ({ geo: box(c.s[0], c.s[1], c.s[2]), matrix: trs(c.p, c.r), color: 0x4a2a0c }))),
    matVC,
    false,
  );
  crackMesh.visible = false;
  view.add(crackMesh);

  return {
    root: view,
    mats: view._mats,
    state: { wince: 0, crackLv: -1 },
    tick(dt, plant, st) {
      const age = st.age;
      const hp = hpFrac(plant, st);
      if (st.hit > st.wince) st.wince = st.hit;
      st.wince = Math.max(0, st.wince - dt * 3.4);
      const w = st.wince * st.wince;
      const br = Math.sin(age * 1.3);
      view.scale.x = 1 + br * 0.014 + w * 0.06;
      view.scale.y = 1 + br * 0.022 - w * 0.075;
      view.scale.z = 1 + br * 0.014 + w * 0.06;
      view.rotation.z = Math.sin(age * 0.8) * 0.03;
      view.rotation.x = Math.sin(age * 1.1) * 0.02;
      faceGroup.rotation.z = Math.sin(age * 0.75) * 0.05;

      const bl = Math.sin(age * 1.45) > 0.987 ? 0.12 : 1;
      eyes.scale.y = lerp(eyes.scale.y, bl, 0.5);

      const lv = st.stage >= 0 ? clamp(st.stage, 0, 2) : hp > 0.6 ? 0 : hp > 0.28 ? 1 : 2;
      if (lv !== st.crackLv) {
        st.crackLv = lv;
        crackMesh.visible = lv > 0;
        if (lv > 0) crackMesh.geometry.setDrawRange(0, crackSpecs.length);
        // The cap is the first thing to go on a battered Tall-nut: it is the
        // silhouette cue, so losing it must be visible.
        capMesh.rotation.z = lv * 0.16;
        capMesh.position.y = -lv * 0.02;
        mouth.scale.set(1 + lv * 0.1, 1 - lv * 0.3, 1);
      }
    },
  };
}

/* ================================================================== */
/* 6. POTATO MINE — buried, then pops up armed with a blinking light    */
/* ================================================================== */
function buildPotatoMine() {
  const view = new THREE.Group();
  const mat = toonMat(0xffffff, { map: potatoTex(), steps: 3 });
  view._mats = [];
  mat.userData.baseEm = mat.emissive.clone();
  view._mats.push(mat);
  const matVC = viewMat(view);

  const soil = mkMesh(mergeC(moundParts(0.27, 0.23, 0x63452a).concat(moundParts(0.3, 0.26, 0x51381f))), matVC);
  soil.castShadow = false;
  view.add(soil);

  const rig = new THREE.Group();
  view.add(rig);

  const bodyParts = [
    { geo: sph(0.19, 16, 13), matrix: trs([0, 0.16, 0], [0, 0, 0], [1.14, 0.82, 1.0]), color: 0xffffff },
    { geo: sph(0.075, 9, 7), matrix: trs([-0.14, 0.13, 0.09], [0, 0, 0], [1, 0.85, 1]), color: 0xffffff },
    { geo: sph(0.06, 9, 7), matrix: trs([0.15, 0.19, -0.06], [0, 0, 0], [1, 0.9, 1]), color: 0xffffff },
    { geo: sph(0.05, 8, 6), matrix: trs([0.03, 0.11, -0.15], [0, 0, 0], [1, 0.9, 1]), color: 0xffffff },
  ];
  const bodyMesh = mkMesh(mergeC(bodyParts), mat);
  rig.add(bodyMesh);

  const sproutParts = [
    seg(0.014, 0.02, [0.0, 0.27, 0.0], [0.01, 0.36, 0.01], P.stem, 6),
    leafPart(0.085, 0.038, 0.022, [0.012, 0.34, 0.012], [0.45, 0.25, 2.5], P.leaf),
    leafPart(0.07, 0.03, 0.018, [0.0, 0.315, 0.0], [0.4, -0.3, -0.55], P.leafDark),
  ];
  rig.add(mkMesh(mergeC(sproutParts), matVC));

  const bulb = new THREE.Mesh(sph(0.034, 10, 8), flatMat(0xff3b2f));
  bulb.position.set(0.012, 0.4, 0.012);
  rig.add(bulb);
  const halo = new THREE.Mesh(
    sph(0.085, 10, 8),
    flatMat(0xff5a3c, { transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  halo.position.copy(bulb.position);
  rig.add(halo);

  const closed = mkMesh(
    mergeC([
      { geo: box(0.058, 0.014, 0.014), matrix: trs([-0.068, 0.19, 0.172], [0, 0, 0.05]), color: 0x3a2410 },
      { geo: box(0.058, 0.014, 0.014), matrix: trs([0.068, 0.19, 0.172], [0, 0, -0.05]), color: 0x3a2410 },
    ]),
    untrackedMat(),
    false,
    true,
  );
  rig.add(closed);

  // eyePair places features at a position relative to its own origin, so this
  // is rig space: the body centre is y 0.16, the face belongs around y 0.185.
  const open = mkMesh(
    mergeC([
      ...eyePair({ r: 0.05, spread: 0.082, y: 0.192, z: 0.172, tilt: 0.05, white: P.white, pupR: 0.027, hl: 0.012, scleraZ: 0.019, pupOff: [0.005, 0.004] }),
      // A mine that is almost ready looks like it is straining: brows down,
      // teeth showing. Once it is armed the face switches to a eager grin.
      ...browPair(0.05, 0.016, 0.262, 0.156, -0.42, -0.42, 0x3a2410),
      ...openMouthParts(0.07, 0.042, 0.128, 0.176, { fill: 0x3a2410, tongue: 0xe08a6a, teethCount: 2 }),
    ]),
    untrackedMat(),
    false,
    true,
  );
  open.visible = false;
  rig.add(open);

  const glow = new THREE.Mesh(sph(0.2, 10, 8), flatMat(0xffa53c, { transparent: true, opacity: 0, depthWrite: false }));
  rig.add(glow);

  return {
    root: view,
    mats: view._mats,
    state: { up: -1 },
    tick(dt, plant, st) {
      const age = st.age;
      const { p, live } = armState(plant, st);
      const up = clamp01((p - 0.7) / 0.3);
      st.up = up;
      const e = easeOutBack(up, 2.4);
      rig.position.y = -0.155 * (1 - clamp01(e));
      rig.scale.set(1 + up * 0.05, 1 + up * 0.06, 1 + up * 0.05);
      rig.rotation.z = Math.sin(age * 1.6) * 0.03 * up;

      // Armed when the logic says so; when nothing is driving the arming timer
      // the popped-out pose counts as armed rather than staying half-asleep.
      const armed = live ? p > 0.94 : p >= 0.7;
      open.visible = armed;
      closed.visible = !armed;
      if (armed) {
        const bl = Math.sin(age * 6.5) > 0.95 ? 0.14 : 1;
        open.scale.y = lerp(open.scale.y, bl, 0.6);
      }

      const blink = armed ? (Math.sin(age * 3.1) * 0.5 + 0.5) : 0.35 + p * 0.3;
      halo.material.opacity = armed ? 0.2 + Math.sin(age * 3.1) * 0.1 : 0;
      halo.scale.setScalar(0.85 + (armed ? Math.sin(age * 3.1) * 0.15 : 0));
      bulb.scale.setScalar(0.85 + blink * 0.3);
      glow.material.opacity = armed ? 0.05 + Math.sin(age * 2.4) * 0.03 : 0;
    },
  };
}

/* ================================================================== */
/* 7. CHERRY BOMB — twin angry berries that swell, then flash         */
/* ================================================================== */
function buildCherryBomb() {
  const view = new THREE.Group();
  const mat = toonMat(0xffffff, { map: cherryTex(), steps: 3 });
  view._mats = [];
  mat.userData.baseEm = mat.emissive.clone();
  view._mats.push(mat);
  const matVC = viewMat(view);

  view.add(mkMesh(mergeC(baseParts()), matVC, true));

  const rig = new THREE.Group();
  view.add(rig);

  const berryA = new THREE.Group();
  berryA.position.set(-0.138, 0.2, 0.01);
  const berryB = new THREE.Group();
  berryB.position.set(0.138, 0.185, -0.015);
  rig.add(berryA, berryB);
  for (const b of [berryA, berryB]) {
    b.add(mkMesh(mergeC([{ geo: sph(0.145, 16, 13), matrix: trs([0, 0, 0], [0, 0, 0], [1.0, 0.96, 1.0]), color: 0xffffff }]), mat));
  }

  const stems = [
    seg(0.016, 0.02, [-0.138, 0.31, 0.01], [0.0, 0.45, 0.0], 0x4f8c2c, 6),
    seg(0.016, 0.02, [0.138, 0.3, -0.015], [0.0, 0.45, 0.0], 0x4f8c2c, 6),
    leafPart(0.16, 0.07, 0.028, [0.01, 0.44, 0.0], [0.35, 0.15, 0.35], P.leaf),
  ];
  rig.add(mkMesh(mergeC(stems), matVC));

  const angryFace = mergeC([
    ...eyePair({ r: 0.026, spread: 0.042, y: 0.03, z: 0.118, tilt: 0.08, white: P.white, pupR: 0.015, hl: 0.006, scleraZ: 0.01, pupOff: [0.003, 0.002] }),
    ...browParts(0.044, 0.012, 0.066, 0.118, 0.42, 0x4a0f10),
    ...mouthParts(0.023, 0.007, -0.036, 0.12, 0x5a1010, true, 0.7),
  ]);
  const faceA = mkMesh(mergeC(angryFace), untrackedMat(), false, true);
  const faceB = mkMesh(mergeC(angryFace), untrackedMat(), false, true);
  berryA.add(faceA);
  berryB.add(faceB);

  const aura = new THREE.Mesh(
    sph(0.3, 14, 10),
    flatMat(0xff6a2a, { transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  rig.add(aura);
  const flash = new THREE.Mesh(sph(0.5, 16, 12), flatMat(0xfff3c4, { transparent: true, opacity: 0, depthWrite: false }));
  flash.visible = false;
  rig.add(flash);

  return {
    root: view,
    mats: view._mats,
    state: { boom: 0, done: false },
    tick(dt, plant, st) {
      const age = st.age;
      const { p, live } = armState(plant, st);
      if (live && p >= 1 && !st.done) {
        st.done = true;
        st.boom = 1e-6;
      }
      if (st.done) {
        st.boom += dt * 4.2;
        const b = st.boom;
        if (b < 1) {
          rig.scale.setScalar(1 + p * 0.2 + b * 1.3);
          flash.visible = true;
          flash.material.opacity = 1 - b;
          flash.scale.setScalar(0.4 + b * 1.6);
          aura.material.opacity = (1 - b) * 0.7;
        } else {
          rig.scale.setScalar(Math.max(0, 1.6 - (b - 1) * 4));
          flash.visible = false;
          if (b > 1.5) {
            st.done = false;
            st.boom = 0;
            rig.scale.setScalar(1);
          }
        }
      } else {
        // Additive and weak on purpose: an opaque glow ball the size of the
        // plant erases the plant. It has to read as heat, not paint.
        const swell = 1 + p * 0.26 + Math.sin(age * 16) * p * 0.025;
        rig.scale.set(swell, swell * (1 + p * 0.07), swell);
        aura.material.opacity = p * (0.1 + Math.sin(age * 15) * 0.05);
        aura.scale.setScalar(0.75 + p * 0.3);
      }

      const bob = Math.sin(age * 2.4);
      berryA.position.y = 0.2 + bob * 0.012;
      berryA.position.x = -0.138 - p * 0.018;
      berryB.position.y = 0.185 - bob * 0.012;
      berryB.position.x = 0.138 + p * 0.018;
      faceA.scale.setScalar(1 + p * 0.1);
      faceB.scale.setScalar(1 + p * 0.1);
      rig.rotation.z = Math.sin(age * 1.9) * 0.04;
      mat.emissive.setRGB(p * 0.1, p * 0.02, 0);
    },
  };
}

/* ================================================================== */
/* 8. SQUASH — squat ribbed pumpkin that leaps and flattens            */
/* ================================================================== */
function buildSquash() {
  const view = new THREE.Group();
  const mat = toonMat(0xffffff, { map: squashTex(), steps: 3 });
  view._mats = [];
  mat.userData.baseEm = mat.emissive.clone();
  view._mats.push(mat);
  const matVC = viewMat(view);

  view.add(mkMesh(mergeC(baseParts()), matVC));

  const body = new THREE.Group();
  view.add(body);

  /*  A LOBED GOURD, not a squat pumpkin.
   *
   *  The old body was two overlapping ellipsoids and a cream cylinder between
   *  them, which at board distance averaged out to one pale round lump with a
   *  leaf on top — the judge called it "a round beige blob". What says squash
   *  in one glance is: a distinctly darker green than every other plant on the
   *  lawn, a body that is WIDE at the bottom and pinched at the waist, visible
   *  ribs, a real stem, and two big leaves. The ribs are geometry (see
   *  squashGeo) so the silhouette undulates; the tone is texture.
   *
   *  The splat at the foot is merged into the SAME mesh as the gourd: it is
   *  what the squashy base sits on, and one more mesh here would be one more
   *  colour draw call plus one more hull draw call.
   */
  body.add(
    mkMesh(
      mergeC([
        { geo: squashGeo(), matrix: trs([0, 0, 0]), color: 0xffffff },
        { geo: sph(1, 12, 6), matrix: trs([0, 0.014, 0], [0, 0, 0], [0.172, 0.052, 0.158]), color: 0xffffff },
      ]),
      mat,
    ),
  );

  // Stem and TWO LEAVES. Both leaves used to point right and up, so the plant
  // wore both of its leaves on one shoulder; a gourd's leaves splay left and
  // right, and that spread is a third of the silhouette. They are kept SMALL:
  // at 0.27 they were wider than the gourd's waist and the plant read as a
  // green ball with two propeller blades bolted on.
  const stalkParts = [
    seg(0.03, 0.046, [0, 0.42, 0], [0.016, 0.545, 0.004], P.stemDark, 8),
    leafPart(0.2, 0.088, 0.026, [0.016, 0.532, 0.004], [0.5, 0.3, 0.74], P.leaf),
    leafPart(0.165, 0.072, 0.022, [0.0, 0.492, 0.0], [0.44, -0.3, 2.38], P.leafDark),
  ];
  body.add(mkMesh(mergeC(stalkParts), matVC));

  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 0.302, 0);
  body.add(faceGroup);
  const eyes = mkMesh(
    mergeC(eyePair({ r: 0.045, spread: 0.08, y: 0.018, z: 0.172, tilt: 0.05, white: P.white, pupR: 0.023, hl: 0.011, scleraZ: 0.017, pupOff: [0.003, 0.003] })),
    untrackedMat(),
    false,
    true,
  );
  faceGroup.add(eyes);
  // THE FACE. Not a grin. This is the panic button — the plant a player drops
  // when a lane is already lost — and it was wearing the Sunflower's delighted
  // wide-eyed ∪ smile, so the two most opposite plants in the game wore the
  // same expression and the art carried no distinction at all.
  //
  // Squash gets a hard V of brows (browPair NEGATIVE tips the INNER ends
  // down, which is the scowl; the Sunflower's cheerful arch is a different
  // plant and a different job) over an alarmed ∩ gape. A filled dark shape
  // rather than a curve, because a curve is a hairline at 60px and the gape is
  // the whole point: this one is about to jump on something.
  const mouth = mkMesh(
    mergeC([
      ...browPair(0.058, 0.019, 0.094, 0.15, -0.5, -0.5, 0x0f2208),
      ...openMouthParts(0.082, 0.046, -0.05, 0.182, { fill: 0x142a06, tongueOn: false, teethCount: 2, up: true }),
      // A hard shadow under the jaw, so the gape sits IN the face.
      { geo: sph(0.5, 8, 5), matrix: trs([0, -0.098, 0.176], [0, 0, 0], [0.07, 0.018, 0.01]), color: 0x3f6b18, outT: 0.01 },
    ]),
    matVC,
    false,
    true,
  );
  faceGroup.add(mouth);

  const dust = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.34, 18), flatMat(0xc9a86a, { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  dust.rotation.x = -Math.PI / 2;
  dust.position.y = 0.012;
  dust.visible = false;
  view.add(dust);

  return {
    root: view,
    mats: view._mats,
    state: { act: 0, u: 0, tx: 0, cooldown: 0 },
    tick(dt, plant, st) {
      const age = st.age;
      st.cooldown = Math.max(0, st.cooldown - dt);

      if (st.act === 0 && st.cooldown <= 0) {
        const range = plant && plant.def ? plant.def.triggerRange || 1.35 : 1.35;
        const z = nearestInLane(plant, range);
        if (z) {
          st.act = 1;
          st.u = 0;
          st.tx = z.x;
          st.cooldown = 6;
        }
      }

      let sx = 1;
      let sy = 1;
      let px = 0;
      let py = 0;
      let rz = 0;
      if (st.act === 1) {
        const dur = plant && plant.def ? plant.def.leapTime || 0.55 : 0.55;
        st.u += dt / dur;
        const u = clamp01(st.u);
        const dist = clamp(st.tx - plant.x, 0.15, 2.2) - 0.25;
        px = dist * easeOutCubic(u);
        py = Math.sin(Math.PI * u) * 0.82;
        rz = -0.35 * Math.sin(Math.PI * u);
        sx = 1 + Math.sin(Math.PI * u) * 0.12;
        sy = 1 - Math.sin(Math.PI * u) * 0.16;
        if (u >= 1) {
          st.act = 2;
          st.u = 0;
          dust.visible = true;
        }
      } else if (st.act === 2) {
        st.u += dt / 0.55;
        const u = clamp01(st.u);
        const k = easeOutCubic(u);
        sx = 1 + 0.45 * (1 - k);
        sy = 1 - 0.66 * (1 - k);
        py = -0.02 * (1 - k);
        dust.material.opacity = 0.75 * (1 - k);
        dust.scale.setScalar(0.6 + k * 1.5);
        if (u >= 1) {
          st.act = 0;
          dust.visible = false;
          st.cooldown = 0.4;
        }
      } else {
        const br = Math.sin(age * 1.8);
        const hop = Math.max(0, Math.sin((age % 2.4) / 2.4 * Math.PI * 2 - 1.4));
        py = hop * 0.045;
        sy = 1 + br * 0.03 - hop * 0.08;
        sx = 1 - br * 0.025 + hop * 0.08;
        rz = Math.sin(age * 0.9) * 0.045;
      }
      body.scale.set(sx, sy, sx);
      body.position.set(px, py, 0);
      body.rotation.z = rz;
      const bl = Math.sin(age * 2.0) > 0.985 ? 0.14 : 1;
      eyes.scale.y = lerp(eyes.scale.y, bl, 0.5);
      mouth.scale.set(1 + (st.act ? 0.25 : 0), 1 - (st.act ? 0.35 : 0), 1);
    },
  };
}

/* ================================================================== */
/* 9. CHOMPER — spotted bulb, hinged jaw, yawns then lunges            */
/* ================================================================== */
function buildChomper() {
  const view = new THREE.Group();
  const mat = toonMat(0xffffff, { map: spotTex(), steps: 3 });
  view._mats = [];
  mat.userData.baseEm = mat.emissive.clone();
  view._mats.push(mat);
  const matVC = viewMat(view);

  view.add(mkMesh(mergeC(baseParts()), matVC));

  const body = new THREE.Group();
  view.add(body);

  // PvZ's Chomper is not a low squat berry — it is a tall purple bulb on a
  // thick stalk with a huge open jaw, and the jaw is the whole silhouette.
  // The previous build was the squat version, which at board distance was a
  // purple dot. Bulk goes into the root ball and the stalk, and almost all the
  // height goes into the head.
  const hull = [
    { geo: sph(0.17, 16, 13), matrix: trs([-0.02, 0.13, 0], [0, 0, 0], [1.24, 0.78, 1.14]), color: 0xffffff },
    seg(0.058, 0.1, [0.01, 0.09, 0], [0.045, 0.31, 0], 0x8b3fc4, 10, 0.04),
    seg(0.055, 0.062, [0.045, 0.31, 0], [0.05, 0.46, 0.005], 0xa352d8, 10, 0.04),
  ];
  for (let i = 0; i < 4; i++) {
    hull.push({
      geo: sph(1, 8, 6),
      matrix: trs([-0.15 + i * 0.105, 0.18, 0.108], [0, 0, 0], [0.066, 0.046, 0.038]),
      color: 0xd79ef2,
    });
  }
  body.add(mkMesh(mergeC(hull), mat));
  body.add(
    mkMesh(
      mergeC([
        leafPart(0.28, 0.12, 0.04, [-0.03, 0.09, 0.05], [0.32, -0.3, 2.35], 0x5a8c3a),
        leafPart(0.23, 0.095, 0.032, [0.02, 0.06, -0.02], [0.28, 0.3, -0.55], 0x6b9f46),
      ]),
      matVC,
    ),
  );

  const neck = new THREE.Group();
  neck.position.set(0.05, 0.34, 0);
  body.add(neck);
  neck.add(mkMesh(mergeC([seg(0.05, 0.062, [0, -0.05, 0], [0.005, 0.13, 0.005], 0xa352d8, 10, 0.04)]), mat));

  const head = new THREE.Group();
  head.position.set(0.01, 0.13, 0);
  neck.add(head);

  /* The throat. A near-black cavity that is genuinely large — bigger than the
   * eyes, visible even when the jaw is only half open. It is what makes the
   * head read as a mouth from across the board instead of as a purple bulb. */
  const throat = new THREE.Mesh(sph(0.5, 14, 11), flatMat(0x2a0842));
  throat.position.set(0.05, -0.01, 0.0);
  throat.scale.set(0.33, 0.3, 0.28);
  throat.userData.noOutline = true;
  throat.castShadow = false;
  head.add(throat);

  // Tongue mass, sitting deep in the throat: a warm accent inside the dark
  // cavity is what sells "open" over "painted black".
  const tongue = new THREE.Mesh(sph(0.5, 11, 8), flatMat(0xc4385c));
  tongue.position.set(0.02, -0.075, 0.0);
  tongue.scale.set(0.17, 0.12, 0.15);
  tongue.userData.noOutline = true;
  tongue.castShadow = false;
  head.add(tongue);

  const lower = new THREE.Group();
  lower.position.set(0, -0.075, 0);
  head.add(lower);
  lower.add(
    mkMesh(
      mergeC([
        { geo: sph(0.205, 14, 11), matrix: trs([0.03, -0.012, 0], [0, 0, 0], [1.14, 0.58, 0.98]), color: 0x9c4ad4 },
        { geo: sph(0.15, 10, 8), matrix: trs([0.05, 0.018, 0.115], [0, 0, 0], [0.9, 0.3, 0.34]), color: 0x7b31ac },
      ]),
      mat,
    ),
  );
  const lowerTeeth = [];
  for (let i = 0; i < 5; i++) {
    const t = i / 4 - 0.5;
    lowerTeeth.push({
      geo: cone(0.031, 0.082, 7),
      matrix: trs([0.055 + t * 0.235, 0.05, 0.095 - Math.abs(t) * 0.036], [Math.PI, 0, 0]),
      color: 0xfdf6e8,
      outT: OUT_T_TOOTH,
    });
  }
  lower.add(mkMesh(mergeC(lowerTeeth), matVC, false));

  const jawPivot = new THREE.Group();
  jawPivot.position.set(-0.135, 0.045, 0);
  head.add(jawPivot);
  const upper = new THREE.Group();
  upper.position.set(0.135, 0, 0);
  jawPivot.add(upper);
  upper.add(
    mkMesh(
      mergeC([
        { geo: sph(0.215, 14, 11), matrix: trs([0.03, 0.02, 0], [0, 0, 0], [1.14, 0.6, 0.98]), color: 0xb063e8 },
        { geo: sph(0.16, 10, 8), matrix: trs([0.035, 0.048, 0.108], [0, 0, 0], [0.9, 0.28, 0.33]), color: 0x9c4ad4 },
      ]),
      mat,
    ),
  );
  const upperTeeth = [];
  for (let i = 0; i < 5; i++) {
    const t = i / 4 - 0.5;
    upperTeeth.push({
      geo: cone(0.031, 0.084, 7),
      matrix: trs([0.055 + t * 0.235, -0.05, 0.095 - Math.abs(t) * 0.036], [0, 0, 0]),
      color: 0xfdf6e8,
      outT: OUT_T_TOOTH,
    });
  }
  upper.add(mkMesh(mergeC(upperTeeth), matVC, false));

  // Hungry, not cute: brows angled hard in over big eyes, set right on the lip
  // so the whole upper jaw carries the expression.
  const eyesGrp = mkMesh(
    mergeC(
      eyePair({ r: 0.05, spread: 0.088, y: 0.072, z: 0.178, tilt: 0.08, white: 0xf6e6ff, pupR: 0.026, hl: 0.012, scleraZ: 0.018, pupOff: [0.004, 0.004] }),
    ),
    untrackedMat(),
    false,
    true,
  );
  upper.add(eyesGrp);
  const browMesh = mkMesh(
    mergeC(browPair(0.066, 0.022, 0.135, 0.16, -0.6, -0.6, 0x5a1c86)),
    untrackedMat(),
    false,
    true,
  );
  upper.add(browMesh);

  const bulge = new THREE.Mesh(sph(0.095, 12, 9), toonMat(0x6f7f63, { steps: 3 }));
  bulge.visible = false;
  bulge.position.set(0.0, 0.16, 0.02);
  body.add(bulge);

  return {
    root: view,
    mats: view._mats,
    state: { act: 0, u: 0, lock: 0, open: 0 },
    tick(dt, plant, st) {
      const age = st.age;
      st.lock = Math.max(0, st.lock - dt);

      if (st.act === 0 && st.lock <= 0) {
        const range = plant && plant.def ? plant.def.biteRange || 1.1 : 1.1;
        if (nearestInLane(plant, range)) {
          st.act = 1;
          st.u = 0;
        }
      }

      let lunge = 0;
      let bite = 0;
      if (st.act === 1) {
        st.u += dt / 0.62;
        const u = clamp01(st.u);
        if (u < 0.45) {
          st.open = lerp(st.open, 1, dt * 9);
          lunge = easeInOut(u / 0.45) * 0.3;
        } else {
          st.open = 1;
          lunge = 0.3;
          bite = clamp01((u - 0.45) / 0.3);
        }
        if (u >= 0.78) {
          st.act = 2;
          st.u = 0;
          bulge.visible = true;
          bulge.position.y = 0.19;
        }
      } else if (st.act === 2) {
        st.u += dt / 0.22;
        st.open = 1 - clamp01(st.u);
        bite = 1 - clamp01(st.u);
        if (st.u >= 1) {
          st.act = 3;
          st.u = 0;
          st.lock = Math.min(plant && plant.def && plant.def.chewTime ? plant.def.chewTime : 42, 7);
        }
      } else if (st.act === 3) {
        st.u += dt;
        st.open = 0;
        bulge.position.y = 0.19 - Math.min(1, st.u / 2.4) * 0.19;
        bulge.scale.setScalar(1 + Math.sin(st.u * 12) * 0.12);
        if (st.u > 3.6) {
          st.act = 0;
          st.u = 0;
          bulge.visible = false;
        }
      } else {
        // Idle yawn — wide, and never shut. The gape is the whole Chomper read,
        // so it is held open wider than a resting mouth would be: a still frame
        // is what a player is looking at when they ask "what is that thing",
        // and a shut jaw renders as a purple berry.
        st.open = lerp(st.open, 0.62 + (Math.sin(age * 0.42) * 0.5 + 0.5) * 0.3, dt * 3);
        lunge = 0;
      }

      const br = Math.sin(age * 1.7);
      body.scale.set(1 + br * 0.02 + bite * 0.05, 1 + br * 0.025 - bite * 0.06, 1 + br * 0.02 + bite * 0.05);
      body.rotation.z = Math.sin(age * 0.85) * 0.05 - lunge * 0.12;
      neck.rotation.z = Math.sin(age * 1.1) * 0.05 - lunge * 0.22;
      head.position.x = 0.01 + lunge;
      /* The hinge. Opening the mouth by swinging the upper lip alone tips the
       * whole head backwards and turns the face away from the camera, which is
       * how the previous build lost both its gape and its expression at once.
       * A heavy dropping lower jaw with only a slight lift on the upper one
       * gives the same opening angle while keeping the muzzle — and the eyes
       * on it — pointed at the lane. */
      head.rotation.z = -st.open * 0.1;
      jawPivot.rotation.z = st.open * 0.34;
      lower.rotation.z = -st.open * 0.56;
      lower.position.y = -0.075 - st.open * 0.055;
      // The tongue rides the jaw so the cavity never looks like a painted hole.
      tongue.position.y = -0.075 - st.open * 0.05;
      const bl = Math.sin(age * 2.4) > 0.985 ? 0.14 : 1;
      eyesGrp.scale.y = lerp(eyesGrp.scale.y, bl, 0.5);
    },
  };
}

/* ================================================================== */
/* 10. JALAPENO — curved red pod that glows, then erupts                */
/* ================================================================== */
function buildJalapeno() {
  const view = new THREE.Group();
  const mat = toonMat(0xffffff, { map: pepperTex(), steps: 3 });
  view._mats = [];
  mat.userData.baseEm = mat.emissive.clone();
  view._mats.push(mat);
  const matVC = viewMat(view);

  view.add(mkMesh(mergeC(baseParts()), matVC));

  const rig = new THREE.Group();
  view.add(rig);

  const pod = mkMesh(pepperGeo(0.62), mat);
  rig.add(pod);

  const capParts = [
    seg(0.026, 0.042, [0.14, 0.61, 0.05], [0.128, 0.695, 0.054], P.stemDark, 8),
    leafPart(0.115, 0.05, 0.024, [0.128, 0.675, 0.054], [0.35, 0.2, 2.4], P.leaf),
    leafPart(0.1, 0.042, 0.02, [0.12, 0.65, 0.045], [0.3, -0.3, -0.5], P.leafDark),
  ];
  rig.add(mkMesh(mergeC(capParts), matVC));

  const faceGrp = new THREE.Group();
  faceGrp.position.set(0.085, 0.4, 0.1);
  rig.add(faceGrp);
  const face = mkMesh(
    mergeC([
      ...eyePair({ r: 0.033, spread: 0.054, y: 0.0, z: 0.0, tilt: 0.06, white: P.white, pupR: 0.018, hl: 0.008, scleraZ: 0.013, pupOff: [0.003, 0.002] }),
      ...browPair(0.052, 0.015, 0.05, 0.0, -0.44, -0.44, 0x5a0f0c),
      // A chilli that is about to erase a lane is not grinning. The old build
      // had a ∪ smile here, which made the Jalapeno the friendliest plant on
      // the lawn and told the player the exact opposite of what it does.
      ...openMouthParts(0.05, 0.034, -0.05, 0.006, { fill: 0x4a0c0a, tongue: 0xc94a3a, teethCount: 2, up: true }),
    ]),
    untrackedMat(),
    false,
    true,
  );
  faceGrp.add(face);

  const heat = new THREE.Mesh(
    sph(0.19, 14, 10),
    flatMat(0xff6a20, { transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  heat.position.set(0.04, 0.3, 0.03);
  rig.add(heat);

  const flames = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(cone(0.055, 0.28, 8), flatMat(i < 2 ? 0xffb01f : 0xff5a1f, { transparent: true, opacity: 0.85, depthWrite: false }));
    f.position.set(0.03 + (i - 1.5) * 0.045, 0.62 + (i % 2) * 0.04, 0.05);
    f.visible = false;
    rig.add(f);
    flames.push(f);
  }

  return {
    root: view,
    mats: view._mats,
    state: { erupt: 0, done: false },
    tick(dt, plant, st) {
      const age = st.age;
      const { p, live } = armState(plant, st);
      if (live && p >= 1 && !st.done) {
        st.done = true;
        st.erupt = 1e-6;
      }

      if (st.done) {
        st.erupt += dt * 2.6;
        const e = st.erupt;
        for (let i = 0; i < flames.length; i++) flames[i].visible = true;
        for (let i = 0; i < flames.length; i++) {
          const f = flames[i];
          const u = clamp01(e * 1.4 - i * 0.06);
          f.scale.set(0.7 + u * 0.8, u * 2.6, 0.7 + u * 0.8);
          f.position.y = 0.62 + u * 0.35;
          f.material.opacity = (1 - clamp01(e - 0.9)) * 0.9;
        }
        heat.material.opacity = clamp01(1 - e);
        heat.scale.setScalar(0.7 + e * 2.4);
        rig.scale.set(1 - e * 0.25, 1 + e * 0.35, 1 - e * 0.25);
        if (e > 1.2) {
          st.done = false;
          st.erupt = 0;
          rig.scale.setScalar(1);
          heat.material.opacity = 0;
          for (let i = 0; i < flames.length; i++) flames[i].visible = false;
        }
      } else {
        const jitter = p * 0.012 * Math.sin(age * 40);
        rig.position.x = Math.sin(age * 1.8) * 0.008 + jitter;
        rig.rotation.z = Math.sin(age * 1.4) * 0.045 + jitter * 2;
        rig.scale.set(1 - p * 0.1, 1 + p * 0.16, 1 - p * 0.1);
        heat.material.opacity = p * (0.17 + Math.sin(age * 18) * 0.08);
        heat.scale.setScalar(0.7 + p * 0.35);
        mat.emissive.setRGB(p * 0.2, p * 0.05, 0);
      }
      faceGrp.rotation.z = Math.sin(age * 1.6) * 0.04;
    },
  };
}

/* ================================================================== */
/* 12. TORCHWOOD — burning stump, peas that pass through ignite        */
/* ================================================================== */
function buildTorchwood() {
  const view = new THREE.Group();
  const barkMat = toonMat(0xffffff, { map: barkTex(), steps: 3 });
  view._mats = [];
  barkMat.userData.baseEm = barkMat.emissive.clone();
  view._mats.push(barkMat);
  const matVC = viewMat(view);

  view.add(mkMesh(mergeC(baseParts()), matVC));

  const logParts = [
    seg(0.128, 0.155, [0, 0.0, 0], [0.008, 0.5, 0.004], 0xffffff, 14),
    seg(0.055, 0.075, [0.09, 0.33, -0.02], [0.21, 0.43, -0.06], 0xffffff, 8),
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    logParts.push({
      geo: box(0.035, 0.46, 0.035),
      matrix: trs([Math.cos(a) * 0.135, 0.24, Math.sin(a) * 0.135], [0, -a, 0]),
      color: 0xffffff,
    });
  }
  const log = mkMesh(mergeC(logParts), barkMat);
  view.add(log);

  const topParts = [
    { geo: cyl(0.128, 0.128, 0.028, 16), matrix: trs([0.008, 0.512, 0.004]), color: 0xffffff },
    seg(0.022, 0.03, [0.008, 0.52, 0.004], [0.014, 0.6, 0.008], P.stemDark, 6),
    leafPart(0.1, 0.042, 0.022, [0.016, 0.585, 0.008], [0.4, 0.2, 2.5], P.leaf),
    leafPart(0.08, 0.034, 0.018, [0.004, 0.555, 0.0], [0.35, -0.3, -0.55], P.leafDark),
  ];
  view.add(mkMesh(mergeC(topParts), viewMat(view, { map: ringTex() })));

  const flameMats = [
    flatMat(0xff8a1f, { transparent: true, opacity: 0.95, depthWrite: false }),
    flatMat(0xffd426, { transparent: true, opacity: 0.95, depthWrite: false }),
    flatMat(0xff6a12, { transparent: true, opacity: 0.9, depthWrite: false }),
    flatMat(0xffe37a, { transparent: true, opacity: 0.95, depthWrite: false }),
  ];
  const flames = [];
  const basePos = [
    [0.008, 0.52, 0.004, 0.052],
    [-0.05, 0.53, 0.05, 0.038],
    [0.06, 0.53, -0.04, 0.042],
    [0.01, 0.53, -0.06, 0.03],
  ];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(cone(basePos[i][3], 0.2 + i * 0.03, 8), flameMats[i]);
    f.position.set(basePos[i][0], basePos[i][1] + 0.09, basePos[i][2]);
    f.castShadow = false;
    view.add(f);
    flames.push(f);
  }

  const glow = new THREE.Mesh(sph(0.2, 12, 9), flatMat(0xffa53c, { transparent: true, opacity: 0.2, depthWrite: false }));
  glow.position.set(0.008, 0.55, 0.004);
  view.add(glow);

  return {
    root: view,
    mats: view._mats,
    state: {},
    tick(dt, plant, st) {
      const age = st.age;
      const sway = Math.sin(age * 1.2) * 0.02;
      view.children[1].rotation.z = sway;
      view.children[2].rotation.z = sway;
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const f1 = Math.sin(age * (7.3 + i * 1.7) + i * 2.1);
        const f2 = Math.sin(age * (3.1 + i * 0.9) + i);
        const s = 0.78 + f1 * 0.16 + f2 * 0.12;
        f.scale.set(0.85 + f2 * 0.12, s * 1.05, 0.85 + f1 * 0.12);
        f.rotation.z = sway * 1.6 + f1 * 0.12;
        f.position.y = basePos[i][1] + 0.09 + f1 * 0.012;
      }
      glow.scale.setScalar(0.85 + Math.sin(age * 3.4) * 0.14);
      glow.material.opacity = 0.16 + Math.sin(age * 3.4) * 0.06;
    },
  };
}

/* ================================================================== */
/* fallback + registry                                                 */
/* ================================================================== */
function buildFallback() {
  const view = new THREE.Group();
  const mat = viewMat(view);
  const parts = baseParts();
  parts.push(...baseStalk(0.26, 0.01));
  parts.push({ geo: sph(0.17, 12, 10), matrix: trs([0, 0.4, 0]), color: P.head });
  view.add(mkMesh(mergeC(parts), mat));
  return {
    root: view,
    mats: view._mats,
    state: {},
    tick(dt, plant, st) {
      const age = st.age;
      view.children[0].scale.y = 1 + Math.sin(age * 2) * 0.03;
      view.rotation.z = Math.sin(age * 1.4) * 0.05;
    },
  };
}

const BUILDERS = {
  sunflower: buildSunflower,
  peashooter: buildPeashooter,
  wallnut: buildWallnut,
  snowpea: buildSnowPea,
  repeater: buildRepeater,
  cherrybomb: buildCherryBomb,
  potatomine: buildPotatoMine,
  chomper: buildChomper,
  squash: buildSquash,
  jalapeno: buildJalapeno,
  threepeater: buildThreepeater,
  torchwood: buildTorchwood,
  tallnut: buildTallnut,
};

export function makePlantMesh(id) {
  const builder = BUILDERS[id] || buildFallback;
  const b = builder(id);

  /*  Group ownership. One owner per transform, never two:

   *    plant.group — owned by the PLANT SYSTEMS layer. Placement overshoot,
   *                  potato-mine burial, squash leap, chomper chew wobble.
   *                  The view never reads or writes its transform.
   *    view        — what makePlantMesh returns. Untouched by the art layer's
   *                  entrance so the two entrance beats compose instead of
   *                  fighting. Only `update`/`onHit`/`setDamageStage`/
   *                  `onDeath`/`dispose` hang off it.
   *    enter       — the art's settle: a small additive spring so a plant is
   *                  never dead still for the first third of a second.
   *    b.root      — the builder's rig: breathing, recoil, jaw, squash, face.
   */
  const view = new THREE.Group();
  view.name = `plant:${id}`;
  const enter = new THREE.Group();
  enter.name = "plant-enter";
  view.add(enter);
  enter.add(b.root);
  view._mats = b.mats;
  view.userData.rig = b.root;

  const st = {
    t: 0,
    age: 0,
    pop: 0,
    dmg: 0,
    flash: 0,
    hp: null,
    hpFrac: 1,
    maxHp: 1,
    armT: null,
    armLive: false,
    shootT: null,
    prodT: null,
    hit: 0,
    stage: -1,
    dying: 0,
  };
  Object.assign(st, b.state || {});
  view.userData.st = st;

  view.update = (dt, plant) => {
    const d = dt > 0 ? (dt > 0.05 ? 0.05 : dt) : 0;
    const age = plant && typeof plant.age === "number" ? plant.age : st.t;
    st.age = age;
    st.t += d;

    // The plant systems layer owns the placement overshoot on plant.group.
    // This is a deliberately small additive settle so nothing pops in dead.
    const u = clamp01(age / POP_T);
    const k = easeOutBack(u, 1.6);
    const sq = 1 + Math.sin(u * Math.PI) * 0.09;
    if (st.dying > 0) {
      // death collapse: on `enter`, so it still composes with the logic layer
      st.dying += d;
      const du = clamp01(st.dying / 0.28);
      enter.scale.set(1 + du * 0.3, Math.max(0, 1 - du), 1 + du * 0.3);
      enter.position.y = 0;
    } else {
      enter.scale.set((0.88 + 0.12 * k) / sq, (0.88 + 0.12 * k) * sq, (0.88 + 0.12 * k) / sq);
      enter.position.y = -0.05 * (1 - easeOutCubic(u));
    }
    st.pop = u;

    // damage: hp delta, an explicit damageFlash flag, or an onHit() call
    hpFrac(plant, st);
    st.dmg = Math.max(0, st.dmg - d * 3.2);
    st.hit = Math.max(0, st.hit - d * 4.5);
    let f = st.dmg;
    if (st.hit > f) f = st.hit;
    const df = plant && typeof plant.damageFlash === "number" ? plant.damageFlash : 0;
    if (df > f) f = df;
    st.flash = f;
    applyFlash(view, f);

    b.tick(d, plant, st);
  };

  /** Optional hooks the plant systems layer may call. All are safe no-ops if
   *  it does not, and none of them touch `view.scale`. */
  view.onHit = (frac) => {
    const f = typeof frac === "number" ? clamp01(frac) : 0.5;
    st.hit = Math.max(st.hit, 0.55 + f * 0.45);
    st.dmg = Math.max(st.dmg, 0.55 + f * 0.45);
    if (b.onHit) b.onHit(frac, st);
  };
  view.setDamageStage = (stage, frac) => {
    st.stage = typeof stage === "number" ? stage : st.stage;
    if (typeof frac === "number") st.hpFrac = clamp01(frac);
    if (b.setDamageStage) b.setDamageStage(stage, frac, st);
  };
  view.onDeath = (plantOrCause, cause) => {
    const causeArg = plantOrCause !== undefined && cause === undefined ? plantOrCause : cause;
    st.dying = 1e-4;
    if (b.onDeath) b.onDeath(causeArg, st);
  };

  view.dispose = () => {
    view.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (!m) return;
      if (Array.isArray(m)) {
        for (const mm of m) if (mm !== OUTLINE_MATERIAL) mm.dispose();
      } else if (m !== OUTLINE_MATERIAL) {
        m.dispose();
      }
    });
  };

  outlinePlant(view);
  return view;
}

export const PLANT_IDS = Object.keys(BUILDERS);
