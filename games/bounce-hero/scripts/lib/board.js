// the board's geometry and the fixed camera: one source for the game script, the camera rig and the HUD
export const B = {
  cols: 7, rows: 10,          // rows 0..9 are the field; a monster stepping to row 10 reaches the hero
  left: -3.5, right: 3.5,     // inner faces of the pillar walls
  top: -7.0,                  // the barrier's face: one open lane behind row 0 for balls to rattle in
  heroZ: 5.75,                // where the hero stands (on the crossing)
  returnZ: 5.45,              // a ball moving down past this line is home
  ballY: 0.35,
  half: 0.42,                 // a monster's collision half-size
};
export const colX = (c) => -3 + c;
export const rowZ = (r) => -5.5 + r;

// P7-R2: Z_TOP -8.9 -> -7.6 收紧上半取景（画面内容放大 ~7%、顶部更满）；底部 Z_BOT 不动，
// 斑马线/路障/英雄的收边不变。WIDTH 不动（窄视口仍由 WIDTH 定距，手机取景完全不变）。
// 契约说明：unproject/project 与 world.js 的相机都从 cameraPose 取位姿，改这里瞄准链路仍自洽；
// 改后已用 window.__bh.aimTo + 打靶实测验证（见 docs/logs/P7-r2.md）。
const PITCH = 70 * Math.PI / 180, FOV = 34, Z_TOP = -7.6, Z_BOT = 9.4, WIDTH = 8.9;
export function cameraPose(aspect) {
  const a = aspect > 0.2 ? aspect : 0.5625, t = Math.tan(FOV * Math.PI / 360);
  const H = (Z_BOT - Z_TOP) * Math.sin(PITCH);
  const d = Math.max(H / (2 * t), WIDTH / (2 * t * a));
  const target = { x: 0, y: 0, z: (Z_TOP + Z_BOT) / 2 };
  return { fov: FOV, target, eye: { x: 0, y: Math.sin(PITCH) * d, z: target.z + Math.cos(PITCH) * d } };
}
function basis(aspect) {
  const p = cameraPose(aspect);
  let f = { x: p.target.x - p.eye.x, y: p.target.y - p.eye.y, z: p.target.z - p.eye.z };
  const fl = Math.hypot(f.x, f.y, f.z); f = { x: f.x / fl, y: f.y / fl, z: f.z / fl };
  let r = { x: -f.z, y: 0, z: f.x }; const rl = Math.hypot(r.x, r.z); r = { x: r.x / rl, y: 0, z: r.z / rl };
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  return { ...p, f, r, u, th: Math.tan(p.fov * Math.PI / 360), a: aspect > 0.2 ? aspect : 0.5625 };
}
// screen (u,v in 0..1, v down) -> the point on the plane y = planeY
export function unproject(su, sv, aspect, planeY = B.ballY) {
  const k = basis(aspect), nx = 2 * su - 1, ny = 1 - 2 * sv;
  const d = { x: k.f.x + k.r.x * nx * k.th * k.a + k.u.x * ny * k.th, y: k.f.y + k.r.y * nx * k.th * k.a + k.u.y * ny * k.th, z: k.f.z + k.r.z * nx * k.th * k.a + k.u.z * ny * k.th };
  const t = (planeY - k.eye.y) / d.y;
  return { x: k.eye.x + d.x * t, y: planeY, z: k.eye.z + d.z * t };
}
// world -> screen (u,v in 0..1)
export function project(p, aspect) {
  const k = basis(aspect), v = { x: p.x - k.eye.x, y: (p.y ?? 0) - k.eye.y, z: p.z - k.eye.z };
  const x = v.x * k.r.x + v.y * k.r.y + v.z * k.r.z, y = v.x * k.u.x + v.y * k.u.y + v.z * k.u.z, z = v.x * k.f.x + v.y * k.f.y + v.z * k.f.z;
  return { u: (x / (z * k.th * k.a) + 1) / 2, v: (1 - y / (z * k.th)) / 2 };
}
