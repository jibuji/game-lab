#!/usr/bin/env node
// P1-R2 回归 + HUD 取证：
//   (A) 预览终点(圈) vs 实际飞行第一接触点 —— launchFrom 改过（球从画出来的枪口出膛），
//       必须重验 R1 的核心不变量「预览说打哪 = 实际打哪」。走 dev 遥测（pred/end/real）。
//   (B) 左上「1/30」被关卡建筑压字的量化：HUD 与世界层的层叠关系 + 底板不透明度 + 对比度。
// 用法：node docs/shots/p1-r2/_tools\diag-regress.mjs --tag after --shots 8
import * as L from "./lib.mjs";
import { guard } from "./guard.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const TAG = arg("tag", "after"), N = +arg("shots", 8), W = +arg("w", 2208), H = +arg("h", 968);
const PTS = [[-3, -2.5], [0, -3.5], [3, -4.5], [0, -6.0], [3.45, -6.2], [-3.45, -6.2], [-3.45, -1.0], [3.45, -1.0], [0, -5.5], [2, -3.0]];

const vp = { w: W, h: H, dsf: 1, mobile: false, touch: false };
await guard("diag-regress", async () => {
await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
const t = await L.openGameTab(L.URL_, vp);
const sid = t.sid;
const out = { tag: TAG, viewport: [W, H], ring: [], hud: null, consoleErrors: null };
try {
  await L.boot(sid);
  await L.freshRun(sid, 1, 1);
  for (let i = 0; i < N; i++) {
    if (!(await L.toAim(sid))) { await L.evalJson(sid, "__bh.startLevel(1)"); await L.sleep(900); if (!(await L.toAim(sid))) break; }
    await L.evalJson(sid, '(() => { __bh.ctx.world.mode = "dev"; return 1; })()');
    const pt = PTS[i % PTS.length];
    const sc = await L.evalJson(sid, `__bh.worldToScreen({x:${pt[0]},z:${pt[1]}})`);
    if (!sc || !Number.isFinite(sc.u)) { out.ring.push({ i, skip: "offscreen" }); continue; }
    await L.mouse(sid, "mousePressed", sc.u * W, sc.v * H);
    await L.mouse(sid, "mouseMoved", sc.u * W, sc.v * H);
    await L.sleep(420);
    const fired = await (async () => { await L.mouse(sid, "mouseReleased", sc.u * W, sc.v * H); await L.sleep(150); return (await L.evalJson(sid, "__bh.state().phase")) === "fire"; })();
    await L.pollJson(sid, "__bh.state().phase", (v) => v !== "fire", { timeoutMs: 90000, intervalMs: 120, what: "volley end" }).catch(() => {});
    const st = await L.evalJson(sid, `({ phase: __bh.state().phase, rec: (__bh.ctx.self.state.shots ?? []).slice(-1)[0] ?? null })`);
    const r = st.rec;
    if (!r || !r.end || !r.real) { out.ring.push({ i, aimed: pt, fired, rec: null }); continue; }
    const d = (a, b) => (a && b ? +Math.hypot(a.x - b.x, a.z - b.z).toFixed(3) : null);
    out.ring.push({ i, aimed: pt, fired, end: r.end, real0: r.real[0], endVsReal0: d(r.end, r.real[0]),
      endVsNearestReal: +Math.min(...r.real.map((q) => Math.hypot(q.x - r.end.x, q.z - r.end.z))).toFixed(3),
      realN: r.real.length, predN: (r.pred ?? []).length });
  }
  // ---- (B) HUD 层叠与底板 ----
  out.hud = await L.evalJson(sid, `(() => {
    const host = document.getElementById('hud-host'), app = document.getElementById('app');
    const cv = app && app.querySelector('canvas');
    const plate = document.querySelector(".waveplate") || document.querySelector('[id^="round-"]');
    const cs = plate ? getComputedStyle(plate) : null;
    const hs = host ? getComputedStyle(host) : null, as = app ? getComputedStyle(app) : null, cs2 = cv ? getComputedStyle(cv) : null;
    const r = plate ? plate.getBoundingClientRect() : null;
    // 元素命中测试：把 waveplate 的中心点用 document.elementFromPoint 问一遍，看最上面是谁
    const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
    return {
      hudHostZ: hs && hs.zIndex, hudHostPos: hs && hs.position, appZ: as && as.zIndex, appPos: as && as.position, canvasZ: cs2 && cs2.zIndex,
      plateRect: r && { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) },
      plateBg: cs && cs.backgroundColor, plateOpacity: cs && cs.opacity, plateText: plate && (plate.textContent || "").trim(),
      topmostAtPlateCenter: hit && (hit.id || hit.className || hit.tagName),
      waveplateVarBg: getComputedStyle(document.documentElement).getPropertyValue('--plate'),
    };
  })()`);
  out.consoleErrors = await L.consoleErrors(sid);
  L.saveJson(`regress-${TAG}.json`, out);
  const errs = out.ring.map((r) => r.endVsNearestReal).filter((x) => x != null);
  console.log(JSON.stringify({
    tag: TAG, shots: out.ring.length,
    endVsReal_max: errs.length ? Math.max(...errs) : null, endVsReal_mean: errs.length ? +(errs.reduce((a, b) => a + b, 0) / errs.length).toFixed(4) : null,
    under5mm: errs.filter((e) => e <= 0.005).length, n: errs.length,
    rows: out.ring.map((r) => ({ aimed: r.aimed, end: r.end, e0: r.endVsReal0, eN: r.endVsNearestReal })),
    hud: out.hud, consoleErrors: (out.consoleErrors || []).length,
  }, null, 1));
  await L.bye(0);
} finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
});
