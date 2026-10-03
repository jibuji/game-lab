// P7-r2 契约验证补件：__bh.worldToScreen / screenToWorld 往返 + aimTo 落点断言（真实签名：各收一个对象）
import { openTab, closeTab, evalJs, waitFor, sleep } from "../../../../tools/lib/cdp.mjs";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const t = await openTab("http://localhost:5173/");
try {
  await waitFor(t, "!!(window.__bh && window.__bh.ready)", 20000, 250);
  await evalJs(t, "__bh.startLevel(1)");
  await sleep(700);
  const r = JSON.parse(await evalJs(t, `JSON.stringify((() => {
    const out = { viewport: { w: innerWidth, h: innerHeight } };
    try {
      // 1) project -> unproject 往返（同一平面 y=ballY）
      const p = { x: 1.7, z: -3.2 };
      const s = __bh.worldToScreen(p);
      const back = __bh.screenToWorld({ u: s.u, v: s.v });
      out.roundtrip = { p, screen: s, back, err: Math.hypot(back.x - p.x, back.z - p.z) };
      out.roundtripOk = out.roundtrip.err < 1e-9;
      // 2) aimTo({x,z}) 的落点 === worldToScreen 投影（输入链自洽）
      const tg = __bh.target();
      const aim = __bh.aimTo({ x: tg.x, z: tg.z });
      const proj = __bh.worldToScreen({ x: tg.x, z: tg.z });
      out.aimSelfConsistent = Math.abs(aim.u - proj.u) < 1e-12 && Math.abs(aim.v - proj.v) < 1e-12;
      out.target = tg;
      out.aim = { u: aim.u, v: aim.v, a: aim.a, aimedAt: aim.aimedAt };
      // 3) 屏幕点 -> 世界 -> 屏幕 全链
      const w2 = __bh.screenToWorld({ u: 0.72, v: 0.63 });
      const s2 = __bh.worldToScreen(w2);
      out.screenLoop = { world: w2, back: s2, err: Math.hypot(s2.u - 0.72, s2.v - 0.63) };
      out.screenLoopOk = out.screenLoop.err < 1e-9;
    } catch (e) { out.threw = String((e && e.stack) || e).slice(0, 800); }
    return out;
  })())`));
  console.log(JSON.stringify(r, null, 2));
  await sleep(300);
  const errors = JSON.parse(await evalJs(t, "JSON.stringify(__bh.errors())"));
  console.log("consoleErrors =", errors.length);
  writeFileSync(resolve(HERE, "..", "after", "aim-contract.json"), JSON.stringify({ ...r, consoleErrors: errors.length }, null, 2));
} finally { await closeTab(t).catch(() => {}); }
