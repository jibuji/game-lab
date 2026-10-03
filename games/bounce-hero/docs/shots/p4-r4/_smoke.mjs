#!/usr/bin/env node
// P4-R4 收尾冒烟：真实对局跑若干秒，确认 0 控制台错误 + 新图集（16 格）没有打破任何东西
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "smoke");
mkdirSync(OUT, { recursive: true });

async function main() {
  const s = await openSession("http://localhost:5173/");
  const log = { phases: [], viewports: [] };
  let ok = false;
  try {
    for (const vp of [{ n: "desktop_2208x968", w: 2208, h: 968 }, { n: "phone_390x844", w: 390, h: 844, m: true }]) {
      await s.bws.send("Emulation.setDeviceMetricsOverride", { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: !!vp.m, screenWidth: vp.w, screenHeight: vp.h }, s.sid).catch(() => {});
      await s.waitFor("!!(window.__bh && window.__bh.ready)", 60000);
      await sleep(700);
      const errs0 = await s.evalJson("__bh.errors().length");
      await s.evalJson("__bh.startLevel(1)");
      await s.evalJson("__bh.setSpeed(2)");
      await s.evalJson("__bh.forceWave(4)");
      await sleep(900);
      // 打若干轮，直到没有「要出牌」的提示为止；中途处理选卡
      const t0 = Date.now();
      let fired = 0;
      while (Date.now() - t0 < 70000) {
        const st = await s.evalJson("__bh.state()").catch(() => null);
        if (!st) throw new Error("page gone @ " + vp.n);
        if (st.phase === "cards") { await s.evalJson("__bh.pickCard(0)"); await sleep(200); continue; }
        if (st.phase === "over" || st.phase === "win") break;
        if (st.phase === "aim") {
          const t = await s.evalJson("__bh.target()").catch(() => null);
          if (t) { await s.evalJson(`__bh.aimTo({x:${t.x},z:${t.z}})`); await s.evalJson("__bh.fire()"); fired++; }
          await sleep(150);
          continue;
        }
        await sleep(220);
      }
      const fin = await s.evalJson("__bh.state()");
      const errs = await s.evalJson("__bh.errors()");
      const fxStats = await s.evalJson("window.__fx ? __fx.stats() : null");
      await s.grab(resolve(OUT, `${vp.n}.png`), null);
      log.viewports.push({ viewport: vp.n, fired, round: fin.round, kills: fin.kills, dmg: fin.dmg, comboMax: fin.bestCombo, phase: fin.phase, errorsBefore: errs0, errorsAfter: errs.length, errorList: errs.slice(0, 4), fxStats, file: `smoke/${vp.n}.png` });
      console.log(`  ${vp.n.padEnd(18)} 开火 ${fired} 次 轮次=${fin.round} 杀=${fin.kills} 伤害=${fin.dmg} 最高连击=${fin.bestCombo} 阶段=${fin.phase} 控制台错误 ${errs0}→${errs.length}`);
      if (errs.length) console.log("   ", JSON.stringify(errs.slice(0, 3)).slice(0, 700));
    }
    ok = log.viewports.every((v) => v.errorsAfter === 0 && v.fired > 0);
  } catch (e) {
    console.error("[smoke] FATAL:", String(e && e.stack || e).slice(0, 1200));
    log.fatal = String(e && e.stack || e).slice(0, 1000);
  } finally {
    await s.close().catch(() => {});
  }
  writeFileSync(resolve(OUT, "smoke.json"), JSON.stringify(log, null, 2));
  process.exit(ok ? 0 : 1);
}
main();
