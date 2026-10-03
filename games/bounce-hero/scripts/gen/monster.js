// a chunky block monster, feet at y 0, face toward +Z (the camera). params.kind: "green" | "blue"
// the mesh is sheared (top leans back) so the face tilts up toward the high camera and reads like a sticker
import { box, softBox, sheared } from "./_box.js";
export function geometry(ctx0) {
  const kind = ctx0.params.kind, sup = kind === "super", blue = kind === "blue" || sup;
  const ctx = sheared(ctx0, 0.8);
  ctx.flat(); ctx.roughness(0.55);
  const F = 0.4; // front plane
  if (kind === "heal") { // 补血怪: a soft pink jelly with a white medic cross and rosy cheeks
    ctx.color("oklch(0.6 0.16 0)"); softBox(ctx, 0, 0, 0, 0.84, 0.12, 0.84, 0.03);
    ctx.color("oklch(0.8 0.14 355)"); softBox(ctx, 0, 0.1, 0, 0.8, 0.54, 0.8, 0.14);
    ctx.color("oklch(0.9 0.08 355)"); softBox(ctx, -0.05, 0.64, -0.06, 0.46, 0.04, 0.4, 0.02);
    ctx.emissive("oklch(0.98 0.02 150)"); ctx.color("oklch(0.98 0.02 150)");
    box(ctx, -0.07, 0.42, F, 0.07, 0.62, F + 0.03); box(ctx, -0.17, 0.47, F, 0.17, 0.57, F + 0.03); ctx.emissive(null);
    ctx.color("oklch(0.72 0.2 145)"); box(ctx, -0.045, 0.45, F + 0.03, 0.045, 0.59, F + 0.04); box(ctx, -0.14, 0.495, F + 0.03, 0.14, 0.545, F + 0.04);
    ctx.color("oklch(0.16 0.03 260)"); box(ctx, -0.3, 0.3, F, -0.2, 0.4, F + 0.03); box(ctx, 0.2, 0.3, F, 0.3, 0.4, F + 0.03);
    ctx.color("oklch(0.66 0.2 10)"); box(ctx, -0.36, 0.22, F, -0.24, 0.27, F + 0.02); box(ctx, 0.24, 0.22, F, 0.36, 0.27, F + 0.02);
    ctx.color("oklch(0.35 0.1 10)"); box(ctx, -0.1, 0.18, F, 0.1, 0.24, F + 0.02);
    ctx.color("oklch(0.72 0.2 145)"); softBox(ctx, 0.14, 0.64, 0.05, 0.1, 0.14, 0.06, 0.02); softBox(ctx, 0.22, 0.72, 0.05, 0.16, 0.08, 0.06, 0.02); // a leaf sprout
    return;
  }
  if (kind === "boss") { // BOSS: a horned crimson tyrant block, gold crown, burning eyes, a fanged maw; drawn at 1 cell and scaled 2.1x
    ctx.color("oklch(0.28 0.1 20)"); softBox(ctx, 0, 0, 0, 0.86, 0.13, 0.86, 0.03);
    ctx.color("oklch(0.5 0.2 22)"); softBox(ctx, 0, 0.11, 0, 0.82, 0.6, 0.82, 0.1);
    ctx.color("oklch(0.6 0.2 25)"); softBox(ctx, -0.03, 0.7, -0.05, 0.56, 0.04, 0.5, 0.02);
    ctx.color("oklch(0.36 0.14 20)"); box(ctx, -0.41, 0.2, 0.3, -0.36, 0.55, 0.41); box(ctx, 0.36, 0.2, 0.3, 0.41, 0.55, 0.41); // scarred cheek plates
    box(ctx, -0.2, 0.62, 0.1, 0.05, 0.64, 0.3); box(ctx, 0.12, 0.55, F, 0.3, 0.58, F + 0.005);
    ctx.color("oklch(0.14 0.03 20)"); box(ctx, -0.35, 0.36, F, 0.35, 0.6, F + 0.025); // eye band
    ctx.emissive("oklch(0.85 0.2 85)"); ctx.color("oklch(0.9 0.18 90)");
    box(ctx, -0.29, 0.41, F + 0.025, -0.08, 0.52, F + 0.04); box(ctx, 0.08, 0.41, F + 0.025, 0.29, 0.52, F + 0.04); ctx.emissive(null);
    ctx.color("oklch(0.12 0.02 20)"); box(ctx, -0.32, 0.53, F + 0.04, -0.06, 0.59, F + 0.05); box(ctx, 0.06, 0.53, F + 0.04, 0.32, 0.59, F + 0.05); // brows cut down in a scowl
    box(ctx, -0.3, 0.14, F, 0.3, 0.32, F + 0.02); // the maw
    ctx.color("oklch(0.96 0.02 90)");
    for (const x of [-0.26, -0.13, 0.0, 0.13]) box(ctx, x, 0.25, F + 0.02, x + 0.08, 0.32, F + 0.03);
    for (const x of [-0.2, -0.06, 0.08]) box(ctx, x, 0.14, F + 0.02, x + 0.08, 0.2, F + 0.03);
    ctx.color("oklch(0.9 0.04 80)"); // curled horns
    softBox(ctx, -0.42, 0.62, 0.05, 0.14, 0.14, 0.14, 0.03); softBox(ctx, -0.52, 0.74, 0.05, 0.1, 0.16, 0.1, 0.03); softBox(ctx, -0.55, 0.88, 0.03, 0.07, 0.12, 0.07, 0.02);
    softBox(ctx, 0.42, 0.62, 0.05, 0.14, 0.14, 0.14, 0.03); softBox(ctx, 0.52, 0.74, 0.05, 0.1, 0.16, 0.1, 0.03); softBox(ctx, 0.55, 0.88, 0.03, 0.07, 0.12, 0.07, 0.02);
    ctx.color("oklch(0.8 0.16 85)"); softBox(ctx, 0, 0.72, 0, 0.5, 0.07, 0.5, 0.02); // crown
    for (const [x, h] of [[-0.19, 0.14], [0, 0.2], [0.19, 0.14]]) softBox(ctx, x, 0.78, 0.2, 0.1, h, 0.08, 0.02);
    ctx.emissive("oklch(0.6 0.25 25)"); ctx.color("oklch(0.62 0.25 25)"); softBox(ctx, 0, 0.8, 0.25, 0.08, 0.08, 0.03, 0.01); ctx.emissive(null);
    return;
  }
  if (kind === "mystery") { // 问号怪: a glowing gold ? block with rivets
    ctx.color("oklch(0.55 0.14 65)"); softBox(ctx, 0, 0, 0, 0.84, 0.12, 0.84, 0.03);
    ctx.emissive("oklch(0.55 0.15 85)"); ctx.color("oklch(0.85 0.17 88)"); softBox(ctx, 0, 0.1, 0, 0.8, 0.62, 0.8, 0.06); ctx.emissive(null);
    ctx.color("oklch(0.95 0.1 95)"); softBox(ctx, 0, 0.72, -0.04, 0.62, 0.03, 0.56, 0.01);
    ctx.color("oklch(0.5 0.12 60)");
    for (const [x, y] of [[-0.32, 0.18], [0.32, 0.18], [-0.32, 0.64], [0.32, 0.64]]) box(ctx, x - 0.035, y - 0.035, F, x + 0.035, y + 0.035, F + 0.02);
    ctx.color("oklch(0.3 0.09 50)"); // the ?
    box(ctx, -0.14, 0.56, F, 0.14, 0.64, F + 0.03); box(ctx, -0.2, 0.5, F, -0.12, 0.6, F + 0.03); box(ctx, 0.1, 0.42, F, 0.18, 0.62, F + 0.03);
    box(ctx, -0.03, 0.36, F, 0.14, 0.44, F + 0.03); box(ctx, -0.04, 0.27, F, 0.04, 0.4, F + 0.03); box(ctx, -0.045, 0.15, F, 0.045, 0.23, F + 0.03);
    return;
  }
  if (!blue) {
    ctx.color("oklch(0.5 0.15 148)"); softBox(ctx, 0, 0, 0, 0.84, 0.12, 0.84, 0.03);           // dark foot band
    ctx.color("oklch(0.77 0.2 138)"); softBox(ctx, 0, 0.1, 0, 0.8, 0.56, 0.8, 0.1);             // body
    ctx.color("oklch(0.87 0.17 130)"); softBox(ctx, -0.04, 0.66, -0.06, 0.5, 0.04, 0.44, 0.02);  // top shine
    ctx.color("oklch(0.62 0.18 145)");                                                          // zombie patches
    box(ctx, 0.14, 0.66, 0.02, 0.3, 0.68, 0.2); box(ctx, -0.32, 0.66, -0.3, -0.18, 0.68, -0.16);
    box(ctx, 0.4, 0.2, -0.25, 0.41, 0.4, -0.05); box(ctx, -0.41, 0.3, 0.0, -0.4, 0.5, 0.2);
    box(ctx, 0.2, 0.52, F, 0.34, 0.6, F + 0.005);
    // big eyes: white, dark pupils, a highlight
    ctx.color("oklch(0.99 0.005 100)"); box(ctx, -0.32, 0.34, F, -0.06, 0.58, F + 0.03); box(ctx, 0.06, 0.34, F, 0.32, 0.58, F + 0.03);
    ctx.color("oklch(0.16 0.03 260)"); box(ctx, -0.23, 0.37, F + 0.03, -0.09, 0.51, F + 0.04); box(ctx, 0.09, 0.37, F + 0.03, 0.23, 0.51, F + 0.04);
    ctx.color("oklch(0.99 0 0)"); box(ctx, -0.2, 0.46, F + 0.04, -0.15, 0.5, F + 0.045); box(ctx, 0.12, 0.46, F + 0.04, 0.17, 0.5, F + 0.045);
    // grin with teeth
    ctx.color("oklch(0.32 0.1 15)"); box(ctx, -0.22, 0.16, F, 0.22, 0.29, F + 0.02);
    ctx.color("oklch(0.98 0.01 100)");
    for (const x of [-0.18, -0.06, 0.06]) box(ctx, x, 0.23, F + 0.02, x + 0.1, 0.29, F + 0.03);
    // little horns
    ctx.color("oklch(0.6 0.17 145)"); softBox(ctx, -0.26, 0.66, 0.12, 0.12, 0.12, 0.12, 0.03); softBox(ctx, 0.26, 0.66, 0.12, 0.12, 0.12, 0.12, 0.03);
  } else {
    ctx.color(sup ? "oklch(0.28 0.1 320)" : "oklch(0.32 0.1 262)"); softBox(ctx, 0, 0, 0, 0.84, 0.12, 0.84, 0.03);
    ctx.color(sup ? "oklch(0.5 0.22 315)" : "oklch(0.58 0.2 258)"); softBox(ctx, 0, 0.1, 0, 0.8, 0.58, 0.8, 0.08);
    ctx.color(sup ? "oklch(0.68 0.17 320)" : "oklch(0.72 0.15 248)"); softBox(ctx, 0, 0.68, -0.05, 0.6, 0.04, 0.5, 0.02);
    ctx.color(sup ? "oklch(0.4 0.2 318)" : "oklch(0.48 0.18 260)"); box(ctx, -0.4, 0.62, 0.3, 0.4, 0.66, 0.41);                // brow ridge
    // visor with glowing eyes
    ctx.color("oklch(0.14 0.03 265)"); box(ctx, -0.34, 0.24, F, 0.34, 0.58, F + 0.03);
    { const e = sup ? "oklch(0.72 0.26 28)" : "oklch(0.97 0.08 210)"; ctx.emissive(e); ctx.color(e); }
    box(ctx, -0.25, 0.36, F + 0.03, -0.09, 0.5, F + 0.045); box(ctx, 0.09, 0.36, F + 0.03, 0.25, 0.5, F + 0.045);
    ctx.emissive(null);
    ctx.color("oklch(0.35 0.08 262)"); box(ctx, -0.08, 0.16, F, 0.08, 0.2, F + 0.02);             // mouth grille
    // antenna with a red bulb
    ctx.color("oklch(0.35 0.04 260)"); box(ctx, -0.025, 0.7, -0.05, 0.025, 0.92, 0.0);
    ctx.emissive("oklch(0.66 0.25 25)"); ctx.color("oklch(0.66 0.25 25)"); softBox(ctx, 0, 0.9, -0.025, 0.14, 0.12, 0.14, 0.04); ctx.emissive(null);
    // ear bolts
    ctx.color("oklch(0.8 0.1 240)"); box(ctx, -0.45, 0.3, -0.12, -0.4, 0.48, 0.12); box(ctx, 0.4, 0.3, -0.12, 0.45, 0.48, 0.12);
    if (sup) { // 超级怪: angry slanted brows and a gold crown of spikes, the orb cannon on top
      ctx.color("oklch(0.2 0.05 320)"); box(ctx, -0.3, 0.5, F + 0.045, -0.08, 0.55, F + 0.05); box(ctx, 0.08, 0.5, F + 0.045, 0.3, 0.55, F + 0.05);
      ctx.color("oklch(0.82 0.16 85)"); softBox(ctx, 0, 0.7, 0, 0.7, 0.08, 0.7, 0.02);
      for (const [x, z] of [[-0.28, 0.28], [0, 0.28], [0.28, 0.28], [-0.28, -0.28], [0.28, -0.28]]) softBox(ctx, x, 0.76, z, 0.12, 0.18, 0.12, 0.03);
      ctx.emissive("oklch(0.72 0.26 28)"); ctx.color("oklch(0.72 0.26 28)"); softBox(ctx, 0, 0.96, -0.025, 0.2, 0.16, 0.2, 0.05); ctx.emissive(null);
    }
  }
}
export function collider() { return null; }
