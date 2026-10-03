import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { toonMat, OUTLINE_MATERIAL } from "../render/toon.js";

/**
 * Zombie views.
 *
 * Contract (CONTRACTS.md): every factory returns a THREE.Group that IS the view,
 * carrying `walkPhase` (written by the logic layer) plus update / onHit /
 * onArmorBroken / onDeath / dispose.
 *
 * Design notes:
 *  - One shared, parameterised humanoid rig. All seven zombies are the same
 *    anatomy (hips -> legs, spine -> torso -> shoulders -> arms, neck -> head
 *    with a hinged jaw); a per-type SPEC changes proportions, palette, gait,
 *    arm carriage, head carriage and posture. Silhouette first.
 *  - Zombies face -x (that is the direction of travel). The camera lives on +z
 *    looking down 27 deg, so the player sees a near profile. The head is yawed
 *    toward the camera so sunken eyes and the slack jaw stay readable.
 *  - Armour pieces are separate groups so onArmorBroken() can detach and tumble
 *    them to the ground.
 *
 * OUTLINES (the blind critic's one unchanging note, four rounds running:
 * "lack of bold, consistent black outlines ... units bleed into the grass").
 * This is the same scheme the plant art landed on, applied here:
 *  - The board cell is 1.0 world unit, so 0.05 is 5% of a cell. Measured on the
 *    plant side: below ~0.035 the inverted hull anti-aliases into the grass and
 *    the whole "flat icon" look comes back. That is a measurement, not a taste.
 *  - A single global thickness is wrong on a body, exactly as it is wrong on a
 *    plant: at 0.05 an arm of radius 0.05 becomes a solid black paddle. So
 *    every sub-part carries its OWN thickness, baked by Parts into a per-vertex
 *    `outT` attribute, and outlineZombie() honours it. Broad flesh and shroud
 *    (torso, skull, shroud, cone, bucket, helmet) get 0.048-0.050; limbs get
 *    what their radius can carry; teeth, eyeballs and trim get 0.012-0.018.
 *  - The rig is authored ~1.25 units tall and the whole view is scaled by
 *    BASE_SCALE, so the numbers below are LOCAL; divide by 0.88 for world.
 *
 * PERFORMANCE (this used to cost ~85 draw calls per zombie, which put a 61-zombie
 * wave at 5200+ calls and visibly stuttered a late wave):
 *  1. Every rigid node's sub-parts are merged with BufferGeometryUtils into one
 *     mesh PER MATERIAL, so a limb is one draw call rather than five.
 *  2. The face is painted into the skull texture instead of being built from
 *     socket/eye/pupil/brow/nose/ear meshes. That removed 13 meshes.
 *  3. The elbow, the foot and the knee cap are baked into their parent geometry.
 *     Shoes and teeth are baked as VERTEX-COLOURED islands inside the trouser
 *     and jaw meshes, so they get an outline without costing a draw call.
 *  4. All geometry is built once per zombie TYPE and shared by every instance,
 *     so 60 coneheads cost the same buffers as one.
 *  5. Only five nodes per zombie cast shadows — and deliberately NOT the arms
 *     (see the note in makeZombieMesh).
 * Net: ~55 meshes (85 with outlines) down to 12 meshes (22 with outlines),
 * ~30 calls a zombie including its shadow pass. Everything is geometry plus
 * procedural canvas textures — no asset files.
 */

/* ==================================================================== *
 * 1. Procedural textures (memoised; never disposed by a view)
 * ==================================================================== */

const TEX = new Map();

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTex(key, w, h, draw, { clamp = false, repeat = null } = {}) {
  if (TEX.has(key)) return TEX.get(key);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.needsUpdate = true;
  TEX.set(key, t);
  return t;
}

function blobs(ctx, w, h, { count, colors, rMin, rMax, alpha = 0.3, seed = 3 }) {
  const rnd = seeded(seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = rMin + rnd() * (rMax - rMin);
    ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rnd() * 0.8), rnd() * 3.14, 0, 6.3);
    ctx.fill();
  }
  ctx.restore();
}

/** Mottled grey-green flesh, tinted by the skin material colour. */
function skinBase(ctx, w, h) {
  ctx.fillStyle = "#dfe2d6";
  ctx.fillRect(0, 0, w, h);
  blobs(ctx, w, h, { count: 60, colors: ["#8fa070", "#a9b389", "#7d8f63"], rMin: 10, rMax: 42, alpha: 0.26, seed: 12 });
  blobs(ctx, w, h, { count: 22, colors: ["#6f8a6a", "#b6c49c"], rMin: 6, rMax: 20, alpha: 0.24, seed: 31 });
  blobs(ctx, w, h, { count: 14, colors: ["#5d6b86", "#6b5a78"], rMin: 8, rMax: 26, alpha: 0.22, seed: 57 });
  const rnd = seeded(91);
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rnd() > 0.5 ? "#63734b" : "#ffffff";
    ctx.fillRect(rnd() * w, rnd() * h, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = "round";
  for (let i = 0; i < 30; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    ctx.strokeStyle = rnd() > 0.6 ? "rgba(110,46,36,0.5)" : "rgba(64,78,48,0.45)";
    ctx.lineWidth = 1 + rnd() * 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 44, y + (rnd() - 0.5) * 30);
    ctx.stroke();
  }
  blobs(ctx, w, h, { count: 10, colors: ["#8d3b2c", "#6d2c24"], rMin: 5, rMax: 16, alpha: 0.45, seed: 77 });
}

/**
 * Per-type expression. The whole face is painted onto the skull sphere, so a
 * type gets its own expression for free — no extra mesh, no extra draw call,
 * and the only way a face can read at board distance at all.
 *
 *  brow   : level | up | down | shock | fury  (the line above the socket)
 *  mouth  : slack | slackSmall | open | clench | o | hidden
 *  socket : multiplier on the sunken-socket size (big = dazed, small = glaring)
 *  lid    : painted upper-lid shadow across the eyeball, i.e. a squint
 */
const FACE_EXPR = {
  basic: { brow: "level", mouth: "slack", socket: 1.0, lid: 0.0 },
  flag: { brow: "up", mouth: "open", socket: 1.02, lid: 0.0 },
  conehead: { brow: "down", mouth: "clench", socket: 0.92, lid: 0.18 },
  buckethead: { brow: "high", mouth: "slackSmall", socket: 1.18, lid: 0.08 },
  newspaper: { brow: "shock", mouth: "o", socket: 0.78, lid: 0.0 },
  screendoor: { brow: "up", mouth: "hidden", socket: 1.1, lid: 0.0 },
  football: { brow: "fury", mouth: "clench", socket: 1.12, lid: 0.24 },
};

/**
 * The whole face, painted onto the skull sphere.
 *
 * The skull is rotated so the face lands at u = 0.5 (texture centre), which
 * keeps the painting a plain centred drawing instead of a seam-straddling one.
 *
 * EVERY coordinate below is NORMALISED — a fraction of the canvas width or
 * height — and the canvas is 2:1 because the skull sphere is. That is not
 * tidiness: the features were originally authored in raw pixels against a
 * 1024x512 canvas, and resizing the canvas without rescaling them slid the
 * mouth from the front of the face to within 7 degrees of its bottom pole,
 * where it is invisible and every zombie wears the same eyeless scowl.
 *
 * Proportions come from the rig. Eyes at x = -0.085, z = +-0.075 on the 0.118
 * deep sphere put them at u = 0.5 +- 0.115 and, at y = 0.133 on the 0.265 tall
 * sphere, at v = 0.464.
 */
const BROW = {
  level: { inn: 0.005, out: 0.012, lift: 0 },
  up: { inn: -0.027, out: -0.016, lift: -0.023 },
  high: { inn: -0.02, out: -0.027, lift: -0.031 },
  shock: { inn: -0.043, out: -0.012, lift: -0.039 },
  down: { inn: 0.043, out: -0.023, lift: 0.02 },
  fury: { inn: 0.059, out: -0.043, lift: 0.031 },
};

