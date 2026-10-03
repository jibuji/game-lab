// The world runtime: the object model, the ctx scopes and the eight verbs the game tree is written
// against. One Runtime owns one place; it holds the object table, the behaviour registry and the
// world/place/session/scratch state layers that handles read and write through.
//
// Coordinates are metres, Y up, negative Z forward. Rotations are degrees. Hook dt is seconds;
// ctx.now() is milliseconds on the world clock.

import { loadModule, splitTemplateRef } from "../loader/tree.js";

let nextId = 1;
const newId = (p = "o") => `${p}-${nextId++}`;

// A child's id is "<parent id>/<its own id>". Behaviour modules resolve them exactly that way —
// `child(ctx, "barrel")` is `ctx.getObject(`${ctx.self.id}/barrel`)` — so a child spawned under any other
// id exists, is drawn, and can never be found by the code that drives it.
function childId(parentId, kid) {
  return `${parentId}/${kid?.id ?? "child"}`;
}
// Fields a template definition never stamps over an object: the runtime owns them (see applyTemplate).
const RESERVED = new Set(["id", "tags", "state", "behavior", "children", "behaviors"]);
// Where a place does not author its own, the world falls back to the same number physics.js integrates with.
const DEFAULT_GRAVITY = { x: 0, y: -24, z: 0 };

// --- the object model --------------------------------------------------------------------------

// An object is a plain record of authored fields plus a live transform. Handles are thin views onto it
// so a script can read `ctx.self.state.hp` and write `ctx.self.state.hp = 3` without ceremony.
class Obj {
  constructor(spec, world, parent = null) {
    this.id = idName(spec.id);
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
    // The camera rig's own fields. A behaviour reads them through the handle (ctx.self.fov) and the
    // renderer reads them off this object (camObj.fov); both views are the same storage, so a write
    // through the handle lands where the renderer looks. `target` is a live object reference: the rig
    // is handed the hull it follows and reads its pose from there each frame.
    this.kind = spec.kind ?? "custom";
    this.fov = spec.fov ?? null;
    this.clip = spec.clip ? structuredCloneish(spec.clip) : null;
    this.pointerLock = spec.pointerLock ?? false;
    this.target = null;
    this.grounded = false;
    this.bornAt = world.now();
    this.hooks = null;               // resolved lazily on first tick
    this.hookGen = 0;                // a later resolve wins over an earlier one still in flight
    this.hooksReady = Promise.resolve(); // the current resolve, so a caller can wait for the list
    this.ready = Promise.resolve();  // resolves once this object's template definition has landed
    this.mesh = null;               // the renderer owns this
  }

  get objectId() { return this.id; }
}

function toArray(v) {
  if (v == null) return [];
  return Array.isArray(v) ? v.slice() : [v];
}

// An id is a property name. The object table indexes by it, the place's table hands it out as a key and
// the referee's roster compares it, so anything that is not a name is made into one here — and an id that
// carries no name at all (a loader that re-parsed the authored string into a node) is replaced rather than
// silently shared by every object that hit the same mistake.
function idName(v) {
  const s = typeof v === "string" ? v
    : (typeof v === "number" || typeof v === "boolean" || typeof v === "bigint") ? String(v)
    : (v && typeof v === "object") ? String(v.id ?? v.name ?? "") : "";
  return s && s !== "[object Object]" ? s : newId();
}

// One reference, whichever form it arrives in: a handle, a live object, or an id. Resolves to the object
// the runtime's table holds, or null when the reference has gone (a destroyed tank must leave the camera
// with nothing to follow rather than with a ghost hull).
function resolveRef(v, runtime) {
  if (v == null) return null;
  if (typeof v === "string") return runtime.objects.get(v) ?? null;
  const obj = v.__obj ?? v;
  return runtime.objects.get(obj.id) === obj ? obj : null;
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
    // The camera rig: what it follows, and the lens it looks through. `target` accepts an object, a
    // handle or an id and always stores the live object, so both sides of the rig read the same hull.
    get target() { return obj.target ? handle(obj.target, runtime) : null; },
    set target(v) { obj.target = resolveRef(v, runtime); },
    get fov() { return obj.fov; },
    set fov(v) { const n = Number(v); if (Number.isFinite(n) && n > 1 && n < 179) obj.fov = n; },
    get clip() { return obj.clip; },
    set clip(v) { obj.clip = v ? structuredCloneish(v) : null; },
    get kind() { return obj.kind; },
    get pointerLock() { return obj.pointerLock; },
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
    this.place = { state: {}, players: [], objects: this.makeObjectTable() };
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

    // Resolve a template reference. Templates are modules, so this is async in general; a cached one is
    // merged in before the object exists. A cold one gives the caller a bare object now, and obj.ready
    // below is the promise everything else waits on — onSpawn and the mesh must not race the definition,
    // or the object spends the whole session with no primitive, no material and no behaviours.
    const ref = spec.template ?? null;
    let base = {}, pending = false;
    if (ref) {
      const cached = this.templateCache?.get(ref);
      if (cached) base = cached;
      else pending = true;
    }

    const merged = { ...structuredCloneish(base), ...spec, ...(spec.overrides ?? {}) };
    delete merged.template;
    merged.feetPosition = this.resolveFeet(merged.feetPosition);
    const obj = new Obj({ ...merged, ...(id ? { id } : {}) }, this, this.resolveParent(spec.parent));
    obj.controller = spec.controller ?? null;
    if (obj.parent) obj.parent.children.push(obj);
    this.objects.set(obj.id, obj);

    this.resolveHooks(obj);
    obj.ready = !pending ? Promise.resolve() : this.loadTemplateInto(ref).then((def) => {
      if (def && !obj.dead) this.applyTemplate(obj, def, spec);
    });
    // onSpawn runs once the object is whole. A template that has not landed yet must not swallow the
    // hook: a tank that never sees onSpawn never puts a wheel down.
    obj.ready.then(async () => { if (!obj.dead) { await obj.hooksReady; this.callHook(obj, "onSpawn"); } });

    // `children:` on a spec are child objects, in the parent's frame. They were authored for decades and
    // never built: `Obj` allocated the list and nothing read the spec field, so a gantry's lamps and its
    // banner faces simply did not exist and nothing complained.
    for (const kid of toArray(spec.children)) {
      if (!kid || typeof kid !== "object") continue;
      const id = childId(obj.id, kid);
      if (this.objects.has(id)) continue;
      this.spawn(id, { ...kid, id, parent: obj.id });
    }
    return obj.id;
  }

