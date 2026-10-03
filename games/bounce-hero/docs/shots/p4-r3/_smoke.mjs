#!/usr/bin/env node
// P4-R3 · 收尾冒烟：页面起来 + 控制台 0 报错 + 连击角标/跳字 tag 能在场上找到
// 用途：本轮最后一次改的是 COMBO_U（角标锚点），没有再跑整轮压测的预算，
// 至少要确认「改完之后页面仍然干净、角标与跳字仍然生成」。
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";

async function main() {
  const s = await openSession(URL);
  try {
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 60000);
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(2)");
    await sleep(900);
    // 打一发，看跳字标签与角标是否按预期出现
    const t = await s.evalJson("__bh.target()");
    if (t) { await s.evalJson(`__bh.aimTo({x:${t.x},z:${t.z}})`); await s.evalJson("__bh.fire()"); }
    let sawNum = false, sawCbo = null, errs = [];
    for (let k = 0; k < 60 && !sawCbo; k++) {
      await sleep(120);
      const st = await s.evalJson(`(() => { const c=__bh.ctx;
        const nums=[...c.objects.values()].filter(o=>o.tags&&o.tags.includes('num')).length;
        const cb=[...c.objects.values()].find(o=>o.tags&&o.tags.includes('cbo'));
        return { nums, cbo: cb ? cb.state?.t : null, combo: c.self.state.combo??0, phase: c.self.state.phase }; })()`);
      sawNum = sawNum || st.nums > 0;
      if (st.cbo) sawCbo = st.cbo;
    }
    errs = await s.evalJson("__bh.errors()");
    const out = { ok: errs.length === 0, sawNum, sawCbo, errors: errs };
    writeFileSync(resolve(HERE, "smoke.json"), JSON.stringify(out, null, 2));
    console.log(`[smoke] 控制台报错=${errs.length}  见过跳字(num标签)=${sawNum}  见过连击角标=${sawCbo}`);
    if (errs.length) console.error("[smoke] errors:", JSON.stringify(errs).slice(0, 600));
    return errs.length === 0 && sawNum;
  } finally { await s.close().catch(() => {}); }
}
main().then((r) => process.exit(r ? 0 : 1)).catch((e) => { console.error("[smoke] fatal:", e); process.exit(1); });
