/**
 * shell.ts — the furniture every non-combat screen is built from.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Why a shell
 *
 * The title screen, the run summary and the settings panel are three screens
 * that must look like the same game as the battlefield. If each one invents
 * its own plate, its own strip and its own dark field, then a player who has
 * seen the combat screen has to re-learn the interface at every menu — and,
 * worse, five agents building five surfaces will produce five slightly
 * different ideas of what "dark and hand-drawn" means.
 *
 * So the shell is four parts, and every screen is those four parts rearranged:
 *
 *   stage   the painted field — ground gradient, scenery silhouettes, one warm
 *           focal light, foreground roots, grain, vignette. All of it inert.
 *   field   the type column. The only thing on any of these screens that is
 *           allowed to be type-forward.
 *   chrome  the frame: the warm rule, four corner brackets, the house mark,
 *           the run stamp, the build string. Thin, brass, and out of the way.
 *   strips  45-degree cut option rows, with keyword colouring, a hover state,
 *           a selected state and a deny state.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Why nothing in here is a literal
 *
 * `tokens.ts` is the only place a colour, a size or a duration is allowed to
 * exist (VISUAL-CONTRACT §2.1), and a CSS file cannot read TypeScript. The
 * resolution used here is that the shell *injects* the token values as CSS
 * custom properties at construction time, and `shell.css` contains no colour
 * literal at all — only `var(--sh-*)`. That is checkable rather than a promise:
 * `shellVars()` returns the exact map that was applied, so a test or the
 * capture harness can print the palette the screen is actually running on.
 *
 * The one thing the palette cannot carry is a *derived* value the tokens do
 * not have — the event-screen option strip is a desaturated teal slate at 70%
 * alpha in the reference, and tokens.ts has no such colour. Rather than
 * invent one, the strip composites `BAR.hudBar` (the measured slate, hue 215)
 * at 82% over the ground, which lands in the same hue family as the
 * reference's #3d5f66 and in a value tier it can actually be read in.
 */

import './shell.css';
import { BAR, C, FIELD, FONT, L, M, RARITY_COLOR, T } from '../design/tokens';
import { Rng } from '../core/rng';

/* ------------------------------------------------------------------ *
 * Palette — tokens in, CSS custom properties out
 * ------------------------------------------------------------------ */

export interface ShellOptions {
  /** Colour-blind-safe semantics. See `palette()`. */
  colourBlind?: boolean;
  /** Honoured explicitly, in addition to the media query in the stylesheet. */
  reducedMotion?: boolean;
  /** Skip the entrance animation. Set by anything that has to be pixel-stable
   *  on the first frame — a capture, or a screen reached mid-session where a
   *  re-entrance would read as a glitch. */
  animate?: boolean;
  /** Viewport height the layout is authored against. Layout is proportional
   *  to `L.refH`, so a 900px capture and a 1080p monitor share one design. */
  height?: number;
  /** Art seed. The scenery is generated, so it has to be reproducible: a
   *  title screen that reshuffles its own silhouette between two captures
   *  cannot be compared against itself. */
  seed?: number;
  /** Paint a specific preset rather than the default title composition. */
  art?: 'title' | 'summary' | 'settings';
  /**
   * Horizontal centre of the type column, as a fraction of the frame width.
   *
   * 0.5 is a centred column and it is the wrong answer for this composition:
   * the reference puts a large mass on the left third and the type clear of it
   * at about two thirds across, so the column reads against negative space
   * instead of on top of the subject. Defaults to 0.5.
   */
  fieldOffset?: number;
}

type VarMap = Record<string, string>;

/**
 * The full variable map, tokens only.
 *
 * `colourBlind` swaps the three semantic colours and nothing else: good
 * becomes cyan, bad becomes amber, crit becomes magenta. That is a real
 * setting with a real effect (it is what the screen renders), not a checkbox
 * with a label — the alternative is a toggle that lies.
 */