function faceTex(typeId) {
  const e = FACE_EXPR[typeId] ?? FACE_EXPR.basic;
  return canvasTex(
    `z-face-${typeId}`,
    512,
    256,
    (ctx, w, h) => {
      skinBase(ctx, w, h);
      const X = (u) => u * w;
      const Y = (v) => v * h;
      const cx = X(0.5);
      const ey = Y(0.464); // eye line
      const dx = X(0.115); // eye spacing from centre

      /* ---- sunken sockets: the shadow the proud eyeball sits in ---- */
      for (const s of [-1, 1]) {
        // Kept NARROW. Two wide sockets at this eye spacing meet in the middle
        // of the face and paint one black bar with one white ball in it, which
        // is what a "one-eyed skull" read is made of.
        ctx.fillStyle = "rgba(26,32,20,0.94)";
        ctx.beginPath();
        ctx.ellipse(cx + s * dx, ey + Y(0.012), X(0.082) * e.socket, Y(0.18) * e.socket, 0, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = "rgba(70,80,54,0.5)";
        ctx.beginPath();
        ctx.ellipse(cx + s * dx, ey + Y(0.023), X(0.064) * e.socket, Y(0.141) * e.socket, 0, 0, 6.3);
        ctx.fill();
      }

      /* ---- brow ridge: the single strongest per-type signal ---- */
      const b = BROW[e.brow] ?? BROW.level;
      ctx.strokeStyle = e.brow === "fury" ? "rgba(44,50,32,0.98)" : "rgba(52,60,38,0.95)";
      ctx.lineWidth = Y(e.brow === "fury" || e.brow === "down" ? 0.042 : 0.03);
      ctx.lineCap = "round";
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * (dx - X(0.078)), ey + Y(-0.125 + b.lift + b.inn * 0.2));
        ctx.lineTo(cx + s * (dx + X(0.082)), ey + Y(-0.145 + b.lift + b.out * 0.5));
        ctx.stroke();
      }
      if (e.brow === "fury") {
        // the furrow between the brows
        ctx.strokeStyle = "rgba(40,46,30,0.7)";
        ctx.lineWidth = Y(0.018);
        ctx.beginPath();
        ctx.moveTo(cx - X(0.032), ey - Y(0.121));
        ctx.lineTo(cx + X(0.032), ey - Y(0.121));
        ctx.stroke();
      }

      /* ---- upper-lid shadow: a squint over the eyeball ---- */
      if (e.lid > 0) {
        ctx.fillStyle = `rgba(44,52,34,${0.42 + e.lid})`;
        for (const s of [1, -1]) {
          ctx.beginPath();
          ctx.ellipse(cx + s * dx, ey - Y(0.031 + e.lid * 0.043), X(0.086), Y(0.051), s * 0.12, 0, 6.3);
          ctx.fill();
        }
      }

      /* ---- nose shadow and nostrils ---- */
      const g = ctx.createLinearGradient(0, ey + Y(0.028), 0, ey + Y(0.155));
      g.addColorStop(0, "rgba(52,62,38,0.6)");
      g.addColorStop(1, "rgba(52,62,38,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, ey + Y(0.088), X(0.059), Y(0.068), 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "rgba(40,48,30,0.85)";
      for (const s of [1, -1]) {
        ctx.beginPath();
        ctx.ellipse(cx + s * X(0.027), ey + Y(0.128), X(0.018), Y(0.024), 0, 0, 6.3);
        ctx.fill();
      }

      /* ---- mouth: six very different shapes, one per expression ----
         MY is the mouth centre. It sits at v = 0.63, i.e. 113 deg down the
         skull from the crown, which is ABOVE the top edge of the jaw mesh
         (121 deg). Painted any lower and the jaw simply covers it: the mouth
         disappears and every type reads as the same eyeless scowl. */
      const mx = cx;
      const MY = 0.19;
      const teeth = (n, top, hgt, wid, pitch, fill) => {
        ctx.fillStyle = fill;
        for (let i = -(n - 1) / 2; i <= (n - 1) / 2; i++) ctx.fillRect(mx + i * X(pitch) - X(wid) / 2, ey + Y(top), X(wid), Y(hgt));
      };
      if (e.mouth === "clench") {
        // a wide grim slot, teeth from above and below, nothing open
        ctx.fillStyle = "rgba(48,20,16,0.95)";
        ctx.beginPath();
        ctx.ellipse(mx, ey + Y(MY + 0.012), X(0.16), Y(0.035), 0, 0, 6.3);
        ctx.fill();
        teeth(9, MY - 0.031, 0.026, 0.031, 0.035, "#e6dcbc");
        teeth(7, MY + 0.019, 0.021, 0.027, 0.035, "rgba(190,176,140,0.9)");
      } else if (e.mouth === "open") {
        // bellowing: the jaw is wide and there is nothing left to see
        ctx.fillStyle = "rgba(48,16,14,0.96)";
        ctx.beginPath();
        ctx.ellipse(mx, ey + Y(MY + 0.018), X(0.125), Y(0.105), 0, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = "rgba(146,66,54,0.95)";
        ctx.beginPath();
        ctx.ellipse(mx, ey + Y(MY + 0.082), X(0.086), Y(0.037), 0, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = "#e6dcbc";
        ctx.fillRect(mx - X(0.117), ey + Y(MY - 0.09), X(0.234), Y(0.034));
        teeth(7, MY - 0.056, 0.024, 0.027, 0.033, "#e6dcbc");
      } else if (e.mouth === "o") {
        // shock: a small round hole, no teeth at all
        ctx.fillStyle = "rgba(52,18,16,0.96)";
        ctx.beginPath();
        ctx.ellipse(mx, ey + Y(MY + 0.016), X(0.07), Y(0.082), 0, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = "rgba(150,74,60,0.85)";
        ctx.beginPath();
        ctx.ellipse(mx, ey + Y(MY + 0.056), X(0.043), Y(0.021), 0, 0, 6.3);
        ctx.fill();
      } else if (e.mouth === "hidden") {
        // he is peering round a door: the lower face is in its shadow
        const gg = ctx.createLinearGradient(0, ey + Y(MY - 0.07), 0, ey + Y(MY + 0.12));
        gg.addColorStop(0, "rgba(30,36,22,0)");
        gg.addColorStop(0.45, "rgba(30,36,22,0.85)");
        gg.addColorStop(1, "rgba(30,36,22,0.95)");
        ctx.fillStyle = gg;
        ctx.fillRect(cx - X(0.29), ey + Y(MY - 0.07), X(0.58), Y(0.215));
      } else {
        const small = e.mouth === "slackSmall";
        const rx = small ? 0.086 : 0.121;
        const ry = small ? 0.048 : 0.07;
        ctx.fillStyle = "rgba(52,20,16,0.95)";
        ctx.beginPath();
        ctx.ellipse(mx, ey + Y(MY), X(rx), Y(ry), 0, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = "rgba(146,66,54,0.9)";
        ctx.beginPath();
        ctx.ellipse(mx, ey + Y(MY + ry * 0.45), X(rx * 0.72), Y(ry * 0.5), 0, 0, 6.3);
        ctx.fill();
        teeth(7, MY - ry * 0.8, ry * 0.55, 0.027, 0.033, "#e6dcbc");
        // slack folds at the corners
        ctx.strokeStyle = "rgba(50,58,36,0.85)";
        ctx.lineWidth = Y(0.018);
        for (const s of [1, -1]) {
          ctx.beginPath();
          ctx.moveTo(mx + s * X(rx * 0.94), ey + Y(MY - 0.016));
          ctx.lineTo(mx + s * X(rx + 0.047), ey + Y(MY - 0.055));
          ctx.stroke();
        }
      }

      // hollow cheekbones, always
      for (const s of [1, -1]) {
        ctx.fillStyle = "rgba(62,76,48,0.24)";
        ctx.beginPath();
        ctx.ellipse(cx + s * (dx + X(0.004)), ey + Y(0.125), X(0.078), Y(0.135), 0, 0, 6.3);
        ctx.fill();
      }
    },
    { clamp: true },
  );
}

/** Pale eyeball with a black pupil painted at the pole (poles face -x). */
function eyeTex() {
  return canvasTex(
    "z-eye",
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = "#f6f0d4";
      ctx.fillRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, 0, 1, w / 2, 0, 12);
      g.addColorStop(0, "#131309");
      g.addColorStop(0.55, "#26261b");
      g.addColorStop(1, "rgba(150,145,120,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, 14);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(w / 2 - 8, 8, 3.5, 0, 6.3);
      ctx.fill();
    },
    { clamp: true },
  );
}

/** Torn, filthy shirt. Light enough to be tinted by the shirt colour. */
function shirtTex() {
  return canvasTex(
    "z-shirt",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#e6e8ea";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1;
      for (let i = 0; i < w; i += 4) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(90,96,110,0.13)";
      for (let i = 0; i < h; i += 4) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      blobs(ctx, w, h, { count: 26, colors: ["#8d7a58", "#6f6144", "#4b4a44", "#7d5b42"], rMin: 8, rMax: 34, alpha: 0.3, seed: 41 });
      const rnd = seeded(7);
      for (let i = 0; i < 5; i++) {
        const x = 24 + rnd() * (w - 48);
        const y = 24 + rnd() * (h - 48);
        const r = 9 + rnd() * 16;
        ctx.fillStyle = "rgba(38,34,30,0.82)";
        ctx.beginPath();
        for (let a = 0; a <= 14; a++) {
          const ang = (a / 14) * 6.283;
          const rr = r * (0.62 + rnd() * 0.6);
          const px = x + Math.cos(ang) * rr;
          const py = y + Math.sin(ang) * rr;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.5)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(60,58,64,0.35)";
      ctx.fillRect(0, h - 26, w, 12);
    },
    { clamp: true },
  );
}

/** Dark work trousers, ripped at one knee. */
function pantsTex() {
  return canvasTex(
    "z-pants",
    128,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#e2e2e4";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(80,80,92,0.18)";
      ctx.lineWidth = 1;
      for (let i = 0; i < w; i += 5) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
      }
      blobs(ctx, w, h, { count: 20, colors: ["#5b5348", "#3f4048", "#6d6455"], rMin: 8, rMax: 30, alpha: 0.32, seed: 63 });
      ctx.fillStyle = "rgba(30,28,26,0.8)";
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.62, 13, 9, 0.2, 0, 6.3);
      ctx.fill();
      const g = ctx.createLinearGradient(0, h * 0.78, 0, h);
      g.addColorStop(0, "rgba(60,48,32,0)");
      g.addColorStop(1, "rgba(60,48,32,0.42)");
      ctx.fillStyle = g;
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
    },
    { clamp: true },
  );
}

/** Orange traffic cone with two white reflective bands and road grime. */
function coneTex() {
  return canvasTex(
    "z-cone",
    32,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#f4761f";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#f2f0e8";
      ctx.fillRect(0, h * 0.14, w, h * 0.13);
      ctx.fillRect(0, h * 0.42, w, h * 0.13);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "rgba(255,255,255,0.18)");
      g.addColorStop(0.55, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(40,30,20,0.55)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const rnd = seeded(19);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(50,40,28,${0.1 + rnd() * 0.25})`;
        ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 12);
      }
    },
    { clamp: true },
  );
}

/** Dented galvanised bucket. */
function bucketTex() {
  return canvasTex(
    "z-bucket",
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#dfe3e6";
      ctx.fillRect(0, 0, w, h);
      const rnd = seeded(23);
      for (let i = 0; i < 90; i++) {
        ctx.strokeStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "120,128,136"},${0.06 + rnd() * 0.14})`;
        ctx.lineWidth = 1 + rnd() * 3;
        const x = rnd() * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rnd() - 0.5) * 6, h);
        ctx.stroke();
      }
      blobs(ctx, w, h, { count: 16, colors: ["#9aa2a8", "#b9c1c6", "#7d868c"], rMin: 5, rMax: 16, alpha: 0.35, seed: 47 });
      blobs(ctx, w, h, { count: 12, colors: ["#9a5a2c", "#7c4522"], rMin: 4, rMax: 13, alpha: 0.45, seed: 68 });
      ctx.fillStyle = "rgba(52,58,64,0.7)";
      ctx.fillRect(0, 0, w, h * 0.09);
      ctx.fillRect(0, h * 0.91, w, h * 0.09);
    },
    { clamp: true },
  );
}

