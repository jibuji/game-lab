#!/usr/bin/env node
// 瞄准角扫描：同一画幅下把瞄点从左扫到右，逐个角度取「屏幕像素」量测。
// r2 的 65px 是在 ~10° 的枪管倾角上量到的，而自查那一帧只有 ~3.8° —— 误差可能随角度长，
// 所以这里一次把角度轴扫完，每个角度都出「线尾 / 可见枪口 / 间距 / 横向偏差 / 外推误差」。
//
// 用法：node docs/shots/P1-R4/_tools/sweep.mjs --tag before --vp 2208x968
import { resolve } from "node:path";
import * as L from "./lib.mjs";
import { evalJs } from "./lib.mjs";
import { readPng } from "./png.mjs";
import { measure } from "./pixline.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const TAG = arg("tag", "before");
const VNAME = arg("vp", "2208x968");
const VPS = {
  "2208x968": { w: 2208, h: 968, dsf: 1, mobile: false, touch: false },
  "2241x1115": { w: 2241, h: 1115, dsf: 1, mobile: false, touch: false },
  "390x844": { w: 390, h: 844, dsf: 2, mobile: true, touch: true, screenOrientation: { type: "portraitPrimary", angle: 0 } },
};
// z 固定在 -6.0（板子中段），x 从 -2.8 扫到 +2.8 —— 覆盖左右两向的枪管倾角
const POINTS = arg("xs", "-2.8,-2.0,-1.2,-0.4,0.4,1.2,2.0,2.8").split(",").map(Number).map((x) => ({ x, z: +arg("z", -6.0) }));

const ANCHORS = `
(() => {
  const ctx = __bh.ctx, view = __bh.view, cam = view.camera;
  const GUN_L = 2.7, ART_EMPTY = 0.0352;
  const V = cam.position.clone();
  const dpr = devicePixelRatio, W = innerWidth, H = innerHeight;
  const scr = (x, y, z) => { V.set(x, y, z).project(cam);
    return { pxX: +((V.x + 1) / 2 * W * dpr).toFixed(2), pxY: +((1 - V.y) / 2 * H * dpr).toFixed(2) }; };
  const all = Array.from(ctx.objects.values()).filter((o) => (o.tags || []).includes("bs"));
  const gm = (o) => { const v = view.views.get(o.id); if (!v) return null; v.group.updateWorldMatrix(true, false); return v.group.matrixWorld.elements; };
  const wpt = (e, lx, ly, lz) => ({ x: e[0]*lx + e[4]*ly + e[8]*lz + e[12], y: e[1]*lx + e[5]*ly + e[9]*lz + e[13], z: e[2]*lx + e[6]*ly + e[10]*lz + e[14] });
  const gun = all.find((o) => String(o.sprite?.texture || "").includes("e612f29"));
  const e = gun && gm(gun);
  const gC = e && wpt(e, 0, 0, 0), gT = e && wpt(e, 0, GUN_L / 2 - ART_EMPTY, 0), gB = e && wpt(e, 0, -GUN_L / 2, 0);
  const dashes = all.filter((o) => !o.parent && o.primitive?.kind === "box" && o.material?.emissiveIntensity === 1.5)
    .map((o) => { const q = gm(o); if (!q) return null; const p = wpt(q, 0, 0, 0); return { z: +p.z.toFixed(3), x: +p.x.toFixed(3), y: +p.y.toFixed(3), ...scr(p.x, p.y, p.z) }; })
    .filter(Boolean).sort((a, b) => b.z - a.z);
  return { dpr, css: { W, H }, gun: e ? { gTip: gT, gTip_scr: scr(gT.x, gT.y, gT.z), gBack_scr: scr(gB.x, gB.y, gB.z), gC_scr: scr(gC.x, gC.y, gC.z) } : null,
    dashes: dashes.slice(0, 8), nDashes: dashes.length };
})()`;