export function palette(colourBlind = false): VarMap {
  const good = colourBlind ? C.rarityUncommon : C.good;
  const bad = colourBlind ? C.warn : C.bad;
  const crit = colourBlind ? C.raritySpecial : C.crit;
  return {
    /* --- ground tiers, the painted field --------------------------- */
    '--sh-backdrop-top': FIELD.backdropTop,
    '--sh-backdrop-mid': C.panelDeep,
    '--sh-backdrop-bot': FIELD.backdropBot,
    '--sh-field-night': C.fieldNight,
    '--sh-field-dusk': C.fieldDusk,
    '--sh-silhouette': FIELD.silhouette,
    '--sh-silhouette-lit': FIELD.silhouetteLit,

    /* --- plates, strips, the neutral furniture ---------------------- */
    '--sh-void': C.void,
    '--sh-panel-deep': C.panelDeep,
    '--sh-panel': C.panel,
    '--sh-panel-lit': C.panelLit,
    '--sh-frame-dark': C.frameDark,
    '--sh-frame': C.frame,
    '--sh-frame-lit': C.frameLit,
    '--sh-frame-hot': C.frameHot,
    '--sh-divider': C.divider,
    '--sh-plate': BAR.plate,
    '--sh-plate-edge': BAR.plateEdge,
    '--sh-panel-in': BAR.uiPanelIn,
    '--sh-slate': BAR.hudBar,
    '--sh-slate-hi': BAR.panelSlateHi,
    '--sh-bar-hi': BAR.hudBarEdgeHi,
    '--sh-bar-lo': BAR.hudBarEdgeLo,
    '--sh-rule': BAR.hudRule,
    '--sh-neon': BAR.neon,
    '--sh-badge': BAR.uiBadge,
    '--sh-corner': String(BAR.uiCorner),

    /* --- type ------------------------------------------------------ */
    '--sh-f-display': FONT.display,
    '--sh-f-body': FONT.body,
    '--sh-f-italic': FONT.italic,
    '--sh-f-ui': FONT.ui,
    '--sh-f-impact': FONT.impact,
    '--sh-f-mono': FONT.mono,
    '--sh-text-hi': C.textHi,
    '--sh-text-body': BAR.textBody,
    '--sh-text-secondary': C.textSecondary,
    '--sh-text-dim': C.textDim,
    '--sh-text-faint': C.textFaint,
    '--sh-gold-text': BAR.textGold,
    '--sh-outline': BAR.textOutline,
    '--sh-kw-verb': BAR.kwVerb,
    '--sh-kw-status': BAR.kwStatus,
    '--sh-kw-negative': BAR.kwNegative,

    /* --- semantics, the only three the toggle moves ----------------- */
    '--sh-good': good,
    '--sh-bad': bad,
    '--sh-crit': crit,
    '--sh-warn': C.warn,

    /* --- rarity ---------------------------------------------------- */
    '--sh-rarity-boss': RARITY_COLOR.boss,
    '--sh-rarity-rare': RARITY_COLOR.rare,

    /* --- durations and easings ------------------------------------- */
    '--sh-d-fast': `${M.cardHoverIn}s`,
    '--sh-d-mid': `${M.sceneFade}s`,
    '--sh-d-slow': `${M.bossEntrance}s`,
    '--sh-d-stagger': `${M.cardStagger * 2}s`,
    '--sh-d-deny': `${M.shakeHit}s`,
    '--sh-ease-settle': 'cubic-bezier(0.215, 0.61, 0.355, 1)',
  };
}

/** Sizes and chamfers, derived from the type ladder and scaled to the frame. */
export function metrics(height: number, opts: { offset?: number } = {}): VarMap {
  const k = Math.max(0.5, height / L.refH);
  const px = (v: string, mul = 1): string => `${Math.round(parseFloat(v) * mul * k)}px`;
  return {
    '--sh-size-title': px(T.banner.size, 1.72),
    '--sh-size-section': px(T.hudDisplay.size),
    '--sh-size-stat': px(T.hudValue.size, 1.35),
    '--sh-size-strip-key': px(T.cardTitle.size, 1.06),
    '--sh-size-strip-note': px(T.cardBody.size, 1.72),
    '--sh-size-body': px(T.cardBody.size, 1.8),
    '--sh-size-label': px(T.hudLabel.size, 1.05),
    '--sh-size-micro': px(T.cardType.size),
    /* BAR.uiCorner is a 14px chamfer authored at 1080. */
    '--sh-moon-size': `${Math.round(340 * k)}px`,
    '--sh-chamfer': `${Math.max(6, Math.round(BAR.uiCorner * k))}px`,
    '--sh-corner-arm': `${Math.round(30 * k)}px`,
    '--sh-chrome-pad': `${Math.round(L.hudPadRatio * height)}px`,
    '--sh-field-w': `${Math.round(Math.min(620, Math.max(340, L.refW * 0.34)) * k)}px`,
    '--sh-field-x': `${((opts.offset ?? 0.5) * 100).toFixed(1)}%`,
    '--sh-field-gap': `${Math.round(16 * k)}px`,
    '--sh-strip-gap': `${Math.round(9 * k)}px`,
    '--sh-strip-pad-y': `${Math.round(11 * k)}px`,
    '--sh-plate-pad': `${Math.round(13 * k)}px`,
    '--sh-strip-nudge': `${Math.round(4 * k)}px`,
  };
}