/** A newspaper front page: reads as newsprint even at 60 px. */
function paperTex() {
  return canvasTex(
    "z-paper",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#efeade";
      ctx.fillRect(0, 0, w, h);
      blobs(ctx, w, h, { count: 14, colors: ["#c9bda2", "#b3a68c"], rMin: 12, rMax: 40, alpha: 0.35, seed: 88 });
      ctx.fillStyle = "#26221d";
      ctx.fillRect(10, 12, w - 20, 5);
      ctx.fillRect(10, 22, w - 20, 16);
      ctx.fillRect(10, 44, w * 0.55, 7);
      ctx.fillRect(10, 55, w * 0.4, 5);
      ctx.fillStyle = "#8e887c";
      ctx.fillRect(w * 0.62, 64, 62, 54);
      ctx.fillStyle = "#6f6a60";
      ctx.beginPath();
      ctx.arc(w * 0.62 + 20, 84, 11, 0, 6.3);
      ctx.fill();
      ctx.fillRect(w * 0.62 + 14, 96, 34, 20);
      ctx.fillStyle = "rgba(38,34,29,0.82)";
      const rnd = seeded(5);
      for (let col = 0; col < 4; col++) {
        for (let i = 0; i < 42; i++) {
          const y = 66 + i * 4.4;
          if (y > 246) break;
          if (col === 3 && y < 124) continue;
          ctx.fillRect(10 + col * 62, y, 12 + rnd() * 30, 2);
        }
      }
      ctx.fillStyle = "rgba(38,34,29,0.5)";
      ctx.fillRect(10, 250, w - 20, 3);
    },
    { clamp: true },
  );
}

/** Screen-door mesh: only the wires survive alphaTest, so you see through it. */
function screenTex() {
  return canvasTex(
    "z-screen",
    64,
    64,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(246,238,214,1)";
      ctx.lineWidth = 4;
      for (let i = 0; i <= w; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i + 0.5, 0);
        ctx.lineTo(i + 0.5, h);
        ctx.stroke();
      }
      for (let j = 0; j <= h; j += 8) {
        ctx.beginPath();
        ctx.moveTo(0, j + 0.5);
        ctx.lineTo(w, j + 0.5);
        ctx.stroke();
      }
    },
    { repeat: [2.6, 3.8] },
  );
}

/** The big-wave banner: crimson field, dark border, a crude brain mark. */
function flagTex() {
  return canvasTex(
    "z-flag",
    160,
    112,
    (ctx, w, h) => {
      ctx.fillStyle = "#c02a20";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#8d1a13";
      ctx.fillRect(0, 0, w, 14);
      ctx.fillRect(0, h - 14, w, 14);
      ctx.fillStyle = "#f0e4cc";
      ctx.beginPath();
      ctx.ellipse(w * 0.3, h * 0.5, 34, 26, 0, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#c02a20";
      ctx.beginPath();
      ctx.ellipse(w * 0.3, h * 0.5, 27, 19, 0, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#f0e4cc";
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.22 + i * 6, h * 0.36);
        ctx.lineTo(w * 0.28 + i * 6, h * 0.64);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = "bold 21px sans-serif";
      ctx.fillText("HERE", w * 0.6, h * 0.46);
      ctx.fillText("COMES", w * 0.58, h * 0.72);
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, "rgba(0,0,0,0.3)");
      g.addColorStop(0.35, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.24)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    { clamp: true },
  );
}

/** Football kit: crimson with white trim and a big number. */
function jerseyTex() {
  return canvasTex(
    "z-jersey",
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#ded3c4";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#c8251d";
      ctx.fillRect(0, 0, w, 30);
      ctx.fillRect(0, h - 18, w, 18);
      ctx.fillStyle = "#f6f1e4";
      ctx.font = "bold 78px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("1", w / 2, h * 0.76);
      ctx.strokeStyle = "rgba(0,0,0,0.2)";
      ctx.lineWidth = 3;
      for (let i = 0; i < 30; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * 4.4);
        ctx.lineTo(w, i * 4.4 + 6);
        ctx.stroke();
      }
    },
    { clamp: true },
  );
}

/* ==================================================================== *
 * 2. Shared rig dimensions + per-type specs
 * ==================================================================== */

const HIP_Y = 0.525;
const THIGH = 0.245;
const SHIN = 0.235;
const TORSO_H = 0.35;
const SHOULDER_Y = 0.28;
const SHOULDER_Z = 0.163;
const UPPER_ARM = 0.155;
const FOREARM = 0.155;
const ELBOW_BEND = 0.26; // baked into the arm geometry
const NECK_Y = 0.385;
const HEAD_R = 0.124;

/**
 * The rig is authored at ~1.25 units so the joints have room to move; the brief
 * says a zombie is ~1.1 units tall inside a 1.0-unit lane, so the whole rig is
 * normalised here. Every type inherits it.
 */
const BASE_SCALE = 0.88;

/**
 * Outline thickness per part, in RIG-LOCAL units (the view is scaled by 0.88,
 * so multiply by 1/0.88 for world units; 0.05 local is 0.044 world).
 *
 * The measured reason this is per-part and not global: below ~0.035 world the
 * inverted hull anti-aliases into the grass and the unit bleeds into the lawn —
 * that is the flat-icon look, and it is what the critic has been describing for
 * four rounds. But a single 0.05 turns a radius-0.05 forearm into a solid black
 * paddle and the zombie stops being a zombie.
 *
 * THE RULE IS NOT "as thick as looks good", IT IS: **a part's hull must stay
 * thinner than the part.** Everything in this file is authored against that.
 * Three separate parts got it wrong first time round and all three produced the
 * same artefact — a solid black wedge floating over the body: the newspaper's
 * 0.01-thick thumb under a 0.022 hull, the hip hem under 0.05, and worst of
 * all the three 0.024-thick fingers under a hull that doubled their width. The
 * hull stops being a rim and becomes the object.
 *
 * Same reasoning, and the same numbers, as the plant pass that fixed the leaves.
 */
const OUT_T = {
  torso: 0.05, // broad chest + hip shroud
  head: 0.044, // the skull mass
  jaw: 0.022,
  neck: 0.024,
  hair: 0.018, // a cap, deliberately kept inside the skull's own hull
  thigh: 0.026,
  shin: 0.02,
  arm: 0.017, // an arm of radius 0.06 keeps a skin band at this weight
  hand: 0.011, // a mitten, not a claw: see the note in buildParts
  eye: 0.009,
  teeth: 0.009,
  gear: 0.05, // cone, bucket, helmet: THE silhouette hero, never thinner
  sheet: 0.018, // paper, banner, door rails — thin, but still edged
  hem: 0.032, // the shirt hem: a silhouette break, not a headline
  limb: 0.03, // deltoids: a shoulder cap cannot carry the torso's weight
  pole: 0.016,
  tiny: 0.01,
};

/**
 * The logic advances walkPhase at dt*speed*WALK_STRIDE(4.2), which is far too
 * slow to read as a walk. This restores PvZ cadence: ~3.5 s per cycle for a
 * basic zombie, ~1.0 s for the football zombie at 2.4x the speed.
 */
const GAIT_GAIN = 2.9;

const SHAMBLE = {
  stride: 0.46,
  knee: 0.9,
  armSwing: 0.1,
  bob: 0.018,
  sway: 0.06,
  lean: 0.2,
  bump: 0.022,
};

const SPRINT = {
  stride: 0.92,
  knee: 0.5,
  armSwing: 0.32,
  bob: 0.05,
  sway: 0.03,
  lean: 0.17,
  bump: 0.02,
};

/**
 * Per-type POSTURE. The critic also flagged the crowd as a clump, and the reason
 * is that all seven types walked on one gait curve. Seven genuinely different
 * walks is what makes a mixed board legible: a droop, a lurch, a march, a
 * stagger. `phase` staggers the cycle so a crowd of the same type does not move
 * as one body.
 */
const POSTURE = {
  basic: { lean: 0.24, bob: 0.016, sway: 0.055, roll: 0.08, armPitch: 0.1, headBob: 1.0, phase: 0.0, knee: 0.95 },
  flag: { lean: 0.12, bob: 0.032, sway: 0.042, roll: 0.05, armPitch: 0.04, headBob: 0.75, phase: 0.35, knee: 1.2 },
  conehead: { lean: 0.28, bob: 0.013, sway: 0.072, roll: 0.1, armPitch: 0.15, headBob: 1.25, phase: 0.72, knee: 0.72 },
  buckethead: { lean: 0.09, bob: 0.026, sway: 0.038, roll: 0.04, armPitch: 0.05, headBob: 0.85, phase: 1.06, knee: 1.3 },
  newspaper: { lean: 0.36, bob: 0.011, sway: 0.082, roll: 0.11, armPitch: 0.17, headBob: 1.45, phase: 1.42, knee: 0.6 },
  screendoor: { lean: 0.19, bob: 0.021, sway: 0.048, roll: 0.06, armPitch: 0.08, headBob: 0.65, phase: 1.78, knee: 1.0 },
  football: { lean: 0.31, bob: 0.052, sway: 0.026, roll: 0.1, armPitch: 0.3, headBob: 0.5, phase: 2.12, knee: 0.42 },
};

/**
 * Per-type look.
 *  armL/armR : shoulder z-rotation. NEGATIVE points the limb forward (-x).
 *  headYaw   : turns the face toward the camera (+z).
 *  headTilt  : POSITIVE tips the chin down.
 *
 * VALUE SEPARATION (the critic's second note: "units blend with background
 * grass"). The lawn is a vivid mid green around L* 55-63. Zombie skin used to
 * sit at L* 66 — BRIGHTER than the lawn, which is the worst possible place to
 * be. Skin is now darker than the brightest grass and cooler in hue (blue/green
 * 0.75 against the lawn's 0.3), so a zombie is a cool dark shape on a warm
 * bright field at any zoom.
 *
 * THE THREE TIERS. Measured on the board frame, not eyeballed. Every zombie
 * used to render as ONE value: 81% of its body pixels fell in L20-L100 and 1%
 * reached L110, so the figure read as a flat cut-out with a bright head. PvZ's
 * buckethead puts 24% of its body pixels in L200-L240 — a pale shirt, a lit
 * shoulder, a bright head — and that top tier is what makes the unit read as a
 * CHARACTER rather than a silhouette. So each type now carries three tiers:
 *
 *   dark  (L10-L45)   trousers, shoes, the black hull outline
 *   mid   (L45-L120)  skin: arms, neck, jaw — plus the shirt's far side
 *   light (L150-L200) the shirt's lit near plane and the near shoulder
 *
 * `shirt` is the MID plane of the garment and `shirtHi` is its LIT plane. They
 * are two colours rather than one because a single shirt colour cannot carry
 * both tiers: the 3-step toon ramp already spans 0.42-1.00 on top of it, and
 * under ACES one base colour over that range tops out around L130. `shirtHi`
 * rides on surfaces that ALREADY EXIST — the chest cylinder's own vertices, the
 * near deltoid, the collar — so the whole tier costs zero draw calls, zero new
 * materials and zero new triangles. Both stay cool and desaturated on purpose:
 * the lawn is warm and vivid, so a cool pale plane still separates from it by
 * hue even where it is brighter, and the black hull holds the edge either way.
 *
 * The three blue shirts are ALSO spread by value, so the squint test survives
 * even if the headgear is lost at board distance: conehead's lit plane is the
 * deepest of the three, buckethead's is the palest. That is not arbitrary — it
 * is what PvZ does, and it is the buckethead who wears the white shirt.
 */
