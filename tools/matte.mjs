/**
 * matte.mjs — cut the painted assets out of their blue screen, grade them onto
 * the StS2 value ladder, and give each one a contour. This file is the ONLY
 * matte implementation in the project: tools/assets.mjs calls it.
 *
 * Why this exists: every asset in assets/generated/ was 100% opaque with zero
 * transparent pixels, which means the game was drawing each unit's entire
 * painted background onto the board as an opaque rectangle. A naive global
 * colour key is NOT the fix: these paintings have blue-shifted shadows inside
 * the subject (the hooded cloak, the shadowed stone), and a global key eats
 * them. What actually works is:
 *
 *   1. flood fill the background inward from the border — only the *connected*
 *      backdrop is removed, so a blue-ish pixel inside the subject survives;
 *   2. a two-pass chamfer distance transform from that region, so the cut gets
 *      a smooth 1-2px feather instead of a stair-stepped jaggies;
 *   3. despill — subtract the key's contribution from every partially
 *      transparent pixel and un-premultiply. This is the step that decides
 *      whether an edge reads as a clean cutout or as a cheap key, because
 *      without it every semi-transparent pixel carries a blue halo that shows
 *      up as a glowing fringe the moment the sprite is lit and scaled;
 *   4. trim to the subject's alpha bounding box with proportional padding, so
 *      the sprite fills its quad the way painted art is composed to.
 *
 * Then two grading passes, added after the StS2 audit (see src/design/tokens.ts
 * BAR/FIELD/MAT, "MEASURED FROM THE StS2 BAR AUDIT"). The audit measured all 26
 * mattes and found the subject sitting at V 7.8-26.3% (median), 39.5-93.4% of
 * opaque pixels below V15, and 25 of 26 with a rim BRIGHTER than the fill:
 * i.e. every unit read as a hole punched in the board, each with a lit rim
 * instead of a contour. StS2 wants the subject at V 40-70, dark kept to a
 * minority, and a 3-6px contour in the object's OWN hue at V 15-25.
 *
 *   5. levels — a monotone, hue-preserving remap of value that pins the
 *      subject's p5/p50/p95 onto V 25/55/90. Only the channels are scaled
 *      (rgb * k), so hue and saturation survive; the audit's rule "crush the
 *      shadows to V 5-8% but keep 25-40% of the saturation" is exactly this.
 *   6. contour — dilate the alpha mask by round(3.5 * W / 1024) px and fill
 *      the ring with the nearest interior colour scaled down to V 19% of its
 *      own luma. Scaling (not subtracting) is what keeps the edge a dark
 *      version of the fill instead of a dirty grey; a subtractive version
 *      greys out bright fills, which is the failure the audit named.
 *
 * Runs in headless Chrome because that is the only PNG decoder this project
 * has, and because canvas gives us ImageData + toDataURL for free.
 *
 *   node tools/matte.mjs                    # rematte everything, in place
 *   node tools/matte.mjs --check            # assert the gate, change nothing
 *   node tools/matte.mjs assets/raw/enemy-grunt.png --out /tmp/x.png
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, join, basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

/* ------------------------------------------------------------------ *
 * Grading numbers. Every one of these is a reference value from the
 * StS2 audit or a threshold the audit named, not a preference.
 * ------------------------------------------------------------------ */

/** Level targets, display value 0..1. The audit: subject V 40-70, focus
 *  budget "at most 5% of a frame above V80". Pinning p95 at 0.90 means 5% of
 *  the subject sits at/above V80 by construction, which is the whole budget —
 *  so the map also compresses above p95 (0.90 -> 0.97 across the top 5%)
 *  rather than letting painted highlights spend more than the budget. */
const LEVEL_LO = 0.05;   // where luma 0 lands: the audit's "shadows at V 5-8"
const LEVEL_P5 = 0.25;
const LEVEL_P50 = 0.55;  // middle of the V 40-70 subject band
const LEVEL_P95 = 0.90;
const LEVEL_HI = 0.97;

/** A subject whose p95-p5 is narrower than this is a flat wash — there is no
 *  curve to stretch, only noise to amplify, so it is skipped and reported
 *  rather than pulled into shape. 0.02 is ~1/12th of the 0.65 span the map
 *  produces; at that width a 1-LSB decoder wobble becomes 8 points of value. */
const MIN_RANGE = 0.02;
/** The control points must be distinct or the piecewise map has a vertical
 *  segment (an infinite gain at one luma). */
const MIN_GAP = 0.005;

/** Contour value, V 0..1. The audit's band is V 15-25 and StS2 never draws a
 *  black outline. 0.19 sits at the bottom of that band on purpose: the field's
 *  grass token (#2f3a20) measures V 0.211, so an outline at the top of the band
 *  would land on the grass value and the contour would vanish. Below the grass
 *  it still reads as a contour from the object's own hue at 2 value points. */
