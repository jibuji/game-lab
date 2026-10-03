// Replicate bakeFloorV's math (fall x vign against TIER.floor) to see the shape
// of the aim field the floor was built with, and how much of the plane each
// V band is aimed at. Offline, so it costs no browser cycle.
const BOARD_CX = -0.5, BOARD_CZ = 0.4;
const VIG_CX = BOARD_CX, VIG_CZ = BOARD_CZ - 0.8, VIG_RX = 12.0, VIG_RZ = 9.6, VIG_GAIN = 0.18;
const TIER_FLOOR = 18, TIER_SIL = 11;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const fall = (x, z) => {
  const dx = (x - BOARD_CX) / 9, dz = (z - BOARD_CZ) / 7;
  const r = Math.hypot(dx, dz) * (z < BOARD_CZ ? 1.16 : 0.92);
  return lerp(1, 0.11, clamp01((r - 0.66) / 0.62));
};
const vign = (x, z) => {
  const dx = (x - VIG_CX) / VIG_RX, dz = (z - VIG_CZ) / VIG_RZ;
  return lerp(1, VIG_GAIN, smoothstep((Math.hypot(dx, dz) - 0.34) / 0.72));
};
const bakeFloorV = (x, z) => Math.max(TIER_SIL - 3, TIER_FLOOR * fall(x, z) * vign(x, z));

const XS = [-9, -5, -1, 1, 5, 9];
console.log('AIMED floor V (0-255). rows = world z, cols = world x');
console.log('z / x  ' + XS.map((v) => String(v).padStart(7)).join(''));
for (const z of [10, 7, 4, 1, -2, -5, -8]) {
  console.log(String(z).padStart(4) + '   ' + XS.map((x) => bakeFloorV(x, z).toFixed(1).padStart(7)).join(''));
}
console.log('');
console.log('fall / vign along the centre column x=0:');
for (const z of [12, 9, 6, 3, 0, -3, -6, -9, -12]) {
  console.log(`  z=${String(z).padStart(3)}  fall=${fall(0, z).toFixed(3)}  vign=${vign(0, z).toFixed(3)}  aim=${bakeFloorV(0, z).toFixed(1)}`);
}
let n = 0, g = 0, m = 0, s = 0;
for (let x = -30; x < 30; x += 0.5) for (let z = -30; z < 30; z += 0.5) {
  const v = bakeFloorV(x, z); n++;
  if (v < 20) g++; else if (v < 40) m++; else s++;
}
console.log(`\naim field over the whole 60x60 plane: ground(V<20)=${(g / n * 100).toFixed(1)}%  mid=${(m / n * 100).toFixed(1)}%  subj+=${(s / n * 100).toFixed(1)}%`);
console.log(`  -> so the AIM is already only ${(m / n * 100).toFixed(1)}% mid. The render shows 55% mid.`);