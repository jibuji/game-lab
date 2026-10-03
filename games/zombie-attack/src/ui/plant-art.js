/**
 *  PROCEDURAL PLANT ART — the little SVG that lives on a seed packet.
 *
 *  Extracted from src/ui/hud.js when the help page needed the same pictures.
 *  It is a MOVE, not a rewrite: the drawings, the palette lifted from
 *  src/art/plants.js, and the one-entry cache are all unchanged, so a packet
 *  looks identical before and after.
 *
 *  Why a shared module rather than a second copy: the seed packet and the help
 *  almanac must show the SAME object, and two copies of 200 lines of SVG drift
 *  apart the moment either is edited. Anything that needs a plant picture —
 *  hud.js, help.js, and anything added later — imports `plantArt` from here.
 *
 *  PvZ §5: "a plant must be identifiable as a black shape", so every shape is
 *  built from fat outlined lobes rather than detail.
 */

const INK = "#1b1208";
const SVGNS = 'xmlns="http://www.w3.org/2000/svg"';

/* ==================================================================== *
 *  procedural plant art
 *
 *  One small SVG per plant, drawn to match the 3D models on the lawn: the
 *  silhouette is the message (PvZ §5 — "a plant must be identifiable as a
 *  black shape"), so every shape is built from fat outlined lobes rather than
 *  detail. Colours are lifted from src/art/plants.js so a packet and the thing
 *  it plants read as the same object.
 * ==================================================================== */

/** Ring of round petals — the sunflower's read at 40px. */
function petalRing(cx, cy, r, n, rad, fill) {
  let out = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const x = (cx + Math.cos(a) * r).toFixed(2);
    const y = (cy + Math.sin(a) * r).toFixed(2);
    out += `<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" stroke="${INK}" stroke-width="1.3"/>`;
  }
  return out;
}

/** The stem + two broad leaves every rooted plant shares. */
function stemLeaves(cx, top, s = 1) {
  return `
    <path d="M${cx} 45 C${cx - 1.5} 40 ${cx - 1.5} 34 ${cx} ${top}" stroke="#3f8a2c"
          stroke-width="${4.4 * s}" fill="none" stroke-linecap="round"/>
    <path d="M${cx - 1.5} 43 C${cx - 8} 44 ${cx - 12.5} 40 ${cx - 9} 35.5
             C${cx - 5} 34.5 ${cx - 2} 39 ${cx - 1.5} 43Z"
          fill="#5cb13f" stroke="${INK}" stroke-width="${1.9 * s}" stroke-linejoin="round"/>
    <path d="M${cx + 1.5} 41 C${cx + 8} 42 ${cx + 12.5} 38 ${cx + 9} 33.5
             C${cx + 5} 32.5 ${cx + 2} 37 ${cx + 1.5} 41Z"
          fill="#6fc24c" stroke="${INK}" stroke-width="${1.9 * s}" stroke-linejoin="round"/>`;
}

/** Eyes. Big white ovals with a black pupil and a catch light, like the models. */
function eye(cx, cy, r = 3.1, look = 0.8) {
  return `
    <ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 1.12}" fill="#fdf6e8"
             stroke="${INK}" stroke-width="1.3"/>
    <circle cx="${(cx + look * 0.5).toFixed(2)}" cy="${(cy + 0.4).toFixed(2)}" r="${r * 0.58}" fill="${INK}"/>
    <circle cx="${(cx + look * 0.9).toFixed(2)}" cy="${(cy - 0.7).toFixed(2)}" r="${r * 0.22}" fill="#fff"/>`;
}

/** A shooter head: rounded head, cylindrical snout pointing right, one eye. */
function shooterHead(headFill, headDark, snoutFill, snoutDark) {
  return `
    <ellipse cx="18.5" cy="19" rx="10.6" ry="9.6" fill="${headFill}" stroke="${INK}" stroke-width="2.1"/>
    <path d="M13 13.5 C16 11.5 21 11.8 24 14" stroke="#ffffff" stroke-opacity=".45"
          stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M26.5 14.2 L38 14.2 A4.1 4.1 0 0 1 38 22.6 L26.5 22.6 Z"
          fill="${snoutFill}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <ellipse cx="38.4" cy="18.4" rx="2.4" ry="4.2" fill="${snoutDark}" stroke="${INK}" stroke-width="1.4"/>
    ${eye(17.5, 17.6, 3.6, 1)}`;
}