const CONTOUR_V = 0.19;
/** Outline width per 1024px of subject width: 2px on a 600px-wide trim,
 *  3px on a 1000px one. The audit's StS2 measurement is 3-6px of contour;
 *  sprites are shown at ~150px tall, so 2-3px at source scale is what survives
 *  the downscale. */
/**
 * Contour width, in source pixels per 1024px of bbox width.
 *
 * The audit's "3-6px contour" is a SCREEN measurement, and this pipeline cannot
 * know how large a sprite will be drawn — so this constant is the knob that
 * reconciles the two, and it has to be settled by looking at the game, not at
 * the asset.
 *
 * At the old 3.5 the ring is 2px on a 945px-tall source. The battle framing
 * drew a unit at ~59px, i.e. a 16x downscale, so the contour landed at 0.13px
 * on screen: technically present, optically absent. Worse, a ring thick enough
 * to survive that downscale (45-70 per 1024) claims ~20% of the sprite's opaque
 * pixels and the subject stops being a painting with an outline and becomes a
 * sticker with a hole in the middle.
 *
 * The real fix is on the render side: StS draws its characters around 700px
 * tall, which is 3-4% of a 1920 frame. Ours sat at 59px. Units are now ~1.9
 * world units on a 1.0 cell, so they land near 150px — a 6x downscale rather
 * than 16x. 20 per 1024 then puts ~2.5px of contour on screen, which reads,
 * while claiming only ~8% of the subject.
 */
const RING_PER_1024 = 20;
/** Guard, not a design value: a scale factor large enough to ask for a ring
 *  wider than the subject itself is a mistake, not a look. */
const RING_MAX = 160;

/* --- flat-tone blocking ---------------------------------------------------
 * StS2 blocks every form into 2-3 flat tones with a HARD value edge; the
 * yardstick is explicit that "明暗交界在角色上是硬边 (0~2px 过渡)". The raw
 * paintings are airbrushed, so `levels` alone — which is a monotone remap and
 * nothing else — leaves every unit a smooth photographic gradient. That is the
 * "pasted photographic sprite" the brief names: it is not that the unit lacks
 * a contour, it is that the unit has no *edges*. A painted sticker and a
 * cel-blocked standee are made of the same pixels; only the second one reads
 * as drawn.
 *
 * The plane VALUES below are the contract's, not a preference: dark side and
 * lit side inside the V40-70 subject band, specular in the focus band. What
 * makes a plane a plane is that every pixel in it lands on nearly the same
 * value (±12%), with the step between planes HARD — so the multiplier
 * approach that `levels` uses is the wrong tool here on purpose.
 */
const PLANE_SHADOW_V = 0.26;  // dark side, inside the subject band
const PLANE_BASE_V = 0.52;     // the body colour
const PLANE_LIT_V = 0.72;      // light side, top of the subject band
const PLANE_SPEC_V = 0.90;     // the specular slot, in the focus band
/** How much value survives INSIDE one plane. Zero would be a stencil; the
 *  yardstick still wants a lit plane and a shadow plane, not two greys, so the
 *  internal range is kept to a quarter of the plane's own value. */
const PLANE_INNER = 0.24;
/** Stone, bone and clay get NO specular at all (yardstick `materials` 2). A
 *  tower with a hot wedge on it reads as wet rock, not masonry. */
const STONE_PREFIX = /^(tower|relic)-/;
/** Metal's specular is hard-edged and NARROW — 2~6px on a 1920 frame. Above
 *  the 94th percentile there is very little paint, so a narrow slot is what
 *  makes it a wedge rather than a blob. */
const SPEC_QUANTILE = 0.94;
/** Band edges, as quantiles of the GRADED histogram. These are read after the
 *  levels pass on purpose: reading them before it is a real bug that looks
 *  like a mild one, because levels compresses the middle of the distribution
 *  so hard that quant(0.62) and quant(0.50) land in the same bin — every
 *  "median" pixel then satisfies the lit-plane test and the whole subject
 *  comes out a stop and a half too bright. */
const BAND_SHADOW_Q = 0.30;
const BAND_LIT_Q = 0.64;

/** --check gate. Each threshold is a sentence from the audit. */
const CHECK_MIN_CLEAR = 0.08;   // < 8% of the SOURCE image keyed out== nothing was
                                //   keyed out (measured on the source canvas:
                                //   the trimmed canvas has a ~14% clear floor
                                //   from its own proportional padding)
const CHECK_MED_LO = 0.40;      // the subject's median must be inside StS2's
const CHECK_MED_HI = 0.72;      //   V40-70 band; 0.72 leaves room for the
                                //   histogram bin and the ring's weight
const CHECK_DARK_MAX = 0.25;    // > 25% of the subject below V15 == mush

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
].filter(Boolean).find((p) => existsSync(p));
if (!CHROME) { console.error('matte: no Chrome. Set CHROME_PATH.'); process.exit(1); }

