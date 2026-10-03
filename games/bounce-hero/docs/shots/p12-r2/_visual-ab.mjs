#!/usr/bin/env node
// P12-R1 visual regression guardrail. SAME MEASUREMENT as docs/shots/p11-r1/_visual-ab.mjs (raw RGBA out of
// gl.readPixels, byte-compared in Node) — copied rather than reused so P11's own artifacts are not overwritten.
// Two modes, because two different things can break:
//
//   --mode nomerge   A = ?nomerge=1        B = default            (P11's口径: does the whole bake still
//                     look like the un-baked scenery?)   with every ctx object hidden, exactly P11's FREEZE.
//   --mode novc      A = ?novcmerge=1      B = default            (P12's口径: does the VERTEX-COLOUR merge
//                     look identical to the P11 merge?)
//
// `novc` mode does NOT hide the monsters: the pinned scene is made deterministic by the virtual clock
// (__p12vt) + a seeded ctx.random, so both sides render the SAME frame including monsters, labels, balls and
// the aim guide. That is the point — the scenery-only test would not cover the per-monster merge at all.
// Both sides carry ?fxiso=none so the frame contains no particles: fx.js draws them with the *global*
// Math.random (deliberately not seeded, see _probe-core.mjs), so two page loads would otherwise differ for
// reasons that have nothing to do with the bake. fx's own path is untouched by P12.
//
// Usage: node _visual-ab.mjs --mode novc [--url http://localhost:5173/]
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import {
  OUT, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh,
  sleep, shot, saveJson, appendJsonl, send, dropStaleTabs,
} from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";

const VP = { w: 390, h: 844, dsf: 2, mobile: true };   // P11's viewport, so the numbers are comparable
const DT = 1000 / 60, STEP_EVERY = 6, FRAMES = 600, SEED = 0x9E3779B9;
const FREEZE = `
  (function(){
    for (const o of __bh.ctx.objects.values()) o.visible = false;
    __bh.ctx.squashes.clear(); __bh.ctx.flashes.clear(); __bh.ctx.highlights.clear(); __bh.ctx.bursts.length = 0;
    __bh.ctx.shakes.length = 0; __bh.ctx.screenFlash = null; __bh.ctx.slowUntil = 0; __bh.ctx.hitUntil = 0;
    return true;
  })();`;
const FRAME_BYTES = `
  (function(){
    const r = __bh.view.renderer, gl = r.getContext(), cv = r.domElement;
    __bh.view.scene.traverse(n => { if (n.material && !Array.isArray(n.material)) n.material.needsUpdate = true; });
    r.render(__bh.view.scene, __bh.view.camera);
    const b = new Uint8Array(cv.width * cv.height * 4);
    gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, b);
    let s = ""; const CH = 32768;
    for (let i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + CH)));
    return btoa(s);
  })()`;
const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);
/** "tx_ty" tile key -> a CSS-pixel clip rect around it.
 *  Two coordinate traps, both hit while writing this file:
 *   1. the diff loop walks the raw readPixels BUFFER, whose row 0 is the BOTTOM, while
 *      Page.captureScreenshot's clip is top-down  -> flip y;
 *   2. Page.captureScreenshot's clip is in CSS pixels, not backing-store pixels. The renderer runs at
 *      min(devicePixelRatio, 1.5) on a coarse pointer, so the canvas is 585x1266 for a 390x844 viewport
 *      => divide by the ratio, or the clip lands off-screen and comes back a flat colour. */
const rectOf = (k, W, H, ratio) => {
  const [tx, ty] = k.split("_").map(Number);
  const pad = 14;
  const x = Math.max(0, (tx * 24 - pad) / ratio);
  const yTop = Math.max(0, (H - 1 - ty * 24 - pad) / ratio);
  return { x: Math.round(x), y: Math.round(yTop), width: Math.round(Math.min(W - x, 24 + 2 * pad) / ratio),
    height: Math.round(Math.min(H - yTop, 24 + 2 * pad) / ratio), scale: 8 };
};

