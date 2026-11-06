// The meadow's placement half. places/<p>/config.yaml terrain.decorations names the plant layers
// (layers.<name>.items[].script draws one plant, layers.<name>.density plants per square metre), which
// ground each layer scatters under (bindings: <ground material id> -> [layer names]), how far the ring
// reaches (settings.maxDistance), over which distance it thins out (settings.fadeDistance) and how many
// plants it may hold (settings.budget). A layer with material.kind "scripted" hands its whole surface
// to a material script (scripts/grass-look.js), which reads the per-plant facts through ctx.scatter:
//
//   ctx.scatter.groundTint     vec3   the ground's own blended tint at the plant's feet
//   ctx.scatter.position       vec3   the feet in world metres, one value per plant
//   ctx.scatter.heightFraction float  0 at the feet, 1 at the plant's own tip
//   ctx.scatter.random         float  one stable 0..1 per plant
//
// The engine keeps placement (this file); the material script owns the surface — the split
// grass-look.js's own header states. Plants sit on a jittered grid fixed in WORLD space and hashed per
// cell, so the plant at a spot keeps its size, turn and colour across rebuilds: the meadow does not
// shuffle when the ring moves over it. The ring follows the camera and is grown a chunk of plants at a
// time, so a rebuild never costs a whole frame; while a ring is in flight the old one keeps drawing.

import * as THREE from "three";
import { attribute } from "three/tsl";
import { loadModule } from "../loader/tree.js";
import { parseColor } from "../loader/color.js";
import { BuildCtx } from "./renderer.js";

// How far the camera must move before a fresh ring is grown, how many plants one frame of a rebuild
// may place, and the hardest ceiling on settings.budget (the phone budget this engine lives inside).
const REBUILD_METRES = 5;
const PLANTS_PER_FRAME = 700;
const BUDGET_CAP = 16000;
const FLAT_KEY = "flat";

