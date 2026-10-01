// The world runtime: the object model, the ctx scopes and the eight verbs the game tree is written
// against. One Runtime owns one place; it holds the object table, the behaviour registry and the
// world/place/session/scratch state layers that handles read and write through.
//
// Coordinates are metres, Y up, negative Z forward. Rotations are degrees. Hook dt is seconds;
// ctx.now() is milliseconds on the world clock.

import { loadModule, splitTemplateRef } from "../loader/tree.js";

let nextId = 1;
const newId = (p = "o") => `${p}-${nextId++}`;

// --- the object model --------------------------------------------------------------------------

// An object is a plain record of authored fields plus a live transform. Handles are thin views onto it
// so a script can read `ctx.self.state.hp` and write `ctx.self.state.hp = 3` without ceremony.
class Obj {
  constructor(spec, world, parent = null) {
    this.id = spec.id ?? newId();
    this.spec = spec;
    this.world = world;
    this.parent = parent;          // parent Obj or null
    this.children = [];
    this.dead = false;

    this.tags = toArray(spec.tags);
    this.state = structuredCloneish(spec.state);
    this.feetPosition = { ...(spec.feetPosition ?? { x: 0, y: 0, z: 0 }) };
    this.rotation = { yaw: 0, pitch: 0, roll: 0, ...(spec.rotation ?? {}) };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.angularVelocity = { x: 0, y: 0, z: 0 };
    this.forces = {};
    this.visible = spec.visible !== false;
    this.scale = { x: 1, y: 1, z: 1 };
    this.physics = spec.physics ?? null;
    this.primitive = spec.primitive ?? null;
    this.material = spec.material ?? null;
    this.audio = spec.audio ? { ...spec.audio } : null;
    this.fx = spec.fx ?? null;
    this.lifetime = spec.lifetime ?? null;
    this.controller = spec.controller ?? null;
    this.behaviors = toArray(spec.behavior);
    this.castShadow = spec.castShadow !== false;
    this.interpolation = spec.interpolation ?? null;
    this.spline = spec.spline ?? null;
    this.vector = spec.vector ?? null;
    this.target = null;
    this.grounded = false;
    this.bornAt = world.now();
    this.hooks = null;              // resolved lazily on first tick
    this.mesh = null;               // the renderer owns this
  }

  get objectId() { return this.id; }
}

function toArray(v) {
  if (v == null) return [];
  return Array.isArray(v) ? v.slice() : [v];
}

// State is a plain data bag: a deep clone on the way in so authored defaults are never aliased between
// objects, and a plain object on the way out so a write lands in this object's own layer.
function structuredCloneish(v) {
  if (v == null) return {};
  return JSON.parse(JSON.stringify(v));
}

// --- handles -----------------------------------------------------------------------------------
// A handle is what ctx.self / ctx.getObject() return. Reads fall through to the object; writes to
// transform fields and state land on it. `state` is a live reference, not a copy.

function handle(obj, runtime) {
  if (!obj) return null;
  if (obj.__handle) return obj.__handle;
  const h = {
    __obj: obj,
    __runtime: runtime,
    get id() { return obj.id; },
    get objectId() { return obj.id; },
    get state() { return obj.state; },
    set state(v) { obj.state = structuredCloneish(v); },
    get tags() { return obj.tags; },
    get parent() { return obj.parent ? handle(obj.parent, runtime) : null; },
    set parent(v) { runtime.setParent(obj, v); },
    get children() { return obj.children.map((c) => handle(c, runtime)); },
    get feetPosition() { return worldFeet(obj); },
    set feetPosition(v) { obj.feetPosition = { ...v }; },
    get worldFeetPosition() { return worldFeet(obj); },
    get rotation() { return obj.rotation; },
    set rotation(v) { Object.assign(obj.rotation, v); },
    get velocity() { return worldVel(obj); },
    set velocity(v) { obj.velocity = { ...v }; },
    get angularVelocity() { return obj.angularVelocity; },
    set angularVelocity(v) { obj.angularVelocity = { ...v }; },
    get forces() { return obj.forces; },
    get grounded() { return obj.grounded; },
    get visible() { return obj.visible; },
    set visible(v) { obj.visible = !!v; },
    get physics() { return obj.physics; },
    set physics(v) { obj.physics = v; },
    get primitive() { return obj.primitive; },
    set primitive(v) { obj.primitive = v; },
    get material() { return obj.material; },
    set material(v) { obj.material = v; },
    get audio() { return obj.audio; },
    set audio(v) { obj.audio = v; },
    get fx() { return obj.fx; },
    set fx(v) { obj.fx = v; },
    get controller() { return obj.controller; },
    set controller(v) { obj.controller = v; },
    get scale() { return obj.scale; },
    set scale(v) { Object.assign(obj.scale, typeof v === "number" ? { x: v, y: v, z: v } : v); },
    get effectiveScale() { return obj.scale; },
    get bounds() { return runtime.boundsOf(obj); },
    get touching() { return obj.touching ?? { wallLeft: false, wallRight: false, ceiling: false }; },
    get overlapping() { return []; },
    get liquid() { return { in: false, level: 0 }; },
    get model() { return obj.model ?? null; },
    get anim() { return (obj.anim ??= {}); },
    get mixer() { return (obj.mixer ??= {}); },
    get ik() { return (obj.ik ??= {}); },
    get yaw() { return obj.rotation.yaw; },
    set yaw(v) { obj.rotation.yaw = v; },
  };
  obj.__handle = h;
  return h;
}

