/**
 * hud.ts — the combat chrome: slate band, resource plates, energy badge, piles.
 *
 * Rebuilt on the BAR block in tokens.ts, which is a measured StS2 audit and
 * not a palette. The four things the audit found are the four things this
 * file is organised around:
 *
 *   1. The band is a SLATE (#3c4a5e, V38), not a black stripe. The old fill
 *      measured V 7-9% — 28 points below the reference — which is why the bar
 *      read as a letterbox rather than as chrome.
 *   2. Every readout is an object: a BAR.plate with an icon in it. Bare text
 *      on a stripe is the thing that makes a HUD look like a debug overlay.
 *   3. The bar is not a straight cut. The reference's bottom edge is notched
 *      by hand; the notches below are the audit's own measurements.
 *   4. Type comes from the T ladder (hudLabel / hudValue / hudDisplay), which
 *      is a 3x spread; the old bar used 10/11/14/22px, a 2.2x spread.
 *
 * Layout, colour, type and timing are all tokens. The only non-token numbers
 * are the geometry in GEO below — button boxes, the orb's hexagon radius, the
 * pile scrim's fade — because tokens.ts has no value for them yet; each is
 * listed in the handoff as a proposed token with the measurement behind it.
 *
 * The chrome is four canvases: the band (3200x148 at 1600x900), one quad per
 * pile (232x370) and the badge (232 square). The previous build repainted one
 * full-viewport texture, and with animations added that would have re-uploaded
 * 23MB per frame of a count-up. The band is 1.9MB, so a tween costs about a
 * tenth of one frame's worth of upload instead of several.
 */
import * as THREE from 'three';
import { BAR, C, L, M, T } from '../design/tokens';
import type { RunState } from '../game/types';
import { t, getLocale } from '../i18n';

/** Supersample factor for every canvas here. Text is the whole HUD; 1x on a
    34px numeral over a moving background aliases visibly at 1600x900. */
const SS = 2;

/* ------------------------------------------------------------------ *
 * Geometry that tokens.ts does not carry yet
 * ------------------------------------------------------------------ */

/**
 * Each value is either read off reference/sts2-0 (the one screenshot that
 * shows the whole chrome) or derived from a token, and each is a candidate
 * for the BAR/L block. Nothing here invents a colour, a type tier or a
 * duration — those all come from tokens.
 */
const GEO = {
  /** Control box. The reference's own top-right gear is ~28px at 1080. */
  btn: 30,
  btnGap: 6,
  /** 45-degree cut on a 28px button. BAR.uiCorner (14) is a pile-sized cut;
      at 28px it would remove half the button. */
  btnChamfer: 6,
  /** Buttons carry a 12px radius (VISUAL-CONTRACT 3.5: "12px radius").
      The contract forbids "rounded + drop shadow" as a PAIR - the radius is the
      reference's own and the shadow is what has to go. */
  btnRadius: 12,
  /** The bevel the 12px-radius button body wears: 2px BAR.hudBarEdgeHi along
      the top inside edge, 1px BAR.textOutline along the bottom inside edge. */
  btnTopHi: 2,
  btnBotSh: 1,
  /** End Turn. The one button the brief says must exist, so it gets a real
      button box instead of another 28px control: the reference's own primary
      action is about three times the width of its icon buttons. */
  actionW: 168,
  actionH: 48,
  /** Inset from the corner, on the L.hudPadRatio the bar pads with itself. */
  actionPad: 14,
  /** Gap between the action plate's edge and its label. */
  actionTextPad: 18,
  /** Cut on a 96x135 pile. BAR.uiCorner (14) removes 30% of each edge and the
      back reads as an octagon, not a card; 70% of it keeps the cut. */
  pileChamfer: Math.round(BAR.uiCorner * 0.7),
  /** Cut on a chip plate. */
  plateChamfer: 3,
  /** Energy badge: hexagon circumradius in screen px. The reference badge is
      116px wide on a 1080-tall frame = 5.4% of height. */
  orbR: 58,
  /** Gutter between the discard pile's right edge and the badge. */
  orbGutter: 26,
  /** Pip track, inside the badge along its flat bottom edge. */
  pip: 6,
  pipGap: 3,
  pipY: 16,   // above the flat bottom edge (orbR * sin60 = 50.2)
  /** Icon box inside a chip, and its inset from the plate edge. */
  icon: 20,
  chipPad: 8,
  /** Scrim: how far the plate backs off a pile, and the width of its fade. */
  scrimPad: 10,
  scrimFade: 12,
  /** The lang switch is wider than the icon squares: it carries both
      language names side by side, and 30px fits neither pair. */
  langBtnW: 44,
  /** BRIEF 5: #1a1a24 at 55-65%. */
  scrimAlpha: 0.62,
  /** Band under a pile for its label. */
  labelBand: 30,
  /** Gap between the chip row and the button row. */
  btnGapX: 18,
  /** Divider between two chips: BAR.chipGap is 8, so this is the line height. */
  chipDividerH: 24,
  /** The warm rule under the slate. */
  ruleH: 2,
  /** Slack below the slate for the rule and the deepest notch. */
  bandSlack: 5,
} as const;

/**
 * The hand-cut lower edge of the slate, as [fraction of width, depth in px].
 *
 * The first version of this shipped sub-pixel depths, and the audit caught it:
 * the bar's foot came out as a 2px lazy ramp with no visible notch at all,
 * because barBottom destructured the depth and never reached the notch term.
 * Depth is now a real 4-5px so the warm rule has something to break against,
 * and the baseline carries +/-1px of jitter so the edge reads as a drawn line
 * rather than as a curve.
 */
const EDGE: readonly (readonly [number, number])[] = [
  [0.000, 0.0], [0.042, 1.0], [0.098, 0.5], [0.152, 1.5],
  [0.188, 5.0], [0.214, 3.0], [0.246, 4.5], [0.281, 1.0], [0.325, 0.0],
  [0.371, 1.0], [0.415, 0.5], [0.460, 1.5], [0.505, 0.0], [0.550, 1.0],
  [0.585, 0.5], [0.620, 1.5], [0.652, 4.0], [0.678, 2.5], [0.706, 3.5],
  [0.740, 1.0], [0.782, 0.0], [0.828, 1.5], [0.872, 0.5], [0.914, 1.0],
  [0.958, 0.5], [1.000, 1.0],
];
/* ------------------------------------------------------------------ *
 * Small helpers
 * ------------------------------------------------------------------ */

interface TypeTier {
  readonly size: string;
  readonly weight: number;
  readonly family: string;
}

/** A T entry as a canvas font string. Sizes are token sizes; `scale` only
    exists because the orb canvas is drawn in screen units. */
function fontOf(t: TypeTier, scale = 1): string {
  return `${t.weight} ${parseFloat(t.size) * scale}px ${t.family}`;
}

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
const outCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);

/**
 * A token colour, multiplied. The BAR audit's construction rule is that every
 * surface is "its own hue, darkened to V15-25, plus 2-3 flat tones and one
 * specular" — so tints are computed from a token rather than invented as new
 * hexes, which is what keeps a contour in the same hue family as its fill.
 */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** A token colour as an rgba() string, for gradient stops. */