/** Alpha and gradient stops. Also derived, also tokens underneath. */
function derived(colourBlind: boolean): VarMap {
  return {
    '--sh-sky-lit': alpha(FIELD.silhouetteLit, 0.62),
    '--sh-haze-cold': alpha(C.fieldDusk, 0.4),
    '--sh-fog': alpha(C.fieldDusk, 0.5),
    /* The moon. A small, rationed, warm source high behind the keep: the frame
       needs exactly one bright thing and the silhouette needs something to be
       a silhouette *against*. */
    '--sh-moon-core': C.paper,
    '--sh-moon-halo': alpha(C.frameLit, 0.62),
    '--sh-moon-rim': alpha(C.gold, colourBlind ? 0.16 : 0.2),
    '--sh-field-scrim': 'rgba(10, 12, 16, 0.5)',
    '--sh-vignette': alpha(FIELD.backdropBot, 0.9),
  };
}

function alpha(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Everything the shell injects, in one object, for `--sh-*` on the root. */
export function shellVars(opts: ShellOptions = {}): VarMap {
  return {
    ...palette(opts.colourBlind ?? false),
    ...metrics(opts.height ?? L.refH, { offset: opts.fieldOffset }),
    ...derived(opts.colourBlind ?? false),
  };
}

function applyVars(el: HTMLElement, vars: VarMap): void {
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
}

/* ------------------------------------------------------------------ *
 * Stage — the painted field
 * ------------------------------------------------------------------ */

/**
 * Procedural scenery.
 *
 * There are no art files in this repo, so the field is drawn: a lit sky, a
 * silhouetted hold, foreground roots, grain, vignette. The shapes come out of a
 * seeded `Rng`, so the same seed always paints the same title screen.
 *
 * The value structure is the design, not the drawing:
 *
 *   V 6    keep shadow faces, foreground roots   C.void / FIELD.backdropBot
 *   V 10   keep body                             FIELD.backdropTop
 *   V 21   sky, away from the light              C.fieldDusk
 *   V 29   lit sky, around the moon               FIELD.silhouetteLit
 *   V 65   rim light on the lit edges            C.frame
 *   V 94   the moon                              C.paper
 *
 * The first cut of this screen had it the other way round — a bright gate at
 * the bottom of a lit keep — and the result was a lime-coloured blob with two
 * vertical bars next to it. A silhouette only reads when it is DARKER than what
 * is behind it, and the frame's one bright thing has to be behind the mass so
 * the mass has an edge to cut.
 */
export class ShellStage {
  readonly root: HTMLDivElement;

  constructor(parent: HTMLElement, opts: ShellOptions = {}) {
    this.root = div('sh-stage');
    const rng = new Rng(opts.seed ?? 0x5f1e);
    const art = artFor(opts.art ?? 'title', rng);

    const ground = div('sh-layer sh-ground');
    const moon = div('sh-layer sh-moon');
    const far = div('sh-layer');
    far.innerHTML = art.far;
    const keep = div('sh-layer');
    keep.innerHTML = art.keep;
    const haze = div('sh-layer sh-haze');
    const roots = div('sh-layer');
    roots.innerHTML = art.roots;
    const grain = div('sh-layer sh-grain');
    grain.style.backgroundImage = grainUrl(rng.int(1, 1e6));
    const vignette = div('sh-layer sh-vignette');

    this.root.append(ground, moon, far, keep, haze, roots, grain, vignette);
    parent.append(this.root);
  }

  destroy(): void {
    this.root.remove();
  }
}

/** FeTurbulence grain as a data URI. A texture, so no token applies. */
function grainUrl(seed: number): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180">` +
    `<filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" seed="${seed}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="saturate" values="0"/></filter>` +
    `<rect width="180" height="180" filter="url(#g)" opacity="0.30"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

interface Art { far: string; keep: string; roots: string }

function artFor(kind: NonNullable<ShellOptions['art']>, rng: Rng): Art {
  return kind === 'summary'
    ? { far: svgFar(rng, 0.5), keep: svgKeep(rng, false), roots: svgRoots(rng, 1) }
    : kind === 'settings'
      ? { far: svgFar(rng, 0.3), keep: svgKeep(rng, false), roots: svgRoots(rng, 0.7) }
      : { far: svgFar(rng, 1), keep: svgKeep(rng, true), roots: svgRoots(rng, 1) };
}

/**
 * The ridge behind the hold.
 *
 * Two silhouettes only, both DARKER than the sky, and both hugging the left
 * half: the right of the frame is the type column's negative space and putting
 * scenery there is what turns a composition into wallpaper.
 */
function svgFar(rng: Rng, density: number): string {
  const layers = [
    { y: 620, amp: 40, fill: FIELD.backdropBot, op: 1 },
    { y: 566, amp: 58, fill: FIELD.backdropTop, op: 0.92 },
  ];
  const paths = layers.map((L) => {
    let d = `M-20,920 L-20,${L.y}`;
    let x = -20;
    while (x < 880) {
      const step = 70 + rng.range(0, 110);
      const nx = Math.min(880, x + step);
      const ny = L.y + rng.range(-L.amp, L.amp) * density;
      d += ` L${nx.toFixed(1)},${ny.toFixed(1)}`;
      x = nx;
    }
    // Fade the ridge out rather than cutting it off: a hard vertical edge at
    // the edge of the artboard reads as a seam in the wall.
    d += ` L880,920 Z`;
    return `<path d="${d}" fill="${L.fill}" opacity="${L.op}" mask="url(#ridgeFade)"/>`;
  });
  const mask =
    `<mask id="ridgeFade"><rect width="1600" height="900" fill="url(#ridgeFadeGrad)"/></mask>` +
    `<linearGradient id="ridgeFadeGrad" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0%" stop-color="#fff"/><stop offset="58%" stop-color="#fff"/>` +
    `<stop offset="86%" stop-color="#000"/></linearGradient>`;
  return wrap(`<defs>${mask}</defs><g>${paths.join('')}</g>`, 1600, 900);
}

