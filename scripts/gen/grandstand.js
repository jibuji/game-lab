// The main grandstand: stepped terracing, a PACKED crowd of toy spectators, a roof on posts and a
// fascia board in the circuit's colours. Modelled facing -Z (the road), origin at the front-centre of
// its footing; params.len along X, params.rows, params.seed.
//
// Every colour the crowd wears comes out of one palette and the whole stand is drawn through a Batch,
// so six hundred figures cost the same dozen draw groups as six. That headroom is the point: the stand
// used to be a grey structure with a scattering of bodies in it, and the fix is more people, not fewer.
import { box, face, Batch, pick } from "../lib/mesh.js";

const TREAD = 0.92, RISE = 0.46, FRONT = 1.25;
const SEAT_PITCH = 0.6;          // one spectator every 60 cm: shoulder to shoulder, the way a stand fills
const SHIRT = [
  "#d9483b", "#3a5f9e", "#f2c14e", "#4f8f52", "#f4f1e8",
  "#26355c", "#e07a3a", "#7fb8de", "#b04a8a", "#d9d24a",
];
const SKIN = ["#f1c9a5", "#d9a57e", "#a8714f", "#6e4a33", "#f5d6bc"];
const HAIR = ["#3a2a20", "#6b4a2a", "#151515", "#c8902e", "#8fb8de"];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ROOF_T = 0.25;   // how thick the roof deck is; the soffit hangs under it
const P4 = (x, y, z) => [x, y, z];