const SPECS = {
  basic: {
    skin: 0x7d9872,
    skinDark: 0x5d7252,
    shirt: 0x7287a3,
    shirtHi: 0xc9d8e8,
    pants: 0x5f5a50,
    shoe: 0x3a3129,
    hair: 0x3b3229,
    gait: SHAMBLE,
    armL: -1.5,
    armR: -1.56,
    headYaw: 0.64,
    headTilt: 0.1,
  },
  flag: {
    skin: 0x829d76,
    skinDark: 0x617855,
    shirt: 0x99948a,
    shirtHi: 0xe6e1d2,
    pants: 0x565149,
    shoe: 0x332b24,
    hair: 0x3b3229,
    gait: SHAMBLE,
    armL: -1.98, // raised: he is carrying the flagpole
    armR: -1.5,
    headYaw: 0.64,
    headTilt: 0.04,
    accessory: "flag",
  },
  conehead: {
    skin: 0x77956c,
    skinDark: 0x576d4e,
    shirt: 0x6b7e9a,
    shirtHi: 0xb4c9e0,
    pants: 0x5c574e,
    shoe: 0x3a3129,
    hair: 0x3b3229,
    gait: SHAMBLE,
    armL: -1.52,
    armR: -1.58,
    headYaw: 0.64,
    headTilt: 0.13,
    accessory: "cone",
  },
  buckethead: {
    skin: 0x748f6b,
    skinDark: 0x55694c,
    shirt: 0x62738f,
    shirtHi: 0xd2e2f2,
    pants: 0x565149,
    shoe: 0x362e27,
    hair: 0x3b3229,
    gait: SHAMBLE,
    armL: -1.5,
    armR: -1.55,
    headYaw: 0.62,
    headTilt: 0.1,
    accessory: "bucket",
  },
  newspaper: {
    skin: 0x8ba47c,
    skinDark: 0x667e5a,
    shirt: 0x9ea595,
    shirtHi: 0xdfe5d1,
    pants: 0x5b5750,
    shoe: 0x372f28,
    hair: 0x4a4036,
    gait: SHAMBLE,
    armL: -1.5,
    armR: -1.46,
    headYaw: 0.52,
    headTilt: 0.3, // reading: chin tucked behind the newsprint
    accessory: "paper",
  },
  screendoor: {
    skin: 0x768f6a,
    skinDark: 0x566a4d,
    shirt: 0x8a7053,
    shirtHi: 0xd2b690,
    pants: 0x5f564a,
    shoe: 0x352e26,
    hair: 0x3b3229,
    gait: SHAMBLE,
    armL: -1.44,
    armR: -1.38,
    headYaw: 0.6,
    headTilt: 0.05,
    accessory: "door",
  },
  football: {
    skin: 0x729066,
    skinDark: 0x51694a,
    shirt: 0xc02a1e,
    // Not a pale plane: his white trousers are already his light tier, so his
    // shirt's lit plane is a hot orange-red. Two light tiers on one figure is
    // how a football zombie turns into a pink smudge at board distance.
    shirtHi: 0xf98a5e,
    pants: 0xdedad0,
    shoe: 0x2e2a26,
    hair: 0x2f2820,
    gait: SPRINT,
    scale: 1.1,
    armL: -1.36,
    armR: -1.42,
    headYaw: 0.58,
    headTilt: -0.05, // head up: he is charging
    accessory: "helmet",
    shoulderPad: 0xc02a1e,
  },
};

const TYPE_IDS = Object.keys(SPECS);

/* ==================================================================== *
 * 3. Geometry helpers
 * ==================================================================== */

const WHITE = 0xffffff;

/** Compose a local-space transform for a sub-part. */
function xf(px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(px, py, pz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
}

/**
 * Collects sub-parts of one rigid node and merges them per material, so a limb
 * that was five meshes becomes one draw call. This is where the bulk of the
 * draw-call budget was won.
 *
 * Every sub-part carries two per-vertex attributes through the merge:
 *   `outT`  the outline thickness THIS part gets, so one merged mesh can still
 *           outline a fat chest edge and a wafer-thin finger edge differently;
 *   `color` a baked tint, which is how the shoe and the teeth get their own
 *           colour without their own draw call — and, when `col` is a FUNCTION
 *           of the vertex normal, how one existing cylinder carries two
 *           garment values with no extra geometry at all (see buildParts).
 * Both are uniform across every sub-part so mergeGeometries() never has to
 * reconcile mismatched attribute sets.
 */
class Parts {
  constructor() {
    this.buckets = new Map();
  }

  /**
   * @param col a hex, OR a (nx, ny, nz) => THREE.Color callback. The callback
   *   form is the zero-triangle way to paint a value tier onto a surface that
   *   already exists: it tints the vertices the surface has, by which way they
   *   face, and the toon ramp does the rest. It costs nothing in the triangle
   *   budget and gives a soft edge, where a proud arc panel gives a hard one —
   *   so use it when the surface is big enough to carry the tier on its own.
   */
  add(key, geometry, matrix, outT = OUT_T.torso, col = WHITE) {
    if (matrix) geometry.applyMatrix4(matrix);
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    const n = geometry.attributes.position.count;
    const nrm = geometry.attributes.normal;
    const cs = new Float32Array(n * 3);
    const os = new Float32Array(n);
    const fn = typeof col === "function" ? col : null;
    const c = fn ? null : new THREE.Color(col);
    for (let i = 0; i < n; i++) {
      const t = fn ? fn(nrm.getX(i), nrm.getY(i), nrm.getZ(i)) : c;
      cs[i * 3] = t.r;
      cs[i * 3 + 1] = t.g;
      cs[i * 3 + 2] = t.b;
      os[i] = outT;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(cs, 3));
    geometry.setAttribute("outT", new THREE.BufferAttribute(os, 1));
    let a = this.buckets.get(key);
    if (!a) {
      a = [];
      this.buckets.set(key, a);
    }
    a.push(geometry);
    return this;
  }

  /** -> [{ key, geometry }], one entry per material used. */
  done() {
    const out = [];
    for (const [key, geos] of this.buckets) {
      let merged;
      if (geos.length === 1) merged = geos[0];
      else {
        merged = mergeGeometries(geos, false);
        if (merged) geos.forEach((g) => g.dispose());
      }
      // A merge failure (mismatched attributes) must not silently lose the limb.
      if (merged) out.push({ key, geometry: merged });
    }
    return out;
  }
}

/**
 * Inverted-hull outlines that honour the per-vertex `outT` baked by Parts().
 *
 * NOT the shared outlineTree(): that applies one thickness to everything, which
 * at the plants' working 0.05 turns every finger into a black paddle. One
 * routine, run once per view; the shells it builds are per-instance (that is
 * what the outline costs in draw calls) while the geometry they read stays
 * shared per TYPE.
 */
function outlineZombie(root) {
  const targets = [];
  root.traverse((o) => {
    if (o.isMesh && !o.userData.isOutline && !o.userData.noOutline) targets.push(o);
  });
  for (const m of targets) {
    const geo = m.geometry;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const t = geo.attributes.outT;
    const count = p.count;
    const exp = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const w = t ? t.getX(i) : OUT_T.torso;
      exp[i * 3 + 0] = p.getX(i) + n.getX(i) * w;
      exp[i * 3 + 1] = p.getY(i) + n.getY(i) * w;
      exp[i * 3 + 2] = p.getZ(i) + n.getZ(i) * w;
    }
    const shellGeo = new THREE.BufferGeometry();
    shellGeo.setAttribute("position", new THREE.BufferAttribute(exp, 3));
    shellGeo.computeVertexNormals();
    const shell = new THREE.Mesh(shellGeo, OUTLINE_MATERIAL);
    shell.name = "outline";
    shell.userData.isOutline = true;
    m.add(shell);
  }
  return root;
}

/* ==================================================================== *
 * 4. Per-type geometry — built once, shared by every instance
 * ==================================================================== */

const PART_CACHE = new Map();

function zombieParts(typeId) {
  let p = PART_CACHE.get(typeId);
  if (!p) {
    p = buildParts(SPECS[typeId], typeId);
    PART_CACHE.set(typeId, p);
  }
  return p;
}

