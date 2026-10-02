// p28-colour.mjs — the colour pipeline, solved rather than guessed.
//
// A colour in this tree is parsed by runtime/loader/color.js into sRGB 0..1 and then handed to three.js as a
// LINEAR albedo (renderer.js: new THREE.Color(r,g,b), no sRGB conversion). The frame is rendered into the
// grade composer's half-float target — where three.js applies NEITHER tone mapping nor an sRGB encode
// (build/three.module.js:20770 only tone-maps when currentRenderTarget === null) — then graded by
// scripts/look-default.js in linear (exposure 1.04, contrast 1.06, saturation 1.14, temperature -0.04) and
// only encoded to sRGB on the way to the canvas. So the number written in the file and the number that lands
// on screen are not the same number, and the gap is what made the gully pale: STRATA ran L 0.80-1.00, which
// is white, and the pipeline then brightened it further.
//
//   node tools/p28-colour.mjs [k]      # k = the light a face receives (1.0 = full sun on a square face)
import { oklchToRgb } from "../runtime/loader/color.js";

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const srgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// scripts/look-default.js, in the linear space the composer's target carries
const GRADE = { exposure: 1.04, contrast: 1.06, saturation: 1.14, temperature: -0.04 };
const grade = (c) => {
  let v = c.map((x) => x * GRADE.exposure);
  v[0] *= 1 + GRADE.temperature * 0.1;
  v[2] *= 1 - GRADE.temperature * 0.1;
  v = v.map((x) => (x - 0.5) * GRADE.contrast + 0.5);
  const l = lum(v);
  return v.map((x) => l + (x - l) * GRADE.saturation);
};
// albedo (sRGB 0..1, out of parseColor) x the light a face receives -> the 0..255 triple on screen
const screen = (albedo, k) => grade(albedo.map((x) => x * k)).map((x) => Math.round(clamp01(srgb(clamp01(x))) * 255));
const OLD = [
  ["STRATA[0]", 0.98, 0.10, 68, "the cream plate"],
  ["STRATA[1]", 0.88, 0.15, 44, null],
  ["STRATA[2]", 1.0, 0.05, 88, "the white plate"],
  ["STRATA[3]", 0.8, 0.16, 34, "the rust plate"],
  ["STRATA[4]", 0.94, 0.12, 56, null],
  ["grass lip", 0.88, 0.17, 132, "the pale green plate"],
];
// measured out of .shots/coh/r2-02.png: the sunlit white plate on the right wall, the sunlit rust plate on
// the same wall, and the rust plate where the wall turns into shadow. The two rust numbers bracket what a
// face receives: full sun on one, the wall's own shadow on the other.
const MEASURED = { "STRATA[2]": [246, 239, 221], "STRATA[3]": [131, 69, 44] };

const k = Number(process.argv[2] ?? 0.85);
// fit the light a measured plate received: the plate's own albedo is known, so the k that reproduces the
// measured triple is what that face was getting. Two plates, one in the sun and one in the wall's shadow,
// bracket what a face of this wall sees.
const fitK = (L, C, H, measured) => {
  const a = oklchToRgb(L, C, H);
  let lo = 0.01, hi = 3;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const out = screen(a, mid);
    if (out[0] + out[1] + out[2] < measured[0] + measured[1] + measured[2]) lo = mid; else hi = mid;
  }
  return { k: +((lo + hi) / 2).toFixed(3), screen: screen(a, (lo + hi) / 2) };
};
console.log(`light k = ${k}   (a face receiving this much light shows the numbers below)`);
for (const [n, L, C, H, what] of OLD) {
  const a = oklchToRgb(L, C, H);
  const m = MEASURED[n];
  console.log(`  ${n.padEnd(10)} ${`oklch(${L} ${C} ${H})`.padEnd(21)} screen=${JSON.stringify(screen(a, k)).padEnd(18)}`
    + `${what ? `// ${what}` : ""}${m ? `  MEASURED ${JSON.stringify(m)} -> that face got k = ${JSON.stringify(fitK(L, C, H, m))}` : ""}`);
}
const rgbToOklch = (rgb) => {
  // the OKLab matrices work on LINEAR sRGB, so the incoming triple is decoded first
  const lin = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  const l = Math.cbrt(0.4122214708 * lin[0] + 0.5363325363 * lin[1] + 0.0514459929 * lin[2]);
  const m = Math.cbrt(0.2119034982 * lin[0] + 0.6806995451 * lin[1] + 0.1073969566 * lin[2]);
  const s = Math.cbrt(0.0883024619 * lin[0] + 0.2817188376 * lin[1] + 0.6299787005 * lin[2]);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
};
// the triple a player should see in full sun -> the oklch that produces it through this pipeline
const solve = (target255, k) => {
  const want = target255.map((v) => v / 255);
  // the grade mixes the three channels, so each channel is bisected against the whole pipeline in turn
  // (Gauss-Seidel): the screen value of a channel rises with its own albedo, so a bisection always finds it
  let a = [...want];
  for (let pass = 0; pass < 6; pass++) {
    for (let j = 0; j < 3; j++) {
      let lo = 0, hi = 1;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        a[j] = mid;
        if (screen(a, k)[j] / 255 < want[j]) lo = mid; else hi = mid;
      }
      a[j] = (lo + hi) / 2;
    }
  }
  const [L, C, H] = rgbToOklch(a);
  const back = oklchToRgb(L, C, H);
  return { L: +L.toFixed(3), C: +C.toFixed(3), H: +H.toFixed(1), albedo: a.map((v) => +v.toFixed(3)),
    roundTrip: back.map((v) => +v.toFixed(3)), screen: screen(back, k) };
};

