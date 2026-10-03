#!/usr/bin/env node
// 一次性探针：虚线旁边那条 10px 的暗带到底是谁投的。
// 逐个对象报 castShadow（ctx 对象 + 渲染层 mesh），再把可疑对象的 castShadow 关掉重拍一张对比。
import { resolve } from "node:path";
import * as L from "./lib.mjs";
const vp = { w: 2208, h: 968, dsf: 1, mobile: false, touch: false };
await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
const t = await L.openGameTab(L.URL_, vp); const sid = t.sid;
try {
  await L.boot(sid); await L.freshRun(sid, 1, 1);
  if (!(await L.toAim(sid))) throw new Error("no aim");
  const s = await L.evalJson(sid, `__bh.worldToScreen({x:0.4,z:-6.0})`);
  await L.mouse(sid, "mousePressed", s.u * vp.w, s.v * vp.h);
  await L.mouse(sid, "mouseMoved", s.u * vp.w, s.v * vp.h);
  await L.sleep(700);
  const inv = await L.evalJson(sid, `(() => {
    const out = [];
    for (const o of __bh.ctx.objects.values()) {
      const v = __bh.view.views.get(o.id); if (!v) continue;
      const n = v.node;
      out.push({ id: o.id, tags: (o.tags||[]).join("/"), prim: o.primitive?.kind || (o.sprite ? "sprite" : o.vector ? "vec" : "-"),
        objCS: o.castShadow, nodeCS: n.castShadow, kids: n.children?.length ?? 0,
        kidCS: (n.children||[]).map(c => c.castShadow) });
    }
    const casters = out.filter(r => r.nodeCS === true);
    return { total: out.length, casters: casters.length, casterSample: casters.slice(0, 12),
      dashLike: out.filter(r => r.prim === "box") };
  })()`);
  console.log(JSON.stringify(inv, null, 1).slice(0, 3500));
  // 关掉所有 box 的 castShadow 再拍
  await L.evalJs(sid, `(() => { let n = 0; for (const o of __bh.ctx.objects.values()) { if (o.primitive?.kind === "box") { const v = __bh.view.views.get(o.id); if (v) { v.node.traverse(c => c.castShadow = false); n++; } } } return n; })()`);
  await L.sleep(300);
  const f = resolve(L.SHOTS, "probe-nocast.png");
  const sh = await L.shot(sid, f, vp.w, vp.h);
  console.log("probe shot", sh.pngW + "x" + sh.pngH, sh.bytes + "B");
  // 剖面对比
  const img = (await import("./png.mjs")).readPng(f);
  const px = (x, y) => { const i = (y * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
  let lineRow = -1;
  for (let y = 480; y < 660 && lineRow < 0; y++) { let n = 0; for (let x = 1100; x <= 1160; x++) if (Math.min(...px(x, y)) >= 245) n++; if (n >= 6) lineRow = y; }
  const gy = lineRow + 16;
  let prof = ""; for (let x = 1108; x <= 1150; x++) prof += x + ":" + px(x, gy).join(",") + " ";
  console.log("no-cast gap row", gy, prof);
} finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
await L.bye(0);