function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** A rectangle with true corner radii, via arcs. A 12px radius on a 156x48
    plate is what VISUAL-CONTRACT 3.5 asks for; `roundRect` is avoided so the
    curve does not depend on the browser shipping the newer path primitive. */
function roundPath(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number,
): void {
  const k = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + k, y);
  g.lineTo(x + w - k, y);
  g.arcTo(x + w, y, x + w, y + k, k);
  g.lineTo(x + w, y + h - k);
  g.arcTo(x + w, y + h, x + w - k, y + h, k);
  g.lineTo(x + k, y + h);
  g.arcTo(x, y + h, x, y + h - k, k);
  g.lineTo(x, y + k);
  g.arcTo(x, y, x + k, y, k);
  g.closePath();
}

/**
 * A scrim: a BAR.plate slab, chamfered, at 55-65% alpha, faded on ONE edge.
 *
 * The first version faded all four sides, and the audit was right that this is
 * the wrong shape: a shadow with a fade on every edge is a box. The fade only
 * ever goes on the edge that faces away from its key light - the HUD sits at
 * the BOTTOM of the frame, so the plate fades downward and its top three edges
 * stay hard against the card. No radius, no border, no blur, no drop shadow.
 */
function softPlate(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha: number,
): void {
  const f = GEO.scrimFade;
  const solid = rgba(BAR.plate, alpha);
  g.save();
  chamferPath(g, x, y, w, h, GEO.pileChamfer);
  g.clip();
  // Solid everywhere except the last scrimFade px, which is the ONE fade: it
  // runs from full to nothing, downward, because that is the edge facing away
  // from the key light. The other three edges stay hard against the card.
  //
  // The previous version laid the solid down first and then painted a gradient
  // over it, so the transparent half of the gradient still showed the solid
  // under it and the plate never faded at all. Only the fade band is drawn
  // with a gradient now; everything above it is a flat fill.
  const fadeTop = y + h - f;
  g.fillStyle = solid;
  g.fillRect(x, y, w, fadeTop - y);
  const grad = g.createLinearGradient(0, fadeTop, 0, y + h);
  grad.addColorStop(0, solid);
  grad.addColorStop(1, rgba(BAR.plate, 0));
  g.fillStyle = grad;
  g.fillRect(x, fadeTop, w, f);
  g.restore();
}

/** One piece of type with a dark contour behind it - VISUAL-CONTRACT 3.6
    "1-2px dark outline" on the display tier, and the same construction on the
    other two so every glyph in the HUD sits on a contour of BAR.textOutline. */
function outlinedText(
  g: CanvasRenderingContext2D, text: string, x: number, y: number, outline: number,
): void {
  g.lineJoin = 'round';
  g.lineWidth = outline;
  g.strokeStyle = BAR.textOutline;
  g.strokeText(text, x, y);
  g.fillText(text, x, y);
}

/**
 * The three tiers in one string: the act caption at T.hudLabel, the act
 * numeral at T.hudValue x numericScale, the wave label at T.hudDisplay x
 * displayScale.
 *
 * English composes the act as "ACT I"; Chinese as "第 1 幕" — the noun closes
 * the phrase, so a suffix tier is drawn after the numeral when the active
 * locale carries one. Either way the ladder keeps its small-big-biggest shape.
 */
function tieredText(
  g: CanvasRenderingContext2D, act: number, wave: number, x: number, y: number,
): number {
  g.textAlign = 'left';
  g.textBaseline = 'middle';

  // body tier, dimmed a little so the numeral beside it stays the loudest
  g.font = fontOf(T.hudLabel);
  g.letterSpacing = T.hudLabel.tracking;
  g.globalAlpha = 0.68;
  g.fillStyle = BAR.textBody;
  const cap = t('hud.act');
  g.fillText(cap, x, y);
  let cx = x + g.measureText(cap).width;
  g.globalAlpha = 1;

  // numeric tier - the loudest static thing in the chrome. Roman for the
  // Latin script, plain digits where the phrase is built around a number.
  g.font = fontOf(T.hudValue, CHROME.numericScale);
  const num = getLocale() === 'zh' ? String(act) : roman(act);
  outlinedText(g, num, cx, y + 1, 2);
  cx += g.measureText(num).width;

  const suffix = t('hud.actSuffix');
  if (suffix) {
    g.font = fontOf(T.hudLabel);
    g.letterSpacing = T.hudLabel.tracking;
    g.globalAlpha = 0.68;
    g.fillStyle = BAR.textBody;
    g.fillText(suffix, cx + 5, y);
    cx += 5 + g.measureText(suffix).width;
    g.globalAlpha = 1;
    g.letterSpacing = '0px';
  }

  // display tier, gold, from the same ladder
  const dx = cx + 9;
  g.font = fontOf(T.hudDisplay, CHROME.displayScale);
  g.letterSpacing = T.hudDisplay.tracking;
  g.fillStyle = BAR.textGold;
  const label = t('hud.wave', { n: wave });
  outlinedText(g, label, dx, y + 1, 2);
  g.letterSpacing = '0px';
  return dx + g.measureText(label).width;
}
/** A 45-degree chamfered rectangle. StS2's chrome is "chamfer + neon", never
    "rounded + shadow"; a corner radius reads as a web card. */
function chamferPath(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number,
): void {
  g.beginPath();
  g.moveTo(x + c, y);
  g.lineTo(x + w - c, y);
  g.lineTo(x + w, y + c);
  g.lineTo(x + w, y + h - c);
  g.lineTo(x + w - c, y + h);
  g.lineTo(x + c, y + h);
  g.lineTo(x, y + h - c);
  g.lineTo(x, y + c);
  g.closePath();
}

/** Flat-top hexagon: vertices at 0/60/120/180/240/300 degrees. The energy
    badge and the gold coin icon are the same solid, which is why a badge and
    a resource read as the same family of object. */
function hexPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = cx + Math.cos(a) * r;
    const py = cy - Math.sin(a) * r;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
}

/**
 * A BAR.plate slab: fill, a 1px plateEdge contour, and a 1px light top edge.
 *
 * The light edge is what makes a plate read as an inset slot. Without it the
 * same rectangle reads as a stripe painted on the bar — which is exactly what
 * the old chrome was.
 */
function plate(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha = 0.92,
): void {
  g.save();
  chamferPath(g, x, y, w, h, GEO.plateChamfer);
  g.globalAlpha = alpha;
  g.fillStyle = BAR.plate;
  g.fill();
  g.globalAlpha = 1;
  g.lineWidth = 1;
  g.strokeStyle = BAR.plateEdge;
  g.stroke();
  g.fillStyle = shade(BAR.plateEdge, 1.6);
  g.fillRect(x + GEO.plateChamfer, y + 1, w - GEO.plateChamfer * 2, 1);
  g.restore();
}

/* ------------------------------------------------------------------ *
 * Icons
 * ------------------------------------------------------------------ */

export type IconKind = 'lives' | 'gold' | 'deck' | 'block';

const ICON_FILL: Record<IconKind, string> = {
  lives: C.life,
  gold: C.gold,
  /** The card back has to read as an object on a #1a1a24 plate, and
      BAR.uiPanelIn (#2a3a4a) is barely above the plate at 20px. Ivory is the
      one fill that stays a card at icon size. */
  deck: BAR.textBody,
  block: C.frost,
};

