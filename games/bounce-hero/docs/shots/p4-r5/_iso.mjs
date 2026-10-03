#!/usr/bin/env node
// P4-R5 · 诊断：接触点那一团白到底是谁画的？
// 冻结在命中瞬间，然后逐个把 scene.children[i] 藏掉，量接触点 20px 窗与 12~30px 环带的平均 V。
// 哪一档让 V 从 1.00 掉下来，哪一个就是它。产出 isolate.json（不改任何生产代码）。
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";
import { rgb2hsv } from "./_meas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "iso");
const TAG = process.argv[2] || "iso";

const SETUP = `(() => {
  const c = __bh.ctx;
  window.__hit = { frozen: 0, cp: null };
  const orig = c.emit.bind(c);
  c.emit = (n, p) => {
    if (n === 'shockwave' && p && p.position && !window.__hit.frozen && p.position.y < 1.0) {
      window.__hit.frozen = 1; window.__hit.cp = { x: p.position.x, y: p.position.y, z: p.position.z };
      c.hitUntil = performance.now() + 500;
      if (!window.__hit.timer) window.__hit.timer = setInterval(() => {
        c.hitUntil = performance.now() + 400;
        if (window.__fx && window.__fx.trail) window.__fx.trail = () => {};
      }, 10);
    }
    if (n === 'flash' && p && p.target) return undefined;
    return orig(n, p);
  };
  window.__vis = (i) => { const s = __bh.view.scene; s.children.forEach((o, k) => { o.visible = (k === i); }); return s.children.length; };
  window.__visAll = () => { __bh.view.scene.children.forEach((o) => { o.visible = true; }); return 1; };
  window.__desc = () => __bh.view.scene.children.map((o, k) => k + ':' + o.type + '/' + (o.material ? o.material.type : '-') + '/ro' + o.renderOrder + '/' + (o.geometry ? o.geometry.type : '-') + '/v' + o.visible);
  return 1;
})()`;

