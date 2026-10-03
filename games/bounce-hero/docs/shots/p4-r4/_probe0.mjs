#!/usr/bin/env node
// 临时探针：看页面里 __bh / __fx / ctx 的真实形状（诊断用，不是取证脚本）
import { openSession, sleep } from "./_lib.mjs";
async function main() {
  const s = await openSession("http://localhost:5173/");
  try {
    const r = await s.evalJs("({ bh: typeof window.__bh, keys: window.__bh ? Object.keys(window.__bh) : null, fx: typeof window.__fx })");
    console.log(JSON.stringify(r).slice(0, 800));
    const e = await s.evalJs("JSON.stringify({ hasCtx: !!(window.__bh && window.__bh.ctx), objs: window.__bh && window.__bh.ctx ? window.__bh.ctx.objects.size : -1 })");
    console.log(JSON.stringify(e).slice(0, 500));
  } finally { await s.close().catch(() => {}); }
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(2); });
