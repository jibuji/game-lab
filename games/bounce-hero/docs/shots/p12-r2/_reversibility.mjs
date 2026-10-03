#!/usr/bin/env node
// P12-R2 — lead's追加测试：往返可逆性 (round-trip reversibility).
//
// 问题：R1 把 255 个像素的残差定性为「共面片的深度打架，输赢由提交顺序决定」，lead 裁定接受。
// 那个定性当时只是**推理**——差分法只能证明「合批前后不一样」，证明不了「那个歧义是稳定的、
// 与本次优化无关」。本测试把取舍变成可证的：
//
//   同一场景（虚拟时钟 + 只种 ctx.random + 只瞄准不发射）依次采三帧原始 RGBA：
//       ① 默认            ② ?novcmerge=1（R1 的开关 = 关掉顶点色合批 = 改前行为）  ③ 默认
//   比较 ① 与 ③ 的 readPixels 是否**逐字节相同**。
//     · 相同 ⇒ 那处共面歧义是稳定的、与本次优化无关（每次都落在同一批像素上），R1 的定性成立。
//     · 不同 ⇒ 绘制顺序确实被优化扰动了，那就得在合批器内部做同深度稳定排序（那才是真回归）。
//
// 顺带产出三段两两对照（默认 vs 开关、开关 vs 默认），用来定位差异究竟落在哪里。
// ⚠️ 口径同 R1：readPixels 原始缓冲逐字节比，不用合成截图（那 255 像素只在原始缓冲里出现）；
//   ?fxiso=none 关掉粒子，因为 fx.js 用的是**全局** Math.random（故意不种），两次页面加载的粒子本就不一样。
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import {
  OUT, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh,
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
const META = `
  (function(){
    const v = __bh.view;
    const fp = __p12.fingerprint();
    return { calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
      cv: [v.renderer.domElement.width, v.renderer.domElement.height], mergeInfo: v.mergeInfo,
      objects: __bh.ctx.objects.size, phase: __bh.state().phase, round: __bh.state().round,
      monsters: __bh.state().monsterCount, fpObj: fp.objects, fpRender: fp.render };
  })()`;
const sha = (b) => createHash("sha256").update(b).digest("hex");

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
  return { meta: await evalJson(sid, META), b64: await evalJson(sid, FRAME_BYTES) };
}

function cmp(a, b) {
  const A = Buffer.from(a.b64, "base64"), B = Buffer.from(b.b64, "base64");
  if (A.length !== B.length) return { sameLength: false, bytes: A.length, bytesB: B.length };
  let diff = 0, maxD = 0, px = 0, first = -1;
  const rows = [];
  for (let i = 0; i < A.length; i += 4) {
    const d0 = Math.abs(A[i] - B[i]), d1 = Math.abs(A[i + 1] - B[i + 1]), d2 = Math.abs(A[i + 2] - B[i + 2]);
    if (d0 || d1 || d2) {
      px++;
      for (const d of [d0, d1, d2]) { if (d) { diff++; if (d > maxD) maxD = d; if (first < 0) first = i; } }
      if (rows.length < 24) rows.push([(i / 4) % A.readUInt32BE(0) || 0, 0, A[i], A[i + 1], A[i + 2], B[i], B[i + 1], B[i + 2]]);
    }
  }
  return { sameLength: true, bytes: A.length, differingChannels: diff, differingPixels: px, maxChannelDelta: maxD,
    firstDiffByte: first, identical: diff === 0, samples: rows,
    shaA: sha(A), shaB: sha(B) };
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const base = arg("--url", "http://localhost:5173/");
  const q = (extra) => `${base}?fxiso=none${extra}`;
  const seq = [
    { name: "default#1", url: q("") },
    { name: "novcmerge", url: q("&novcmerge=1") },
    { name: "default#2", url: q("") },
  ];
  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const tab = await openGameTab(seq[0].url, VP);
  const m = { t: new Date().toISOString(), kind: "p12r2-reversibility", vp: `${VP.w}x${VP.h}@${VP.dsf}`,
    frames: FRAMES, seed: SEED, order: seq.map((s) => s.name), sides: {} };
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    for (const s of seq) {
      const r = await side(tab.sid, s.url);
      m.sides[s.name] = { url: s.url, meta: r.meta, b64: r.b64 };
      console.log(`[p12r2/rev] ${s.name}: calls=${r.meta.calls} tris=${r.meta.tris} objects=${r.meta.objects} phase=${r.meta.phase} round=${r.meta.round} monsters=${r.meta.monsters} mergeInfo=${JSON.stringify(r.meta.mergeInfo)}`);
    }
    m.gameStateIdentical = m.sides["default#1"].meta.fpObj === m.sides["novcmerge"].meta.fpObj
      && m.sides["default#1"].meta.fpObj === m.sides["default#2"].meta.fpObj;
    m.compare = {
      "default#1__vs__novcmerge": cmp(m.sides["default#1"], m.sides["novcmerge"]),
      "novcmerge__vs__default#2": cmp(m.sides["novcmerge"], m.sides["default#2"]),
      "default#1__vs__default#2_ROUNDTRIP": cmp(m.sides["default#1"], m.sides["default#2"]),
    };
    m.verdict = m.compare["default#1__vs__default#2_ROUNDTRIP"].identical
      ? "REVERSIBLE: the two defaults are byte-identical -> the co-planar ambiguity is STABLE and unrelated to P12"
      : "NOT REVERSIBLE: the two defaults differ -> the draw order really is disturbed by the optimisation";
    for (const [k, v] of Object.entries(m.compare)) {
      console.log(`[p12r2/rev] ${k}: identical=${v.identical} differingChannels=${v.differingChannels} differingPixels=${v.differingPixels} maxDelta=${v.maxChannelDelta}`);
      if (v.shaA) console.log(`[p12r2/rev]     sha256 A=${v.shaA}  B=${v.shaB}`);
    }
    console.log(`[p12r2/rev] gameStateIdentical=${m.gameStateIdentical}`);
    console.log(`[p12r2/rev] VERDICT: ${m.verdict}`);
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    console.log(`[p12r2/rev] consoleErrors=${JSON.stringify(m.consoleErrors)}`);
    for (const s of seq) delete m.sides[s.name].b64;
  } finally {
    const f = saveJson("reversibility.json", m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "p12r2-reversibility" });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[p12r2/rev] -> ${f} (browser=${chrome})`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[p12r2/rev] fatal:", e); process.exit(1); });