// Feet position in world space: a child rides its parent.
function worldFeet(obj) {
  let x = obj.feetPosition.x, y = obj.feetPosition.y, z = obj.feetPosition.z;
  let p = obj.parent;
  while (p) {
    const pr = p.rotation ?? { yaw: 0, pitch: 0, roll: 0 };
    const cy = Math.cos((pr.yaw ?? 0) * Math.PI / 180), sy = Math.sin((pr.yaw ?? 0) * Math.PI / 180);
    const rx = x * cy + z * sy, rz = -x * sy + z * cy;
    x = p.feetPosition.x + rx;
    y = p.feetPosition.y + y;
    z = p.feetPosition.z + rz;
    p = p.parent;
  }
  return { x, y, z };
}

function worldVel(obj) {
  if (!obj.parent) return obj.velocity;
  // A child riding a parent inherits the parent's motion.
  return { ...obj.velocity, ...addParentVel(obj) };
}
function addParentVel(obj) {
  let v = { x: 0, y: 0, z: 0 };
  let p = obj.parent;
  while (p) {
    v = { x: v.x + (p.velocity?.x ?? 0), y: v.y + (p.velocity?.y ?? 0), z: v.z + (p.velocity?.z ?? 0) };
    p = p.parent;
  }
  return v;
}

// --- the runtime -------------------------------------------------------------------------------

export class Runtime {
  constructor(world) {
    this.world = world;               // the loaded tree
    this.objects = new Map();          // id -> Obj
    this.place = { state: {}, objects: new Proxy({}, {}), players: [] };
    this.worldState = { state: {}, camera: {}, inputs: {}, assets: {}, files: world.files, defaultPlace: world.placeName, mode: "dev", id: null, address: null, players: [], places: {}, engine: {}, world: null };
    this.session = {};
    this.listeners = new Map();       // topic -> [{fn, filter}]
    this.timers = [];
    this.hookCache = new Map();
    this.clock = 0;                   // ms
    this.renderer = null;              // set by main.js
    this.audio = null;                 // set by main.js
    this.logLines = [];
  }

  now() { return this.clock; }
  random() { return Math.random(); }
  log(...a) {
    const line = a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ");
    this.logLines.push(`[${Math.round(this.clock)}] ${line}`);
    if (this.logLines.length > 200) this.logLines.shift();
    console.log("[tank-rally]", line);
  }

