// the top of the board: hazard-striped barrier panels, a navy shop building behind with a purple roof and green roof units
// P7-R2 adds: 暗红檐口带（对标品的酒红檐边）、窗台线、墙基污渍、角柱、以及向两侧延伸的低层商铺翼楼
// （把画面顶角的空白浅蓝底收进街道立面，和左右侧楼连成一条街）。
import { box, softBox, cyl, face, stripesZ, barricade } from "./_box.js";
export function geometry(ctx) {
  ctx.flat(); ctx.roughness(0.6);
  // building
  const F = -6.9;
  ctx.color("oklch(0.3 0.085 245)"); box(ctx, -7, 0, -11, 7, 3.5, F);
  ctx.color("oklch(0.7 0.12 215)"); box(ctx, -7.05, 0, F, 7.05, 0.35, F + 0.08);                  // base band
  ctx.color("oklch(0.22 0.06 250)"); box(ctx, -7.02, 0, F + 0.08, 7.02, 0.3, F + 0.12);            // wall-base grime
  for (let row = 0; row < 3; row++) {                                                              // three storeys of grilles
    const y0 = 0.55 + row * 1.05, y1 = y0 + 0.75;
    for (let i = 0; i < 6; i++) {
      const x0 = -6.3 + i * 2.15, x1 = x0 + 1.75;
      ctx.color("oklch(0.72 0.12 212)"); box(ctx, x0 - 0.06, y0 - 0.06, F, x1 + 0.06, y1 + 0.06, F + 0.05);
      ctx.color("oklch(0.2 0.06 250)"); box(ctx, x0, y0, F + 0.05, x1, y1, F + 0.07);
      ctx.color("oklch(0.45 0.12 235)");
      for (let s = 0; s < 7; s++) { const sx = x0 + 0.1 + s * 0.24; box(ctx, sx, y0 + 0.05, F + 0.07, sx + 0.1, y1 - 0.05, F + 0.1); }
      ctx.color("oklch(0.82 0.1 215)"); box(ctx, x0 - 0.06, y0 - 0.12, F, x1 + 0.06, y0 - 0.06, F + 0.06); // sill catch-light
    }
  }
  // wine-red cornice belt across the facade (对标品顶部的暗红檐口，落在取景顶边下方一点)
  ctx.color("oklch(0.78 0.09 215)"); box(ctx, -7.06, 2.02, F, 7.06, 2.12, F + 0.1);                // sill line under the belt
  ctx.color("oklch(0.45 0.15 22)"); box(ctx, -7.1, 2.12, F, 7.1, 2.42, F + 0.14);                  // the belt
  ctx.color("oklch(0.56 0.17 22)"); box(ctx, -7.1, 2.42, F, 7.1, 2.5, F + 0.12);                   // its top lip
  ctx.color("oklch(0.26 0.07 250)");
  for (const x of [-6.75, -3.6, -0.45, 2.7, 5.85]) box(ctx, x - 0.16, 0.3, F + 0.02, x + 0.16, 3.5, F + 0.1); // pilaster strips
  ctx.color("oklch(0.45 0.16 355)"); box(ctx, -7.1, 3.5, -11.1, 7.1, 3.8, F + 0.12);                // purple roof parapet
  ctx.color("oklch(0.62 0.18 355)"); box(ctx, -7.1, 3.8, F - 0.08, 7.1, 3.86, F + 0.12);
  for (const [x, zz] of [[-5, -8], [-1.4, -8.4], [2.6, -7.9], [5.4, -8.6]]) {                     // green roof units
    ctx.color("oklch(0.3 0.06 200)"); box(ctx, x - 0.5, 3.5, zz - 0.5, x + 0.5, 3.62, zz + 0.5);
    ctx.color("oklch(0.72 0.2 150)"); cyl(ctx, x, 3.62, zz, 0.42, 0.35, 14, 0.08);
    ctx.color("oklch(0.35 0.08 170)"); cyl(ctx, x, 3.97, zz, 0.24, 0.02, 12);
  }
  ctx.color("oklch(0.72 0.13 195)"); for (const x of [-3.2, 0.8, 4.2]) softBox(ctx, x, 3.5, -9.6, 1.1, 0.45, 0.8, 0.06);
  // low shop wings on both sides: candy shopfronts under wine caps, closing the top corners of the frame
  for (const sx of [-1, 1]) {
    const X = (x) => sx * x;
    const wx0 = Math.min(X(6.95), X(10.3)), wx1 = Math.max(X(6.95), X(10.3));
    ctx.color("oklch(0.32 0.1 252)"); box(ctx, wx0, 0, -12.6, wx1, 2.8, F + 0.02);
    // shopfront bays painted on the +z face (the face the camera sees)
    const front = ["oklch(0.62 0.22 305)", "oklch(0.72 0.14 195)", "oklch(0.87 0.18 90)", "oklch(0.74 0.19 55)"];
    for (let i = 0; i < 4; i++) {
      const a0 = 7.12 + i * 0.82, a1 = a0 + 0.68;
      const x0 = Math.min(X(a0), X(a1)), x1 = Math.max(X(a0), X(a1));
      ctx.color("oklch(0.2 0.06 250)"); face(ctx, [x0, 0.35, F + 0.02], [x1, 0.35, F + 0.02], [x1, 1.5, F + 0.02], [x0, 1.5, F + 0.02], [0, 0, 1]); // dark opening
      ctx.color(front[i % 4]); face(ctx, [x0, 1.5, F + 0.02], [x1, 1.5, F + 0.02], [x1, 1.86, F + 0.02], [x0, 1.86, F + 0.02], [0, 0, 1]);          // panel over the opening
      ctx.color(i % 2 ? "oklch(0.96 0.015 220)" : "oklch(0.87 0.18 90)");
      face(ctx, [x0, 1.86, F + 0.02], [x1, 1.86, F + 0.02], [x1, 2.12, F + 0.36], [x0, 2.12, F + 0.36], [0, 0.4, 1]);                          // awning stripe
    }
    ctx.color("oklch(0.22 0.06 250)");
    for (const y of [0.35, 2.28]) face(ctx, [wx0 + 0.04, y, F + 0.02], [wx1 - 0.04, y, F + 0.02], [wx1 - 0.04, y + 0.1, F + 0.02], [wx0 + 0.04, y + 0.1, F + 0.02], [0, 0, 1]);
    // window bands on the -x face (the face that looks into the corridor)
    for (let i = 0; i < 4; i++) {
      const z0 = -12.1 + i * 1.32;
      ctx.color(front[(i + 1) % 4]);
      face(ctx, [X(6.95), 0.55, z0], [X(6.95), 0.55, z0 + 0.78], [X(6.95), 2.15, z0 + 0.78], [X(6.95), 2.15, z0], [-sx, 0, 0]);
      ctx.color("oklch(0.82 0.1 215)");
      face(ctx, [X(6.94), 2.15, z0], [X(6.94), 2.15, z0 + 0.78], [X(6.94), 2.26, z0 + 0.78], [X(6.94), 2.26, z0], [-sx, 0, 0]); // sill light
    }
    ctx.color("oklch(0.33 0.07 265)"); box(ctx, Math.min(X(6.85), X(10.4)), 2.8, -12.7, Math.max(X(6.85), X(10.4)), 3.02, F + 0.1); // muted plum cap（酒红只留给对岸主楼檐口）
    ctx.color("oklch(0.4 0.11 245)"); box(ctx, Math.min(X(6.9), X(10.35)), 3.02, -12.65, Math.max(X(6.9), X(10.35)), 3.14, F + 0.06);
    ctx.color("oklch(0.3 0.06 200)"); box(ctx, Math.min(X(8.1), X(9.1)), 3.14, -10.6, Math.max(X(8.1), X(9.1)), 3.3, -9.6); // roof kit base
    ctx.color("oklch(0.68 0.08 165)"); softBox(ctx, sx * 8.6, 3.3, -10.1, 0.9, 0.34, 0.8, 0.05); // sage AC unit（旧绿色圆环风扇，甜甜圈既视感）
  }
  // sidewalk strip + curb in front of the building
  ctx.color("oklch(0.9 0.03 228)"); box(ctx, -7, -0.03, F, 7, 0.03, -6.2);
  ctx.color("oklch(0.845 0.045 230)");
  for (const x of [-5.6, -2.8, 0, 2.8, 5.6]) box(ctx, x - 0.02, 0.03, F, x + 0.02, 0.035, -6.2);   // sidewalk joints
  for (let z = -6.8; z > -11; z -= 0.9) box(ctx, -7, 0.03, z - 0.02, 7, 0.035, z + 0.02);
  ctx.color("oklch(0.78 0.05 232)"); box(ctx, -7, -0.03, -6.35, 7, 0.02, -6.2);                    // AO line at the kerb
  // barrier: three white panels with dark hazard stripes, teal posts
  for (let p = 0; p < 3; p++) {
    const cx = -2.33 + p * 2.33, x0 = cx - 1.08, x1 = cx + 1.08;
    ctx.color("oklch(0.96 0.015 220)"); softBox(ctx, cx, 0.12, -6.35, 2.16, 0.56, 0.36, 0.05);
    ctx.color("oklch(0.26 0.06 240)"); stripesZ(ctx, x0 + 0.12, x1 - 0.12, 0.26, 0.56, -6.165, 0.16, 0.2);
    ctx.color("oklch(0.88 0.03 225)"); box(ctx, x0 + 0.12, 0.14, -6.16, x1 - 0.12, 0.19, -6.14);   // grime line on the panel foot
  }
  ctx.color("oklch(0.62 0.13 200)");
  for (const x of [-3.5, -1.17, 1.17, 3.5]) softBox(ctx, x, 0, -6.35, 0.22, 0.8, 0.44, 0.05);
  ctx.color("oklch(0.5 0.12 215)"); box(ctx, -3.6, 0, -6.55, 3.6, 0.12, -6.0);                    // foot rail
  // corner barricades outside the walls
  barricade(ctx, -5.4, -6.4, 1.6); barricade(ctx, 5.4, -6.4, 1.6);
}
export function collider() { return null; }