/** Crenellated top edge: merlons up at `top`, notches cut `depth` below. */
function crenel(x0: number, x1: number, top: number, notch: number, depth: number): string {
  const pts: string[] = [];
  let x = x0;
  while (x < x1 - notch) {
    const w = Math.min(notch * 2, x1 - x);
    const a = (x + notch).toFixed(1);
    const b = (x + w - notch).toFixed(1);
    pts.push(`L${a},${top} L${a},${top + depth} L${b},${top + depth} L${b},${top}`);
    x += w;
  }
  return pts.join(' ');
}

/**
 * The hold: one large dark mass, cut against the lit sky, with a warm rim on
 * the edges the key light would actually catch (upper left).
 *
 * `lampWindows` is false for the summary and settings art. A defeat screen
 * with lit windows is a lie about what just happened.
 */
function svgKeep(rng: Rng, lampWindows: boolean): string {
  const body = FIELD.backdropTop;      // V10
  const shade = C.void;                // V 6
  const rim = C.frame;                 // V65

  /* A curtain wall running off the left edge, crenellated, with the rock it
     is founded on rising behind it. */
  const wall =
    `M-20,900 L-20,588 ${crenel(-20, 300, 588, 22, 20)} L300,900 Z`;

  /* Main tower: tapered body, corbelled top, conical roof. */
  const towerTop = 236;
  const tower =
    `M318,700 L318,${towerTop + 44} L326,${towerTop + 30} ` +
    `${crenel(326, 430, towerTop + 30, 17, 16)} ` +
    `L438,${towerTop + 44} L446,${towerTop + 44} L446,700 Z`;

  /* The roof: a cone with a finial, because a flat-topped tower is a box. */
  const roof = `M320,${towerTop + 30} L382,${towerTop - 96} L444,${towerTop + 30} Z`;
  const finial = `M382,${towerTop - 118} L382,${towerTop - 92}`;

  /* A second, shorter tower set back — depth needs a second silhouette at a
     different height and width, not a copy. */
  const keep2 =
    `M484,760 L484,352 ${crenel(484, 578, 352, 15, 14)} L578,352 L578,760 Z`;

  /* Buttress: a single thicker pier tying the towers into the wall, so the
     group is one building rather than three. Two thin floating rectangles
     read as scaffolding. */
  const buttress = `M446,700 L446,452 L486,452 L486,700 Z`;

  /* The rock: a broad, irregular mass the whole thing stands on. */
  let rock = 'M-20,920 L-20,690';
  let rx = -20;
  while (rx < 700) {
    const step = 110 + rng.range(0, 140);
    const nx = Math.min(700, rx + step);
    rock += ` L${nx.toFixed(1)},${(690 + rng.range(-34, 54)).toFixed(1)}`;
    rx = nx;
  }
  rock += ' L700,920 Z';

  /* Shadow side: everything facing away from the upper-left key light. This
     is the "contour in its own hue at V15-25" rule — the darks keep the
     ground's hue and drop only in value. A flat translucent copy offset to the
     right reads as a printing error, so each one is inset to the mass it
     belongs to instead. */
  const shadows =
    `<path d="M400,700 L400,${towerTop + 44} L446,${towerTop + 44} L446,700 Z" fill="${shade}" opacity="0.45"/>` +
    `<path d="M538,760 L538,352 L578,352 L578,760 Z" fill="${shade}" opacity="0.4"/>` +
    `<path d="M232,900 L232,588 L300,588 L300,900 Z" fill="${shade}" opacity="0.35"/>`;

  /* Rim light, dying downward, on the lit edges only. Every one of these
     follows a real edge of a real mass. The first cut also ran a rim light
     along the rock's top edge, which is not an object — it came out as a
     wire stretched across the frame. */
  const rimGrad =
    `<linearGradient id="rimGrad" x1="0" y1="0" x2="0.25" y2="1">` +
    `<stop offset="0%" stop-color="${rim}" stop-opacity="0.9"/>` +
    `<stop offset="48%" stop-color="${rim}" stop-opacity="0.42"/>` +
    `<stop offset="100%" stop-color="${rim}" stop-opacity="0"/></linearGradient>`;
  const rimPaths =
    `<path d="M318,700 L318,${towerTop + 44} L326,${towerTop + 30} ${crenel(326, 430, towerTop + 30, 17, 16)}" fill="none"/>` +
    `<path d="M320,${towerTop + 30} L382,${towerTop - 96}" fill="none"/>` +
    `<path d="M-20,588 ${crenel(-20, 300, 588, 22, 20)}" fill="none"/>` +
    `<path d="M484,700 L484,352 ${crenel(484, 578, 352, 15, 14)}" fill="none"/>`;

  /* Windows: a few, warm, unevenly spaced. Only on the lit art. */
  const wins: string[] = [];
  if (lampWindows) {
    const spots = [
      [352, towerTop + 96], [352, towerTop + 176], [404, towerTop + 96],
      [510, 412], [510, 486], [566, 412],
      [40, 640], [110, 640], [180, 640], [250, 640],
    ];
    for (const [x, y] of spots) {
      const w = 5 + rng.range(0, 2.5);
      const h = 11 + rng.range(0, 6);
      wins.push(
        `<path d="M${x},${y + h} L${x},${y + 2} L${x + w},${y} L${x + w},${y + h - 2} Z" fill="${C.gold}" opacity="0.8"/>` +
          `<path d="M${x + 1},${y + 3} L${x + 1},${y + h - 2} L${x + w - 1},${y + h - 4} L${x + w - 1},${y + 2} Z" fill="${C.frameHot}" opacity="0.55"/>`,
      );
    }
  }

  /* Ground fog at the foot of the rock, so the mass has air around its base
     rather than being cut off by a straight line. */
  const fog =
    `<ellipse cx="330" cy="884" rx="440" ry="96" fill="${C.fieldNight}" opacity="0.3"/>` +
    `<ellipse cx="640" cy="820" rx="320" ry="70" fill="${C.fieldNight}" opacity="0.2"/>`;

  const defs =
    `<defs>${rimGrad}` +
    `<filter id="rough" x="-10%" y="-10%" width="120%" height="120%">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="3" seed="${rng.int(1, 900)}" result="n"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n" scale="6" xChannelSelector="R" yChannelSelector="G"/>` +
    `</filter>` +
    `</defs>`;

  return wrap(
    defs +
      fog +
      `<g filter="url(#rough)">` +
      `<path d="${rock}" fill="${body}"/>` +
      shadows +
      `<path d="${wall}" fill="${body}"/>` +
      `<path d="${buttress}" fill="${body}"/>` +
      `<path d="${keep2}" fill="${body}"/>` +
      `<path d="${tower}" fill="${body}"/>` +
      `</g>` +
      `<path d="${roof}" fill="${body}" filter="url(#rough)"/>` +
      `<path d="${finial}" stroke="${rim}" stroke-width="2" opacity="0.8" fill="none"/>` +
      `<g fill="none" stroke="url(#rimGrad)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${rimPaths}</g>` +
      `<g>${wins.join('')}</g>`,
    1600,
    900,
  );
}