  // ctx.spawn(spec) or ctx.spawn(id, spec). Returns the new object's id.
  // A spec may carry `template: "templates/tank.js#tank"`, whose definition is merged underneath the
  // spec's own fields; `overrides` is the explicit difference list the tree format allows.
  spawn(a, b) {
    let spec, id;
    if (typeof a === "string") { id = a; spec = b ?? {}; } else { spec = a ?? {}; id = spec.id; }
    if (!spec) return null;

    // Resolve a template reference. Templates are modules, so this is async in general; the common case
    // is already cached, and the caller (main.js) awaits ensureSpawn for anything not.
    let base = {};
    if (spec.template) {
      const cached = this.templateCache?.get(spec.template);
      if (cached) base = cached;
      else {
        // Kick off the load and spawn a bare object now; the definition is applied on arrival.
        this.loadTemplateInto(spec.template).then((def) => {
          const obj = this.objects.get(this._pendingSpawnIds?.get(spec));
          if (obj && def) this.applyTemplate(obj, def, spec);
        });
      }
    }
    const merged = { ...structuredCloneish(base), ...spec, ...(spec.overrides ?? {}) };
    delete merged.template;
    const obj = new Obj({ ...merged, ...(id ? { id } : {}) }, this.world, this.resolveParent(spec.parent));
    if (spec.template && !this.templateCache?.get(spec.template)) {
      (this._pendingSpawnIds ??= new Map()).set(obj, obj.id);
    }
    obj.controller = spec.controller ?? null;
    if (obj.parent) obj.parent.children.push(obj);
    this.objects.set(obj.id, obj);
    this.resolveHooks(obj);
    queueMicrotask(() => this.callHook(obj, "onSpawn"));
    return obj.id;
  }

  // Load a template definition and stamp it onto an already-spawned object.
  async loadTemplateInto(ref) {
    try {
      const { file, name } = splitTemplateRef(ref);
      const mod = await loadModule(file);
      const def = mod[name];
      (this.templateCache ??= new Map()).set(ref, def);
      return def;
    } catch (e) {
      this.log("template load failed", ref, String(e));
      return null;
    }
  }

  // Load a template up front so a later spawn of it resolves synchronously (the camera and player do).
  async warmTemplate(ref) {
    if (this.templateCache?.has(ref)) return this.templateCache.get(ref);
    return this.loadTemplateInto(ref);
  }

  applyTemplate(obj, def, spec) {
    const merged = { ...structuredCloneish(def), ...(spec.overrides ?? {}) };
    for (const [k, v] of Object.entries(merged)) if (!(k in spec)) obj[k] = v;
    obj.tags = spec.tags ?? merged.tags ?? obj.tags;
    obj.state = { ...(merged.state ?? {}), ...(spec.state ?? {}) };
    if (spec.template && this._pendingSpawnIds) this._pendingSpawnIds.delete(obj);
    this.renderer?.ensureMesh(obj);
  }

  resolveParent(p) {
    if (!p) return null;
    const ref = typeof p === "string" ? p : p.id;
    return this.objects.get(ref) ?? null;
  }

  setParent(obj, v) {
    const next = typeof v === "string" ? this.objects.get(v) : v?.__obj ?? null;
    if (obj.parent === next) return;
    if (obj.parent) obj.parent.children = obj.parent.children.filter((c) => c !== obj);
    obj.parent = next;
    if (next) next.children.push(obj);
  }

  // ctx.destroy(id)
  destroy(id) {
    const obj = this.objects.get(id);
    if (!obj || obj.dead) return;
    obj.dead = true;
    for (const c of [...obj.children]) this.destroy(c.id);
    this.objects.delete(obj.id);
    this.renderer?.removeObject(obj);
  }

  getObject(id) { return handle(this.objects.get(id), this); }

  // ctx.query({tags, radius, select}) — objects carrying every listed tag, within `radius` of the
  // calling object. The tree never passes an explicit origin: a radius search is always "around me",
  // and the caller reaches the result through ctx.self. A large radius (the item-row sweeps use 3000)
  // therefore behaves as "everywhere", which is what those calls intend.
  query(sel = {}, self = null) {
    const want = sel.tags ? toArray(sel.tags) : null;
    const out = [];
    const origin = sel.position ?? sel.near ?? (self ? worldFeet(self) : null);
    for (const obj of this.objects.values()) {
      if (obj === self) continue;
      if (want && !want.every((t) => obj.tags.includes(t))) continue;
      if (sel.radius != null && origin) {
        const p = worldFeet(obj);
        if (Math.hypot(p.x - origin.x, p.z - origin.z) > sel.radius) continue;
      }
      out.push(sel.select === "ids" ? obj.id : handle(obj, this));
    }
    return out;
  }

  // The place's object table, indexed by id — the HUD reads ctx.place.objects[id].
  get placeObjects() {
    const t = this.place.objects;
    return new Proxy(t, {
      get: (_, k) => (typeof k === "string" && this.objects.has(k) ? handle(this.objects.get(k), this) : t[k]),
      ownKeys: () => [...this.objects.keys()],
      getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    });
  }

  playerById(id) { return this.place.players.find((p) => p.id === id) ?? null; }

