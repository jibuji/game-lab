// The start/finish gantry: two lattice towers either side of the road, a checkered truss across it, a
// navy banner board with a gold border, and the start-light pod (the lamps are children, lit by
// scripts/gantry-lights.js). Origin: road centre at the line; the road runs along Z.
import { box, beam, cyl, Batch } from "../lib/mesh.js";
const SPAN = 13.2, H = 8.2; // towers just off the 20 m road
export function geometry(ctx) {
  const b = new Batch(ctx);
  const put = (key, mat, draw) => b.add(key, mat, draw);
  const steel = { color: "oklch(0.9 0.01 250)", metalness: 0.6, roughness: 0.4 };

  for (const sx of [-1, 1]) {
    const x = sx * SPAN, g = ctx.groundY(x, 0);
    put("plinth", { color: "oklch(0.62 0.02 260)", metalness: 0, roughness: 0.9 },
      (c) => box(c, x, g - 0.8, 0, 1.8, 1.1, 1.8));
    put("steel", steel, (c) => {
      const cc = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
      for (const [a, bb] of cc) beam(c, [x + a, g + 0.3, bb], [x + a, H + 0.9, bb], 0.14);
      if (ctx.lod <= 3) for (let y = g + 0.3; y < H; y += 1.2) for (let k = 0; k < 4; k++) {
        const [a0, b0] = cc[k], [a1, b1] = cc[(k + 1) % 4];
        beam(c, [x + a0, y, b0], [x + a1, y + 1.2, b1], 0.06);
        beam(c, [x + a0, y, b0], [x + a1, y, b1], 0.07);
      }
    });
    put("board", { color: "#26355c", metalness: 0, roughness: 0.7 },
      (c) => box(c, x + sx * 0.55, H - 2.6, 0, 0.08, 2.2, 1.5, 0, false));
    put("gold", { color: "#f2c14e", metalness: 0, roughness: 0.6 },
      (c) => { box(c, x + sx * 0.6, H - 3.5, 0, 0.06, 0.22, 1.5, 0, false); box(c, x + sx * 0.6, H - 1.85, 0, 0.06, 0.22, 1.5, 0, false); });
  }

  // the truss box across the road
  put("steel", steel, (c) => {
    for (const [y, z] of [[H, -0.6], [H, 0.6], [H + 1.3, -0.6], [H + 1.3, 0.6]]) beam(c, [-SPAN, y, z], [SPAN, y, z], 0.18);
    if (ctx.lod <= 3) for (let x = -SPAN; x < SPAN - 0.1; x += 1.4) for (const z of [-0.6, 0.6]) beam(c, [x, H, z], [x + 1.4, H + 1.3, z], 0.07);
  });
  // the banner board: navy, gold-bordered, hung under the truss on both faces
  put("banner", { color: "#26355c", metalness: 0, roughness: 0.75 },
    (c) => box(c, 0, H - 1.35, 0, 2 * SPAN - 0.6, 1.7, 0.22));
  put("gold", { color: "#f2c14e", metalness: 0, roughness: 0.6 }, (c) => {
    box(c, 0, H - 0.55, 0, 2 * SPAN - 0.4, 0.16, 0.3, 0, false);
    box(c, 0, H - 2.15, 0, 2 * SPAN - 0.4, 0.16, 0.3, 0, false);
    // the lettering, as gold blocks: the real words ride a ui face, and a scene has none to give here
    for (let i = 0; i < 9; i++) box(c, -7.2 + i * 1.8, H - 1.35, 0, 1.15, 0.62, 0.3, 0, false);
  });
  // the checkered strip along the top lip: one course of squares, not a wall
  const n = ctx.lod >= 4 ? 8 : 40;
  for (let i = 0; i < n; i++) {
    const w = (2 * SPAN - 2) / n, x = -SPAN + 1 + i * w + w / 2;
    put(i % 2 ? "white" : "black", { color: i % 2 ? "oklch(0.97 0 0)" : "oklch(0.16 0 0)", metalness: 0, roughness: 0.6 },
      (c) => box(c, x, H + 1.34, 0, w, 0.44, 1.3, 0, false));
  }
  // the start-light pod, facing the grid (+Z): a dark housing with five unlit lamps in it
  put("pod", { color: "oklch(0.18 0.01 260)", metalness: 0, roughness: 0.7 }, (c) => {
    box(c, 0, H - 1.35, 0.25, 5.0, 1.1, 0.7, 0, false);
    beam(c, [-2.0, H - 0.4, 0.25], [-2.0, H - 0.5, 0.25], 0.12);
    beam(c, [2.0, H - 0.4, 0.25], [2.0, H - 0.5, 0.25], 0.12);
  });
  put("lamp", { color: "#2a1210", metalness: 0, roughness: 0.3 }, (c) => {
    for (let i = -2; i <= 2; i++) cyl(c, i * 0.9, H - 1.05, 0.6, 0.28, 0.28, 0.08, 8, true, false);
  });
  b.flush();
}
export function collider(ctx) {
  for (const sx of [-1, 1]) {
    const g = ctx.groundY(sx * SPAN, 0);
    // the plinth is the solid 1.8 m block it draws; above it the tower is a 1.0 m lattice, mostly air
    box(ctx, sx * SPAN, g - 0.8, 0, 1.8, 1.1, 1.8, 0, false);
    box(ctx, sx * SPAN, g + 0.3, 0, 1.0, H + 0.6 - g, 1.0);
  }
}