const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');
const VERBOSE = argv.includes('--verbose');
const outArg = argv.indexOf('--out');
const OUT = outArg >= 0 ? argv[outArg + 1] : null;
const THRESH = (() => { const i = argv.indexOf('--tol'); return i >= 0 ? parseFloat(argv[i + 1]) : 0.34; })();
const FEATHER = (() => { const i = argv.indexOf('--feather'); return i >= 0 ? parseFloat(argv[i + 1]) : 1.6; })();
/** Contour width override, for comparing widths without editing the constant. */
const RING_PER_ARG = (() => { const i = argv.indexOf('--ring-per'); return i >= 0 ? parseFloat(argv[i + 1]) : null; })();
/** `--no-block` re-mattes without the flat-tone pass, for before/after. */
const BLOCK = !argv.includes('--no-block');
/** `--block <n>` sets how many flat planes a blocked form gets (3 = shadow /
 *  base / lit, which is the yardstick's "2~3 层平涂"). 2 drops the lit plane. */
const BLOCK_PLANES = (() => { const i = argv.indexOf('--block'); return i >= 0 ? parseInt(argv[i + 1], 10) : 3; })();

const RAW = resolve('assets/raw');
const OUTDIR = resolve('assets/generated');

const inputs = (() => {
  const named = argv.filter((a) => !a.startsWith('--') && a !== OUT && !/^\d/.test(a));
  const files = named.filter((a) => a.toLowerCase().endsWith('.png'));
  if (files.length) return files.map((f) => resolve(f));
  return readdirSync(RAW).filter((f) => f.endsWith('.png')).sort().map((f) => join(RAW, f));
})();

const PORT = 9357;
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + resolve('tools/.matte2-profile'),
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  '--force-device-scale-factor=1', '--window-size=900,700', 'about:blank',
], { stdio: 'ignore' });
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch { /* gone */ } });

for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) break; } catch {}
  await sleep(200);
}

const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
};
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: 'about:blank' });
await sleep(200);

/**
 * The whole algorithm, as one expression evaluated in the page. Kept as a
 * string because it is self-contained and must not close over anything.
 * `opt` carries the grading numbers so the constants above stay the only
 * place they are written down.
 */
