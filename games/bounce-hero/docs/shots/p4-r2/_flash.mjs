#!/usr/bin/env node
// 爆闪定格取证：直接走生产事件通道 emit SPARK_CRIT/SPARK + shockwave，随后立即代理截图。
// 粒子按真实时间飞 0.1-0.34s，截图往返 50-200ms——多轮尝试，命中爆闪/双环的一帧留档。
import { mkdirSync, writeFileSync, statSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJson, evalJs, waitFor, sleep, screenshot } from "../../../tools/lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const SHOTS = resolve(HERE, "flash");
mkdirSync(SHOTS, { recursive: true });

// 浏览器级 WS：把 tab 置前（后台 tab rAF 暂停，startLevel 从菜单推不进去）
function browserWs() {
  const lines = readFileSync(process.env.LOCALAPPDATA + "/Google/Chrome/User Data/DevToolsActivePort", "utf8").trim().split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
  const st = { id: 0, pend: new Map() };
  ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && st.pend.has(msg.id)) { st.pend.get(msg.id)(msg); st.pend.delete(msg.id); } };
  st.send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++st.id;
    st.pend.set(i, (msg) => msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result));
    ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params }));
    setTimeout(() => { if (st.pend.has(i)) { st.pend.delete(i); rej(new Error("timeout " + method)); } }, 8000);
  });
  st.ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws error")); });
  st.close = () => { try { ws.close(); } catch {} };
  return st;
}