// One albedo, two lights: the sun on the open wall, and the cutting's own shadow — which is where most of
// this wall actually is, because the sun comes over one side of the gully and the other wall never sees it.
// The light those two are quoted at was measured, not assumed: with the palette this file had, a bed of
// known albedo measured (29, 10, 1) on the shadowed wall and (99, 49, 21) on the same wall's lit runs, which
// is this pipeline at k = 0.15 and k = 0.35. Everything below is solved against those two.
const solve2 = (sunT, shadowT, w = [1, 1], K = [0.35, 0.15]) => {
  const err = (a) => {
    const s = screen(a, K[0]), d = screen(a, K[1]);
    let e = 0;
    for (let i = 0; i < 3; i++) e += w[0] * (s[i] - sunT[i]) ** 2 + w[1] * (d[i] - shadowT[i]) ** 2;
    return e;
  };
  let best = [0.3, 0.15, 0.1], bestErr = err(best);
  // a coarse sweep then a local refine: three channels is small enough to search honestly
  for (let i = 0; i <= 24; i++) {
    for (let j = 0; j <= 24; j++) {
      for (let m = 0; m <= 24; m++) {
        const a = [i / 24, j / 24, m / 24].map((v) => Math.min(0.98, v * v * 0.98));
        const e = err(a);
        if (e < bestErr) { bestErr = e; best = a; }
      }
    }
  }
  const [L, C, H] = rgbToOklch(best);
  const rt = oklchToRgb(L, C, H);
  return { L: +L.toFixed(3), C: +C.toFixed(3), H: +H.toFixed(1), albedo: best.map((v) => +v.toFixed(3)),
    roundTrip: rt.map((v) => +v.toFixed(3)), err: Math.round(bestErr),
    sun: screen(rt, K[0]), shadow: screen(rt, K[1]), half: screen(rt, (K[0] + K[1]) / 2) };
};
// Two candidate ways to solve the same palette, because the pipeline's contrast is taken about mid grey and
// so a dark albedo loses its green and blue to the clamp in shadow: solve for what the band must look like
// in FULL SUN, or solve for what it must look like in the wall's own SHADOW and see what the sun makes of it.
const SETS = {
  sun: [["RUST_DARK", 84, 42, 32], ["RUST", 124, 64, 42], ["CLAY", 148, 82, 50], ["OCHRE", 170, 114, 60], ["BUFF", 184, 146, 94]],
  mid: [["RUST_DARK", 62, 33, 22], ["RUST", 86, 48, 32], ["CLAY", 110, 66, 43], ["OCHRE", 136, 92, 58], ["BUFF", 158, 118, 80]],
  shadow: [["RUST_DARK", 48, 24, 15], ["RUST", 66, 34, 21], ["CLAY", 84, 46, 28], ["OCHRE", 104, 66, 40], ["BUFF", 124, 92, 58]],
};
const K = (process.argv[3] ? process.argv.slice(3).map(Number) : [0.85, 0.45, 0.25]);
for (const [set, TARGETS] of Object.entries(SETS)) {
  console.log(`\n--- the palette solved for its value at k = ${k} in the ${set} ---`);
  for (const [name, r, g, b] of TARGETS) {
    const s = solve([r, g, b], k);
    console.log(`  ${name.padEnd(10)} oklch(${s.L} ${s.C} ${s.H})`.padEnd(30)
      + `albedo=${JSON.stringify(s.albedo).padEnd(24)}`
      + K.map((kk) => `k${kk}=${JSON.stringify(screen(s.roundTrip, kk))}`).join(" "));
  }
}
const GREENS = [["GRASS_LIP", 96, 122, 62], ["SCREE_A", 132, 96, 66], ["SCREE_B", 104, 72, 52]];
console.log(`\n--- the greens and the scree, solved at k = ${k} ---`);
for (const [name, r, g, b] of GREENS) {
  const s = solve([r, g, b], k);
  console.log(`  ${name.padEnd(10)} oklch(${s.L} ${s.C} ${s.H})`.padEnd(30)
    + `albedo=${JSON.stringify(s.albedo).padEnd(24)}`
    + K.map((kk) => `k${kk}=${JSON.stringify(screen(s.roundTrip, kk))}`).join(" "));
}

