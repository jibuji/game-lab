#!/usr/bin/env node
// 一次性的对象清点：ctx.query 到底给不给这些对象、字段长什么样。用法：node _dbg.mjs
import * as L from "./lib.mjs";
const vp = { w: 2208, h: 968, dsf: 1, mobile: false, touch: false };
await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
const t = await L.openGameTab(L.URL_, vp); const sid = t.sid;
try {
  await L.boot(sid); await L.freshRun(sid, 1, 1);
  if (!(await L.toAim(sid))) throw new Error("no aim");
  const s = await L.evalJson(sid, `__bh.worldToScreen({x:1.2,z:-6.0})`);
  await L.mouse(sid, "mousePressed", s.u * vp.w, s.v * vp.h);
  await L.mouse(sid, "mouseMoved", s.u * vp.w, s.v * vp.h);
  await L.sleep(600);
  const d = await L.evalJson(sid, `(() => {
    const ctx = __bh.ctx;
    const A = ctx.query({ tags: ["bs"], radius: 300, center: { x: 0, y: 0, z: 0 } });
    const B = ctx.query({ tags: ["bs"] });
    const one = A[0];
    return { nA: A.length, nB: B.length, keys: one ? Object.keys(one) : null,
      sample: A.slice(0, 3).map(o => ({ id: o.id, tags: o.tags, sprite: o.sprite?.texture?.slice(-16), prim: o.primitive?.kind, emi: o.material?.emissiveIntensity, vis: o.visible, parent: o.parent })),
      all: A.map(o => ({ id: o.id, t: o.sprite ? o.sprite.texture.slice(-10) : (o.primitive?.kind || "-"), p: !!o.parent, v: o.visible })) };
  })()`);
  console.log(JSON.stringify(d, null, 1).slice(0, 6000));
} finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
await L.bye(0);