export function geometry(ctx) {
  const { len = 48, rows = 9, seed = 3 } = ctx.params;
  const lod = ctx.lod;
  const hl = len / 2, back = rows * TREAD;
  const R = rng(seed);
  const b = new Batch(ctx);

  // --- terracing, the shell, the roof: flat colour, one group each ---------------------------------
  b.add("concrete", { color: "oklch(0.84 0.012 250)", roughness: 0.93, albedo: "assets/textures/weathered-concrete-panel.png" }, (c) => {
    box(c, 0, -1.5, 0.4, len, FRONT + 1.5, 0.8);
    for (let r = 0; r < rows; r++) box(c, 0, -1.5, 0.8 + r * TREAD + TREAD / 2, len, FRONT + 1.5 + (r + 1) * RISE, TREAD);
    box(c, 0, -1.5, back + 1.0, len + 0.6, FRONT + 1.5 + rows * RISE + 3.2, 0.4);
    for (const s of [-1, 1]) box(c, s * (hl + 0.15), -1.5, back / 2 + 0.6, 0.3, FRONT + 1.5 + rows * RISE + 0.6, back + 1.2);
  });
  // the dark wall the crowd is seen against, and the yellow nosing on every step: the two bands that
  // make a stand read as a stand from 60 m without a single spectator being legible
  b.add("seats", { color: "#2a3a5a", roughness: 0.55 }, (c) => {
    for (let r = 0; r < rows; r++) {
      const y = FRONT + (r + 1) * RISE, z = 0.8 + r * TREAD + TREAD * 0.66;
      box(c, 0, y - 0.06, z, len - 0.4, 0.16, 0.26);
    }
    box(c, 0, FRONT + rows * RISE + 1.6, back - 0.05, len, rows * RISE + 2.4, 0.2);
  });
  b.add("gold", { color: "#f2c14e", roughness: 0.6 }, (c) => {
    for (let r = 0; r < rows; r++) {
      const y = FRONT + (r + 1) * RISE, z = 0.8 + r * TREAD + TREAD * 0.24;
      box(c, 0, y, z, len - 0.5, 0.1, 0.16);
    }
  });
  b.add("rail", { color: "oklch(0.9 0.01 250)", metalness: 0.5, roughness: 0.4 }, (c) => {
    box(c, 0, FRONT + 0.95, 0.12, len, 0.07, 0.07);
    box(c, 0, FRONT + 0.5, 0.12, len, 0.06, 0.06);
    for (let x = -hl + 0.4; x <= hl; x += 2) box(c, x, FRONT, 0.12, 0.07, 1.0, 0.07);
  });
  b.add("roof", { color: "#3a5f9e", metalness: 0.3, roughness: 0.55 }, (c) => {
    const yb = FRONT + rows * RISE + 4.4, yf = yb - 1.3, zf = -1.4, zb = back + 1.2;
    for (let x = -hl + 0.3; x <= hl; x += len / 4) {
      box(c, x, FRONT, zf + 0.9, 0.3, yf - FRONT + 0.4, 0.3);
      box(c, x, FRONT + rows * RISE, zb - 0.1, 0.3, yb - FRONT - rows * RISE, 0.3);
    }
    const P = (x, y, z) => [x, y, z];
    const roof = [P(-hl - 1, yf, zf), P(hl + 1, yf, zf), P(hl + 1, yb, zb + 0.4), P(-hl - 1, yb, zb + 0.4)];
    const ref = [0, (yf + yb) / 2 - 3, (zf + zb) / 2];
    face(c, ref, roof);
    face(c, [0, 99, 0], roof.map(([x, y, z]) => [x, y - ROOF_T, z]));
  });
  // the soffit and its ribs. Seen from the road the underside of the roof is most of what a stand IS,
  // and an unbroken dark plane over the crowd reads as a hole rather than as a roof.
  b.add("soffit", { color: "#cfd6dd", metalness: 0, roughness: 0.85 }, (c) => {
    const yb = FRONT + rows * RISE + 4.4, yf = yb - 1.3, zf = -1.4, zb = back + 1.2;
    const ref = [0, (yf + yb) / 2 + 6, (zf + zb) / 2];
    face(c, ref, [P4(-hl - 1, yf - ROOF_T, zf), P4(hl + 1, yf - ROOF_T, zf), P4(hl + 1, yb - ROOF_T, zb + 0.4), P4(-hl - 1, yb - ROOF_T, zb + 0.4)]);
    const nRib = Math.max(4, Math.round(len / 3));
    for (let i = 0; i <= nRib; i++) {
      const x = -hl - 1 + (i * (len + 2)) / nRib;
      face(c, ref, [P4(x, yf - ROOF_T, zf), P4(x, yb - ROOF_T, zb + 0.4), P4(x + 0.16, yb - ROOF_T, zb + 0.4), P4(x + 0.16, yf - ROOF_T, zf)]);
    }
  });
  b.add("gold", { color: "#f2c14e", metalness: 0, roughness: 0.6 }, (c) => {
    const yb = FRONT + rows * RISE + 4.4, yf = yb - 1.3;
    box(c, 0, yf - 0.8, -1.46, len + 2, 0.8, 0.12, 0, false);
    box(c, 0, yf - 1.62, -1.46, len + 2, 0.12, 0.16, 0, false);
  });
  // a roof-line of bunting pennants, drawn as triangles between the fascia and the roof lip
  b.add("pennant", { color: "#f4f1e8", roughness: 0.85 }, (c) => {
    const yb = FRONT + rows * RISE + 4.4, yf = yb - 1.3;
    const n = Math.round(len / 2.2);
    for (let i = 0; i < n; i++) {
      const x = -hl + (i + 0.5) * (len / n);
      face(c, [x, yf, 2], [[x - 0.5, yf - 0.05, -1.42], [x + 0.5, yf - 0.05, -1.42], [x, yf - 1.05, -1.42]]);
    }
  });
  for (const col of ["#d9483b", "#3a5f9e", "#f2c14e", "#4f8f52"]) {
    b.add("pennant:" + col, { color: col, roughness: 0.85 }, (c) => {
      const yb = FRONT + rows * RISE + 4.4, yf = yb - 1.3;
      const n = Math.round(len / 2.2);
      for (let i = col === "#d9483b" ? 0 : col === "#3a5f9e" ? 1 : col === "#f2c14e" ? 2 : 3; i < n; i += 4) {
        const x = -hl + (i + 0.5) * (len / n);
        face(c, [x, yf, 2], [[x - 0.5, yf - 0.05, -1.44], [x + 0.5, yf - 0.05, -1.44], [x, yf - 1.05, -1.44]]);
      }
    });
  }

  // --- the crowd -----------------------------------------------------------------------------------
  // Every seat filled. Two aisles, and behind them a crush of people: the reference stand is the most
  // alive thing in the frame, and the cheapest way to say that is to put a body in every single seat.
  for (let r = 0; r < rows; r++) {
    const y = FRONT + (r + 1) * RISE + 0.1, z = 0.8 + r * TREAD + TREAD * 0.62;
    for (let x = -hl + 0.55; x < hl - 0.4; x += SEAT_PITCH) {
      // two gangways, the width of a person's shoulders, and a scattering of empty seats so it is not a rug
      const aisle = Math.abs(((x + hl) % (len / 3)) - len / 6) < 0.4;
      if (aisle || R() < 0.07) continue;
      const jx = x + (R() - 0.5) * 0.12, jz = z + (R() - 0.5) * 0.1;
      const sc = 0.94 + R() * 0.14;
      const cheer = R() < 0.3, hat = R() < 0.42;
      // the body: one block of shirt, one of skin, and a hat or a pair of arms in the air
      add(b, "shirt:" + pick(SHIRT, R()), (c) => box(c, jx, y, jz, 0.42 * sc, 0.52 * sc, 0.3));
      add(b, "skin:" + pick(SKIN, R()), (c) => box(c, jx, y + 0.53 * sc, jz, 0.25 * sc, 0.26 * sc, 0.25 * sc));
      if (hat) add(b, "hair:" + pick(HAIR, R()), (c) => box(c, jx, y + 0.76 * sc, jz, 0.29 * sc, 0.09 * sc, 0.29 * sc));
      else if (cheer) {
        const arm = pick(SHIRT, R());
        add(b, "shirt:" + arm, (c) => box(c, jx - 0.25 * sc, y + 0.62 * sc, jz, 0.11 * sc, 0.44 * sc, 0.11 * sc));
        add(b, "shirt:" + arm, (c) => box(c, jx + 0.25 * sc, y + 0.62 * sc, jz, 0.11 * sc, 0.44 * sc, 0.11 * sc));
      }
      // a handful carry a flag: a short pole and a rectangle of colour, the thing that reads as a crowd
      // and not a queue even from the far side of the circuit
      if (R() < 0.035) {
        const col = pick(["#d9483b", "#f2c14e", "#3a5f9e", "#f4f1e8"], R());
        add(b, "skin:" + pick(SKIN, R()), (c) => box(c, jx + 0.3 * sc, y + 0.55 * sc, jz, 0.05 * sc, 0.95 * sc, 0.05 * sc));
        add(b, "shirt:" + col, (c) => box(c, jx + 0.56 * sc, y + 0.85 * sc, jz, 0.5 * sc, 0.34 * sc, 0.04));
      }
    }
  }

  // a stewards' line along the front rail, in one colour, so the crush has an edge
  if (lod <= 3) {
    const n = Math.round(len / 2.6);
    for (let i = 0; i < n; i++) {
      const jx = -hl + (i + 0.5) * (len / n);
      add(b, "shirt:#26355c", (c) => box(c, jx, FRONT, -0.35, 0.4, 0.62, 0.26));
      add(b, "skin:#d9a57e", (c) => box(c, jx, FRONT + 0.63, -0.35, 0.24, 0.25, 0.24));
    }
  }
  b.flush();
}
// a batched piece: the layer key is the colour, so two spectators in the same shirt share one draw
function add(b, key, draw) {
  b.add(key, { color: key.slice(key.indexOf(":") + 1), roughness: 0.82 }, draw);
}

export function collider(ctx) {
  const { len = 48, rows = 9 } = ctx.params;
  box(ctx, 0, -1.5, 0.4, len, FRONT + 1.5, 0.8, 0, false);
  for (let r = 0; r < rows; r++) box(ctx, 0, -1.5, 0.8 + r * TREAD + TREAD / 2, len, FRONT + 1.5 + (r + 1) * RISE, TREAD, 0, false);
  box(ctx, 0, -1.5, rows * TREAD + 1.0, len + 0.6, FRONT + 1.5 + rows * RISE + 3.2, 0.4, 0, false);
}