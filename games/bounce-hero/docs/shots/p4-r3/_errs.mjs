#!/usr/bin/env node
// P4-R3 · 控制台报错溯源：debug.js 的 ERROR 只存字符串，看不到「谁在报」。
// 这里在 debug.js 的包装之外再包一层 console.error，把 new Error().stack 一起收走，
// 再跑几轮真实命中，打印去重后的调用栈。产出 errors-trace.json。
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const INJECT = `(() => {
  if (!window.__bh) return -1;
  window.__stacks = [];
  const prev = console.error.bind(console);
  console.error = (...a) => { window.__stacks.push({ msg: a.map(x => String(x && x.message || x)).join(' ').slice(0,160), stack: (new Error().stack||'').split('\\n').slice(1,9).join(' | ') }); return prev(...a); };
  return 1;
})()`;

async function main() {
  let ok = false;
  const s = await openSession(URL);
  try {
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(6)");
    await sleep(800);
    await s.evalJson(INJECT);
    for (let v = 0; v < 4; v++) {
      for (let i = 0; i < 60; i++) {
        const p = await s.evalJson("__bh.state().phase");
        if (p === "cards") { await s.evalJson("__bh.pickCard(0)"); continue; }
        if (p === "aim") break;
        await sleep(80);
      }
      const t = await s.evalJson("__bh.target()");
      if (!t) break;
      await s.evalJson(`__bh.aimTo({x:${t.x},z:${t.z}})`);
      await s.evalJson("__bh.fire()");
      await sleep(2500);
    }
    await sleep(800);
    const st = await s.evalJson("window.__stacks");
    const uniq = new Map();
    for (const e of st) if (!uniq.has(e.stack)) uniq.set(e.stack, { count: 0, sample: e.msg });
    for (const e of st) uniq.get(e.stack).count++;
    const rows = [...uniq.entries()].map(([stack, v]) => ({ count: v.count, sample: v.sample, stack })).sort((a, b) => b.count - a.count);
    writeFileSync(resolve(HERE, "errors-trace.json"), JSON.stringify({ total: st.length, unique: rows.length, rows }, null, 2));
    for (const r of rows.slice(0, 6)) console.log(`[errs] x${r.count}  ${r.sample}\n        ${r.stack}\n`);
    console.log("[errs] total", st.length, "unique", rows.length);
    ok = true;
  } catch (e) { console.error("[errs] FATAL:", String(e && e.stack || e).slice(0, 900)); process.exitCode = 2; }
  finally { await s.close().catch(() => {}); }
  process.exit(ok ? 0 : 1);
}
main();
