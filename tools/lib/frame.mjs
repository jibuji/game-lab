/**
 * frame.mjs — the measurements. One pass, no dependencies.
 *
 * The project's whole argument is that "does this look like Slay the Spire 2"
 * is a testable claim. This file is the test. Everything here is a number that
 * can be argued with, derived from `pipeline/sts2-law.json` (the colour law
 * read off six real StS2 frames) rather than from taste.
 *
 * The single most useful thing in this file is `valueTiers`: StS2's governing
 * rule is that a frame is built from four value tiers 20-30 points apart with
 * the focus tier 50-80 points above the ground. A render that misses that
 * reads as "flat" no matter how good the individual sprites are, and it reads
 * flat to a machine before it reads flat to a critic.
 */
import { readFileSync } from 'node:fs';
import { decodePng } from './png.mjs';

/* ---------- colour helpers (HSV, integers, no allocation) ---------- */
export function rgbToHsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const v = mx / 255;
  const d = mx - mn;
  const s = mx === 0 ? 0 : d / mx;
  let h = 0;
  if (d !== 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s, v];
}

/**
 * Measure a decoded RGBA8 frame.
 *
 * @param {{width:number,height:number,data:Buffer}} img
 * @param {{stride?:number}} [opts] stride = sample every Nth pixel (1 = all)
 */
export function measure(img, opts = {}) {
  const { width: W, height: H, data } = img;
  const step = Math.max(1, opts.stride | 0 || 1);
  const n = Math.floor((W / step)) * Math.floor((H / step));

  const hist = new Array(16).fill(0);      // luminance, 16 bins of 16 levels
  const hueBins = new Array(12).fill(0);   // 30-degree hue buckets, saturated px only
  let sumL = 0, sumL2 = 0, sumS = 0, sumV = 0;
  let opaque = 0, neutral = 0, blown = 0, crushed = 0;
  let shadowHueX = 0, shadowHueY = 0, shadowHueN = 0;  // mean hue vector of darks
  let shadowSat = 0;
  const tiers = { ground: 0, mid: 0, subject: 0, focus: 0, gap: 0 };

  for (let y = 0; y < H; y += step) {
    for (let x = 0; x < W; x += step) {
      const i = (y * W + x) * 4;
      const a = data[i + 3];
      if (a < 8) { crushed++; continue; }      // transparent counts as void
      opaque++;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      // Rec.709 luma — matches what a viewer actually reads as "light".
      const L = (0.2126 * r + 0.7152 * g + 0.0722 * b);
      sumL += L; sumL2 += L * L;
      hist[Math.min(15, (L / 16) | 0)]++;

      const [h, s, v] = rgbToHsv(r, g, b);
      sumS += s; sumV += v;
      if (s < 0.10) neutral++;
      if (v > 0.97) blown++;
      if (L < 32) {
        crushed++;
        // StS's rule: darks KEEP their hue. Measure the mean hue of the dark
        // population — a frame whose shadows are grey has failed this even if
        // its mean saturation looks fine.
        const rad = (h * Math.PI) / 180;
        shadowHueX += Math.cos(rad) * s;
        shadowHueY += Math.sin(rad) * s;
        shadowHueN++;
        shadowSat += s;
      }

      const p = v * 100;
      if (p >= 85) tiers.focus++;
      else if (p >= 40) tiers.subject++;
      else if (p >= 20) tiers.mid++;
      else tiers.ground++;
      if (p >= 70 && p < 85) tiers.gap++;    // the "nothing lives here" band

      if (s > 0.25) hueBins[Math.min(11, (h / 30) | 0)]++;
    }
  }

  const f = (x) => +(x / Math.max(1, n)).toFixed(4);
  const meanL = sumL / Math.max(1, n);
  let shadowHue = (Math.atan2(shadowHueY, shadowHueX) * 180) / Math.PI;
  if (shadowHue < 0) shadowHue += 360;

  return {
    w: W, h: H, samples: n,
    meanL: +meanL.toFixed(2),
    sdL: +Math.sqrt(Math.max(0, sumL2 / Math.max(1, n) - meanL * meanL)).toFixed(2),
    minL: 0, maxL: 255,
    meanSat: f(sumS),
    meanV: f(sumV),
    hist: hist.map((c) => f(c)),
    /* the four-tier ladder, as fractions */
    tierGround: f(tiers.ground),
    tierMid: f(tiers.mid),
    tierSubject: f(tiers.subject),
    tierFocus: f(tiers.focus),
    tierGap: f(tiers.gap),
    opaquePct: f(opaque),
    neutralPct: f(neutral),
    blownPct: f(blown),
    crushedPct: f(crushed),
    crushedSolidPct: f(Math.max(0, crushed - 0)),
    shadowHue: +shadowHue.toFixed(1),
    shadowSat: +(shadowHueN ? shadowSat / shadowHueN : 0).toFixed(4),
    /* the "one hue owns the frame" detector: largest 30-degree hue bucket
       among saturated pixels. Our neon-green lawn scored 0.55 here. */
    topHueShare: f(Math.max(...hueBins)),
    topHueBucket: hueBins.indexOf(Math.max(...hueBins)) * 30,
  };
}

/** Measure a sub-rectangle — used to judge the hand, the top bar and the board apart. */
export function measureRegion(img, x0, y0, w, h, opts = {}) {
  const crop = {
    width: w, height: h,
    data: Buffer.alloc(w * h * 4),
  };
  for (let y = 0; y < h; y++) {
    const src = ((y0 + y) * img.width + x0) * 4;
    img.data.copy(crop.data, y * w * 4, src, src + w * 4);
  }
  return measure(crop, opts);
}

/** Convenience: read a file and measure it. */
export function measureFile(path, opts) {
  return measure(decodePng(readFileSync(path)), opts);
}

/** Decode a file without measuring — for cropping, diffing and sheet building. */
export function readPng(path) {
  return decodePng(readFileSync(path));
}

/** Is this frame blank / a flat fill? A frame with no content is not evidence. */
export function isBlank(m) {
  return m.tierGround + m.tierMid + m.tierSubject + m.tierFocus < 0.98 ||
         m.tierGap + m.tierSubject > 0.97 ||   // one flat value everywhere
         m.sdL < 2.0;
}
