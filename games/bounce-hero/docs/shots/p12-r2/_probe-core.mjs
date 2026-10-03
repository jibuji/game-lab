// P12-R1 in-page instrumentation (source text, installed with Page.addScriptToEvaluateOnNewDocument).
// Two independent pieces:
//
//  1. __p12vt  — a VIRTUAL CLOCK. rAF is replaced by a queue and performance.now() by a counter that only
//     advances when we pump it, so `frame(now)` in main.js sees an exact, fixed dt every time. That is the
//     whole reason draw-call numbers from two runs are comparable: the perf agent's log (PERF-baseline §6.2)
//     recorded 193..285 draw calls across autoplay samples purely because "每轮场面不同" — real dt decided how
//     far the dash chain had marched. With a fixed dt + a seeded Math.random + a fixed action script, the scene
//     is bit-identical run to run, so before/after numbers can be differenced.
//     `Math.random` is NOT the game's only source of variation: it is seeded here, and ctx.random === Math.random.
//
//  2. __p12    — the draw-call decomposition. renderer.info.render.calls is a single number; to attribute it we
//     freeze the frame (this all runs inside ONE Runtime.evaluate, so no rAF can interleave), walk the scene
//     once to bucket every renderable leaf by category, then re-render once per category with only that
//     category visible. The per-category deltas sum to the real total, because a draw call is produced by
//     exactly one leaf.
export const VT = String.raw`
(function(){
  var RealNow = performance.now.bind(performance);
  var t0Real = RealNow();
  var on = false, vt = 0, q = [], nextId = 1;
  function VNow(){ return on ? vt : (RealNow() - t0Real); }
  // P12: "now" must stay a FUNCTION. An earlier revision installed a getter that *returned the number*, so
  // every performance.now() call in the game threw "performance.now is not a function" at module load
  // (main.js:56, captured in __bh.errors()) and the level never started.
  Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: VNow });
  // real origin for performance.now() *after* main.js captured its "last"; the first pumped frame then sees
  // a clean 0.05 s dt (Math.min clamp) instead of a negative one, and every later frame sees exactly dt/1000.
  var realBase = 0;
  var realRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function(cb){ var id = nextId++; q.push([id, cb]); return id; };
  window.cancelAnimationFrame = function(id){ var keep = []; for (var i=0;i<q.length;i++) if (q[i][0] !== id) keep.push(q[i]); q = keep; };
  // P12 NOTE: do NOT replace the global Math.random. scripts/ui.js:1072 calls it twice per flying coin and
  // how many coins fly depends on DOM timing, so a globally seeded stream is consumed a different number of
  // times per run and the GAME (which shares that stream via ctx.random) diverges — measured: two runs of the
  // identical script landed on two different attractors (f360 gave 5 monsters in one run, 6 in the other).
  // scripts/game.js contains no Math.random at all: every gameplay roll goes through ctx.random. So we seed
  // ONLY that stream (see seedGameRandom in _probe-calls.mjs) and leave Math.random alone.
  function mulberry(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  window.__p12vt = {
    mulberry: mulberry,
    on: function(){ realBase = RealNow() - t0Real; on = true; vt = realBase; },
    off: function(){ on = false; },
    now: function(){ return VNow(); },
    /** pump exactly n frames of exactly dt ms; returns how many rAF callbacks are still queued */
    step: function(n, dt){
      for (var k = 0; k < n; k++) {
        vt += dt;
        var batch = q; q = [];
        for (var i = 0; i < batch.length; i++) { try { batch[i][1](vt); } catch (e) { console.error(e); } }
      }
      return q.length;
    },
    pending: function(){ return q.length; }
  };
})();`;

