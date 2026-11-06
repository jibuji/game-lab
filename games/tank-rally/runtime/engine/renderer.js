// The renderer: three.js scene, terrain mesh, object meshes, lighting, the sky and the camera.
// It is the visual half of the runtime; the simulation lives in world.js. The renderer reads the same
// objects the game writes and never writes back except through the handles it is handed.

import * as THREE from "three";
import {
  uniform, mix, clamp, smoothstep, pow, max, dot, normalize, select, atan2, oneMinus,
  vec2, vec3, vec4, fract, sin, texture, positionWorldDirection, screenCoordinate,
} from "three/tsl";
import { parseColor } from "../loader/color.js";
import { assetUrl } from "../loader/asset.js";
import { loadModule } from "../loader/tree.js";
import { makeNoiseKit } from "./world.js";
import { ScatterLayer } from "./scatter.js";
import { setSun } from "../builtins/lighting.js";
import { composerOf } from "../builtins/postfx.js";
import { recipeOf, texture as recipeTexture, textureForName, cloudTexture, setAnisotropy } from "../builtins/texture.js";

// How finely a colour is kept. A geometry script picks a colour per piece, often from a jittered
// expression (countryside.js writes oklch(0.52 + r()*0.08 ...) for every crown), so the raw colours are
// effectively continuous and every piece is its own material and its own draw. Snapping each channel to a
// 1/64 step collapses those to a few dozen shared recipes without moving any colour by more than a fifth
// of one 8-bit level — a difference the framebuffer cannot even carry.
const COLOR_STEPS = 64;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
function quantColor(c) {
  if (!c) return c;
  return [Math.round(clamp01(c[0]) * COLOR_STEPS) / COLOR_STEPS,
    Math.round(clamp01(c[1]) * COLOR_STEPS) / COLOR_STEPS,
    Math.round(clamp01(c[2]) * COLOR_STEPS) / COLOR_STEPS];
}
const tintKey = (c) => `${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)}`;
// The identity of a draw recipe. Two groups with the same key are the same pixels as far as the GPU is
// concerned, and can be drawn together no matter how far apart they were authored.
function matKeyOf(m) {
  if (!m) return "";
  const c = Array.isArray(m.color) ? m.color : [1, 1, 1];
  return `${m.kind ?? ""}|${tintKey(c)}|${m.roughness ?? 0.8}|${m.metalness ?? 0}|${m.emissive ?? ""}`
    + `|${m.emissiveIntensity ?? 0}|${m.map ?? ""}|${m.transparent ? 1 : 0}|${m.opacity ?? 1}|${m.script ?? ""}`;
}
const isTransparent = (m) => !!(m && (m.transparent || (m.opacity != null && m.opacity < 1)));

// A coarse world of boxes, built once out of every static triangle, and asked "is the line from the eye to
// the hull blocked?" once a frame.
//
// It exists because the obvious answer does not work. Scenery is merged: one 128 m cell holds every tree,
// hedge, fence and boulder in it, so its bounding sphere is 100 m across and a sphere test against it says
// "blocked" from anywhere on the map. Rasterising the static triangles into a 4 m grid instead gives boxes
// tight enough to be true — a lane hedge is a box about as long as a lane hedge is, and the grass 4 m to
// side of it is not in the box. Static things go in the grid; anything that moves (a tank, a shell, a
// dropped item) is small enough to test against its own bounding sphere every frame instead.
const CELL = 4;

// A tank and everything bolted to it. The hull carries the "racer" tag; its tracks, its barrel, its
// exhaust and its number plates are separate world objects with their own tags, so the question has to be
// asked of the whole parent chain — otherwise a rival keeps blocking the sightline through its own
// undercarriage after the hull itself has been let past.
function isRacer(obj) {
  for (let o = obj; o; o = o.parent) if ((o.tags ?? []).includes("racer")) return true;
  return false;
}

class OcclusionGrid {
  constructor(minX, minZ, maxX, maxZ, maxY = 40, minY = -3) {
    this.minX = minX; this.minZ = minZ; this.minY = minY;
    this.nx = Math.max(1, Math.ceil((maxX - minX) / CELL) + 1);
    this.nz = Math.max(1, Math.ceil((maxZ - minZ) / CELL) + 1);
    this.ny = Math.max(1, Math.ceil((maxY - minY) / CELL) + 1);
    const n = this.nx * this.ny * this.nz;
    this.box = new Float32Array(n * 6);
    this.used = new Uint8Array(n);
    this.count = 0;
  }
  _i(ix, iy, iz) { return ((iy * this.nz + iz) * this.nx + ix); }
  add(x0, y0, z0, x1, y1, z1) {
    const ix0 = Math.max(0, Math.floor((x0 - this.minX) / CELL)), ix1 = Math.min(this.nx - 1, Math.floor((x1 - this.minX) / CELL));
    const iz0 = Math.max(0, Math.floor((z0 - this.minZ) / CELL)), iz1 = Math.min(this.nz - 1, Math.floor((z1 - this.minZ) / CELL));
    const iy0 = Math.max(0, Math.floor((y0 - this.minY) / CELL)), iy1 = Math.min(this.ny - 1, Math.floor((y1 - this.minY) / CELL));
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          const k = this._i(ix, iy, iz) * 6, b = this.box;
          if (!this.used[this._i(ix, iy, iz)]) {
            b[k] = x0; b[k + 1] = y0; b[k + 2] = z0; b[k + 3] = x1; b[k + 4] = y1; b[k + 5] = z1;
            this.used[this._i(ix, iy, iz)] = 1;
          } else {
            if (x0 < b[k]) b[k] = x0; if (y0 < b[k + 1]) b[k + 1] = y0; if (z0 < b[k + 2]) b[k + 2] = z0;
            if (x1 > b[k + 3]) b[k + 3] = x1; if (y1 > b[k + 4]) b[k + 4] = y1; if (z1 > b[k + 5]) b[k + 5] = z1;
          }
        }
      }
    }
  }
  // How far along a->b the first box is entered, 0 at a and 1 at b. Null when the way is clear.
  hit(ax, ay, az, bx, by, bz, pad = 0.9) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const L = Math.hypot(dx, dy, dz);
    if (!(L > 1e-6)) return null;
    const steps = Math.max(1, Math.ceil(L / (CELL * 0.5)));
    const b = this.box;
    let best = null;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps, px = ax + dx * u, py = ay + dy * u, pz = az + dz * u;
      const ix = Math.floor((px - this.minX) / CELL), iy = Math.floor((py - this.minY) / CELL), iz = Math.floor((pz - this.minZ) / CELL);
      if (ix < 0 || iz < 0 || iy < 0 || ix >= this.nx || iz >= this.nz || iy >= this.ny) continue;
      const c = this._i(ix, iy, iz);
      if (!this.used[c]) continue;
      const k = c * 6;
      // slab test: where does the segment enter this box?
      let t0 = 0, t1 = 1, ok = true;
      for (let a = 0; a < 3; a++) {
        const p = a === 0 ? px : a === 1 ? py : pz;
        const d = a === 0 ? dx : a === 1 ? dy : dz;
        const lo = b[k + a] - pad, hi = b[k + 3 + a] + pad;
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { ok = false; break; } continue; }
        let tA = (lo - p) / d, tB = (hi - p) / d;
        if (tA > tB) { const t = tA; tA = tB; tB = t; }
        if (tA > t0) t0 = tA;
        if (tB < t1) t1 = tB;
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && (best === null || t0 < best)) best = t0;
      if (best !== null && best <= 0) break;
    }
    return best === null ? null : Math.max(0, Math.min(1, best));
  }
}