// The real brief: a bed that is dark rust where the sun reaches it AND a warm brown in the cutting's own
// shadow, which is where most of this wall is. Fitted to both at once, at the two light levels measured out
// of a frame of the gully (k 0.35 lit, k 0.15 shadowed).
const BOTH = [
  ["RUST_DARK", [148, 92, 52], [66, 33, 19]],
  ["RUST", [174, 116, 70], [86, 44, 26]],
  ["CLAY", [195, 139, 90], [99, 55, 35]],
  ["OCHRE", [212, 163, 110], [110, 70, 46]],
  ["BUFF", [226, 184, 134], [120, 86, 60]],
  ["GRASS_LIP", [120, 142, 76], [52, 64, 28]],
  ["SCREE_A", [186, 146, 104], [96, 62, 40]],
  ["SCREE_B", [156, 116, 82], [78, 48, 30]],
];
// The other way round: name the albedos and read what they measure. This is the one that decides the
// palette, because the ladder between the bands is a judgement about the picture, not a fit.
const ALBEDOS = [
  ["RUST_DARK", [0.64, 0.30, 0.20]],
  ["RUST", [0.76, 0.38, 0.25]],
  ["CLAY", [0.85, 0.48, 0.32]],
  ["OCHRE", [0.89, 0.59, 0.40]],
  ["BUFF", [0.92, 0.70, 0.50]],
  ["LIP", [0.55, 0.66, 0.31]],
  ["SCREE_A", [0.88, 0.64, 0.44]],
  ["SCREE_B", [0.72, 0.47, 0.30]],
];
console.log("\n--- named albedos, measured through the pipeline ---");
for (const [name, a] of ALBEDOS) {
  const [L, C, H] = rgbToOklch(a);
  const rt = oklchToRgb(L, C, H);
  console.log(`  ${name.padEnd(10)} oklch(${L.toFixed(3)} ${C.toFixed(3)} ${H.toFixed(1)})`.padEnd(30)
    + `rt=${JSON.stringify(rt.map((v) => +v.toFixed(3))).padEnd(24)}`
    + `k0.12=${JSON.stringify(screen(rt, 0.12)).padEnd(18)}k0.2=${JSON.stringify(screen(rt, 0.2)).padEnd(18)}`
    + `k0.3=${JSON.stringify(screen(rt, 0.3)).padEnd(18)}k0.45=${JSON.stringify(screen(rt, 0.45))}`);
}
console.log("\n--- fitted to BOTH lights at once (k 0.35 lit / 0.15 shadowed) ---");
for (const [name, sunT, shadowT] of BOTH) {
  const s = solve2(sunT, shadowT);
  console.log(`  ${name.padEnd(10)} oklch(${s.L} ${s.C} ${s.H})`.padEnd(30)
    + `albedo=${JSON.stringify(s.albedo).padEnd(24)}`
    + `lit=${JSON.stringify(s.sun).padEnd(18)}shadow=${JSON.stringify(s.shadow).padEnd(18)}err=${s.err}`);
}