export const PROBE = String.raw`
window.__p12 = (function(){
  function isRenderable(n){ return !!(n.isMesh || n.isPoints || n.isSprite || n.isLine || n.isSkinnedMesh); }
  function catOf(o){
    if (!o) return "orphan";
    if ((o.tags||[]).indexOf("norsv") >= 0) return "aim";
    if (o.vector) return (o.tags||[]).indexOf("num") >= 0 ? "num" : "label";
    if (o.sprite) return o.parent ? "hero-gun" : "hero";
    if (o.primitive && o.primitive.kind === "scripted") return "monster";
    if (o.fx && o.fx.script) return "ball";
    if (o.primitive) return "prop:" + o.primitive.kind;
    return "empty";
  }
  function collect(){
    var v = __bh.view, scene = v.scene, ctx = __bh.ctx;
    var owner = new Map(), parents = new Set();
    for (var pair of v.views) owner.set(pair[1].group, pair[0]);
    for (var g of v.views.values()) if (g.group.parent) parents.add(g.group.parent);
    // inside every view.group the whole subtree belongs to that ctx object
    for (var p2 of v.views) p2[1].group.traverse(function(n){ owner.set(n, p2[0]); });
    var byCat = new Map();
    var add = function(c, n){ if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(n); };
    scene.traverse(function(n){
      if (!isRenderable(n)) return;
      // P12-R2: an InstancedMesh is owned by no view (it stands in for many ctx objects at once), so
      // without this line the frozen-frame attribution files the whole aim guide under "scenery" and
      // the per-category sum stops adding up to the frame's real total.
      if (n.isInstancedMesh && n.name === "aimBatch") return add("aim-batch", n);
      var hasRenderableKid = false;
      for (var ch = 0; ch < n.children.length; ch++) { var k = n.children[ch]; if (isRenderable(k) || (k.children && k.children.length)) { hasRenderableKid = true; break; } }
      if (hasRenderableKid && n.children.length) return;   // a container: its leaves are counted instead
      if (n.isPoints) return add("fx-points", n);
      if (owner.has(n)) {
        var o = ctx.objects.get(owner.get(n));
        var hull = n.userData && n.userData.hull ? ":outline" : "";
        return add(catOf(o) + hull, n);
      }
      if (n.parent === scene) return add("shockwave", n);
      return add("scenery", n);
    });
    return byCat;
  }
  function renderOnce(v){ v.renderer.render(v.scene, v.camera); return v.renderer.info.render.calls; }
  /** main-pass only. NOTE: three.js resets renderer.info *after* the shadow pass, so info.render.calls
   *  never contains shadow-map draws — that hidden pass is measured separately below. */
  function renderAll(v){
    var r = v.renderer;
    var prevAuto = r.info.autoReset;
    r.info.autoReset = false;
    r.info.reset();
    r.render(v.scene, v.camera);
    var calls = r.info.render.calls, tris = r.info.render.triangles;
    r.info.autoReset = prevAuto;
    return { calls: calls, tris: tris };
  }
  function trisOf(n){
    var g = n.geometry; if (!g || !g.attributes || !g.attributes.position) return 0;
    return (g.index ? g.index.count : g.attributes.position.count) / 3;
  }
  /** A leaf only costs a draw call when its WHOLE ancestor chain is visible: three.js projectObject
   *  returns early on the first invisible ancestor, so toggling leaf.visible alone cannot revive
   *  something the game hid by flipping view.group.visible (that is how the aim guide is hidden). */
  function effVisible(n){ for (var p = n; p; p = p.parent) if (!p.visible) return false; return true; }
  function measure(){
    var v = __bh.view, r = v.renderer;
    var byCat = collect();
    var all = [];
    byCat.forEach(function(ns){ for (var i=0;i<ns.length;i++) all.push(ns[i]); });
    var prev = all.map(function(n){ return n.visible; });
    var wasVisible = new Map();
    for (var q=0;q<all.length;q++) wasVisible.set(all[q], all[q].visible && effVisible(all[q]));
    var on = [];
    for (var q2=0;q2<all.length;q2++) if (wasVisible.get(all[q2])) on.push(all[q2]);
    var setAll = function(flag){ for (var i=0;i<all.length;i++) all[i].visible = flag; };
    var out = { totalCalls: 0, shadowPassCalls: 0, totalTris: 0, leaves: all.length, visibleLeaves: on.length, cats: {} };
    setAll(true);
    out.totalCalls = renderOnce(v);            // what the game itself would submit this frame
    out.totalTris = r.info.render.triangles;
    out.allPasses = renderAll(v).calls;        // main pass + VSM shadow pass
    out.shadowPassCalls = out.allPasses - out.totalCalls;
    for (var ce of byCat) {
      var c = ce[0], ns = ce[1];
      setAll(false);
      var vis = 0, tris = 0, kinds = {}, shadowish = 0;
      for (var m=0;m<ns.length;m++) {
        var n = ns[m];
        var wasOn = wasVisible.get(n);
        if (wasOn) { ns[m].visible = true; vis++; }
        tris += trisOf(n);
        var cc = !!n.castShadow, rr = !!n.receiveShadow;
        var k = (n.isMesh?"mesh":n.isPoints?"points":n.isSprite?"sprite":"other") + (cc?"/cast":"") + (rr?"/recv":"");
        kinds[k] = (kinds[k]||0)+1;
        if (wasOn && (cc || rr)) shadowish++;   // VSM casts from receiveShadow meshes too (world.js P1-R4 note)
      }
      var calls = renderOnce(v);
      var allp = renderAll(v).calls;
      out.cats[c] = { nodes: ns.length, visible: vis, calls: calls, allPasses: allp, tris: tris, shadowCapable: shadowish, kinds: kinds };
    }
    for (var k2=0;k2<all.length;k2++) all[k2].visible = prev[k2];
    return out;
  }
  function inventory(){
    var v = __bh.view, ctx = __bh.ctx, byCat = {};
    for (var o of ctx.objects.values()) {
      var c = catOf(o);
      var rec = byCat[c] || (byCat[c] = { n: 0, visible: 0 });
      rec.n++; if (o.visible !== false) rec.visible++;
    }
    var st = __bh.state();
    return { objects: ctx.objects.size, byCat: byCat, phase: st.phase, round: st.round, kills: st.kills,
      monsters: st.monsterCount, flyingBalls: st.flyingBalls, viewGroups: v.views.size, mergeInfo: v.mergeInfo,
      aimInfo: v.aimInfo || null,
      fx: (window.__fx ? __fx.stats() : null) };
  }
  function fingerprint(){
    var v = __bh.view, ctx = __bh.ctx, parts = [];
    v.scene.traverse(function(n){
      if (!isRenderable(n)) return;
      var e = n.matrixWorld.elements;
      // P12: no n.uuid in the key — Object3D uuids are freshly random per instance, so hashing them made
      // two byte-identical scenes look different. What matters is visibility + world position.
      parts.push((n.visible?1:0) + "|" + e[12].toFixed(4) + "," + e[13].toFixed(4) + "," + e[14].toFixed(4) +
        "|" + e[0].toFixed(4) + "," + e[5].toFixed(4) + "," + e[10].toFixed(4));
    });
    var objs = [];
    for (var o of ctx.objects.values()) {
      objs.push(o.id + "|" + catOf(o) + "|" + (o.visible===false?0:1) + "|" +
        o.feetPosition.x.toFixed(3) + "," + o.feetPosition.y.toFixed(3) + "," + o.feetPosition.z.toFixed(3) + "|" +
        (typeof o.scale === "number" ? o.scale.toFixed(4) : JSON.stringify(o.scale)));
    }
    objs.sort(); parts.sort();
    return { render: parts.join("\n"), objects: objs.join("\n") };
  }
  function sigKey(n, m, dropColor){
    return [m.type, dropColor ? "-" : (m.color ? m.color.getHexString() : "-"), m.emissive?m.emissive.getHexString():"-",
      m.emissiveIntensity, m.roughness, m.metalness, m.flatShading, m.side, m.transparent, m.opacity, m.depthWrite,
      m.fog, m.map?m.map.uuid:"-", (n.userData&&n.userData.hull)?"h":"m", n.castShadow?1:0, n.receiveShadow?1:0].join("|");
  }
  /** Why there are N draw calls: how many material buckets the scene really has, counted with the key
   *  world.js uses today and with the diffuse colour removed (= what a vertex-colour bake would allow). */
  function sigs(){
    var v = __bh.view;
    var dynParents = new Set();
    for (var g of v.views.values()) if (g.group.parent) dynParents.add(g.group.parent);
    var scenery = null;
    for (var c of v.scene.children) {
      if (!c.isGroup || dynParents.has(c)) continue;
      var meshes = 0; c.traverse(function(n){ if (n.isMesh) meshes++; });
      if (meshes > 0) scenery = c;   // P12: threshold was 20, which stopped matching once the merge got the
                                     // scenery down to 8 meshes; dynParents already excludes the dynamic group.
    }
    function hist(meshes){
      var full = new Map(), noColor = new Map(), colors = new Set();
      for (var i=0;i<meshes.length;i++) { var n = meshes[i], m = n.material;
        if (!m || Array.isArray(m)) continue;
        var f = sigKey(n, m, false), k = sigKey(n, m, true);
        full.set(f, (full.get(f)||0)+1); noColor.set(k, (noColor.get(k)||0)+1);
        if (m.color) colors.add(m.color.getHexString()); }
      var sizes = [...noColor.values()].sort(function(a,b){return b-a;});
      return { meshes: meshes.length, bucketsToday: full.size, bucketsIfColorDropped: noColor.size,
        distinctColors: colors.size, bucketSizes: sizes, singles: sizes.filter(function(x){return x===1;}).length };
    }
    var sc = []; if (scenery) scenery.traverse(function(n){ if (n.isMesh) sc.push(n); });
    var mon = null, perKind = {};
    for (var e of v.views) { var o = __bh.ctx.objects.get(e[0]);
      if (o && o.primitive && o.primitive.kind === "scripted") { mon = e[1].group; perKind[o.primitive.params.kind] = (perKind[o.primitive.params.kind]||0)+1; } }
    var mm = []; if (mon) mon.traverse(function(n){ if (n.isMesh) mm.push(n); });
    return { scenery: hist(sc), oneMonster: hist(mm), monstersByKind: perKind, mergeInfo: v.mergeInfo };
  }
  return { measure: measure, inventory: inventory, sigs: sigs, fingerprint: fingerprint,
    collect_: function(){ return collect(); },
    collect: function(){ var m={}; collect().forEach(function(v,k){m[k]=v.length}); return m; } };
})();`;
