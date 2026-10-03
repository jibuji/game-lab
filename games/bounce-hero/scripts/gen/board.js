// the play floor: a bright blue checker between the walls, pale pavement round it, the zebra crossing where the hero stands,
// striped barricades at the bottom corners.
// P7-R2 adds: (a) 棋盘/路面的次级材质细节（格线、色阶漂移、倒角高光、污渍磨损、AO 暗角），
// (b) 左右死区的街景填充（行道树/售货亭/路灯/侧楼彩色窗带），把空白浅蓝底变成有内容的街道。
import { box, softBox, cyl, face, stripesZ, barricade } from "./_box.js";

// deterministic 0..1 jitter (stable between reloads so shots stay comparable)
function h(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

export function geometry(ctx) {
  ctx.flat(); ctx.roughness(0.8);
  const q = (x0, z0, x1, z1, y) => ctx.quad(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0);
  // a mirrored box helper: sx flips the whole dressing to the other side with correct outward normals
  const mbox = (sx, x0, y0, z0, x1, y1, z1) => {
    const a = sx * x0, b = sx * x1;
    box(ctx, Math.min(a, b), y0, z0, Math.max(a, b), y1, z1);
  };

  // ---------- 1) pavement: 2.3m tile field with grout, tone drift, wear ----------
  ctx.color("oklch(0.845 0.055 232)"); q(-24, -17, 24, 13, -0.035); // grout bed shows through the tile gaps
  {
    const T = 2.3; let n = 0;
    for (let gx = -24; gx < 23.9; gx += T) for (let gz = -17; gz < 12.9; gz += T) {
      const r = h(n++);
      ctx.color(r < 0.34 ? "oklch(0.892 0.052 231)" : r < 0.67 ? "oklch(0.9 0.05 230)" : "oklch(0.908 0.046 229)");
      q(gx + 0.035, gz + 0.035, gx + T - 0.035, gz + T - 0.035, -0.028);
    }
  }

  // ---------- 2) the board: two-tone checker with joints, tone drift, tile bevels ----------
  ctx.color("oklch(0.865 0.062 232)"); q(-3.55, -6.55, 3.55, 5.55, -0.008); // joint bed under the checker
  for (let c = 0; c < 7; c++) for (let r = -1; r < 11; r++) { // r -1 is the pocket behind the top row
    const dark = ((c + r) % 2 + 2) % 2;
    const j = h(c * 31 + r * 17);
    const x0 = -3.5 + c + 0.035, z0 = -6 + r + 0.035, x1 = -2.5 + c - 0.035, z1 = -5 + r - 0.035;
    ctx.color(dark
      ? (j < 0.5 ? "oklch(0.82 0.095 234)" : "oklch(0.812 0.098 235)")
      : (j < 0.5 ? "oklch(0.9 0.06 230)" : "oklch(0.908 0.058 229)"));
    q(x0, z0, x1, z1, 0);
    if (!dark) { ctx.color("oklch(0.93 0.045 228)"); q(-3.44 + c, -5.94 + r, -2.56 + c, -5.06 + r, 0.002); } // soft inner glow
    else {
      ctx.color("oklch(0.855 0.085 232)"); q(x0, z1 - 0.11, x1, z1 - 0.015, 0.002); // bevel catch-light on the dark tile's far lip
      ctx.color("oklch(0.79 0.1 236)"); q(x0, z0 + 0.015, x1, z0 + 0.1, 0.002);   // AO in its near lip
    }
  }

  // ---------- 3) road, zebra, kerbs ----------
  ctx.color("oklch(0.86 0.05 234)"); q(-12, 5, 12, 7.6, -0.01); // the road band
  ctx.color("oklch(0.838 0.055 235)");                        // tyre wear lanes
  for (const lx of [-10.4, -6.2, 6.2, 10.4]) q(lx - 0.5, 5.15, lx + 0.5, 7.45, -0.006);
  ctx.color("oklch(0.885 0.05 230)");                          // tar repair scars
  q(-11.2, 5.3, -9.1, 6.1, -0.005); q(9.4, 6.6, 11.3, 7.35, -0.005); q(-2.1, 6.9, 1.6, 7.4, -0.005);
  ctx.color("oklch(0.99 0.008 230)");
  for (let i = 0; i < 30; i++) { const x = -12 + i * 0.8; q(x, 5.4, x + 0.44, 7.2, 0.005); } // zebra bars
  ctx.color("oklch(0.955 0.012 228)"); // weathered bars: a few chips and scuffs so the crossing isn't a flat white block
  for (const x of [-8.8, -2.4, 4.8, 9.6]) { q(x, 5.55, x + 0.2, 5.75, 0.007); q(x + 0.18, 6.7, x + 0.4, 6.95, 0.007); }
  ctx.color("oklch(0.72 0.07 236)"); q(-12, 5.0, 12, 5.1, 0.004); q(-12, 7.5, 12, 7.6, 0.004); // kerb lines
  ctx.color("oklch(0.86 0.05 234)"); box(ctx, -12, -0.03, 7.6, 12, 0.08, 7.75);                // kerb stone
  ctx.color("oklch(0.8 0.06 234)"); q(-12, 7.75, 12, 7.9, -0.02);                              // AO under the kerb lip

  // ---------- 4) painted ground furniture in the margins: dashes, bays, drains ----------
  ctx.color("oklch(0.815 0.06 231)");
  for (const gx of [-11.1, -8.05, -5.55, 5.55, 8.05, 11.1])
    for (let z = -16; z < 12; z += 1.5) q(gx - 0.045, z, gx + 0.045, z + 0.85, -0.022);
  for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) { // parking bay ticks beside the kerb
    const z = -12.5 + k * 3.2;
    q(sx * 9.6 - (sx > 0 ? 0 : 0.045), z, sx * 9.6 + (sx > 0 ? 0.045 : 0), z + 1.6, -0.02);
    q(sx * 11.6 - (sx > 0 ? 0 : 0.045), z, sx * 11.6 + (sx > 0 ? 0.045 : 0), z + 1.6, -0.02);
  }
  ctx.color("oklch(0.83 0.055 233)");                          // drain grates + manholes
  for (const [gx, gz] of [[-5.2, 7.9], [5.2, 7.9], [-9, -2.2], [9, -2.2], [-6.8, 3.2], [6.8, 3.2]]) {
    q(gx - 0.35, gz - 0.28, gx + 0.35, gz + 0.28, -0.018);
    ctx.color("oklch(0.78 0.06 235)");
    for (let s = -0.24; s <= 0.24; s += 0.12) q(gx - 0.3, gz + s, gx + 0.3, gz + s + 0.05, -0.016);
    ctx.color("oklch(0.83 0.055 233)");
  }

  // ---------- 5) AO contact shadows painted round every foot (the "AO 味道" the critic wanted) ----------
  const pad = (x0, z0, x1, z1) => { ctx.color("oklch(0.872 0.055 231)"); q(x0, z0, x1, z1, 0.004); };
  const ring = (x0, z0, x1, z1) => { ctx.color("oklch(0.858 0.062 233)"); q(x0, z0, x1, z1, 0.005); };

  // ---------- 6) the side planters and lamp posts (as before, now with pads and rim light) ----------
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) {
    const x = sx * 6.6, z = -4.2 + k * 2.6;
    ring(x - 0.68, z - 0.68, x + 0.68, z + 0.68);
    ctx.color("oklch(0.62 0.13 200)"); softBox(ctx, x, 0, z, 1.1, 0.36, 1.1, 0.05);
    ctx.color("oklch(0.68 0.15 198)"); q(x - 0.55, z - 0.55, x + 0.55, z - 0.42, 0.365);   // rim shadow inside the planter
    ctx.color("oklch(0.72 0.2 145)"); cyl(ctx, x, 0.36, z, 0.42, 0.34, 12, 0.14);
    ctx.color("oklch(0.82 0.19 135)"); cyl(ctx, x - 0.08, 0.6, z - 0.06, 0.24, 0.2, 10, 0.08);
    // （P7-R2 续作）原先这里还有一组紫杆黄帽小桩，盲评读成「图钉/子弹道具」——已删除，花坛独占这一列
  }

  // ---------- 7) barricades at the bottom edge (kept fully inside the crop) ----------
  for (const [bx, bz, bw] of [[-4.85, 7.45, 1.8], [-2.95, 7.5, 1.1], [2.95, 7.5, 1.1], [4.85, 7.45, 1.8]]) {
    ring(bx - bw / 2 - 0.18, bz - 0.55, bx + bw / 2 + 0.18, bz + 0.5);
    barricade(ctx, bx, bz, bw);
    ctx.color("oklch(0.66 0.1 220)"); q(bx - bw / 2 + 0.1, bz - 0.28, bx + bw / 2 - 0.1, bz - 0.16, 0.15); // scuff band
  }

  // ---------- 8) street dressing that fills the left/right dead zones (mirrored) ----------
  for (const sx of [-1, 1]) {
    // 8a) street lamps（P7-R2 续作重设计）：宽底座 + 直粗杆 + 短臂 + 盒式灯头。
    // 旧版细杆长臂端头挑灯，剪影像曲棍球杆；现在灯头是带帽檐+发光灯箱的「灯笼头」，一眼读作路灯。
    for (const z of [-7.2, -1.8, 3.6, 8.2]) {
      const x = sx * 8.35;
      ring(x - 0.36, z - 0.36, x + 0.36, z + 0.36);
      ctx.color("oklch(0.36 0.07 248)"); cyl(ctx, x, 0, z, 0.3, 0.12, 10, 0.03);       // wide foot pad
      ctx.color("oklch(0.31 0.07 250)"); cyl(ctx, x, 0.1, z, 0.16, 0.16, 10, 0.03);    // pedestal
      ctx.color("oklch(0.42 0.1 250)"); cyl(ctx, x, 0.24, z, 0.085, 2.16, 8, 0.02);    // pole (0.07 -> 0.085)
      ctx.color("oklch(0.36 0.08 252)"); cyl(ctx, x, 1.28, z, 0.115, 0.09, 8, 0.02);   // mid collar
      ctx.color("oklch(0.31 0.07 250)"); mbox(sx, 8.35, 2.34, z - 0.075, 8.35 - 0.38, 2.5, z + 0.075);          // short thick arm
      ctx.color("oklch(0.28 0.06 252)"); mbox(sx, 8.35 - 0.72, 2.26, z - 0.17, 8.35 - 0.28, 2.66, z + 0.17);    // lantern housing
      ctx.color("oklch(0.88 0.05 230)"); mbox(sx, 8.35 - 0.66, 2.66, z - 0.13, 8.35 - 0.34, 2.74, z + 0.13);    // pale cap
      ctx.emissive("oklch(0.93 0.14 95)"); ctx.color("oklch(0.96 0.1 95)");
      mbox(sx, 8.35 - 0.68, 2.18, z - 0.12, 8.35 - 0.32, 2.28, z + 0.12); ctx.emissive(null);                   // glowing lens
    }
    // 8b) street trees: chunky two-tone canopies (reads pixel/cartoon, not photoreal)
    for (const [z, s] of [[-9.2, 1], [-4.4, 0.92], [0.4, 1], [5.6, 0.9], [8.3, 1]]) {
      const x = sx * 9.9;
      ring(x - 0.85 * s, z - 0.85 * s, x + 0.85 * s, z + 0.85 * s);
      ctx.color("oklch(0.45 0.09 60)"); mbox(sx, 9.9 - 0.14, 0, z - 0.14, 9.9 + 0.14, 0.78 * s, z + 0.14);
      ctx.color("oklch(0.52 0.11 60)"); mbox(sx, 9.9 - 0.26, 0.7 * s, z - 0.26, 9.9 + 0.26, 0.92 * s, z + 0.26); // trunk collar
      ctx.color("oklch(0.66 0.19 148)"); softBox(ctx, x, 0.82 * s, z, 1.7 * s, 0.82 * s, 1.7 * s, 0.16);
      ctx.color("oklch(0.74 0.2 142)"); softBox(ctx, x - 0.1 * s, 1.5 * s, z - 0.08 * s, 1.2 * s, 0.5 * s, 1.2 * s, 0.14);
      ctx.color("oklch(0.82 0.18 132)"); mbox(sx, 9.9 - 0.55, 1.94 * s, z - 0.5, 9.9 + 0.1, 2.02 * s, z + 0.12); // top shine
    }
    // 8c) kiosks with striped awnings — mid-margin interest at human height
    for (const [z, tone, awn] of [[-6, "oklch(0.62 0.22 305)", "oklch(0.87 0.18 90)"], [-0.8, "oklch(0.72 0.14 195)", "oklch(0.62 0.22 305)"], [4.4, "oklch(0.74 0.19 55)", "oklch(0.72 0.14 195)"]]) {
      const x = sx * 12;
      pad(x - 1.65, z - 1.35, x + 1.65, z + 1.35);
      ring(x - 1.35, z - 1.1, x + 1.35, z + 1.1);
      ctx.color(tone); mbox(sx, 10.85, 0, z - 0.95, 13.15, 1.42, z + 0.95);           // body
      ctx.color("oklch(0.94 0.02 220)");                                             // counter band + sill
      face(ctx, [sx * 10.85, 0.86, z + 0.95], [sx * 13.15, 0.86, z + 0.95], [sx * 13.15, 1.02, z + 0.95], [sx * 10.85, 1.02, z + 0.95], [0, 0, 1]);
      ctx.color("oklch(0.2 0.06 250)");                                              // dark service window
      face(ctx, [sx * 11.15, 1.02, z + 0.95], [sx * 12.85, 1.02, z + 0.95], [sx * 12.85, 1.36, z + 0.95], [sx * 11.15, 1.36, z + 0.95], [0, 0, 1]);
      ctx.emissive("oklch(0.85 0.12 85)"); ctx.color("oklch(0.9 0.1 90)");
      face(ctx, [sx * 11.3, 1.06, z + 0.95], [sx * 12.7, 1.06, z + 0.95], [sx * 12.7, 1.16, z + 0.95], [sx * 11.3, 1.16, z + 0.95], [0, 0, 1]); ctx.emissive(null);
      ctx.color("oklch(0.3 0.07 250)"); mbox(sx, 10.7, 1.42, z - 1.1, 13.3, 1.62, z + 1.1); // roof cap
      ctx.color("oklch(0.87 0.05 230)"); mbox(sx, 10.72, 1.62, z - 1.12, 13.28, 1.7, z + 1.12); // quiet cream trim（旧酒红檐太吵）
      // striped awning over the window face
      for (let i = 0; i < 6; i++) {
        const a0 = 10.95 + i * 0.37;
        ctx.color(i % 2 ? awn : "oklch(0.96 0.015 220)");
        face(ctx, [sx * a0, 1.42, z + 1.02], [sx * (a0 + 0.37), 1.42, z + 1.02], [sx * (a0 + 0.37), 1.58, z + 1.34], [sx * a0, 1.58, z + 1.34], [0, 0.35, 1]);
      }
      // side stripes on the outer face
      for (let i = 0; i < 3; i++) {
        ctx.color(i % 2 ? awn : "oklch(0.96 0.015 220)");
        face(ctx, [sx * 13.15, 0.12, z - 0.8 + i * 0.62], [sx * 13.15, 0.12, z - 0.32 + i * 0.62], [sx * 13.15, 1.3, z - 0.32 + i * 0.62], [sx * 13.15, 1.3, z - 0.8 + i * 0.62], [sx, 0, 0]);
      }
    }
  }

  // ---------- 9) side building rows: dark-navy blocks with saturated window bands (对标品的两侧楼体) ----------
  for (const sx of [-1, 1]) {
    const blocks = [
      { z0: -17, z1: -8.5, h: 5.6, body: "oklch(0.28 0.08 245)" },
      { z0: -8.5, z1: -2, h: 4.3, body: "oklch(0.32 0.1 262)" },
      { z0: -2, z1: 3.8, h: 3.5, body: "oklch(0.3 0.085 245)" },
      { z0: 3.8, z1: 11, h: 2.7, body: "oklch(0.33 0.1 272)" },
    ];
    const band = ["oklch(0.62 0.22 305)", "oklch(0.87 0.18 90)", "oklch(0.74 0.19 55)", "oklch(0.72 0.14 190)", "oklch(0.72 0.2 145)", "oklch(0.62 0.22 305)"];
    for (const b of blocks) {
      pad(sx * 13.1 - (sx > 0 ? 0 : 1.2), b.z0 + 0.1, sx * 13.1 + (sx > 0 ? 1.2 : 0), b.z1 - 0.1);
      ctx.color(b.body); mbox(sx, 13, 0, b.z0, 17.8, b.h, b.z1);                    // body
      ctx.color("oklch(0.22 0.06 250)"); mbox(sx, 12.94, 0, b.z0 + 0.06, 13.02, b.h - 0.42, b.z1 - 0.06); // inner-face pilaster strip
      // window bands on the inner face (the one facing the corridor)
      for (let i = 0; b.z0 + 0.55 + i * 1.32 < b.z1 - 0.65; i++) {
        const z0 = b.z0 + 0.55 + i * 1.32;
        ctx.color(band[i % band.length]);
        face(ctx, [sx * 12.93, 0.55, z0], [sx * 12.93, 0.55, z0 + 0.72], [sx * 12.93, b.h - 0.75, z0 + 0.72], [sx * 12.93, b.h - 0.75, z0], [-sx, 0, 0]);
        ctx.color("oklch(0.9 0.05 225)");
        face(ctx, [sx * 12.92, b.h - 0.75, z0], [sx * 12.92, b.h - 0.75, z0 + 0.72], [sx * 12.92, b.h - 0.62, z0 + 0.72], [sx * 12.92, b.h - 0.62, z0], [-sx, 0, 0]); // sill light
      }
      // window bands on the +z face (seen from the camera)
      for (let i = 0; 13.45 + i * 1.5 < 17.35; i++) {
        const x0 = sx * (13.45 + i * 1.5);
        ctx.color(band[(i + 2) % band.length]);
        face(ctx, [x0, 0.55, b.z1], [x0 + sx * 0.85, 0.55, b.z1], [x0 + sx * 0.85, b.h - 0.75, b.z1], [x0, b.h - 0.75, b.z1], [0, 0, 1]);
      }
      ctx.color("oklch(0.33 0.07 265)"); mbox(sx, 12.88, b.h - 0.42, b.z0 - 0.08, 17.9, b.h - 0.18, b.z1 + 0.08); // muted plum cornice（酒红只留给对岸主楼）
      ctx.color("oklch(0.4 0.11 245)"); mbox(sx, 12.94, b.h - 0.18, b.z0, 17.86, b.h, b.z1);                    // roof parapet
      ctx.color("oklch(0.35 0.08 240)"); mbox(sx, 13.4, b.h, b.z0 + 0.5, 17.3, b.h + 0.1, b.z1 - 0.5);          // roof deck
      // roof kit（P7-R2 续作）：绿色圆环风扇全部换成方形空调机组（浅灰/灰绿交替 + 通风格栅），
      // 之前每栋楼顶 3 个「绿圈+深心」圆柱是全场绿色甜甜圈的主要来源；水箱保留。
      for (let i = 0; i < 2; i++) {
        const rz = b.z0 + 1.4 + i * ((b.z1 - b.z0 - 2.6) / 2), rx = sx * (13.85 + i * 1.15);
        ctx.color(i % 2 ? "oklch(0.7 0.04 235)" : "oklch(0.68 0.08 165)");
        mbox(sx, rx - 0.55, b.h + 0.1, rz - 0.5, rx + 0.55, b.h + 0.44, rz + 0.5);
        ctx.color("oklch(0.52 0.05 240)");
        for (let v = 0; v < 3; v++) mbox(sx, rx - 0.38, b.h + 0.44, rz - 0.3 + v * 0.24, rx + 0.38, b.h + 0.47, rz - 0.22 + v * 0.24);
      }
      ctx.color("oklch(0.62 0.1 215)"); mbox(sx, 15.6, b.h + 0.1, b.z0 + 1.1, 16.6, b.h + 0.9, b.z0 + 2.1); // tank box
      ctx.color("oklch(0.72 0.12 215)"); mbox(sx, 15.55, b.h + 0.9, b.z0 + 1.05, 16.65, b.h + 1.02, b.z0 + 2.15);
      // base grime: a darker band where the wall meets the pavement
      ctx.color("oklch(0.24 0.07 250)");
      face(ctx, [sx * 12.92, 0, b.z0 + 0.06], [sx * 12.92, 0, b.z1 - 0.06], [sx * 12.92, 0.32, b.z1 - 0.06], [sx * 12.92, 0.32, b.z0 + 0.06], [-sx, 0, 0]);
    }
    // bollards（P7-R2 续作重设计）：宽底座 + 平顶深色柱身 + 一道反光带 = 街道设施；
    // 旧版紫杆+白帽小巧圆润，盲评读成可拾取道具。
    for (const z of [-10.5, -5.4, -0.2, 5.2, 9.6]) {
      const x = sx * 8.35;
      ring(x - 0.28, z + 1.5, x + 0.28, z + 2.06);
      ctx.color("oklch(0.33 0.06 250)"); cyl(ctx, x, 0, z + 1.78, 0.17, 0.1, 10, 0.03);      // wide base
      ctx.color("oklch(0.38 0.07 252)"); cyl(ctx, x, 0.08, z + 1.78, 0.11, 0.4, 10, 0.02);   // flat-top body
      ctx.color("oklch(0.84 0.05 228)"); cyl(ctx, x, 0.28, z + 1.78, 0.115, 0.07, 10, 0.02); // reflective band
    }
    for (const z of [-8.8, 7.2]) {
      const x = sx * 10.6;
      ring(x - 0.95, z - 0.45, x + 0.95, z + 0.45);
      ctx.color("oklch(0.55 0.16 25)"); mbox(sx, 9.85, 0.32, z - 0.35, 11.35, 0.44, z + 0.35); // seat
      ctx.color("oklch(0.45 0.12 25)"); mbox(sx, 9.95, 0, z - 0.28, 10.15, 0.32, z + 0.28);    // legs
      mbox(sx, 11.05, 0, z - 0.28, 11.25, 0.32, z + 0.28);
      ctx.color("oklch(0.62 0.16 25)"); mbox(sx, 9.85, 0.44, z - 0.35, 11.35, 0.62, z + 0.2);  // backrest
    }
  }
}
export function collider() { return null; }