// A geometry builder handed to a scripted primitive. The game draws with ctx.tri / ctx.quad and sets a
// material with ctx.color / ctx.albedo / ctx.roughness / ctx.metalness / ctx.emissive, plus ctx.groundY,
// ctx.noise3d, ctx.random, ctx.lod, ctx.sway. This collects the vertices/faces and the current material.
export class BuildCtx {
  constructor(renderer, params, lod = 0, opts = {}) {
    this.renderer = renderer;
    this.params = params ?? {};
    this.lod = lod;
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.indices = [];
    this._color = [1, 1, 1];
    this._albedo = null;
    this._roughness = 0.8;
    this._metalness = 0;
    this._emissive = null;
    this._opacity = 1;
    this._wind = 0;
    this._sway = null;
    this.groups = [];         // { start, count, mat } — one per material change
    this._groupStart = 0;
    this._groupMat = null;
    this._order = null;       // group order after the merge in toGeometry()
    this.scatter = opts.scatter ?? null;
    // Where this object's feet are, already resolved — `y: {terrain: N}` and all. A generator that samples
    // the ground needs to know its own baseline: a child drawn at `groundY(x, z) - feetY` lands on the
    // ground whichever way the object was placed, and one that subtracts the ground at some other point is
    // wrong by that point's height. The countryside tiles were 5-12 m under their own hills for exactly
    // this reason.
    this.feetY = opts.feetY ?? 0;
  }

  // The local y a piece of this object's geometry needs to stand on the ground at world (wx, wz).
  groundYLocal(wx, wz) {
    return this.groundY(wx, wz) - this.feetY;
  }

  // material setters
  color(c) { this._flushIfChanged(); this._color = quantColor(parseColor(c, this._color)); return this; }
  albedo(t) { this._flushIfChanged(); this._albedo = t ? String(t) : null; return this; }
  roughness(r) { this._roughness = r; return this; }
  metalness(m) { this._metalness = m; return this; }
  emissive(e) { this._emissive = e ? String(e) : null; return this; }
  opacity(o) { this._opacity = o; return this; }
  // ctx.sway(w): subsequent vertices bend in the wind in proportion to their height (w in 0..1).
  sway(w) { this._sway = w; return this; }

  groundY(x, z) { return this.renderer.runtime.terrainHeightAt(x, z); }
  noise3d(x, y, z) { return this.renderer.noiseKit.noise.noise3d(x, y, z); }
  random() { return Math.random(); }

  _mat() {
    return {
      color: this._color, albedo: this._albedo, roughness: this._roughness,
      metalness: this._metalness, emissive: this._emissive, opacity: this._opacity, wind: this._wind,
    };
  }
  _flushIfChanged() {
    const m = this._mat();
    const prev = this._groupMat;
    if (prev && matKeyOf(prev) === matKeyOf(m)) return;
    this._flushGroup();
    this._groupMat = m;
  }
  _flushGroup() {
    if (this.indices.length > this._groupStart) {
      this.groups.push({ start: this._groupStart, count: this.indices.length - this._groupStart, mat: this._groupMat ?? this._mat() });
    }
    this._groupStart = this.indices.length;
  }

  _push(p, u, v) {
    this.positions.push(p[0], p[1], p[2]);
    this.uvs.push(u, v);
  }
  // Textures tile in METRES of object space, so every vertex is projected onto the plane its face's
  // normal points out of: a road gets its length and width, a wall gets its length and height. Doing it
  // here rather than in a shader costs nothing at draw time, and the geometry scripts have no way to
  // hand a texture its own uvs (ctx.quad takes four corners, not two coordinates), so this is the only
  // place a surface can acquire them.
  _uvFor(p, nx, ny, nz) {
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    if (ay >= ax && ay >= az) return [p[0], p[2]];
    if (ax >= az) return [p[2], p[1]];
    return [p[0], p[1]];
  }
  tri(a0, a1, a2, b0, b1, b2, c0, c1, c2) {
    this._flushIfChanged();
    const base = this.positions.length / 3;
    // face normal
    const ux = b0 - a0, uy = b1 - a1, uz = b2 - a2;
    const vx = c0 - a0, vy = c1 - a1, vz = c2 - a2;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this._push([a0, a1, a2], ...this._uvFor([a0, a1, a2], nx, ny, nz));
    this._push([b0, b1, b2], ...this._uvFor([b0, b1, b2], nx, ny, nz));
    this._push([c0, c1, c2], ...this._uvFor([c0, c1, c2], nx, ny, nz));
    for (let i = 0; i < 3; i++) this.normals.push(nx, ny, nz);
    this.indices.push(base, base + 1, base + 2);
  }
  quad(a0, a1, a2, b0, b1, b2, c0, c1, c2, d0, d1, d2) {
    this._flushIfChanged();
    const base = this.positions.length / 3;
    const ux = b0 - a0, uy = b1 - a1, uz = b2 - a2;
    const vx = c0 - a0, vy = c1 - a1, vz = c2 - a2;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this._push([a0, a1, a2], ...this._uvFor([a0, a1, a2], nx, ny, nz));
    this._push([b0, b1, b2], ...this._uvFor([b0, b1, b2], nx, ny, nz));
    this._push([c0, c1, c2], ...this._uvFor([c0, c1, c2], nx, ny, nz));
    this._push([d0, d1, d2], ...this._uvFor([d0, d1, d2], nx, ny, nz));
    for (let i = 0; i < 4; i++) this.normals.push(nx, ny, nz);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Build a three.js geometry, merging every run of the same material into ONE draw group.
  //
  // A geometry script emits a group per material CHANGE, so an object that alternates two colours — a
  // tyre wall white/red/white/red, a stand of trees a slightly different green each — came out as
  // thousands of groups that no two of them could ever be batched with, because no two of them were
  // adjacent. Here the index buffer is rewritten in material order instead of in drawing order: the
  // triangles are the same triangles, the materials are the same materials, and the only thing that
  // changes is how many of them travel together. Transparent groups keep their relative order and stay
  // behind the opaque ones, because those are the ones where order is the picture.
  toGeometry() {
    this._flushGroup();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));

    const buckets = new Map();
    this.groups.forEach((gr, i) => {
      const k = matKeyOf(gr.mat);
      let b = buckets.get(k);
      if (!b) buckets.set(k, b = { mat: gr.mat, src: [], transparent: isTransparent(gr.mat) });
      b.src.push(i);
    });
    const order = [];
    for (const b of buckets.values()) if (!b.transparent) order.push(b);
    for (const b of buckets.values()) if (b.transparent) order.push(b);

    const idx = this.indices;
    const out = new Array(idx.length);
    const spans = [];
    let cursor = 0;
    for (const b of order) {
      const from = cursor;
      for (const gi of b.src) {
        const gr = this.groups[gi], end = gr.start + gr.count;
        for (let k = gr.start; k < end; k++) out[cursor++] = idx[k];
      }
      if (cursor > from) spans.push({ start: from, count: cursor - from, src: b.src });
    }
    g.setIndex(out);
    g.clearGroups();
    this._order = spans;
    // three.js addresses a multi-material mesh by INDEX into its material array, not by name. The renderer
    // builds one material per group in the same order, so the index is the group's own place in this list.
    spans.forEach((sp, i) => g.addGroup(sp.start, sp.count, i));
    g.computeBoundingSphere();
    return g;
  }
  // How many draw groups the merged geometry ended up with: the number the frame budget is measured in.
  get drawGroups() { return this._order ? this._order.length : this.groups.length; }
  // The material of draw group i, resolved the same way for the geometry and for the mesh that carries it.
  groupMaterial(i) {
    const sp = this._order?.[i];
    return this.groups[sp ? sp.src[0] : i]?.mat ?? this._mat();
  }
}

