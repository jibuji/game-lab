// the hero, in two parts so he reads from the steep camera:
//  part "body": a chibi soldier (big head, small body) leaning back toward the camera (sheared), always facing up the board
//  part "gun":  the machine gun with his two fists on it, a child of the body that yaws with the aim, unsheared
//  muzzle at gun-local (0.3, 0.62, -0.74): game.js muzzle() fires from there (×1.5 scale). feet at y 0
import { box, softBox, cyl } from "./_box.js";
// tip the body forward (away from the camera, which looks down 70° from behind) so his back faces the eye: a standing figure on screen, not a helmet from above
const LEAN = 42 * Math.PI / 180, LC = Math.cos(LEAN), LS = Math.sin(LEAN);
function leaned(ctx) {
  const xf = (v) => { const o = v.slice(); for (let i = 0; i < o.length; i += 3) { const y = v[i + 1], z = v[i + 2]; o[i + 1] = y * LC + z * LS; o[i + 2] = z * LC - y * LS; } return o; };
  return { quad: (...v) => ctx.quad(...xf(v)), tri: (...v) => ctx.tri(...xf(v)), color: (...a) => ctx.color(...a), emissive: (...a) => ctx.emissive(...a), roughness: (a) => ctx.roughness(a), metalness: (a) => ctx.metalness(a), flat: () => ctx.flat(), smooth: () => ctx.smooth() };
}
const SKIN = "oklch(0.83 0.09 60)", SHIRT = "oklch(0.62 0.12 135)", VEST = "oklch(0.5 0.1 125)", DARK = "oklch(0.3 0.05 120)";
function body(ctx0) {
  const ctx = leaned(ctx0);
  ctx.flat(); ctx.roughness(0.6);
  // legs apart, boots
  ctx.color("oklch(0.45 0.08 135)"); box(ctx, -0.2, 0.06, -0.06, -0.05, 0.3, 0.08); box(ctx, 0.05, 0.06, -0.06, 0.2, 0.3, 0.08);
  ctx.color("oklch(0.25 0.03 50)"); softBox(ctx, -0.13, 0, -0.01, 0.19, 0.1, 0.26, 0.03); softBox(ctx, 0.13, 0, -0.01, 0.19, 0.1, 0.26, 0.03);
  // torso: shirt, vest, belt, big backpack (the camera sees his back)
  ctx.color(SHIRT); softBox(ctx, 0, 0.28, 0, 0.46, 0.34, 0.3, 0.07);
  ctx.color(VEST); softBox(ctx, 0, 0.32, 0.005, 0.5, 0.26, 0.33, 0.05);
  ctx.color("oklch(0.25 0.03 60)"); box(ctx, -0.25, 0.3, -0.17, 0.25, 0.34, 0.17);
  ctx.color("oklch(0.55 0.1 70)"); softBox(ctx, 0, 0.3, 0.2, 0.36, 0.3, 0.14, 0.05);         // canvas backpack
  ctx.color("oklch(0.45 0.09 65)"); softBox(ctx, 0, 0.5, 0.21, 0.3, 0.08, 0.14, 0.03);        // rolled blanket on top
  ctx.color("oklch(0.9 0.16 90)"); box(ctx, -0.06, 0.38, 0.27, 0.06, 0.46, 0.275);            // badge
  // shoulders + upper arms reaching forward (the fists live on the gun)
  ctx.color(SHIRT); softBox(ctx, -0.3, 0.42, -0.06, 0.14, 0.14, 0.26, 0.05); softBox(ctx, 0.3, 0.42, -0.06, 0.14, 0.14, 0.26, 0.05);
  // neck + a big round head, ears out the sides, a tuft of hair under the helmet's back rim
  ctx.color(SKIN); box(ctx, -0.08, 0.6, -0.06, 0.08, 0.66, 0.06);
  softBox(ctx, 0, 0.64, 0, 0.5, 0.42, 0.46, 0.12);
  softBox(ctx, -0.27, 0.78, 0.02, 0.07, 0.12, 0.1, 0.03); softBox(ctx, 0.27, 0.78, 0.02, 0.07, 0.12, 0.1, 0.03);
  ctx.color("oklch(0.42 0.08 55)"); softBox(ctx, 0, 0.72, 0.19, 0.44, 0.18, 0.1, 0.04);          // brown hair at the nape
  ctx.color("oklch(0.2 0.03 260)"); box(ctx, -0.13, 0.8, -0.235, -0.06, 0.89, -0.225); box(ctx, 0.06, 0.8, -0.235, 0.13, 0.89, -0.225);
  // helmet: a dome sitting high so the face, ears and hair show; a band and a star
  ctx.color("oklch(0.52 0.11 130)");
  softBox(ctx, 0, 0.94, 0.02, 0.58, 0.08, 0.54, 0.03);
  softBox(ctx, 0, 1.0, 0.02, 0.52, 0.14, 0.48, 0.1);
  softBox(ctx, 0, 1.12, 0.03, 0.36, 0.07, 0.34, 0.04);
  ctx.color("oklch(0.62 0.12 130)"); box(ctx, -0.265, 0.99, -0.22, 0.265, 1.03, 0.27);
  ctx.color("oklch(0.9 0.17 90)"); softBox(ctx, 0, 1.16, 0.03, 0.12, 0.05, 0.12, 0.02);        // star on top: the camera sees the crown
}
function gun(ctx) {
  ctx.flat(); ctx.roughness(0.5);
  const gx = 0.36, y = 0.46;
  ctx.color("oklch(0.35 0.05 60)"); softBox(ctx, gx, y, 0.02, 0.1, 0.12, 0.2, 0.03);               // wooden stock at his shoulder
  ctx.color("oklch(0.5 0.02 250)"); softBox(ctx, gx, y, -0.2, 0.15, 0.16, 0.3, 0.03);            // receiver
  ctx.color("oklch(0.4 0.03 250)"); cyl(ctx, gx - 0.14, y - 0.08, -0.2, 0.11, 0.1, 12, 0.02);     // drum mag
  ctx.color("oklch(0.65 0.21 30)"); cyl(ctx, gx - 0.14, y + 0.02, -0.2, 0.05, 0.015, 10);          // red cap
  ctx.color("oklch(0.45 0.02 250)"); box(ctx, gx - 0.06, y + 0.04, -0.6, gx + 0.06, y + 0.15, -0.34); // shroud
  ctx.color("oklch(0.12 0.01 250)");
  for (let z = -0.57; z < -0.36; z += 0.07) box(ctx, gx - 0.035, y + 0.15, z, gx + 0.035, y + 0.151, z + 0.035); // cooling slots on top
  ctx.color("oklch(0.6 0.02 250)"); box(ctx, gx - 0.03, y + 0.07, -0.73, gx + 0.03, y + 0.13, -0.6); // barrel
  ctx.color("oklch(0.2 0.02 250)"); box(ctx, gx - 0.045, y + 0.06, -0.75, gx + 0.045, y + 0.14, -0.71);
  ctx.color("oklch(0.88 0.15 85)");                                                                  // brass belt
  for (let i = 0; i < 5; i++) box(ctx, gx + 0.08, y + 0.03 - i * 0.045, -0.16 + i * 0.03, gx + 0.11, y + 0.06 - i * 0.045, -0.13 + i * 0.03);
  ctx.color(SKIN); softBox(ctx, gx, y - 0.05, -0.06, 0.12, 0.11, 0.12, 0.04); softBox(ctx, gx - 0.02, y - 0.02, -0.44, 0.12, 0.11, 0.12, 0.04); // fists
  ctx.color(SHIRT); softBox(ctx, gx - 0.28, y - 0.02, -0.22, 0.12, 0.11, 0.3, 0.04);                 // left forearm to the fore-grip
  ctx.emissive("oklch(0.95 0.14 95)"); ctx.color("oklch(0.95 0.14 95)"); box(ctx, gx - 0.02, y + 0.08, -0.755, gx + 0.02, y + 0.12, -0.75); ctx.emissive(null);
}
export function geometry(ctx) { if (ctx.params?.part === "gun") gun(ctx); else body(ctx); }
export function collider() { return null; }
