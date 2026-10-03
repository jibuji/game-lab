#!/usr/bin/env node
// P1-R2 静态复核（不依赖 dev server）：把 game.js 的枪/瞄准几何按 board.js 的真相机投影成屏幕像素，
// 回答 critic 的三个像素问题：线尾在哪、可见枪口在哪、两者差多少；枪管转 a 时枪口在屏幕上走多远。
// 用法：node docs/shots/p1-r2/_tools/gunmath.mjs [W H] [aimDeg]
import { project } from "../../../../scripts/lib/board.js";
import { guard } from "./guard.mjs";

await guard("gunmath", async () => {
const W = +process.argv[2] || 2208, H = +process.argv[3] || 968;
const A = W / H;

// ---- game.js 的常量（逐字抄，改 game.js 时同步改这里） ----
const HERO_SIZE = 3.0, GUN_L = 2.7, GUN_W = 2.4;
const HANDS_Y = 1.45, HANDS_X = 0.4, GUN_BACK = 0.42;
const HERO_LEAN = 40, BALL_Y = 0.35, HERO_Z = 5.75 + 0.75;
const TAN_CAM = Math.tan(70 * Math.PI / 180);
const PITCH = HERO_LEAN * Math.PI / 180;
const c = GUN_L / 2 - GUN_BACK;              // 现在的 gunLocal：枪管尖端离支点的距离
const TIPMATH = GUN_L - GUN_BACK;            // 现在的 gunTip：同一个距离，两处不一致

const px = (p) => { const q = project({ x: p.x, y: p.y, z: p.z }, A); return { u: +q.u.toFixed(4), v: +q.v.toFixed(4), X: +(q.u * W).toFixed(1), Y: +(q.v * H).toFixed(1) }; };
// 卡面上「支点 + s 米」的 3D 点（s 沿枪管轴，向枪口为正）
const along = (s, a = 0) => ({ x: HANDS_X + Math.sin(a) * s, y: (HANDS_Y + Math.cos(a) * s) * Math.cos(PITCH), z: HERO_Z - (HANDS_Y + Math.cos(a) * s) * Math.sin(PITCH) });
// 沿相机视线投到球面高度（muzzle/pivot 用的那一步）
const toBall = (p) => ({ x: p.x, y: BALL_Y, z: p.z - (p.y - BALL_Y) / TAN_CAM });

const rows = [];
for (const a of [0, 3, 6, 9, 12].map((d) => (d * Math.PI) / 180)) {
  const hand = along(0, a), handB = toBall(hand);
  const drawn = along(c, a);            // 画出来的枪口（卡面顶端 = c 处）
  const far = along(TIPMATH, a);        // gunTip 假定的枪口
  const line0 = toBall(far);            // launchFrom 的线尾（沿 d 取 t=min((tip-pv)·d, reach-0.45)）
  rows.push({
    cardDeg: +(a * 180 / Math.PI).toFixed(2),
    hands: px(hand), drawnMuzzle: px(drawn), mathTip: px(far),
    lineTail: px(line0), heroTop: px(along(HERO_SIZE, 0)),
    // 屏幕角（从双手指向枪口），与瞄准线方向比较
    scrDeg_drawn: +(Math.atan2(px(drawn).X - px(hand).X, px(hand).Y - px(drawn).Y) * 180 / Math.PI).toFixed(2),
    scrDeg_tail: +(Math.atan2(px(line0).X - px(handB).X, px(handB).Y - px(line0).Y) * 180 / Math.PI).toFixed(2),
    gapTailToDrawnPx: +(px(handB).Y - px(line0).Y).toFixed(1),
    gapDrawnToTailPx: +(px(drawn).Y - px(line0).Y).toFixed(1),
    tailVsHelmetPx: +(px(along(HERO_SIZE, 0)).Y - px(line0).Y).toFixed(1),
  });
}
console.log(JSON.stringify({ viewport: [W, H], pxPerM_heroPlane: +((px(along(0, 0)).Y - px(along(1, 0)).Y)).toFixed(1), rows }, null, 1));
});