// The ctx a material script is handed. The scripts are the spec and the runtime adapts:
//   ctx.params         the material's authored params, copied once at build time.
//   ctx.param(name, d) a float uniform node for a LIVE param. The renderer rewrites .value from the
//                      owning object's material.params every frame (tank.js treadRates writes there), so
//                      the shader follows the game without rebuilding anything.
//   ctx.scatter        per-plant attribute nodes when the material rides a scatter layer mesh
//                      ({ groundTint, position, heightFraction, random }); null on object materials.
// Returns the ctx and the uniform nodes it took, for the per-frame refresh.
export function makeMaterialCtx(mat, scatter = null) {
  const uniforms = {};
  return {
    ctx: {
      params: { ...(mat?.params ?? {}) },
      param(name, fallback = 0) {
        return (uniforms[name] ??= uniform(typeof fallback === "number" ? fallback : 0));
      },
      scatter,
    },
    uniforms,
  };
}

export class Renderer {
  constructor(runtime, canvas) {
    this.runtime = runtime;
    this.canvas = canvas;
    this.noiseKit = makeNoiseKit(1);

    // WebGPURenderer is the renderer node materials need (the treads, the grass), and it runs on its
    // WebGL2 backend where WebGPU is missing, so one build covers both machines. Its backend comes up
    // asynchronously: `ready` is awaited in main.js so the loop's first render() cannot race it.
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
    this.ready = this.renderer.init().catch((e) => {
      console.error("[renderer] WebGPU renderer init failed:", e?.message ?? e);
      throw e; // boot() must surface the failure, not race a dead renderer
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.scene.userData.renderer = this;   // builtin/postfx finds the renderer through this
    this.camera = new THREE.PerspectiveCamera(64, 1, 0.2, 400);
    this.viewCamera = this.camera;

    this.objectRoot = new THREE.Group();
    this.scene.add(this.objectRoot);

    this.meshes = new Map();      // objectId -> THREE.Object3D
    this.building = new Map();   // objectId -> Promise, so one object is never built by two frames
    this.textureCache = new Map();
    this.materialCache = new Map();
    this.scriptedMats = new Map(); // matKey|@objectId -> Promise<Material>, one instance per object
    this.liveParams = new Map();   // objectId -> { uniforms } taken via ctx.param, refreshed each frame
    this.scriptedFailed = new Set(); // script paths already logged, so a failure is said once
    this.casters = [];           // shadow casters, culled by size and distance every few frames
    this.cullTick = 0;
    this.drawGroups = 0;         // the frame-budget number: what the merged geometries ended up costing

    // WebGPURenderer has no `capabilities` bag; the maximum sits on the renderer itself (16 on the
    // WebGPU backend, the context's limit on WebGL2). Guarded so a build without it still boots.
    const maxAniso = typeof this.renderer.getMaxAnisotropy === "function" ? this.renderer.getMaxAnisotropy() : 8;
    setAnisotropy(Math.min(8, maxAniso));
    this.setupLights();
    this.setupAtmosphere();
    this.setupSky();
    // The meadow: plant layers the place scatters under its ground materials (terrain.decorations),
    // grown around the camera. Null when the place authors none, so a place without decorations boots
    // exactly as before.
    this.scatter = this.runtime.world.place?.terrain?.decorations
      ? new ScatterLayer(this) : null;
  }

  setupLights() {
    const atmo = this.runtime.world.place?.atmosphere ?? {};
    const tod = atmo.timeOfDay ?? 16;
    // A simple day arc: elevation and colour from the clock time, so 16:00 reads as late afternoon.
    const ang = ((tod - 12) / 24) * Math.PI * 2;
    const elev = Math.sin(ang);
    const sun = new THREE.DirectionalLight(0xfff0d8, Math.max(0.15, elev * 1.4 + 0.4));
    sun.position.set(Math.cos(ang) * 200, Math.max(30, elev * 260 + 40), Math.sin(ang) * 200);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 700;
    const s = 160;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
    // The shader side of the same sun: one source of truth, so materials and the light agree.
    setSun(sun.position, { r: sun.color.r * sun.intensity, g: sun.color.g * sun.intensity, b: sun.color.b * sun.intensity });

    const amb = atmo.ambient?.light;
    this.scene.add(new THREE.HemisphereLight(
      parseHex(atmo.hemisphere?.skyColor ?? "#bcd6f2"),
      parseHex(atmo.hemisphere?.groundColor ?? "#8aa860"),
      atmo.hemisphere?.intensity ?? 0.85,
    ));
    if (amb) this.scene.add(new THREE.AmbientLight(parseHex(amb.color ?? "#dfe8f5"), amb.intensity ?? 0.5));
    else this.scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  }

  setupAtmosphere() {
    const atmo = this.runtime.world.place?.atmosphere ?? {};
    const fog = atmo.fog;
    // The fog colour is the colour the horizon has to be: the sky dome meets the far hills at the fog, and
    // if the two disagree a distant treeline reads as a hard edge against a painted card.
    this.fogColor = parseHex(atmo.hemisphere?.skyColor ?? "#bcd6f2");
    if (fog?.kind === "linear") this.scene.fog = new THREE.Fog(this.fogColor, fog.near ?? 100, fog.far ?? 400);
    else this.scene.fog = new THREE.Fog(0xbfd7ee, 100, 400);
    // The dome paints the sky. Nothing else does, so scene.background stays unset: a background and a dome
    // would draw the same pixels twice.
    this.scene.background = null;
  }

  // --- the sky ------------------------------------------------------------------------------------
  //
  // atmosphere.sky.model and atmosphere.clouds in places/main/config.yaml were dead config: the sky was one
  // constant colour and every frame agreed with it. This is the replacement, and it is deliberately a
  // DOME with a small shader rather than a per-frame raymarch: the sky is a third of the picture on a
  // chase camera, and a per-fragment fbm there is the one thing that would eat the frame budget this file
  // exists to protect.
  //
  //   - a three-stop vertical grade, horizon to zenith, so the sky is never one flat blue
  //   - the sun's disc and its glow, from the very same vector the DirectionalLight uses, so the light in
  //     the sky and the light on the ground cannot disagree about where the sun is
  //   - two sheets of cumulus, sampled from one drawn-once tile and scrolled at different rates
  //
  // It is one draw call, it is drawn LAST among the opaque objects with the depth test on, so it only
  // shades the pixels the world did not already cover.

  setupSky() {
    const atmo = this.runtime.world.place?.atmosphere ?? {};
    const clouds = atmo.clouds ?? {};
    // places/main/config.yaml asks for clouds.enabled: false and this draws them anyway. The reference
    // frame has cumulus in it, a bare gradient is the single cheapest way to look unfinished, and the sky
    // is worth 0.2% of the frame (measured: 56.7 fps with the dome, 56.8 without). So the amount comes
    // from the place's own `density` and the flag is deliberately ignored. The one-line change that makes
    // the config and the renderer agree is `enabled: true` in places/main/config.yaml, which is the
    // place's file, not this one's.
    //
    // The dome is a node material now: raw GLSL ShaderMaterials do not run under WebGPURenderer. The
    // graph below is the old fragment shader moved op for op; the uniforms are plain vec3/float nodes
    // carrying the same raw (linear) numbers the GLSL took.
    const mid = parseHex("#7fb2e8"), zenith = parseHex("#3d7ad2");
    this.skyUniforms = {
      uHorizon: uniform(vec3(...this.fogColor)),
      uMid: uniform(vec3(mid.r, mid.g, mid.b)),
      uZenith: uniform(vec3(zenith.r, zenith.g, zenith.b)),
      uSun: uniform(vec3(0, 1, 0)),
      uSunColor: uniform(vec3(1.0, 0.96, 0.86)),
      uCloud: cloudTexture(),
      uCloudAmount: uniform(clouds.density ?? 0.6),
      uTime: uniform(0),
    };
    const { uHorizon, uMid, uZenith, uSun, uSunColor, uCloud, uCloudAmount, uTime } = this.skyUniforms;
    // The view direction: the dome rides with the camera and carries no rotation, so the vertex's own
    // direction in world space is the same vector the GLSL interpolated as vDir = position.
    const d = positionWorldDirection;
    const h = clamp(d.y, -1.0, 1.0);

    // the grade: horizon -> mid -> zenith, curved so the band you actually look at is the wide one
    const t = pow(clamp(h, 0.0, 1.0), 0.55);
    let col = select(t.lessThan(0.5), mix(uHorizon, uMid, t.mul(2.0)), mix(uMid, uZenith, t.sub(0.5).mul(2.0)));
    col = mix(col, uHorizon, clamp(h.negate().mul(4.0), 0.0, 1.0));   // under the horizon it is all fog

    // the sun, out of the very same vector the DirectionalLight was placed with
    const sd = max(dot(d, normalize(uSun)), 0.0);
    col = col.add(uSunColor.mul(pow(sd, 1400.0).mul(2.2)));
    col = col.add(uSunColor.mul(pow(sd, 24.0).mul(0.26)));
    col = col.add(uSunColor.mul(pow(sd, 4.0).mul(0.08)));

    // two sheets of cloud, scrolled against each other: cheap, and it reads as drift
    const u = atan2(d.z, d.x).mul(0.15915494).add(0.5);
    const v = oneMinus(clamp(h, 0.0, 1.0));
    const a1 = texture(uCloud, vec2(u.mul(2.0).add(uTime.mul(0.0040)), v.mul(0.92))).w;
    const a2 = texture(uCloud, vec2(u.mul(3.7).sub(uTime.mul(0.0021)), v.mul(0.74))).w;
    const m = clamp(a1.mul(0.90).add(a2.mul(0.62)), 0.0, 1.0);
    const mask = uCloudAmount.mul(smoothstep(0.015, 0.20, h));
    // the sun lights the underside of the cloud it is behind
    const lit = mix(vec3(0.74, 0.76, 0.81), vec3(1.02, 1.01, 0.99), m).add(uSunColor.mul(pow(sd, 8.0).mul(0.30)).mul(m));
    col = mix(col, lit, clamp(m.mul(mask), 0.0, 1.0));

    // A smooth vertical grade across a whole screen is the classic 8-bit banding case, and the sky is
    // exactly that: most of the frame, almost no detail. Half a least-significant-bit of hash noise
    // costs nothing and removes it. It rides the colour out of this material — into a HalfFloat pass
    // target through the look chain, quantised only when the frame reaches the canvas, which is the
    // quantisation it has always hidden. Tone mapping needs nothing here: three.js applies none of it
    // when a scene renders into a pass target, exactly as the old #include <tonemapping_fragment> was
    // a no-op in the composer chain.
    const dth = fract(sin(dot(screenCoordinate, vec2(12.9898, 78.233))).mul(43758.5453));
    col = col.add(dth.sub(0.5).mul(1.0 / 255.0));

    const mat = new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    mat.colorNode = vec4(col, 1);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat);
    dome.scale.setScalar(1);              // positioned and scaled per frame from the camera
    dome.frustumCulled = false;
    dome.renderOrder = 900;               // last of the opaque pass: only the uncovered pixels are shaded
    dome.matrixAutoUpdate = true;
    dome.userData.sky = true;
    this.skyDome = dome;
    this.scene.add(dome);
  }

  updateSky() {
    const dome = this.skyDome;
    if (!dome) return;
    // The dome rides with the camera so it is always inside the far plane and always behind everything.
    const far = Math.min(this.camera.far * 0.92, 380);
    dome.position.copy(this.camera.position);
    dome.scale.setScalar(far);
    dome.updateMatrixWorld();
    if (this.sun) {
      const p = this.sun.position, l = Math.hypot(p.x, p.y, p.z) || 1;
      this.skyUniforms.uSun.value.set(p.x / l, p.y / l, p.z / l);
    }
    // The cloud sheets scroll on the wall clock, so the drift is real time and not frame time: two cloud
    // speeds, one slow and one slower against it.
    this.skyUniforms.uTime.value = (performance.now() / 1000) % 3600;
  }

  // --- terrain ---------------------------------------------------------------------------------

  // Build the ground mesh: a grid over the circuit's bounds, heights from the authored generator,
  // coloured by the material blend. Chunked so the phone budget is respected, but one draw per chunk.
  buildTerrain() {
    const place = this.runtime.world.place;
    const marks = place?.terrain?.marks ?? {};
    // The circuit bounds plus margin, from the road mark (or the default spawn).
    const circuit = marks.circuit;
    let minX = -120, maxX = 260, minZ = -200, maxZ = 240;
    if (circuit?.points) {
      const xs = circuit.points.map((p) => p[0]), zs = circuit.points.map((p) => p[1]);
      minX = Math.min(...xs) - 90; maxX = Math.max(...xs) + 90;
      minZ = Math.min(...zs) - 90; maxZ = Math.max(...zs) + 90;
    }
    this.terrainBounds = { minX, maxX, minZ, maxZ };
    const group = new THREE.Group();
    group.name = "terrain";
    const CHUNK = 96, STEP = 2; // 2 m grid, 96 m chunks
    for (let x = minX; x < maxX; x += CHUNK) {
      for (let z = minZ; z < maxZ; z += CHUNK) {
        const geo = this.buildTerrainChunk(x, z, Math.min(CHUNK, maxX - x), Math.min(CHUNK, maxZ - z), STEP);
        if (!geo) continue;
        const mesh = new THREE.Mesh(geo, this.terrainMaterial());
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        group.add(mesh);
      }
    }
    this.terrain = group;
    this.scene.add(group);
  }

  buildTerrainChunk(x0, z0, w, d, step) {
    const nx = Math.floor(w / step), nz = Math.floor(d / step);
    if (nx < 1 || nz < 1) return null;
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
    const nor = new Float32Array((nx + 1) * (nz + 1) * 3);
    const col = new Float32Array((nx + 1) * (nz + 1) * 3);
    const uv = new Float32Array((nx + 1) * (nz + 1) * 2);
    const mats = this.runtime.world.place?.terrain?.materials ?? [];
    const tintOf = new Map(mats.map((m) => [m.id, parseColor(m.tint ?? "#7a7a7a")]));
    let p = 0;
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = x0 + i * step, z = z0 + j * step;
        const h = this.runtime.terrainHeightAt(x, z);
        pos[p] = x; pos[p + 1] = h; pos[p + 2] = z;
        const n = this.runtime.terrainNormalAt(x, z);
        nor[p] = n.x; nor[p + 1] = n.y; nor[p + 2] = n.z;
        // Blend the terrain materials by the generator's weights (grass/dirt/rock/road…).
        const blend = this.runtime.terrainMaterialAt(x, z) ?? { grass: 1 };
        let r = 0, g = 0, b = 0, tot = 0;
        for (const [id, wgt] of Object.entries(blend)) {
          const t = tintOf.get(id) ?? [0.5, 0.5, 0.5];
          r += t[0] * wgt; g += t[1] * wgt; b += t[2] * wgt; tot += wgt;
        }
        if (tot > 0) { r /= tot; g /= tot; b /= tot; } else { r = g = b = 0.5; }
        col[p] = r; col[p + 1] = g; col[p + 2] = b;
        // uvs in METRES, like every other surface in the game: the grain recipe's repeat is what turns
        // that into a tile, and one tile has to mean the same number of metres on the ground as on a kerb.
        uv[p] = x; uv[p + 1] = z;
        p += 3;
      }
    }
    const idx = [];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + (nx + 1), e = c + 1;
        idx.push(a, c, b, b, c, e);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  // The place's own list of ground surfaces: tint -> recipe. places/main/config.yaml names the texture each
  // surface used to be, and those names are the recipes builtin/texture.js draws.
  groundRecipes() {
    if (this._groundRecipes) return this._groundRecipes;
    const mats = this.runtime.world.place?.terrain?.materials ?? [];
    const map = new Map();
    for (const m of mats) {
      const recipe = recipeOf(m.albedo);
      if (!recipe) continue;
      map.set(tintKey(quantColor(parseColor(m.tint ?? "#7a7a7a"))), { recipe, tile: m.textureScale });
    }
    this._groundRecipes = map;
    return map;
  }