// A placement may ask for the ground instead of a number:
  //   feetPosition: { x: 12, y: { terrain: 1.5 }, z: -4 }   // 1.5 m above whatever the ground is there
  // Resolved here, at spawn, because the place's terrain generator is not loaded before then.
  // Left unresolved it is worse than wrong: the object reaches three.js as a Vector3 component that is an
  // object, its matrix goes NaN, and the renderer frustum-culls it — so a grandstand, a gantry or a flag
  // pole builds its whole mesh every frame and is never drawn once, with nothing in the console to say so.
  resolveFeet(feet) {
    const f = { ...(feet ?? { x: 0, y: 0, z: 0 }) };
    const y = f.y;
    if (y && typeof y === "object") {
      let base = 0;
      try {
        const h = this.terrainHeightAt(f.x ?? 0, f.z ?? 0);
        if (Number.isFinite(h)) base = h;
      } catch { /* the generator is not up yet: the authored offset still applies */ }
      f.y = base + (Number.isFinite(Number(y.terrain)) ? Number(y.terrain) : 0);
    }
    // A placement may omit y entirely (an audio marker carries only where in the world it belongs), and a
    // missing or non-numeric component reaches three.js as NaN just as surely as an unresolved object does.
    if (!Number.isFinite(f.x)) f.x = 0;
    if (!Number.isFinite(f.z)) f.z = 0;
    if (!Number.isFinite(f.y)) f.y = 0;
    return f;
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
    // id, tags, state, behavior and children are the object's own bookkeeping and are stamped by hand
    // below. Copying the definition's id would put two objects in the table under one key; copying
    // `children` would overwrite the live child list with a list of unbuilt specs.
    for (const k of Object.keys(merged)) {
      if (RESERVED.has(k) || k in spec) continue;
      obj[k] = merged[k];
    }
    obj.tags = spec.tags ?? merged.tags ?? obj.tags;
    obj.state = { ...(merged.state ?? {}), ...(spec.state ?? {}) };
    // The definition's own feetPosition may ask for the ground too, and it only lands here for a
    // template that arrived late — after the spawn-time resolution above already ran on a bare spec.
    if (merged.feetPosition && !("feetPosition" in spec)) obj.feetPosition = this.resolveFeet(merged.feetPosition);
    // The authored field is `behavior`; the object table calls it `behaviors`, and the object already
    // carries whatever the spawn spec asked for. Without this the behaviour list never left the spawn,
    // and a template that arrived late left the object with none at all.
    obj.behaviors = toArray(obj.behavior ?? obj.behaviors);
    // The definition's own children are objects in this one's frame. They are reserved above — copying them
    // would overwrite the live child list with a list of unbuilt specs — and nothing else read them, so
    // they were never instantiated at all: a tank's barrel, exhaust and dust have never existed, and every
    // line in tank.js that swings or recoils a barrel has been running against nothing.
    const kids = toArray(spec.children?.length ? spec.children : merged.children);
    for (const kid of kids) {
      if (!kid || typeof kid !== "object") continue;
      const id = childId(obj.id, kid);
      if (this.objects.has(id)) continue;              // already built, by the spawn spec or an earlier pass
      this.spawn(id, { ...kid, id, parent: obj.id });
    }
    this.resolveHooks(obj);
    // The mesh was built from a bare object and is an empty group. Drop it and build from what just landed.
    this.renderer?.rebuildMesh?.(obj);
  }

  // Await every spawn still waiting on a template definition, so a caller about to build meshes waits for
  // the objects to be whole rather than handing the renderer a queue of empty groups.
  async settle() {
    await Promise.allSettled([...this.objects.values()].map((o) => o.ready));
    return this;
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

  // The place's object table — one Proxy, built once. It answers two shapes at the same time, because
  // the tree asks for both: indexed by id (ctx.place.objects[id] — the HUD, ui.js) and iterable as a live
  // list of handles ([...ctx.place.objects] — the referee's orphan sweep). Both traps below are needed:
  // ownKeys alone lists the ids, but a spread also asks for Symbol.iterator (which must yield the
  // handles, not the ids) and for a descriptor per key (which must carry a value, or the value reads
  // back as undefined). The target is a plain, extensible, property-less object, so reporting keys that
  // do not exist on it is legal and the proxy stays within its invariants.
  makeObjectTable() {
    const rt = this;
    return new Proxy({}, {
      get(target, k, recv) {
        if (k === Symbol.iterator) return function* () { for (const o of rt.objects.values()) yield handle(o, rt); };
        if (typeof k === "string" && rt.objects.has(k)) return handle(rt.objects.get(k), rt);
        return Reflect.get(target, k, recv);
      },
      has(target, k) { return (typeof k === "string" && rt.objects.has(k)) || Reflect.has(target, k); },
      ownKeys() { return [...rt.objects.keys()]; },
      getOwnPropertyDescriptor(target, k) {
        if (typeof k === "string" && rt.objects.has(k)) {
          return { value: handle(rt.objects.get(k), rt), enumerable: true, configurable: true, writable: true };
        }
        return Reflect.getOwnPropertyDescriptor(target, k);
      },
    });
  }

  // Kept as its own name: readers outside a ctx still reach for runtime.placeObjects.
  get placeObjects() { return this.place.objects; }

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

  // Deliver an event to the object's own behaviours. `hooksOf` returns the ARRAY of behaviour modules, so
// the ear has to be looked for on each one in turn. Reading `.ears` off the array is always undefined,
// which silently meant no tank had ever received a hit — no cannon, no mine, no oil, no homing shell.
deliverEar(obj, topic, payload) {
  for (const mod of this.hooksOf(obj) ?? []) {
    const ear = mod?.ears?.[topic];
    if (typeof ear !== "function") continue;
    try { ear(this.makeCtx(obj), payload); } catch (e) { this.log("ear error", topic, String(e)); }
  }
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

  resolveHooks(obj) {
    // Two resolves can overlap (one at spawn, one when a template lands). The later one wins, so an
    // empty resolve that finishes last cannot strip the behaviours off a finished object.
    const gen = (obj.hookGen = (obj.hookGen ?? 0) + 1);
    obj.hooksReady = (async () => {
      const mods = [];
      for (const b of obj.behaviors) {
        const path = typeof b === "string" ? b : b?.script;
        if (!path) continue;
        try { mods.push(await loadModule(path)); } catch (e) { this.log("behavior load failed", path, String(e)); }
      }
      if (obj.hookGen === gen) obj.hooks = mods;
    })();
    return obj.hooksReady;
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
    // One live view of the place, built once per ctx: the state bag, the players, the object table by id,
    // the terrain generator's queries, and the place's authored gravity. It has to be a single object — a
    // getter that rebuilt the place on every read dropped `terrain` on the floor, because the property was
    // defined on the copy and the copy was thrown away before anyone could read it.
    const placeView = {
      get state() { return rt.place.state; },
      get players() { return rt.place.players; },
      get objects() { return rt.place.objects; },
      get terrain() { return rt.terrainApi; },
      // The same source and the same default physics.js integrates with, so a behaviour that does its own
      // gravity (the player body) cannot disagree with the bodies the integrator steps.
      get gravity() { return rt.world.place?.gravity ?? DEFAULT_GRAVITY; },
    };
    const ctx = {
      __runtime: rt,
      get self() { return selfH; },
      get world() { return rt.worldState; },
      get place() { return placeView; },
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
      // How high is the ground here? The one question a behaviour asks about the world (the camera's
      // hillside clearance, an item box sitting on the verge), answered by the place's own generator —
      // the same source the terrain mesh is built from, so a caller cannot disagree with what is drawn.
      groundY: (x, z) => rt.terrainHeightAt(x, z),
      getTerrainNormal: (x, z) => rt.terrainNormalAt(x, z),
      worldToScreen: (p) => rt.renderer?.worldToScreen(p) ?? null,
      files: rt.world.files,
      music: rt.audio?.musicApi ?? { play() {}, stop() {}, now: () => null },
    };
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

// A 32-bit integer hash. Every step stays inside int32 on purpose: Math.imul is the only multiply that
// wraps at 2^32 instead of running into float64, and a product wider than 2^53 has its low bits rounded
// away — which is not a detail, because those low bits are the hash. Doing this in plain arithmetic made
// fbm2 return very nearly the same number everywhere, so every hill, dune and grass tone in the world was
// driven by a constant offset.
function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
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
    // Kept small on purpose: a seed is mixed with Math.imul, so it only needs to be an int32.
    seedOffset: (n) => (baseSeed * 1013 + n * 7919) | 0,
  };
}

export { Obj, handle, worldFeet, worldVel, newId };