  // ctx.attach(a, b) — parent a under b; ctx.cross(entity, link) — an outbound link, no tree meaning.
  attach(a, b) {
    const A = typeof a === "string" ? this.objects.get(a) : a?.__obj;
    const B = typeof b === "string" ? this.objects.get(b) : b?.__obj;
    if (A) this.setParent(A, B);
  }
  cross(entity, link) {
    const e = typeof entity === "string" ? this.objects.get(entity) : entity?.__obj;
    if (e) (e.links ??= []).push(link);
  }

  // ctx.emit(topic, payload, opts) — deliver to listeners, honouring the audience filter.
  emit(topic, payload, opts = {}) {
    for (const l of this.listeners.get(topic) ?? []) {
      if (!this.audienceOk(l.filter, opts.audience)) continue;
      if (l.filter?.to && l.filter.to !== (typeof opts.to === "string" ? opts.to : opts.to?.id)) continue;
      try { l.fn(payload, opts); } catch (e) { this.log("listener error", topic, String(e)); }
    }
    // A `to`-addressed event is also a behaviour "ear" on the target object.
    if (opts.to) {
      const id = typeof opts.to === "string" ? opts.to : opts.to.id;
      const obj = this.objects.get(id);
      if (obj) this.deliverEar(obj, topic, payload);
    }
  }

  // An audience filter narrows delivery: a player id, a point + radius, or "all".
  audienceOk(filter, audience) {
    if (!filter) return true;
    if (audience === "all") return true;
    if (!audience) return false;
    if (audience.player) {
      if (typeof filter === "object" && filter.player) return filter.player === audience.player;
      return true;
    }
    if (audience.nearby) {
      if (typeof filter === "object" && filter.nearby) {
        const d = Math.hypot(audience.nearby.x - filter.nearby.x, audience.nearby.z - filter.nearby.z);
        return d <= (filter.radius ?? Infinity);
      }
      return true;
    }
    return true;
  }

  deliverEar(obj, topic, payload) {
    const mod = this.hooksOf(obj);
    const ear = mod?.ears?.[topic];
    if (ear) { try { ear(this.makeCtx(obj), payload); } catch (e) { this.log("ear error", topic, String(e)); } }
  }

  on(topic, fn, filter) {
    const l = { fn, filter };
    const arr = this.listeners.get(topic) ?? [];
    arr.push(l);
    this.listeners.set(topic, arr);
    return () => {
      const a = this.listeners.get(topic);
      a.splice(a.indexOf(l), 1);
    };
  }

  // ctx.after(seconds, exportName, payload) — a one-shot timer on the world clock.
  after(seconds, exportName, payload) {
    this.timers.push({ at: this.clock + seconds * 1000, exportName, payload });
  }

  // --- behaviour dispatch -----------------------------------------------------------------------

  async resolveHooks(obj) {
    const mods = [];
    for (const b of obj.behaviors) {
      const path = typeof b === "string" ? b : b?.script;
      if (!path) continue;
      try { mods.push(await loadModule(path)); } catch (e) { this.log("behavior load failed", path, String(e)); }
    }
    obj.hooks = mods;
  }

  hooksOf(obj) {
    if (obj.hooks === null) this.resolveHooks(obj);
    return obj.hooks;
  }

  // Find every object carrying a given behaviour module, for input and per-frame dispatch.
  *withBehavior(path) {
    for (const obj of this.objects.values()) {
      if (obj.dead) continue;
      if (obj.behaviors.some((b) => (typeof b === "string" ? b : b?.script) === path)) yield obj;
    }
  }

  callHook(obj, name, ...args) {
    const mods = this.hooksOf(obj);
    if (!mods) return undefined;
    const ctx = this.makeCtx(obj);
    let out;
    for (const m of mods) {
      const fn = m?.[name];
      if (typeof fn !== "function") continue;
      try { out = fn(ctx, ...args); } catch (e) { this.log(`hook ${name} error in ${obj.id}`, String(e)); }
    }
    return out;
  }

