// P9-r8 · ring rule: the decision. Run once; see docs/logs/P9-r8.md.
const { rep, x, done } = require("./_patchlib.cjs");

// ---- 3 · the candidate table: a third value, and the two numbers that gate a candidate ----------
rep(x(`const RING_CANDIDATES = [
  { name: "light", css: "var(--plate-ring)" },
  { name: "dark", css: "var(--plate-ring-dark)" },
];`),
    x(`// Each candidate carries the sRGB it actually PAINTS, not the token it comes from: the light one is
// rgba(255,255,255,.82) composited on --plate #1d2340 -> rgb(215,216,221), and the ring sampler has to
// compare against the colour a reader sees, not against the declaration. plateDE is that colour against
// --plate, i.e. "can this rim still be told from the surface it is drawn on" — R7 measured 8.7 for the
// near-black #0b1030 and called the rim gone, so 18 is the floor and it is a floor on the CANDIDATE, not
// on the background.
const RING_CANDIDATES = [
  { name: "light", css: "var(--plate-ring)",       rgb: [215, 216, 221] },
  { name: "dark",  css: "var(--plate-ring-dark)",  rgb: [46, 51, 112] },
  { name: "gold",  css: "var(--plate-ring-gold)",  rgb: [192, 138, 46] },
];`),
    "3 candidate table");

// ---- 4 · the constants -------------------------------------------------------------------------
rep(x(`const RING_IN = 3.5, RING_OUT = 10, RING_SWITCH = 55, RING_HYST = 4, RING_PERIOD = 400;`),
    x(`// R8 additions, and the reason each number is the number it is:
//   RING_SHELL 5.0   the band the rule is judged on. R6/R7's acceptance (nearestMinDE) pairs each ring
//                    pixel with the SPATIALLY NEAREST pixel outside it, so it only ever sees the ~1px
//                    shell at 3.5..5px. Triggering the fallback on the sampler's own 3.5..10px band
//                    instead is a stricter question, and answering it here would flip rings on frames the
//                    acceptance calls fine.
//   RING_FLOOR  18    the brief's line for the bottom chips. A candidate that cannot reach it on the band
//                    in front of it is not a ring, whatever the rest of the frame looks like.
//   RING_RETURN 25    the dead band between leaving the fallback and coming back. Without it a chip whose
//                    primary scores 19 on one sample and 30 on the next would flip tiers every 400ms.
//                    Same reason R7 keeps 4 L* of hysteresis: a control standing near a switch must not
//                    dance on it.
const RING_IN = 3.5, RING_OUT = 10, RING_SWITCH = 55, RING_HYST = 4, RING_PERIOD = 400;
const RING_SHELL = 5.0, RING_FLOOR = 18, RING_RETURN = 25, RING_PLATE_MIN = 18;`),
    "4 constants");

// ---- 5 · the maths: CIE dE, which R7 deliberately did not need in the rule ------------------------
rep(x(`const lstarOf = (r, g, b) => 116 * labF(0.2126729 * srgbLin(r) + 0.7151522 * srgbLin(g) + 0.0721750 * srgbLin(b)) - 16;`),
    x(`const lstarOf = (r, g, b) => 116 * labF(0.2126729 * srgbLin(r) + 0.7151522 * srgbLin(g) + 0.0721750 * srgbLin(b)) - 16;
// P9-r8 · the rule now needs CHROMA as well as lightness, because "which of the two ends of the band is
// this" is not the same question as "can anything in this band be read at all". CIE76 dE*ab, D65, the
// same metric the acceptance probe measures off the composited frame — the two are deliberately the same
// maths, so the rule and the gate can be compared number for number instead of by vibe.
const labOf = (r, g, b) => { const R = srgbLin(r), G = srgbLin(g), B = srgbLin(b);
  const y = labF(0.2126729 * R + 0.7151522 * G + 0.0721750 * B);
  return [116 * y - 16,
    500 * (labF((0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047) - y),
    200 * (y - labF((0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883))]; };
const de76 = (A, B) => Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);`),
    "5 dE maths");

done();
