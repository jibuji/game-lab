#!/usr/bin/env node
// 探测2：S.dbg 的实际类型/内容
import { openTab, closeTab, evalJs, evalJson, waitFor, sleep, wake } from "../../../../tools/lib/cdp.mjs";

const t = await openTab("http://localhost:5173/");
try {
  await wake(t);
  await waitFor(t, "!!(window.__bh && __bh.ready)", 20000, 250);
  await sleep(900);
  await evalJson(t, '(() => { __bh.ctx.world.mode = "dev"; return 1; })()');
  await evalJson(t, "__bh.startLevel(1)");
  await sleep(600);
  const tgt = await evalJson(t, "__bh.target()");
  await evalJson(t, `__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
  await sleep(300);
  await evalJson(t, "__bh.fire()");
  let p = "";
  for (let i = 0; i < 120; i++) { p = await evalJson(t, "__bh.state().phase"); if (p === "aim" || p === "cards" || p === "over") break; await sleep(150); }
  console.log("final phase:", p);
  console.log("typeof dbg:", await evalJs(t, "typeof __bh.state().dbg"));
  console.log("dbg raw:", await evalJs(t, "String(JSON.stringify(__bh.state().dbg)).slice(0, 600)"));
  console.log("shots raw:", await evalJs(t, "String(JSON.stringify(__bh.state().shots)).slice(0, 900)"));
  console.log("errors:", JSON.stringify(await evalJson(t, "__bh.errors()")));
} finally { await closeTab(t).catch(() => {}); }

process.exit(0);
