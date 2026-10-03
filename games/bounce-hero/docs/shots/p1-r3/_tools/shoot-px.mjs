#!/usr/bin/env node
// P1-R3 取景 + 锚点取证：三画幅，真实指针事件瞄准一个**固定世界点**（保证 before/after 可比），
// 每帧把渲染层自己的 matrixWorld 读出来 —— 枪卡「画出来的枪口」和第 0 格虚线的世界坐标与屏幕像素。
// 屏幕像素由 __bh.worldToScreen（board.js 的 project，renderer 用的就是同一个 cameraPose）换算，
// 离线那一半（pixline.mjs）再从 PNG 里独立量一遍「线尾 / 可见枪口 / 间距 / 倾角」。
//
// 用法：node docs/shots/p1-r3/_tools/shoot-px.mjs --tag before
import { resolve } from "node:path";
import * as L from "./lib.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const TAG = arg("tag", "before");
const AIM = { x: +(arg("ax", 1.2)), z: +(arg("az", -6.0)) };
const VPS = [
  { name: "2208x968", w: 2208, h: 968, dsf: 1, mobile: false, touch: false },
  { name: "2241x1115", w: 2241, h: 1115, dsf: 1, mobile: false, touch: false },
  { name: "390x844", w: 390, h: 844, dsf: 2, mobile: true, touch: true, screenOrientation: { type: "portraitPrimary", angle: 0 } },
];

// ---- 页面内：渲染层矩阵 -> 世界 / 屏幕(设备像素) ----
const ANCHORS = `
(() => {
  const ctx = __bh.ctx, view = __bh.view, cam = view.camera;
  const GUN_L = 2.7, ART_EMPTY = 0.0352; // 卡顶到画出来的枪管尖的空白（gunart.mjs 实测）
  const V = cam.position.clone();
  const dpr = devicePixelRatio, W = innerWidth, H = innerHeight;
  const scr = (x, y, z) => { V.set(x, y, z).project(cam);
    return { cssX: +((V.x + 1) / 2 * W).toFixed(2), cssY: +((1 - V.y) / 2 * H).toFixed(2),
             pxX: +((V.x + 1) / 2 * W * dpr).toFixed(2), pxY: +((1 - V.y) / 2 * H * dpr).toFixed(2) }; };
  const all = Array.from(ctx.objects.values()).filter((o) => (o.tags || []).includes("bs"));
  const gm = (o) => { const v = view.views.get(o.id); if (!v) return null; v.group.updateWorldMatrix(true, false); return v.group.matrixWorld.elements; };
  const wpt = (e, lx, ly, lz) => ({ x: e[0]*lx + e[4]*ly + e[8]*lz + e[12], y: e[1]*lx + e[5]*ly + e[9]*lz + e[13], z: e[2]*lx + e[6]*ly + e[10]*lz + e[14] });

  const gun = all.find((o) => String(o.sprite?.texture || "").includes("e612f29"));
  const gunE = gun && gm(gun);
  // 卡中心 + 卡顶（画出来的枪口）+ 沿枪管往下 1m —— 枪管屏幕倾角就靠这三个点
  const gC = gunE && wpt(gunE, 0, 0, 0);
  const gT = gunE && wpt(gunE, 0, GUN_L / 2 - ART_EMPTY, 0);
  const gB = gunE && wpt(gunE, 0, -GUN_L / 2, 0);
  const hero = all.find((o) => String(o.sprite?.texture || "").includes("0cb315f9") && !o.parent);
  const heroE = hero && gm(hero);

  // 虚线：根节点、白发光 1.5 的小方块。按 z 从大到小排 = 从枪口往外（第一格离英雄最近）
  const dashes = all.filter((o) => !o.parent && o.primitive?.kind === "box" && o.material?.emissiveIntensity === 1.5)
    .map((o) => { const e = gm(o); if (!e) return null; const p = wpt(e, 0, 0, 0); return { id: o.id, z: +p.z.toFixed(3), x: +p.x.toFixed(3), y: +p.y.toFixed(3), ...scr(p.x, p.y, p.z) }; })
    .filter(Boolean).sort((a, b) => b.z - a.z);
  const torus = all.filter((o) => o.primitive?.kind === "torus" && !o.parent).map((o) => { const e = gm(o); if (!e) return null; const p = wpt(e, 0, 0, 0); return { id: o.id, visible: o.visible !== false, x: +p.x.toFixed(3), z: +p.z.toFixed(3), ...scr(p.x, p.y, p.z) }; }).filter(Boolean);

  return {
    dpr, css: { W, H }, aspect: +(W / H).toFixed(4), deviceScaleFactor: dpr,
    aimWorld: ${JSON.stringify(AIM)},
    gun: gun ? { gC, gC_scr: scr(gC.x, gC.y, gC.z), gTip: gT, gTip_scr: scr(gT.x, gT.y, gT.z), gBack: gB, gBack_scr: scr(gB.x, gB.y, gB.z) } : null,
    heroCard: heroE ? { feet: wpt(heroE, 0, 0, 0), top: wpt(heroE, 0, 3.0, 0) } : null,
    dashes: dashes.slice(0, 8), nDashes: dashes.length,
    rings: torus.slice(0, 6),
    nBs: all.length,
  };
})()`;

