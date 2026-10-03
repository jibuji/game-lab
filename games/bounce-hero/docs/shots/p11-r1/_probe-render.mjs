// quick probe: three.js per-frame scene cost (draw calls / triangles / programs) at the phone viewport
import { URL_, ensureChrome, connect, openGameTab, setViewport, evalJson, waitForExpr, ensureBh, freshRun, sleep, send, dropStaleTabs } from "./_lib.mjs";
await ensureChrome(); await connect(); await dropStaleTabs();
const tab = await openGameTab(URL_ + "?perf=1", { w: 390, h: 844, dsf: 2, mobile: true });
await send("Emulation.setCPUThrottlingRate", { rate: 4 }, tab.sid);
await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
await freshRun(tab.sid, 1, 1);
await evalJson(tab.sid, "__bh.startLevel(1)");
await sleep(1500);
console.log("info:", JSON.stringify(await evalJson(tab.sid, `(()=>{const r=__bh.view.renderer;return {render:{...r.info.render}, memory:{...r.info.memory}, programs:r.info.programs?.length, dpr:r.getPixelRatio(), size:[r.domElement.width, r.domElement.height], shadow:{enabled:r.shadowMap.enabled, type:r.shadowMap.type, auto:r.shadowMap.autoUpdate}};})()`)));
console.log("scene:", JSON.stringify(await evalJson(tab.sid, `(()=>{let meshes=0, hulls=0, tris=0, mats=new Set(), geos=new Set();__bh.view.scene.traverse(n=>{if(n.isMesh){meshes++; if(n.userData.hull)hulls++; const g=n.geometry; if(g&&g.index)tris += g.index.count/3; else if(g&&g.attributes.position)tris += g.attributes.position.count/3; if(n.material){mats.add(n.material.uuid); geos.add(g&&g.uuid);}}});return {meshes, hulls, tris:Math.round(tris), materials:mats.size, geometries:geos.size, objects:__bh.ctx.objects.size};})()`)));
// time a bare renderer.render() 30 times, with nothing else in the loop
console.log("bare render ms:", JSON.stringify(await evalJson(tab.sid, `(()=>{const v=__bh.view;const t0=performance.now();for(let i=0;i<30;i++) v.renderer.render(v.scene, v.camera);const t1=performance.now();return {per:(t1-t0)/30, dpr:v.renderer.getPixelRatio(), size:[v.renderer.domElement.width, v.renderer.domElement.height]};})()`)));
console.log("bare render no-shadow ms:", JSON.stringify(await evalJson(tab.sid, `(()=>{const v=__bh.view;v.renderer.shadowMap.enabled=false;v.scene.traverse(n=>{if(n.isDirectionalLight)n.castShadow=false});const t0=performance.now();for(let i=0;i<30;i++) v.renderer.render(v.scene, v.camera);const t1=performance.now();return {per:(t1-t0)/30};})()`)));
console.log("bare render dpr1 ms:", JSON.stringify(await evalJson(tab.sid, `(()=>{const v=__bh.view;v.renderer.setPixelRatio(1);v.syncSize(true);const t0=performance.now();for(let i=0;i<30;i++) v.renderer.render(v.scene, v.camera);const t1=performance.now();return {per:(t1-t0)/30, size:[v.renderer.domElement.width, v.renderer.domElement.height]};})()`)));
await send("Target.closeTarget", { targetId: tab.targetId });
process.exit(0);