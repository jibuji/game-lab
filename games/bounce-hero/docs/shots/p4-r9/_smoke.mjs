// P4-R5 · 冒烟：开页面、打一会，报控制台错误全文（不吞异常）。
import { openSession, sleep } from "./_lib.mjs";
const s = await openSession("http://localhost:5173/");
try {
  await s.bws.send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }, s.sid).catch(() => {});
  await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
  await sleep(500);
  await s.evalJson("__bh.startLevel(20)");
  await s.evalJson("__bh.setSpeed(1)");
  await s.evalJson("__bh.forceWave(9)");
  await sleep(800);
  for (let i = 0; i < 200; i++) {
    const st = await s.evalJson("(() => { const g = __bh.state(); return { phase: g.phase, combo: g.combo, kills: g.kills }; })()");
    if (st.phase === "cards") { await s.evalJson("__bh.pickCard(0)"); await sleep(80); continue; }
    if (st.phase === "aim") { await s.evalJson("__bh.demoStep()"); await sleep(50); continue; }
    await sleep(40);
  }
  const errs = await s.evalJson("__bh.errors()");
  console.log("errors:", errs.length);
  for (const e of errs.slice(0, 6)) console.log("  ", (e.kind || "") + ": " + String(e.msg).slice(0, 600));
  process.exit(errs.length ? 1 : 0);
} finally { await s.close().catch(() => {}); }