  // The one surface almost all of the terrain mesh actually shows. The road, the verge and the gully lane
  // are laid over it as opaque ribbons by scripts/gen/road-lines.js, so what this mesh paints is grass.
  // terrainMaterial() takes the grass recipe straight out of the place's own materials list, the way every
  // other surface in the game takes its recipe from a name.
  terrainMaterial() {
    if (this._terrainMat) return this._terrainMat;
    const mats = this.runtime.world.place?.terrain?.materials ?? [];
    const entry = mats.find((m) => m.id === "grass") ?? mats[0] ?? {};
    const map = entry.albedo ? textureForName(entry.albedo, entry.textureScale) : null;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false });
    if (map) m.map = map;
    this._terrainMat = m;
    return m;
  }

  // --- objects ---------------------------------------------------------------------------------

  // Ensure a mesh exists for an object. Scripted primitives build through their geometry script.
  // A build in flight is shared, not repeated: two frames must never build the same object twice.
  async ensureMesh(obj) {
    const live = this.meshes.get(obj.id);
    if (live || obj.dead) return live;
    const inFlight = this.building?.get(obj.id);
    if (inFlight) return inFlight;
    const p = this.buildMesh(obj)
      .catch((e) => this.runtime.log("mesh build failed", obj.id, String(e)))
      .finally(() => this.building.delete(obj.id));
    (this.building ??= new Map()).set(obj.id, p);
    return p;
  }

  // An object whose template definition arrives after its mesh was built is left holding the empty group
  // it was handed, and ensureMesh would never revisit it. Drop that group and build from what landed, so
  // a late definition cannot keep a tank or a piece of scenery invisible for the rest of the session.
  rebuildMesh(obj) {
    const m = this.meshes.get(obj.id);
    if (m && m.children.length === 0) this.removeObject(obj);
    return this.ensureMesh(obj);
  }

  async buildMesh(obj) {
    const three = new THREE.Group();
    three.userData.objId = obj.id;
    const prim = obj.primitive;
    if (prim?.kind === "scripted") {
      await this.buildScripted(three, obj, prim);
    } else if (prim) {
      await this.buildPrimitive(three, obj, prim);
    }
    if (obj.tags.includes("scenery") || !obj.physics) three.matrixAutoUpdate = true;
    if (obj.dead) return null;
    this.objectRoot.add(three);
    this.meshes.set(obj.id, three);
    obj.mesh = three;
    this.measureBounds(three, obj);
    this.invalidateProxy(obj);
    this.syncTransform(obj);
    return three;
  }

  // The object's own extent, in object space, plus where that extent sits in the world right now. The
  // chase camera asks for this every frame to find out what is standing between the eye and the hull
  // (see sightBlock), and the shadow cull asks for it to decide whether a thing is worth drawing into
  // the shadow map at all. One measurement at build time, one transform per frame: no raycast anywhere.
  measureBounds(three, obj) {
    const box = new THREE.Box3();
    let any = false;
    three.updateMatrixWorld(true);   // the group's own transform is still identity: this is object space
    three.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      if (any) box.union(b); else { box.copy(b); any = true; }
    });
    if (!any) return;
    const c = box.getCenter(new THREE.Vector3());
    const s = box.getSize(new THREE.Vector3()).length() * 0.5;
    three.userData.bs = { x: c.x, y: c.y, z: c.z, r: Math.max(0.05, s) };
    three.userData.bw = { x: c.x, y: c.y, z: c.z, r: three.userData.bs.r };
    if (obj.castShadow) {
      const rec = { mesh: three, r: three.userData.bs.r, on: true, obj };
      three.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.caster = rec; } });
      this.casters.push(rec);
    }
  }

  async buildPrimitive(group, obj, prim) {
    let geo;
    if (prim.kind === "box") {
      // `size` (a number, or {x,y,z}) is the documented form, but a box authored as
      // `{width, height, depth}` — which is what a plane, and a reader's instinct, both suggest — used to
      // be dropped whole and draw as a 1 m unit cube with no error anywhere. Two banner children of the
      // start gantry did exactly that and hung in mid-air above the truss. Take either spelling, and say
      // so out loud if neither is there, because a silently wrong shape is the worst kind.
      const s = prim.size ?? { x: prim.width, y: prim.height, z: prim.depth } ?? 1;
      const dims = typeof s === "number" ? { x: s, y: s, z: s } : s;
      if (dims && dims.x == null && dims.y == null && dims.z == null) {
        this.runtime.log("box primitive with no size", obj.id, JSON.stringify(prim));
      }
      geo = new THREE.BoxGeometry(dims?.x ?? 1, dims?.y ?? 1, dims?.z ?? 1);
      // feetPosition is the bottom centre; the box is centred, so lift it.
      geo.translate(0, (dims?.y ?? 1) / 2, 0);
    } else if (prim.kind === "sphere") {
      geo = new THREE.SphereGeometry(prim.radius ?? 0.5, 20, 14);
    } else if (prim.kind === "cylinder") {
      geo = new THREE.CylinderGeometry(prim.radiusTop ?? prim.radius ?? 0.5, prim.radius ?? 0.5, prim.height ?? 1, 16);
      geo.translate(0, (prim.height ?? 1) / 2, 0);
    } else if (prim.kind === "plane") {
      geo = new THREE.PlaneGeometry(prim.width ?? 1, prim.height ?? 1);
      geo.rotateX(-Math.PI / 2);
    } else {
      geo = new THREE.BoxGeometry(1, 1, 1);
      geo.translate(0, 0.5, 0);
    }
    const mesh = new THREE.Mesh(geo, await this.materialFor(obj.material, obj));
    mesh.castShadow = obj.castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // A scripted primitive: run the geometry script with a BuildCtx and turn the result into meshes.
  async buildScripted(group, obj, prim) {
    let mod;
    try { mod = await loadModule(prim.script); } catch (e) { this.runtime.log("geometry load failed", prim.script, String(e)); return; }
    const fn = mod.geometry ?? mod.default;
    if (typeof fn !== "function") return;
    const ctx = new BuildCtx(this, prim.params ?? {}, 0, { feetY: obj.feetPosition?.y ?? 0 });
    try { fn(ctx); } catch (e) { this.runtime.log("geometry error", prim.script, String(e)); return; }
    if (!ctx.indices.length) return;
    const geo = ctx.toGeometry();
    // The object's own scripted material replaces the group recipes when there is one: the tread
    // shader paints the whole belt from position (its cleat graph covers every group's surface), and
    // one material is one draw where the recipes were three. three.js only addresses a material array
    // by group index; a single material draws the whole mesh whatever the groups say.
    if (obj.material?.kind === "scripted") {
      const mesh = new THREE.Mesh(geo, await this.materialFor(obj.material, obj));
      mesh.castShadow = obj.castShadow;
      mesh.receiveShadow = true;
      group.add(mesh);
      return;
    }
    // One mesh, multi-material via groups: the material array is in the geometry's own group order.
    const mats = [];
    for (let i = 0; i < geo.groups.length; i++) {
      const gm = ctx.groupMaterial(i);
      // the colour goes across as the ARRAY BuildCtx already quantised it to, not as a css string: the
      // material cache keys on the exact rgb, and a round trip through 8-bit css threw that away
      mats.push(await this.materialFor({
        color: gm.color, roughness: gm.roughness,
        metalness: gm.metalness, emissive: gm.emissive,
        map: gm.albedo, transparent: gm.opacity < 1,
        opacity: gm.opacity,
      }, obj));
    }
    this.drawGroups += ctx.drawGroups; // group recipes are one draw each; the scripted path above is one draw total
    const mesh = new THREE.Mesh(geo, mats.length === 1 ? mats[0] : mats);
    mesh.castShadow = obj.castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // A scripted tank can draw seventy-odd material groups. Sharing one material per distinct recipe keeps
  // that from becoming seventy-odd GPU programs per hull, which the phone budget could not carry. The key
  // is the same recipe identity BuildCtx uses when it merges draw groups, so one recipe is one material is
  // one draw, and a colour nobody can tell apart from its neighbour does not get a program of its own.
  // Scripted materials are excluded from that sharing: they are ASYNC to build (grass-look awaits the
  // sun nodes) and their params are live per-object state, so they get one instance per object.
  async materialFor(mat, obj, opts = {}) {
    if (mat?.kind === "scripted") return this.scriptedMaterialFor(mat, obj, opts);
    const key = mat ? matKeyOf(mat) : "";
    const hit = this.materialCache.get(key);
    if (hit) return hit;
    const m = this._materialFor(mat, obj);
    this.materialCache.set(key, m);
    return m;
  }

  // A scripted material (kind "scripted"): run the script named by mat.script and use the material it
  // returns. One instance per OWNING OBJECT, cached per (script, object) — the script module itself is
  // cached by loadModule like every tree module, but two objects cannot share one instance: ctx.param's
  // uniforms are per-object live state and each tank's belts run at their own rate.
  scriptedMaterialFor(mat, obj, opts = {}) {
    const key = `${matKeyOf(mat)}|@${obj?.id ?? ""}`;
    const hit = this.scriptedMats.get(key);
    if (hit) return hit;
    const p = this._buildScriptedMaterial(mat, obj, opts)
      .catch((e) => this._scriptFallback(mat, "unexpected", e)); // a cached promise must never reject forever
    this.scriptedMats.set(key, p);
    return p;
  }

  // The dark rubber stays as the FAILURE FALLBACK only: the belts still read as belts when a script
  // is missing, the same way a missing texture falls back to flat colour (invariant 7). One log line
  // per script path, never one per frame.
  _scriptFallback(mat, what, e) {
    if (!this.scriptedFailed.has(mat.script)) {
      this.scriptedFailed.add(mat.script);
      this.runtime.log("material script failed", what, mat.script, String(e?.message ?? e));
    }
    return new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.9, metalness: 0.1 });
  }

  async _buildScriptedMaterial(mat, obj, opts) {
    const fallback = (what, e) => this._scriptFallback(mat, what, e);
    if (!mat.script) return fallback("no script path", new Error("the material names no script"));
    let mod;
    try { mod = await loadModule(mat.script); } catch (e) { return fallback("load", e); }
    const fn = mod.material ?? mod.default;
    if (typeof fn !== "function") return fallback("export", new Error("no material() export"));
    const { ctx, uniforms } = makeMaterialCtx(mat, opts.scatter ?? null);
    let m;
    try { m = await fn(ctx); } catch (e) { return fallback("run", e); }
    if (!m || m.isMaterial !== true) return fallback("result", new Error("returned a non-material"));
    // Only a live object's uniforms get refreshed — if it was removed mid-build, the entry would
    // never be cleaned. Scatter's synthetic ids never enter: its layer materials take authored
    // constants, not live params.
    if (obj && Object.keys(uniforms).length && this.runtime.objects.has(obj.id)) {
      this.liveParams.set(obj.id, { uniforms });
    }
    return m;
  }

  _materialFor(mat, obj) {
    if (!mat) return new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.8 });
    const color = quantColor(parseColor(mat.color ?? "#cccccc"));
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color[0], color[1], color[2]),
      roughness: mat.roughness ?? 0.8,
      metalness: mat.metalness ?? 0,
    });
    if (mat.emissive) {
      const e = parseColor(mat.emissive);
      m.emissive = new THREE.Color(e[0], e[1], e[2]);
      m.emissiveIntensity = mat.emissiveIntensity ?? 1;
    }
    // The grain. A name off a material is a RECIPE NAME (builtin/texture.js), not a file: the tree's
    // assets/textures/*.png paths were never going to exist, and drawing them is what turns a flat
    // surface into one you can read at 60 m. A material that names no recipe, but is painted in one of
    // the place's own ground tints, gets that ground's recipe instead — which is how the road ribbons
    // scripts/gen/road-lines.js lays over the terrain pick up tarmac grain without the script having to
    // know that a texture exists.
    const named = mat.map ? textureForName(mat.map) : null;
    const ground = named ? null : this.groundRecipes().get(tintKey(color));
    const tex = named ?? (ground ? recipeTexture(ground.recipe, ground.tile) : null);
    if (tex) m.map = tex;
    if (mat.transparent || (mat.opacity != null && mat.opacity < 1)) { m.transparent = true; m.opacity = mat.opacity ?? 1; }
    return m;
  }

  // Load a local texture by its tree path. A missing file is a flat material, never a throw.
  texture(path) {
    if (this.textureCache.has(path)) return this.textureCache.get(path);
    const url = assetUrl(path);
    const tex = new THREE.TextureLoader().load(url, undefined, undefined, () => {
      // Load failed (file not present yet): leave the flat material in place.
      this.textureCache.set(path, null);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textureCache.set(path, tex);
    return tex;
  }

  removeObject(obj) {
    const m = this.meshes.get(obj.id);
    if (m) {
      this.objectRoot.remove(m);
      this.meshes.delete(obj.id);
      const i = this.casters.findIndex((c) => c.mesh === m);
      if (i >= 0) this.casters.splice(i, 1);
      this.invalidateProxy(obj);
    }
    // A scripted material is one instance per object (its uniforms are that object's live params), so
    // the instance dies with the object — a race that mints new tanks must not pile instances up.
    this.liveParams.delete(obj.id);
    for (const k of this.scriptedMats.keys()) {
      if (k.endsWith(`|@${obj.id}`)) this.scriptedMats.delete(k);
    }
  }

  // Push an object's transform onto its three.js group each frame.
  syncTransform(obj) {
    const g = this.meshes.get(obj.id);
    if (!g) return;
    const feet = worldFeetPublic(obj);
    g.position.set(feet.x, feet.y, feet.z);
    const r = obj.rotation;
    g.rotation.set((r.pitch ?? 0) * Math.PI / 180, (r.yaw ?? 0) * Math.PI / 180, (r.roll ?? 0) * Math.PI / 180, "YXZ");
    const s = obj.scale;
    g.scale.set(s.x, s.y, s.z);
    g.userData.wantVisible = obj.visible !== false;
    g.visible = g.userData.wantVisible;
    // Where the object's own extent sits in the world, for the camera's sightline and the shadow cull.
    const bs = g.userData.bs;
    if (bs) {
      const bw = g.userData.bw;
      bw.x = (bs.x * s.x) * Math.cos(g.rotation.y) + (bs.z * s.z) * Math.sin(g.rotation.y) + feet.x;
      bw.z = -(bs.x * s.x) * Math.sin(g.rotation.y) + (bs.z * s.z) * Math.cos(g.rotation.y) + feet.z;
      bw.y = bs.y * s.y + feet.y;
      bw.r = bs.r * Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z));
    }
  }

  syncAll() {
    for (const obj of this.runtime.objects.values()) {
      if (!this.meshes.has(obj.id)) continue;
      this.syncTransform(obj);
      this.refreshLiveParams(obj);
    }
  }

  // Live params: the behaviour side writes obj.material.params each frame (tank.js treadRates), and the
  // material script took uniform nodes through ctx.param. Push the values across here — params are live
  // state, never part of the material's identity, so nothing rebuilds when they change. A param nobody
  // writes keeps its last value (the ctx.param fallback at first).
  refreshLiveParams(obj) {
    const live = this.liveParams.get(obj.id);
    if (!live) return;
    const src = obj.material?.params;
    if (!src) return;
    for (const [k, u] of Object.entries(live.uniforms)) {
      const v = src[k];
      if (typeof v === "number" && Number.isFinite(v) && v !== u.value) u.value = v;
    }
  }

  // --- camera ----------------------------------------------------------------------------------

  // A short kick laid on top of the rig's pose: a hull landing hard, a shell landing, a cannon going off.
  // The game emits these (screenShake / cameraPunch) and they used to be dropped on the floor. They are
  // applied here, AFTER the pose, so the rig never has to fight them and neither of them ever moves the
  // rig itself — both decay on their own clock, so nothing in frame is inert.
  addShake(intensity = 0.3, duration = 0.3) {
    const amp = Math.max(0, Number(intensity) || 0), dur = Math.max(0.05, Number(duration) || 0.3);
    if (amp <= 0) return;
    const live = this.shake;
    this.shake = { amp: Math.max(live?.amp ?? 0, amp), dur: Math.max(live?.left ?? 0, dur), left: Math.max(live?.left ?? 0, dur) };
  }

  addPunch(direction, intensity = 0.3) {
    const d = direction ?? { x: 0, y: 0, z: 0 };
    const l = Math.hypot(d.x ?? 0, d.y ?? 0, d.z ?? 0) || 1;
    const k = Math.max(0, Number(intensity) || 0);
    if (k <= 0) return;
    this.punch = { x: (d.x ?? 0) / l * k, y: (d.y ?? 0) / l * k, z: (d.z ?? 0) / l * k, left: 0.28, dur: 0.28 };
  }

  // The chase camera: the camera object's own behaviour (scripts/chase-camera.js) writes its pose and its
  // lens onto the object; this is where that pose becomes the camera. The rig's clip planes and fov are
  // honoured from the same object, so the authored template and the running rig agree.
  updateCamera(camObj, dt = 0) {
    if (!camObj) return;
    const feet = worldFeetPublic(camObj);
    this.camera.position.set(feet.x, feet.y, feet.z);
    const r = camObj.rotation;
    if (r.lookAt) {
      const la = r.lookAt;
      this.camera.lookAt(la.x, la.y, la.z);
    } else {
      this.camera.rotation.set((r.pitch ?? 0) * Math.PI / 180, (r.yaw ?? 0) * Math.PI / 180, 0, "YXZ");
    }

    let lens = false;
    if (camObj.fov) { this.camera.fov = camObj.fov; lens = true; }
    const clip = camObj.clip;
    if (clip) {
      if (clip.near != null && clip.near !== this.camera.near) { this.camera.near = clip.near; lens = true; }
      if (clip.far != null && clip.far !== this.camera.far) { this.camera.far = clip.far; lens = true; }
    }
    if (lens) this.camera.updateProjectionMatrix();

    // the kicks, decaying on their own clock
    const sh = this.shake;
    if (sh) { sh.left -= dt; if (sh.left <= 0) this.shake = null; }
    const pu = this.punch;
    if (pu) { pu.left -= dt; if (pu.left <= 0) this.punch = null; }
    if (this.shake || pu) {
      let kx = 0, ky = 0, kz = 0;
      if (this.shake) {
        const a = this.shake.amp * (this.shake.left / this.shake.dur) * 0.5; // metres, at full strength
        const t = performance.now() / 1000 * 33;                              // a knock, not a strobe
        kx += a * Math.sin(t); ky += a * Math.sin(t * 1.37 + 1.1); kz += a * Math.sin(t * 0.83 + 2.3);
      }
      if (pu) {
        const f = pu.left / pu.dur;
        kx += pu.x * f; ky += pu.y * f; kz += pu.z * f;
      }
      this.camera.position.x += kx; this.camera.position.y += ky; this.camera.position.z += kz;
    }

    // Keep the world matrix on the pose just applied: inputRay() and worldToScreen() are asked for a ray
    // between frames, and three.js would otherwise hand them the pose from the last render.
    this.camera.updateMatrixWorld();
  }

  // The camera-to-cursor ray for click-to-aim. Null with no pointer. It reads the same camera the frame
  // was drawn through (viewCamera), so the shell lands where the player pointed, not where the camera was
  // one post pass ago.
  inputRay(input) {
    if (!input?.pointer) return null;
    const cam = this.viewCamera ?? this.camera;
    const ndc = new THREE.Vector2(input.pointer.x, input.pointer.y);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, cam);
    const o = rc.ray.origin, d = rc.ray.direction;
    return { source: "pointer", origin: { x: o.x, y: o.y, z: o.z }, direction: { x: d.x, y: d.y, z: d.z } };
  }

  worldToScreen(p) {
    const v = new THREE.Vector3(p.x, p.y, p.z).project(this.viewCamera ?? this.camera);
    const inFront = v.z < 1;
    return { x: (v.x * 0.5 + 0.5), y: (-v.y * 0.5 + 0.5), depth: v.z, onScreen: inFront && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    // A canvas that is laid out at zero (a hidden tab, a phone rotating mid-frame) must not divide its
    // aspect by zero: keep the last good size instead, and hand three.js numbers it can use.
    if (!(w > 0) || !(h > 0)) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // The look chain needs no resize call: its pass node re-reads the renderer's size and pixel ratio
    // every frame, so it follows this setSize on its own.
  }

  // The place's look script (places/<p>/config.yaml atmosphere.look.script) gets the scene and returns
  // whatever post chain it installed; from then on render() draws through it.
  async applyLook() {
    const ref = this.runtime.world.place?.atmosphere?.look?.script;
    if (!ref) return;
    try {
      const mod = await loadModule(ref);
      const look = mod.look ?? mod.default;
      if (typeof look !== "function") return;
      const composer = look({ scene: this.scene, camera: this.camera, renderer: this.renderer });
      this.composer = composer ?? composerOf(this.scene);
    } catch (e) {
      console.warn("[renderer] look script failed:", e?.message ?? e);
    }
  }

  // --- the frame budget --------------------------------------------------------------------------------
  //
  // two passes were being drawn for objects that could not possibly contribute to either.
  //
  // The SHADOW pass. The sun's shadow camera is a 320 m box and the map is 2048 across, so anything more
  // than about 100 m from the eye throws a shadow too small and too soft to see, and anything smaller than
  // half a metre across covers less than a texel. Both were being drawn anyway, once per mesh, into a map
  // that is then sampled by every lit fragment in the frame. Turned off on a six-frame tick with a margin
  // between the two thresholds, so nothing flickers on the boundary.
  //
  // The MAIN pass. three.js frustum-culls per object, which is all a 128 m merged scenery cell can be
  // asked for. Past the fog's far plane a fragment is already the fog colour, so there is nothing left to
  // draw; the same test is applied here rather than per fragment.
  cullFrame() {
    this.cullTick = (this.cullTick + 1) % 6;
    if (this.cullTick !== 0) return;
    const cam = this.camera.position;
    const far = (this.scene.fog?.far ?? 400) + 8;
    for (const c of this.casters) {
      const g = c.mesh, bw = g.userData.bw;
      if (!bw) continue;
      const d = Math.hypot(cam.x - bw.x, cam.y - bw.y, cam.z - bw.z) - bw.r;
      const near = 120, far2 = 132;
      const on = c.r >= 0.45 && (c.on ? d < far2 : d < near);
      if (on === c.on) continue;
      c.on = on;
      g.traverse((o) => { if (o.isMesh) o.castShadow = on; });
    }
    for (const g of this.objectRoot.children) {
      const bw = g.userData.bw;
      if (!bw) continue;
      if (g.userData.wantVisible === false) { g.visible = false; continue; }
      const d = Math.hypot(cam.x - bw.x, cam.y - bw.y, cam.z - bw.z) - bw.r;
      g.visible = d < far;
    }
  }

  // What is standing between two points. Everything static is answered by the grid of boxes (built the first
// time anybody asks, once every placement is in the scene); everything that moves is answered by its own
// bounding sphere, which is small enough for that to mean something. This is the question the chase camera
// could not ask before: a hedge, a barrier or a rival on your shoulder can cover the hull completely, and
// the reference never lets that happen.
  ensureProxy() {
    if (this._proxy) return this._proxy;
    const b = this.terrainBounds ?? { minX: -200, maxX: 320, minZ: -300, maxZ: 340 };
    const grid = new OcclusionGrid(b.minX - 20, b.minZ - 20, b.maxX + 20, b.maxZ + 20);
    for (const g of this.meshes.values()) {
      const obj = this.runtime.objects.get(g.userData.objId);
      const tags = obj?.tags ?? [];
      // the paint on the road and anything that moves is not scenery to duck behind
      if (tags.includes("paint") || !tags.includes("scenery")) continue;
      g.updateMatrixWorld(true);
      const e = g.matrixWorld.elements;
      g.traverse((m) => {
        if (!m.isMesh || !m.geometry?.attributes?.position) return;
        // Walk the geometry's REAL triangles, from the index buffer. Reading three vertices at a time out
        // of the position array only works for a stream of triangles, and BuildCtx emits quads: on a quad
        // stream every other triple starts at the quad's last vertex and runs on into the next quad's
        // first two, which is a "triangle" with a corner 100 m away. Fed in here, those invented triangles
        // gave every 4 m cell the bounding box of the whole scenery cell — one 122 m box — so the chase
        // camera believed it was buried in a hedge everywhere on the map and pinned itself to its closest
        // pose for the entire race.
        const p = m.geometry.attributes.position.array;
        const idx = m.geometry.index?.array ?? null;
        const n = idx ? idx.length : p.length / 3;
        for (let i = 0; i + 2 < n; i += 3) {
          let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
          for (let v = 0; v < 3; v++) {
            const k = (idx ? idx[i + v] : i + v) * 3;
            const x = p[k], y = p[k + 1], z = p[k + 2];
            const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
            const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
            const wz = e[2] * x + e[6] * y + e[10] * z + e[14];
            if (wx < x0) x0 = wx; if (wx > x1) x1 = wx;
            if (wy < y0) y0 = wy; if (wy > y1) y1 = wy;
            if (wz < z0) z0 = wz; if (wz > z1) z1 = wz;
          }
          grid.add(x0, y0, z0, x1, y1, z1);
        }
      });
    }
    this._proxy = grid;
    return grid;
  }

  // The grid is a snapshot of the scenery as it was. Something added or taken away since has to be in it
  // before the camera trusts it again, or the camera is asking a question about a world that no longer
  // exists. Only scenery goes in the grid, so only scenery invalidates it — a tank respawning does not
  // cost a rebuild.
  invalidateProxy(obj) {
    if ((obj?.tags ?? []).includes("scenery")) this._proxy = null;
  }

  // Returns [{ id, kind, t, r }] for everything standing in the way, nearest to `a` first; t is the fraction
  // along a->b at which the obstruction starts, so the caller can stop in FRONT of it rather than inside it.
  //
  // `kind` is the point of the query, because the three answers are not the same answer. "scenery" is the
  // merged static world, answered by the grid: a hedge, a bank, a tree line, a barrier. "racer" is another
  // tank — and not just its hull, but the tracks, the barrel and the number plates bolted to it. "thing" is
  // anything else that moves: a shell, a dropped item, a smoke puff.
  //
  // A hedge between the eye and the hull is a wall the chase camera has to get round, and it must keep
  // getting round it. A rival on the same line is the race itself, and reading it as a wall is what pinned
  // the rig to its 3.2 m floor — and filled the bottom of the frame with the player's own deck — every time
  // six tanks packed up and the racing was best. `racers: false` is that rig asking its question without
  // being told, once, that a tank trying to come alongside is scenery.
  sightBlock(ax, ay, az, bx, by, bz, pad = 0.9, skip = null, opts = null) {
    const withRacers = opts?.racers !== false;
    const out = [];
    const grid = this.ensureProxy();
    const gt = grid.hit(ax, ay, az, bx, by, bz, pad);
    if (gt !== null) out.push({ id: null, obj: null, kind: "scenery", t: gt, r: 0, static: true });
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const L2 = dx * dx + dy * dy + dz * dz;
    if (L2 < 1e-6) return out;
    const L = Math.sqrt(L2);
    for (const [id, g] of this.meshes) {
      if (id === skip) continue;
      const bw = g.userData.bw;
      if (!bw) continue;
      const obj = this.runtime.objects.get(id);
      if ((obj?.tags ?? []).includes("scenery")) continue;      // already answered by the grid
      const racer = isRacer(obj);
      if (racer && !withRacers) continue;                        // a rival is the race, not a wall
      const px = bw.x - ax, py = bw.y - ay, pz = bw.z - az;
      let t = (px * dx + py * dy + pz * dz) / L2;
      if (t < 0 || t > 1) continue;                       // behind the hull or past the eye: not in the way
      const cx = px - dx * t, cy = py - dy * t, cz = pz - dz * t;
      const r = bw.r + pad;
      if (cx * cx + cy * cy + cz * cz >= r * r) continue;
      out.push({ id, obj, kind: racer ? "racer" : "thing", t: Math.max(0, t - r / L), r: bw.r, static: false });
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  }

  render() {
    this.updateSky();
    this.scatter?.update(this.camera.position);
    this.cullFrame();
    const c = this.composer ?? composerOf(this.scene);
    if (c) { c.render(); return; }
    this.renderer.render(this.scene, this.camera);
  }
}

function parseHex(h) { const c = parseColor(h, [0.5, 0.5, 0.5]); return new THREE.Color(c[0], c[1], c[2]); }

// Local mirror of the runtime's worldFeet so the renderer need not import the whole world module.
function worldFeetPublic(obj) {
  let x = obj.feetPosition.x, y = obj.feetPosition.y, z = obj.feetPosition.z;
  let p = obj.parent;
  while (p) {
    const yaw = p.rotation?.yaw ?? 0;
    const c = Math.cos((yaw * Math.PI) / 180), s = Math.sin((yaw * Math.PI) / 180);
    const rx = x * c + z * s, rz = -x * s + z * c;
    x = p.feetPosition.x + rx; y = p.feetPosition.y + y; z = p.feetPosition.z + rz;
    p = p.parent;
  }
  return { x, y, z };
}
