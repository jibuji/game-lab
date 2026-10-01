// The main grandstand: stepped terracing in DEEP tiers, a PACKED crowd of toy spectators standing on it,
// and a deep cantilevered roof whose lip hangs several metres out over the front row, so from the road the
// crowd is seen against the dark soffit rather than in full sun. Modelled facing -Z (the road), origin at
// the front-centre of its footing; params.len along X, params.rows, params.seed, params.overhang.
//
// Every colour the crowd wears comes out of one palette and the whole stand is drawn through a Batch,
// so six hundred figures cost the same dozen draw groups as six. That headroom is the point: the stand
// used to be a grey structure with a scattering of bodies in it, and the fix is more people, not fewer.
// It is also why the tiers can be deep: a row costs two boxes under a material key that already exists,
// so a stand twice as tall and twice as deep costs the same thirteen draw groups as the low bleacher did.
import { box, face, beam, Batch, pick } from "../lib/mesh.js";

// Deep tiers. A 1.18 m tread with a 0.62 m rise is the rise of a real terrace: shallow enough that the
// front row can see the far side of the circuit, steep enough that fourteen of them are a building.
const TREAD = 1.18, RISE = 0.62, FRONT = 1.4;
const SEAT_PITCH = 0.62;          // one spectator every 62 cm: shoulder to shoulder, the way a stand fills
const OVERHANG = 5.0;             // how far the roof lip reaches out past the front row
const ROOF_T = 0.28;              // how thick the roof deck is; the soffit hangs under it
// Twelve, not twenty: a stand is three draw groups of structure and twelve of crowd, and the sixth
// shade of the same red buys nothing a player can name from the far side of the circuit.
const SHIRT = ["#d9483b", "#3a5f9e", "#f2c14e", "#4f8f52", "#f4f1e8", "#7fb8de"];
const SKIN = ["#f1c9a5", "#a8714f", "#6e4a33"];
const HAIR = ["#3a2a20", "#151515", "#c8902e"];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const P4 = (x, y, z) => [x, y, z];