async function main() {
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const vp = VPS[VNAME];
  if (!vp) throw new Error("unknown vp " + VNAME);
  const t = await L.openGameTab(L.URL_, vp); const sid = t.sid;
  const out = { tag: TAG, vp: VNAME, at: new Date().toISOString(), points: [], errors: [] };
  try {
    await L.boot(sid); await L.freshRun(sid, 1, 1);
    if (!(await L.toAim(sid))) throw new Error("no aim phase");
    for (const P of POINTS) {
      const s = await L.evalJson(sid, `__bh.worldToScreen({x:${P.x},z:${P.z}})`);
      const p = { x: s.u * vp.w, y: s.v * vp.h };
      const pt = (x, y) => ({ x, y, id: 1, radiusX: 6, radiusY: 6, force: 1 });
      if (vp.touch) { await L.touch(sid, "touchStart", [pt(p.x, p.y)]); await L.touch(sid, "touchMove", [pt(p.x, p.y)]); }
      else { await L.mouse(sid, "mousePressed", p.x, p.y); await L.mouse(sid, "mouseMoved", p.x, p.y); }
      await L.sleep(700);
      const f = resolve(L.SHOTS, `p1r4-${TAG}-${VNAME}-sweep-${String(P.x).replace("-", "m")}.png`);
      const sh = await L.shot(sid, f, vp.w * vp.dsf, vp.h * vp.dsf);
      let A = null;
      for (let k = 0; k < 5 && !A; k++) { A = await L.evalJson(sid, ANCHORS).catch(() => null); if (!A) await L.sleep(400); }
      if (!A) throw new Error("anchors missing at x=" + P.x);
      const m = measure(readPng(f), A);
      // ---- 遮挡隔离档：把英雄卡和枪卡临时藏掉再拍一张（必须在 mouseReleased 之前，
      // 松手会真的发射，R.aim 清空、球出手、英雄卡还会走一下后坐动画，锚点就全乱了）----
      // 枪卡 renderOrder 8 且 depthWrite:false，它会盖住虚线钉在枪口上的那几像素。
      // 于是「线尾」量到的是**被枪管切出来的那条边**，不是线轴 —— 大倾角下这条边横向偏出 5px，
      // 看着像没对齐，其实是「线确实从枪管里出来」。藏掉卡片重拍，量到的才是线轴本身。
      const hidden = `${vp.name}-x${P.x}`;
      const f2 = resolve(L.SHOTS, `p1r4-${TAG}-${VNAME}-nocov-${hidden}.png`);
      await evalJs(sid, `(() => { for (const o of __bh.ctx.objects.values()) { if ((o.tags||[]).includes("bs") && (o.sprite?.texture||"").match(/e612f29|0cb315f9/)) o.visible = false; } return 1; })()`);
      await L.sleep(220);
      const sh2 = await L.shot(sid, f2, vp.w * vp.dsf, vp.h * vp.dsf);
      await evalJs(sid, `(() => { for (const o of __bh.ctx.objects.values()) { if ((o.tags||[]).includes("bs") && (o.sprite?.texture||"").match(/e612f29|0cb315f9/)) o.visible = true; } return 1; })()`);
      await L.sleep(120);
      const tipXY = [A.gun.gTip_scr.pxX, A.gun.gTip_scr.pxY];
      const m2 = measure(readPng(f2), A, { tipXY });
      if (vp.touch) await L.touch(sid, "touchEnd", []); else await L.mouse(sid, "mouseReleased", vp.w * 0.5, vp.h * 1.3);
      await L.sleep(250);
      const rec = {
        aimX: P.x, aimZ: P.z, file: f,
        gunTip_px: [A.gun.gTip_scr.pxX, A.gun.gTip_scr.pxY], dash0_px: [A.dashes[0].pxX, A.dashes[0].pxY],
        gunTip_world: A.gun.gTip, dash0_world: { x: A.dashes[0].x, y: A.dashes[0].y, z: A.dashes[0].z },
        declaredGapPx: +Math.hypot(A.dashes[0].pxX - A.gun.gTip_scr.pxX, A.dashes[0].pxY - A.gun.gTip_scr.pxY).toFixed(2),
        barrelAxisDeg: +(Math.atan2(A.gun.gTip_scr.pxX - A.gun.gBack_scr.pxX, A.gun.gBack_scr.pxY - A.gun.gTip_scr.pxY) * 180 / Math.PI).toFixed(3),
        px: { tail: m.line.tail, tailCentroid: m.line.tailCentroid, barrelTip: m.gun.barrelTip, gap: m.relation.gap, gapCentroid: m.relation.gapCentroid, lineDeg: m.line.fit?.deg, lineRms: m.line.fit?.rms,
          extrapTip: m.relation.extrapAtBarrelTip, extrapBottom: m.relation.extrapAtBarrelBottom, rhythm: m.line.rhythm, shadow: m.shadow && {
            row: m.shadow.row, lineWidthPx: m.shadow.lineWidthPx, bandL: m.shadow.left.bandPx, bandR: m.shadow.right.bandPx,
            sym: m.shadow.bandSymPx, centreOffsetPx: m.shadow.centreOffsetPx, dropL: m.shadow.left.dropLv, dropR: m.shadow.right.dropLv } },
        // 遮挡隔离档：只看线自己的轴与锚点的关系（枪口用矩阵声明的那个像素点，仍然是像素 vs 像素）
        nocov: { file: f2, pngW: sh2.pngW, pngH: sh2.pngH, tail: m2.line.tail, lineDeg: m2.line.fit?.deg, lineRms: m2.line.fit?.rms, n: m2.line.fit?.n,
          gap: m2.relation.gap, gapCentroid: m2.relation.gapCentroid, extrapTip: m2.relation.extrapAtBarrelTip, extrapBottom: m2.relation.extrapAtBarrelBottom,
          dash0_px: [A.dashes[0].pxX, A.dashes[0].pxY], gunTip_px: tipXY,
          declaredGapPx: +Math.hypot(A.dashes[0].pxX - tipXY[0], A.dashes[0].pxY - tipXY[1]).toFixed(2) },
      };
      out.points.push(rec);
      console.log(`  x=${String(P.x).padStart(5)} 枪管${String(rec.barrelAxisDeg).padStart(8)}° 线${String(m.line.fit?.deg).padStart(8)}° | 无遮挡 线尾Δ${m2.relation.gap?.dxPx} 质心Δ${m2.relation.gapCentroid?.dxPx} 间距${m2.relation.gapCentroid?.distPx} 外推${m2.relation.extrapAtBarrelTip?.lateralErrPx} 声明间距${rec.nocov.declaredGapPx}`);
    }
    const errs = await L.consoleErrors(sid);
    out.errors = { n: (errs || []).length, sample: (errs || []).slice(0, 3) };
  } catch (e) {
    out.errors = { fatal: e.message }; console.error("[sweep] FAILED:", e.message);
  } finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
  L.saveJson(`sweep-${TAG}-${VNAME}.json`, out);
  console.log(JSON.stringify({ tag: TAG, vp: VNAME, points: out.points.length, errors: out.errors }));
  await L.bye(out.errors.fatal ? 1 : 0);
}
main().catch((e) => { console.error("[sweep] fatal:", e?.stack || e); process.exit(1); });
