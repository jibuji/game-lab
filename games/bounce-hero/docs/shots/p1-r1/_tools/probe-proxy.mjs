#!/usr/bin/env node
import { openTab, closeTab, evalJs, sleep } from "../../../../tools/lib/cdp.mjs";
const t = await openTab("http://localhost:5173/");
try {
  await sleep(1200);
  const tests = {
    literal: `JSON.stringify({u: 0.477, v: 0.571})`,
    flat: `JSON.stringify((() => { const o = {u: 0.477, v: 0.571, a: 2.28, w: 1472}; return o; })())`,
    nested: `JSON.stringify((() => { const o = {A: {u: 0.477, v: 0.571}, w: 1472}; return o; })())`,
    fromFn: `JSON.stringify((() => { const f = () => ({u: 0.477, v: 0.571}); return {A: f(), w: 1472}; })())`,
    viaBh: `JSON.stringify((() => { const f = (x, z) => __bh.worldToScreen({x, z}); return {A: f(-0.8, 2.2), w: innerWidth}; })())`,
    viaBhDirect: `JSON.stringify(__bh.worldToScreen({x: -0.8, z: 2.2}))`,
  };
  for (const [k, expr] of Object.entries(tests)) {
    console.log(k, "->", await evalJs(t, expr));
  }
} finally { await closeTab(t).catch(() => {}); }
process.exit(0);
