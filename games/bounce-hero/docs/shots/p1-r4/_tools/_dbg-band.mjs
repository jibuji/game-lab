import * as L from "./lib.mjs";
const vp = { w: 2208, h: 968, dsf: 1, mobile: false, touch: false };
await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
const t = await L.openGameTab(L.URL_, vp);
const sid = t.sid;
await L.boot(sid); await L.freshRun(sid, 1, 0); await L.toAim(sid);
const py = Math.round(vp.h * 0.40);
await L.mouse(sid, "mousePressed", 746, py); await L.mouse(sid, "mouseMoved", 746, py); await L.sleep(600);
const r = await L.evalJson(sid, `(() => {
  const V = __bh.view, cam = V.camera, dpr = devicePixelRatio, W = innerWidth, H = innerHeight;
  const rows = [];
  for (const o of __bh.ctx.objects.values()) {
    if (!(o.tags||[]).includes("norsv") || o.visible === false) continue;
    const v = V.views.get(o.id); if (!v) continue; v.group.updateWorldMatrix(true, false);
    const e = v.group.matrixWorld.elements;
    const q = new (Object.getPrototypeOf(cam.position).constructor)(e[12], e[13], e[14]).project(cam);
    rows.push({ id: o.id, kind: o.primitive?.kind, depth: o.primitive?.depth ?? null, col: o.material?.color, op: o.material?.opacity,
      x: +((q.x+1)/2*W*dpr).toFixed(0), y: +((1-q.y)/2*H*dpr).toFixed(0) });
  }
  return rows.filter((r) => r.y < 300).sort((a,b) => a.y - b.y);
})()`);
console.log(JSON.stringify(r));
await L.send("Target.closeTarget", { targetId: t.targetId }).catch(()=>{});
await L.bye(0);