  // The ctx handed to every hook. It is rebuilt per call so reads see the live object table.
  makeCtx(self) {
    const rt = this;
    const selfH = handle(self, this);
    const ctx = {
      __runtime: rt,
      get self() { return selfH; },
      get world() { return rt.worldState; },
      get place() { return { ...rt.place, objects: rt.placeObjects, players: rt.place.players }; },
      get session() { return rt.session; },
      get view() { return { camera: rt.renderer?.viewCamera ?? null }; },
      now: () => rt.clock,
      random: () => Math.random(),
      log: (...a) => rt.log(...a),
      sleep: () => {},
      spawn: (a, b) => rt.spawn(a, b),
      destroy: (id) => rt.destroy(typeof id === "string" ? id : id?.id),
      getObject: (id) => rt.getObject(typeof id === "string" ? id : id?.id),
      query: (sel) => rt.query(sel, self),
      attach: (a, b) => rt.attach(a, b),
      cross: (e, l) => rt.cross(e, l),
      emit: (t, p, o) => rt.emit(t, p, o),
      on: (t, f, o) => rt.on(t, f, o),
      after: (s, e, p) => rt.after(s, e, p),
      changed: () => [],
      getWaterLevelAt: () => null,
      readField: () => 0,
      getTerrainNormal: (x, z) => rt.terrainNormalAt(x, z),
      worldToScreen: (p) => rt.renderer?.worldToScreen(p) ?? null,
      files: rt.world.files,
      music: rt.audio?.musicApi ?? { play() {}, stop() {}, now: () => null },
    };
    // The place's terrain generator: scripts/terrain.js exports heightAt(ctx)/materialAt(ctx), and the
    // engine calls it with {x, z, noise, seedOffset}. The game reads it defensively via ?.heightAt.
    Object.defineProperty(ctx.place, "terrain", { get: () => rt.terrainApi, configurable: true });
    return ctx;
  }

  // Terrain is driven by the authored generator; these two feed it.
  get terrainApi() {
    if (!this._terrainApi) {
      this._terrainApi = {
        heightAt: (x, z) => this.terrainHeightAt(x, z),
        materialAt: (x, z) => this.terrainMaterialAt(x, z),
      };
    }
    return this._terrainApi;
  }

  async initTerrain() {
    const gen = this.world.place?.terrain?.generator;
    if (gen) {
      try {
        const mod = await loadModule(gen);
        this.terrainGen = mod;
      } catch (e) { this.log("terrain generator load failed", gen, String(e)); }
    }
  }

  // The generator is called with a noise kit; supply a deterministic value/simplex-ish noise here.
  terrainSample(x, z) {
    const kit = this.renderer?.noiseKit ?? makeNoiseKit();
    const mod = this.terrainGen;
    if (!mod?.heightAt) return this.world.place?.terrain?.baseHeight ?? 0;
    return mod.heightAt({ x, z, noise: kit.noise, seedOffset: kit.seedOffset });
  }

  terrainHeightAt(x, z) {
    if (this._hCache) {
      const k = `${Math.round(x * 4)},${Math.round(z * 4)}`;
      const hit = this._hCache.get(k);
      if (hit !== undefined) return hit;
      const h = this.terrainSample(x, z);
      if (this._hCache.size < 200000) this._hCache.set(k, h);
      return h;
    }
    return this.terrainSample(x, z);
  }

  terrainMaterialAt(x, z) {
    const mod = this.terrainGen;
    if (!mod?.materialAt) return null;
    const kit = this.renderer?.noiseKit ?? makeNoiseKit();
    // Slope is part of the generator's input; approximate it from the height field.
    const e = 0.5, h = this.terrainHeightAt(x, z);
    const dx = (this.terrainHeightAt(x + e, z) - h) / e, dz = (this.terrainHeightAt(x, z + e) - h) / e;
    const slope = Math.hypot(dx, dz);
    return mod.materialAt({ x, z, slope, noise: kit.noise, seedOffset: kit.seedOffset });
  }

  terrainNormalAt(x, z) {
    const e = 0.5, h = this.terrainHeightAt(x, z);
    const dx = (this.terrainHeightAt(x + e, z) - h) / e, dz = (this.terrainHeightAt(x, z + e) - h) / e;
    const n = { x: -dx, y: 1, z: -dz };
    const l = Math.hypot(n.x, n.y, n.z);
    return { x: n.x / l, y: n.y / l, z: n.z / l };
  }

  boundsOf(obj) {
    const p = worldFeet(obj);
    return { min: { ...p }, max: { ...p }, center: { ...p } };
  }

  // --- the frame ---------------------------------------------------------------------------------