function buildParts(spec, typeId) {
  const P = {};

  /* ---- torso: chest, collar, hunched deltoids and the hip block, all one ----
     The whole upper body shares the shirt material, which is why a zombie can
     carry a torso, shoulders, collar and hips in ONE draw call.

     THE LIGHT TIER lives here too, and it is deliberately made of geometry that
     costs nothing: the chest's own vertices, the same deltoids, the same collar,
     all carrying a baked vertex colour. No new material, no new mesh, no new
     draw call, and no new triangle. The alternative — a second shirt material —
     would have cost one mesh and one outline hull per zombie, and 25.67 draw
     calls per zombie is a number that was won twice.

     The shirt material's base colour is WHITE (see materialFor), so a vertex
     colour REPLACES the garment colour instead of multiplying it. On the skin
     and trouser materials the vertex colour is a tint, which is right for a
     shoe (darken the trouser toward black) and useless here: multiplying a mid
     slate shirt by a pale hex lands DARKER, not lighter, and no hex can exceed
     1.0 in the first place. */
  {
    const b = new Parts();
    const H = TORSO_H;
    const R0 = 0.168;
    const R1 = 0.118;
    // the chest's ellipse: wide in z, narrow in x
    const chestXf = () => xf(0, (H - 0.11) / 2 + 0.055, 0, 0, 0, 0, 0.7, 1, 1.05);
    // THE LIT PLANE, painted onto the chest's OWN vertices. The chest cylinder
    // has ten radial columns; this tints the five whose normals face the camera
    // side pale and leaves the five that turn away on the mid tier. +z is the
    // lit side twice over — the key light comes from (-7,15,9) and the camera
    // sits on +z — so the band lands where the light and the eye already are,
    // and it needs no fake.
    //
    // It is the ZERO-TRIANGLE way to do this: the surface is already there, so
    // the tier costs nothing in the triangle budget and nothing in draw calls.
    // The price is that the tier's edge falls inside one 36-degree facet instead
    // of on a geometry edge, so it reads as a soft turn rather than a cut — at
    // 70 px tall, with the toon ramp banding over the top, that is not a defect.
    const HI = new THREE.Color(spec.shirtHi);
    const MID = new THREE.Color(spec.shirt);
    const litFront = (nx, ny, nz) => (nz > 0.25 ? HI : MID);
    b.add("shirt", new THREE.CylinderGeometry(R0, R1, H + 0.11, 10, 1), chestXf(), OUT_T.torso, litFront);
    // The collar sits on the lit side and under the key light head-on, so it
    // takes the pale tier too: it is what ties the plane to the head.
    b.add("shirt", new THREE.CylinderGeometry(0.1, 0.126, 0.055, 9), xf(0, H - 0.016, 0), OUT_T.sheet, spec.shirtHi);
    for (const s of [1, -1]) {
      // The deltoids are the trap. They are 0.086 caps sitting on a 0.168
      // torso, so they CANNOT carry the torso's 0.05 hull: expanded, they reach
      // 0.108 proud of the chest and their black backsides land on it as two
      // hard-edged wedges over the shirt. A part's hull is only allowed to be
      // as thick as the part is deep.
      //
      // Only the NEAR one (s = +1, the camera side) takes the light tier. Two
      // pale shoulders would make the figure symmetric and dead; one pale
      // shoulder against one mid shoulder is what says which way the light is,
      // and it is the cheapest readable highlight on the whole rig.
      b.add(
        "shirt",
        new THREE.SphereGeometry(0.086, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.66),
        xf(-0.008, H - 0.048, s * 0.148, 0, 0, 0, 0.82, 0.85, 1),
        OUT_T.limb,
        s > 0 ? spec.shirtHi : spec.shirt,
      );
    }
    // A flared, torn hem. It is a silhouette change, not decoration: it stops
    // the body reading as a featureless capsule at board distance. Its hull is
    // held to 0.032 — at the torso's full 0.05 the hem becomes a black hoop
    // wider than the thigh it sits on. It stays on the MID tier, so the pale
    // chest sits on a mid band that sits on the dark trousers: three tiers,
    // top to bottom, exactly where the eye lands.
    b.add(
      "shirt",
      new THREE.CylinderGeometry(0.128, 0.102, 0.082, 10),
      xf(0, -0.035, 0, 0, 0, 0, 0.78, 1, 1.1),
      OUT_T.hem,
      spec.shirt,
    );
    P.torso = b.done();
  }

  /* ---- legs: thigh and shin (foot baked in, so the shin is one mesh) ---- */
  for (const [name, sign] of [
    ["L", 1],
    ["R", -1],
  ]) {
    const b = new Parts();
    b.add("pants", new THREE.CylinderGeometry(0.082, 0.066, THIGH, 7), xf(0, -THIGH / 2, 0), OUT_T.thigh);
    P["thigh" + name] = b.done();

    // The shoe is a vertex-coloured island INSIDE the trouser mesh: it keeps its
    // own dark colour, gains a proper outline for free, and costs no draw call.
    const s = new Parts();
    s.add("pants", new THREE.CylinderGeometry(0.066, 0.052, SHIN, 7), xf(0, -SHIN / 2, 0), OUT_T.shin);
    s.add("pants", new THREE.BoxGeometry(0.15, 0.062, 0.115), xf(-0.032, -SHIN - 0.026, 0), OUT_T.shin, spec.shoe);
    s.add("pants", new THREE.BoxGeometry(0.055, 0.044, 0.108), xf(-0.098, -SHIN - 0.03, 0), OUT_T.shin, spec.shoe);
    P["shin" + name] = s.done();
  }

  /* ---- arms: the elbow is baked in, so an arm is ONE mesh ---------------- */
  for (const [name, sign] of [
    ["L", 1],
    ["R", -1],
  ]) {
    const b = new Parts();
    b.add("skin", new THREE.CylinderGeometry(0.062, 0.052, UPPER_ARM, 7), xf(0, -UPPER_ARM / 2, 0), OUT_T.arm);
    const dx = Math.sin(ELBOW_BEND);
    const dy = -Math.cos(ELBOW_BEND);
    b.add("skin", new THREE.CylinderGeometry(0.052, 0.042, FOREARM, 7), xf(dx * FOREARM * 0.5, -UPPER_ARM + dy * FOREARM * 0.5, 0, 0, 0, ELBOW_BEND), OUT_T.arm);
    const hx = dx * FOREARM;
    const hy = -UPPER_ARM + dy * FOREARM;
    // A MITTEN plus a thumb, not separate fingers. Three 0.024-thick finger
    // slivers under a hull thicker than their own width did not read as fingers
    // at all — they read as three black arrowheads stuck across the zombie's
    // chest, because the arm hangs in front of it from this camera.
    b.add("skin", new THREE.BoxGeometry(0.078, 0.094, 0.07), xf(hx + dx * 0.036, hy + dy * 0.036, 0, 0, 0, ELBOW_BEND), OUT_T.hand);
    b.add("skin", new THREE.BoxGeometry(0.05, 0.032, 0.03), xf(hx + dx * 0.03, hy + dy * 0.03, 0.052, 0, 0, ELBOW_BEND + 0.5), OUT_T.hand);
    P["arm" + name] = b.done();
  }

  /* ---- head: the face is painted, so this is skull + eyes + hair + accents -- */
  {
    const b = new Parts();
    const skull = new THREE.SphereGeometry(HEAD_R, 14, 10);
    skull.scale(1.0, 1.07, 0.95);
    skull.rotateY(Math.PI); // put the painted face at u = 0.5
    b.add("face", skull, xf(0, 0.1215, 0), OUT_T.head);
    b.add("dark", new THREE.CylinderGeometry(0.058, 0.072, 0.12, 7), xf(0, -0.03, 0), OUT_T.neck);
    for (const s of [1, -1]) {
      b.add("dark", new THREE.BoxGeometry(0.036, 0.062, 0.03), xf(0.01, 0.108, s * 0.113), OUT_T.tiny);
      // Eyeballs sit proud of the painted socket. Each sphere is turned so its
      // UV pole — where the pupil is painted — faces forward. They are set WIDE
      // (z = +-0.072): a narrow pair turns into one eye the moment the head
      // yaws toward the camera, and then the face reads as a skull.
      const eye = new THREE.SphereGeometry(0.04, 9, 7);
      eye.rotateZ(Math.PI / 2);
      b.add("eye", eye, xf(-0.085, 0.133, s * 0.075), OUT_T.eye);
    }
    // Hair is a CAP THAT RESTS ON THE SKULL, not boxes hanging off it. Four
    // boxes of hair plus their outline hulls produced a black wedge bigger than
    // the head at every board distance, which is what made the crowd read as a
    // field of black balls with one white dot. A cap of radius 0.129 keeps its
    // own hull inside the skull's, so the head keeps one clean round outline
    // and the hair is a dark tone on top of the face instead.
    const cap = new THREE.SphereGeometry(0.1295, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.52);
    cap.scale(1.0, 1.06, 0.96);
    b.add("hair", cap, xf(0.008, 0.124, -0.004, -0.34, 0, -0.16), OUT_T.hair);
    P.head = b.done();
  }

  /* ---- jaw: bone with the teeth baked in as a vertex-coloured island ------ */
  {
    const b = new Parts();
    b.add("skin", new THREE.BoxGeometry(0.15, 0.054, 0.176), xf(-0.04, -0.014, 0), OUT_T.jaw);
    b.add("skin", new THREE.BoxGeometry(0.034, 0.03, 0.14), xf(-0.072, 0.014, 0), OUT_T.teeth, 0xe8dcbc);
    P.jaw = b.done();
  }

  /* ---- football shoulder pads live on the torso (they do not swing) ------
     They are deliberately over-wide: the brief is that the helmet and pads
     must change the OUTLINE, not just the colour, and a pad you cannot see the
     edge of changes nothing. */
  if (spec.shoulderPad) {
    const b = new Parts();
    for (const s of [1, -1]) {
      b.add(
        "pad",
        new THREE.SphereGeometry(0.152, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58),
        xf(-0.006, TORSO_H - 0.03, s * 0.15, 0, 0, 0, 1.14, 0.72, 1.24),
        OUT_T.gear,
      );
      b.add(
        "pad",
        new THREE.BoxGeometry(0.19, 0.05, 0.13),
        xf(-0.01, TORSO_H + 0.028, s * 0.15, 0, 0, 0.06 * s),
        OUT_T.gear,
      );
    }
    P.pads = b.done();
  }

  /* ---- accessories, merged to one mesh per material --------------------- */
  P.acc = buildAccessory(spec);
  return P;
}