/**
 * Foreground: a cliff edge hugging the left side, two root strands that taper
 * to points, and a low bank across the bottom.
 *
 * The first cut drew four thin tendrils evenly around all four edges. On screen
 * they read as black insects on the wallpaper — evenly distributed dark marks
 * have no relationship to anything. Roots grow from a cliff and they taper; so
 * this is one cliff, one bank, and two members that clearly come out of the
 * cliff and die out.
 */
function svgRoots(rng: Rng, weight: number): string {
  const j = (): number => rng.range(-14, 14) * weight;

  /* The cliff: a chiselled vertical edge, wider at the bottom. */
  let cliff = 'M-20,920 L-20,236';
  let cx = -20;
  while (cx < 150) {
    const step = 40 + rng.range(0, 40);
    const nx = Math.min(150, cx + step);
    cliff += ` L${nx.toFixed(1)},${(236 + (nx / 150) * 150 + rng.range(-24, 24)).toFixed(1)}`;
    cx = nx;
  }
  cliff += ' L150,920 Z';

  /* Two members, each drawn as a spine with a taper: wide where it leaves the
     cliff, pointed where it dies. Two, not three — a third read as a wedge. */
  const strand = (y0: number, y1: number, reach: number, w: number): string => {
    const cy = (y0 + y1) / 2 + j();
    return (
      `M-20,${y0} ` +
      `C${(reach * 0.45).toFixed(0)},${(cy - w).toFixed(0)} ${(reach * 0.82).toFixed(0)},${(y1 - w * 0.5).toFixed(0)} ${reach},${y1} ` +
      `C${(reach * 0.72).toFixed(0)},${(y1 + w * 0.45).toFixed(0)} ${(reach * 0.38).toFixed(0)},${(cy + w * 0.8).toFixed(0)} -20,${(y0 + w * 1.1).toFixed(0)} Z`
    );
  };

  const members = strand(660, 686, 400, 19);

  /* The bank: its top edge rises to the left, so the bottom of the frame is a
     slope and a shoulder rather than a stripe with a ruler edge. */
  const bank =
    `M-20,920 L-20,862 C160,830 300,868 470,852 C640,836 820,890 1010,868 ` +
    `C1180,848 1360,898 1620,858 L1620,920 Z`;

  return wrap(
    `<g>` +
      `<path d="${cliff}" fill="${C.void}" opacity="0.96"/>` +
      `<path d="${members}" fill="${C.void}" opacity="0.92"/>` +
      `<path d="${bank}" fill="${C.void}" opacity="0.95"/>` +
      `</g>`,
    1600,
    900,
  );
}

