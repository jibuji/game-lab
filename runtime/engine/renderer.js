// The renderer: three.js scene, terrain mesh, object meshes, lighting and the camera.
// It is the visual half of the runtime; the simulation lives in world.js. The renderer reads the same
// objects the game writes and never writes back except through the handles it is handed.

import * as THREE from "three";
import { parseColor } from "../loader/color.js";
import { loadModule } from "../loader/tree.js";
import { makeNoiseKit } from "./world.js";
import { setSun } from "../builtins/lighting.js";
import { composerOf } from "../builtins/postfx.js";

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
    this.scatter = opts.scatter ?? null;
  }

  // material setters
  color(c) { this._flushIfChanged(); this._color = parseColor(c, this._color); return this; }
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
    if (prev && prev.albedo === m.albedo && sameColor(prev.color, m.color) && prev.emissive === m.emissive
      && prev.roughness === m.roughness && prev.metalness === m.metalness) return;
    this._flushGroup();
    this._groupMat = m;
  }
  _flushGroup() {
    if (this.indices.length > this._groupStart) {
      this.groups.push({ start: this._groupStart, count: this.indices.length - this._groupStart, mat: this._groupMat ?? this._mat() });
    }
    this._groupStart = this.indices.length;
  }

  _push(p, uv) {
    this.positions.push(p[0], p[1], p[2]);
    this.uvs.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
  }
  tri(a0, a1, a2, b0, b1, b2, c0, c1, c2) {
    this._flushIfChanged();
    const base = this.positions.length / 3;
    this._push([a0, a1, a2]); this._push([b0, b1, b2]); this._push([c0, c1, c2]);
    // face normal
    const ux = b0 - a0, uy = b1 - a1, uz = b2 - a2;
    const vx = c0 - a0, vy = c1 - a1, vz = c2 - a2;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let i = 0; i < 3; i++) this.normals.push(nx, ny, nz);
    this.indices.push(base, base + 1, base + 2);
  }
  quad(a0, a1, a2, b0, b1, b2, c0, c1, c2, d0, d1, d2) {
    this._flushIfChanged();
    const base = this.positions.length / 3;
    this._push([a0, a1, a2]); this._push([b0, b1, b2]); this._push([c0, c1, c2]); this._push([d0, d1, d2]);
    const ux = b0 - a0, uy = b1 - a1, uz = b2 - a2;
    const vx = c0 - a0, vy = c1 - a1, vz = c2 - a2;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let i = 0; i < 4; i++) this.normals.push(nx, ny, nz);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Build a three.js geometry, splitting into draw groups by material.
  toGeometry() {
    this._flushGroup();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setIndex(this.indices);
    g.clearGroups();
    // three.js addresses a multi-material mesh by INDEX into its material array, not by name. The renderer
    // builds one material per group in the same order, so the index is the group's own place in this list.
    // Handing addGroup a name string instead draws nothing at all: every scripted hull, barrier, gantry and
    // grandstand in the game was being submitted with an undefined material.
    this.groups.forEach((gr, i) => g.addGroup(gr.start, gr.count, i));
    g.computeBoundingSphere();
    return g;
  }
  // The material of draw group i, resolved the same way for the geometry and for the mesh that carries it.
  groupMaterial(i) { return this.groups[i]?.mat ?? this._mat(); }
}

function sameColor(a, b) { return a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }

export class Renderer {
  constructor(runtime, canvas) {
    this.runtime = runtime;
    this.canvas = canvas;
    this.noiseKit = makeNoiseKit(1);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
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

    this.setupLights();
    this.setupAtmosphere();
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
    this.scene.background = new THREE.Color(atmo.sky?.kind === "realistic" ? 0x9fc4e8 : 0xbfd7ee);
    const fog = atmo.fog;
    if (fog?.kind === "linear") this.scene.fog = new THREE.Fog(parseHex(atmo.hemisphere?.skyColor ?? "#bcd6f2"), fog.near ?? 100, fog.far ?? 400);
    else this.scene.fog = new THREE.Fog(0xbfd7ee, 100, 400);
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
    const CHUNK = 64, STEP = 2; // 2 m grid, 64 m chunks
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
        uv[p] = x / 8; uv[p + 1] = z / 8;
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

  terrainMaterial() {
    if (this._terrainMat) return this._terrainMat;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false });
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
      this.buildPrimitive(three, obj, prim);
    }
    if (obj.tags.includes("scenery") || !obj.physics) three.matrixAutoUpdate = true;
    if (obj.dead) return null;
    this.objectRoot.add(three);
    this.meshes.set(obj.id, three);
    obj.mesh = three;
    this.syncTransform(obj);
    return three;
  }

  buildPrimitive(group, obj, prim) {
    let geo;
    if (prim.kind === "box") {
      const s = prim.size ?? 1;
      const dims = typeof s === "number" ? { x: s, y: s, z: s } : s;
      geo = new THREE.BoxGeometry(dims.x ?? 1, dims.y ?? 1, dims.z ?? 1);
      // feetPosition is the bottom centre; the box is centred, so lift it.
      geo.translate(0, (dims.y ?? 1) / 2, 0);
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
    const mesh = new THREE.Mesh(geo, this.materialFor(obj.material, obj));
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
    const ctx = new BuildCtx(this, prim.params ?? {}, 0);
    try { fn(ctx); } catch (e) { this.runtime.log("geometry error", prim.script, String(e)); return; }
    if (!ctx.indices.length) return;
    const geo = ctx.toGeometry();
    // One mesh, multi-material via groups: the material array is in the geometry's own group order.
    const mats = ctx.groups.map((_, i) => this.materialFor({
      color: cssOf(ctx.groupMaterial(i).color), roughness: ctx.groupMaterial(i).roughness,
      metalness: ctx.groupMaterial(i).metalness, emissive: ctx.groupMaterial(i).emissive,
      map: ctx.groupMaterial(i).albedo, transparent: ctx.groupMaterial(i).opacity < 1,
      opacity: ctx.groupMaterial(i).opacity,
    }, obj));
    const mesh = new THREE.Mesh(geo, mats.length === 1 ? mats[0] : mats);
    mesh.castShadow = obj.castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // A scripted tank can draw seventy-odd material groups. Sharing one material per distinct recipe keeps
  // that from becoming seventy-odd GPU programs per hull, which the phone budget could not carry.
  materialFor(mat, obj) {
    const key = mat ? JSON.stringify([mat.kind ?? "", mat.color ?? "", mat.roughness ?? 0.8, mat.metalness ?? 0,
      mat.emissive ?? "", mat.emissiveIntensity ?? 0, mat.map ?? "", mat.transparent ?? false, mat.opacity ?? 1]) : "";
    const hit = this.materialCache.get(key);
    if (hit) return hit;
    const m = this._materialFor(mat, obj);
    this.materialCache.set(key, m);
    return m;
  }

  _materialFor(mat, obj) {
    if (!mat) return new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.8 });
    if (mat.kind === "scripted") {
      // A scripted material (the tread shader): approximate with a dark rubber for now.
      return new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.9, metalness: 0.1 });
    }
    const color = parseColor(mat.color ?? "#cccccc");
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
    if (mat.map) m.map = this.texture(mat.map);
    if (mat.transparent || (mat.opacity != null && mat.opacity < 1)) { m.transparent = true; m.opacity = mat.opacity ?? 1; }
    return m;
  }

  // Load a local texture by its tree path. A missing file is a flat material, never a throw.
  texture(path) {
    if (this.textureCache.has(path)) return this.textureCache.get(path);
    const url = "/" + String(path).replace(/^\/+/, "");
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
    if (m) { this.objectRoot.remove(m); this.meshes.delete(obj.id); }
  }

  // Push an object's transform onto its three.js group each frame.
  syncTransform(obj) {
    const g = this.meshes.get(obj.id);
    if (!g) return;
    const feet = worldFeetPublic(obj);
    g.position.set(feet.x, feet.y, feet.z);
    const r = obj.rotation;
    g.rotation.set((r.pitch ?? 0) * Math.PI / 180, (r.yaw ?? 0) * Math.PI / 180, (r.roll ?? 0) * Math.PI / 180, "YXZ");
    g.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
    g.visible = obj.visible;
  }

  syncAll() {
    for (const obj of this.runtime.objects.values()) {
      if (!this.meshes.has(obj.id)) continue;
      this.syncTransform(obj);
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
    const c = composerOf(this.scene);
    if (c) c.setSize(w, h);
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

  render() {
    const c = this.composer ?? composerOf(this.scene);
    if (c) { c.render(); return; }
    this.renderer.render(this.scene, this.camera);
  }
}

function parseHex(h) { const c = parseColor(h, [0.5, 0.5, 0.5]); return new THREE.Color(c[0], c[1], c[2]); }
function cssOf(rgb) { return `rgb(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)})`; }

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
