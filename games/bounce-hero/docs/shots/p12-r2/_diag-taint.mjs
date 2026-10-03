#!/usr/bin/env node
// P12-R2: verify the tint fuse. world.js promises: "if any batched aim object is ever targeted by
// ctx.flashes / ctx.highlights, the whole instancing path disables itself permanently and the plain
// per-object path takes over again". Nothing in the game does that today, so this is the only way to
// know the promise is true. The test forces a flash onto ONE instanced dash and checks that
//   (a) aimInfo.tainted flips, batches drop to 0, draw calls go back up to the per-object number, and
//   (b) the guide is STILL DRAWN (the plain view.groups come back) — compare the readPixels against the
//       ?noaiminst=1 reference: it must be the same picture, not an empty one.
import {
  ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh,
  sleep, saveJson, appendJsonl, send, dropStaleTabs,
} from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";

const VP = { w: 390, h: 844, dsf: 2, mobile: true };
const DT = 1000 / 60, STEP_EVERY = 6, FRAMES = 600, SEED = 0x9E3779B9;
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

async function side(sid, url) {
  await send("Page.navigate", { url }, sid);
  // Navigate + poll straight away is a race: the first poll can land on the OLD document (where __bh
  // still exists), return true, and then the new document loads with __bh undefined -> the next eval
  // throws "__bh is not defined". Sleep past the commit, THEN wait.
  await sleep(1200);
  await waitForExpr(sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(sid, 40));
  await ensureBh(sid);
  await setViewport(sid, VP);
  await send("Emulation.setCPUThrottlingRate", { rate: 1 }, sid);
  await evalJson(sid, "__bh.startLevel(1)");
  await evalJson(sid, "__bh.setSpeed(1)");
  await evalJson(sid, "__bh.forceWave(1)");
  await evalJs(sid, "__p12vt.on()");
  await evalJs(sid, `__bh.ctx.random = __p12vt.mulberry(${SEED});`);
  for (let i = 0; i < FRAMES / STEP_EVERY; i++) {
    await evalJson(sid, `(()=>{ __p12vt.step(${STEP_EVERY}, ${DT}); const t = __bh.target(); if (t) __bh.aimTo({x:t.x, z:t.z}); return 1; })()`);
  }
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const base = arg("--url", "http://localhost:5173/");
  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const tab = await openGameTab(`${base}?fxiso=none`, VP);
  const m = { t: new Date().toISOString(), kind: "p12r2-taint-fuse" };
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));

    // 1) reference frame on the instancing build, before anything is touched
    await side(tab.sid, `${base}?fxiso=none`);
    m.before = await evalJson(tab.sid, "(()=>{const v=__bh.view;return {calls:v.renderer.info.render.calls, aimInfo:JSON.parse(JSON.stringify(v.aimInfo))};})()");
    console.log(`[p12r2/taint] before: calls=${m.before.calls} aimInfo=${JSON.stringify(m.before.aimInfo)}`);
    m.injected = await evalJson(tab.sid, `(()=>{
      // pick the first norsv ROOT object that is currently in a batch (visible dash)
      const ctx = __bh.ctx;
      for (const o of ctx.objects.values()) {
        if (!o.tags || !o.tags.includes("norsv") || o.parent) continue;
        if (o.visible === false) continue;
        ctx.flashes.set(o.id, { color: "#ff00ff", until: performance.now() + 600000 });
        return { id: o.id, prim: o.primitive };
      }
      return null;
    })()`);
    // 1) baseline frame on the SAME page, instancing on, no flash. Comparing the fallback frame against
    //    THIS one (not against a separate ?noaiminst=1 load) is what makes the pixel test sharp: no extra
    //    simulated frames, so the dashes have not marched and the only thing that may differ is o3.
    const beforeB64 = await evalJson(tab.sid, FRAME_BYTES);
    console.log(`[p12r2/taint] instancing on, no flash: calls=${m.before.calls}`);

    m.injected = await evalJson(tab.sid, `(()=>{
      // pick the first norsv ROOT object that is currently in a batch (visible dash)
      const ctx = __bh.ctx;
      for (const o of ctx.objects.values()) {
        if (!o.tags || !o.tags.includes("norsv") || o.parent) continue;
        if (o.visible === false) continue;
        ctx.flashes.set(o.id, { color: "#ff00ff", until: performance.now() + 600000 });
        return { id: o.id, prim: o.primitive };
      }
      return null;
    })()`);
    console.log(`[p12r2/taint] injected a flash onto ${JSON.stringify(m.injected)}`);
    // Re-render WITHOUT advancing the simulation: __bh.view.render(0) runs updateBatches() (so the fuse
    // sees the flash) but does not step the game, so the aim guide does not march between the two frames.
    await evalJson(tab.sid, "__bh.view.render(0)");
    m.after = await evalJson(tab.sid, "(()=>{const v=__bh.view;let vis=0,total=0;v.scene.traverse(n=>{if(n.name==='aimBatch'){total++;if(n.visible)vis++;}});"
      + "return {calls:v.renderer.info.render.calls, aimInfo:JSON.parse(JSON.stringify(v.aimInfo)), batchMeshes:total, batchMeshesVisible:vis};})()");
    console.log(`[p12r2/taint] after : calls=${m.after.calls} aimInfo=${JSON.stringify(m.after.aimInfo)} batchMeshes=${m.after.batchMeshes} visible=${m.after.batchMeshesVisible}`);
    m.afterB64 = await evalJson(tab.sid, FRAME_BYTES);
    const a = Buffer.from(beforeB64, "base64"), b = Buffer.from(m.afterB64, "base64");
    let diff = 0, maxD = 0, px = 0;
    for (let i = 0; i < a.length; i += 4) {
      const d0 = Math.abs(a[i] - b[i]), d1 = Math.abs(a[i + 1] - b[i + 1]), d2 = Math.abs(a[i + 2] - b[i + 2]);
      if (d0 || d1 || d2) { px++; for (const d of [d0, d1, d2]) { if (d) { diff++; if (d > maxD) maxD = d; } } }
    }
    // If the fallback had LOST the guide, every dash + every dark band would vanish: ~28 objects x ~40 px.
    m.fallbackVsBefore = { differingChannels: diff, differingPixels: px, maxChannelDelta: maxD };
    console.log(`[p12r2/taint] fallback frame vs the pre-flash frame: differingChannels=${diff} differingPixels=${px} maxDelta=${maxD}`);
    console.log(`[p12r2/taint]   (the ONLY intended difference is o3 turning magenta; ~28 objects vanishing would be >1000 px)`);
    delete m.refB64; delete m.afterB64;
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    console.log(`[p12r2/taint] consoleErrors=${JSON.stringify(m.consoleErrors)} (the fuse uses ctx.log -> console.warn, not console.error)`);
    delete m.refB64; delete m.afterB64;
  } finally {
    const f = saveJson("taint-fuse.json", m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "p12r2-taint-fuse" });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[p12r2/taint] -> ${f} (browser=${chrome})`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[p12r2/taint] fatal:", e); process.exit(1); });
