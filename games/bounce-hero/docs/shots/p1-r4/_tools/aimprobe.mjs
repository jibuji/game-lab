#!/usr/bin/env node
// P1-R4 探针：把 R4 新增/改动的引导物在**渲染层**里逐个点名 —— 屏幕坐标、可见性、材质色、几何尺寸。
// 用途：末端标记（不透明环 + 实心核）、实心引导段、擦身而过括号、拖动冷色手柄。
// 一律从 __bh.view.views 读 matrixWorld 自己算屏幕像素，不用游戏空间的「声明值」自证。
import * as L from "./lib.mjs";
import { resolve } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };

const PROBE = `
(() => {
  const V = __bh.view, cam = V.camera, dpr = devicePixelRatio, W = innerWidth, H = innerHeight;
  const scr = (x, y, z) => { const v = new (Object.getPrototypeOf(cam.position).constructor)(x, y, z).project(cam);
    return { x: +((v.x + 1) / 2 * W * dpr).toFixed(1), y: +((1 - v.y) / 2 * H * dpr).toFixed(1) }; };
  const rows = [];
  for (const o of __bh.ctx.objects.values()) {
    const tags = o.tags || [];
    if (!tags.includes("norsv")) continue;
    const view = V.views.get(o.id); if (!view) continue;
    view.group.updateWorldMatrix(true, false);
    let mesh = null; view.group.traverse((n) => { if (!mesh && n.isMesh) mesh = n; });
    const e = view.group.matrixWorld.elements;
    const p = { x: e[12], y: e[13], z: e[14] };
    const pa = mesh?.geometry?.parameters ?? {};
    rows.push({ id: o.id, vis: o.visible !== false, kind: o.primitive?.kind ?? (mesh?.geometry?.type ?? "?"),
      depth: pa.depth ?? null, radius: pa.radius ?? null, tube: pa.tube ?? null,
      col: o.material?.color ?? null, em: o.material?.emissive ?? null, ei: o.material?.emissiveIntensity ?? null,
      op: o.material?.opacity ?? null, transp: !!o.material?.transparent,
      pos: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], scr: scr(p.x, p.y, p.z) });
  }
  const R = __bh.run ? null : null;
  const vis = rows.filter((r) => r.vis);
  return { dpr, W, H, total: rows.length, visible: vis.length, rows,
    torus: vis.filter((r) => r.kind === "torus"),
    cone: vis.filter((r) => r.kind === "cone"),
    leadVisible: vis.filter((r) => r.kind === "box" && (r.depth === 0.66)).length,
    dashVisible: vis.filter((r) => r.kind === "box" && (r.depth === 0.35)).length,
    grazeVisible: vis.filter((r) => r.kind === "box" && r.depth === 0.16).length,
    dashDepths: [...new Set(vis.filter((r) => r.kind === "box").map((r) => r.depth))],
  };
})()`;

async function main() {
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const vp = { w: 2208, h: 968, dsf: 1, mobile: false, touch: false };
  const t = await L.openGameTab(L.URL_, vp);
  const out = { at: new Date().toISOString(), cases: [] };
  try {
    await L.boot(t.sid); await L.freshRun(t.sid, 1, 1);
    if (!(await L.toAim(t.sid))) throw new Error("no aim phase");
    // 三个瞄点：正中 / 偏左 / 偏右，覆盖「命中」「被墙挡」「打空」三态
    for (const [name, wx, wz] of [["center", 1.2, -6.0], ["left", -1.6, -6.0], ["right", 2.4, -6.0]]) {
      const s = await L.evalJson(t.sid, `__bh.worldToScreen({x:${wx},z:${wz}})`);
      const p = { x: s.u * vp.w, y: s.v * vp.h };
      await L.mouse(t.sid, "mousePressed", p.x, p.y);
      await L.mouse(t.sid, "mouseMoved", p.x, p.y);
      await L.sleep(700);
      const r = await L.evalJson(t.sid, PROBE);
      const stat = await L.evalJson(t.sid, `(() => { const a = __bh.state(); return { phase: a.phase, dev: a.dev ? a.dev.shown : null }; })()`).catch(() => null);
      const f = resolve(SHOTS, `aimprobe-${name}.png`);
      const sh = await L.shot(t.sid, f, vp.w, vp.h);
      out.cases.push({ name, aim: { wx, wz }, shot: sh.file, stat,
        torus: r.torus, cone: r.cone, leadVisible: r.leadVisible, dashVisible: r.dashVisible,
        grazeVisible: r.grazeVisible, dashDepths: r.dashDepths, total: r.total, visible: r.visible });
      console.log(`\n=== ${name} (aim ${wx},${wz}) ===`);
      console.log(`  可见引导物 ${r.visible}/${r.total}   虚线 ${r.dashVisible} 格  实心引导段 ${r.leadVisible} 格  擦身括号 ${r.grazeVisible} 个`);
      console.log(`  环: ${r.torus.map((x) => `r${x.radius}/t${x.tube} ${x.col} a${x.op} @${x.scr.x},${x.scr.y}`).join("  |  ") || "(无)"}`);
      console.log(`  实心核: ${r.cone.map((x) => `r${x.radius} ${x.col} a${x.op} @${x.scr.x},${x.scr.y}`).join("  |  ") || "(无)"}`);
      if (stat) console.log(`  phase=${stat.phase}`);
      await L.mouse(t.sid, "mouseReleased", p.x, p.y);
      await L.sleep(150);
    }
    const errs = await L.consoleErrors(t.sid);
    out.consoleErrors = errs;
    console.log(`\nconsoleErrors: ${JSON.stringify(errs)}`);
    if (errs && errs.length) process.exitCode = 3;
  } finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
  mkdirSync(SHOTS, { recursive: true });
  const f = resolve(SHOTS, "aimprobe.json");
  writeFileSync(f, JSON.stringify(out, null, 1));
  console.log(`wrote ${f}`);
  await L.bye(process.exitCode || 0);
}
main().catch((e) => { console.error("[aimprobe] fatal:", e?.stack || e); process.exit(1); });
