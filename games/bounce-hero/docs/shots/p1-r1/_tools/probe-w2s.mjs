#!/usr/bin/env node
import { openTab, closeTab, evalJs, evalJson, waitFor, sleep, wake } from "../../../../tools/lib/cdp.mjs";
const t = await openTab("http://localhost:5173/");
try {
  await wake(t);
  await waitFor(t, "!!(window.__bh && __bh.ready)", 20000, 250);
  await sleep(800);
  console.log("inner:", JSON.stringify(await evalJson(t, "({w: innerWidth, h: innerHeight})")));
  console.log("w2s:", await evalJs(t, "JSON.stringify(__bh.worldToScreen({ x: -0.8, z: 2.2 }))"));
  console.log("w2s2:", await evalJs(t, "JSON.stringify(__bh.worldToScreen({ x: 0.9, z: -5.5 }))"));
  console.log("inline:", await evalJs(t, `JSON.stringify((() => {
    const a = innerWidth / innerHeight;
    const p = (x, z) => __bh.worldToScreen({ x, z });
    const A = p({ x: -0.8, z: 2.2 }), Bp = p({ x: 0.9, z: -5.5 });
    return { A, Bp, w: innerWidth, h: innerHeight };
  })())`));
} finally { await closeTab(t).catch(() => {}); }
process.exit(0);
