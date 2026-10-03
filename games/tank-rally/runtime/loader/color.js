// Colour parsing. The game tree writes colours as CSS hex, as oklch(L C H), and occasionally as a
// three-number oklch with a percent. All of it resolves here to linear-ish RGB for three.js.

// oklch -> sRGB. L in 0..1, C chroma, H degrees.
export function oklchToRgb(L, C, H) {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);

  // OKLab -> LMS'
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;

  // LMS -> linear sRGB
  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return [gamma(lr), gamma(lg), gamma(lb)];
}

const gamma = (c) => {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055;
  return Math.min(1, Math.max(0, v));
};

// Accepts "#rgb", "#rrggbb", "rgb(r,g,b)", "oklch(L C H)" and bare "L C H"; returns [r,g,b] in 0..1.
export function parseColor(input, fallback = [1, 0, 1]) {
  if (Array.isArray(input)) return input.length >= 3 ? input.slice(0, 3) : fallback;
  if (typeof input !== "string") return fallback;
  const s = input.trim();

  if (s.startsWith("#")) {
    const h = s.slice(1);
    if (h.length === 3) return [parseInt(h[0] + h[0], 16) / 255, parseInt(h[1] + h[1], 16) / 255, parseInt(h[2] + h[2], 16) / 255];
    if (h.length >= 6) return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
    return fallback;
  }

  let m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const p = m[1].split(",").map((v) => parseFloat(v));
    return [p[0] / 255, p[1] / 255, p[2] / 255];
  }

  m = /^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)/i.exec(s);
  if (m) {
    let L = parseFloat(m[1]);
    if (m[1].endsWith("%")) L /= 100;
    return oklchToRgb(L, parseFloat(m[2]), parseFloat(m[3]));
  }

  // Bare "0.72 0.19 30" — an oklch triple without the wrapper.
  m = /^([\d.]+)\s+([\d.]+)\s+([\d.]+)$/.exec(s);
  if (m) return oklchToRgb(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]));

  // A bare CSS colour name: hand it to the browser, which knows far more names than this file does.
  if (/^[a-z]+$/i.test(s) && typeof document !== "undefined") {
    const c = document.createElement("canvas").getContext("2d");
    c.fillStyle = "#000";
    c.fillStyle = s;
    const v = c.fillStyle;
    if (v.startsWith("#")) return parseColor(v, fallback);
  }
  return fallback;
}

export const cssColor = (rgb) =>
  `rgb(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)})`;