/** The silhouette for one icon kind, in a 20x20 box. */
function iconPath(g: CanvasRenderingContext2D, kind: IconKind): void {
  g.beginPath();
  switch (kind) {
    case 'lives':
      // Faceted heart: two straight lobes into a point. Curves at 20px cost
      // sub-pixel fidelity and read as a blob under the grade.
      g.moveTo(10, 17);
      g.lineTo(2.5, 9.5);
      g.lineTo(2.5, 5.5);
      g.lineTo(5, 3.5);
      g.lineTo(7.5, 3.5);
      g.lineTo(10, 6.5);
      g.lineTo(12.5, 3.5);
      g.lineTo(15, 3.5);
      g.lineTo(17.5, 5.5);
      g.lineTo(17.5, 9.5);
      g.closePath();
      break;
    case 'gold':
      hexPath(g, 10, 10, 8.5);
      break;
    case 'deck':
      chamferPath(g, 3, 1.5, 14, 17, 3);
      break;
    case 'block':
      g.moveTo(10, 1.5);
      g.lineTo(17.5, 4.5);
      g.lineTo(17.5, 9.5);
      g.lineTo(10, 18.5);
      g.lineTo(2.5, 9.5);
      g.lineTo(2.5, 4.5);
      g.closePath();
      break;
  }
}

/**
 * A 20x20 flat silhouette: fill, a 1px BAR.textOutline contour, and a 1px
 * inner highlight along the top.
 *
 * That three-part construction is the audit's, not a style choice: it is what
 * separates a resource from a glyph in a font. The contour is the same
 * near-black StS uses behind every numeral, so an icon and the number next to
 * it sit on the same outline weight.
 */
export function icon(g: CanvasRenderingContext2D, x: number, y: number, kind: IconKind): void {
  const fill = ICON_FILL[kind];
  g.save();
  g.translate(x, y);
  g.lineJoin = 'miter';
  iconPath(g, kind);
  g.fillStyle = fill;
  g.fill();
  // Two tones + one specular: the coin's inner hexagon is the second tone.
  if (kind === 'gold') {
    hexPath(g, 10, 10, 3.6);
    g.fillStyle = C.goldDeep;
    g.fill();
  } else if (kind === 'deck') {
    g.beginPath();
    g.moveTo(10, 6.5);
    g.lineTo(13, 10);
    g.lineTo(10, 13.5);
    g.lineTo(7, 10);
    g.closePath();
    g.fillStyle = C.gold;
    g.fill();
  }
  g.lineWidth = 1;
  g.strokeStyle = BAR.textOutline;
  iconPath(g, kind);
  g.stroke();
  // Top inner highlight, clipped to the silhouette.
  g.save();
  iconPath(g, kind);
  g.clip();
  g.globalAlpha = 0.45;
  g.fillStyle = shade(fill, 1.5);
  g.fillRect(0, 3, 20, 1);
  g.restore();
  g.restore();
}

/* ------------------------------------------------------------------ *
 * Top bar
 * ------------------------------------------------------------------ */

export interface HudSnapshot {
  lives: number;
  maxLives: number;
  gold: number;
  act: number;
  wave: number;
  waveTotal: number;
  deckCount: number;
  discardCount: number;
  block: number;
}

export type HudButtonId =
'pause' | 'x1' | 'x2' | 'x4' | 'settings' | 'lang' | 'endTurn';
export type HudButtonState = 'normal' | 'hover' | 'active' | 'disabled';

/**
 * Bottom edge of the slate, in canvas y. Piecewise-linear through EDGE, so
 * the notches are real 4-5px cuts and the rest of the line wanders by 1px.
 */
function barBottom(y0: number, x: number, w: number): number {
  const t = clamp01(x / w);
  let px = 0, pd = 0;
  for (let i = 0; i < EDGE.length; i++) {
    const e = EDGE[i]!;
    if (t <= e[0]) {
      const span = e[0] - px;
      const k = span > 0 ? (t - px) / span : 0;
      return y0 - (pd + (e[1] - pd) * k);
    }
    px = e[0]; pd = e[1];
  }
  return y0;
}

/** Paint order and hit order. The icon row and the action plate are separate
    lists: the row is a fixed strip, the plate is the wide one and it is
    tested first, because its box overlaps the row's left end. */
export const HUD_BUTTONS: readonly HudButtonId[] = [
  'pause', 'x1', 'x2', 'x4', 'settings', 'lang'];

/** Width of one row button; the lang switch is the only non-square one. */
function btnW(id: HudButtonId): number {
  return id === 'lang' ? GEO.langBtnW : GEO.btn;
}

/** Full width of the icon row, gaps included. */
function rowSpan(): number {
  let span = 0;
  for (const id of HUD_BUTTONS) span += btnW(id);
  return span + (HUD_BUTTONS.length - 1) * GEO.btnGap;
}

/** How far each tier of the ladder is scaled off its token size, so the three
    tiers never collapse onto each other. Tokens carry px; this is the only
    place the chrome decides how far above its tokens it stands. */
const CHROME = {
  /** display: 34px token -> 24.5px. Between the body tier and the numeral. */
  displayScale: 0.72,
  /** numeric: 34px token -> 46px. The loudest static tier on the frame. */
  numericScale: 1.35,
  /** The three big readouts. All three are the numeric tier; none of them may
      shrink to fit, because a numeral that changes size between frames reads
      as a font glitch rather than as a count. */
  chipValue: 1.0,     // chip plates: the token size, 34px
  pileCount: 1.35,    // pile cards: same as the bar numeral, 46px
  orbNumeral: 1.15,   // energy badge: same family, 39px, so it is not identical
} as const;

/**
 * Where the End Turn plate's top edge sits, in band canvas y.
 *
 * One function, because three callers need it and they used to compute it
 * independently. The first version of this had paintBarBand's return value
 * (barH + ruleH + slack + actionOverhang = 91px) disagree with actionBox's own
 * top (barH + ruleH + slack - 2 = 73px), and the canvas is exactly bandH tall:
 * the plate was therefore cropped 30px short, with its bottom shadow and half
 * its corner radius sliced off. Deriving the band height FROM the box is what
 * makes that class of bug impossible.
 *
 * The top is the slate's foot plus the warm rule plus the slack, less 2px: the
 * plate's shoulder rides up over the rule so it reads as part of the bar rather
 * than as a tooltip floating under it.
 */
function actionY(barH: number): number {
  return barH + GEO.ruleH + GEO.bandSlack - 2;
}

/** The band quad's height in screen px: the slate, the warm rule, the slack,
    and the whole End Turn plate. Derived from actionY + actionH so the canvas
    can never crop the one control the brief says must exist. */
function bandHeight(barH: number): number {
  return actionY(barH) + GEO.actionH;
}

/** The icon row's strip, or null if the viewport is too narrow to hold
    it. The row can no longer be centred: End Turn hangs off the right end and
    the chips anchor to the row's left, so the row stays hard right and the
    middle of the bar is left to the type ladder. */
function buttonRow(w: number, barH: number, pad: number) {
  const span = rowSpan();
  if (w < pad + span + pad) return null;
  return { x0: w - pad - span, y: Math.round((barH - GEO.btn) / 2), span };
}