  // Advance the world clock, run the sim program and every object's behaviour, then physics.
  async frame(dtMs) {
    this.clock += dtMs;
    const dt = dtMs / 1000;
    this._hCache ??= new Map();

    // one-shot timers
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.at <= this.clock);
      this.timers = this.timers.filter((t) => t.at > this.clock);
      for (const t of due) {
        const target = this.controlledObject();
        if (target) this.callHook(target, t.exportName, t.payload);
      }
    }

    // the world's own program (places/main/sim.js runs at its own cadence)
    await this.runSim(dt);

    // behaviours
    for (const obj of [...this.objects.values()]) {
      if (obj.dead) continue;
      this.callHook(obj, "update", dt);
    }

    // lifetime expiry
    for (const obj of [...this.objects.values()]) {
      if (obj.lifetime != null && this.clock - obj.bornAt > obj.lifetime * 1000) this.destroy(obj.id);
    }
  }

  // places/main/sim.js exports tick(ctx) and cadence. Run it on its own clock.
  async runSim(dt) {
    if (!this._simMod) {
      try { this._simMod = await loadModule(`${this.world.placeDir}/sim.js`); } catch { this._simMod = null; }
    }
    const mod = this._simMod;
    if (!mod?.tick) return;
    const cadence = Number(mod.cadence) || 100;
    this._simAcc = (this._simAcc ?? 0) + dt * 1000;
    if (this._simAcc < cadence) return;
    this._simAcc = 0;
    const target = this.controlledObject() ?? this.anyObject();
    if (!target) return;
    try { mod.tick(this.makeCtx(target)); } catch (e) { this.log("sim error", String(e)); }
  }

  controlledObject() {
    for (const obj of this.objects.values()) if (obj.controller) return obj;
    return null;
  }
  anyObject() { return this.objects.values().next().value ?? null; }

  // --- input -------------------------------------------------------------------------------------

  // Deliver an input frame to every object that takes one, plus the ears.
  deliverInput(input) {
    for (const obj of [...this.objects.values()]) {
      if (obj.dead) continue;
      this.callHook(obj, "onInput", input);
    }
  }
}

// --- noise -------------------------------------------------------------------------------------
// The terrain generator's noise kit: fbm2 (2D fractal brownian motion), ridged (ridged multifractal) and
// the 3D value noise the mesh helpers use. Deterministic for a given seed so the world is stable.

function hash2(x, y, seed) {
  let h = x * 374761393 + y * 668265263 + seed * 1442695040888963407;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}
function smooth(t) { return t * t * (3 - 2 * t); }

function value2(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = smooth(x - xi), yf = smooth(y - yi);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return (a + (b - a) * xf) * (1 - yf) + (c + (d - c) * xf) * yf;
}
function value3(x, y, z, seed) {
  // 3D value noise from three hashed 2D slices; good enough for mesh lumping.
  const zi = Math.floor(z), zf = smooth(z - zi);
  const a = value2(x + zi * 37.13, y - zi * 17.7, seed);
  const b = value2(x + (zi + 1) * 37.13, y - (zi + 1) * 17.7, seed);
  return a + (b - a) * zf;
}

export function makeNoiseKit(baseSeed = 1) {
  return {
    noise: {
      fbm2({ x, z, frequency = 1, octaves = 3, seed = 0 }) {
        let sum = 0, amp = 1, freq = frequency, norm = 0;
        for (let o = 0; o < octaves; o++) {
          sum += amp * value2(x * freq, z * freq, baseSeed + seed + o * 17);
          norm += amp; amp *= 0.5; freq *= 2;
        }
        return (sum / norm) * 2 - 1; // -1..1
      },
      ridged({ x, z, frequency = 1, octaves = 4, seed = 0 }) {
        let sum = 0, amp = 1, freq = frequency, norm = 0;
        for (let o = 0; o < octaves; o++) {
          const n = 1 - Math.abs(value2(x * freq, z * freq, baseSeed + seed + o * 31) * 2 - 1);
          sum += amp * n * n; norm += amp; amp *= 0.5; freq *= 2;
        }
        return (sum / norm) * 1.875; // the generator divides by 1.875 to normalise
      },
      noise3d(x, y, z) { return value3(x, y, z, baseSeed) * 2 - 1; },
    },
    seedOffset: (n) => baseSeed * 1013 + n * 7919,
  };
}

export { Obj, handle, worldFeet, worldVel, newId };
