// a tall candy machine wall running along Z (top at local z -5.6, sharp point at +5.3), width 0.9; +X is the board side
import { box, face, softBox, cyl, disc } from "./_box.js";
export function geometry(ctx) {
  ctx.flat(); ctx.roughness(0.5);
  const W = 0.45, L0 = -5.6, L1 = 4.1, H = 1.0, TIP = 5.3, R = 0.06;
  // body + pointed tip
  const prism = (w, y0, y1, tip) => {
    box(ctx, -w, y0, L0, w, y1, L1);
    face(ctx, [-w, y1, L1], [0, y1, tip], [w, y1, L1], [0, y1, L1], [0, 1, 0]);
    face(ctx, [-w, y0, L1], [0, y0, tip], [0, y1, tip], [-w, y1, L1], [-1, 0, 1]);
    face(ctx, [w, y0, L1], [w, y1, L1], [0, y1, tip], [0, y0, tip], [1, 0, 1]);
  };
  ctx.color("oklch(0.33 0.1 250)"); prism(W, 0, H, TIP);
  ctx.color("oklch(0.78 0.11 220)"); prism(W + R, H, H + 0.08, TIP + 0.1);     // pale rim all round, tip included
  ctx.color("oklch(0.42 0.11 225)"); prism(W - 0.05, H + 0.08, H + 0.11, TIP - 0.05); // inset deck
  const D = H + 0.11;
  // inner side face: tall candy panels
  const side = ["oklch(0.62 0.22 305)", "oklch(0.72 0.14 195)", "oklch(0.86 0.17 90)", "oklch(0.62 0.22 305)", "oklch(0.75 0.19 150)"];
  for (let k = 0, z = L0 + 0.15; z < L1 - 0.5; k++) {
    const len = 0.55 + ((k * 53) % 4) * 0.18;
    ctx.color(side[k % side.length]); box(ctx, W, 0.18, z, W + 0.03, H - 0.12, z + len - 0.1);
    ctx.color("oklch(0.93 0.06 220)"); box(ctx, W + 0.005, H - 0.12, z + 0.02, W + 0.035, H - 0.075, z + len - 0.14); // gloss strip on the panel lip
    ctx.color("oklch(0.5 0.13 260)"); box(ctx, W + 0.005, 0.18, z + 0.02, W + 0.035, 0.24, z + len - 0.14);          // its foot shadow
    z += len;
  }
  ctx.color("oklch(0.62 0.22 305)"); for (let z = L0 + 0.3; z < L1; z += 1.1) box(ctx, -W - 0.03, 0.2, z, -W, H - 0.15, z + 0.55);
  // outer face: base grime, rivet dots and a scuff band so the wall isn't one flat slab
  ctx.color("oklch(0.24 0.06 255)"); box(ctx, -W - 0.035, 0, L0 + 0.05, -W - 0.005, 0.17, L1 - 0.05);
  box(ctx, W + 0.005, 0, L0 + 0.05, W + 0.035, 0.17, L1 - 0.05);
  ctx.color("oklch(0.28 0.08 255)");
  for (let z = L0 + 0.55; z < L1 - 0.4; z += 1.25) { box(ctx, -W - 0.045, 0.52, z, -W - 0.02, 0.6, z + 0.08); box(ctx, -W - 0.045, 0.52, z + 0.55, -W - 0.02, 0.6, z + 0.63); }
  ctx.color("oklch(0.4 0.11 250)"); box(ctx, -W - 0.04, 0.86, L0 + 0.1, -W - 0.01, 0.9, L1 - 0.4);   // scuff band
  // rim: alternating catch segments along the pale edge (格线变化)
  ctx.color("oklch(0.88 0.08 220)");
  for (let z = L0 + 0.25; z < L1 - 0.6; z += 0.9) {
    box(ctx, -W - R - 0.01, H + 0.075, z, -W + 0.03, H + 0.115, z + 0.34);
    box(ctx, W - 0.03, H + 0.075, z, W + R + 0.01, H + 0.115, z + 0.34);
  }
  // deck machinery: outer lane long purple / magenta blocks
  const outer = ["oklch(0.58 0.24 300)", "oklch(0.66 0.23 330)", "oklch(0.55 0.22 285)"];
  let z = L0 + 0.1, i = 0;
  while (z < L1 - 0.9) { const len = 0.9 + ((i * 37) % 3) * 0.5; ctx.color(outer[i % 3]); softBox(ctx, -0.2, D, z + len / 2, 0.26, 0.26 + (i % 2) * 0.1, len - 0.1, 0.06); z += len; i++; }
  // inner lane: yellow / orange / teal segments
  const inner = ["oklch(0.87 0.18 90)", "oklch(0.74 0.19 55)", "oklch(0.74 0.14 190)", "oklch(0.87 0.18 90)"];
  z = L0 + 0.2; i = 0;
  while (z < L1 - 1.3) { const len = 0.45 + ((i * 29) % 4) * 0.2; ctx.color(inner[i % 4]); softBox(ctx, 0.17, D, z + len / 2, 0.24, 0.18 + (i % 3) * 0.07, len - 0.08, 0.05); z += len; i++; }
  // teal pipe down the middle + amber/teal dials on the board side
  // （P7-R2 续作：5 个绿色圆环刻度盘也是「甜甜圈」来源之一，改为琥珀/青交替、只留深色环座）
  ctx.color("oklch(0.72 0.14 185)"); box(ctx, -0.04, D, L0 + 0.1, 0.02, D + 0.1, L1 - 0.8);
  for (let k = 0; k < 5; k++) {
    const zz = L0 + 0.9 + k * 1.85;
    ctx.color("oklch(0.3 0.06 200)"); disc(ctx, W + 0.02, 0.62, zz, 0.2, W, W + 0.07, 12);
    ctx.color(k % 2 ? "oklch(0.82 0.15 85)" : "oklch(0.78 0.14 195)"); disc(ctx, W + 0.07, 0.62, zz, 0.15, W + 0.07, W + 0.11, 12);
  }
  // two big pods near the tip: green and purple
  ctx.color("oklch(0.3 0.06 250)"); box(ctx, -0.4, D, 3.0, 0.4, D + 0.08, 3.85);
  ctx.color("oklch(0.72 0.22 145)"); cyl(ctx, 0.19, D + 0.08, 3.42, 0.18, 0.5, 14, 0.06);
  ctx.color("oklch(0.55 0.25 300)"); cyl(ctx, -0.19, D + 0.08, 3.42, 0.18, 0.5, 14, 0.06);
  ctx.emissive("oklch(0.9 0.2 145)"); ctx.color("oklch(0.9 0.2 145)"); cyl(ctx, 0.19, D + 0.58, 3.42, 0.1, 0.03, 10);
  ctx.emissive("oklch(0.8 0.2 310)"); ctx.color("oklch(0.8 0.2 310)"); cyl(ctx, -0.19, D + 0.58, 3.42, 0.1, 0.03, 10);
  ctx.emissive(null);
}
export function collider() { return null; }