async function main() {
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const out = { tag: TAG, aim: AIM, at: new Date().toISOString(), vp: [], errors: [] };
  for (const vp of VPS) {
    const t = await L.openGameTab(L.URL_, vp);
    const sid = t.sid;
    try {
      await L.boot(sid);
      await L.freshRun(sid, 1, 1);
      if (!(await L.toAim(sid))) throw new Error(`[${vp.name}] no aim phase`);
      const s = await L.evalJson(sid, `__bh.worldToScreen({x:${AIM.x},z:${AIM.z}})`);
      const p = { x: s.u * vp.w, y: s.v * vp.h };
      const pt = (x, y) => ({ x, y, id: 1, radiusX: 6, radiusY: 6, force: 1 });
      if (vp.touch) { await L.touch(sid, "touchStart", [pt(p.x, p.y)]); await L.touch(sid, "touchMove", [pt(p.x, p.y)]); }
      else { await L.mouse(sid, "mousePressed", p.x, p.y); await L.mouse(sid, "mouseMoved", p.x, p.y); }
      await L.sleep(700); // 让 aimS 缓动落定
      const f = resolve(L.SHOTS, `p1r3-${TAG}-${vp.name}-aim.png`);
      const sh = await L.shot(sid, f, vp.w * vp.dsf, vp.h * vp.dsf);
      let anchors = null;
      for (let k = 0; k < 5 && !anchors; k++) { anchors = await L.evalJson(sid, ANCHORS).catch(() => null); if (!anchors) await L.sleep(400); }
      if (!anchors) throw new Error(`[${vp.name}] anchors never came back`);
      anchors.shotPx = [sh.pngW, sh.pngH];
      out.vp.push({ vp: vp.name, aimPx: p, shot: { file: sh.file, pngW: sh.pngW, pngH: sh.pngH, match: sh.match }, anchors });
      console.log(`[p1r3] ${vp.name} shot ${sh.pngW}x${sh.pngH} match=${sh.match}  dashes=${anchors.nDashes} gunTip_px=${anchors.gun?.gTip_scr?.pxX},${anchors.gun?.gTip_scr?.pxY} dash0_px=${anchors.dashes[0]?.pxX},${anchors.dashes[0]?.pxY}`);
      if (vp.touch) await L.touch(sid, "touchEnd", []); else await L.mouse(sid, "mouseReleased", vp.w * 0.5, vp.h * 1.3);
      await L.sleep(200);
      const errs = await L.consoleErrors(sid);
      out.errors.push({ vp: vp.name, n: (errs || []).length, sample: (errs || []).slice(0, 3) });
    } catch (e) {
      out.errors.push({ vp: vp.name, fatal: e.message });
      console.error(`[p1r3] ${vp.name} FAILED: ${e.message}`);
    } finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
  }
  L.saveJson(`anchors-${TAG}.json`, out);
  console.log(JSON.stringify({ tag: TAG, vps: out.vp.length, errors: out.errors }, null, 1));
  await L.bye(out.errors.some((e) => e.fatal) ? 1 : 0);
}
main().catch((e) => { console.error("[p1r3] fatal:", e?.stack || e); process.exit(1); });
