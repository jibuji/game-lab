#!/usr/bin/env node
// P1-R4 · 末端标记取证：找一个「没打中怪」的瞄点（环画在卷帘门/空地上，看得见），读出环与实心核的
// 屏幕坐标 + 渲染出来的像素颜色，截图。用法：node docs/shots/p1-r4/_tools/endmark.mjs
import * as L from "./lib.mjs";
import { resolve } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const VP = { w: 2208, h: 968, dsf: 1, mobile: false, touch: false };

const PROBE = `
(() => {
  const V = __bh.view, cam = V.camera, dpr = devicePixelRatio, W = innerWidth, H = innerHeight;
  const scr = (e) => { const q = new (Object.getPrototypeOf(cam.position).constructor)(e[12], e[13], e[14]).project(cam);
    return { x: +((q.x + 1) / 2 * W * dpr).toFixed(1), y: +((1 - q.y) / 2 * H * dpr).toFixed(1) }; };
  const out = { rings: [], cores: [], leads: 0, dashes: 0, graze: 0, cord: 0 };
  for (const o of __bh.ctx.objects.values()) {
    if (!(o.tags || []).includes("norsv") || o.visible === false) continue;
    const v = V.views.get(o.id); if (!v) continue;
    v.group.updateWorldMatrix(true, false);
    const e = v.group.matrixWorld.elements;
    const k = o.primitive?.kind, c = o.material?.color;
    if (k === "torus") out.rings.push({ id: o.id, col: c, op: o.material?.opacity, tube: o.primitive?.tube, scr: scr(e) });
    else if (k === "cone") out.cores.push({ id: o.id, col: c, op: o.material?.opacity, r: o.primitive?.radius, scr: scr(e) });
    else if (k === "box") {
      const d = o.primitive?.depth;
      if (d === 0.66 && c === "#ffffff") out.leads++;
      else if (d === 0.35) out.dashes++;
      else if (d === 0.66) out.graze++;
      else if (d === 0.3) out.cord++;
    }
  }
  return out;
})()`;

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const t = await L.openGameTab(L.URL_, VP);
  const sid = t.sid;
  const out = { at: new Date().toISOString(), cases: [] };
  try {
    await L.boot(sid); await L.freshRun(sid, 1, 0);
    if (!(await L.toAim(sid))) throw new Error("no aim phase");
    const py = Math.round(VP.h * 0.40);
    let best = null;
    for (let i = 0; i <= 20; i++) {
      const x = Math.round(VP.w * (0.32 + i * 0.018));
      await L.mouse(sid, "mousePressed", x, py);
      await L.mouse(sid, "mouseMoved", x, py);
      await L.sleep(260);
      const r = await L.evalJson(sid, PROBE);
      // 「没打中怪」= 没有暖金环（三态里第一套）
      const warm = r.rings.find((o) => o.col === "#ffd34d");
      out.cases.push({ x, warm: !!warm, rings: r.rings, cores: r.cores, leads: r.leads, dashes: r.dashes, graze: r.graze });
      if (!warm && r.rings.length && !best) best = { x, r };
    }
    if (!best) { console.error("!! 没找到「没打中怪」的瞄点"); process.exitCode = 2; }
    else {
      await L.mouse(sid, "mousePressed", best.x, py);
      await L.mouse(sid, "mouseMoved", best.x, py);
      await L.sleep(500);
      const f = resolve(SHOTS, "endmark.png");
      out.shot = (await L.shot(sid, f, VP.w, VP.h)).file;
      out.pick = { x: best.x, rings: best.r.rings, cores: best.r.cores, leads: best.r.leads, dashes: best.r.dashes, graze: best.r.graze };
      console.log(JSON.stringify(out.pick, null, 1));
      console.log(`shot ${out.shot}`);
    }
    const errs = await L.consoleErrors(sid);
    out.consoleErrors = errs;
    console.log(`consoleErrors: ${JSON.stringify(errs)}`);
    if (errs && errs.length) process.exitCode = 3;
  } finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
  const f = resolve(SHOTS, "endmark.json");
  writeFileSync(f, JSON.stringify(out, null, 1));
  console.log(`wrote ${f}`);
  await L.bye(process.exitCode || 0);
}
main().catch((e) => { console.error("[endmark] fatal:", e?.stack || e); process.exit(1); });
