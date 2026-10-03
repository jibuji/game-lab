#!/usr/bin/env node
// 探测：ctx.world.mode 能否页面侧置为 dev（让 S.dbg/S.shots 遥测开启）——仅测试取证用，不改任何游戏文件
import { openTab, closeTab, evalJs, evalJson, waitFor, sleep, wake } from "../../../../tools/lib/cdp.mjs";

const t = await openTab("http://localhost:5173/");
try {
  await wake(t);
  await waitFor(t, "!!(window.__bh && __bh.ready)", 20000, 250);
  console.log("mode before:", await evalJson(t, "__bh.ctx.world.mode"));
  console.log("world keys:", JSON.stringify(await evalJson(t, "Object.keys(__bh.ctx.world)")));
  console.log("set ->", await evalJson(t, '(() => { __bh.ctx.world.mode = "dev"; return __bh.ctx.world.mode; })()'));
  await evalJson(t, "__bh.startLevel(1)");
  await sleep(600);
  const tgt = await evalJson(t, "__bh.target()");
  await evalJson(t, `__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
  await sleep(300);
  console.log("fire:", JSON.stringify(await evalJson(t, "__bh.fire()")));
  for (let i = 0; i < 100; i++) { const p = await evalJson(t, "__bh.state().phase"); if (p === "aim" || p === "cards" || p === "over") break; await sleep(150); }
  console.log("dbg:", JSON.stringify(await evalJson(t, "__bh.state().dbg")));
  console.log("shots:", JSON.stringify(await evalJson(t, "__bh.state().shots")));
  console.log("errors:", JSON.stringify(await evalJson(t, "__bh.errors()")));
} finally { await closeTab(t).catch(() => {}); }

process.exit(0);
