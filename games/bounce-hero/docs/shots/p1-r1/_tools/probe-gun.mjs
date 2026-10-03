#!/usr/bin/env node
// 探测3：不同瞄准点的枪管 roll + 预览路径首段方向（诊断 settled 帧里枪口朝向反了的异常）
import { openTab, closeTab, evalJson, waitFor, sleep, wake, act } from "./lib2.mjs";

const t = await openTab("http://localhost:5173/");
try {
  await wake(t);
  await waitFor(t, "!!(window.__bh && __bh.ready)", 20000, 250);
  await sleep(800);
  await evalJson(t, "__bh.startLevel(1)");
  await sleep(900);
  // 一组世界瞄准点：左墙边、左中、正上、右中、右墙边、贴英雄左、贴英雄右、极浅角
  const pts = [
    { name: "far-left-wall", x: -3.3, z: -6.5 },
    { name: "mid-left", x: -2.0, z: -4.0 },
    { name: "straight-up", x: 0.0, z: -6.8 },
    { name: "mid-right", x: 2.0, z: -4.0 },
    { name: "far-right-wall", x: 3.3, z: -6.5 },
    { name: "shallow-right", x: 3.36, z: 4.4 },
    { name: "shallow-left", x: -3.36, z: 4.4 },
    { name: "top-right", x: 1.4, z: -6.0 },
  ];
  const out = [];
  for (const p of pts) {
    await evalJson(t, `__bh.aimTo({x:${p.x},z:${p.z}})`);
    await sleep(380);
    const r = await evalJson(t, `(() => {
      let gun = null, hero = null; const dots = [];
      for (const o of __bh.ctx.objects.values()) {
        if (o.sprite?.texture?.includes("value.e612f29")) gun = o;
        if (o.sprite?.texture?.includes("value.0cb315f9")) hero = o;
        if (o.primitive?.kind === "box" && o.primitive.width === 0.14 && o.visible !== false) dots.push(o);
      }
      const dp = dots.map(d => [+d.feetPosition.x.toFixed(2), +d.feetPosition.z.toFixed(2)]);
      // dots 按路径序：0 = 出发点；首段方向 = dots[2]-dots[0]
      const head = dp.length >= 3 ? +(Math.atan2(dp[2][0] - dp[0][0], -(dp[2][1] - dp[0][1])) * 180 / Math.PI).toFixed(1) : null;
      return {
        gunRoll: gun ? +((gun.rotation?.roll ?? 0)).toFixed(1) : null,
        gunPos: gun ? [+gun.feetPosition.x.toFixed(2), +gun.feetPosition.y.toFixed(2)] : null,
        heroPitch: hero ? hero.rotation?.pitch : null,
        nDots: dp.length, first: dp[0] ?? null, headDegFromUp: head,
      };
    })()`);
    out.push({ aim: p, ...r });
  }
  console.log(JSON.stringify(out, null, 1));
  console.log("errors:", JSON.stringify(await evalJson(t, "__bh.errors()")));
} finally { await closeTab(t).catch(() => {}); }
process.exit(0);