/** Where End Turn sits, in band canvas coordinates. One function so paint,
    layout() and hitTest can never disagree about it. */
function actionBox(w: number, barH: number) {
  return {
    x: w - GEO.actionPad - GEO.actionW,
    y: actionY(barH),
    w: GEO.actionW,
    h: GEO.actionH,
  };
}

/** How wide a string is in a given font, without disturbing the font the
    caller has already set. The chip tier has to choose between two sizes and
    that choice cannot be made by setting the font first. */
function measureWidth(g: CanvasRenderingContext2D, text: string, font: string): number {
  const keep = g.font;
  g.font = font;
  const wpx = g.measureText(text).width;
  g.font = keep;
  return wpx;
}

/**
 * The top band: slate, hand-cut lower edge, warm rule, the type ladder, the
 * readouts, and the End Turn plate hanging under the rule.
 *
 * Full-bleed on purpose. StS2's band runs edge to edge (sts2-0); the
 * inset the audit asks for is the content's, and that is `pad`.
 */
function paintBarBand(
  g: CanvasRenderingContext2D, s: HudSnapshot, w: number, h: number,
  gold: number, livesScale: number, buttons: Readonly<Record<HudButtonId, HudButtonState>>,
): number {
  const barH = Math.round(h * L.hudBarRatio);
  const pad = Math.round(h * L.hudPadRatio);
  // The band canvas carries the End Turn plate as well as the slate, so its
  // height has to cover the plate's overhang below the warm rule.
  const bandH = bandHeight(barH);
  g.clearRect(0, 0, w, bandH);

  /* --- slate with a hand-cut lower edge --- */
  // 96 samples across 1600px is 16.7px per step, and the narrowest notch is
  // ~90px wide, so no cut is ever sampled coarsely enough to look stepped.
  const N = 96;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(w, 0);
  for (let i = N; i >= 0; i--) {
    const x = (w * i) / N;
    g.lineTo(x, barBottom(barH, x, w));
  }
  g.closePath();
  g.fillStyle = BAR.hudBar;
  g.fill();

  // 2px top highlight / 1px bottom shadow. The pair is what gives the band a
  // thickness; one edge alone reads as a flat rectangle.
  g.fillStyle = BAR.hudBarEdgeHi;
  g.fillRect(0, 0, w, 2);
  g.beginPath();
  for (let i = 0; i <= N; i++) {
    const x = (w * i) / N;
    const y = barBottom(barH, x, w) - 0.5;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.strokeStyle = BAR.hudBarEdgeLo;
  g.lineWidth = 1;
  g.stroke();

  // The warm rule, riding the notched edge. It is what makes the notches
  // legible: a 2px flat edge would have nowhere to show.
  g.beginPath();
  for (let i = 0; i <= N; i++) {
    const x = (w * i) / N;
    const y = barBottom(barH, x, w) + GEO.ruleH / 2;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.strokeStyle = BAR.hudRule;
  g.lineWidth = GEO.ruleH;
  g.stroke();

  /* --- left: the three type tiers, one string --- */
  tieredText(g, s.act, s.wave, pad, barH * 0.66);

  /* --- right: controls, then resources --- */
  const row = buttonRow(w, barH, pad);
  let chipsRight = w - pad;
  if (row) {
    let bx = row.x0;
    for (const id of HUD_BUTTONS) {
      paintButton(g, bx, row.y, id, buttons[id]);
      bx += btnW(id) + GEO.btnGap;
    }
    chipsRight = row.x0 - GEO.btnGapX;
  }

  // Chips are anchored to their own right edge, walking left, so the block
  // plate appearing or vanishing never shifts lives/gold/deck.
  const chipY = Math.round((barH - L.chipH) / 2);
  let right = chipsRight;
  const chips: { kind: IconKind; value: string; alarm: boolean }[] = [
    { kind: 'deck', value: String(s.deckCount), alarm: false },
    { kind: 'gold', value: String(Math.round(gold)), alarm: false },
    { kind: 'lives', value: String(s.lives), alarm: s.lives <= Math.max(1, Math.round(s.maxLives * 0.25)) },
  ];
  if (s.block > 0) chips.push({ kind: 'block', value: String(s.block), alarm: false });

  const dividerX: number[] = [];
  for (const chip of chips) {
    const x = right - L.chipW;
    paintChip(g, x, chipY, chip.kind, chip.value, chip.alarm, chip.kind === 'lives' ? livesScale : 1);
    dividerX.push(x - L.chipGap / 2);
    right = x - L.chipGap;
  }
  // 1px separators in the gaps, so a row of plates reads as a row and not as
  // one long panel with marks on it.
  g.fillStyle = C.divider;
  for (const dx of dividerX) {
    if (dx > pad) g.fillRect(Math.round(dx), Math.round(chipY + (L.chipH - GEO.chipDividerH) / 2), 1, GEO.chipDividerH);
  }

  /* --- End Turn, hanging off the right end under the rule --- */
  const ab = actionBox(w, barH);
  paintAction(g, ab.x, ab.y, buttons.endTurn);

  return bandH;
}

/**
 * End Turn. The one button the brief says must exist.
 *
 * VISUAL-CONTRACT 3.5 gives this shape exactly: a 12px radius, a #3e4d5c body,
 * a 2px #5a6b7c top highlight and a 1px bottom shadow. All four, on the same
 * object, which is the difference between a plate with a bevel and a web button
 * with a drop shadow. The label is the numeric tier scaled to 0.62 (21px) so
 * the action does not compete with the 46px act numeral above it.
 */
function paintAction(
  g: CanvasRenderingContext2D, x: number, y: number, state: HudButtonState,
): void {
  const W = GEO.actionW, H = GEO.actionH, r = GEO.btnRadius;
  const body = state === 'hover' ? BAR.panelSlateHi : BAR.panelSlate;
  const dim = state === 'disabled' || state === 'active';

  roundPath(g, x, y, W, H, r);
  g.fillStyle = body;
  g.fill();

  g.save();
  roundPath(g, x, y, W, H, r);
  g.clip();
  // 2px top highlight, clipped to the rounded top so it follows the curve.
  g.fillStyle = state === 'hover' ? shade(BAR.hudBarEdgeHi, 1.15) : BAR.hudBarEdgeHi;
  g.fillRect(x + 1, y + 1, W - 2, GEO.btnTopHi);
  // 1px bottom shadow, inset by the radius so it does not square off the
  // bottom corners.
  g.fillStyle = BAR.textOutline;
  g.fillRect(x + r - 1, y + H - GEO.btnBotSh, W - (r - 1) * 2, GEO.btnBotSh);
  g.restore();

  // A contour in the body hue at V15-25, per the bar audit's rule for
  // every object: BAR.plateEdge on the slate, and here the deeper slate.
  roundPath(g, x + 0.5, y + 0.5, W - 1, H - 1, r);
  g.lineWidth = 1;
  g.strokeStyle = BAR.hudBarEdgeLo;
  g.stroke();

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = fontOf(T.hudValue, 0.62);
  g.letterSpacing = T.hudLabel.tracking;
  const label = state === 'active' ? t('hud.waiting') : t('hud.endTurn');
  g.letterSpacing = '0px';
  if (dim) {
    g.globalAlpha = 0.45;
    outlinedText(g, label, x + W / 2, y + H / 2 + 1, 2);
    g.globalAlpha = 1;
  } else {
    outlinedText(g, label, x + W / 2, y + H / 2 + 1, 2);
  }
}

/** ACT numerals. Kept as a function so the day the run carries an act, only
    this call site changes. */
function roman(n: number): string {
  return ['I', 'II', 'III', 'IV'][n - 1] ?? String(n);
}

/**
 * One resource readout: BAR.plate, icon, numeral.
 *
 * No text label. The reference bar labels nothing — a heart and a coin are the
 * words — and at L.chipH (40px) a T.hudLabel caption plus a T.hudValue numeral
 * do not fit. The icons carry the meaning.
 */
function paintChip(
  g: CanvasRenderingContext2D, x: number, y: number,
  kind: IconKind, value: string, alarm: boolean, pulse: number,
): void {
  // The pulse scales the whole plate, not the type: a numeral that changes
  // size inside a fixed slab reads as a font glitch, an object that pops reads
  // as an event. Peak is 1.25 (M.damagePop), so it briefly overlaps its own
  // divider and nothing else.
  g.save();
  if (pulse !== 1) {
    const cx = x + L.chipW / 2, cy = y + L.chipH / 2;
    g.translate(cx, cy);
    g.scale(pulse, pulse);
    g.translate(-cx, -cy);
  }
  plate(g, x, y, L.chipW, L.chipH);
  icon(g, x + GEO.chipPad, y + (L.chipH - GEO.icon) / 2, kind);

  // The value gets whatever room the icon left, and it carries the numeric
  // tier at a fixed size so a chip cannot change weight between frames.
  // hudValue (34px token) is the tier the audit asks for; hudChip (22px) is
  // the token's own chip tier and takes over when a four-digit gold
  // count would otherwise run under the icon.
  const room = L.chipW - GEO.chipPad * 2 - GEO.icon - 6;
  const tier = measureWidth(g, value, fontOf(T.hudValue, CHROME.chipValue)) <= room
    ? fontOf(T.hudValue, CHROME.chipValue) : fontOf(T.hudChip);

  g.font = tier;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  const tx = x + L.chipW - GEO.chipPad;
  const ty = y + L.chipH / 2 + 1;
  g.fillStyle = alarm ? C.textAlert : BAR.textBody;
  outlinedText(g, value, tx, ty, 2);
  g.restore();
}

/**
 * One control button, four states.
 *
 * `active` is "this is the current mode" (paused, or the selected speed) and
 * is drawn with the neon inset StS uses for a selected chip — a fill change
 * alone is not enough to survive a slate background.
 */
function paintButton(
  g: CanvasRenderingContext2D, x: number, y: number, id: HudButtonId, state: HudButtonState,
): void {
  const S = GEO.btn, c = GEO.btnChamfer;
  // The body is a BAR.plate inset, not BAR.panelSlate: on a #3c4a5e band a
  // #3e4d5c button is a 2-point value difference, which measured as a faint
  // outline with a glyph floating in it.
  const body = state === 'hover' || state === 'active' ? BAR.panelSlateHi : BAR.plate;
  const fill = state === 'disabled' ? shade(BAR.plate, 0.6) : body;

  chamferPath(g, x, y, S, S, c);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = state === 'active' ? 2 : 1;
  g.strokeStyle =
    state === 'active' ? BAR.neon
      : state === 'disabled' ? shade(BAR.plateEdge, 0.6)
        : state === 'hover' ? BAR.hudBarEdgeHi
          : BAR.plateEdge;
  g.stroke();
  if (state !== 'disabled') {
    g.fillStyle = shade(fill, 1.3);
    g.fillRect(x + c, y + 1, S - c * 2, 1);
  }

  g.fillStyle = state === 'disabled' ? shade(BAR.textBody, 0.4) : BAR.textBody;
  if (id === 'pause') {
    g.fillRect(x + 10, y + 9, 3, 10);
    g.fillRect(x + 15, y + 9, 3, 10);
  } else if (id === 'settings') {
    // Sliders, not a gear: a gear at 28px is a smudge. Three rows on a 5px
    // pitch, because at 4px the knobs merge into one blob.
    const rows: readonly (readonly [number, number])[] = [[9, 11], [14, 18], [19, 14]];
    for (const [dy, kx] of rows) {
      g.fillRect(x + 7, y + dy, 14, 2);
      g.fillRect(x + kx - 2, y + dy - 1, 4, 4);
    }
  } else if (id === 'lang') {
    // Both language names, always in the same slots — the highlight moves,
    // so the control reads the same way in either locale. Language names are
    // self-identifying and are never translated. The active side gets the
    // bright fill plus a neon underline, the inactive side dims.
    g.font = fontOf(T.hudLabel);
    g.letterSpacing = '0px';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cur = getLocale();
    const opts: readonly (readonly [string, number])[] = [['中', 12], ['EN', 31]];
    for (const [name, lx] of opts) {
      const active = (name === '中') === (cur === 'zh');
      g.fillStyle = active ? BAR.textBody : shade(BAR.textBody, 0.4);
      g.fillText(name, x + lx, y + S / 2 + 1);
      if (active) {
        g.fillStyle = BAR.neon;
        g.fillRect(x + lx - 7, y + S - 7, 14, 2);
      }
    }
  } else {
    g.font = fontOf(T.hudLabel);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(id === 'x1' ? '×1' : id === 'x2' ? '×2' : '×4', x + S / 2, y + S / 2 + 1);
  }
}

/* ------------------------------------------------------------------ *
 * Card piles
 * ------------------------------------------------------------------ */

export type PileKind = 'draw' | 'discard';

/**
 * The canvas a pile is painted into. Both piles share a y (L.pileY is the
 * distance from the bottom edge), so the box is the pile plus the scrim margin
 * plus the label band.
 */
export function pileBox(): { boxW: number; boxH: number } {
  return {
    boxW: L.pileW + GEO.scrimPad * 2,
    boxH: L.pileH + GEO.scrimPad * 2 + GEO.labelBand,
  };
}

/**
 * One pile: a scrim, two ghost cards for the stack read, and the card back.
 *
 * The scrim is load-bearing. Without it the deck sits directly on the terrain,
 * which is what the audit found — a white card floating on grass with no
 * relationship to anything. Measured on the final capture, BAR.plate at 0.55
 * puts the field under the pile at #2e3c48 (V28) against #8a8f7a (V56) beside
 * it, so the pile has ground of its own without a black box being drawn.
 */
export function paintPile(
  g: CanvasRenderingContext2D, w: number, boxH: number,
  count: number, label: string, kind: PileKind,
): void {
  g.clearRect(0, 0, w, boxH);

  // Scrim: the shadow the pile sits in, not a box drawn behind it.
  softPlate(g, 0, 0, w, boxH, GEO.scrimAlpha);

  const cx = w / 2;
  const cy = GEO.scrimPad + L.pileH / 2;
  const chamfer = GEO.pileChamfer;

  // Stack: two cards behind, offset up-right, so the count sits on a pile.
  // Their own neon ring is thin and dim — the sliver that shows past the front
  // card is what says "stack", and it has to stay in the chrome's language.
  for (let i = 2; i >= 1; i--) {
    g.save();
    g.translate(cx + i * 4, cy - i * 4);
    chamferPath(g, -L.pileW / 2, -L.pileH / 2, L.pileW, L.pileH, chamfer);
    g.fillStyle = shade(BAR.uiPanelIn, i === 2 ? 0.6 : 0.78);
    g.fill();
    g.globalAlpha = 0.5;
    g.lineWidth = 1;
    g.strokeStyle = BAR.neon;
    g.stroke();
    g.globalAlpha = 1;
    g.restore();
  }

  // Card back. Inner panel + a 3px neon cut ring.
  chamferPath(g, cx - L.pileW / 2, cy - L.pileH / 2, L.pileW, L.pileH, chamfer);
  g.fillStyle = BAR.uiPanelIn;
  g.fill();
  g.globalAlpha = 0.9;
  g.lineWidth = 3;
  g.strokeStyle = BAR.neon;
  g.stroke();
  g.globalAlpha = 1;
  g.lineWidth = 1;
  g.strokeStyle = BAR.textOutline;
  g.stroke();

  // Centred gold emblem: the draw and discard backs are the same object with
  // the same mark, which is what lets the label below say which is which.
  g.save();
  g.translate(cx, cy - 26);
  g.rotate(Math.PI / 4);
  g.fillStyle = kind === 'draw' ? C.gold : C.goldDeep;
  g.fillRect(-9, -9, 18, 18);
  g.lineWidth = 1;
  g.strokeStyle = BAR.textOutline;
  g.strokeRect(-9, -9, 18, 18);
  g.restore();

  // Count. The numeric tier at its own scale (46px) on a 96x135 back, so the
  // piles carry the loudest numeral in the frame the same way the orb does.
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = fontOf(T.hudValue, CHROME.pileCount);
  g.fillStyle = BAR.textBody;
  outlinedText(g, String(count), cx, cy + 14, 3);

  // Label, below the card, outside the scrim: the body tier, warm white.
  g.font = fontOf(T.hudLabel);
  g.letterSpacing = T.hudLabel.tracking;
  const ly = cy + L.pileH / 2 + 18;
  g.fillStyle = BAR.textBody;
  outlinedText(g, label, cx, ly, 3);
  g.letterSpacing = '0px';
}

/* ------------------------------------------------------------------ *
 * Energy badge
 * ------------------------------------------------------------------ */

export interface OrbFrame {
  /** Numeral shown: the tween's value, not the simulation's. */
  value: number;
  max: number;
  /** Per pip: 0..1 how lit, and 0..1 how far through its own pop. */
  pips: { lit: number; pop: number }[];
}

/**
 * The energy badge: a flat-top hexagon, BAR.uiBadge, 1px BAR.neon contour,
 * the numeral in C.energyNumeral over a dark outline, and the pip track along
 * the flat bottom edge.
 *
 * Hexagon, not a circle. The reference's badge is faceted, and a faceted
 * silhouette is the single cheapest way to stop a HUD reading as a web
 * widget. The canvas is exactly the hexagon's bounding box, so the mesh scale
 * is the badge's diameter — the previous build multiplied by 1/172 (a texture
 * size that had nothing to do with screen units) and drew a 0.674px badge.
 */
export function paintEnergyOrb(f: OrbFrame): HTMLCanvasElement {
  const R = GEO.orbR;
  const cv = document.createElement('canvas');
  cv.width = 2 * R * SS;
  cv.height = 2 * R * SS;
  const g = cv.getContext('2d')!;
  g.scale(SS, SS);
  g.translate(R, R);   // origin at the badge centre, in screen px

  hexPath(g, 0, 0, R);
  g.fillStyle = BAR.uiBadge;
  g.fill();
  // Second tone: a gradient into the lower half, clipped to the badge. A flat
  // band across the middle read as a seam rather than as shading.
  g.save();
  hexPath(g, 0, 0, R);
  g.clip();
  const drop = g.createLinearGradient(0, -R * 0.2, 0, R);
  drop.addColorStop(0, rgba(shade(BAR.uiBadge, 0.6), 0));
  drop.addColorStop(1, rgba(shade(BAR.uiBadge, 0.6), 0.8));
  g.fillStyle = drop;
  g.fillRect(-R, -R, R * 2, R * 2);
  // One specular, along the top edge.
  g.globalAlpha = 0.5;
  g.fillStyle = shade(BAR.uiBadge, 1.7);
  g.fillRect(-R * 0.5, -R * 0.87, R, 2);
  g.restore();

  // Pips, inside the flat bottom edge: 6px squares on their corner.
  const n = Math.max(1, f.max);
  const pitch = GEO.pip + GEO.pipGap;
  const x0 = -((n - 1) * pitch) / 2;
  const py = R - GEO.pipY;
  for (let i = 0; i < n; i++) {
    const p = f.pips[i] ?? { lit: i < f.value ? 1 : 0, pop: 0 };
    const s = GEO.pip / 2 + p.pop * 1.6;
    g.save();
    g.translate(x0 + i * pitch, py);
    g.rotate(Math.PI / 4);
    g.fillStyle = shade(BAR.uiBadge, 0.55);
    g.fillRect(-s, -s, s * 2, s * 2);
    if (p.lit > 0) {
      g.globalAlpha = 0.35 + 0.65 * p.lit;
      g.fillStyle = C.energyGlow;
      g.fillRect(-s, -s, s * 2, s * 2);
      g.globalAlpha = 1;
    }
    g.lineWidth = 1;
    g.strokeStyle = BAR.textOutline;
    g.strokeRect(-s, -s, s * 2, s * 2);
    g.restore();
  }

  // Numeral. Pure green with a dark outline, exactly as measured: it looks
  // wrong if you "fix" it, and it is the loudest element on the card.
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = fontOf(T.hudValue, CHROME.orbNumeral);
  g.fillStyle = C.energyNumeral;
  outlinedText(g, String(f.value), 0, -8, 4);

  hexPath(g, 0, 0, R);
  g.lineWidth = 1;
  g.strokeStyle = BAR.neon;
  g.stroke();

  return cv;
}

/* ------------------------------------------------------------------ *
 * One-canvas entry point
 * ------------------------------------------------------------------ */

/**
 * The whole chrome in one full-viewport canvas.
 *
 * The Hud itself does not use this — it paints the band and each pile into
 * their own small canvases so an animation does not re-upload 23MB — but this
 * is the honest way to eyeball or diff the whole chrome at once, and it is
 * the path any offline tool should call.
 */
export function paintHud(s: HudSnapshot, w: number, h: number, gold = s.gold, livesScale = 1): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w * SS;
  cv.height = h * SS;
  const g = cv.getContext('2d')!;
  g.scale(SS, SS);
  paintBarBand(g, s, w, h, gold, livesScale, emptyButtons());
  const box = pileBox();

  for (const side of ['discard', 'draw'] as const) {
    const pc = document.createElement('canvas');
    pc.width = box.boxW * SS;
    pc.height = box.boxH * SS;
    const pg = pc.getContext('2d')!;
    pg.scale(SS, SS);
    paintPile(pg, box.boxW, box.boxH, side === 'draw' ? s.deckCount : s.discardCount,
      t(side === 'draw' ? 'hud.draw' : 'hud.discard'), side);
    const cx = side === 'discard' ? L.pileX : w - L.pileX;
    g.drawImage(pc, cx - box.boxW / 2, h - L.pileY - L.pileH / 2 - GEO.scrimPad);
  }
  return cv;
}

function emptyButtons(): Record<HudButtonId, HudButtonState> {
  return {
    pause: 'normal', x1: 'normal', x2: 'normal', x4: 'normal',
    settings: 'normal', lang: 'normal', endTurn: 'normal',
  };
}

/* ------------------------------------------------------------------ *
 * HUD object
 * ------------------------------------------------------------------ */

/**
 * The HUD as three quads: the band at the top of the viewport, one quad per
 * pile (children of the band, so `overlayScene.add(hud.barMesh)` keeps
 * working), and the energy badge.
 */
export class Hud {
  readonly group = new THREE.Group();
  readonly barMesh: THREE.Mesh;
  readonly orbMesh: THREE.Mesh;

  private readonly barCanvas: HTMLCanvasElement;
  private readonly barTex: THREE.CanvasTexture;
  private readonly orbCanvas: HTMLCanvasElement;
  private readonly orbTex: THREE.CanvasTexture;
  private readonly piles: {
    kind: PileKind;
    canvas: HTMLCanvasElement;
    tex: THREE.CanvasTexture;
    mesh: THREE.Mesh;
  }[] = [];

  private w = 0;
  private h = 0;
  private bandH = 0;

  /* --- animation state --- */
  private goldFrom = 0;
  private goldTarget = 0;
  private goldShown = 0;
  private goldT = 1;
  private livesT = 1;
  private livesScale = 1;
  private energyFrom = 0;
  private energyTarget = 0;
  private energyMax = 1;
  private energyShown = 0;
  private energyT = Infinity;
  private energySpending = true;

  /* --- bookkeeping --- */
  private lastKey = '';
  private dirty = true;
  private snap: HudSnapshot;
  private buttons: Record<HudButtonId, HudButtonState> = emptyButtons();
  private paintedGold = -1;
  private paintedLives = -1;
  private paintedEnergy = -1;
  private paintedDeck = -1;
  private paintedDiscard = -1;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.snap = {
      lives: 0, maxLives: 0, gold: 0, act: 1, wave: 0, waveTotal: 1,
      deckCount: 0, discardCount: 0, block: 0,
    };

    this.barCanvas = document.createElement('canvas');
    this.barTex = new THREE.CanvasTexture(this.barCanvas);
    this.barTex.colorSpace = THREE.SRGBColorSpace;
    this.barMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: this.barTex, transparent: true, depthTest: false, depthWrite: false,
      }),
    );
    this.barMesh.renderOrder = 50;

    this.orbCanvas = document.createElement('canvas');
    this.orbTex = new THREE.CanvasTexture(this.orbCanvas);
    this.orbTex.colorSpace = THREE.SRGBColorSpace;
    this.orbMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: this.orbTex, transparent: true, depthTest: false, depthWrite: false,
      }),
    );
    this.orbMesh.renderOrder = 51;
    this.orbMesh.scale.setScalar(GEO.orbR * 2);

    for (const kind of ['discard', 'draw'] as const) {
      const canvas = document.createElement('canvas');
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
          map: tex, transparent: true, depthTest: false, depthWrite: false,
        }),
      );
      mesh.renderOrder = 49;
      this.barMesh.add(mesh);
      this.piles.push({ kind, canvas, tex, mesh });
    }

    this.layout();
  }

  /** Size the canvases, the quads and the badge. Called from the ctor and
      resize(); everything positional lives here so a resize cannot leave a
      stale rect behind. */
  private layout(): void {
    const w = this.w, h = this.h;
    const barH = Math.round(h * L.hudBarRatio);
    this.bandH = bandHeight(barH);

    this.barCanvas.width = Math.max(1, Math.round(w * SS));
    this.barCanvas.height = Math.max(1, Math.round(this.bandH * SS));
    this.barMesh.geometry.dispose();
    this.barMesh.geometry = new THREE.PlaneGeometry(w, this.bandH);
    this.barMesh.position.set(0, h / 2 - this.bandH / 2, 1);

    const box = pileBox();
    for (let i = 0; i < this.piles.length; i++) {
      const p = this.piles[i]!;
      p.canvas.width = Math.max(1, Math.round(box.boxW * SS));
      p.canvas.height = Math.max(1, Math.round(box.boxH * SS));
      p.mesh.geometry.dispose();
      p.mesh.geometry = new THREE.PlaneGeometry(box.boxW, box.boxH);
      const cx = p.kind === 'discard' ? L.pileX : w - L.pileX;
      const cy = h - L.pileY - L.pileH / 2 - GEO.scrimPad + box.boxH / 2;
      // Local to the band quad, which is what the piles ride on. x is already
      // viewport-centred; y is measured down from the band's own centre.
      p.mesh.position.set(cx - w / 2, this.bandH / 2 - cy, 0);
    }

    this.orbCanvas.width = 2 * GEO.orbR * SS;
    this.orbCanvas.height = 2 * GEO.orbR * SS;
    // Clear of the discard pile: pile half-width + gutter + badge radius.
    const orbX = L.pileX + L.pileW / 2 + GEO.orbGutter + GEO.orbR;
    this.orbMesh.position.set(orbX - w / 2, h / 2 - (h - L.pileY), 1);
    this.dirty = true;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.lastKey = '';
    this.paintedGold = -1;
    this.paintedLives = -1;
    this.paintedEnergy = -1;
    this.paintedDeck = -1;
    this.paintedDiscard = -1;
    this.layout();
  }

  /**
   * Per frame. `dt` drives the value animations; it defaults to one frame at
   * 60Hz so a caller that has not been wired to the frame loop yet still gets
   * a correct HUD rather than a stalled one.
   */
  update(state: RunState, wave: number, waveTotal: number, dt = 1 / 60): void {
    const snap: HudSnapshot = {
      lives: state.lives, maxLives: state.maxLives,
      gold: state.gold,
      act: state.act,
      wave, waveTotal,
      deckCount: state.drawPile.length,
      discardCount: state.discardPile.length,
      block: state.block ?? 0,
    };
    const key = JSON.stringify(snap);
    const changed = key !== this.lastKey;
    const first = this.paintedGold < 0;
    if (changed) {
      this.lastKey = key;
      this.retarget(snap, first);
      this.snap = snap;
    }

    this.step(dt, state.energy, state.maxEnergy);

    const needBar =
      changed || this.dirty ||
      Math.round(this.goldShown) !== this.paintedGold ||
      this.livesScale !== this.paintedLives;
    const needOrb = this.energyT !== Infinity || this.energyShown !== this.paintedEnergy;
    const needPiles = snap.deckCount !== this.paintedDeck || snap.discardCount !== this.paintedDiscard;
    if (!needBar && !needOrb && !needPiles) return;

    if (needBar) {
      const g = this.barCanvas.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.scale(SS, SS);
      paintBarBand(g, this.snap, this.w, this.h, this.goldShown, this.livesScale, this.buttons);
      this.barTex.needsUpdate = true;
      this.paintedGold = Math.round(this.goldShown);
      this.paintedLives = this.livesScale;
    }
    if (needOrb) {
      const frame: OrbFrame = {
        value: this.energyShown,
        max: this.energyMax,
        pips: [],
      };
      for (let i = 0; i < this.energyMax; i++) frame.pips.push(this.pip(i));
      const frameCv = paintEnergyOrb(frame);
      const og = this.orbCanvas.getContext('2d')!;
      og.setTransform(1, 0, 0, 1, 0, 0);
      og.clearRect(0, 0, this.orbCanvas.width, this.orbCanvas.height);
      og.drawImage(frameCv, 0, 0);
      this.orbTex.needsUpdate = true;
      this.paintedEnergy = this.energyShown;
    }
    if (needPiles) {
      const box = pileBox();
      for (const p of this.piles) {
        const g = p.canvas.getContext('2d')!;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.scale(SS, SS);
        paintPile(g, box.boxW, box.boxH,
          p.kind === 'draw' ? this.snap.deckCount : this.snap.discardCount,
          t(p.kind === 'draw' ? 'hud.draw' : 'hud.discard'), p.kind);
        p.tex.needsUpdate = true;
      }
      this.paintedDeck = this.snap.deckCount;
      this.paintedDiscard = this.snap.discardCount;
    }
    this.dirty = false;
  }

  /** Start the tweens a snapshot change implies. The first frame is not a
      change: a run that boots into a gold count-up and a health pulse reads
      as a bug, not as feedback. */
  private retarget(s: HudSnapshot, first: boolean): void {
    if (s.gold !== this.goldTarget) {
      this.goldFrom = first ? s.gold : this.goldShown;
      this.goldTarget = s.gold;
      this.goldT = first ? 1 : 0;
    }
    if (!first && (s.lives !== this.snap.lives || s.maxLives !== this.snap.maxLives)) this.livesT = 0;
  }

  /** Advance the tweens and recompute the displayed values. */
  private step(dt: number, energy: number, maxEnergy: number): void {
    // Gold counts up over M.goldCount rather than snapping: the numeral's
    // jump is the only feedback a bounty has.
    if (this.goldT < 1) {
      this.goldT = Math.min(1, this.goldT + dt / M.goldCount);
      this.goldShown = this.goldFrom + (this.goldTarget - this.goldFrom) * outCubic(this.goldT);
    } else {
      this.goldShown = this.goldTarget;
    }

    // Lives: 0 -> 1.25 over the first 90ms of M.damagePop, settle back to 1.
    if (this.livesT < 1) this.livesT = Math.min(1, this.livesT + dt / M.damagePop);
    this.livesScale = livesCurve(this.livesT);

    // Energy: one pip per M.energyStagger, each opening over M.energySpend or
    // closing over M.energyRefill. The stagger is the whole point of the
    // curve — a simultaneous change reads as a glitch.
    this.energyMax = Math.max(1, Math.round(maxEnergy));
    if (energy !== this.energyTarget) {
      this.energyFrom = this.energyShown;
      this.energySpending = energy < this.energyTarget;
      this.energyTarget = energy;
      this.energyT = 0;
    }
    if (this.energyT !== Infinity) {
      const n = Math.abs(this.energyTarget - this.energyFrom);
      const dur = n * M.energyStagger + (this.energySpending ? M.energySpend : M.energyRefill);
      this.energyT += dt;
      if (this.energyT >= dur) {
        this.energyT = Infinity;
        this.energyFrom = this.energyTarget;
      }
    }
    let lit = 0;
    for (let i = 0; i < this.energyMax; i++) lit += this.pip(i).lit;
    this.energyShown = Math.round(lit);
  }

  /** How lit one pip is, and how far through its own pop. */
  private pip(i: number): { lit: number; pop: number } {
    const from = this.energyFrom, to = this.energyTarget;
    const base = i < from ? 1 : 0;
    const want = i < to ? 1 : 0;
    if (base === want || this.energyT === Infinity) return { lit: want, pop: 0 };
    // Order: a refill lights from the lowest empty pip up, a spend empties
    // from the top down, so the change always reads as a wave.
    const k = this.energySpending ? from - 1 - i : i - from;
    const dur = this.energySpending ? M.energySpend : M.energyRefill;
    const t = clamp01((this.energyT - Math.max(0, k) * M.energyStagger) / dur);
    return { lit: base + (want - base) * t, pop: Math.sin(Math.PI * t) };
  }

  /** Index of the button under an overlay-space point, or null.
      Same space as Hand.hitTest: origin at the viewport centre, +y up. */
  hitTest(x: number, y: number): HudButtonId | null {
    const cx = x + this.w / 2;
    const cy = this.h / 2 - y;
    const pad = Math.round(this.h * L.hudPadRatio);
    const barH = Math.round(this.h * L.hudBarRatio);

    // End Turn first: its box overlaps the icon row's left end, and
    // whichever box is tested first wins.
    const ab = actionBox(this.w, barH);
    if (cx >= ab.x && cx <= ab.x + ab.w && cy >= ab.y && cy <= ab.y + ab.h) {
      return this.buttons.endTurn === 'disabled' ? null : 'endTurn';
    }

    const row = buttonRow(this.w, barH, pad);
    if (!row || cy < row.y || cy > row.y + GEO.btn) return null;
    let bx = row.x0;
    for (const id of HUD_BUTTONS) {
      if (cx >= bx && cx <= bx + btnW(id)) {
        return this.buttons[id] === 'disabled' ? null : id;
      }
      bx += btnW(id) + GEO.btnGap;
    }
    return null;
  }

  setButtonState(id: HudButtonId, state: HudButtonState): void {
    if (this.buttons[id] === state) return;
    this.buttons[id] = state;
    this.dirty = true;
  }

  /**
   * Force every baked-text surface to repaint on the next update().
   *
   * The band captions, the End Turn label, the pile labels and the lang
   * switch itself are all painted into canvases, so they cannot follow a
   * locale switch on their own: resetting the painted-value bookkeeping is
   * what makes the next frame redraw them in the new language.
   */
  repaint(): void {
    this.dirty = true;
    this.paintedDeck = -1;
    this.paintedDiscard = -1;
  }

  getButtonState(id: HudButtonId): HudButtonState {
    return this.buttons[id];
  }

  /** True while a value tween is still moving anything the chrome draws. */
  get animating(): boolean {
    return this.goldT < 1 || this.livesT < 1 || this.energyT !== Infinity;
  }

  dispose(): void {
    this.barTex.dispose();
    this.orbTex.dispose();
    this.barMesh.geometry.dispose();
    this.orbMesh.geometry.dispose();
    (this.barMesh.material as THREE.Material).dispose();
    (this.orbMesh.material as THREE.Material).dispose();
    for (const p of this.piles) {
      p.tex.dispose();
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
      this.barMesh.remove(p.mesh);
    }
  }
}

/**
 * Lives pulse: 0 at rest (t=1), 1.25 at the top. The 90ms rise is M.damagePop's
 * measured shape — fast in, slower out — and the asymmetry is what makes it
 * read as an impact rather than as a breathing loop.
 */
function livesCurve(t: number): number {
  if (t >= 1) return 1;
  const rise = 90 / (M.damagePop * 1000);
  if (t <= rise) return 1 + 0.25 * outCubic(t / rise);
  return 1.25 - 0.25 * outCubic((t - rise) / (1 - rise));
}