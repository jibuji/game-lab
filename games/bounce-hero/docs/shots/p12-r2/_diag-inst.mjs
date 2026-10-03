#!/usr/bin/env node
// P12-R2 diag #2: the aim-instancing A/B is NOT byte-identical (4700 px, maxDelta 250). Find out WHY.
// Three facts, all on the SAME pinned frame, on both URLs:
//   1. the batch structure actually built (families, parts, capacities, live counts);
//   2. every aim ctx object projected to screen pixels, so "moved" can be told from "missing";
//   3. the raw RGBA, plus, for every differing pixel, both colours AND which aim objects cover it.
import {
  OUT, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh,
  sleep, saveJson, appendJsonl, send, dropStaleTabs,
} from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";

const VP = { w: 390, h: 844, dsf: 2, mobile: true };
const DT = 1000 / 60, STEP_EVERY = 6, FRAMES = 600, SEED = 0x9E3779B9;

const SNAP = String.raw`
(function(){
  const v = __bh.view, ctx = __bh.ctx, r = v.renderer, gl = r.getContext(), cv = r.domElement;
  // ---- 1. batch structure
  const batches = [];
  v.scene.traverse(n => { if (n.name !== "aimBatch") return;
    batches.push({ matId: n.material.id, type: n.material.type, transparent: !!n.material.transparent,
      color: n.material.color ? n.material.color.getHexString() : "-", opacity: n.material.opacity,
      count: n.count, cap: n.instanceMatrix.count, visible: n.visible, verts: n.geometry.attributes.position.count,
      indexed: !!n.geometry.index, renderOrder: n.renderOrder, cast: n.castShadow, recv: n.receiveShadow,
      flat: !!n.material.flatShading });
  });
  // ---- 2. aim objects -> screen pixels
  const W = cv.width, H = cv.height;
  const aim = [];
  for (const o of ctx.objects.values()) {
    if (!o.tags || !o.tags.includes("norsv") || o.parent) continue;
    const g = v.views.get(o.id); if (!g) continue;
    // do NOT walk group.visible: for a batched member world.js keeps the plain group but sets it
    // invisible on purpose, so that walk would report "nothing visible" on both sides.
    if (o.visible === false) continue;
    const p = new (v.camera.position.constructor)(o.feetPosition.x, o.feetPosition.y, o.feetPosition.z);
    p.project(v.camera);
    aim.push({ id: o.id, sx: Math.round((p.x * 0.5 + 0.5) * W), sy: Math.round((p.y * 0.5 + 0.5) * H),
      world: [+o.feetPosition.x.toFixed(3), +o.feetPosition.y.toFixed(3), +o.feetPosition.z.toFixed(3)],
      prim: o.primitive.kind + ":" + (o.primitive.width||"") + "x" + (o.primitive.height||"") + "x" + (o.primitive.depth||""),
      col: o.material.color, rot: o.rotation ? +(o.rotation.yaw||0).toFixed(2) : 0, scale: o.scale });
  }
  // ---- 3. raw RGBA
  v.scene.traverse(n => { if (n.material && !Array.isArray(n.material)) n.material.needsUpdate = true; });
  r.render(v.scene, v.camera);
  const b = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b);
  let s = ""; const CH = 32768;
  for (let i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + CH)));
  return { batches, aim, b64: btoa(s), W, H, calls: r.info.render.calls, tris: r.info.render.triangles,
    aimInfo: v.aimInfo || null, cv: [W, H] };
})()`;