const MATTE_FN = `
window.__matte = async (b64, tol, feather, opt) => {
  const img = new Image();
  img.src = 'data:image/png;base64,' + b64;
  await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const src = g.getImageData(0, 0, W, H);
  const d = new Uint8ClampedArray(src.data);
  const n = W * H;

  const rgb = new Float32Array(n * 3);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    rgb[p*3] = d[i]/255; rgb[p*3+1] = d[i+1]/255; rgb[p*3+2] = d[i+2]/255;
  }

  // --- key colour: median of a 3px band around the border. The border is
  //     backdrop by construction (these were generated centred on the
  //     subject), and a median rejects any stray subject pixel that creeps in.
  const band = [];
  for (let x = 0; x < W; x++) {
    for (let k = 0; k < 3; k++) {
      band.push(x + k*W, x + (H-1-k)*W);
    }
  }
  for (let y = 0; y < H; y++) {
    for (let k = 0; k < 3; k++) {
      band.push(k*W + y, (W-1-k)*W + y);
    }
  }
  const med = [0,0,0];
  for (let ch = 0; ch < 3; ch++) {
    const arr = band.map(p => rgb[p*3+ch]).sort((a,b) => a-b);
    med[ch] = arr[arr.length >> 1];
  }

  // --- keyness per pixel. Distance in a luma-weighted RGB space, but with the
  //     luma term down-weighted: a backdrop that has a lighting gradient across
  //     it is still backdrop, and a distance that included brightness would
  //     split it into a keyable half and an unkeyable half.
  const keyness = new Float32Array(n);
  const keyLuma = 0.2126*med[0] + 0.7152*med[1] + 0.0722*med[2];
  for (let p = 0; p < n; p++) {
    const dr = rgb[p*3]   - med[0];
    const dg = rgb[p*3+1] - med[1];
    const db = rgb[p*3+2] - med[2];
    const dl = (0.2126*dr + 0.7152*dg + 0.0722*db);
    const dist = Math.sqrt(dr*dr + dg*dg + db*db - 0.55*dl*dl);
    keyness[p] = dist;
  }

  // --- flood fill the backdrop inward from the border. A global threshold
  //     would delete the blue-shifted shadows INSIDE the subject; connectivity
  //     is what separates "background" from "a blue pixel that happens to be
  //     in the middle of a cloak".
  const bg = new Uint8Array(n);
  const stack = new Int32Array(n);
  let sp = 0;
  const push = (p) => { if (!bg[p] && keyness[p] < tol) { bg[p] = 1; stack[sp++] = p; } };
  for (let x = 0; x < W; x++) { push(x); push(x + (H-1)*W); }
  for (let y = 0; y < H; y++) { push(y*W); push(y*W + W - 1); }
  while (sp > 0) {
    const p = stack[--sp];
    const x = p % W, y = (p / W) | 0;
    if (x > 0) push(p-1);
    if (x < W-1) push(p+1);
    if (y > 0) push(p-W);
    if (y < H-1) push(p+W);
  }

  // --- chamfer distance transform outward from the backdrop, two passes.
  //     Gives a smooth ramp at the silhouette instead of the 1px staircase a
  //     binary mask produces, which matters because these sprites are shown at
  //     ~150px tall: a staircase at 1024 is 6px of visible jaggies.
  const INF = 1e9;
  const distA = new Float32Array(n);
  for (let p = 0; p < n; p++) distA[p] = bg[p] ? 0 : INF;
  const D1 = 1, D2 = 1.41421356;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y*W + x;
      let v = distA[p];
      if (x > 0) v = Math.min(v, distA[p-1] + D1);
      if (y > 0) v = Math.min(v, distA[p-W] + D1);
      if (x > 0 && y > 0) v = Math.min(v, distA[p-W-1] + D2);
      if (x < W-1 && y > 0) v = Math.min(v, distA[p-W+1] + D2);
      distA[p] = v;
    }
  }
  for (let y = H-1; y >= 0; y--) {
    for (let x = W-1; x >= 0; x--) {
      const p = y*W + x;
      let v = distA[p];
      if (x < W-1) v = Math.min(v, distA[p+1] + D1);
      if (y < H-1) v = Math.min(v, distA[p+W] + D1);
      if (x < W-1 && y < H-1) v = Math.min(v, distA[p+W+1] + D2);
      if (x > 0 && y < H-1) v = Math.min(v, distA[p+W-1] + D2);
      distA[p] = v;
    }
  }

  // --- alpha: 0 across the backdrop, ramping to 1 over 'feather' pixels.
  const alpha = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const t = distA[p] / feather;
    alpha[p] = t <= 0 ? 0 : (t >= 1 ? 1 : t*t*(3 - 2*t));
  }
  // Any pixel the flood never reached AND that is close to the key colour is
  // a speck of backdrop trapped inside a hole in the subject (between an arm
  // and a torso, say). Kill those rather than leave islands.
  for (let p = 0; p < n; p++) if (keyness[p] < tol * 0.45) alpha[p] = 0;

  // --- despill. For a partially transparent pixel, what we observe is
  //     observed = fg*a + key*(1-a). Inverting that removes the backdrop's
  //     colour from the edge — without it every edge pixel carries the blue
  //     screen into the sprite and it glows the moment the board lights it.
  for (let p = 0; p < n; p++) {
    const a = alpha[p];
    const i = p*4;
    if (a <= 0.001) { d[i+3] = 0; continue; }
    if (a < 0.999) {
      const inv = 1 - a;
      for (let ch = 0; ch < 3; ch++) {
        let v = (d[i+ch]/255 - med[ch]*inv) / a;
        d[i+ch] = Math.max(0, Math.min(255, v*255));
      }
    }
    d[i+3] = Math.round(a * 255);
  }

  // --- how much of THIS image the key actually removed, measured on the
  //     source canvas. The trimmed+padded canvas cannot be used for this:
  //     proportional padding alone makes ~14% of it clear, so a threshold on
  //     the output canvas could never fire (measured: a deliberately
  //     un-keyable input still reported 14.2% clear). This is the number that
  //     answers "was anything keyed out at all".
  let keyedN = 0;
  for (let p = 0; p < n; p++) if (d[p*4+3] === 0) keyedN++;
  const keyedPct = keyedN / n;

  // --- trim to the alpha bounding box, then add proportional padding so the
  //     subject does not touch the quad edge. Painted assets are composed with
  //     a margin; cropping that away is what makes a cutout look pasted on.
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (d[(y*W+x)*4+3] > 6) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { error: 'empty matte — flood fill consumed the subject', tol, key: med };

  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const padX = Math.round(bw * 0.04), padY = Math.round(bh * 0.04);
  // Outline width follows the subject's own width, so a 1000px card gets a
  // thicker contour than a 500px relic and both land at the same visual weight
  // once they are drawn at board scale.
  const ring = Math.max(1, Math.min(opt.ringMax, Math.round(opt.ringPer * bw / 1024)));
  // The canvas grows by the ring on every side rather than clipping it at the
  // source border: card-fireball's subject is already 1017px wide of 1024.
  const nw = bw + 2*(padX + ring), nh = bh + 2*(padY + ring);
  const ox = padX + ring, oy = padY + ring;
  const out = new Uint8ClampedArray(nw*nh*4);
  for (let y = 0; y < bh; y++) {
    const srcOff = ((y + minY)*W + minX)*4;
    out.set(d.subarray(srcOff, srcOff + bw*4), ((y + oy)*nw + ox)*4);
  }

  const N = nw*nh;
  const lumaOf = (r, gg, b) => 0.2126*r + 0.7152*gg + 0.0722*b;
  const cl = (v) => v < 0 ? 0 : (v > 255 ? 255 : v);

  // ---------------- levels ----------------
  // Histogram of the subject's value, then a monotone piecewise-linear map
  // through four control points. Quantiles are read off a 2048-bin histogram
  // rather than a sort: these buffers reach 1.5M pixels, and 1/2048 is finer
  // than any value step the eye or the gate can resolve.
  const NB = 2048;
  const hist = new Int32Array(NB);
  let opaqueN = 0, preBlack = 0;
  for (let p = 0; p < N; p++) {
    if (out[p*4+3] < 128) continue;
    const L = lumaOf(out[p*4]/255, out[p*4+1]/255, out[p*4+2]/255);
    if (L <= 1e-4) preBlack++;
    hist[Math.min(NB-1, (L*NB)|0)]++;
    opaqueN++;
  }
  const quant = (f) => {
    const want = Math.max(1, Math.ceil(f * opaqueN));
    let acc = 0;
    for (let i = 0; i < NB; i++) { acc += hist[i]; if (acc >= want) return (i + 0.5)/NB; }
    return 1;
  };
  const p5 = opaqueN ? quant(0.05) : 0;
  const p50 = opaqueN ? quant(0.50) : 0;
  const p95 = opaqueN ? quant(0.95) : 0;
  const flat = opaqueN < 64 || (p95 - p5) < opt.minRange || (p50 - p5) < opt.minGap || (p95 - p50) < opt.minGap;
  const xs = [0, p5, p50, p95, 1];
  const ys = [opt.levelLo, opt.levelP5, opt.levelP50, opt.levelP95, opt.levelHi];
  const mapL = (L) => {
    for (let i = 1; i < 5; i++) {
      if (L <= xs[i]) {
        const span = xs[i] - xs[i-1];
        return span <= 0 ? ys[i] : ys[i-1] + (L - xs[i-1]) * (ys[i] - ys[i-1]) / span;
      }
    }
    return ys[4];
  };
  let blackLifted = 0;
  for (let p = 0; p < N; p++) {
    if (out[p*4+3] === 0) continue;
    const i = p*4;
    const r = out[i]/255, gg = out[i+1]/255, b = out[i+2]/255;
    const L = lumaOf(r, gg, b);
    const t = flat ? L : mapL(L);
    if (L > 1e-4) {
      const k = t / L;   // one scale for all three channels => hue and
                         // saturation ratio are untouched, only value moves
      out[i] = cl(out[i]*k); out[i+1] = cl(out[i+1]*k); out[i+2] = cl(out[i+2]*k);
    } else {
      // Despill clamps to zero where the backdrop contributed more than the
      // observation; such a pixel has no hue left to preserve, and leaving it
      // at 0 punches a black hole in the subject — the exact failure the audit
      // measured. It takes the floor value instead.
      blackLifted++;
      const v = Math.round(t*255);
      out[i] = v; out[i+1] = v; out[i+2] = v;
    }
  }

  // ---------------- flat tones ----------------
  // Collapse the graded subject onto 2-3 flat planes with HARD edges.
  //
  // The band edges come off a histogram of the GRADED luma (see the note on
  // BAND_LIT_Q about why reading them before the levels pass is wrong), and
  // each plane's value comes from the contract's ladder rather than from the
  // pixel, so a plane is flat by construction instead of flat by accident.
  //
  // Hue and saturation still survive, for the same reason they survive levels:
  // the plane is applied as ONE scale factor across all three channels. That
  // is what keeps a blocked plane the material's own colour — a grey step would
  // desaturate the art and quietly break the saturation gate.
  let blockTones = 0, blockSpecPx = 0, blockPlanesUsed = 0;
  if (opt.block && opt.planes >= 2) {
    const stone = opt.stone ? new RegExp(opt.stone).test(opt.name) : false;
    // Histogram of the graded subject, and a quantile reader for it.
    const hg = new Int32Array(NB);
    let gn = 0;
    for (let p = 0; p < N; p++) {
      if (out[p*4+3] < 128) continue;
      hg[Math.min(NB-1, (lumaOf(out[p*4]/255, out[p*4+1]/255, out[p*4+2]/255) * NB)|0)]++;
      gn++;
    }
    const qg = (f) => {
      const want = Math.max(1, Math.ceil(f * gn));
      let acc = 0;
      for (let i = 0; i < NB; i++) { acc += hg[i]; if (acc >= want) return (i + 0.5)/NB; }
      return 1;
    };
    const eShadow = qg(opt.bandShadowQ);
    const eLit = opt.planes >= 3 ? qg(opt.bandLitQ) : 1;
    const eSpec = stone ? 2 : qg(opt.specQuantile);
    blockPlanesUsed = eLit > 1 ? 3 : 2;
    for (let p = 0; p < N; p++) {
      if (out[p*4+3] === 0) continue;
      const i = p*4;
      const r = out[i]/255, gg = out[i+1]/255, b = out[i+2]/255;
      const L = lumaOf(r, gg, b);
      if (L <= 1e-4) continue;
      // Which plane, and how far across its band this pixel sits.
      let centre, lo, hi;
      if (L >= eSpec) { centre = opt.planeSpecV; lo = eSpec; hi = 1.0001; blockSpecPx++; }
      else if (L >= eLit) { centre = opt.planeLitV; lo = eLit; hi = eSpec; }
      else if (L >= eShadow) { centre = opt.planeBaseV; lo = eShadow; hi = eLit; }
      else { centre = opt.planeShadowV; lo = 0; hi = eShadow; }
      // ±PLANE_INNER/2 across the band, so a plane is flat but not stencil.
      const u = hi > lo ? Math.min(1, Math.max(0, (L - lo) / (hi - lo))) : 0.5;
      const t = centre * (1 - opt.planeInner / 2 + opt.planeInner * u);
      if (Math.abs(t - L) < 1e-4) continue;
      blockTones++;
      const k = t / L;
      out[i] = cl(out[i]*k); out[i+1] = cl(out[i+1]*k); out[i+2] = cl(out[i+2]*k);
    }
  }

  // ---------------- contour ----------------
  // Dilate the silhouette and fill the new ring with the nearest interior
  // colour, scaled down to CONTOUR_V. A multi-source BFS gives "nearest" for
  // free and stays deterministic (the queue is walked in index order).
  const mask = new Uint8Array(N);
  for (let p = 0; p < N; p++) mask[p] = out[p*4+3] >= 128 ? 1 : 0;
  const bdist = new Int32Array(N).fill(-1);
  const bsrc = new Int32Array(N).fill(-1);
  const queue = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let p = 0; p < N; p++) if (mask[p]) { bdist[p] = 0; bsrc[p] = p; queue[qt++] = p; }
  while (qh < qt) {
    const p = queue[qh++];
    const dd = bdist[p];
    if (dd >= ring) continue;
    const x = p % nw, y = (p / nw) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= nh) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const xx = x + dx;
        if (xx < 0 || xx >= nw) continue;
        const q = yy*nw + xx;
        if (bdist[q] >= 0) continue;
        bdist[q] = dd + 1; bsrc[q] = bsrc[p]; queue[qt++] = q;
      }
    }
  }
  let ringN = 0, ringSum = 0, ringMin = 1, ringMax = 0;
  for (let p = 0; p < N; p++) {
    if (bdist[p] <= 0 || bdist[p] > ring) continue;
    const s = bsrc[p]*4;
    let r = out[s]/255, gg = out[s+1]/255, b = out[s+2]/255;
    const L = lumaOf(r, gg, b);
    if (L > 1e-4) {
      const k = opt.contourV / L;
      r = Math.min(1, r*k); gg = Math.min(1, gg*k); b = Math.min(1, b*k);
    } else {
      r = gg = b = opt.contourV;   // source had no hue; the ring takes a
                                   // neutral at the contour value
    }
    const i = p*4;
    out[i] = Math.round(r*255); out[i+1] = Math.round(gg*255); out[i+2] = Math.round(b*255);
    out[i+3] = 255;
    const Lr = lumaOf(r, gg, b);
    ringSum += Lr; ringN++;
    if (Lr < ringMin) ringMin = Lr;
    if (Lr > ringMax) ringMax = Lr;
  }

  // ---------------- measure ----------------
  // Distance inward from the silhouette boundary, over the ORIGINAL mask, so
  // "immediately inside the ring" can be compared against the ring itself:
  // that comparison (ring darker than the fill it borders) is the audit's
  // bright-rim test and the --check gate's condition (d).
  const idist = new Int32Array(N).fill(-1);
  let ih = 0, it = 0;
  for (let p = 0; p < N; p++) {
    if (!mask[p]) continue;
    const x = p % nw, y = (p / nw) | 0;
    const edge = (x === 0 || !mask[p-1]) || (x === nw-1 || !mask[p+1])
              || (y === 0 || !mask[p-nw]) || (y === nh-1 || !mask[p+nw]);
    if (edge) { idist[p] = 1; queue[it++] = p; }
  }
  while (ih < it) {
    const p = queue[ih++];
    const dd = idist[p];
    if (dd >= ring) continue;
    const x = p % nw, y = (p / nw) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= nh) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const xx = x + dx;
        if (xx < 0 || xx >= nw) continue;
        const q = yy*nw + xx;
        if (!mask[q] || idist[q] >= 0) continue;
        idist[q] = dd + 1; queue[it++] = q;
      }
    }
  }

  const hist2 = new Int32Array(NB);     // every alpha-255 pixel, ring included
  const histS = new Int32Array(NB);     // the SUBJECT only: alpha 255 and not
                                        // a contour pixel (bdist === 0)
  let clear = 0, opaque = 0, trans = 0, darkN = 0, hiN = 0, subjectN = 0;
  let innerSum = 0, innerN = 0, bandAllSum = 0, bandAllN = 0, postBlack = 0;
  for (let p = 0; p < N; p++) {
    const i = p*4, a = out[i+3];
    if (a === 0) { clear++; continue; }
    const L = lumaOf(out[i]/255, out[i+1]/255, out[i+2]/255);
    if (idist[p] > 0 && idist[p] <= ring) { bandAllSum += L; bandAllN++; }
    if (a === 255) {
      opaque++;
      hist2[Math.min(NB-1, (L*NB)|0)]++;
      if (bdist[p] === 0) { histS[Math.min(NB-1, (L*NB)|0)]++; subjectN++; }
      if (L < 0.15) darkN++;
      if (L > 0.80) hiN++;
      if (L <= 1e-4) postBlack++;
      if (idist[p] > 0 && idist[p] <= ring) { innerSum += L; innerN++; }
    } else trans++;
  }
  const medianOf = (h, count) => {
    const want = Math.max(1, Math.ceil(0.5 * count));
    let acc = 0;
    for (let i = 0; i < NB; i++) { acc += h[i]; if (acc >= want) return (i + 0.5)/NB; }
    return 1;
  };
  const median = medianOf(hist2, opaque);
  // The gate reads the SUBJECT's median, not the frame's: the audit's clause is
  // "主体明度中位数" and the contour is deliberately V19 chrome. On card-frost
  // the shard gaps are narrow enough that the ring fills 33% of the opaque
  // pixels, which alone drags a frame-wide median from 0.55 to 0.40 without the
  // painting being dark at all. Both numbers are printed; only the subject one
  // is asserted.
  const medianSubject = medianOf(histS, subjectN);

  const oc = document.createElement('canvas'); oc.width = nw; oc.height = nh;
  const og = oc.getContext('2d');
  og.putImageData(new ImageData(out, nw, nh), 0, 0);

  return {
    W, H, outW: nw, outH: nh,
    bbox: [minX, minY, bw, bh],
    ring,
    keyedPct,
    clearPct: clear/N, opaquePct: opaque/N,
    key: med, keyLuma,
    preP5: p5, preP50: p50, preP95: p95,
    postP5: ys[1], postP50: ys[2], postP95: ys[3],
    levels: flat ? 'skipped' : 'applied',
    block: opt.block ? blockPlanesUsed : 0,
    blockedPx: blockTones,
    specPx: blockSpecPx,
    skipReason: flat
      ? (opaqueN < 64 ? 'too few opaque pixels'
         : (p95 - p5) < opt.minRange ? 'range ' + (p95-p5).toFixed(3) + ' < ' + opt.minRange
         : 'control points ' + p5.toFixed(3) + '/' + p50.toFixed(3) + '/' + p95.toFixed(3) + ' too close')
      : null,
    preBlack, blackLifted, postBlack,
    medianLuma: median,
    medianSubject,
    subjectPct: subjectN / Math.max(1, opaque),
    darkPct: darkN / Math.max(1, opaque),
    hiPct: hiN / Math.max(1, opaque),
    ringN, ringMean: ringN ? ringSum/ringN : 0, ringMin, ringMax,
    innerN, innerMean: innerN ? innerSum/innerN : 0,
    bandAllN, bandAllMean: bandAllN ? bandAllSum/bandAllN : 0,
    ringShare: ringN / Math.max(1, opaque),   // ring pixels are alpha 255, so
                                              // they are already in 'opaque'
    png: oc.toDataURL('image/png').split(',')[1],
  };
};
true;`;

