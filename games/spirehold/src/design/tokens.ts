/**
 * DESIGN TOKENS — the single source of truth for the game's look.
 *
 * Nothing anywhere else in the codebase may hardcode a colour, a font size or
 * a timing. If you need a new value, add it here first. This is what keeps the
 * battlefield, the cards and the HUD reading as one designed object rather
 * than three separately-invented ones.
 *
 * Colour philosophy: the StS relationship — warm cream/ivory "paper" objects
 * sitting on a deep, desaturated brown-black ground — inverted for the
 * battlefield, which is lit cool and dark so that warm gold player assets and
 * saturated enemy accents pop off it.
 */

/* ------------------------------------------------------------------ *
 * Palette
 * ------------------------------------------------------------------ */

export const C = {
  /* --- UI chrome -------------------------------------------------- */
  /** Deepest ground: app background, card-table felt. */
  void:          '#0b0a0f',
  /** Main panel body — StS's dark brown-red. */
  panelDeep:     '#1c1218',
  panel:         '#2a1a20',
  panelLit:      '#3a252c',
  /** Gold-brown carved frame, the StS signature. */
  frameDark:     '#6b4a2a',
  frame:         '#a8794a',
  frameLit:      '#d9a86c',
  frameHot:      '#f2cf9b',
  divider:       '#4a333c',

  /* --- Paper / card surfaces -------------------------------------- */
  paper:         '#efe3cc',
  paperShade:    '#d8c8ab',
  paperDeep:     '#bda887',
  paperInk:      '#2b2028',

  /* --- Text -------------------------------------------------------- */
  /* MEASURED from StS2's card.tscn. Ivory at ~90% lightness on 25-35%
     fields: the readability comes from VALUE, not complementary hue. */
  textHi:        '#fff6e2',
  text:          '#fff6e2',
  textSecondary: '#c5dace',
  textDim:       '#a89684',
  textFaint:     '#6e6154',
  textAlert:     '#ff5555',
  /** Text on top of a dark battlefield — lifted for contrast. */
  onFieldHi:     '#ffffff',
  onField:       '#e6e1d6',
  /** The 1px-equivalent outline behind card titles. */
  titleOutline:  '#4d4b40',

  /* --- Resources --------------------------------------------------- */
  /** MEASURED. Gold and the run timer share this exactly. */
  gold:          '#efc851',
  goldDeep:      '#b8791c',
  /** MEASURED. StS2's energy orb numeral is pure green — it looks wrong if
      you "fix" it, and it is the loudest element on the card. */
  energyNumeral: '#00ff00',
  energyOutline: '#1f5a23',
  energy:        '#ffcf3f',
  energyDeep:    '#d9922a',
  energyGlow:    '#fff2b8',
  life:          '#ff5555',
  lifeDeep:      '#a01c28',

  /* --- Rarity ------------------------------------------------------- */
  /* MEASURED from Slay the Spire's actual banner/frame textures. The
     most-copied error in StS-likes is making Uncommon green — in Slay the
     Spire it is cyan. Getting this wrong dates the card game instantly. */
  rarityStarter: '#9a9a9a',
  rarityCommon:  '#9a9a9a',   // neutral grey, zero saturation
  rarityUncommon: '#60d8e0',  // cyan, NOT green
  rarityRare:    '#f8b840',   // desaturated gold, not orange
  rarityCurse:   '#6b5b8a',
  rarityStatus:  '#8a8578',
  raritySpecial: '#c05ce8',
  rarityBoss:    '#e0552b',

  /* --- Damage / status semantics ----------------------------------- */
  phys:          '#e8e2d6',
  fire:          '#ff6b1a',
  fireDeep:      '#a83200',
  frost:         '#6fd4ff',
  frostDeep:     '#1a6fa8',
  lightning:     '#ffe14d',
  lightningDeep: '#a88000',
  poison:        '#8ee04a',
  poisonDeep:    '#3a7a12',
  arcane:        '#c06cff',
  arcaneDeep:    '#6a1fa8',
  holy:          '#fff3c4',
  holyDeep:      '#c8a03c',
  voidEffect:    '#a060e0',
  voidDeep:      '#4a1080',

  /* --- Battlefield ground ------------------------------------------ */
  /* Desaturated, mid-value. Saturated emerald grass is the #1 reason a
     browser 3D scene looks like cheap plastic under a directional light. */
  fieldNight:    '#141a2a',
  fieldDusk:     '#1e2436',
  fieldGrass:    '#4a5a32',   // desaturated olive, NEVER emerald
  fieldGrassShade: '#3b4829',
  fieldStone:    '#3a3f4a',
  fieldSand:     '#4a4238',
  /* Path and grass differ by VALUE (~20 levels) inside a similar hue family.
     Making the path a different hue reads as a UI overlay painted on terrain. */
  path:          '#8c7550',
  pathWorn:      '#6e5a3c',
  pathEdge:      '#3a2e22',
  pathGlow:      '#a08a62',
  /** Buildable pads. */
  buildable:     '#4a5560',
  buildableLit:  '#6a7a88',

  /* --- Enemy factions ----------------------------------------------- */
  /* Player towers are warm ivory-gold and never share a hue with any faction. */
  factionUndead:  '#7a8c6a',
  factionDemonic: '#8c2a2a',
  factionBeast:   '#7a5230',
  factionConstruct:'#6a6a72',
  playerGold:     '#e8d9a0',

  /* --- Feedback ---------------------------------------------------- */
  good:          '#5ad46a',
  warn:          '#ffc73d',
  bad:           '#ff4d5a',
  crit:          '#ffd700',
  /** Overlay used for the build-placement state. */
  validTint:     '#5ad46a',
  invalidTint:   '#ff4d5a',

  /** Ground-level UI: buildable pad fill and its hover state. */
  padFill:       'rgba(120,150,175,0.20)',
  padFillHover:  'rgba(160,200,225,0.38)',
} as const;

