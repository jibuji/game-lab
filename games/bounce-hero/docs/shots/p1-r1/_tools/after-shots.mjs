#!/usr/bin/env node
// P1-R1 改后视觉取证：普通怪的预览 + BOSS 外侧三分之一（修复前瞄点会落到 boss 背后 1.0m 的那个位置）
// 用法：node docs/shots/p1-r1/_tools/after-shots.mjs
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJs, evalJson, waitFor, pollJson, sleep, screenshot, wake } from "../../../../tools/lib/cdp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const URL = process.env.P1_URL || "http://localhost:5173/";
async function ev(t, expr) { let last; for (let k = 0; k < 5; k++) { try { return await evalJson(t, expr); } catch (e) { last = e; await sleep(250); } } throw last; }
async function evRaw(t, expr) { let last; for (let k = 0; k < 5; k++) { try { return await evalJs(t, expr); } catch (e) { last = e; await sleep(250); } } throw last; }
const act = (t, e) => evRaw(t, `(() => { ${e}; return 'ok'; })()`);
const SAFE = ["heal", "vigor", "strong", "power", "multi", "crit", "rocket", "burn", "pierce", "freeze", "blast", "chain", "poison"];
async function toAim(t) {
  for (let k = 0; k < 12; k++) {
    let ph; try { ph = await ev(t, "__bh.state().phase"); } catch { await sleep(300); continue; }
    if (ph === "aim") return true;
    if (ph === "over" || ph === "win") { await ev(t, `__bh.startLevel(1)`); await sleep(1000); continue; }
    if (ph === "cards") { const s = await ev(t, "__bh.state()"); let b = 0, br = 1e9; (s.cards ?? []).forEach((c, i) => { const r = SAFE.indexOf(c); if (r >= 0 && r < br) { br = r; b = i; } }); await act(t, `__bh.pickCard(${b})`); await sleep(260); continue; }
    await sleep(300);
  }
  return false;
}
const RING_JS = `(() => { for (const o of __bh.ctx.objects.values()) { const p = o.primitive;
  if (p?.kind === "torus" && p.radius === 0.19 && o.material?.color === "#ffffff" && o.visible !== false) return { x: +(+o.feetPosition.x).toFixed(3), z: +(+o.feetPosition.z).toFixed(3) }; } return null; })()`;

const t = await openTab(URL);
const out = { shots: [] };
try {
  await wake(t);
  await waitFor(t, "!!(window.__bh && __bh.ready)", 30000, 250);
  // --- 1) 第 1 关普通怪
  await ev(t, `__bh.startLevel(1)`); await sleep(1200);
  await toAim(t);
  const mons = (await ev(t, "__bh.state()")).monsters.filter((m) => m.visible);
  if (mons.length) {
    const m = mons[Math.floor(mons.length / 2)];
    const sc = await ev(t, `__bh.worldToScreen({ x: ${m.x}, z: ${m.z} })`);
    await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${sc.u}, v: ${sc.v}, a: ${sc.a} })`);
    await act(t, `__bh.ctx.pushInput("aim", { p: "move", u: ${sc.u}, v: ${sc.v}, a: ${sc.a} })`);
    await sleep(450);
    const f1 = resolve(ROOT, "docs/shots/p1-r1/after-01-normal-monster.png");
    await screenshot(t, f1);
    out.shots.push({ name: "normal-monster", aimed: m, ring: await ev(t, RING_JS), file: f1 });
  }
  // --- 2) 第 10 波的 BOSS，瞄它外侧三分之一（修复前的坏点）
  await ev(t, `__bh.forceWave(10)`);
  await pollJson(t, "__bh.state().phase", (v) => v === "aim" || v === "fire" || v === "cards", { timeoutMs: 60000, intervalMs: 150, what: "wave10" });
  await toAim(t);
  // 多走几个回合让 boss 真的刷出来
  let boss = null;
  for (let k = 0; k < 14 && !boss; k++) {
    const st = await ev(t, "__bh.state()");
    if (st.phase === "over" || st.phase === "win") break;
    if (st.phase === "aim") {
      const b = (await ev(t, `(() => { const bs = [...__bh.ctx.self.state ? [] : []]; return null; })()`));
      void b;
      boss = await ev(t, `(() => { for (const o of __bh.ctx.objects.values()) {
        if (o.primitive?.kind === "scripted" && o.primitive.params?.kind === "boss") return { x: +o.feetPosition.x.toFixed(2), z: +o.feetPosition.z.toFixed(2) };
      } return null; })()`);
      if (!boss) {
        // 随便打一发推进回合
        const t2 = st.monsters.filter((m) => m.visible)[0];
        if (t2) { const sc2 = await ev(t, `__bh.worldToScreen({ x: ${t2.x}, z: ${t2.z} })`);
          await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${sc2.u}, v: ${sc2.v}, a: ${sc2.a} })`);
          await act(t, `__bh.ctx.pushInput("aim", { p: "up", u: ${sc2.u}, v: ${sc2.v}, a: ${sc2.a} })`); }
        await pollJson(t, "__bh.state().phase", (v) => v !== "fire", { timeoutMs: 90000, intervalMs: 150, what: "volley" });
        continue;
      }
    }
    await sleep(400);
  }
  out.boss = boss;
  if (boss) {
    // 瞄 boss 外侧三分之一：左 -0.7m（旧实现在这里认不出 boss）
    const bx = boss.x - 0.7, bz = boss.z;
    const sc = await ev(t, `__bh.worldToScreen({ x: ${bx}, z: ${bz} })`);
    await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${sc.u}, v: ${sc.v}, a: ${sc.a} })`);
    await act(t, `__bh.ctx.pushInput("aim", { p: "move", u: ${sc.u}, v: ${sc.v}, a: ${sc.a} })`);
    await sleep(450);
    const f2 = resolve(ROOT, "docs/shots/p1-r1/after-02-boss-outer-third.png");
    await screenshot(t, f2);
    out.shots.push({ name: "boss-outer-third", aimed: { x: bx, z: bz }, ring: await ev(t, RING_JS), file: f2,
      bossTrueFaceZ: +(boss.z + 0.92 + 0.14).toFixed(3) });
    await act(t, `__bh.ctx.pushInput("aim", { p: "up", u: 0.5, v: 1.35, a: ${sc.a} })`);
  }
  out.consoleErrors = await ev(t, "__bh.errors()");
  console.log(JSON.stringify(out, null, 1));
} finally { await closeTab(t).catch(() => {}); }
process.exit(0);
