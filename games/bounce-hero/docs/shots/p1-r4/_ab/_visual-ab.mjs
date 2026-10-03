#!/usr/bin/env node
// P11-R1 §1 visual regression for the static-scenery merge: the merged scene must be pixel-identical to the
// unmerged one. Same tab, loaded twice — once with ?nomerge=1 (the old 2 260-mesh scenery) and once without —
// with every dynamic object hidden so the frame contains the static scenery and nothing else. Both frames are
// pulled out of the page as raw RGBA (gl.readPixels) and compared byte by byte in Node.
//
// Usage: node docs/shots/p11-r1/_visual-ab.mjs
import { resolve } from "node:path";
import {
  OUT, URL_, ensureChrome, connect, openGameTab, evalJs, evalJson, waitForExpr, ensureBh,
  sleep, shot, saveJson, appendJsonl, send, dropStaleTabs,
} from "./_lib.mjs";

const FREEZE = `
(function(){
  // hide everything the game spawns: only the static scenery (board / barrier / pillars + P7 outlines) is left
  for (const o of __bh.ctx.objects.values()) o.visible = false;
  __bh.ctx.squashes.clear(); __bh.ctx.flashes.clear(); __bh.ctx.highlights.clear(); __bh.ctx.bursts.length = 0;
  __bh.ctx.shakes.length = 0; __bh.ctx.screenFlash = null; __bh.ctx.slowUntil = 0; __bh.ctx.hitUntil = 0;
  return true;
})();`;

const FRAME_BYTES = `
(function(){
  const r = __bh.view.renderer, gl = r.getContext(), cv = r.domElement;
  r.render(__bh.view.scene, __bh.view.camera);          // draw straight into the default framebuffer
  const b = new Uint8Array(cv.width * cv.height * 4);
  gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, b);
  let s = ""; const CH = 32768;
  for (let i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + CH)));
  return btoa(s);
})()`;

async function prep(sid) {
  await ensureBh(sid);
  // per-object merge check FIRST, while the characters are still on screen: compare every rendered object's
  // own triangle count and world bounding box between the two builds. (Monster spawns are random, so a
  // frame-level diff of a live scene is impossible — this is the equivalent, exact invariant.)
  const objs = await evalJson(sid, `(() => {
    const THREEBox = { min: null };
    const rows = [];
    for (const [id, v] of __bh.view.views) {
      v.group.updateWorldMatrix(true, true);
      let tris = 0, meshes = 0;
      const box = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
      v.group.traverse(n => {
        if (!n.isMesh || !n.geometry?.attributes?.position) return;
        meshes++;
        const g = n.geometry;
        tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
        if (!g.boundingBox) g.computeBoundingBox();
        const b = g.boundingBox;
        box.x0 = Math.min(box.x0, b.min.x); box.y0 = Math.min(box.y0, b.min.y); box.z0 = Math.min(box.z0, b.min.z);
        box.x1 = Math.max(box.x1, b.max.x); box.y1 = Math.max(box.y1, b.max.y); box.z1 = Math.max(box.z1, b.max.z);
      });
      rows.push({ id, tris, meshes, box: Object.values(box).map((x) => Math.round(x * 1000) / 1000) });
    }
    rows.sort((a, b) => a.id.localeCompare(b.id));
    return { count: rows.length, rows: rows.slice(0, 40) };
  })()`);
  await evalJs(sid, FREEZE);
  await sleep(400);
  const r = await evalJson(sid, `(() => {
    const v = __bh.view; let meshes = 0, hulls = 0;
    v.scene.traverse(n => { if (n.isMesh) { meshes++; if (n.userData.hull) hulls++; } });
    v.renderer.render(v.scene, v.camera);
    return { meshes, hulls, calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
      geos: v.renderer.info.memory.geometries, phase: __bh.state().phase, mergeInfo: v.mergeInfo };
  })()`);
  r.objects = objs;
  return r;
}

async function main() {
  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const vp = { w: 390, h: 844, dsf: 2, mobile: true };
  const tab = await openGameTab(URL_ + "?nomerge=1", vp);
  console.log(`[visual-ab] browser=${chrome}`);
  const m = { t: new Date().toISOString(), viewport: `${vp.w}x${vp.h}@${vp.dsf}`, unmerged: null, merged: null };
  try {
    // one tab, two loads: a second heavy WebGL tab in the background makes Runtime.evaluate time out
    // (its rAF is paused, and the foreground tab saturates the renderer process).
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    m.unmerged = await prep(tab.sid);
    const unmergedB64 = await evalJson(tab.sid, FRAME_BYTES);
    m.shots = [await shot(tab.sid, resolve(OUT, "visual-ab-unmerged.png"), vp.w * vp.dsf, vp.h * vp.dsf)];

    await send("Page.navigate", { url: URL_ }, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    m.merged = await prep(tab.sid);
    const mergedB64 = await evalJson(tab.sid, FRAME_BYTES);
    m.shots.push(await shot(tab.sid, resolve(OUT, "visual-ab-merged.png"), vp.w * vp.dsf, vp.h * vp.dsf));

    const ref = Buffer.from(unmergedB64, "base64"), cur = Buffer.from(mergedB64, "base64");
    const sameLen = ref.length === cur.length;
    let diff = 0, maxDelta = 0, first = -1;
    if (sameLen) for (let i = 0; i < ref.length; i++) { const d = Math.abs(ref[i] - cur[i]); if (d) { diff++; if (d > maxDelta) maxDelta = d; if (first < 0) first = i; } }
    else diff = -1;
    m.compare = { bytes: ref.length, sameLength: sameLen, differingChannels: diff,
      differingPct: diff >= 0 ? +(100 * diff / ref.length).toFixed(4) : null, maxChannelDelta: maxDelta, firstDiffByte: first };
    // per-object invariants (only meaningful for objects present in both runs)
    const byId = new Map((m.merged.objects?.rows || []).map((r) => [r.id, r]));
    const cmp = [];
    for (const r of m.unmerged.objects?.rows || []) {
      const o = byId.get(r.id);
      if (!o) continue;
      cmp.push({ id: r.id, trisSame: r.tris === o.tris, meshesU: r.meshes, meshesM: o.meshes,
        boxSame: JSON.stringify(r.box) === JSON.stringify(o.box), trisU: r.tris, trisM: o.tris });
    }
    m.objectInvariants = { compared: cmp.length,
      trisMismatch: cmp.filter((c) => !c.trisSame).length,
      boxMismatch: cmp.filter((c) => !c.boxSame).length,
      meshesBefore: cmp.reduce((a, c) => a + c.meshesU, 0), meshesAfter: cmp.reduce((a, c) => a + c.meshesM, 0),
      sample: cmp.slice(0, 4) };
    console.log(`[visual-ab] objects compared=${m.objectInvariants.compared} trisMismatch=${m.objectInvariants.trisMismatch} boxMismatch=${m.objectInvariants.boxMismatch} meshes ${m.objectInvariants.meshesBefore}->${m.objectInvariants.meshesAfter}`);
    console.log(`[visual-ab] unmerged=${JSON.stringify(m.unmerged)}`);
    console.log(`[visual-ab] merged  =${JSON.stringify(m.merged)}`);
    console.log(`[visual-ab] pixels: bytes=${ref.length} differingChannels=${diff} (${m.compare.differingPct}%) maxDelta=${maxDelta} identical=${diff === 0}`);
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
  } finally {
    const f = saveJson("visual-ab.json", m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "visual-ab" });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[visual-ab] -> ${f}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[visual-ab] fatal:", e); process.exit(1); });