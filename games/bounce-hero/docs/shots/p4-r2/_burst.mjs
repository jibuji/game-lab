#!/usr/bin/env node
// 命中反馈「慢动作逐帧连拍」：把游戏速度压到 setSpeed(0.06)，整局在时间上拉长约 16 倍，
// 于是普通截图（往返 100-300ms）落到的相邻两帧只差 0.6%-1.8% 动画进度 —— 不用冻结渲染器
// （试过用 ctx.hitUntil 硬冻，Chrome 合成器会被反复 thaw/freeze 搞到重载），慢放反而稳。
//
// 产出：
//   burst/zoom-hit-NN.png   真·对局命中的逐帧特写（clip @2.4x），NN = 采样序号
//   burst/hit-NN.png        同一采样时刻的全帧
//   burst/manifest.json     每帧墙钟/ctx.timeScale/dmg/combo/kills/coins/活体粒子数 + emit 事件
//   burst/errors.json       本轮控制台报错
import { mkdirSync, writeFileSync, statSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, sleep } from "../../../tools/lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const OUT = resolve(HERE, "burst");
mkdirSync(OUT, { recursive: true });
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const SLOW = Number(process.env.P4_SLOW || 0.02); // 速度倍率（1 = 正常，越小越慢；直写 state 绕开 setSpeed 的 0.1 下限）
const PRE = Number(process.env.P4_PRE || 0);      // 命中前预拍张数
const POST = Number(process.env.P4_POST || 22);   // 命中后连拍张数

function browserWs() {
  const lines = readFileSync(process.env.LOCALAPPDATA + "/Google/Chrome/User Data/DevToolsActivePort", "utf8").trim().split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
  const st = { id: 0, pend: new Map() };
  ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && st.pend.has(msg.id)) { st.pend.get(msg.id)(msg); st.pend.delete(msg.id); } };
  st.send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++st.id;
    st.pend.set(i, (msg) => msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result));
    ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params }));
    setTimeout(() => { if (st.pend.has(i)) { st.pend.delete(i); rej(new Error("timeout " + method)); } }, 10000);
  });
  st.ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws error")); });
  st.close = () => { try { ws.close(); } catch {} };
  return st;
}

