#!/usr/bin/env node
// 临时诊断：连击角标对象为什么画不出来（world.js 不在本轮写入面，只读探针）
import { openSession, sleep } from "./_lib.mjs";
const s = await openSession("http://localhost:5173/");
try {
  await s.bws.send("Emulation.setDeviceMetricsOverride", { width: 2208, height: 968, deviceScaleFactor: 1, mobile: false }, s.sid).catch(() => {});
  await s.waitFor("!!(window.__bh && window.__bh.ready)");
  await sleep(600);
  await s.evalJson("__bh.startLevel(1)");
  await s.evalJson("__bh.setSpeed(1)");
  await s.evalJson("__bh.forceWave(2)");
  await sleep(1300);
  await s.evalJson("(() => { const S=__bh.ctx.self.state; S.balls=8; S.ballsLeft=8; return 1; })()");
  const t = await s.evalJson("__bh.target()");
  await s.evalJson(`__bh.aimTo({x:${t.x},z:${t.z}})`);
  await s.evalJson("__bh.fire()");
  let combo = 0;
  for (let i = 0; i < 1200; i++) { combo = await s.evalJson("__bh.state().combo").catch(() => 0); if (combo >= 2) break; await sleep(20); }
  console.log("combo =", combo);
  await s.evalJson(`(() => { const c=__bh.ctx; c.hitUntil = performance.now()+60000; if(!window.__t) window.__t=setInterval(()=>{c.hitUntil=performance.now()+400;},10); return 1; })()`);
  await sleep(900);
  const d = await s.evalJson(`(() => {
    const c = __bh.ctx, v = __bh.view;
    const cbo = [...c.objects.values()].find(o => o.tags && o.tags.includes('cbo'));
    if (!cbo) return { err: 'no cbo object' };
    const view = v.views.get(cbo.id);
    const n = view && view.node, g = view && view.group;
    const map = n && n.material && n.material.map;
    let canvasPx = null;
    try { const im = map && map.image; if (im && im.getContext) { const d2 = im.getContext('2d').getImageData(0,0,im.width,im.height).data; let nz=0, mx=0; for (let i=3;i<d2.length;i+=4){ if(d2[i]>8) nz++; if(d2[i]>mx) mx=d2[i]; } canvasPx = {w:im.width,h:im.height,nonZeroAlpha:nz,maxAlpha:mx}; } } catch(e) { canvasPx = 'ERR ' + e.message; }
    return {
      obj: { id: cbo.id, pos: {...cbo.feetPosition}, scale: cbo.scale, t: cbo.state && cbo.state.t },
      nodeType: n && n.type, nodeVisible: n && n.visible, matType: n && n.material && n.material.type,
      mapImage: map && map.image ? (map.image.tagName || map.image.constructor.name) + ' ' + map.image.width + 'x' + map.image.height : null,
      canvasPx,
      groupScale: g && { ...g.scale }, groupPos: g && { ...g.position }, groupVisible: g && g.visible,
      parentIsDynamic: !!(g && g.parent && g.parent === v.views.get(cbo.id)?.group?.parent),
      nodeParentIsGroup: !!(n && n.parent === g),
      vectorHead: (cbo.vector || '').slice(0, 120),
      aspectCtx: c.world && c.world.camera && c.world.camera.aspect,
      inner: [innerWidth, innerHeight],
      proj: (() => { const q = __bh.worldToScreen({ x: cbo.feetPosition.x, y: cbo.feetPosition.y, z: cbo.feetPosition.z }); return { u: q.u, v: q.v }; })(),
    };
  })()`);
  console.log(JSON.stringify(d, null, 2).slice(0, 2600));
} finally { await s.close().catch(() => {}); }
process.exit(0);
