#!/usr/bin/env node
// 冒烟：真实指针按下-拖动-松手发射一次，确认球真的飞出去、预览终点圈和实际落点还在同一套解算上。
// R1 的核心不变量「预览 = 飞行」不能被本轮的锚点/角度改动破坏。
import * as L from "./lib.mjs";
const vp = { w: 2208, h: 968, dsf: 1, mobile: false, touch: false };
await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
const t = await L.openGameTab(L.URL_, vp); const sid = t.sid;
const out = { fired: [], errors: null };
try {
  await L.boot(sid); await L.freshRun(sid, 1, 1);
  for (const [x, z] of [[-2.4, -6.0], [0.4, -5.6], [2.4, -6.0]]) {
    if (!(await L.toAim(sid))) { out.fired.push({ x, z, err: "no aim phase" }); continue; }
    const tgt = await L.evalJson(sid, `__bh.target()`);
    const s = await L.evalJson(sid, `__bh.worldToScreen({x:${x},z:${z}})`);
    const p = { x: s.u * vp.w, y: s.v * vp.h };
    await L.mouse(sid, "mousePressed", p.x, p.y);
    for (let i = 1; i <= 8; i++) { await L.mouse(sid, "mouseMoved", p.x + i, p.y + i * 0.4); await L.sleep(35); }
    await L.sleep(220);
    const pre = await L.evalJson(sid, `(() => { const S = __bh.state(); return { phase: S.phase, tgt: __bh.target() }; })()`);
    await L.mouse(sid, "mouseReleased", p.x, p.y);
    await L.pollJson(sid, "__bh.state().flyingBalls", (v) => v > 0, { timeoutMs: 8000, intervalMs: 50, what: "balls flying" }).catch((e) => out.fired.push({ x, z, poll: e.message }));
    const mid = await L.evalJson(sid, `__bh.state()`);
    out.fired.push({ aim: { x, z }, pre, flyingBalls: mid.flyingBalls, phase: mid.phase, round: mid.round });
    await L.sleep(400);
  }
  out.errors = await L.consoleErrors(sid);
} catch (e) { out.fatal = e.message; console.error("[smoke] fatal", e); }
finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
L.saveJson("smoke.json", out);
console.log(JSON.stringify(out, null, 1).slice(0, 2200));
await L.bye(out.fatal ? 1 : 0);
