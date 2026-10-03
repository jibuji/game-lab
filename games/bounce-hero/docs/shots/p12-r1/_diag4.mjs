#!/usr/bin/env node
// P12-R1: which CATEGORY carries the 0.0256% residual? Isolate one category at a time and read the exact
// pixels that differ, on both sides. Reports, per category, the A/B colour at each differing pixel.
import { ensureChrome, connect, openGameTab, setViewport, evalJson, evalJs, waitForExpr, ensureBh, send, dropStaleTabs } from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";
const VP = { w: 390, h: 844, dsf: 2, mobile: true };
const DT = 1000 / 60, STEP_EVERY = 6, FRAMES = 600, SEED = 0x9E3779B9;
// visual-ab reports diff coordinates in RAW readPixels BUFFER indices (row 0 = BOTTOM). Convert to the
// top-down device pixel that Page/inspect tooling expects. Buffer row 188 -> top-down 1266-1-188 = 1077.
// (Feeding the buffer index straight in as a top-down y reads a different pixel and hides the residual.)
const PTS = [[183, 1077], [340, 265], [410, 245]];

const ISOLATE = `
(function(){
  const v = __bh.view, r = v.renderer, gl = r.getContext(), cv = r.domElement;
  const PTS = ${JSON.stringify(PTS)};
  const pts = PTS.map(([x, y]) => ({ x, y, row: cv.height - 1 - y }));   // readPixels is bottom-up
  function readAll() {
    const b = new Uint8Array(4);
    return pts.map(p => { gl.readPixels(p.x, p.row, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return [b[0], b[1], b[2]]; });
  }
  const byCat = __p12.collect_();
  const all = []; for (const ns of byCat.values()) for (const n of ns) all.push(n);
  const prev = all.map(n => n.visible);
  const out = { full: readAll0(), cats: {}, mats: {} };
  function readAll0(){ r.render(v.scene, v.camera); return readAll(); }
  out.full = readAll0();
  for (const [c, ns] of byCat) {
    for (const n of all) n.visible = false;
    for (const n of ns) n.visible = true;
    r.render(v.scene, v.camera);
    out.cats[c] = { nodes: ns.length, px: readAll() };
    if (c === "scenery") out.mats[c] = ns.map((n, i) => ({ i, col: n.material.color.getHexString(),
      vc: !!n.material.vertexColors, flat: !!n.material.flatShading, side: n.material.side,
      emi: n.material.emissive ? n.material.emissive.getHexString() : "-", ei: n.material.emissiveIntensity,
      rough: n.material.roughness, tris: n.geometry.attributes.position.count / 3,
      attrs: Object.keys(n.geometry.attributes).sort().join(","), hull: !!(n.userData && n.userData.hull) }));
  }
  for (let i = 0; i < all.length; i++) all[i].visible = prev[i];
  r.render(v.scene, v.camera);
  return out;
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
  return await evalJson(sid, ISOLATE);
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
    console.log("full A:", JSON.stringify(A.full), " full B:", JSON.stringify(B.full));
    for (const c of Object.keys(A.cats)) {
      const a = A.cats[c], b = B.cats[c];
      if (!b) continue;
      const diff = a.px.some((p, i) => p.join() !== b.px[i].join());
      console.log(`${diff ? "** DIFF **" : "           "} ${c}  nodesA=${a.nodes} nodesB=${b.nodes}  A=${JSON.stringify(a.px)}  B=${JSON.stringify(b.px)}`);
    }
    if (A.mats.scenery) console.log("A scenery materials:", JSON.stringify(A.mats.scenery));
    if (B.mats.scenery) console.log("B scenery materials:", JSON.stringify(B.mats.scenery));
  } finally { await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {}); }
  process.exit(0);
}
main().catch((e) => { console.error("fatal", e); process.exit(1); });