export function geometry(ctx) {
  const { len = 48, rows = 14, seed = 3, overhang = OVERHANG } = ctx.params;
  const lod = ctx.lod;
  const hl = len / 2, back = rows * TREAD;
  // the roof: a wedge that starts `overhang` metres in FRONT of the stand and climbs to the back wall,
  // so its whole underside is what a spectator at the road sees, and the crowd stands in that shade.
  const yb = FRONT + rows * RISE + 3.6, yf = yb - 2.2, zf = -overhang, zb = back + 1.6;
  const R = rng(seed);
  const b = new Batch(ctx);

  // --- terracing, the shell, the roof: flat colour, one group each ---------------------------------
  b.add("concrete", { color: "oklch(0.84 0.012 250)", roughness: 0.93, albedo: "assets/textures/weathered-concrete-panel.png" }, (c) => {
    box(c, 0, -1.5, 0.4, len, FRONT + 1.5, 0.8);
    for (let r = 0; r < rows; r++) box(c, 0, -1.5, 0.8 + r * TREAD + TREAD / 2, len, FRONT + 1.5 + (r + 1) * RISE, TREAD);
    box(c, 0, -1.5, back + 1.0, len + 0.6, FRONT + 1.5 + rows * RISE + 4.4, 0.4);
    for (const s of [-1, 1]) box(c, s * (hl + 0.15), -1.5, back / 2 + 0.6, 0.3, FRONT + 1.5 + rows * RISE + 0.6, back + 1.2);
  });
  // the dark wall the crowd is seen against, and the yellow nosing on every step: the two bands that
  // make a stand read as a stand from 60 m without a single spectator being legible
  b.add("seats", { color: "#2a3a5a", roughness: 0.55 }, (c) => {
    for (let r = 0; r < rows; r++) {
      const y = FRONT + (r + 1) * RISE, z = 0.8 + r * TREAD + TREAD * 0.66;
      box(c, 0, y - 0.07, z, len - 0.4, 0.18, 0.3);
    }
    box(c, 0, FRONT + rows * RISE + 1.7, back - 0.05, len, rows * RISE + 2.6, 0.2);
  });
  b.add("gold", { color: "#f2c14e", roughness: 0.6 }, (c) => {
    for (let r = 0; r < rows; r++) {
      const y = FRONT + (r + 1) * RISE, z = 0.8 + r * TREAD + TREAD * 0.24;
      box(c, 0, y, z, len - 0.5, 0.12, 0.18);
    }
  });
  b.add("rail", { color: "oklch(0.9 0.01 250)", metalness: 0.5, roughness: 0.4 }, (c) => {
    box(c, 0, FRONT + 0.95, 0.12, len, 0.07, 0.07);
    box(c, 0, FRONT + 0.5, 0.12, len, 0.06, 0.06);
    for (let x = -hl + 0.4; x <= hl; x += 2) box(c, x, FRONT, 0.12, 0.07, 1.0, 0.07);
  });
  b.add("roof", { color: "#b6c0cb", metalness: 0.25, roughness: 0.6 }, (c) => {
    for (let x = -hl + 0.3; x <= hl; x += len / 5) {
      // the front post stands out on the verge carrying the cantilever: the silhouette the reference has
      box(c, x, FRONT, zf + 0.7, 0.34, yf - FRONT + 0.4, 0.34);
      box(c, x, FRONT + rows * RISE, zb - 0.1, 0.3, yb - FRONT - rows * RISE, 0.3);
    }
    const roof = [P4(-hl - 1, yf, zf), P4(hl + 1, yf, zf), P4(hl + 1, yb, zb + 0.4), P4(-hl - 1, yb, zb + 0.4)];
    const ref = [0, (yf + yb) / 2 - 3, (zf + zb) / 2];
    face(c, ref, roof);
    face(c, [0, 99, 0], roof.map(([x, y, z]) => [x, y - ROOF_T, z]));
  });
  // The soffit and its ribs, in SHADE. Seen from the road the underside of the roof is most of what a
  // stand IS, and a bright soffit over the crowd is the single reason ours read as a bleacher in the
  // sun rather than as a stand with six hundred people in its shadow.
  b.add("soffit", { color: "#5d6773", metalness: 0, roughness: 0.9 }, (c) => {
    const ref = [0, (yf + yb) / 2 + 6, (zf + zb) / 2];
    face(c, ref, [P4(-hl - 1, yf - ROOF_T, zf), P4(hl + 1, yf - ROOF_T, zf), P4(hl + 1, yb - ROOF_T, zb + 0.4), P4(-hl - 1, yb - ROOF_T, zb + 0.4)]);
    const nRib = Math.max(5, Math.round(len / 2.6));
    for (let i = 0; i <= nRib; i++) {
      const x = -hl - 1 + (i * (len + 2)) / nRib;
      face(c, ref, [P4(x, yf - ROOF_T, zf), P4(x, yb - ROOF_T, zb + 0.4), P4(x + 0.18, yb - ROOF_T, zb + 0.4), P4(x + 0.18, yf - ROOF_T, zf)]);
    }
    // the deep front truss: a chord under the lip and a raking strut back to the front post. Two boxes and
    // a beam, and the roof stops being a lid and starts being a structure.
    for (const s of [-1, 1]) {
      const x = s * (hl - 1.2);
      box(c, x, yf - ROOF_T - 0.55, zf + 0.25, 0.26, 1.1, 0.26);
      beam(c, [x, yf - ROOF_T - 1.0, zf + 0.25], [x, FRONT + 0.6, zf + 0.75], 0.14);
    }
    box(c, 0, yf - ROOF_T - 1.05, zf + 0.25, len, 0.2, 0.2);
  });
  // the fascia board under the lip: navy with a gold rail, the one saturated band the whole stand carries
  b.add("fascia", { color: "#2a3a5a", metalness: 0.1, roughness: 0.6 }, (c) => {
    box(c, 0, yf - 1.0, zf - 0.06, len + 2, 1.9, 0.14, 0, false);
    box(c, 0, yf - 0.02, zf - 0.06, len + 2, 0.2, 0.2, 0, false);
  });
  b.add("gold", { color: "#f2c14e", metalness: 0, roughness: 0.6 }, (c) => {
    box(c, 0, yf - 2.05, zf - 0.08, len + 2, 0.22, 0.18, 0, false);
  });
  // a roof-line of bunting pennants, drawn as triangles hanging off the fascia
  b.add("pennant", { color: "#f4f1e8", roughness: 0.85 }, (c) => {
    const n = Math.round(len / 2.2);
    for (let i = 0; i < n; i++) {
      const x = -hl + (i + 0.5) * (len / n);
      face(c, [x, yf, 2], [[x - 0.5, yf - 2.2, zf - 0.16], [x + 0.5, yf - 2.2, zf - 0.16], [x, yf - 3.2, zf - 0.16]]);
    }
  });
  for (const col of ["#d9483b", "#3a5f9e", "#f2c14e", "#4f8f52"]) {
    b.add("pennant:" + col, { color: col, roughness: 0.85 }, (c) => {
      const n = Math.round(len / 2.2);
      const off = col === "#d9483b" ? 0 : col === "#3a5f9e" ? 1 : col === "#f2c14e" ? 2 : 3;
      for (let i = off; i < n; i += 4) {
        const x = -hl + (i + 0.5) * (len / n);
        face(c, [x, yf, 2], [[x - 0.5, yf - 2.2, zf - 0.18], [x + 0.5, yf - 2.2, zf - 0.18], [x, yf - 3.2, zf - 0.18]]);
      }
    });
  }

  // --- the crowd -----------------------------------------------------------------------------------
  // Every seat filled. Two aisles, and behind them a crush of people: the reference stand is the most
  // alive thing in the frame, and the cheapest way to say that is to put a body in every single seat.
  for (let r = 0; r < rows; r++) {
    const y = FRONT + (r + 1) * RISE + 0.12, z = 0.8 + r * TREAD + TREAD * 0.62;
    for (let x = -hl + 0.55; x < hl - 0.4; x += SEAT_PITCH) {
      // two gangways, the width of a person's shoulders, and a scattering of empty seats so it is not a rug
      const aisle = Math.abs(((x + hl) % (len / 3)) - len / 6) < 0.4;
      if (aisle || R() < 0.06) continue;
      person(b, R, x + (R() - 0.5) * 0.12, y, z + (R() - 0.5) * 0.1, 0.94 + R() * 0.12);
    }
  }
  // the standing crush on the concourse behind the top row: the reference is packed top to bottom, and
  // the cheapest way to fill the last two metres is people with nowhere to sit
  for (let r = 0; r < 2; r++) {
    const y = FRONT + rows * RISE + 0.5 + r * 0.5, z = back - 0.2 + r * 0.85;
    for (let x = -hl + 0.6; x < hl - 0.5; x += SEAT_PITCH * 1.15) {
      if (R() < 0.1) continue;
      person(b, R, x + (R() - 0.5) * 0.16, y, z + (R() - 0.5) * 0.1, 0.96 + R() * 0.1);
    }
  }

  // a stewards' line along the front rail, in one colour, so the crush has an edge
  if (lod <= 3) {
    const n = Math.round(len / 2.6);
    for (let i = 0; i < n; i++) {
      const jx = -hl + (i + 0.5) * (len / n);
      add(b, "shirt:#26355c", (c) => box(c, jx, FRONT, -0.35, 0.34, 0.62, 0.26));
      add(b, "skin:#d9a57e", (c) => box(c, jx, FRONT + 0.63, -0.35, 0.22, 0.25, 0.22));
    }
  }
  b.flush();
}
// one seated spectator: shirt, head, and either a cap or a pair of arms in the air
function person(b, R, x, y, z, sc) {
  const cheer = R() < 0.3, hat = R() < 0.42;
  add(b, "shirt:" + pick(SHIRT, R()), (c) => box(c, x, y, z, 0.36 * sc, 0.54 * sc, 0.28));
  add(b, "skin:" + pick(SKIN, R()), (c) => box(c, x, y + 0.55 * sc, z, 0.22 * sc, 0.24 * sc, 0.22 * sc));
  if (hat) add(b, "hair:" + pick(HAIR, R()), (c) => box(c, x, y + 0.78 * sc, z, 0.26 * sc, 0.09 * sc, 0.26 * sc));
  else if (cheer) {
    const arm = pick(SHIRT, R());
    add(b, "shirt:" + arm, (c) => box(c, x - 0.22 * sc, y + 0.64 * sc, z, 0.1 * sc, 0.42 * sc, 0.1 * sc));
    add(b, "shirt:" + arm, (c) => box(c, x + 0.22 * sc, y + 0.64 * sc, z, 0.1 * sc, 0.42 * sc, 0.1 * sc));
  }
  // a handful carry a flag: a short pole and a rectangle of colour, the thing that reads as a crowd
  // and not a queue even from the far side of the circuit
  if (R() < 0.035) {
    const col = pick(["#d9483b", "#f2c14e", "#3a5f9e", "#f4f1e8"], R());
    add(b, "skin:" + pick(SKIN, R()), (c) => box(c, x + 0.27 * sc, y + 0.57 * sc, z, 0.05 * sc, 0.95 * sc, 0.05 * sc));
    add(b, "shirt:" + col, (c) => box(c, x + 0.5 * sc, y + 0.88 * sc, z, 0.46 * sc, 0.32 * sc, 0.04));
  }
}
// a batched piece: the layer key is the colour, so two spectators in the same shirt share one draw
function add(b, key, draw) {
  b.add(key, { color: key.slice(key.indexOf(":") + 1), roughness: 0.82 }, draw);
}

export function collider(ctx) {
  const { len = 48, rows = 14 } = ctx.params;
  box(ctx, 0, -1.5, 0.4, len, FRONT + 1.5, 0.8, 0, false);
  for (let r = 0; r < rows; r++) box(ctx, 0, -1.5, 0.8 + r * TREAD + TREAD / 2, len, FRONT + 1.5 + (r + 1) * RISE, TREAD, 0, false);
  box(ctx, 0, -1.5, rows * TREAD + 1.0, len + 0.6, FRONT + 1.5 + rows * RISE + 4.4, 0.4, 0, false);
}