/* ------------------------------------------------------------------ *
 * Typography
 * ------------------------------------------------------------------ */

/**
 * StS2 ships Kreon — confirmed by reading the .ttf files in the decompiled
 * Godot project. It is on Google Fonts, so we can ship the real typeface.
 * This is not a preference: a humanist sans (Inter/Roboto) makes a card game
 * read as "SaaS dashboard with a fantasy skin". The bracketed serifs and
 * slightly condensed, low x-height are load-bearing.
 *
 * Bitter is StS's italic slot; Spectral is its heading face.
 */
export const FONT = {
  /** Card names, headers, relic titles, and the primary UI face.
      Spectral is the *display* slot, deliberately distinct from body: four of
      the six slots used to be the identical Kreon string, which collapsed the
      whole type ladder into one voice — a real defect, because a screen with
      no serif/display contrast has no hierarchy no matter what the sizes are.
      Every stack that draws user strings carries a CJK fallback before the
      generic keyword: the Latin faces own every Latin glyph, so English
      rendering is unchanged, and zh text lands on Noto/YaHei/PingFang
      instead of the browser's generic serif. */
  display: '"Spectral", "Kreon", "Fraunces", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", Georgia, serif',
  /** Rules text, numbers, UI body. */
  body: '"Kreon", "Fraunces", "Alegreya", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", Georgia, serif',
  /** Italic / keyword emphasis. */
  italic: '"Bitter", "Kreon", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", Georgia, serif',
  /** The mono slot StS reserves for stat lines. */
  mono: '"Source Code Pro", "Consolas", monospace',
  /** Anything that must read at a glance over the battlefield. */
  ui: '"Kreon", "Fraunces", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", Georgia, serif',
  /** Damage numbers, cost numerals — heavy, high impact. */
  impact: '"Fraunces", "Kreon", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", Georgia, serif',
} as const;

/** The Google Fonts link to inject. Kreon is the real StS face. */
export const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Kreon:wght@300;400;500;600;700' +
  '&family=Fraunces:opsz,wght@9..144,600;9..144,700;9..144,900' +
  '&family=Bitter:ital,wght@0,500;1,500' +
  '&family=Spectral:wght@500;700' +
  '&family=Source+Code+Pro:wght@500;600&display=swap';

