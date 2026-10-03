import * as THREE from "three";

/**
 * Procedural canvas textures.
 *
 * Everything in the game is generated at runtime — no image files — so the art
 * direction lives in code and can be tuned without an asset pipeline. Each
 * generator is memoised because canvas work is not cheap.
 */
const cache = new Map();

function make(key, w, h, draw, opts = {}) {
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = opts.wrapS ?? THREE.RepeatWrapping;
  tex.wrapT = opts.wrapT ?? THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  tex.needsUpdate = true;
  cache.set(key, tex);
  return tex;
}

/** Deterministic value noise so textures look the same every run. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function speckle(ctx, w, h, { count, colors, sizeMin, sizeMax, seed = 7, alpha = 1 }) {
  const rnd = seeded(seed);
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
    const s = sizeMin + rnd() * (sizeMax - sizeMin);
    ctx.beginPath();
    ctx.ellipse(rnd() * w, rnd() * h, s, s * (0.5 + rnd() * 0.7), rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Lawn: alternating mow stripes plus hand-painted blade clumps. */
export function grassTexture() {
  return make("grass", 512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#77b94f");
    grad.addColorStop(1, "#6aa846");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Mow stripes: 8 bands, alternating light/dark like a freshly cut lawn.
    const bands = 8;
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.075)" : "rgba(20,60,10,0.075)";
      ctx.fillRect(0, (i * h) / bands, w, h / bands);
    }

    // Blade clumps.
    const rnd = seeded(1337);
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const len = 3 + rnd() * 6;
      const lean = (rnd() - 0.5) * 3;
      ctx.strokeStyle = rnd() > 0.5 ? "rgba(45,95,30,0.35)" : "rgba(160,215,120,0.30)";
      ctx.lineWidth = 1 + rnd() * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + lean, y - len * 0.6, x + lean * 1.6, y - len);
      ctx.stroke();
    }
    speckle(ctx, w, h, {
      count: 260,
      colors: ["#5c9a3c", "#8ec95f", "#4d8430"],
      sizeMin: 1,
      sizeMax: 3.5,
      seed: 99,
      alpha: 0.5,
    });
  });
}

/** Plain dirt path used for the border and the house apron. */
export function soilTexture() {
  return make("soil", 256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#7a5638";
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, {
      count: 900,
      colors: ["#8f6a47", "#63442b", "#9c7a52", "#5b3d26"],
      sizeMin: 1,
      sizeMax: 4,
      seed: 21,
      alpha: 0.55,
    });
  });
}

/** Weathered wood planks for the fence and the house trim. */
export function woodTexture() {
  return make("wood", 256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#b98a55";
    ctx.fillRect(0, 0, w, h);
    const rnd = seeded(55);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = `rgba(${90 + rnd() * 60},${60 + rnd() * 40},${30 + rnd() * 25},0.28)`;
      ctx.lineWidth = 1 + rnd() * 2;
      ctx.beginPath();
      const y = rnd() * h;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 10, w * 0.7, y + (rnd() - 0.5) * 10, w, y);
      ctx.stroke();
    }
    for (let i = 1; i < 4; i++) {
      ctx.fillStyle = "rgba(60,35,18,0.35)";
      ctx.fillRect((i * w) / 4 - 1, 0, 2, h);
    }
  });
}

/** Soft radial falloff, used for shadows, glows and sun sprites. */
export function radialTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)", power = 1) {
  return make(`radial-${inner}-${outer}-${power}`, 256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      g.addColorStop(t, i === 0 ? inner : i === 8 ? outer : mix(inner, outer, Math.pow(t, power)));
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function parseRgba(str) {
  const m = str.match(/rgba?\(([^)]+)\)/);
  if (!m) return [255, 255, 255, 1];
  const parts = m[1].split(",").map((s) => parseFloat(s));
  return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
}

function mix(a, b, t) {
  const ca = parseRgba(a);
  const cb = parseRgba(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  const al = ca[3] + (cb[3] - ca[3]) * t;
  return `rgba(${r},${g},${bl},${al})`;
}

/** A soft elliptical blob used as the fake contact shadow under every unit. */
export function blobShadowTexture() {
  return make("blobshadow", 128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(0,0,0,0.45)");
    g.addColorStop(0.55, "rgba(0,0,0,0.22)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Sun disc with painted rays, used by both sky sun and sunflower sun. */
export function sunTexture() {
  return make("sun", 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, w * 0.05, cx, cy, w * 0.34);
    g.addColorStop(0, "#fffdf0");
    g.addColorStop(0.5, "#ffe14d");
    g.addColorStop(1, "#f7b32b");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 12; i++) {
      ctx.rotate((Math.PI * 2) / 12);
      const grad = ctx.createLinearGradient(0, -w * 0.3, 0, -w * 0.47);
      grad.addColorStop(0, "rgba(255,235,120,0.95)");
      grad.addColorStop(1, "rgba(255,215,80,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-w * 0.035, -w * 0.3);
      ctx.lineTo(0, -w * 0.48);
      ctx.lineTo(w * 0.035, -w * 0.3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    const halo = ctx.createRadialGradient(cx, cy, w * 0.3, cx, cy, w * 0.5);
    halo.addColorStop(0, "rgba(255,225,120,0.45)");
    halo.addColorStop(1, "rgba(255,225,120,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Simple vertical sky gradient used as the scene backdrop. */
export function skyTexture(top = "#7fc6ee", bottom = "#d9f0fb") {
  return make(`sky-${top}-${bottom}`, 16, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(0.65, bottom);
    g.addColorStop(1, "#f2fbff");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

export function clearTextureCache() {
  for (const t of cache.values()) t.dispose?.();
  cache.clear();
}