await send('Runtime.evaluate', { expression: MATTE_FN, returnByValue: true });

const OPT = JSON.stringify({
  levelLo: LEVEL_LO, levelP5: LEVEL_P5, levelP50: LEVEL_P50, levelP95: LEVEL_P95, levelHi: LEVEL_HI,
  minRange: MIN_RANGE, minGap: MIN_GAP, contourV: CONTOUR_V,
  ringPer: RING_PER_ARG ?? RING_PER_1024, ringMax: RING_MAX,
  block: BLOCK, planes: BLOCK_PLANES, stone: STONE_PREFIX.source, specQuantile: SPEC_QUANTILE,
  bandShadowQ: BAND_SHADOW_Q, bandLitQ: BAND_LIT_Q, planeInner: PLANE_INNER,
  planeShadowV: PLANE_SHADOW_V, planeBaseV: PLANE_BASE_V,
  planeLitV: PLANE_LIT_V, planeSpecV: PLANE_SPEC_V,
  name: '',
});

const pad = (s, w) => String(s).padStart(w);
const f3 = (v) => v.toFixed(3);
console.log(
  'file'.padEnd(26), pad('in', 11), pad('out', 11), pad('ring', 5),
  pad('keyed%', 7), pad('clear%', 7), pad('opaque%', 8),
  pad('p5/p50/p95 before -> after', 33),
  pad('subjV', 6), pad('allV', 6), pad('<15%', 6), pad('>80%', 6),
  pad('ringV', 6), pad('ring%', 6), pad('innerV', 7),
  'verdict');
