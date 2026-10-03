#!/usr/bin/env node
// P12-R1: is the 0.0256% residual a DRAW-ORDER depth tie? Render the frame, then render it again with the
// scenery meshes submitted in REVERSE order (three.js sorts opaque by material.id, so reversing the order of
// the meshes in the group changes which one wins a depth tie). If reversing side A's order reproduces side
// B's pixel values, the pixels are a tie-break artifact, not a colour/geometry difference.
import { ensureChrome, connect, openGameTab, setViewport, evalJson, evalJs, waitForExpr, ensureBh, send, dropStaleTabs } from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";
const VP = { w: 390, h: 844, dsf: 2, mobile: true };
const DT = 1000 / 60, STEP_EVERY = 6, FRAMES = 600, SEED = 0x9E3779B9;
// top-down device pixels (visual-ab reports raw buffer rows; row 0 = bottom)
const PTS = [[183, 1077], [190, 1077], [340, 265], [410, 245], [250, 1000]];

const READ = `
(function(){
  const v = __bh.view, r = v.renderer, gl = r.getContext(), cv = r.domElement;
  const PTS = ${JSON.stringify(PTS)};
  const pts = PTS.map(([x, y]) => ({ x, y, row: cv.height - 1 - y }));
  const b = new Uint8Array(4);
  const read = () => pts.map(p => { gl.readPixels(p.x, p.row, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return [b[0], b[1], b[2]]; });
  // find the scenery group: the Group child of scene that is not the parent of any view.group
  const dynParents = new Set(); for (const g of v.views.values()) if (g.group.parent) dynParents.add(g.group.parent);
  let scenery = null;
  for (const c of v.scene.children) { if (!c.isGroup || dynParents.has(c)) continue; let m = 0; c.traverse(n => { if (n.isMesh) m++; }); if (m > 0) scenery = c; }
  const kids = scenery ? scenery.children.filter(n => n.isMesh) : [];
  const orig = kids.slice();
  r.render(v.scene, v.camera); const forward = read();
  scenery.children.length = 0; for (const k of orig.slice().reverse()) scenery.add(k);
  r.render(v.scene, v.camera); const reversed = read();
  // also: bump every scenery material id so the opaque sort key changes
  for (const k of orig) k.material.id += 100000;
  r.render(v.scene, v.camera); const bumped = read();
  scenery.children.length = 0; for (const k of orig) scenery.add(k);
  r.render(v.scene, v.camera);
  return { sceneryMeshes: orig.length, forward, reversed, bumped };
})()`;

async function run(sid, url) {
  await send("Page.navigate", { url }, sid);
  await waitForExpr(sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(sid, 40));
  await setViewport(sid, VP);
  await evalJson(sid, "__bh.startLevel(1)");
  await evalJson(sid, "__bh.setSpeed(1)");
  await evalJson(sid, "__bh.forceWave(1)");
  await evalJs(sid, "__p12vt.on()");
  await evalJs(sid, `__bh.ctx.random = __p12vt.mulberry(${SEED});`);
  for (let i = 0; i < FRAMES / STEP_EVERY; i++) {
    await evalJson(sid, `(()=>{ __p12vt.step(${STEP_EVERY}, ${DT}); const t = __bh.target(); if (t) __bh.aimTo({x:t.x, z:t.z}); return 1; })()`);
  }
  await evalJs(sid, "__bh.view.scene.traverse(n => { if (n.material && !Array.isArray(n.material)) n.material.needsUpdate = true; })");
  return await evalJson(sid, READ);
}

async function main() {
  const base = process.argv[2] || "http://localhost:5173/";
  await ensureChrome(); await connect(); await dropStaleTabs();
  const tab = await openGameTab(base + "?fxiso=none&novcmerge=1", VP);
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    const A = await run(tab.sid, base + "?fxiso=none&novcmerge=1");
    const B = await run(tab.sid, base + "?fxiso=none");
    console.log("A(P11 merge)  sceneryMeshes=" + A.sceneryMeshes);
    console.log("  forward  ", JSON.stringify(A.forward));
    console.log("  reversed ", JSON.stringify(A.reversed));
    console.log("  bumpedId ", JSON.stringify(A.bumped));
    console.log("B(P12 colour) sceneryMeshes=" + B.sceneryMeshes);
    console.log("  forward  ", JSON.stringify(B.forward));
    console.log("  reversed ", JSON.stringify(B.reversed));
    console.log("  bumpedId ", JSON.stringify(B.bumped));
  } finally { await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {}); }
  process.exit(0);
}
main().catch((e) => { console.error("fatal", e); process.exit(1); });
