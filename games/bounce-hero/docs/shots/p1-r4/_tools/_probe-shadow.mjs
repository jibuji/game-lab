#!/usr/bin/env node
// P1-R4 探针：确认 world.js 的 receiveShadow 改动**真的生效在渲染层**（Vite 可能还在给旧模块）。
// 直接读 __bh.view.views 里每个 mesh 的 castShadow / receiveShadow，按 tags 分组。
import * as L from "./lib.mjs";

const PROBE = `
(() => {
  const rows = [];
  for (const [id, v] of __bh.view.views) {
    v.group.updateWorldMatrix(true, false);
    v.group.traverse((n) => {
      if (!n.isMesh) return;
      rows.push({ id, cast: n.castShadow, recv: n.receiveShadow, hull: !!n.userData.hull,
        kind: n.geometry?.type ?? "?", tags: ( __bh.ctx.getObject(id)?.tags || []).join("+") });
    });
  }
  const byTags = {};
  for (const r of rows) {
    const k = r.tags || "(none)";
    byTags[k] ??= { meshes: 0, cast: 0, recv: 0, recvTrue: 0, castTrue: 0 };
    byTags[k].meshes++;
    if (r.recv) byTags[k].recvTrue++;
    if (r.cast) byTags[k].castTrue++;
  }
  const aim = rows.filter((r) => (r.tags || "").includes("norsv"));
  return { total: rows.length, byTags, aimSample: aim.slice(0, 6), aimCount: aim.length,
    aimRecvTrue: aim.filter((r) => r.recv).length, aimCastTrue: aim.filter((r) => r.cast).length,
    vsm: __bh.view.renderer.shadowMap.type };
})()`;

async function main() {
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const t = await L.openGameTab(L.URL_, { name: "2208x968", w: 2208, h: 968, dsf: 1, mobile: false, touch: false });
  try {
    await L.boot(t.sid);
    await L.freshRun(t.sid, 1, 1);
    if (!(await L.toAim(t.sid))) throw new Error("no aim phase");
    const s = await L.evalJson(t.sid, `__bh.worldToScreen({x:1.2,z:-6.0})`);
    await L.mouse(t.sid, "mousePressed", s.u * 2208, s.v * 968);
    await L.mouse(t.sid, "mouseMoved", s.u * 2208, s.v * 968);
    await L.sleep(700);
    const r = await L.evalJson(t.sid, PROBE);
    console.log(JSON.stringify(r, null, 1));
    const errs = await L.consoleErrors(t.sid);
    console.log("consoleErrors:", JSON.stringify(errs));
    if (r.aimRecvTrue > 0) { console.error("!! aim guides still receiveShadow (world.js change not live?)"); process.exitCode = 2; }
  } finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
  await L.bye(process.exitCode || 0);
}
main().catch((e) => { console.error("[probe-shadow] fatal:", e?.stack || e); process.exit(1); });