export const T = {
  cardTitle:   { size: '17px', weight: 700, family: FONT.display, tracking: '0.02em' },
  cardCost:    { size: '26px', weight: 700, family: FONT.impact,  tracking: '-0.02em' },
  cardType:    { size: '11px', weight: 600, family: FONT.body,    tracking: '0.12em' },
  cardBody:    { size: '12.5px', weight: 400, family: FONT.body, tracking: '0.01em' },
  cardFlavor:  { size: '11px', weight: 400, family: FONT.body,    tracking: '0.01em', italic: true },

  hudLabel:    { size: '11px', weight: 600, family: FONT.ui,     tracking: '0.14em' },
  hudValue:    { size: '34px', weight: 700, family: FONT.display, tracking: '0.02em' },
  /** Big board readouts (ACT / WAVE) — the third, loudest tier. */
  hudDisplay:  { size: '34px', weight: 700, family: FONT.display, tracking: '0.06em' },
  hudChip:     { size: '22px', weight: 700, family: FONT.impact,  tracking: '0' },
  topBar:      { size: '14px', weight: 600, family: FONT.ui,     tracking: '0.06em' },

  relicName:   { size: '13px', weight: 700, family: FONT.display, tracking: '0.02em' },
  mapNode:     { size: '13px', weight: 700, family: FONT.display, tracking: '0.04em' },

  /* StS2's damage numerals are the heaviest transient on screen: 60-90px on a
     1080 canvas, ivory with a dark outline. 34px is the honest floor for a
     900px viewport; the old 34px @ weight 800 rendered identical to the HUD
     value, so the "impact" slot did not exist at all. */
  damage:      { size: '34px', weight: 700, family: FONT.impact, tracking: '-0.02em' },
  damageCrit:  { size: '54px', weight: 700, family: FONT.impact, tracking: '-0.02em' },
  banner:      { size: '44px', weight: 700, family: FONT.display, tracking: '0.06em' },
} as const;

/* ------------------------------------------------------------------ *
 * Motion — every duration in seconds unless suffixed _ms
 * ------------------------------------------------------------------ */

/**
 * MEASURED from StS2. The signature is ~200ms snappy tweens with overshoot.
 * Nothing a player initiates may exceed 300ms: input-to-visual latency makes a
 * game feel cheap faster than any rendering mistake does. The ONLY acceptable
 * linear ease is a hit flash.
 */
