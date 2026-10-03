#!/usr/bin/env node
// P9-R8 · choose the third ring tier ON THE PIXELS, offline.
//
// Input: band-*.json — the raw sRGB of the ring band exactly as ui.js samples it (3.5..10 CSS px outside
// the chip silhouette, every pixel landing on another HUD control dropped), several frames per scene.
// Each pixel carries its DISTANCE from the rim, because two different questions get asked of this band
// and they are not the same question:
//
//   ACCEPTANCE band  3.5..5.0px   R6/R7's nearestMinDE pairs each ring pixel with the SPATIALLY NEAREST
//                                 band pixel, so it only ever sees the one-pixel shell outside the rim.
//                                 This is the number the brief is written in, so the rule's trigger has
//                                 to be on this band or the rule is answering a different question.
//   SAMPLER band     3.5..10px    what ringSample() itself looks at. A stricter, deeper question, and the
//                                 right one for comparing candidates — but not the one to fail a build on.
//
// Output per candidate: worst dE on each band, the same against --plate (does the rim still read AS a
// rim), the band L* distribution, the HP chip's own number, and the R7 mean-L* rule's verdict on it.
//
//   worst(c) = min over band pixels of dE76(lab(c), lab(pixel))
//   plate(c) = dE76(lab(c), lab(#1d2340))     a candidate is eligible only if plate(c) >= PLATE_MIN
//
// WHY A NEUTRAL MID TIER IS THE WRONG SHAPE (the finding this script exists to produce):
// the band under the chips is an unsaturated grey/teal CONTINUUM (board tints from near-black shadow to
// white road paint), so a candidate sitting in the middle of it in LIGHTNESS always has a crossing at its
// own lightness somewhere. Chroma is the lever that is left. R7's rejected #7d88a8 is a pale, barely
// chromatic blue-grey — the worst possible seat on that continuum, which is why it read washed out AND
// scored badly at the same time.
//
// Usage: node docs/shots/p9-r8/_ring-cand.mjs
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PLATE = [29, 35, 64];        // --plate #1d2340, the fill every ring is drawn on
const PLATE_MIN = 18;              // R7's measured floor: the rim has to read as a rim
const TARGET = 18;                 // the brief's line for the bottom chips
const SHELL_OUT = 5.0;             // the acceptance band: 3.5 .. 5.0 CSS px
const lin = new Float64Array(256);
for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const lab = (r, g, b) => { const y = f(0.2126729 * lin[r] + 0.7151522 * lin[g] + 0.0721750 * lin[b]);
  return [116 * y - 16, 500 * (f((0.4124564 * lin[r] + 0.3575761 * lin[g] + 0.1804375 * lin[b]) / 0.95047) - y),
          200 * (y - f((0.0193339 * lin[r] + 0.1191920 * lin[g] + 0.9503041 * lin[b]) / 1.08883))]; };
const dE = (A, B) => Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
const CH = (c) => Math.hypot(c[1], c[2]);
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const lstar = (p) => lab(p[0], p[1], p[2])[0];
const pad = (s, n) => String(s).padEnd(n);

const KEYS = ["boss-2208", "boss-phone", "start-2208", "start-phone"];
const G = {}, ALL = {};
for (const k of KEYS) {
  const p = resolve(HERE, `band-${k}.json`);
  if (!existsSync(p)) { console.log("missing " + p); process.exit(1); }
  const j = JSON.parse(readFileSync(p, "utf8"));
  const frames = j.frames ?? [{ chips: j.chips }];
  G[k] = frames.map((fr) => ({ chips: fr.chips.map((c) => ({ name: c.name, px: c.px })) }));
  // frame-to-frame variation, so "several frames" is a claim that can be checked rather than asserted
  const sig = (fr) => fr.chips.map((c) => { let s = 0; for (const q of c.px) s = (s * 31 + q[0] * 7 + q[1] * 13 + q[2] * 17) % 2147483647; return s; }).join("/");
  G[k].frames = frames.length;
  G[k].distinct = new Set(frames.map(sig)).size;
}
console.log("band = " + KEYS.join(" ") + "   3.5..10 CSS px outside the chip silhouette, other HUD controls dropped, one frame at a time");
console.log("");
console.log(pad("group", 13) + pad("frames", 8) + pad("distinct", 10) + pad("px", 9) + pad("shellPx", 9) + pad("minL", 7) + pad("p05L", 7) + pad("p50L", 7) + pad("p95L", 7) + pad("maxL", 7) + "meanL");
for (const k of KEYS) {
  const px = G[k].flatMap((fr) => fr.chips.flatMap((c) => c.px));
  const shell = px.filter((q) => q[3] <= SHELL_OUT);
  const L = px.map(lstar).sort((a, b) => a - b);
  const pc = (q) => L[Math.min(L.length - 1, Math.floor(L.length * q))].toFixed(1);
  let mn = 1e9, mx = -1e9, sum = 0; for (const v of L) { mn = Math.min(mn, v); mx = Math.max(mx, v); sum += v; }
  ALL[k] = { px, shell };
  console.log(pad(k, 13) + pad(G[k].frames, 8) + pad(G[k].distinct + "/" + G[k].frames, 10) + pad(px.length, 9) + pad(shell.length, 9)
    + pad(mn.toFixed(1), 7) + pad(pc(0.05), 7) + pad(pc(0.5), 7) + pad(pc(0.95), 7) + pad(mx.toFixed(1), 7) + (sum / L.length).toFixed(1));
}
let lo = 1e9, hi = -1e9;
for (const k of KEYS) for (const q of ALL[k].px) { const v = lstar(q); lo = Math.min(lo, v); hi = Math.max(hi, v); }
console.log("");
console.log("the band spans L* " + lo.toFixed(1) + ".." + hi.toFixed(1) + " — a CONTINUUM, not two poles. A candidate at the middle of that");
console.log("range in LIGHTNESS has a crossing at its own lightness somewhere, by construction. Chroma is the lever that is left.");
console.log("");