const ART = {
  sunflower: () => `
    ${stemLeaves(24, 27)}
    ${petalRing(24, 16.5, 12.6, 12, 4.5, "#f5b01e")}
    ${petalRing(24, 16.5, 11.4, 10, 4.2, "#ffd426")}
    <circle cx="24" cy="16.5" r="8.4" fill="#c98b46" stroke="${INK}" stroke-width="2.1"/>
    <circle cx="24" cy="16.5" r="5.6" fill="#8a5a26" stroke="${INK}" stroke-width="1.6"/>
    ${eye(21.8, 15.4, 2.1, 1)}${eye(26.4, 15.4, 2.1, 1)}`,

  peashooter: () => `${stemLeaves(24, 30)}${shooterHead("#63cf46", "#3f9a2e", "#4bb03a", "#2f7a24")}`,

  snowpea: () => `
    ${stemLeaves(24, 30)}
    ${shooterHead("#bfe9ff", "#49b6e8", "#8fd8f5", "#49b6e8")}
    <g fill="#eafaff" stroke="#49b6e8" stroke-width="0.9">
      <path d="M40 6 v7 M36.5 9.5 h7 M37.6 7.1 l4.8 4.8 M42.4 7.1 l-4.8 4.8" stroke-linecap="round"/>
      <path d="M7 9 v5 M4.5 11.5 h5" stroke-linecap="round"/>
    </g>`,

  repeater: () => `
    ${stemLeaves(24, 32)}
    <ellipse cx="18" cy="22" rx="10.6" ry="9.6" fill="#63cf46" stroke="${INK}" stroke-width="2.1"/>
    <path d="M12.5 16.5 C15.5 14.5 20.5 14.8 23.5 17" stroke="#ffffff" stroke-opacity=".45"
          stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M26 12.4 L37 12.4 A3.9 3.9 0 0 1 37 20.2 L26 20.2 Z"
          fill="#4bb03a" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <ellipse cx="37.4" cy="16.3" rx="2.3" ry="3.9" fill="#2f7a24" stroke="${INK}" stroke-width="1.4"/>
    <path d="M26 22.6 L37 22.6 A3.9 3.9 0 0 1 37 30.4 L26 30.4 Z"
          fill="#4bb03a" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <ellipse cx="37.4" cy="26.5" rx="2.3" ry="3.9" fill="#2f7a24" stroke="${INK}" stroke-width="1.4"/>
    ${eye(17, 20.4, 3.4, 1)}`,

  wallnut: () => `
    <path d="M24 9 C27 6 31 7 31 10 C28 11 25 11 24 9Z" fill="#6fc24c" stroke="${INK}" stroke-width="1.8"/>
    <path d="M24 10 C20 6 16 7 17 10 C20 11.5 23 11.5 24 10Z" fill="#5cb13f" stroke="${INK}" stroke-width="1.8"/>
    <ellipse cx="24" cy="26" rx="14" ry="16.5" fill="#c98f4e" stroke="${INK}" stroke-width="2.3"/>
    <ellipse cx="24" cy="26" rx="11" ry="13.4" fill="#e2b573" stroke="${INK}" stroke-width="1.4"/>
    <ellipse cx="20" cy="19" rx="4.2" ry="3" fill="#f3d39c" fill-opacity=".7"/>
    ${eye(19, 24, 3.1, 0.6)}${eye(28.6, 24, 3.1, 0.6)}
    <path d="M18.6 31.5 C21 34.4 26.6 34.4 29 31.5" stroke="${INK}" stroke-width="2"
          fill="none" stroke-linecap="round"/>`,

  potatomine: () => `
    <ellipse cx="24" cy="39" rx="17" ry="6.4" fill="#7a5230" stroke="${INK}" stroke-width="2.2"/>
    <ellipse cx="24" cy="37.6" rx="14" ry="4.6" fill="#8d6136"/>
    <ellipse cx="24" cy="29" rx="11.4" ry="8.8" fill="#d9a865" stroke="${INK}" stroke-width="2.2"/>
    <ellipse cx="20.4" cy="25.4" rx="3.6" ry="2.2" fill="#efc894" fill-opacity=".8"/>
    <circle cx="27" cy="31.4" r="1.3" fill="#a97b3f"/>
    ${eye(20, 27.6, 2.6, 0.9)}${eye(27.6, 27.6, 2.6, 0.9)}
    <path d="M24 20.6 C24.5 16.6 26 15.4 28 14.6" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>
    <circle cx="28.6" cy="13.6" r="2.6" fill="#d8402f" stroke="${INK}" stroke-width="1.5"/>
    <circle cx="28.6" cy="13.6" r="1" fill="#ffd24a"/>`,

  cherrybomb: () => `
    <path d="M15 20 C16 12 22 9 26 8" stroke="#3f8a2c" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M33 21 C32.5 13 29 9.5 26 8" stroke="#3f8a2c" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M26 8 C28 4.5 33 4.5 33.5 7 C31 8.6 28 9 26 8Z" fill="#6fc24c" stroke="${INK}" stroke-width="1.7"/>
    <circle cx="15.5" cy="28.5" r="9.6" fill="#c9241c" stroke="${INK}" stroke-width="2.2"/>
    <circle cx="32" cy="30" r="9.2" fill="#e0382c" stroke="${INK}" stroke-width="2.2"/>
    <ellipse cx="12.6" cy="24.6" rx="3.2" ry="2.1" fill="#ff8a72" fill-opacity=".75"/>
    <ellipse cx="29.2" cy="26.4" rx="3" ry="2" fill="#ff8a72" fill-opacity=".75"/>
    ${eye(12.6, 28.2, 2.3, 0.8)}${eye(18.6, 28.2, 2.3, 0.8)}
    ${eye(29.2, 30, 2.2, 0.8)}${eye(35, 30, 2.2, 0.8)}`,

  squash: () => `
    <path d="M24 8 C24 8 27 11 24 13 C21 11 24 8 24 8Z" fill="#4a9233" stroke="${INK}" stroke-width="1.6"/>
    <path d="M24 12 C33 11 41 19 40.5 28.5 C40 37 33 42.5 24 42.5
             C15 42.5 8 37 7.5 28.5 C7 19 15 11 24 12Z"
          fill="#6cc246" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
    <path d="M15.5 15 C12.5 22 12.5 33 16 39.5" stroke="#4a9233" stroke-width="1.8" fill="none"/>
    <path d="M32.5 15 C35.5 22 35.5 33 32 39.5" stroke="#4a9233" stroke-width="1.8" fill="none"/>
    <ellipse cx="18" cy="20" rx="4" ry="2.6" fill="#a4e57a" fill-opacity=".6"/>
    ${eye(18.6, 26, 3.4, 0.5)}${eye(29.4, 26, 3.4, 0.5)}
    <path d="M19.6 33.4 C22.4 36 25.6 36 28.4 33.4" stroke="${INK}" stroke-width="2"
          fill="none" stroke-linecap="round"/>`,

  chomper: () => `
    ${stemLeaves(24, 32)}
    <path d="M24 16 C33 16 40 22 39.5 28.5 C39 33 33 34 24 34
             C15 34 9 33 8.5 28.5 C8 22 15 16 24 16Z"
          fill="#a45fc8" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
    <path d="M9.5 27 C16 30.5 32 30.5 38.5 27 C37 33 31 34.5 24 34.5 C17 34.5 11 33 9.5 27Z"
          fill="#5c1f5e" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M13 29.6 l2.6 3.4 2.6-3.4 M21 30.6 l2.6 3.4 2.6-3.4 M29 30.4 l2.6 3.4 2.6-3.4"
          fill="#fdf6e8" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>
    ${eye(16, 23, 3.2, 0.9)}${eye(30, 23, 3.2, 0.9)}`,

  jalapeno: () => `
    <path d="M23 10 C26 5 32 5 33 8 C31.5 11 26 11.5 23 10Z" fill="#4a9233" stroke="${INK}" stroke-width="1.8"/>
    <path d="M24 11 C35 12 41 21 39 30 C37 38.5 30 43 23.5 42
             C17 41 12.5 34 13.5 25 C14.5 17 18 11 24 11Z"
          fill="#e8431f" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
    <path d="M22 16 C18.5 22 18 32 22 38" stroke="#ff7a4a" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M33 16 C36.5 22 36 30 32.5 36" stroke="#a8270e" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    ${eye(21.5, 25, 3.3, 0.6)}${eye(30.5, 25, 3.3, 0.6)}
    <path d="M21.6 32.4 C24.4 35 27.6 35 30.4 32.4" stroke="${INK}" stroke-width="2"
          fill="none" stroke-linecap="round"/>`,

  threepeater: () => `
    <path d="M11 30 C12 24 13 20 14 17" stroke="#3f8a2c" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M24 33 C24 26 24 20 24 15" stroke="#3f8a2c" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M37 30 C36 24 35 20 34 17" stroke="#3f8a2c" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M6 44 C14 46 34 46 42 44 L40 39 C32 41 16 41 8 39 Z"
          fill="#5cb13f" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <g><ellipse cx="13" cy="14" rx="7" ry="6.4" fill="#63cf46" stroke="${INK}" stroke-width="1.9"/>
       <path d="M18 11.5 L25 11.5 A2.7 2.7 0 0 1 25 16.5 L18 16.5 Z" fill="#4bb03a" stroke="${INK}" stroke-width="1.7"/>
       ${eye(12, 13, 2.4, 1)}</g>
    <g><ellipse cx="24" cy="11" rx="7.4" ry="6.8" fill="#7adf5c" stroke="${INK}" stroke-width="1.9"/>
       <path d="M29.6 8.4 L37 8.4 A2.8 2.8 0 0 1 37 13.6 L29.6 13.6 Z" fill="#4bb03a" stroke="${INK}" stroke-width="1.7"/>
       ${eye(23, 10, 2.5, 1)}</g>
    <g><ellipse cx="35" cy="14" rx="7" ry="6.4" fill="#63cf46" stroke="${INK}" stroke-width="1.9"/>
       <path d="M29.5 11.5 L23 11.5 A2.7 2.7 0 0 0 23 16.5 L29.5 16.5 Z" fill="#4bb03a" stroke="${INK}" stroke-width="1.7"/>
       ${eye(36, 13, 2.4, 1)}</g>`,

  torchwood: () => `
    <path d="M13 44 L11 22 L37 22 L35 44 Z" fill="#8a5a2f" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
    <path d="M15.5 22 L14.5 44 M22 22 L22 44 M28.5 22 L28 44 M34 22 L33 5" stroke="#5f3a1c"
          stroke-width="1.5" fill="none"/>
    <ellipse cx="24" cy="22" rx="13" ry="4.2" fill="#c08d4c" stroke="${INK}" stroke-width="2"/>
    <ellipse cx="24" cy="22" rx="7" ry="2.2" fill="none" stroke="#8a5a2f" stroke-width="1.4"/>
    <path d="M24 20 C18.5 16 19.5 9.5 24 4.5 C28.5 9.5 29.5 16 24 20Z"
          fill="#ff8a1f" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M24 19 C21 15.5 21.6 11.6 24 8.6 C26.4 11.6 27 15.5 24 19Z" fill="#ffd426"/>
    ${eye(19, 31, 2.5, 0.5)}${eye(28.4, 31, 2.5, 0.5)}
    <path d="M19.6 37 C22 39.4 26 39.4 28.4 37" stroke="${INK}" stroke-width="1.8"
          fill="none" stroke-linecap="round"/>`,

  tallnut: () => `
    <path d="M24 5 C27 2.5 31 3.6 30.6 6.2 C28.4 7.4 25.6 7.4 24 5Z" fill="#6fc24c" stroke="${INK}" stroke-width="1.7"/>
    <path d="M24 6 C20.6 2.6 16.6 3.6 17 6.2 C19.4 7.6 22 7.4 24 6Z" fill="#5cb13f" stroke="${INK}" stroke-width="1.7"/>
    <path d="M24 8 C33 8 37.5 16 37.5 26 C37.5 37 32 44 24 44
             C16 44 10.5 37 10.5 26 C10.5 16 15 8 24 8Z"
          fill="#6cc246" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M16.5 12 C13.6 20 13.6 33 17 40" stroke="#4a9233" stroke-width="1.8" fill="none"/>
    <path d="M31.5 12 C34.4 20 34.4 33 31 40" stroke="#4a9233" stroke-width="1.8" fill="none"/>
    <ellipse cx="18" cy="16" rx="4" ry="2.6" fill="#a4e57a" fill-opacity=".55"/>
    ${eye(19, 26, 3.4, 0.5)}${eye(29, 26, 3.4, 0.5)}
    <path d="M19.4 33.6 C22.2 36.2 25.8 36.2 28.6 33.6" stroke="${INK}" stroke-width="2"
          fill="none" stroke-linecap="round"/>`,
};