export const M = {
  /* --- UI micro-interactions -------------------------------------- */
  cardDraw:     0.20,   // + 40ms stagger per card
  cardStagger:  0.04,
  cardHoverIn:  0.12,   // overshoot 1.7
  cardHoverOut: 0.18,   // deliberately slower than entering
  cardPress:    0.09,
  cardPlay:     0.28,   // travel, then 140ms dissolve
  cardPlayFade: 0.14,
  cardReturn:   0.20,
  energySpend:  0.16,
  energyRefill: 0.32,   // pips pop 60ms apart — the stagger is the point
  energyStagger: 0.06,
  goldGain:     0.50,   // numeral counts up over 400ms, never snaps
  goldCount:    0.40,
  tooltipDelay: 0.08,   // prevents tooltip spam while mousing across the bar
  tooltipFade:  0.12,
  relicGain:    0.30,

  /* --- Feedback ---------------------------------------------------- */
  damagePop:    0.45,   // 0->1.25 scale @90ms, hold to 180ms, fade to 0
  blockGain:    0.30,
  hitFlash:     0.12,   // hard out; a lingering tint looks like a stuck shader
  screenShake:  0.18,   // 3-6px, position not rotation. >8px reads as a bug.

  /* --- Board ------------------------------------------------------- */
  enemyDeath:   0.50,   // flash 0-120, collapse @210, dissolve
  towerPlace:   0.40,
  turnTransition: 0.40,
  bossEntrance: 1.60,   // camera 600ms, slide 400ms, HP bar fills 500ms

  /* --- Death, in three beats ----------------------------------------
     M.enemyDeath says how long, not how. These are the three phases and
     they are not interchangeable: the flash sells the hit, the collapse
     sells the kill, the dissolve sells the cleanup. A single linear alpha
     ramp over the whole window does none of the three. */
  deathFlash:   0.12,
  deathCollapse: 0.09,
  deathDissolve: 0.29,

  /* --- Floating numbers -------------------------------------------- */
  /** Rise of a damage numeral, in world units. */
  damageRise:   1.30,
  /** Fraction of the pop at which the numeral starts fading. */
  damageFadeAt: 0.60,
  /** How long the muzzle crown stays lit after a shot. */
  muzzleDecay:  0.12,
  /** Screen-shake durations, all read from one place. */
  shakeLeak:    0.18,
  shakeCrit:    0.14,
  shakeKill:    0.12,
  /** A single enemy connecting with a tower: the smallest of the three, but
      it used to be the one that did not exist at all. */
  shakeHit:     0.10,

  /* --- Camera ------------------------------------------------------- */
  /** Opening push-in. StS2's battle view arrives, it does not cut. */
  cameraPush:   0.90,
  /** Per-enemy spawn pop. */
  unitSpawn:    0.18,

  /* --- Scene transitions ------------------------------------------- */
  sceneFade:    0.45,
  mapReveal:    0.30,
  cardReward:   0.50,

  /* --- Easing choices per interaction ------------------------------- */
  // Standard ease-out cubic: 0.215, 0.61, 0.355, 1 (Material curve).
  easeOut:      'outCubic',
  // Snappy overshoot for anything the player initiated.
  easePop:      'outBack',
  // Firm settle for camera and board moves.
  easeSettle:   'outCubic',
  // Anticipation for heavy impacts.
  easeImpact:   'outElastic',
  // Smooth for fades and ambient loops.
  easeSmooth:   'inOutCubic',
} as const;

/* ------------------------------------------------------------------ *
 * Layout
 * ------------------------------------------------------------------ */

export const L = {
  /** Reference design resolution. StS2's own scene files are laid out at 1920x1080. */
  refW: 1920,
  refH: 1080,

  /**
   * Card geometry MEASURED from StS2's card.tscn. Aspect 0.711.
   * The title banner is deliberately WIDER than the card (327 vs 300) and the
   * cost orb overhangs the top edge — that overhang is what makes a row of
   * cards read as stacked physical objects rather than flat rectangles.
   */
  cardW: 300,
  cardH: 422,
  cardRadius: 18,
  cardBannerW: 327,   // wider than the card, on purpose
  cardArtW: 250,
  cardArtH: 190,
  cardOrb: 64,       // overhangs the top edge
  cardTextW: 243,
  cardTextH: 136,
  cardDropShadow: 25, // percent alpha

  /** Hand fan. 70% overlap and ±2.2° was a carnival hand of cards: the real
      StS2 fan is much looser (23% hidden per neighbour) and turns nearly 5x
      more, which is what makes the row read as a considered arc. */
  cardOverlap: 0.23,
  cardMaxRot: 9.5,
  cardHoverLift: 90,
  cardHoverScale: 1.15,
  cardHandLimit: 10,
  cardFanRadius: 1400,

  /** Board */
  cell: 1.0,
  boardPadding: 2.0,

  /* --- HUD geometry, all proportional to the reference design height ---
     Every one of these used to be a raw pixel constant, which is why the
     chrome looked miniature at 1080 and why nothing lined up with the board.
     StS2 lays its scene out against a 1920x1080 design and scales. */
  /** The top bar is 7.5% of the reference height (80px of 1080). */
  hudBarRatio: 0.075,
  /** Side breathing room: 3.7% of the reference height. */
  hudPadRatio: 0.037,
  /** Draw / discard pile centres, measured from the viewport edges. */
  pileX: 132,
  pileY: 118,
  /** Card piles are card-shaped: 0.711 aspect, not a rounded rectangle. */
  pileW: 96,
  pileH: 135,
  /** Resource chips sit on their own plate rather than floating on the bar. */
  chipW: 96,
  chipH: 40,
  chipGap: 8,
} as const;