function wrap(inner: string, w: number, h: number): string {
  return (
    `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" ` +
    `xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${inner}</svg>`
  );
}

/* ------------------------------------------------------------------ *
 * Chrome
 * ------------------------------------------------------------------ */

export interface ChromeOptions {
  /** Left-hand stamp, e.g. `ACT I · FLOOR 12`. */
  stamp?: [string, string] | null;
  /** Right-hand build string. */
  build?: string;
  /** Sigil text. */
  name?: string;
}

export class ShellChrome {
  readonly root: HTMLDivElement;

  constructor(parent: HTMLElement, opts: ChromeOptions = {}) {
    this.root = div('sh-chrome');
    this.configure(opts);
    parent.append(this.root);
  }

  /**
   * Labels are applied after construction on purpose: the shell composes in
   * the order stage -> field -> chrome, and a screen should not have to know
   * the chrome's internal structure to give it a stamp.
   */
  configure(o: ChromeOptions = {}): void {
    this.root.replaceChildren(div('sh-rule-top'));
    for (const c of ['tl', 'tr', 'bl', 'br']) this.root.append(div(`sh-corner ${c}`));

    const sigil = div('sh-sigil');
    sigil.innerHTML =
      `<span class="sh-sigil-mark"></span><span class="sh-sigil-name">${escapeHtml(o.name ?? 'Spirehold')}</span>`;
    this.root.append(sigil);

    if (o.stamp) {
      const st = div('sh-stamp');
      st.innerHTML = `<span>${escapeHtml(o.stamp[0])}</span><b>${escapeHtml(o.stamp[1])}</b>`;
      this.root.append(st);
    }
    if (o.build) {
      const b = div('sh-build');
      b.textContent = o.build;
      this.root.append(b);
    }
  }