async function main() {
  let ok = false;
  const t = await openTab(URL);
  const bws = browserWs();
  const frames = [];
  try {
    await bws.ready;
    const a = await bws.send("Target.attachToTarget", { targetId: t, flatten: true });
    const sid = a.sessionId;
    await bws.send("Page.bringToFront", {}, sid).catch(() => {});
    await bws.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
    await bws.send("Page.enable", {}, sid).catch(() => {});
    await bws.send("Runtime.enable", {}, sid).catch(() => {});
    const raw = (expression) => bws.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sid);
    const evJson = async (expr) => { const v = await raw(`JSON.stringify(${expr})`); if (v.exceptionDetails) throw new Error("page: " + JSON.stringify(v.exceptionDetails).slice(0, 400)); return v.result?.value == null ? null : JSON.parse(v.result.value); };
    const waitFor = async (expr, ms = 25000, iv = 250) => { const t0 = Date.now(); for (;;) { const v = await raw(expr); if (!v.exceptionDetails && v.result?.value) return true; if (Date.now() - t0 > ms) throw new Error("waitFor timeout: " + expr); await sleep(iv); } };
    const grab = async (file, clip) => { const r = await bws.send("Page.captureScreenshot", clip ? { format: "png", clip } : { format: "png" }, sid); writeFileSync(file, Buffer.from(r.data, "base64")); return statSync(file).size; };

    await waitFor("!!(window.__bh && window.__bh.ready)");
    await evJson(`(() => { window.__ev = []; const orig = __bh.ctx.emit.bind(__bh.ctx); __bh.ctx.emit = (n, p) => { if (["hitstop","slowMo","screenShake","shockwave","screenFlash","fx","uiEvent"].includes(n)) window.__ev.push({ n, t: Math.round(performance.now()), dur: p?.duration ?? null, scale: p?.scale ?? null, intensity: p?.intensity ?? null, name: p?.name ?? null, pos: p?.position ? [+p.position.x.toFixed(2), +p.position.z.toFixed(2)] : null, kind: (p?.script || "").split("\\n")[0] || null }); return orig(n, p); }; return 1; })()`);
    await evJson("__bh.startLevel(1)");
    await evJson("__bh.setSpeed(1)");
    await evJson("__bh.forceWave(1)");        // 单波：不混连撞，干净一次命中
    await sleep(900);
    await evJson(`(() => { __bh.ctx.self.state.speed = ${SLOW}; return __bh.ctx.self.state.speed; })()`); // 直写 state 绕过 setSpeed 的 0.1 下限：0.02 = 50 倍慢放

    const tgt = await evJson("__bh.target()");
    if (!tgt) throw new Error("no monster");
    const sc = await evJson(`(() => { const s = __bh.worldToScreen({x:${tgt.x}, z:${tgt.z}}); return {u:s.u, v:s.v, w:innerWidth, h:innerHeight}; })()`);
    const px = Math.round(sc.u * sc.w), py = Math.round(sc.v * sc.h);
    const clip = { x: Math.max(0, Math.min(sc.w - 520, px - 260)), y: Math.max(0, Math.min(sc.h - 330, py - 210)), width: 520, height: 330, scale: 2.4 };
    console.log("[burst] target", JSON.stringify(tgt), "screen", px, py, "clip", JSON.stringify(clip), "speed", SLOW);

    await evJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await evJson("__bh.fire()");

    const snap = async (i) => {
      const s = await evJson("(() => { const s = __bh.state(); return { ts: +__bh.ctx.timeScale().toFixed(3), phase: s.phase, dmg: s.dmg, combo: s.combo, kills: s.kills, coins: s.coins, fly: s.flyingBalls, fx: window.__fx ? __fx.stats() : null, ms: Math.round(performance.now()) }; })()");
      const z = resolve(OUT, `zoom-hit-${String(i).padStart(2, "0")}.png`);
      const f = resolve(OUT, `hit-${String(i).padStart(2, "0")}.png`);
      const zb = await grab(z, clip);
      const fb = await grab(f, null);
      frames.push({ i, state: s, hit: rel(f), zoom: rel(z), fullBytes: fb, zoomBytes: zb });
      console.log("[burst]", String(i).padStart(2), "ts=" + s.ts, "dmg=" + s.dmg, "kills=" + s.kills, "coins=" + s.coins, "fx=" + JSON.stringify(s.fx));
      return s;
    };

    // 命中前：只读状态轻轮询；一旦 dmg>0（伤害结算那一帧）立刻开始连拍
    let i = 0, hitIdx = -1;
    const t0 = Date.now();
    let preShot = false;
    while (hitIdx < 0 && Date.now() - t0 < 120000) {
      const s = await evJson("(() => { const s = __bh.state(); return { dmg: s.dmg, kills: s.kills, phase: s.phase, fly: s.flyingBalls }; })()");
      if (s.dmg > 0 || s.kills > 0) { hitIdx = i; if (!preShot) { await snap(i++); preShot = true; } break; }
      if (!preShot && ++i > 400) break;
      await sleep(25);
    }
    for (let k = 0; k < POST; k++) { if (k > 0) await sleep(60); await snap(i++); }
    const evs = await evJson("window.__ev");
    writeFileSync(resolve(OUT, "manifest.json"), JSON.stringify({
      note: "慢动作逐帧连拍：setSpeed(" + SLOW + ") 把整局拉长后普通截图取样，相邻两帧只差约 1% 动画进度。hit-NN=全帧，zoom-hit-NN=命中点 clip@2.4x。ts=ctx.timeScale()，fx=window.__fx.stats() 活体粒子/冲击环数。",
      speed: SLOW, target: tgt, clip, hitSample: hitIdx, events: evs, frames,
    }, null, 2));
    const errs = await evJson("__bh.errors()");
    writeFileSync(resolve(OUT, "errors.json"), JSON.stringify({ total: errs.length, list: errs }, null, 2));
    console.log("[burst] shots:", frames.length, "hitSample:", hitIdx, "events:", evs.length, "errors:", errs.length);
    ok = frames.length >= 10;
  } catch (e) {
    console.error("[burst] fatal:", String(e).slice(0, 2000));
  } finally {
    bws.close();
    await closeTab(t).catch(() => {});
    process.exit(ok ? 0 : 1);
  }
}
main().catch((e) => { console.error("[burst] fatal:", e); process.exit(1); });