/* ------------------------------------------------------------------ *
 * Elevation / depth cues
 * ------------------------------------------------------------------ */

export const ELEV = {
  cardRest:   0,
  cardHover:  30,
  cardPlaying: 220,
  cardReward: 160,
} as const;

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

export type Rarity = 'starter' | 'common' | 'uncommon' | 'rare' | 'special' | 'boss';

export const RARITY_COLOR: Record<Rarity, string> = {
  starter:  C.rarityStarter,
  common:   C.rarityCommon,
  uncommon: C.rarityUncommon,
  rare:     C.rarityRare,
  special:  C.raritySpecial,
  boss:     C.rarityBoss,
};

/**
 * The carved/embossed edge. StS does NOT use a heavy drop shadow — it uses a
 * sub-pixel outline plus a soft 2px shadow offset down-right, and the carved
 * feel comes from the plaque being physically recessed behind the type.
 *
 * `paint-order: stroke fill` is mandatory: without it the stroke eats the
 * letterforms and the type turns muddy.
 */
export const emboss = (): string => '2px 2px 0 rgba(0,0,0,0.25)';

/** The title outline. Under 1px — at a full 1px on 21px text it closes the
    counters; 0.6px just separates the glyph from the background. */
export const titleStroke = (px = 0.6): string => String(px);