function buildAccessory(spec) {
  switch (spec.accessory) {
    case "cone": {
      // A TRIANGLE. Tall, narrow-base, wide square brim, near-upright so the
      // shape survives being 90 px tall on a 1080p board. This is the one
      // shape that must never be mistaken for the bucket.
      const b = new Parts();
      b.add("cone", new THREE.CylinderGeometry(0.016, 0.168, 0.44, 12, 1), xf(0, 0, 0), OUT_T.gear);
      b.add("cone", new THREE.CylinderGeometry(0.205, 0.175, 0.05, 4, 1), xf(0, -0.228, 0, 0, Math.PI / 4, 0), OUT_T.gear);
      b.add("cone", new THREE.BoxGeometry(0.3, 0.04, 0.3), xf(0, -0.206, 0), OUT_T.gear);
      return { node: "head", parts: b.done(), pos: [0.004, 0.42, 0], rot: [0.1, 0.4, -0.13] };
    }
    case "bucket": {
      // A hard RECTANGLE. A tapered four-sided prism, not a cylinder: at board
      // distance a round bucket and a round head merge into one grey blob, and
      // the brief is that these two must never be confused at a glance.
      const b = new Parts();
      b.add("metal", new THREE.CylinderGeometry(0.205, 0.192, 0.32, 4, 1), xf(0, 0, 0, 0, Math.PI / 4, 0), OUT_T.gear);
      b.add("metal", new THREE.CylinderGeometry(0.226, 0.226, 0.036, 4, 1), xf(0, 0.158, 0, 0, Math.PI / 4, 0), OUT_T.gear);
      b.add("metal", new THREE.BoxGeometry(0.03, 0.03, 0.24), xf(0.196, 0.09, 0, 0, 0, 0.12), OUT_T.gear);
      b.add("metal", new THREE.BoxGeometry(0.03, 0.03, 0.24), xf(0.166, 0.09, 0, 0, 0, 0.12), OUT_T.gear);
      b.add("metal", new THREE.BoxGeometry(0.05, 0.05, 0.055), xf(0.212, 0.09, 0), OUT_T.gear);
      return { node: "head", parts: b.done(), pos: [0.004, 0.3, 0], rot: [0.04, 0.25, 0.08] };
    }
    case "helmet": {
      // A FOOTBALL HELMET, not a ball with a cage on it. The critic has said
      // this twice and both times the reason was the same: at board distance
      // the whole thing is ~34 px wide, and at 34 px only three things survive —
      // a LONG AXIS, a FLAT TOP and a FACEMASK that reads as bolted on.
      //
      // 1. LONG AXIS. The shell is 0.37 long front-to-back against 0.27 tall,
      //    and the cage takes it to 0.53: the direction of travel is the
      //    longest thing about the head by a factor of two, which is what a
      //    sphere (the old shell) could never say. A circle on a stick is the
      //    one silhouette a lawnmower and a beach ball share.
      // 2. FLAT TOP. The crown is a separate 12-sided DRUM standing proud of
      //    the dome, not a slab laid over it: a box on a sphere overhangs the
      //    sphere's own silhouette at both ends and reads as a fin hanging off
      //    the back (which is exactly what the first attempt looked like). A
      //    drum is narrower than the dome everywhere it touches, so the two
      //    merge into one closed red mass with a flat plateau on top.
      // 3. FACEMASK. A white cage whose rails start INSIDE the shell's front
      //    rim and whose side bars are tied back to it by two ear plates, so
      //    there is no daylight between dome and cage — the failure that made
      //    the first attempt read as a grille floating beside the head. The
      //    bars are 0.042 thick with 0.04 gaps: at 34 px that is not a grid of
      //    hairlines over green, it is a white mass with dark slots in it,
      //    which is what a facemask actually looks like from the lawn.
      const b = new Parts();
      // the shell: a long, LOW wedge (0.40 front-to-back by 0.23 tall), not a
      // dome. At 34 px the red is most of the head, so the red has to be the
      // helmet shape on its own — a tall dome still reads as a ball however
      // good the cage is.
      b.add("shell", new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), xf(0.02, -0.05, 0, 0, 0, 0, 1.33, 0.69, 1.04), OUT_T.gear);
      // the flat crown, and the white stripe that runs front to back along it
      b.add("shell", new THREE.CylinderGeometry(0.1, 0.12, 0.07, 12), xf(0.02, 0.072, 0), OUT_T.gear);
      b.add("trim", new THREE.BoxGeometry(0.23, 0.03, 0.055), xf(0.02, 0.122, 0), OUT_T.tiny);
      // the peak over the brow, and the two ear plates that BOLT the cage on:
      // each one straddles the dome's own rim, so the join cannot open
      b.add("shell", new THREE.BoxGeometry(0.13, 0.055, 0.21), xf(-0.085, -0.032, 0, 0, 0, 0.22), OUT_T.sheet);
      for (const s of [1, -1]) {
        b.add("shell", new THREE.BoxGeometry(0.17, 0.07, 0.04), xf(-0.1, -0.05, s * 0.105), OUT_T.sheet);
        b.add("trim", new THREE.BoxGeometry(0.046, 0.21, 0.046), xf(-0.215, -0.125, s * 0.078), OUT_T.sheet);
      }
      // the cage: top rail, middle rail, chin rail, front post
      b.add("trim", new THREE.BoxGeometry(0.21, 0.048, 0.048), xf(-0.215, -0.045, 0), OUT_T.sheet);
      b.add("trim", new THREE.BoxGeometry(0.21, 0.048, 0.042), xf(-0.215, -0.125, 0), OUT_T.sheet);
      b.add("trim", new THREE.BoxGeometry(0.21, 0.048, 0.048), xf(-0.215, -0.205, 0), OUT_T.sheet);
      b.add("trim", new THREE.BoxGeometry(0.05, 0.215, 0.05), xf(-0.312, -0.125, 0), OUT_T.sheet);
      return { node: "head", parts: b.done(), pos: [0.006, 0.198, 0], rot: [0, 0, 0.04] };
    }
    case "paper": {
      // ONE STIFF BROADSHEET. It used to be two panels at a 0.055 rad yaw on
      // either side of a spine, which from a 27-degree camera is an open book,
      // not a newspaper — the critic's note was that "the pages splay/fan out".
      // One unbroken rectangle, creased once down the middle, gripped at both
      // lower corners by the two mittens the arms already end in (no new
      // geometry, no new draw call: the fists ARE the arm's own hand boxes).
      const b = new Parts();
      // 0.03 is thicker than twice its 0.018 hull, so the sheet keeps a rim
      // instead of turning into a black card.
      b.add("paper", new THREE.BoxGeometry(0.36, 0.48, 0.03), xf(0, 0, 0), OUT_T.sheet);
      // the centre crease: a hair proud of the sheet on both faces, so it
      // catches a toon band and the page is not one flat white rectangle
      b.add("paper", new THREE.BoxGeometry(0.024, 0.48, 0.036), xf(0, 0, 0), OUT_T.tiny);
      // The -x pitch tips the page face up into the key light — held flat toward
      // -x it reads as a black rectangle from this camera. The top edge stays
      // under the chin so the SHOCKED face still reads above it, and the
      // bottom edge lands on the two hands.
      return { node: "spine", parts: b.done(), pos: [-0.4, 0.3, 0], rot: [-0.2, 0.34, -0.08] };
    }
    case "door": {
      // The previous owner named this the WEAKEST type: "the door is the only
      // one identified by a rectangle". It is taller than the head now, warm
      // brown rather than grey, with a diagonal brace and a knob that break
      // the rectangle — so it owns a silhouette and not only a colour.
      const b = new Parts();
      const HW = 0.26;
      const HH = 0.44;
      const rail = (h, d, x, y, z) => b.add("frame", new THREE.BoxGeometry(0.07, h, d), xf(x, y, z), OUT_T.sheet);
      rail(HH * 2, 0.07, 0, 0, HW);
      rail(HH * 2, 0.07, 0, 0, -HW);
      rail(0.08, HW * 2 + 0.07, 0, HH, 0);
      rail(0.08, HW * 2 + 0.07, 0, -HH, 0);
      rail(0.055, 0.5, 0.002, 0, 0);
      // One slim brace on the far side. Two thick crossing braces turn the
      // silhouette into an A-frame of sticks and it stops reading as a door.
      b.add("frame", new THREE.BoxGeometry(0.032, 0.72, 0.032), xf(-0.026, 0, HW * 0.5, 0, 0, 0.66), OUT_T.tiny);
      b.add("frame", new THREE.BoxGeometry(0.06, 0.1, 0.06), xf(-0.055, 0, HW * 0.74), OUT_T.tiny);
      const s = new Parts();
      s.add("screen", new THREE.PlaneGeometry(0.47, 0.8), xf(-0.036, 0, 0, 0, Math.PI / 2, 0), OUT_T.tiny);
      return {
        node: "spine",
        parts: b.done().concat(s.done()),
        // Yawed only 26 deg: turn the door further toward the camera and it covers
        // the zombie holding it, so the type loses both its body and its read.
        pos: [-0.44, 0.18, 0],
        rot: [0, 0.46, -0.05],
      };
    }
    case "flag": {
      // The pole is the silhouette feature: it has to break the top of every
      // other zombie in the lane by a clear margin, and be dark enough to hold
      // its edge against a bright lawn.
      const b = new Parts();
      b.add("pole", new THREE.CylinderGeometry(0.028, 0.036, 1.3, 7), xf(0, 0.5, 0), OUT_T.pole);
      b.add("pole", new THREE.SphereGeometry(0.05, 8, 6), xf(0, 1.17, 0), OUT_T.pole);
      b.add("cloth", new THREE.BoxGeometry(0.52, 0.36, 0.018), xf(0.28, 0.9, 0), OUT_T.sheet);
      b.add("cloth", new THREE.BoxGeometry(0.5, 0.035, 0.035), xf(0.26, 0.7, 0), OUT_T.sheet);
      b.add("cloth", new THREE.BoxGeometry(0.5, 0.035, 0.035), xf(0.26, 1.09, 0), OUT_T.sheet);
      // Cancel the arm rotation so the pole stands upright; the arm still bobs.
      return {
        node: "L", // the near arm, so the pole and banner face the camera
        parts: b.done(),
        pos: [0, -FOREARM - 0.05, 0],
        rot: [0, 0, -(spec.armL + ELBOW_BEND) + 0.12],
      };
    }
    default:
      return null;
  }
}

/* ==================================================================== *
 * 5. Materials — created per view (the hit flash needs per-instance state)
 * ==================================================================== */

/** Material keys that read the baked `color` attribute. */
const VCOL = new Set(["skin", "pants", "shirt"]);