async function side(sid, url, mode) {
  await send("Page.navigate", { url }, sid);
  await waitForExpr(sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(sid, 40));
  await setViewport(sid, VP);
  await send("Emulation.setCPUThrottlingRate", { rate: 1 }, sid);
  if (mode !== "nomerge") {
    await evalJson(sid, "__bh.startLevel(1)");
    await evalJson(sid, "__bh.setSpeed(1)");
    await evalJson(sid, "__bh.forceWave(1)");
    await evalJs(sid, "__p12vt.on()");
    await evalJs(sid, `__bh.ctx.random = __p12vt.mulberry(${SEED});`);
    // pinned scene: N virtual frames, one aim action per 6 frames, no firing (aim guide stays up)
    for (let i = 0; i < FRAMES / STEP_EVERY; i++) {
      await evalJson(sid, `(()=>{ __p12vt.step(${STEP_EVERY}, ${DT});
        const t = __bh.target(); if (t) __bh.aimTo({x:t.x, z:t.z}); return 1; })()`);
    }
  } else {
    await evalJs(sid, FREEZE);
    await sleep(400);
  }
  const meta = await evalJson(sid, `(()=>{ const v = __bh.view; let meshes = 0, hulls = 0;
    v.scene.traverse(n => { if (n.isMesh) { meshes++; if (n.userData.hull) hulls++; } });
    const fp = __p12.fingerprint();
    return { meshes, hulls, calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
      cv: [v.renderer.domElement.width, v.renderer.domElement.height], mergeInfo: v.mergeInfo,
      aimInfo: v.aimInfo || null, aimMeshes: (() => { let n = 0; v.scene.traverse(x => { if (x.name === "aimBatch") n++; }); return n; })(),
      objects: __bh.ctx.objects.size, phase: __bh.state().phase, monsters: __bh.state().monsterCount,
      fpObj: fp.objects, fpRenderLines: fp.render.split("\\n").length }; })()`);
  // --noshadow: isolate whether the residual comes from the VSM shadow pass (needs a material recompile)
  if (process.argv.includes("--noshadow")) await evalJs(sid, "__bh.view.renderer.shadowMap.enabled = false");
  // --noflat: every scenery/monster material is flatShading:true, and three.js derives the normal from
  // dFdx(vViewPosition) in that case. A sub-pixel-tall sliver's derivative depends on which 2x2 quad lanes
  // are covered by the same primitive, which is exactly the kind of thing that moves when draw boundaries
  // move. Turning flat shading off on BOTH sides tells us whether the residual lives there.
  if (process.argv.includes("--noflat")) await evalJs(sid, `__bh.view.scene.traverse(n => {
    if (!n.isMesh || !n.material || Array.isArray(n.material)) return;
    if (n.material.flatShading) { n.material.flatShading = false; n.material.needsUpdate = true; } })`);
  // --nohl: ctx.highlights drives world.js tint() with `0.6 + Math.sin(performance.now()/160)*0.45` for
  // style:"pulse" (the mystery / super / boss monsters). performance.now() is the virtual clock, but its
  // ORIGIN is the real page-load time, so that sine is NOT reproducible across runs. Clearing the highlights
  // pins the emissive and tells us whether the residual is only the pulse phase.
  if (process.argv.includes("--nohl")) await evalJs(sid, "__bh.ctx.highlights.clear(); __bh.view.render(0);");
  const b64 = await evalJson(sid, FRAME_BYTES);
  return { meta, b64 };
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const mode = arg("--mode", "novc");
  const base = arg("--url", "http://localhost:5173/");
  const q = (extra) => `${base}${base.includes("?") ? "&" : "?"}fxiso=none${extra}`;
  // novc    : A = P11's merge, B = P11's merge + P12's colour bake   (isolates P12)
  // p11only : A = no merge at all, B = P11's merge                  (isolates P11, same pinned scene)
  // nomerge : A = no merge at all, B = the full default              (P11's own guardrail口径, static-only)
  // aiminst : A = ?noaiminst=1, B = default                          (P12-R2's own口径: the aim guide's
  //            InstancedMesh path vs the per-object path, same pinned AIM frame — the frame where the
  //            guide is actually on screen, which is the only one that can see it)
  const urlA = mode === "nomerge" ? q("&nomerge=1") : mode === "p11only" ? q("&nomerge=1&novcmerge=1")
    : mode === "aiminst" ? q("&noaiminst=1") : q("&novcmerge=1");
  const urlB = mode === "p11only" ? q("&novcmerge=1") : q("");

  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const tab = await openGameTab(urlA, VP);
  const m = { t: new Date().toISOString(), kind: "p12-visual-ab", mode, viewport: `${VP.w}x${VP.h}@${VP.dsf}`,
    sideA: urlA, sideB: urlB, dt: DT, frames: FRAMES, seed: SEED };
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));

    m.A = await side(tab.sid, urlA, mode);
    m.shots = [await shot(tab.sid, resolve(OUT, `visual-ab-${mode}-A.png`), VP.w * VP.dsf, VP.h * VP.dsf)];
    m.B = await side(tab.sid, urlB, mode);
    m.shots.push(await shot(tab.sid, resolve(OUT, `visual-ab-${mode}-B.png`), VP.w * VP.dsf, VP.h * VP.dsf));

    const ref = Buffer.from(m.A.b64, "base64"), cur = Buffer.from(m.B.b64, "base64");
    const sameLen = ref.length === cur.length;
    let diff = 0, maxDelta = 0, first = -1;
    if (sameLen) for (let i = 0; i < ref.length; i++) { const d = Math.abs(ref[i] - cur[i]); if (d) { diff++; if (d > maxDelta) maxDelta = d; if (first < 0) first = i; } }
    else diff = -1;
    // Where do the differing channels live? Cluster them into 24px tiles so "189 scattered pixels" can be
    // told apart from "one 60x40 block of geometry moved".
    const W = m.A.meta.cv[0], H = m.A.meta.cv[1];
    const RATIO = W / VP.w;   // canvas backing store / CSS viewport
    const tiles = new Map();
    let px = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    const samples = [];
    if (sameLen) {
      for (let p = 0; p < W * H; p++) {
        const o = p * 4;
        const d0 = Math.abs(ref[o] - cur[o]), d1 = Math.abs(ref[o + 1] - cur[o + 1]), d2 = Math.abs(ref[o + 2] - cur[o + 2]);
        if (!(d0 || d1 || d2)) continue;
        px++;
        const x = p % W, y = (p / W) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        const tk = ((x / 24) | 0) + "_" + ((y / 24) | 0);
        tiles.set(tk, (tiles.get(tk) || 0) + 1);
        if (samples.length < 4000) samples.push([x, y, d0, d1, d2, ref[o], ref[o + 1], ref[o + 2], cur[o], cur[o + 1], cur[o + 2]]);
      }
    }
    const top = [...tiles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([k, n]) => ({ tile: k, pixels: n, clip: rectOf(k, W, H, RATIO) }));
    m.diffMap = { pixels: px, totalPixels: W * H, pctOfPixels: +(100 * px / (W * H)).toFixed(4),
      bbox: px ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null, topTiles: top, sampleRows: samples.slice(0, 12) };
    if (top.length) {
      const c = rectOf(top[0].tile, W, H, RATIO);
      m.cropRect = c;
      // re-visit each side: the tab currently shows B, so a crop taken now would be B twice.
      await side(tab.sid, urlA, mode);
      m.cropShots = [await shot(tab.sid, resolve(OUT, `visual-ab-${mode}-cropA.png`), 0, 0, c)];
      await side(tab.sid, urlB, mode);
      m.cropShots.push(await shot(tab.sid, resolve(OUT, `visual-ab-${mode}-cropB.png`), 0, 0, c));
    }
    delete m.A.b64; delete m.B.b64;
    m.sceneIdentical = m.A.meta.fpObj === m.B.meta.fpObj;   // game state; fpRender lists LEAVES, and the point of
                                                          // the bake is that there are fewer of them, so it differs by design
    m.compare = { bytes: ref.length, sameLength: sameLen, differingChannels: diff,
      differingPct: diff >= 0 ? +(100 * diff / ref.length).toFixed(4) : null, maxChannelDelta: maxDelta,
      firstDiffByte: first, identical: diff === 0 };
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    console.log(`[p12/visual-ab] mode=${mode} gameStateIdentical=${m.sceneIdentical} fpObjA=${sha(m.A.meta.fpObj)} fpObjB=${sha(m.B.meta.fpObj)}`);
    console.log(`[p12/visual-ab] A: calls=${m.A.meta.calls} tris=${m.A.meta.tris} meshes=${m.A.meta.meshes} mergeInfo=${JSON.stringify(m.A.meta.mergeInfo)}`);
    console.log(`[p12/visual-ab] B: calls=${m.B.meta.calls} tris=${m.B.meta.tris} meshes=${m.B.meta.meshes} mergeInfo=${JSON.stringify(m.B.meta.mergeInfo)}`);
    console.log(`[p12/visual-ab] pixels bytes=${ref.length} differingChannels=${diff} (${m.compare.differingPct}%) maxDelta=${maxDelta} identical=${diff === 0}`);
    console.log(`[p12/visual-ab] differing PIXELS=${m.diffMap.pixels}/${m.diffMap.totalPixels} (${m.diffMap.pctOfPixels}%) bbox=${JSON.stringify(m.diffMap.bbox)} topTiles=${JSON.stringify(m.diffMap.topTiles.slice(0, 4))}`);
    console.log(`[p12/visual-ab] sampleRows=${JSON.stringify(m.diffMap.sampleRows)}`);
    console.log(`[p12/visual-ab] consoleErrors=${JSON.stringify(m.consoleErrors)}`);
  } finally {
    const f = saveJson(`visual-ab-${mode}.json`, m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "p12-visual-ab", mode });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[p12/visual-ab] -> ${f}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[p12/visual-ab] fatal:", e); process.exit(1); });
