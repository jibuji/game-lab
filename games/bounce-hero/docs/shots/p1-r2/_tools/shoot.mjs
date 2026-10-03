#!/usr/bin/env node
// P1-R2 取景取证：瞄准中 / 发射中 / 拖动连拍，三画幅（2208x968 / 2241x1115 / 390x844 走 Emulation）。
// 截图一律 fromSurface:true，PNG 尺寸按模拟视口校验；输入一律真事件（Input.dispatchMouseEvent / dispatchTouchEvent）。
// 用法：node docs/shots/p1-r2/_tools/shoot.mjs --tag after [--scenes aim,drag,fire]
import { resolve } from "node:path";
import * as L from "./lib.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const TAG = arg("tag", "after");
const SCENES = arg("scenes", "aim,drag,fire").split(",");
const VPS = [
  { name: "2208x968", w: 2208, h: 968, dsf: 1, mobile: false, touch: false },
  { name: "2241x1115", w: 2241, h: 1115, dsf: 1, mobile: false, touch: false },
  { name: "390x844", w: 390, h: 844, dsf: 2, mobile: true, touch: true, screenOrientation: { type: "portraitPrimary", angle: 0 } },
];

async function main() {
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const out = { tag: TAG, at: new Date().toISOString(), shots: [], errors: [] };
  for (const vp of VPS) {
    const t = await L.openGameTab(L.URL_, vp);
    const sid = t.sid;
    try {
      await L.boot(sid);
      await L.freshRun(sid, 1, 1);
      if (!(await L.toAim(sid))) throw new Error(`[${vp.name}] no aim phase`);
      const w2s = async (x, z) => { const r = await L.evalJson(sid, `__bh.worldToScreen({x:${x},z:${z}})`); if (!r || !Number.isFinite(r.u)) throw new Error("w2s"); return { x: r.u * vp.w, y: r.v * vp.h }; };
      const shot = async (name) => {
        const f = resolve(L.SHOTS, `p1r2-${TAG}-${vp.name}-${name}.png`);
        // dpr=2 的手机档：CSS 视口 390x844，PNG 落盘是设备像素 780x1688（截图尺寸守卫按设备像素比）
        const s = await L.shot(sid, f, vp.w * (vp.dsf ?? 1), vp.h * (vp.dsf ?? 1));
        out.shots.push({ vp: vp.name, name, ...s });
        console.log(`[p1r2] ${vp.name} ${name} -> ${s.pngW}x${s.pngH} match=${s.match} ${s.bytes}B`);
        return s;
      };
      // 瞄准中：指着最下排的怪（真实鼠标按下+移动，不松手）
      const tgt = await L.evalJson(sid, "__bh.target()");
      if (SCENES.includes("aim")) {
        const p = await w2s(tgt.x, tgt.z);
        if (vp.touch) { await L.touch(sid, "touchStart", [{ x: p.x, y: p.y, id: 1, radiusX: 6, radiusY: 6, force: 1 }]); await L.touch(sid, "touchMove", [{ x: p.x, y: p.y, id: 1, radiusX: 6, radiusY: 6, force: 1 }]); }
        else { await L.mouse(sid, "mousePressed", p.x, p.y); await L.mouse(sid, "mouseMoved", p.x, p.y); }
        await L.sleep(600);
        await shot("aim");
        if (vp.touch) await L.touch(sid, "touchEnd", []); else await L.mouse(sid, "mouseReleased", vp.w * 0.5, vp.h * 1.3);
        await L.sleep(200);
      }
      // 拖动连拍：从右扫到左，每 5 步一张
      if (SCENES.includes("drag")) {
        await L.toAim(sid).catch(() => {});
        const A = await w2s(2.6, -6.0), B = await w2s(-2.6, -6.0);
        if (vp.touch) await L.touch(sid, "touchStart", [{ x: A.x, y: A.y, id: 1, radiusX: 6, radiusY: 6, force: 1 }]);
        else await L.mouse(sid, "mousePressed", A.x, A.y);
        let n = 0;
        for (let i = 1; i <= 20; i++) {
          const x = A.x + ((B.x - A.x) * i) / 20, y = A.y + ((B.y - A.y) * i) / 20;
          if (vp.touch) await L.touch(sid, "touchMove", [{ x, y, id: 1, radiusX: 6, radiusY: 6, force: 1 }]);
          else await L.mouse(sid, "mouseMoved", x, y);
          await L.sleep(40);
          if (i % 5 === 0) await shot(`drag-0${++n}`);
        }
        if (vp.touch) await L.touch(sid, "touchEnd", []); else await L.mouse(sid, "mouseReleased", vp.w * 0.5, vp.h * 1.3);
        await L.sleep(300);
      }
      // 发射后：球在飞
      if (SCENES.includes("fire")) {
        await L.toAim(sid).catch(() => {});
        const t2 = await L.evalJson(sid, "__bh.target()");
        if (t2) {
          const p = await w2s(t2.x, t2.z);
          if (vp.touch) { await L.touch(sid, "touchStart", [{ x: p.x, y: p.y, id: 1, radiusX: 6, radiusY: 6, force: 1 }]); await L.touch(sid, "touchMove", [{ x: p.x, y: p.y, id: 1, radiusX: 6, radiusY: 6, force: 1 }]); }
          else { await L.mouse(sid, "mousePressed", p.x, p.y); await L.mouse(sid, "mouseMoved", p.x, p.y); }
          await L.sleep(400);
          if (vp.touch) await L.touch(sid, "touchEnd", []); else await L.mouse(sid, "mouseReleased", p.x, p.y);
          await L.pollJson(sid, "__bh.state().flyingBalls", (v) => v > 0, { timeoutMs: 6000, intervalMs: 60, what: "balls flying" }).catch(() => {});
          await L.sleep(260);
          await shot("fire");
        }
      }
      const errs = await L.consoleErrors(sid);
      out.errors.push({ vp: vp.name, n: (errs || []).length, sample: (errs || []).slice(0, 3) });
    } catch (e) {
      out.errors.push({ vp: vp.name, fatal: e.message });
      console.error(`[p1r2] ${vp.name} FAILED: ${e.message}`);
    } finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
  }
  L.saveJson(`shots-${TAG}.json`, out);
  console.log(JSON.stringify({ tag: TAG, shots: out.shots.length, errors: out.errors }, null, 1));
  await L.bye(out.errors.some((e) => e.fatal) ? 1 : 0);
}
main().catch((e) => { console.error("[p1r2] fatal:", e?.stack || e); process.exit(1); });