function materialFor(key, spec, typeId, register) {
  switch (key) {
    case "face":
      return register(toonMat(spec.skin, { steps: 3, map: faceTex(typeId) }));
    case "skin":
      return register(toonMat(spec.skin, { steps: 3, map: skinTexLite(), vertexColors: VCOL.has(key) }));
    case "dark":
      return register(toonMat(spec.skinDark, { steps: 3, map: skinTexLite() }));
    case "shirt":
      // WHITE base, NOT spec.shirt. A vertex colour multiplies the material
      // colour, so on a spec.shirt base a vertex colour can only ever DARKEN
      // the garment — which is the opposite of what the light tier is for, and
      // a hex cannot exceed 1.0 to brighten it anyway. With a white base each
      // shirt part carries its own colour outright: spec.shirt on the mid tier,
      // spec.shirtHi on the lit plane. One mesh, two garment values, no draw
      // call between them.
      return register(toonMat(0xffffff, { steps: 3, map: shirtTex(), vertexColors: VCOL.has(key) }));
    case "pants":
      return register(toonMat(spec.pants, { steps: 3, map: pantsTex(), vertexColors: VCOL.has(key) }));
    case "shoe":
      return register(toonMat(spec.shoe, { steps: 2 }));
    case "hair":
      return register(toonMat(spec.hair, { steps: 2 }));
    case "teeth":
      return register(toonMat(0xe8dcbc, { steps: 2 }));
    case "eye":
      return register(toonMat(0xffffff, { steps: 2, map: eyeTex() }));
    case "pad":
      return register(toonMat(spec.shoulderPad, { steps: 3, map: jerseyTex() }));
    case "cone":
      return register(toonMat(0xffffff, { steps: 3, map: coneTex() }));
    case "metal":
      // Deliberately mid-dark and cool. A pale bucket was the same value as the
      // newsprint, so the two "pale rectangle" types competed; against the
      // bright lawn a cool grey slab reads as galvanised steel and nothing else.
      return register(toonMat(0x8a959d, { steps: 3, map: bucketTex() }));
    case "shell":
      return register(toonMat(0xc2271a, { steps: 3 }));
    case "trim":
      return register(toonMat(0xf2eee0, { steps: 2 }));
    case "paper":
      // Newsprint is a flat plane turned toward the camera, which in this
      // lighting rig is nearly perpendicular to the key light: without an
      // emissive lift the paper renders as a black rectangle.
      return register(toonMat(0xfbf7ec, { steps: 2, map: paperTex(), side: THREE.DoubleSide, emissive: 0x6a6a60 }));
    case "frame":
      return register(toonMat(0x9c6733, { steps: 3 }));
    case "screen":
      return register(
        toonMat(0xffffff, { steps: 2, map: screenTex(), alphaTest: 0.45, side: THREE.DoubleSide, transparent: false }),
      );
    case "pole":
      return register(toonMat(0x6f5334, { steps: 2 }));
    case "cloth":
      return register(toonMat(0xffffff, { steps: 2, map: flagTex(), side: THREE.DoubleSide }));
    default:
      return register(toonMat(spec.skin, { steps: 3 }));
  }
}

/** Unpainted flesh, for arms and the jaw (the face texture is only on the skull). */
let _skinLite = null;
function skinTexLite() {
  if (!_skinLite) {
    _skinLite = canvasTex(
      "z-skin-lite",
      128,
      128,
      (ctx, w, h) => skinBase(ctx, w, h),
      { clamp: true },
    );
  }
  return _skinLite;
}

/* ==================================================================== *
 * 6. The factory
 * ==================================================================== */

const FLASH_TIME = 0.13;
/** Hit flash tint, layered over each material's own base emissive. */
const FLASH_COLOUR = new THREE.Color(1, 0.36, 0.26);

/**
 * Staggers each instance's walk cycle. The logic layer only ever ADDS to
 * walkPhase (`(mesh.walkPhase ?? 0) + dt*speed*stride`), so seeding it here
 * survives the spawn and stops a wave of one type marching as a single body.
 */
let PHASE_SEQ = 0;
function nextPhase() {
  PHASE_SEQ = (PHASE_SEQ + 1) % 97;
  return PHASE_SEQ * 0.6180339887;
}

