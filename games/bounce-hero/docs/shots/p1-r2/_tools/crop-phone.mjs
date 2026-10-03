// 手机竖屏（390x844, dpr=2, Emulation）下角色/枪管的局部放大：查「英雄卡与枪卡在窄视口还在不在画面里」
// 以及它们的世界矩阵。取证用，顺带回答「手机档枪口有没有跟着瞄准角转」。
import * as L from "./lib.mjs";
import { guard } from "./guard.mjs";
const vp = { w: 390, h: 844, dsf: 2, mobile: true, touch: true, screenOrientation: { type: "portraitPrimary", angle: 0 } };
await guard("crop-phone", async () => {
await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
const t = await L.openGameTab(L.URL_, vp);
const sid = t.sid;
try {
  await L.boot(sid);
  await L.freshRun(sid, 1, 1);
  const st = await L.evalJson(sid, `(() => {
    const out = [];
    for (const o of __bh.ctx.objects.values()) {
      const tx = o.sprite?.texture ?? "";
      if (!tx.includes("value.0cb315f9") && !tx.includes("value.e612f29")) continue;
      const v = __bh.view.views.get(o.id);
      out.push({ id: o.id, tex: tx.slice(-8), vis: o.visible !== false, pos: o.feetPosition, scale: o.scale ?? null,
        nodeVis: v ? v.group.visible : null, parent: o.parent ?? null,
        worldY: v ? +v.group.matrixWorld.elements[13].toFixed(3) : null,
        camAsp: +__bh.ctx.world.camera.aspect.toFixed(4) });
    }
    return { objs: out, aspect: +__bh.ctx.world.camera.aspect.toFixed(4), iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio };
  })()`);
  console.log(JSON.stringify(st, null, 1).slice(0, 2000));
  const s = await L.shot(sid, "C:\\code\\projects\\empty\\game-2\\docs\\shots\\p1-r2\\p1r2-after-crop-phone.png", 0, 0, { x: 90, y: 440, width: 210, height: 190, scale: 4 });
  console.log("shot", s.pngW, s.pngH);
  await L.bye(0);
} finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
});