// A stable 0..1 from integer coordinates: the same cell answers the same values on every rebuild, so
// a plant never changes size or colour when a ring is grown over it.
function cellHash(ix, iz, k) {
  let h = (ix * 374761393 + iz * 668265263 + k * 1103515245) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// A tiny rgb<->hsv pair for the authored colorJitter (items may carry {hue: degrees, value: 0..1}).
function rgbToHsv(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 1e-9) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max <= 0 ? 0 : d / max, max];
}
function hsvToRgb(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

// The per-plant attribute nodes handed to a layer's material script as ctx.scatter. The attribute
// names are the engine surface: a layer geometry carries them per vertex, the script reads them by
// these property names. One definition, shared by the layer and the tests.
export function scatterNodes() {
  return {
    groundTint: attribute("scatterGroundTint", "vec3"),
    position: attribute("scatterPosition", "vec3"),
    heightFraction: attribute("scatterHeightFraction", "float"),
    random: attribute("scatterRandom", "float"),
  };
}

export class ScatterLayer {
  constructor(renderer) {
    this.renderer = renderer;
    this.runtime = renderer.runtime;
    const decos = this.runtime.world.place?.terrain?.decorations ?? {};
    this.bindings = decos.bindings ?? {};
    this.layers = decos.layers ?? {};
    const s = decos.settings ?? {};
    this.radius = Math.max(4, s.maxDistance ?? 32);
    this.fade = Math.max(1, s.fadeDistance ?? Math.round(this.radius / 3));
    this.budget = Math.min(BUDGET_CAP, Math.max(200, s.budget ?? 3000));
    // The ground's own palette, for groundTint: the same tints the terrain mesh is painted from, so a
    // still frame reads one meadow — ground and blades agree, which is the whole point of groundTint.
    this.tintOf = new Map((this.runtime.world.place?.terrain?.materials ?? [])
      .map((m) => [m.id, parseColor(m.tint ?? "#7a7a7a")]));
    // Per binding, the layer list with cumulative density shares: a cell picks its layer by one hash.
    this.byBinding = new Map();
    for (const [groundId, names] of Object.entries(this.bindings)) {
      const list = (names ?? [])
        .map((name) => ({ name, layer: this.layers[name] }))
        .filter((e) => e.layer && Array.isArray(e.layer.items) && e.layer.items.length && (Number(e.layer.density) || 0) > 0);
      const total = list.reduce((a, e) => a + Number(e.layer.density), 0) || 1;
      let cum = 0;
      for (const e of list) { e.share = Number(e.layer.density) / total; e.cum = (cum += e.share); }
      if (list.length) this.byBinding.set(groundId, list);
    }
    this.plants = new Map();     // script path -> plant template, built once
    this.mats = new Map();       // "script:<path>" -> THREE.Material
    this.meshes = new Map();     // bucket key -> THREE.Mesh (the ring, one draw per material)
    this.center = null;
    this.pending = null;         // the ring being grown: { cells, cursor, buckets }
    this.prepared = false;
    this.prepare().then(() => { this.prepared = true; });
  }

  // Build every plant template and layer material once, before the first ring. A script that fails is
  // dropped with one log line and the rest of the meadow still grows — a missing thing is a supported
  // state, never an error (invariant 7).
  async prepare() {
    const jobs = [];
    for (const list of this.byBinding.values()) {
      for (const e of list) {
        for (const item of e.layer.items) {
          if (item?.kind === "scripted" && item.script) {
            jobs.push(this.plant(item.script, item.params).catch((err) => {
              this.runtime.log("scatter plant failed", item.script, String(err?.message ?? err));
            }));
          }
        }
        const mat = e.layer.material;
        if (mat?.kind === "scripted" && mat.script) {
          const key = `script:${mat.script}`;
          jobs.push(this.layerMaterial(key, mat).catch((err) => {
            this.runtime.log("scatter material failed", mat.script, String(err?.message ?? err));
          }));
        }
      }
    }
    await Promise.all(jobs);
  }

  // One plant's geometry, built by its own script once and baked as a template: positions, normals,
  // per-vertex colour (its ctx.color groups) and the height fraction the look script mixes root to tip
  // by, measured off the template's own tallest vertex so it survives any per-plant scale.
  async plant(script, params) {
    let tpl = this.plants.get(script);
    if (tpl) return tpl;
    const mod = await loadModule(script);
    const fn = mod.geometry ?? mod.default;
    if (typeof fn !== "function") throw new Error(`${script} exports no geometry()`);
    const ctx = new BuildCtx(this.renderer, params ?? {});
    fn(ctx);
    if (!ctx.indices.length) throw new Error(`${script} drew no triangles`);
    const n = ctx.positions.length / 3;
    const color = new Array(n).fill(null);
    for (const g of ctx.groups) {
      const c = parseColor(g.mat?.color ?? "#cccccc");
      for (let k = g.start; k < g.start + g.count; k++) color[ctx.indices[k]] = c;
    }
    let maxY = 0;
    for (let i = 1; i < ctx.positions.length; i += 3) if (ctx.positions[i] > maxY) maxY = ctx.positions[i];
    const height = new Float32Array(n);
    for (let i = 0; i < n; i++) height[i] = maxY > 0 ? ctx.positions[i * 3 + 1] / maxY : 0;
    tpl = { positions: ctx.positions, normals: ctx.normals, indices: ctx.indices, color, height };
    this.plants.set(script, tpl);
    return tpl;
  }

  // The surface a layer is drawn with. A scripted layer material (the grass-look contract) goes through
  // the renderer's material loader with the scatter attribute nodes; a layer without one falls back to
  // the plant files' own vertex colours — the fallback grass.js's header names. The synthetic owner id
  // is only the cache key: layer materials take their params as authored constants today.
  async layerMaterial(key, mat) {
    const hit = this.mats.get(key);
    if (hit) return hit;
    const m = await this.renderer.materialFor(mat, { id: `scatter/${key}`, material: mat }, { scatter: scatterNodes() });
    m.side = THREE.DoubleSide; // the plants are open surfaces; the script owns the colour, the engine owns the sidedness
    this.mats.set(key, m);
    return m;
  }

  flatMaterial() {
    if (!this._flat) {
      this._flat = new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide,
      });
    }
    return this._flat;
  }

  // Called once per frame from render(): grow a fresh ring when the camera has moved far enough, then
  // place one chunk of the ring in flight.
  update(cam) {
    if (!this.prepared || !this.byBinding.size) return;
    if (!this.pending) {
      const moved = !this.center
        || Math.hypot(cam.x - this.center.x, cam.z - this.center.z) >= REBUILD_METRES;
      if (moved) this.beginRing(cam.x, cam.z);
    }
    if (this.pending) this.growChunk();
  }

  // The plant slots of a ring: every cell of a world-fixed grid over the disc whose keep-hash clears a
  // distance falloff. One cell is one potential plant; the grid's spacing is the authored densities
  // summed, and the falloff spends the budget where it reads — dense through the fade distance, thin at
  // the rim. p(r) = k / (1 + (r/fade)^2); integrating over the disc and solving for the budget gives
  // k = budget / (density * pi * fade^2 * ln(1 + (radius/fade)^2)).
  beginRing(cx, cz) {
    this.center = { x: cx, z: cz };
    let density = 0;
    for (const list of this.byBinding.values()) for (const e of list) density += Number(e.layer.density);
    if (!(density > 0)) return;
    const side = 1 / Math.sqrt(density);
    const fade = this.fade, R = this.radius;
    const k = this.budget / (density * Math.PI * fade * fade * Math.log(1 + (R / fade) ** 2));
    const span = Math.ceil(R / side);
    const gx = Math.round(cx / side), gz = Math.round(cz / side);
    const cells = [];
    for (let iz = gz - span; iz <= gz + span; iz++) {
      for (let ix = gx - span; ix <= gx + span; ix++) {
        const px = (ix + cellHash(ix, iz, 1)) * side;
        const pz = (iz + cellHash(ix, iz, 2)) * side;
        const d2 = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
        if (d2 > R * R) continue;
        const p = k / (1 + (d2 / (fade * fade))); // r^2 = d2, so this is k/(1+(r/fade)^2)
        if (cellHash(ix, iz, 3) >= p) continue;
        cells.push({ ix, iz, px, pz });
      }
    }
    this.pending = { cells, cursor: 0, buckets: new Map() };
  }

  growChunk() {
    const p = this.pending;
    const end = Math.min(p.cells.length, p.cursor + PLANTS_PER_FRAME);
    for (; p.cursor < end; p.cursor++) this.placeCell(p, p.cells[p.cursor]);
    if (p.cursor >= p.cells.length) this.swapRing(p);
  }

  // One plant slot. What grows here is decided by the ground's own material blend at the slot's feet:
  // the binding's ground id names the patch, that id's weight in the blend thins the plants on mixed
  // ground, and the blend's tints paint groundTint exactly as the terrain mesh shows it.
  placeCell(p, cell) {
    const { ix, iz, px, pz } = cell;
    const blend = this.runtime.terrainMaterialAt(px, pz);
    if (!blend) return;
    let list = null, groundW = 0, r = 0, g = 0, b = 0, tot = 0;
    for (const [id, w] of Object.entries(blend)) {
      const t = this.tintOf.get(id);
      if (t) { r += t[0] * w; g += t[1] * w; b += t[2] * w; tot += w; }
      const l = this.byBinding.get(id);
      if (l && w > groundW) { groundW = w; list = l; }
    }
    if (!list || !(tot > 0)) return;
    if (cellHash(ix, iz, 4) > groundW) return; // mixed ground grows a thinner meadow
    const u = cellHash(ix, iz, 5);
    const entry = list.find((e) => u <= e.cum) ?? list[0];
    const items = entry.layer.items;
    const item = items[Math.min(items.length - 1, Math.floor(cellHash(ix, iz, 6) * items.length))];
    const tpl = this.plants.get(item.script);
    if (!tpl) return;

    // the plant's own numbers, all from the cell hash: rebuilds never change them
    const sMin = Array.isArray(item.scale) ? item.scale[0] : (item.scale ?? 1);
    const sMax = Array.isArray(item.scale) ? item.scale[1] : (item.scale ?? 1);
    const s = sMin + cellHash(ix, iz, 7) * Math.max(0, sMax - sMin);
    const yaw = item.randomRotation === false ? 0 : cellHash(ix, iz, 8) * Math.PI * 2;
    const rnd = cellHash(ix, iz, 9);
    const groundTint = [r / tot, g / tot, b / tot];
    const jit = item.colorJitter;

    const bucketKey = entry.layer.material?.script ? `script:${entry.layer.material.script}` : FLAT_KEY;
    let bucket = p.buckets.get(bucketKey);
    if (!bucket) {
      bucket = { pos: [], nor: [], col: [], feet: [], gti: [], hgt: [], rnd: [], idx: [], count: 0 };
      p.buckets.set(bucketKey, bucket);
    }
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const y = this.runtime.terrainHeightAt(px, pz) - 0.02; // the roots sit a touch into the ground
    const base = bucket.count;
    for (let v = 0; v < tpl.positions.length / 3; v++) {
      const x = tpl.positions[v * 3], yy = tpl.positions[v * 3 + 1], z = tpl.positions[v * 3 + 2];
      bucket.pos.push(px + (x * ca + z * sa) * s, y + yy * s, pz + (-x * sa + z * ca) * s);
      const nx = tpl.normals[v * 3], ny = tpl.normals[v * 3 + 1], nz = tpl.normals[v * 3 + 2];
      bucket.nor.push(nx * ca + nz * sa, ny, -nx * sa + nz * ca);
      let c = tpl.color[v];
      if (item.useTerrainColor) c = groundTint; // "it wears the ground's own colour" (clover)
      else if (c && jit) {
        const [h, sv, vv] = rgbToHsv(c[0], c[1], c[2]);
        const dv = (rnd - 0.5) * 2 * (jit.value ?? 0);
        c = hsvToRgb((h + (rnd - 0.5) * 2 * (jit.hue ?? 0) + 360) % 360, sv, Math.max(0, vv * (1 + dv)));
      }
      bucket.col.push(c?.[0] ?? 0.8, c?.[1] ?? 0.8, c?.[2] ?? 0.8);
      bucket.feet.push(px, y, pz);
      bucket.gti.push(groundTint[0], groundTint[1], groundTint[2]);
      bucket.hgt.push(tpl.height[v]);
      bucket.rnd.push(rnd);
    }
    for (let k2 = 0; k2 < tpl.indices.length; k2++) bucket.idx.push(tpl.indices[k2] + base);
    bucket.count += tpl.positions.length / 3;
  }

  // A finished ring becomes the drawn meshes: one mesh (one draw) per material, world-space geometry
  // on a mesh that never moves. Buckets that grew nothing take their old mesh away, so a camera over
  // pure asphalt leaves no stale meadow behind it.
  swapRing(p) {
    this.pending = null;
    for (const [key, bucket] of p.buckets) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(bucket.pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(bucket.nor, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(bucket.col, 3));
      geo.setAttribute("scatterPosition", new THREE.Float32BufferAttribute(bucket.feet, 3));
      geo.setAttribute("scatterGroundTint", new THREE.Float32BufferAttribute(bucket.gti, 3));
      geo.setAttribute("scatterHeightFraction", new THREE.Float32BufferAttribute(bucket.hgt, 1));
      geo.setAttribute("scatterRandom", new THREE.Float32BufferAttribute(bucket.rnd, 1));
      geo.setIndex(bucket.idx);
      geo.computeBoundingSphere();
      let mesh = this.meshes.get(key);
      if (!mesh) {
        mesh = new THREE.Mesh(geo, key === FLAT_KEY ? this.flatMaterial() : (this.mats.get(key) ?? this.flatMaterial()));
        mesh.receiveShadow = true;
        mesh.castShadow = false;  // a meadow does not shade itself: the shadow map keeps its budget
        mesh.matrixAutoUpdate = false; // world-space geometry; the mesh itself never moves
        this.meshes.set(key, mesh);
        this.renderer.scene.add(mesh);
      } else {
        mesh.geometry.dispose();
        mesh.geometry = geo;
      }
    }
    for (const [key, mesh] of this.meshes) {
      if (p.buckets.has(key)) continue;
      this.renderer.scene.remove(mesh);
      mesh.geometry.dispose();
      this.meshes.delete(key);
    }
  }
}