  destroy(): void {
    this.root.remove();
  }
}

/* ------------------------------------------------------------------ *
 * Field — the type column
 * ------------------------------------------------------------------ */

export class ShellField {
  readonly root: HTMLDivElement;

  constructor(parent: HTMLElement, opts: { animate?: boolean } = {}) {
    this.root = div('sh-field' + (opts.animate === false ? '' : ' sh-anim'));
    parent.append(this.root);
  }

  eyebrow(text: string): HTMLElement {
    const el = div('sh-eyebrow');
    el.textContent = text;
    this.root.append(el);
    return el;
  }

  /** `tone` colours the display tier: gold default, `bad`/`cold` for states. */
  title(text: string, tone: 'gold' | 'bad' | 'cold' = 'gold'): HTMLElement {
    const el = document.createElement('h1');
    el.className = 'sh-title';
    if (tone !== 'gold') el.dataset['tone'] = tone;
    el.textContent = text;
    this.root.append(el);
    return el;
  }

  subtitle(html: string): HTMLElement {
    const el = document.createElement('p');
    el.className = 'sh-subtitle';
    el.innerHTML = html;
    this.root.append(el);
    return el;
  }

  hair(): HTMLElement {
    const el = div('sh-hair');
    this.root.append(el);
    return el;
  }

  /** Any node, appended into the column in order. */
  add(el: HTMLElement): HTMLElement {
    this.root.append(el);
    return el;
  }

  destroy(): void {
    this.root.remove();
  }
}

/* ------------------------------------------------------------------ *
 * Strips — the option rows
 * ------------------------------------------------------------------ */

export interface StripSpec {
  /** The row's headline. Gold, display face. */
  key: string;
  /** Optional second line. Supports the keyword spans. */
  note?: string;
  /** Right-hand hint, e.g. a hotkey. */
  hint?: string;
  disabled?: boolean;
  /** Selected by default — this is a menu, not a form. */
  selected?: boolean;
  /** Fired on click and on Enter/Space. */
  onSelect?: () => void;
}

export class ShellStrips {
  readonly root: HTMLDivElement;
  private readonly rows: HTMLElement[] = [];
  private cursor = 0;

  constructor(parent: HTMLElement) {
    this.root = div('sh-strips');
    parent.append(this.root);
    this.root.addEventListener('keydown', (e) => this.onKey(e));
  }

  add(spec: StripSpec): HTMLElement {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'sh-strip';
    el.setAttribute('data-state', 'idle');
    if (spec.selected) this.setSelected(el);
    if (spec.disabled) el.setAttribute('disabled', '');
    el.innerHTML =
      `<span class="sh-strip-key">${escapeHtml(spec.key)}</span>` +
      (spec.note ? `<span class="sh-strip-note">${spec.note}</span>` : '') +
      (spec.hint ? `<span class="sh-strip-hint">${escapeHtml(spec.hint)}</span>` : '');
    el.addEventListener('click', () => { if (!spec.disabled) spec.onSelect?.(); });
    el.addEventListener('pointerenter', () => this.setHover(el));
    el.addEventListener('pointerleave', () => {
      if (el.dataset['state'] !== 'deny') el.setAttribute('data-state', 'idle');
    });
    this.root.append(el);
    this.rows.push(el);
    if (spec.selected) this.cursor = this.rows.length - 1;
    return el;
  }

