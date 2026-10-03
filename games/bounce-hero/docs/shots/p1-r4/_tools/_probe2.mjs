#!/usr/bin/env node
// 探针 2：虚线左边那条软暗带到底挂在谁身上。依次藏掉「暗色描边子物体 / 虚线本体 / 两者」，
// 每档拍一张并在同一行打剖面 —— 三张一比就知道暗带跟谁走。
import { resolve } from "node:path";
import * as L from "./lib.mjs";
import { readPng } from "./png.mjs";
const vp = { w: 2208, h: 968, dsf: 1, mobile: false, touch: false };
await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
const t = await L.openGameTab(L.URL_, vp); const sid = t.sid;
const prof = (img, y) => { const px = (x) => { const i = (y * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; }; let s = ""; for (let x = 1116; x <= 1140; x++) s += x + ":" + px(x).join(",") + " "; return s; };
try {
  await L.boot(sid); await L.freshRun(sid, 1, 1);
  if (!(await L.toAim(sid))) throw new Error("no aim");
  const s = await L.evalJson(sid, `__bh.worldToScreen({x:0.4,z:-6.0})`);
  await L.mouse(sid, "mousePressed", s.u * vp.w, s.v * vp.h);
  await L.mouse(sid, "mouseMoved", s.u * vp.w, s.v * vp.h);
  await L.sleep(700);
  // 虚线在走（off = R.t*1.6 % 0.5，1.6 m/s）。两张图之间差 280ms 就是 27px，
  // 任何跨时刻的差分都会把「虚线挪了」当成「落影变了」。**先把游戏时钟停掉**再拍。
  await L.evalJson(sid, `__bh.setSpeed(0)`);
  await L.sleep(300);
  // 先在「全开」这一档找一根没有白线的间隙行，之后所有档都用**同一行**做差分 ——
  // 板面上有一条常驻的静态暗带（建筑/立柱投在地板上的），不固定行就没法把虚线自己的落影单独摘出来。
  const findGap = (img) => { for (let y = 470; y < 610; y++) { let n = 0; for (let x = 1110; x <= 1150; x++) { const i = (y * img.w + x) * 4; if (Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) >= 245) n++; } if (n === 0) return y; } return 540; };
  const cases = [
    ["all", ""],
    ["noUnder", `(() => { for (const o of __bh.ctx.objects.values()) if (o.parent && o.primitive?.kind === "box" && o.material?.transparent) o.visible = false; return 1; })()`],
    ["noDash", `(() => { for (const o of __bh.ctx.objects.values()) if (!o.parent && o.primitive?.kind === "box" && o.material?.emissiveIntensity === 1.5) o.visible = false; return 1; })()`],
    ["noBoth", `(() => { for (const o of __bh.ctx.objects.values()) if (o.primitive?.kind === "box" && ((o.parent && o.material?.transparent) || (!o.parent && o.material?.emissiveIntensity === 1.5))) o.visible = false; return 1; })()`],
  ];
  const dashOf = (img) => { for (let y = 440; y < 640; y++) { let n = 0; for (let x = 1110; x <= 1150; x++) { const i = (y * img.w + x) * 4; if (Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) >= 245) n++; } if (n >= 6) return y; } return 500; };
let FIXED = null;
  for (const [name, expr] of cases) {
    if (expr) await L.evalJs(sid, expr);
    await L.sleep(280);
    const f = resolve(L.SHOTS, `probe2-${name}.png`);
    await L.shot(sid, f, vp.w, vp.h);
    const img = readPng(f);
    // 每档都用**自己那张图**的虚线行与间隙行：藏掉描边会改变那一行的构成，跨图固定行没有意义
    const dr = dashOf(img), gr = findGap(img);
    if (FIXED == null) FIXED = gr;
    console.log(`\n[${name}] 本图虚线行 ${dr} 间隙行 ${gr}\n  dash ${prof(img, dr)}\n  gap  ${prof(img, gr)}`);
  }
  await L.evalJson(sid, `__bh.setSpeed(1)`);
} finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
await L.bye(0);