console.log('-'.repeat(150));

const fail = [];
let skipped = 0;
for (const file of inputs) {
  const b64 = readFileSync(file).toString('base64');
  const name = basename(file);
  const r = await send('Runtime.evaluate', {
    // The material rules are keyed off the filename, so the one call that
    // matters has to carry it.
    expression: `window.__matte(${JSON.stringify(b64)}, ${THRESH}, ${FEATHER}, ${JSON.stringify({ ...JSON.parse(OPT), name })})`,
    awaitPromise: true, returnByValue: true,
  });
  const v = r.exceptionDetails ? { error: r.exceptionDetails.text } : r.result.value;
  if (!v || v.error) {
    fail.push({ name, reasons: ['threw: ' + (v?.error ?? 'null')] });
    console.log(name.padEnd(26), 'FAIL ' + (v?.error ?? 'null'));
    continue;
  }
  if (v.levels === 'skipped') skipped++;
  if (VERBOSE) {
    console.log(`  [v] ${name} medSubj=${f3(v.medianSubject)} medAll=${f3(v.medianLuma)} ringN=${v.ringN} ringShare=${(v.ringShare*100).toFixed(1)}%` +
      ` subjShare=${(v.subjectPct*100).toFixed(1)}% innerN=${v.innerN} bandAll=${f3(v.bandAllMean)}(${v.bandAllN})` +
      ` black(pre=${v.preBlack} lifted=${v.blackLifted} post=${v.postBlack})` +
      ` keyLuma=${f3(v.keyLuma)} bbox=${v.bbox.join(',')}`);
  }

  // ---- the gate. Each test is one sentence from the audit. ----
  const reasons = [];
  if (v.keyedPct < CHECK_MIN_CLEAR) {
    reasons.push('a keyed ' + (v.keyedPct*100).toFixed(1) + '% of the source < ' + (CHECK_MIN_CLEAR*100) + '%');
  }
  if (v.medianSubject < CHECK_MED_LO || v.medianSubject > CHECK_MED_HI) {
    reasons.push('b subject medianV ' + f3(v.medianSubject) + ' outside ' + f3(CHECK_MED_LO) + '-' + f3(CHECK_MED_HI));
  }
  if (v.darkPct > CHECK_DARK_MAX) {
    reasons.push('c ' + (v.darkPct*100).toFixed(1) + '% below V0.15 > ' + (CHECK_DARK_MAX*100) + '%');
  }
  // The inner reference is the solid band immediately inside the ring. If that
  // band is empty (a very small trim, or a silhouette whose outer pixel row is
  // all feather), the band measured with feather included is used; if that is
  // empty too the test cannot be evaluated, and an unevaluatable gate fails
  // rather than passes.
  const innerRef = v.innerN > 0 ? v.innerMean : v.bandAllMean;
  if (!(innerRef > v.ringMean)) {
    reasons.push('d ringV ' + f3(v.ringMean) + ' >= innerV ' + f3(innerRef));
  }
  if (reasons.length) fail.push({ name, reasons });

  const delta = f3(v.preP5) + '/' + f3(v.preP50) + '/' + f3(v.preP95)
    + ' -> ' + f3(v.postP5) + '/' + f3(v.postP50) + '/' + f3(v.postP95);
  console.log(
    name.padEnd(26),
    pad(`${v.W}x${v.H}`, 11), pad(`${v.outW}x${v.outH}`, 11), pad(v.ring, 5),
    pad((v.keyedPct*100).toFixed(1), 7), pad((v.clearPct*100).toFixed(1), 7), pad((v.opaquePct*100).toFixed(1), 8),
    pad(v.levels === 'skipped' ? 'SKIPPED: ' + v.skipReason : delta, 33),
    pad(f3(v.medianSubject), 6), pad(f3(v.medianLuma), 6),
    pad((v.darkPct*100).toFixed(1), 6), pad((v.hiPct*100).toFixed(1), 6),
    pad(f3(v.ringMean), 6), pad((v.ringShare*100).toFixed(1), 6), pad(f3(v.innerMean), 7),
    reasons.length ? 'FAIL ' + reasons.join('; ') : (CHECK ? 'check-only' : 'ok'),
  );
  if (!CHECK) {
    const dest = OUT || join(OUTDIR, name);
    writeFileSync(dest, Buffer.from(v.png, 'base64'));
  }
}
ws.close();

console.log('');
if (skipped) console.log(`matte: ${skipped} asset(s) had no value curve to stretch — levels skipped, contour only`);
if (fail.length) {
  console.error(`matte: ${fail.length}/${inputs.length} asset(s) failed the gate:`);
  for (const f of fail) console.error(`  ${f.name}: ${f.reasons.join('; ')}`);
  process.exit(1);
}
console.log(CHECK
  ? `check: all ${inputs.length} assets pass (keyed>=8% of source, subject medianV 0.40-0.72, <15% <=25%, contour darker than the fill it borders) — nothing written`
  : `wrote ${inputs.length} mattes to ${OUT || OUTDIR}`);
process.exit(0);