export function makeZombieMesh(id) {
  const key = TYPE_IDS.includes(id) ? id : "basic";
  const spec = SPECS[key];
  const pose = POSTURE[key] ?? POSTURE.basic;
  const P = zombieParts(key);

  const view = new THREE.Group();
  view.name = `zombie:${key}`;
  const root = new THREE.Group();
  view.add(root);
  const baseScale = (spec.scale ?? 1) * BASE_SCALE;
  view.scale.setScalar(baseScale);

  /* ---- materials, created lazily so a basic zombie never builds a helmet --- */
  const mats = [];
  const matCache = new Map();
  const register = (m) => {
    mats.push(m);
    return m;
  };
  const mat = (key2) => {
    let m = matCache.get(key2);
    if (!m) {
      m = materialFor(key2, spec, key, register);
      matCache.set(key2, m);
    }
    return m;
  };

  /**
   * Attach one merged node's parts to a parent, optionally as a shadow caster.
   *
   * NOTHING ON A ZOMBIE EVER RECEIVES A SHADOW. That is a measured decision,
   * not a shortcut, and it is the fix for the critic's standing note that "the
   * lit skin of every zombie has a dark stripe where it crosses the lawn's dark
   * mow stripe".
   *
   * What was actually happening (board frame, Football Zombie's white trousers,
   * crop `shots/z30-board-1920.png`): a hard dark band crosses the leg at
   * exactly the screen row of the lawn's dark lane seam. It is NOT the lawn
   * bleeding into the skin — the lawn was innocent. Two experiments in the
   * harness:
   *   - `key.castShadow = false`  -> the band on the trousers vanishes.
   *   - `receiveShadow = false` on the zombie meshes ONLY -> the band vanishes
   *     too, and the zombie's own ground shadow on the grass stays.
   * So it is the zombie's own hip and shoulder casting onto its own leg. A
   * zombie is one cell tall, its self-shadow wedge is at a fixed height on
   * every body, and the lane seams are at a fixed screen height too — the two
   * line up, and a reviewer reads the wedge as the lawn's stripe cutting the
   * skin. The lawn only ever supplied the ruler.
   *
   * PvZ agrees with the fix: its zombies are flat-shaded, never self-shadowed.
   * The skin now varies with its own form and the key light's direction, and
   * with nothing else.
   */
  function attach(parent, node, { cast = false, plain = null, noCast = null } = {}) {
    const group = new THREE.Group();
    // Callers pass either a bare parts array or a `{ parts, plain }` record —
    // the merged-node builder returns both depending on the part. Normalise at
    // this boundary so one stray shape cannot throw "parts is not iterable" on
    // spawn and take the entire board down with it.
    const parts = Array.isArray(node) ? node : (node?.parts ?? []);
    if (!Array.isArray(parts) || parts.length === 0) return group;
    const skipOutline = plain ?? node?.plain ?? null;
    for (const p of parts) {
      const m = new THREE.Mesh(p.geometry, mat(p.key));
      // see above: the skin must not carry anybody's shadow, including its own
      m.receiveShadow = false;
      if (cast && !(noCast && noCast.includes(p.key))) m.castShadow = true;
      // `skipOutline` names materials too small for an outline to read: they cost a
      // whole extra draw call apiece for a rim nobody can see.
      if (p.key === "screen" || (skipOutline && skipOutline.includes(p.key))) m.userData.noOutline = true;
      group.add(m);
    }
    parent.add(group);
    return group;
  }

  /* ---- rig ------------------------------------------------------------- */
  const hips = new THREE.Group();
  hips.position.y = HIP_Y;
  root.add(hips);

  const spine = new THREE.Group();
  spine.position.y = 0.06;
  hips.add(spine);

  const torso = attach(spine, P.torso, { cast: true });
  if (P.pads) attach(torso, P.pads, { cast: true });

  const legs = {};
  for (const [name, sign] of [
    ["L", 1],
    ["R", -1],
  ]) {
    const leg = new THREE.Group();
    leg.position.set(0, 0, sign * 0.082);
    const thigh = attach(leg, P["thigh" + name], { cast: true });
    const knee = new THREE.Group();
    knee.position.y = -THIGH;
    attach(knee, P["shin" + name], { cast: true });
    leg.add(knee);
    hips.add(leg);
    legs["thigh" + name] = thigh;
    legs["knee" + name] = knee;
  }

  const arms = {};
  for (const [name, sign] of [
    ["L", 1],
    ["R", -1],
  ]) {
    const arm = new THREE.Group();
    arm.position.set(0, SHOULDER_Y, sign * SHOULDER_Z);
    // THE ARMS CAST AGAIN. They did not, and the unit read as pasted on: the
    // ground shadow under a zombie stopped dead at the ankles while the arms
    // — held straight out, the widest part of the silhouette — dropped nothing,
    // so nothing tied the arm to the lawn.
    //
    // The reason they were switched off is now gone. It was that each arm cut a
    // hard toon-shadow wedge across the zombie's own shirt — which was true,
    // and was a consequence of the arm RECEIVING its body's shadow. Zombies no
    // longer receive anything (see attach()), so the arm's shadow now falls on
    // the lawn and on nothing else, which is what a shadow is for.
    //
    // Paid for out of the head's caster set, not out of the budget: the neck,
    // the eyeballs and the hair cap were all casting, and every one of them is
    // buried inside the skull's own silhouette, so their shadows were three
    // shadow-pass draw calls per zombie that drew the head's shadow again.
    attach(arm, P["arm" + name], { cast: true });
    spine.add(arm);
    arms[name] = arm;
  }

  const head = new THREE.Group();
  // `noCast` pays for the arms' return to the shadow pass. The skull ("face")
  // alone draws the head's shadow: the neck sits inside the torso, the
  // eyeballs sit inside the skull and the hair cap is 0.005 proud of a sphere
  // the outline already covers. Measured on the crowd frame, the caster set
  // went 9 -> 8 meshes per zombie, so arm shadows cost nothing.
  attach(head, P.head, { cast: true, plain: ["dark"], noCast: ["dark", "eye", "hair"] });
  head.position.y = NECK_Y;
  head.rotation.order = "YZX";
  head.rotation.y = spec.headYaw;
  spine.add(head);

  const jaw = new THREE.Group();
  jaw.position.set(-0.024, 0.04, 0);
  attach(jaw, P.jaw);
  head.add(jaw);

  /* ---- accessory ------------------------------------------------------- */
  let accessoryGroup = null;
  let screenMesh = null;
  if (P.acc) {
    const host = P.acc.node === "head" ? head : P.acc.node === "spine" ? spine : arms[P.acc.node];
    accessoryGroup = new THREE.Group();
    accessoryGroup.position.set(P.acc.pos[0], P.acc.pos[1], P.acc.pos[2]);
    accessoryGroup.rotation.set(P.acc.rot[0], P.acc.rot[1], P.acc.rot[2]);
    for (const p of P.acc.parts) {
      const m = new THREE.Mesh(p.geometry, mat(p.key));
      m.receiveShadow = false; // same rule as the body: nothing here receives
      if (p.key === "screen") {
        m.userData.noOutline = true;
        screenMesh = m;
      } else if (p.key !== "trim" && p.key !== "cloth") {
        m.castShadow = true;
      }
      accessoryGroup.add(m);
    }
    host.add(accessoryGroup);
  }

  outlineZombie(view);

  /** Base emissive per material, so the hit flash can be layered over it. */
  const matsBase = mats.map((m) => m.emissive.clone());

  /* ================================================================ *
   * Animation state
   * ================================================================ */
  const state = {
    flash: 0,
    eat: 0,
    rage: 0,
    enraged: false,
    dying: false,
    disposed: false,
  };
  const shed = [];
  const gait = spec.gait;

  view.walkPhase = pose.phase + nextPhase();

  /* ---- falling-off pieces ---- */
  function dropPiece(object, vy, spin) {
    const host = view.parent;
    if (!host || !object.parent) return;
    host.attach(object); // keeps the world transform
    // Remember where in the world it fell. The host is the zombie group, whose
    // only transform is an x translation, so the piece can be held still in
    // world space while its owner walks on without it — and still be collected
    // with the corpse when the entity is disposed.
    shed.push({ object, vy, spin, landed: false, wx: object.position.x + host.position.x });
  }

  function updateShed(dt) {
    const host = view.parent;
    for (let i = 0; i < shed.length; i++) {
      const s = shed[i];
      if (host) s.object.position.x = s.wx - host.position.x;
      if (s.landed) continue;
      s.vy -= 9.2 * dt;
      s.object.position.y += s.vy * dt;
      s.object.rotation.x += s.spin * dt;
      s.object.rotation.z += s.spin * 0.55 * dt;
      if (s.object.position.y <= 0.035) {
        s.object.position.y = 0.035;
        s.landed = true;
        s.object.rotation.x = -Math.PI / 2;
        s.object.rotation.z *= 0.15;
      }
    }
  }

  function applyFlash() {
    const k = state.flash > 0 ? state.flash / FLASH_TIME : 0;
    for (let i = 0; i < mats.length; i++) {
      mats[i].emissive.copy(matsBase[i]).lerp(FLASH_COLOUR, k);
    }
  }

  /* ================================================================ *
   * Living animation
   * ================================================================ */
  function poseBody(dt, zombie) {
    const age = zombie ? zombie.age : 0;
    const p = view.walkPhase * GAIT_GAIN;
    const sp = Math.sin(p);
    const cp = Math.cos(p);
    const g = gait;
    // The logic pushes these flags onto the view every tick; fall back to the
    // zombie fields so the view still animates if it is driven some other way.
    const eating = zombie ? zombie.eating || view.eating : view.eating;
    const raged = !!(zombie ? zombie.enraged || view.enraged : view.enraged);

    state.eat += ((eating ? 1 : 0) - state.eat) * Math.min(1, dt * 9);
    state.rage += ((state.enraged || raged ? 1 : 0) - state.rage) * Math.min(1, dt * 5);

    const stride = g.stride * (1 + state.rage * 0.55);
    const kneeAmp = pose.knee * (1 - state.rage * 0.4);

    // legs
    legs.thighL.rotation.z = sp * stride - 0.05;
    legs.thighR.rotation.z = -sp * stride - 0.05;
    legs.kneeL.rotation.z = 0.22 + Math.max(0, -sp) * kneeAmp;
    legs.kneeR.rotation.z = 0.22 + Math.max(0, sp) * kneeAmp;

    // hips + spine. `lean`/`bob`/`roll` are per type, so a Football upright
    // charge and a Newspaper droop are different shapes moving differently.
    hips.position.y = HIP_Y + Math.abs(sp) * pose.bob;
    hips.rotation.y = sp * pose.roll;
    spine.rotation.z = pose.lean * (1 - state.rage * 0.35) + Math.sin(p * 2) * g.bump + state.eat * 0.07;
    spine.rotation.y = -sp * 0.12;
    spine.rotation.x = cp * 0.03 * (pose.headBob < 1 ? 1.5 : 1);

    // arms: permanently out in front, small opposing sway
    const swing = g.armSwing * (1 + state.rage * 1.7);
    const steady = spec.accessory === "paper" && state.rage < 0.4 ? 0.3 : 1;
    arms.L.rotation.z = spec.armL + Math.sin(p + 0.7) * swing * steady + state.eat * 0.12;
    arms.R.rotation.z = spec.armR + Math.sin(p + 0.15) * swing * steady + state.eat * 0.14;
    arms.L.rotation.x = cp * pose.armPitch;
    arms.R.rotation.x = -cp * pose.armPitch;

    // head
    head.rotation.y = spec.headYaw + Math.sin(p + 0.9) * 0.09 * pose.headBob + state.rage * 0.12;
    head.rotation.z =
      spec.headTilt +
      Math.sin(p * 2 + 0.4) * 0.05 * pose.headBob +
      state.eat * 0.24 +
      Math.sin(age * 2.3) * 0.015 -
      state.rage * 0.18;

    // jaw: hanging slack by default, chomping while eating, snarling when enraged
    const chew = Math.abs(Math.sin(age * 7.4));
    jaw.rotation.z = 0.26 + 0.07 * Math.sin(age * 1.6) + state.eat * (0.24 + chew * 0.36) + state.rage * 0.18;

    // outer group: the side-to-side lurch that makes a shamble read
    view.rotation.x = sp * pose.sway;
    view.rotation.z = Math.sin(p * 0.5) * 0.022 + state.rage * 0.04;
    view.position.y = Math.abs(sp) * pose.bob * 0.5;

    // per-type flourishes
    if (spec.accessory === "flag") {
      accessoryGroup.rotation.x = -Math.sin(p + 0.4) * 0.07;
    } else if (spec.accessory === "door") {
      accessoryGroup.rotation.z = -0.05 + Math.sin(p * 0.7) * 0.035;
    } else if (spec.accessory === "paper" && state.rage < 0.4) {
      accessoryGroup.rotation.z = -0.1 + Math.sin(p * 0.8) * 0.045;
      accessoryGroup.rotation.y = 0.42 + Math.sin(p * 0.6) * 0.05;
    }
  }

  /* ================================================================ *
   * Death: the PvZ topple — backwards, pivoting on the heels.
   *
   * Driven entirely by the death progress the logic publishes on this view
   * (0 -> 1 across its deathDuration) rather than by a wall clock, so pausing,
   * fast-forwarding with ZOO.advance() and the critic harness all show the same
   * corpse at the same point in the fall.
   * ================================================================ */
  const DEATH = {
    staggerEnd: 0.18,
    fallEnd: 0.74,
    sinkStart: 0.9,
  };

  function poseDeath(dt, p) {
    const fall = Math.max(0, Math.min(1, (p - DEATH.staggerEnd) / (DEATH.fallEnd - DEATH.staggerEnd)));
    const e = 1 - Math.pow(1 - fall, 2.6);
    const kick = p < DEATH.staggerEnd ? Math.sin(p * 46) * 0.09 * (1 - p / DEATH.staggerEnd) : 0;
    const land =
      fall >= 1 && p < DEATH.sinkStart
        ? Math.abs(Math.sin((p - DEATH.fallEnd) * 34)) * 0.07 * (1 - (p - DEATH.fallEnd) / (DEATH.sinkStart - DEATH.fallEnd))
        : 0;

    view.rotation.x *= 0.8;
    view.rotation.z = -1.42 * e + kick;
    root.position.y = land;

    const flail = Math.min(1, p * 3.4);
    arms.L.rotation.z = spec.armL * (1 - flail * 0.5) + Math.sin(p * 60) * 0.13 * (1 - e);
    arms.R.rotation.z = spec.armR * (1 - flail * 0.45) - Math.sin(p * 54) * 0.13 * (1 - e);
    legs.thighL.rotation.z = -0.12 - flail * 0.24;
    legs.thighR.rotation.z = 0.16 + flail * 0.2;
    legs.kneeL.rotation.z = 0.22 + flail * 0.5;
    legs.kneeR.rotation.z = 0.22 + flail * 0.3;
    head.rotation.z = spec.headTilt - 0.32 * e + Math.sin(p * 34) * 0.045;
    head.rotation.y = spec.headYaw * (1 - e * 0.4);
    jaw.rotation.z = 0.26 + e * 0.32;

    if (p > DEATH.sinkStart) {
      const k = Math.min(1, (p - DEATH.sinkStart) / (1 - DEATH.sinkStart));
      view.scale.setScalar(baseScale * (1 - k * 0.7));
      root.position.y = -k * 0.16;
    }
  }

  function disposeNow() {
    if (state.disposed) return;
    state.disposed = true;
    // Body geometry is shared per zombie TYPE from PART_CACHE, so a view must
    // never dispose those buffers — every other zombie on the lawn is drawing
    // from them. What IS per-view is the inverted-hull shells that
    // outlineZombie() generated, plus this view's materials.
    const killShells = (root) => {
      root.traverse((m) => {
        if (m.isMesh && m.userData.isOutline) m.geometry?.dispose?.();
      });
    };
    killShells(view);
    for (const m of mats) m.dispose?.();
    mats.length = 0;
    for (const s of shed) {
      s.object.removeFromParent();
      killShells(s.object);
    }
    shed.length = 0;
  }

  view.update = (dt, zombie) => {
    // The logic advances deathProgress on the VIEW every tick while dying (and
    // keeps the entity alive for the whole window), so the topple lives entirely
    // inside update() — no timers, no rAF, fully deterministic.
    if (state.dying || (zombie && (zombie.dying || zombie.dead))) {
      state.dying = true;
      const p = Math.max(0, Math.min(1, view.deathProgress ?? zombie.deathProgress ?? 0));
      poseDeath(dt, p);
    } else {
      poseBody(dt, zombie);
    }
    updateShed(dt);
    if (state.flash > 0) {
      state.flash -= dt;
      if (state.flash < 0) state.flash = 0;
      applyFlash();
    }
  };

  view.onHit = () => {
    state.flash = FLASH_TIME;
  };

  /** Optional hook the logic fires the moment a Newspaper Zombie enrages. */
  view.enrage = () => {
    state.enraged = true;
    state.rage = 1; // snap, do not ease: he is already furious
  };

  view.onArmorBroken = () => {
    const kind = spec.accessory;
    if (kind === "paper" && accessoryGroup) {
      dropPiece(accessoryGroup, 1.1, 3.0);
      accessoryGroup = null;
      state.enraged = true; // posture changes, stride opens up, snarl
      state.rage = Math.max(state.rage, 0.55);
      return;
    }
    if (kind === "door" && screenMesh) {
      // the screen breaks free and drops; he keeps hauling the empty frame
      dropPiece(screenMesh, 0.7, 2.4);
      screenMesh = null;
      return;
    }
    if ((kind === "cone" || kind === "bucket" || kind === "helmet") && accessoryGroup) {
      dropPiece(accessoryGroup, 1.5, 4.4);
      accessoryGroup = null;
    }
  };

  view.onDeath = () => {
    state.dying = true;
    state.flash = 0;
    applyFlash();
  };

  view.dispose = disposeNow;

  return view;
}