async function side(sid, url) {
  await send("Page.navigate", { url }, sid);
  await waitForExpr(sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(sid, 40));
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
  return evalJson(sid, SNAP);
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const base = arg("--url", "http://localhost:5173/");
  // NOTE: the leading "?" matters. `${base}fxiso=none&noaiminst=1` would put "fxiso=none" in the PATH and
  // leave location.search EMPTY, so the switch silently stays off and both sides run the same build —
  // which is exactly what the first run of this file did (it reported 0 differing pixels between two
  // identical builds). Same trap as R1's crop coordinates; write it down so nobody repeats it.
  const urlA = `${base}?fxiso=none&noaiminst=1`;
  // --urlb lets us run the CONTROL: the SAME url on both sides. If the residual survives A-vs-A, it is
  // the pinned-scene harness (a last-ULP difference in R.t -> showAim's `pulse` scale), not the batching.
  const urlB = arg("--urlb", `${base}?fxiso=none`);
  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const tab = await openGameTab(urlA, VP);
  const m = { t: new Date().toISOString(), kind: "p12r2-inst-diag", urlA, urlB, vp: `${VP.w}x${VP.h}@${VP.dsf}` };  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    m.A = await side(tab.sid, urlA);
    m.B = await side(tab.sid, urlB);
    console.log(`[p12r2/inst] A calls=${m.A.calls} tris=${m.A.tris} aimObjects=${m.A.aim.length} batches=${m.A.batches.length}`);
    console.log(`[p12r2/inst] B calls=${m.B.calls} tris=${m.B.tris} aimObjects=${m.B.aim.length} batches=${m.B.batches.length} aimInfo=${JSON.stringify(m.B.aimInfo)}`);
    console.log("--- B: batch structure ---");
    for (const b of m.B.batches) console.log(`   ${JSON.stringify(b)}`);
    // did anything move?
    const key = (o) => `${o.id}|${o.sx}|${o.sy}|${o.rot}|${o.scale}`;
    const ka = m.A.aim.map(key), kb = m.B.aim.map(key);
    const moved = [];
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) moved.push([i, ka[i], kb[i]]);
    m.movedCount = moved.length;
    console.log(`--- object-level: A=${ka.length} B=${kb.length} differing=${moved.length}`);
    for (const [i, a2, b2] of moved.slice(0, 8)) console.log(`   #${i}  A=${a2}  B=${b2}`);
    // raw diff + who covers each differing pixel
    const a = Buffer.from(m.A.b64, "base64"), b = Buffer.from(m.B.b64, "base64");
    const W = m.A.W, H = m.A.H;
    let diff = 0, maxD = 0; const rows = [];
    const near = [];
    for (let p = 0; p < W * H; p++) {
      const o = p * 4;
      const d0 = Math.abs(a[o] - b[o]), d1 = Math.abs(a[o + 1] - b[o + 1]), d2 = Math.abs(a[o + 2] - b[o + 2]);
      if (!(d0 || d1 || d2)) continue;
      diff++;
      maxD = Math.max(maxD, d0, d1, d2);
      const x = p % W, y = (p / W) | 0;
      // which aim object projects nearest this pixel (within 30px) -> "who owns this pixel"
      let who = [];
      for (const o2 of m.B.aim) { const dx = x - o2.sx, dy = y - o2.sy; const d = Math.hypot(dx, dy); if (d < 30) who.push([o2.id, o2.prim, o2.col, Math.round(d)]); }
      who.sort((u, v) => u[3] - v[3]);
      if (rows.length < 40) rows.push([x, y, a[o], a[o + 1], a[o + 2], b[o], b[o + 1], b[o + 2], who.slice(0, 3)]);
    }
    m.differingPixels = diff; m.maxDelta = maxD; m.samples = rows;
    console.log(`--- pixels: differing=${diff}/${W * H} maxDelta=${maxD}`);
    for (const r of rows.slice(0, 24)) console.log(`   x=${r[0]} y=${r[1]} A=(${r[2]},${r[3]},${r[4]}) B=(${r[5]},${r[6]},${r[7]}) near=${JSON.stringify(r[8])}`);
    // colour histogram of the B side at differing pixels: is B simply "background where A had a dash"?
    const hist = new Map();
    for (const r of rows) { const k = `${r[2]},${r[3]},${r[4]} -> ${r[5]},${r[6]},${r[7]}`; hist.set(k, (hist.get(k) || 0) + 1); }
    m.colorPairs = [...hist.entries()].sort((u, v) => v[1] - u[1]).slice(0, 20);
    console.log("--- A->B colour pairs (top) ---");
    for (const [k, n] of m.colorPairs) console.log(`   ${String(n).padStart(3)}x  ${k}`);
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    console.log(`[p12r2/inst] consoleErrors=${JSON.stringify(m.consoleErrors)}`);
    delete m.A.b64; delete m.B.b64;
  } finally {
    const f = saveJson(`inst-diag${process.argv.includes("--control") ? "-control" : ""}.json`, m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "p12r2-inst-diag" });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[p12r2/inst] -> ${f} (browser=${chrome})`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[p12r2/inst] fatal:", e); process.exit(1); });
