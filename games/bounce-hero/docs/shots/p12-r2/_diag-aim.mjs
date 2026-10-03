#!/usr/bin/env node
// P12-R2 diag #1: what exactly is the 41-draw-call aim guide made of, and in what order does three.js
// submit it? Prints every visible aim leaf with: material id, transparent/opacity/depthWrite, geometry kind,
// world position, and the index three.js's transparent/opaque render list would give it.
// WHY: the plan is InstancedMesh. Opaque instancing is order-independent (depth buffer), but TRANSPARENT
// instancing is not: three.js painterSortStable compares groupOrder, renderOrder, **material.id**, z, id —
// material.id BEFORE z. So the 44 dark bands currently draw in material-id (= spawn) order, and collapsing
// them into one draw call moves them in that list. This script measures the list instead of guessing.
import {
  OUT, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh,
  sleep, saveJson, appendJsonl, send, dropStaleTabs,
} from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";

const VP = { w: 1280, h: 720, dsf: 1, mobile: false };
const DT = 1000 / 60, STEP_EVERY = 6, FRAMES = 600, SEED = 0x9E3779B9;

const DUMP = String.raw`
(function(){
  const v = __bh.view, ctx = __bh.ctx, THREE = v.scene.constructor;
  // which ctx object owns which node
  const owner = new Map();
  for (const [id, g] of v.views) g.group.traverse(n => owner.set(n, id));
  const rows = [];
  for (const o of ctx.objects.values()) {
    if (!o.tags || !o.tags.includes("norsv")) continue;
    const g = v.views.get(o.id); if (!g) continue;
    let vis = true; for (let p = g.group; p; p = p.parent) if (!p.visible) { vis = false; break; }
    g.group.traverse(n => {
      if (!n.isMesh) return;
      const m = n.material;
      const e = n.matrixWorld.elements;
      rows.push({
        id: o.id, parent: o.parent, vis: vis && n.visible,
        kind: o.primitive ? o.primitive.kind : "?", child: o.parent ? 1 : 0,
        prim: o.primitive ? JSON.stringify(o.primitive) : null,
        mat: JSON.stringify(o.material),
        matId: m.id, type: m.type, transparent: !!m.transparent, opacity: m.opacity,
        depthWrite: m.depthWrite, flat: m.flatShading, side: m.side,
        cast: n.castShadow, recv: n.receiveShadow, hull: !!(n.userData && n.userData.hull),
        renderOrder: n.renderOrder,
        world: [+e[12].toFixed(3), +e[13].toFixed(3), +e[14].toFixed(3)],
        pos: o.feetPosition ? [+o.feetPosition.x.toFixed(3), +o.feetPosition.y.toFixed(3), +o.feetPosition.z.toFixed(3)] : null,
        rot: o.rotation ? JSON.stringify(o.rotation) : null, scale: JSON.stringify(o.scale),
        tris: n.geometry.index ? n.geometry.index.count / 3 : n.geometry.attributes.position.count / 3,
        geoUuidHead: (n.geometry.uuid || "").slice(0, 8),
      });
    });
  }
  // three.js render list order, as the renderer will actually build it
  const r = v.renderer;
  const prevAuto = r.info.autoReset; r.info.autoReset = false; r.info.reset();
  r.render(v.scene, v.camera);
  const calls = r.info.render.calls, tris = r.info.render.triangles;
  r.info.autoReset = prevAuto;
  // rebuild the two lists the same way WebGLRenderLists does, so we can see the real submit order
  const opaque = [], transp = [];
  v.scene.updateMatrixWorld(true);
  const fr = new (Object.getPrototypeOf(v.scene).constructor === Object ? Object : Object)();
  v.scene.traverse(n => {
    if (!(n.isMesh || n.isPoints || n.isSprite)) return;
    let vis = true; for (let p = n; p; p = p.parent) if (!p.visible) { vis = false; break; }
    if (!vis) return;
    const m = n.material; if (!m || Array.isArray(m)) return;
    const e = n.matrixWorld.elements;
    const z = -(v.camera.matrixWorldInverse.elements[2]*e[12] + v.camera.matrixWorldInverse.elements[6]*e[13] + v.camera.matrixWorldInverse.elements[10]*e[14] + v.camera.matrixWorldInverse.elements[14]);
    const rec = { matId: m.id, renderOrder: n.renderOrder, z: +z.toFixed(4), obj: owner.get(n) || (n.userData && n.userData.hull ? "hull" : "scenery"),
      opaque: !m.transparent, pos: [+e[12].toFixed(2), +e[13].toFixed(2), +e[14].toFixed(2)] };
    (m.transparent ? transp : opaque).push(rec);
  });
  const cmp = (a, b) => (a.renderOrder - b.renderOrder) || (a.matId - b.matId) || (a.z - b.z);
  opaque.sort(cmp); transp.sort(cmp);
  return { rows, calls, tris, opaqueOrder: opaque, transparentOrder: transp, mergeInfo: v.mergeInfo };
})()`;

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const label = arg("--label", "aimdump");
  const base = arg("--url", "http://localhost:5173/");
  const url = `${base}fxiso=none&perf=1`;
  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const tab = await openGameTab(url, VP);
  const rec = { t: new Date().toISOString(), kind: "p12r2-aim-dump", label, url, viewport: "1280x720@1" };
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    await setViewport(tab.sid, VP);
    await send("Emulation.setCPUThrottlingRate", { rate: 1 }, tab.sid);
    await sleep(500);
    await evalJson(tab.sid, "__bh.startLevel(1)");
    await evalJson(tab.sid, "__bh.setSpeed(1)");
    await evalJson(tab.sid, "__bh.forceWave(1)");
    await evalJs(tab.sid, "__p12vt.on()");
    await evalJs(tab.sid, `__bh.ctx.random = __p12vt.mulberry(${SEED});`);
    for (let i = 0; i < FRAMES / STEP_EVERY; i++) {
      await evalJson(tab.sid, `(()=>{ __p12vt.step(${STEP_EVERY}, ${DT}); const t = __bh.target(); if (t) __bh.aimTo({x:t.x, z:t.z}); return 1; })()`);
    }
    rec.dump = await evalJson(tab.sid, DUMP);
    rec.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    rec.state = await evalJson(tab.sid, "(()=>{const s=__bh.state();return {phase:s.phase,round:s.round,monsters:s.monsterCount};})()");
    const rows = rec.dump.rows, vis = rows.filter(r => r.vis);
    console.log(`[p12r2/aimdump] calls=${rec.dump.calls} tris=${rec.dump.tris} phase=${rec.state.phase} monsters=${rec.state.monsters} consoleErrors=${JSON.stringify(rec.consoleErrors)}`);
    const byShape = new Map();
    for (const r of rows) {
      const k = `${r.child ? "child" : "root"}|${r.kind}|${r.prim}|${r.mat}|cast${r.cast} recv${r.recv} hull${r.hull}`;
      const e = byShape.get(k) || { n: 0, vis: 0, matIds: [], transparent: r.transparent, tris: r.tris, geoHead: r.geoUuidHead, firstId: r.id };
      e.n++; if (r.vis) e.vis++; if (!e.matIds.includes(r.matId)) e.matIds.push(r.matId);
      byShape.set(k, e);
    }
    console.log("--- aim objects grouped by (part|geometry|material|shadow) ---");
    for (const [k, e] of byShape) console.log(`  n=${String(e.n).padStart(3)} vis=${String(e.vis).padStart(3)} tris=${e.tris} transparent=${e.transparent} matIds=[${e.matIds.join(",")}] ${k}`);
    console.log("--- visible aim leaves, in three.js SUBMIT order (renderOrder, materialId, z) ---");
    for (const r of rec.dump.transparentOrder) console.log(`  TRANSP  matId=${String(r.matId).padStart(6)} ro=${r.renderOrder} z=${String(r.z).padStart(8)} obj=${r.obj} pos=${JSON.stringify(r.pos)}`);
    console.log("--- opaque scene (non-aim) submit order ---");
    for (const r of rec.dump.opaqueOrder) console.log(`  OPAQUE  matId=${String(r.matId).padStart(6)} ro=${r.renderOrder} z=${String(r.z).padStart(8)} obj=${r.obj}`);
  } finally {
    const f = saveJson(`aimdump-${label}.json`, rec);
    appendJsonl("runs.jsonl", { t: rec.t, kind: "p12r2-aim-dump", label });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[p12r2/aimdump] -> ${f} (browser=${chrome})`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[p12r2/aimdump] fatal:", e); process.exit(1); });
