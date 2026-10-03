import { update, onInput } from "../../scripts/game.js";
import { createCtx } from "./ctx.js";
import { createView } from "./world.js";
import { mountHud } from "./hud.js";
import { mountDebug } from "./debug.js";

const ctx = createCtx();
ctx.onInput = (input) => onInput(ctx, input);
const view = createView(document.getElementById("app"), ctx);
const hud = mountHud(ctx);
mountDebug(ctx, view, hud); // 调试钩子 window.__bh（测试基建，见 docs/testing.md）

const keys = { p: "pause", escape: "pause", f: "speed", r: "restart", h: "help" };
addEventListener("keydown", (e) => {
  const name = keys[e.key.toLowerCase()];
  if (!name) return;
  e.preventDefault();
  ctx.pushInput(name);
});
addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
// iOS Safari 的双指捏合缩放：viewport 的 maximum-scale=1 只挡双击缩放，捏合手势要单独拦，
// 否则游戏中场被页面缩放打断（local/index.html 里另有 -webkit-text-size-adjust 防止横屏字号膨胀）。
addEventListener("gesturestart", (e) => e.preventDefault());
addEventListener("gesturechange", (e) => e.preventDefault());

// ---- P11 手机多点误触护栏：一根手指拥有本轮瞄准，第二根手指不得打断 ----
// 手机的瞄准 pad（#aimpad）是全屏 pointer-events:auto 的，它的 down/move/up 直接改写瞄准方向并「松手发射」。
// 手指按住怪物的过程中，第二根手指（拇指搭在屏幕上、另一只手、或者口袋里的手）落在这块 pad 上，
// 会再触发一次 aimDown → 瞄准瞬间跳到那根手指的位置；那根手指抬起时又触发 aimUp → **提前把这一发打出去，
// 打向空气**。实测（docs/shots/p11-r1/touch-before.json 的 multi-touch-field）：误触 5 条 aim 输入、
// 1 次多余的 down、提前开火，整轮 0 伤害。
//
// 策略与鼠标路径完全兼容：只有 isPrimary 的第一根手指能驱动 pad，其余 pointer 事件在到达 pad 之前就被拦掉。
// 挂在 document 的**捕获**阶段（比 #aimpad 上的内联 onpointerdown 早），用 stopPropagation 而不是
// stopImmediatePropagation —— 只掐断往目标节点的传播，不动同一节点上的其它监听器。
// 只拦 pad，不拦 HUD 按钮：按钮上的误触是另一个问题（点错暂停键），由 ui.js 自己的语义决定，不在这里替它做主。
const AIM_PAD = "aimpad";
function ownsAim(e) {
  return e.target instanceof Element && e.target.id === AIM_PAD;
}
for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "lostpointercapture"]) {
  addEventListener(type, (e) => {
    if (e.isPrimary !== false || !ownsAim(e)) return;
    e.stopPropagation();
    e.preventDefault();
  }, true);
}

// ---- 主循环 ----
// ?perf=1 时把每帧四段耗时摊到 window.__perf，供 P11 的手机帧率取证拆分「JS 到底花在哪」；
// 默认不开，避免在发布路径上留下全局调试对象。
const PERF = new URLSearchParams(location.search).has("perf");
const phases = PERF ? (window.__perf = { update: 0, tick: 0, hud: 0, view: 0, n: 0, worst: 0, worstPhase: "" }) : null;

const err = document.getElementById("err");
let last = performance.now();
function frame(now) {
  const real = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dt = real * ctx.timeScale();
  try {
    const t0 = phases ? performance.now() : 0;
    update(ctx, dt);
    const t1 = phases ? performance.now() : 0;
    ctx.tick(dt);
    const t2 = phases ? performance.now() : 0;
    hud.sync();
    const t3 = phases ? performance.now() : 0;
    view.render(real);
    if (phases) {
      const t4 = performance.now();
      const seg = { update: t1 - t0, tick: t2 - t1, hud: t3 - t2, view: t4 - t3 };
      phases.update += seg.update; phases.tick += seg.tick; phases.hud += seg.hud; phases.view += seg.view;
      phases.n++;
      const tot = seg.update + seg.tick + seg.hud + seg.view;
      if (tot > phases.worst) {
        phases.worst = tot;
        phases.worstPhase = Object.entries(seg).sort((a, b) => b[1] - a[1])[0][0];
      }
    }
    err.style.display = "none";
  } catch (e) {
    console.error(e);
    err.style.display = "block";
    err.textContent = String(e?.stack || e);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);