/** Cached SVG markup per plant id — built once, never per frame. */
const ART_SVG = new Map();

/** INK and SVGNS are shared with the HUD chrome (zombie head, flag, house). */
export { INK, SVGNS };

export function plantArt(id) {
  let svg = ART_SVG.get(id);
  if (svg !== undefined) return svg;
  const build = ART[id] ?? ART.peashooter;
  svg = `<svg viewBox="0 0 48 48" ${SVGNS} aria-hidden="true">${build()}</svg>`;
  ART_SVG.set(id, svg);
  return svg;
}

/* ------------------------------------------------------------------ */
/*  shared chrome glyphs                                                */
/* ------------------------------------------------------------------ */

/** Small sun glyph for cost plates, tooltips and the help almanac. Moved
 *  here from hud.js for the same reason the plant art moved: the help page
 *  shows the SAME sun the packets do, and one copy cannot drift. */
export const MINI_SUN = `<svg class="mini-sun" viewBox="0 0 24 24" ${SVGNS} aria-hidden="true">
  <g fill="#ffd24a" stroke="#8a5a12" stroke-width="1.1" stroke-linejoin="round">
    <path d="M12 0.8 L13.9 6.2 L19.4 4.2 L16.6 9.6 L23.2 12 L16.6 14.4 L19.4 19.8
             L13.9 17.8 L12 23.2 L10.1 17.8 L4.6 19.8 L7.4 14.4 L0.8 12 L7.4 9.6 L4.6 4.2 L10.1 6.2 Z"/>
  </g>
  <circle cx="12" cy="12" r="6.6" fill="#ffd24a" stroke="#8a5a12" stroke-width="1.1"/>
  <circle cx="12" cy="12" r="4.6" fill="#fff6cf"/>
</svg>`;