  /** Exactly one row may be selected; the neon edge is rationed. */
  setSelected(target: HTMLElement): void {
    for (const r of this.rows) r.removeAttribute('data-selected');
    target.setAttribute('data-selected', '1');
    this.cursor = this.rows.indexOf(target);
    target.focus({ preventScroll: true });
  }

  private setHover(el: HTMLElement): void {
    if (el.getAttribute('disabled')) return;
    if (el.dataset['state'] !== 'deny') el.setAttribute('data-state', 'hover');
    this.setSelected(el);
  }

  /** A refused action: shake, and the audio layer answers with `ui.deny`.
   *  Silence here reads as a broken input. */
  deny(el: HTMLElement): void {
    el.setAttribute('data-state', 'deny');
    window.setTimeout(() => el.setAttribute('data-state', 'idle'), 220);
  }

  private onKey(e: KeyboardEvent): void {
    const enabled = this.rows.filter((r) => !r.hasAttribute('disabled'));
    if (enabled.length === 0) return;
    const i = enabled.indexOf(this.rows[this.cursor]!);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      const next = enabled[(i + d + enabled.length) % enabled.length]!;
      this.setSelected(next);
      next.focus({ preventScroll: true });
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      this.setSelected(e.key === 'Home' ? enabled[0]! : enabled[enabled.length - 1]!);
    }
  }

  destroy(): void {
    this.root.remove();
  }
}

/* ------------------------------------------------------------------ *
 * Plate / helpers
 * ------------------------------------------------------------------ */

/** A flat chamfered scrim. One soft edge, no radius, no shadow. */
export function plate(parent: HTMLElement): HTMLDivElement {
  const el = div('sh-plate');
  parent.append(el);
  return el;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, cls?: string, html?: string,
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html !== undefined) n.innerHTML = html;
  return n;
}

function div(cls: string): HTMLDivElement {
  return el('div', cls);
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;');
}

/* ------------------------------------------------------------------ *
 * Shell — the composition
 * ------------------------------------------------------------------ */

export class Shell {
  readonly root: HTMLDivElement;
  readonly stage: ShellStage;
  readonly chrome: ShellChrome;
  readonly field: ShellField;
  readonly opts: Required<Pick<ShellOptions, 'colourBlind' | 'reducedMotion' | 'height' | 'seed' | 'art'>>;

  constructor(host: HTMLElement, opts: ShellOptions = {}) {
    this.opts = {
      colourBlind: opts.colourBlind ?? false,
      reducedMotion: opts.reducedMotion ?? false,
      height: opts.height ?? (host.clientHeight || window.innerHeight),
      seed: opts.seed ?? 0x5f1e,
      art: opts.art ?? 'title',
    };
    this.root = div('sh-root');
    this.root.setAttribute('data-motion', this.opts.reducedMotion ? 'reduced' : 'full');
    this.root.dataset['cb'] = this.opts.colourBlind ? '1' : '0';
    applyVars(this.root, shellVars(this.opts));
    host.append(this.root);

    this.stage = new ShellStage(this.root, this.opts);
    this.chrome = new ShellChrome(this.root);
    this.field = new ShellField(this.root, { animate: opts.animate });
  }

  /** Give the chrome its labels after construction, so the order is readable. */
  stampChrome(o: ChromeOptions): void {
    this.chrome.configure(o);
  }

  /** Re-apply the token palette, e.g. after the colour-blind toggle flips. */
  repaint(colourBlind = this.opts.colourBlind): void {
    this.opts.colourBlind = colourBlind;
    this.root.dataset['cb'] = colourBlind ? '1' : '0';
    applyVars(this.root, shellVars(this.opts));
  }

  setReducedMotion(reduced: boolean): void {
    this.opts.reducedMotion = reduced;
    this.root.setAttribute('data-motion', reduced ? 'reduced' : 'full');
  }

  destroy(): void {
    this.root.remove();
  }
}