function score(rgb) {
  const c = lab(rgb[0], rgb[1], rgb[2]);
  const p = dE(c, lab(...PLATE));
  const o = { rgb, hex: "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join(""), L: +c[0].toFixed(1),
              a: +c[1].toFixed(1), b: +c[2].toFixed(1), C: +CH(c).toFixed(1), plate: +p.toFixed(1), eligible: p >= PLATE_MIN };
  o.by = {};
  let wShell = 1e9, wDeep = 1e9;
  for (const k of KEYS) {
    const worstOver = (list) => { let mn = 1e9, at = null;
      for (const q of list) { const v = dE(c, lab(q[0], q[1], q[2])); if (v < mn) { mn = v; at = q; } }
      return { v: +mn.toFixed(1), px: at }; };
    const s = worstOver(ALL[k].shell), dp = worstOver(ALL[k].px);
    const perChip = {};
    for (const fr of G[k]) for (const ch of fr.chips) {
      const r = worstOver(ch.px.filter((q) => q[3] <= SHELL_OUT));
      perChip[ch.name] = Math.min(perChip[ch.name] ?? 1e9, r.v);
    }
    let sum = 0; for (const q of ALL[k].px) sum += lstar(q);
    const meanL = sum / ALL[k].px.length;
    o.by[k] = { shell: s.v, deep: dp.v, px: s.px, perChip, meanL: +meanL.toFixed(1), r7rule: meanL >= 55 ? "dark" : "light" };
    wShell = Math.min(wShell, s.v); wDeep = Math.min(wDeep, dp.v);
  }
  o.worstShell = +wShell.toFixed(1); o.worstDeep = +wDeep.toFixed(1);
  return o;
}
function row(name, r) {
  const cols = KEYS.map((k) => pad(r.by[k].shell, 9));
  const hp = KEYS.map((k) => pad(r.by[k].perChip["#hud .hpchip"], 8)).join("");
  console.log(pad(name, 30) + pad("L" + r.L, 7) + pad("C" + r.C, 7) + pad(r.plate, 7) + cols.join("") + hp + pad(r.worstShell, 8) + pad(r.worstDeep, 8));
}
console.log("worst dE on the ACCEPTANCE shell (3.5.." + SHELL_OUT + "px), then the same on the sampler's deep band (3.5..10px):");
console.log(pad("candidate", 30) + pad("L*", 7) + pad("C*", 7) + pad("plate", 7)
  + KEYS.map((k) => pad(k.split("-")[0], 9)).join("")
  + KEYS.map((k) => pad("hp:" + k.split("-")[0], 8)).join("") + pad("WORST", 8) + pad("deep", 8));
const SHORT = [
  ["light  rgba(255,255,255,.82)", [215, 216, 221]],
  ["dark   #2e3370   (R7)", hex("#2e3370")],
  ["mid    #7d88a8   (R7 rejected)", hex("#7d88a8")],
  ["mid    #b09a70   brass", hex("#b09a70")],
  ["mid    #c9973a   amber", hex("#c9973a")],
  ["mid    #d8a63c   gold", hex("#d8a63c")],
  ["mid    #c08a2e   deep gold", hex("#c08a2e")],
  ["mid    #d2694a   terracotta", hex("#d2694a")],
  ["mid    #cf6a9c   magenta", hex("#cf6a9c")],
  ["mid    #b45fd0   violet", hex("#b45fd0")],
  ["mid    #3fbfae   teal", hex("#3fbfae")],
  ["mid    #7ad14b   green", hex("#7ad14b")],
  ["mid    #d8574f   red", hex("#d8574f")],
  ["mid    #b0b6c4   pale steel", hex("#b0b6c4")],
];
for (const [n, c] of SHORT) row(n, score(c));
console.log("");
console.log("R7's mean-L* rule on these bands (UNCHANGED in R8; the third tier only fires when this pick fails):");
for (const [n, c] of SHORT.slice(0, 2)) { const r = score(c); console.log("   " + pad(n, 30) + KEYS.map((k) => pad(k + " -> " + r.by[k].r7rule + " (meanL " + r.by[k].meanL + ")", 34)).join("")); }
console.log("");
console.log("target for every bottom chip in every scene: >= " + TARGET + " dE on the acceptance shell");
process.exit(0);