async function main() {
  let ok = false;
  const t = await openTab(URL);
  const bws = browserWs();
  try {
    await bws.ready;
    const a = await bws.send("Target.attachToTarget", { targetId: t, flatten: true });
    const sid = a.sessionId;
    // 窗口恢复舞步：挂机已久的 Chrome 窗口会进入「visible 但合成器节流 ~25fps」退化态，
    // min→normal→置前 强制刷新合成器（实测 25→56fps）；不修的话截图/抓帧全是滞后帧
    try {
      const w = await bws.send("Browser.getWindowForTarget", { targetId: t });
      await bws.send("Browser.setWindowBounds", { windowId: w.windowId, bounds: { windowState: "minimized" } }).catch(() => {});
      await sleep(300);
      await bws.send("Browser.setWindowBounds", { windowId: w.windowId, bounds: { windowState: "normal" } });
    } catch (e) { console.log("[flash] window dance skipped:", String(e).slice(0, 100)); }
    await bws.send("Page.bringToFront", {}, sid).catch(() => {});
    await bws.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
    await waitFor(t, "!!(window.__bh && window.__bh.ready)", 20000, 250);
    const boot = await evalJson(t, `(() => { try { return { ok: !!__bh.startLevel(1) }; } catch (e) { return { err: String(e?.stack || e).slice(0, 500) }; } })()`);
    if (!boot.ok) throw new Error("startLevel failed: " + boot.err);
    await evalJson(t, "__bh.setSpeed(1)");
    await sleep(600);
    const tgt = await evalJson(t, "__bh.target()");
    if (!tgt) throw new Error("no monster");
    // 卡在 aim 阶段不让世界推进：暂停怪物下压，画面稳定可反复触发
    await evalJson(t, `__bh.aimTo({x:${tgt.x},z:${tgt.z}})`).catch(() => {});

    // SPARK 常量在模块作用域，页面里拿不到——从 game.js 复制逐字相同的 DSL 文本（同一执行器解析 = 生产效果）
    const SPARK = `fx
pop spark burst=12..16 life=.2..0.34 v=<%n|0,0,1>*(4..6.5)+sdir()*(1.2..2) size=.1..0.17 spin=-7..7 acc=drag(2) col=<1,.66,.12>><.72,.36,.05> a=1>0 rot=$age*$spin r=sprite(ember,alpha)
pop core burst=6..8 life=.14..0.24 v=sdir()*(2..3.5)+up(1) size=.06..0.1 acc=drag(2.5) col=hdr(6,5.2,2.2)>hdr(3,1.4,.25) a=1>0 r=sprite(ember,add,velocity,.02)
pop bolt burst=6..8 life=.25..0.42 v=sdir()*(2.5..4.5)+up(1) size=.08..0.13 acc=drag(2) col=<1,.78,.28>><.85,.45,.08> a=.95>0 r=sprite(soft-disc,alpha)
pop streak burst=4..6 life=.12..0.18 v=sdir()*(7..10) size=.07..0.11 acc=drag(2) col=<.4,.48,.62> a=.85>0 r=sprite(ember,alpha,velocity,.02)
pop chip burst=4..6 life=.25..0.4 v=<%n|0,0,1>*(1.5..3)+sdir()*(1..2)+up(1.5) size=.08..0.13 spin=-9..9 acc=grav()*1.4+drag(.8) col=<%c|.42,.78,.32> a=1>0 rot=$age*$spin r=sprite(chip,alpha)
pop ring burst=1 life=.17 size=1.5 sz=$size*(.35>1) col=hdr(3.4,3.2,2.6) a=.9>0 r=sprite(ring,add)
pop ring2 burst=1 life=.1 size=.8 sz=$size*(.5>1.15) col=hdr(5,5,4.4) a=1>0 r=sprite(ring,add)
pop flash burst=1 life=.16 size=1.15 sz=$size*(.55>1.5) col=hdr(6,5.6,4.8) a=1>0 rot=0..6.28 r=sprite(star,add)`;
    const SPARK_CRIT = SPARK + `
pop star burst=10..14 life=.26..0.44 v=sdir()*(4..7) size=.11..0.18 spin=-8..8 acc=drag(2.2) col=<.92,.2,.85>><.5,.1,.5> a=1>0 rot=$age*$spin r=sprite(ember,alpha)
pop flare burst=1 life=.2 size=2.6 sz=$size*(.4>1.35) col=hdr(5,2.6,4.6) a=.95>0 rot=0..6.28 r=sprite(star,add)
pop streak burst=8..10 life=.14..0.24 v=sdir()*(7..10) size=.08..0.13 acc=drag(2.2) col=<.55,.2,.62> a=.9>0 r=sprite(ember,alpha,velocity,.02)`;

    const fireLoop = (crit, ms) => evalJs(t, `(() => {
      const ctx = __bh.ctx, p = { x: ${tgt.x}, y: 0.55, z: ${tgt.z} }, n = { x: 0, y: 0, z: 1 }, c = { x: 0.5, y: 0.92, z: 0.4 };
      const script = ${JSON.stringify(crit ? SPARK_CRIT : SPARK)};
      const once = () => {
        ctx.emit("fx", { position: p, script, params: { n, c } });
        ctx.emit("shockwave", { position: { x: p.x, y: 0.35, z: p.z }, speed: 9, thickness: 0.5, intensity: ${crit ? "0.55" : "0.22"} });
      };
      clearInterval(__bh.__burstT);
      once();
      __bh.__burstT = setInterval(once, 120);            // 连发：截图往返 > 特效寿命，窗口内必然有活体粒子
      setTimeout(() => clearInterval(__bh.__burstT), ${ms});
      return 1;
    })()`);

    let got = 0;
    for (let i = 0; i < 6 && got < 4; i++) {
      const crit = i % 2 === 1;
      await fireLoop(crit, 1600);
      const file = resolve(SHOTS, `burst-${String(i).padStart(2, "0")}${crit ? "-crit" : ""}.png`);
      try { await sleep(90 + Math.random() * 120); await screenshot(t, file); if (statSync(file).size > 10000) got++; } catch (e) { console.log("[flash] shot fail:", String(e).slice(0, 120)); }
      await sleep(1200); // 等上一轮粒子散尽
    }
    console.log("[flash] captured", got, "frames ->", "docs/shots/p4-r2/flash/");
    ok = got > 0;
  } catch (e) {
    console.error("[flash] fatal:", e);
  } finally {
    bws.close();
    await closeTab(t).catch(() => {});
    process.exit(ok ? 0 : 1);
  }
}
main().catch((e) => { console.error("[flash] fatal:", e); process.exit(1); });
