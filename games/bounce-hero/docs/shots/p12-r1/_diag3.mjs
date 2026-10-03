#!/usr/bin/env node
// P12-R1: bucket the material signatures of the STATIC SCENERY and of one merged monster, twice:
// full signature (what world.js keys on today) vs. the same key with the diffuse COLOUR dropped
// (what a vertex-colour bake would key on).
import { ensureChrome, connect, openGameTab, setViewport, evalJson, evalJs, waitForExpr, ensureBh, sleep, send, dropStaleTabs } from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";
async function main() {
  const url = (process.argv[2] || "http://localhost:5173/") + "?perf=1";
  await ensureChrome(); await connect(); await dropStaleTabs();
  const tab = await openGameTab(url, { w: 1280, h: 720, dsf: 1, mobile: false });
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    await setViewport(tab.sid, { w: 1280, h: 720, dsf: 1, mobile: false });
    await sleep(500);
    await evalJson(tab.sid, "__bh.startLevel(1)");
    await evalJson(tab.sid, "__bh.setSpeed(1)");
    await evalJs(tab.sid, "__p12vt.on()");
    for (let i = 0; i < 20; i++) { await evalJson(tab.sid, "__p12vt.step(6, 1000/60)"); await evalJson(tab.sid, "__bh.demoStep()"); }
    const j = async (e) => { try { return await evalJson(tab.sid, e); } catch (x) { return "THROW " + x.message; } };
    const out = await j(`(()=>{
      const v = __bh.view, scene = v.scene;
      // the "dynamic" group is the parent of the per-object view groups; every other Group child of the
      // scene that holds meshes is the static scenery
      const dynParents = new Set(); for (const g of v.views.values()) if (g.group.parent) dynParents.add(g.group.parent);
      let scenery = null;
      for (const c of scene.children) {
        if (!c.isGroup || dynParents.has(c)) continue;
        let meshes = 0; c.traverse(n => { if (n.isMesh) meshes++; });
        if (meshes > 20) scenery = c;
      }
      const key = (n, m) => [m.type, m.emissive?m.emissive.getHexString():"-", m.emissiveIntensity, m.roughness, m.metalness, m.flatShading, m.side, m.transparent, m.opacity, m.depthWrite, m.fog, n.userData&&n.userData.hull?"h":"m", n.castShadow?1:0, n.receiveShadow?1:0].join("|");
      const hist = (meshes) => {
        const full = new Map(), noColor = new Map(), cols = new Set();
        for (const n of meshes) { const m = n.material; if (!m || Array.isArray(m)) continue;
          const b = key(n, m); full.set(b + "#" + m.color.getHexString(), (full.get(b + "#" + m.color.getHexString())||0)+1);
          noColor.set(b, (noColor.get(b)||0)+1); cols.add(m.color.getHexString()); }
        const a = [...noColor.values()]; a.sort((x,y)=>y-x);
        return { meshes: meshes.length, bucketsToday: full.size, bucketsIfColorBaked: noColor.size, distinctColors: cols.size, sizesIfBaked: a };
      };
      const sceneryMeshes = []; if (scenery) scenery.traverse(n => { if (n.isMesh) sceneryMeshes.push(n); });
      // one monster: first view whose ctx object is a scripted monster
      let mon = null;
      for (const [id, g] of v.views) { const o = __bh.ctx.objects.get(id); if (o && o.primitive && o.primitive.kind === "scripted") { mon = g.group; break; } }
      const monMeshes = []; if (mon) mon.traverse(n => { if (n.isMesh) monMeshes.push(n); });
      const attrs = new Set(); for (const n of sceneryMeshes) attrs.add(Object.keys(n.geometry.attributes).sort().join(","));
      return { foundScenery: !!scenery, scenery: hist(sceneryMeshes), sceneryAttrs: [...attrs],
        sceneryTris: sceneryMeshes.reduce((s,n)=>s+n.geometry.attributes.position.count/3, 0),
        monster: hist(monMeshes),
        monsterAttrSample: monMeshes.slice(0,3).map(n=>({attrs:Object.keys(n.geometry.attributes).sort().join(","), tris:n.geometry.attributes.position.count/3, col:n.material.color.getHexString(), hull:!!(n.userData&&n.userData.hull), type:n.material.type})),
        mergeInfo: v.mergeInfo };
    })()`);
    console.log(JSON.stringify(out, null, 1));
  } finally { await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {}); }
  process.exit(0);
}
main().catch((e) => { console.error("fatal", e); process.exit(1); });