function stats(img, cx, cy) {
  const px = (x, y) => { const o = (y * img.w + x) * img.ch; return [img.data[o], img.data[o + 1], img.data[o + 2]]; };
  const core = [], ring = [];
  for (let y = cy - 10; y < cy + 10; y++) for (let x = cx - 10; x < cx + 10; x++) { const v = rgb2hsv(...px(x, y))[2]; if (v >= 0.6) core.push(v); }
  for (let y = cy - 30; y < cy + 30; y++) for (let x = cx - 30; x < cx + 30; x++) {
    const r = Math.hypot(x - cx, (y - cy) / 0.62); if (r >= 12 && r <= 30) ring.push(rgb2hsv(...px(x, y))[2]);
  }
  const m = (a) => (a.length ? +(a.reduce((p, q) => p + q, 0) / a.length).toFixed(3) : null);
  return { coreV: m(core), coreN: core.length, ringV: m(ring), ringN: ring.length };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const s = await openSession("http://localhost:5173/");
  const res = { tag: TAG, children: null, rows: [] };
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
    await sleep(700);
    await s.evalJson("__bh.startLevel(20)");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(9)");
    await sleep(1200);
    await s.evalJson("(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { multi: 6 }); return 1; })()");
    await s.evalJson(SETUP);
    for (let g = 0; g < 3000; g++) {
      const st = await s.evalJson("(() => { const s = __bh.state(); return { phase: s.phase, combo: s.combo, flying: s.flyingBalls }; })()");
      if (st.phase === "aim" && st.combo >= 2) break;
      if (st.phase === "cards") { await s.evalJson("__bh.pickCard(0)"); await sleep(100); continue; }
      if (st.phase === "aim") { await s.evalJson("__bh.demoStep()"); await sleep(60); continue; }
      await sleep(40);
    }
    const tgt = await s.evalJson("__bh.target()");
    const sc = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${tgt.x}, y:0.9, z:${tgt.z}}); return {u:s.u,v:s.v,w:innerWidth,h:innerHeight}; })()`);
    const clip = { x: Math.max(0, Math.min(sc.w - 320, Math.round(sc.u * sc.w) - 160)), y: Math.max(0, Math.min(sc.h - 240, Math.round(sc.v * sc.h) - 120)), width: 320, height: 240, scale: 1 };
    await s.evalJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await s.evalJson("__bh.fire()");
    let st = null;
    for (let i = 0; i < 4000; i++) { st = await s.evalJson("(() => ({ f: window.__hit.frozen, cp: window.__hit.cp }))()"); if (st.f) break; await sleep(20); }
    if (!st || !st.f) throw new Error("no hit");
    await sleep(300);
    const q = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${st.cp.x},y:${st.cp.y},z:${st.cp.z}}); return {u:s.u,v:s.v,w:innerWidth,h:innerHeight}; })()`);
    const cc = [Math.round(q.u * q.w) - clip.x, Math.round(q.v * q.h) - clip.y];
    res.children = await s.evalJson("window.__desc()");
    const n = res.children.length;
    // 全部显示
    const snap = async (name) => { const f = resolve(OUT, name); await s.grab(f, clip); return decodePng(readFileSync(f)); };
    await s.evalJson("window.__visAll()");
    await sleep(200);
    res.rows.push({ who: "ALL", desc: "-", ...stats(await snap(`${TAG}-all.png`), cc[0], cc[1]) });
    for (let i = 0; i < n; i++) {
      await s.evalJson(`window.__vis(${i})`);
      await sleep(160);
      res.rows.push({ who: `#${i}`, desc: res.children[i], ...stats(await snap(`${TAG}-only${i}.png`), cc[0], cc[1]) });
    }
    await s.evalJson("window.__visAll()");
    // ---- scorch 专项：改成不透明品红，看它到底覆不覆盖环带 ----
    const scIdx = res.children.findIndex((c) => /PlaneGeometry/.test(c));
    res.scorchIndex = scIdx;
    const diag = {};
    if (scIdx >= 0) {
      const d = await s.evalJson(`(() => { const o = __bh.view.scene.children[${scIdx}]; o.material.color.set(0xff00ff); o.material.opacity = 1; o.material.transparent = false; o.material.needsUpdate = true; o.updateMatrixWorld(true); return { ro:o.renderOrder, vis:o.visible, pos:o.position.toArray(), scale:o.scale.toArray(), mapImg: o.material.map ? [o.material.map.image.width, o.material.map.image.height] : null, side:o.material.side, depthTest:o.material.depthTest, frustumCulled:o.frustumCulled }; })()`);
      diag.mat = d;
      await sleep(250);
      diag.magentaOnly = stats(await snap(`${TAG}-scorch-magenta.png`), cc[0], cc[1]);
      await s.evalJson(`(() => { const o = __bh.view.scene.children[${scIdx}]; o.material.color.set(0x0d1a2b); o.material.opacity = 0.92; o.material.transparent = true; o.material.needsUpdate = true; return 1; })()`);
      await sleep(250);
      diag.normal = stats(await snap(`${TAG}-scorch-normal.png`), cc[0], cc[1]);
    }
    res.scorchDiag = diag;
    if (diag.magentaOnly) console.log(`[iso] scorch#${scIdx} 不透明品红: coreV=${diag.magentaOnly.coreV} ringV=${diag.magentaOnly.ringV} (空场景基线≈0.93) 正常暗色: coreV=${diag.normal.coreV} ringV=${diag.normal.ringV}`);
    if (diag.mat) console.log(`[iso] scorch mesh:`, JSON.stringify(diag.mat));
    res.contactLocal = cc;
    res.errors = (await s.evalJson("__bh.errors()")).length;
    writeFileSync(resolve(OUT, `${TAG}.json`), JSON.stringify(res, null, 2));
    for (const r of res.rows) console.log(`${r.who.padEnd(5)} coreV=${r.coreV}(${r.coreN}) ringV=${r.ringV}(${r.ringN})  ${r.desc}`);
    process.exit(res.errors ? 1 : 0);
  } finally { await s.close().catch(() => {}); }
}
main().catch((e) => { console.error("[iso] FATAL:", String(e && e.stack || e).slice(0, 1200)); process.exit(2); });