/** CSS text-shadow for a glow (used on energy, crits, focus states). */
export const glow = (color: string, px = 12, alpha = 0.85): string => {
  const c = color.replace('#', '');
  const n = parseInt(c, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `0 0 ${px}px rgba(${r},${g},${b},${alpha}), 0 0 ${px * 2}px rgba(${r},${g},${b},${alpha * 0.5})`;
};

/* ================================================================== *
 * MEASURED FROM THE StS2 BAR AUDIT
 *
 * Added after tools/review.mjs put six real Slay the Spire 2 screenshots
 * side by side with ours and refused to pick ours. The numbers below are the
 * audit's, not taste: each is a value read off a reference image, or a
 * figure measured off one of our own captures, with the file it came from.
 *
 * The governing rule the audit recovered, and the one every value here obeys:
 *
 *   Four value tiers, adjacent tiers 20-30 points apart, focus tier 50-80
 *   points above the ground. Every object = a contour drawn in its OWN hue
 *   darkened to V 15-25 (never black, never brighter than the fill) + 2-3
 *   flat tones + one specular. The background sits at V 5-20 and KEEPS ITS
 *   HUE — which is why StS never reads as "dark game" and our old build did:
 *   we had 99% of pixels below L=0.06 with the hue gone.
 * ================================================================== */

export const BAR = {
  /** StS2's top bar, measured off sts2-1 / sts2-3. */
  hudBar:        '#3c4a5e',   // H215 S20% V38% — a SLATE band, not a black one
  hudBarEdgeHi:  '#5a6b7c',   // 2px top highlight
  hudBarEdgeLo:  '#2a3542',   // 1px bottom shadow
  hudRule:       '#c06a2a',   // the warm 2px rule under the bar
  plate:         '#1a1a24',   // scrim behind chrome, 55-65% alpha
  plateEdge:     '#2a3542',
  panelSlate:    '#3e4d5c',   // button body
  panelSlateHi:  '#4a5b6c',   // button hover

  /** StS2's UI is "chamfer + neon", never "rounded + shadow". */
  neon:          '#35e0e8',
  uiPanelIn:     '#2a3a4a',
  uiBadge:       '#2e6aa8',
  uiCorner:      14,           // px of 45-degree chamfer

  /** Text tiers. Never pure #ffffff on the body — StS forbids it. */
  textGold:      '#e8b23a',
  textBody:      '#eae2d0',
  textOutline:   '#1a1410',
  kwVerb:        '#4aa8e0',   // skill verbs
  kwStatus:      '#b06ce0',   // status effects
  kwNegative:    '#d94a3d',   // downside clauses
  typeAttack:    '#c0392b',
  typeSkill:     '#2a7a8a',

  /** Four value tiers, as percentages of display lightness. */
  tierGround:    [5, 20],
  tierMid:       [20, 40],
  tierSubject:   [40, 70],
  tierFocus:     [85, 100],
  /** Hard budget: at most 5% of a frame may sit above V80. */
  focusBudget:   0.05,
} as const;

/* --- the battlefield's value ladder, rebuilt on the four tiers ---------- */

/** Extra field tiers. The old build had a 15-point total range across the
    whole ground, which is why grass, path and buildable pad read as one
    grey-green mush. Each step below is >= 20 points apart. */
export const FIELD = {
  /** Deepest ground beyond the board — V 8-14%. */
  backdropTop:  '#101a16',
  backdropBot:  '#0a0d10',
  /**
   * Silhouette scenery framing the board.
   *
   * These have to sit clearly ABOVE the backdrop gradient, not near it. The
   * first attempt used #131c18 against a #0a0c12 background — a 6-point value
   * gap — which is not a silhouette, it is a slightly different black, and the
   * whole ring of scenery was invisible in the render. Staging them at V 18-25
   * over a V 5-14 ground is what puts them in the mid tier of the ladder.
   */
  silhouette:   '#2a3830',
  silhouetteLit:'#3a4a3e',

  /**
   * Grass base.
   *
   * These are ALBEDO values, not the values the pixels end up at. That
   * distinction cost a round: the bar audit's tiers (grass V18-25) describe the
   * lit result, and using them as albedo dropped the ground to meanL 0.156
   * with 12% of the frame above the saturation threshold — the albedo is
   * multiplied by a ~3.5 light rig and then run through ACES, which pulls it
   * down by roughly a stop and a half. These are set so the LIT result lands in
   * the V18-25 tier, which is the thing the audit actually measured.
   */
  grass:        '#44522c',
  grassHi:      '#556231',
  grassLo:      '#2c371c',

  /** Path shoulder, V 26-32%. */
  shoulder:     '#5a4f3a',
  /** Road surface, V 42-50%. DeltaV from grass >= 20 by construction. */
  road:         '#a8936a',
  roadWorn:     '#c4af82',
  roadEdge:     '#2e261a',

  /**
   * Buildable plots.
   *
   * Ninety of these cover most of the board, so their value is a framing
   * decision, not a detail: at V 28 cool grey-blue against V 23 olive they read
   * as ninety dark holes punched in a lawn — which is exactly what the meter
   * and the screenshot both said. Warm stone at V 32 puts them in the shoulder
   * tier: clearly separate from the grass, clearly below the road, and not
   * fighting the units standing on them.
   */
  pad:          '#6a6450',
  padHi:        '#827a60',
  padLo:        '#3e3a2d',

  /** Scatter detail. */
  scatterGrass: '#3f4d2a',
  scatterStone: '#565f6b',
} as const;

/** Procedural material bases — previously hardcoded inside textures.ts,
    which broke the project's own rule that tokens.ts is the only place a
    colour is defined. */
export const MAT = {
  stoneBase: '#8d8578', stoneDark: '#4a463f',
  metalBase: '#9a8a6a', metalRust: '#6e4a2c',
  woodBase:  '#7a5a38', woodDark:  '#3d2c1a',
  rockBase:  '#6f6a60', rockDark:  '#33302b',
  clothBase: '#8a8478', clothDark: '#413d36',
  parchmentBase: '#d8c8ab', parchmentDark: '#8d7c60',
  goldBase:  '#d9a83c', goldDark: '#6b4a14',
} as const;

/** Screen shake is specified in PIXELS in StS (3-6px, <=180ms). The rig
    works in world units, so the conversion has to live somewhere — and a
    world-unit amplitude of 0.9 is ~51px, which is why leaking an enemy used
    to shake the frame hard enough to read as a dropped frame. */
export const SHAKE = {
  /** World units per screen pixel at the battle framing. */
  pxToUnit: 1 / 56.6,
  /** StS2 never exceeds 6px; anything more reads as a bug, not impact. */
  maxPx: 6,
  leakPx: 6,
  critPx: 4,
  killPx: 3,
  hitPx: 1.5,
} as const;
