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
  btn: 28,
  btnGap: 6,
  /** 45-degree cut on a 28px button. BAR.uiCorner (14) is a pile-sized cut;
      at 28px it would remove half the button. */
  btnChamfer: 6,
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
  scrimFade: 3,
  /** Band under a pile for its label. */
  labelBand: 30,
  /** Gap between the chip row and the button row. */
  btnGapX: 18,
  /** Divider between two chips: BAR.chipGap is 8, so this is the line height. */
  chipDividerH: 24,
  /** The warm rule under the slate. */
  ruleH: 2,
  /** Slack below the slate for the rule and the deepest notch. */
  bandSlack: 4,
} as const;

/** Notches in the bar's bottom edge, as (x fraction, depth px). Measured off
    sts2-0, where the band's lower contour is not a straight line: it bites up
    by 1-3px in three places. Drawn as a polyline through these points, which
    is why the edge reads as hand-cut rather than as a rectangle. */
const NOTCH: readonly (readonly [number, number])[] = [[0.18, 2], [0.46, 1], [0.73, 3]];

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

/**
 * A scrim: BAR.plate at `alpha` with a real 3px fade on all four sides.
 *
 * Stepped rings were the first attempt and they band visibly over a mid-green
 * field, which turns a shadow into a drawn box. Four 3px linear gradients put
 * the falloff where the audit asked for it — on the edges, not on the plate.
 */
function softPlate(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha: number,
): void {
  const f = GEO.scrimFade;
  const solid = rgba(BAR.plate, alpha);
  const clear = rgba(BAR.plate, 0);
  const iw = w - f * 2, ih = h - f * 2;
  g.fillStyle = solid;
  g.fillRect(x + f, y + f, iw, ih);
  const strip = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, clear);
    grad.addColorStop(1, solid);
    g.fillStyle = grad;
    g.fillRect(rx, ry, rw, rh);
  };
  strip(x, y, x, y + f, x + f, y, iw, f);
  strip(x, y + h, x, y + h - f, x + f, y + h - f, iw, f);
  strip(x, y, x + f, y, x, y + f, f, ih);
  strip(x + w, y, x + w - f, y, x + w - f, y + f, f, ih);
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
  wave: number;
  waveTotal: number;
  deckCount: number;
  discardCount: number;
  block: number;
}

export type HudButtonId = 'pause' | 'x1' | 'x2' | 'x4' | 'settings';
export type HudButtonState = 'normal' | 'hover' | 'active' | 'disabled';

/** Paint order and hit order. Exported so a caller can reset every button
    without hardcoding the list a second time. */
export const HUD_BUTTONS: readonly HudButtonId[] = ['pause', 'x1', 'x2', 'x4', 'settings'];

/** Bottom edge of the slate, in canvas y. Piecewise-linear through NOTCH so
    the notches are 2/1/3px deep exactly as measured, and flat elsewhere. */
function barBottom(y0: number, x: number, w: number): number {
  const t = x / w;
  let prevT = 0, prevD = 0;
  for (const [nt, d] of NOTCH) {
    if (t <= nt) return y0 - prevD - (d - prevD) * ((t - prevT) / (nt - prevT));
    prevT = nt; prevD = d;
  }
  return y0 - prevD * (1 - (t - prevT) / (1 - prevT));
}

/** The three of these that are not the top bar itself. */
function buttonRow(w: number, barH: number, pad: number) {
  const span = HUD_BUTTONS.length * GEO.btn + (HUD_BUTTONS.length - 1) * GEO.btnGap;
  return { x0: w - pad - span, y: Math.round((barH - GEO.btn) / 2), span };
}

/**
 * The top band: slate, notched lower edge, warm rule, then the readouts.
 *
 * Full-bleed on purpose. StS2's band runs edge to edge (sts2-0); the inset
 * the audit asks for is the content's, and that is `pad`.
 */
function paintBarBand(
  g: CanvasRenderingContext2D, s: HudSnapshot, w: number, h: number,
  gold: number, livesScale: number, buttons: Readonly<Record<HudButtonId, HudButtonState>>,
): number {
  const barH = Math.round(h * L.hudBarRatio);
  const bandH = barH + GEO.ruleH + GEO.bandSlack;
  const pad = Math.round(h * L.hudPadRatio);
  g.clearRect(0, 0, w, bandH);

  /* --- slate with a hand-cut lower edge --- */
  const N = 48;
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

  /* --- left: act + wave --- */
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = fontOf(T.hudLabel);
  g.letterSpacing = T.hudLabel.tracking;
  g.fillStyle = BAR.textBody;
  g.globalAlpha = 0.72;
  g.fillText(`ACT ${roman(1)}`, pad, barH * 0.3);
  g.globalAlpha = 1;
  g.letterSpacing = '0px';

  g.font = fontOf(T.hudDisplay);
  g.letterSpacing = T.hudDisplay.tracking;
  const waveStr = `WAVE ${s.wave} / ${s.waveTotal}`;
  g.lineWidth = 2;
  g.strokeStyle = BAR.textOutline;
  g.strokeText(waveStr, pad, barH * 0.68);
  g.fillStyle = BAR.textBody;
  g.fillText(waveStr, pad, barH * 0.68);
  g.letterSpacing = '0px';

  /* --- right: controls, then resources --- */
  const row = buttonRow(w, barH, pad);
  for (let i = 0; i < HUD_BUTTONS.length; i++) {
    const id = HUD_BUTTONS[i]!;
    paintButton(g, row.x0 + i * (GEO.btn + GEO.btnGap), row.y, id, buttons[id]);
  }

  // Chips are anchored to their own right edge, walking left, so the block
  // plate appearing or vanishing never shifts lives/gold/deck.
  const chipY = Math.round((barH - L.chipH) / 2);
  let right = row.x0 - GEO.btnGapX;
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

  return bandH;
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

  // The value gets whatever room the icon left. hudValue (34px) is the tier the
  // audit asks for; hudChip (22px) is the token's own chip tier and takes over
  // when a four-digit gold count would otherwise run under the icon.
  const room = L.chipW - GEO.chipPad * 2 - GEO.icon - 6;
  g.font = fontOf(T.hudValue);
  g.font = fontOf(g.measureText(value).width <= room ? T.hudValue : T.hudChip);

  g.textAlign = 'right';
  g.textBaseline = 'middle';
  const tx = x + L.chipW - GEO.chipPad;
  const ty = y + L.chipH / 2 + 1;
  g.lineWidth = 2;
  g.strokeStyle = BAR.textOutline;
  g.strokeText(value, tx, ty);
  g.fillStyle = alarm ? C.textAlert : BAR.textBody;
  g.fillText(value, tx, ty);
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
  softPlate(g, 0, 0, w, boxH, 0.55);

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

  // Count. 34px on a 96x135 back is the same numeral the bar's plates use, so
  // the whole HUD has one numeral weight.
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = fontOf(T.hudValue);
  g.lineWidth = 2;
  g.strokeStyle = BAR.textOutline;
  g.strokeText(String(count), cx, cy + 16);
  g.fillStyle = BAR.textBody;
  g.fillText(String(count), cx, cy + 16);

  // Label, below the card, outside the scrim.
  g.font = fontOf(T.hudLabel);
  g.letterSpacing = T.hudLabel.tracking;
  const ly = cy + L.pileH / 2 + 18;
  g.lineWidth = 3;
  g.strokeStyle = BAR.textOutline;
  g.strokeText(label, cx, ly);
  g.fillStyle = BAR.textBody;
  g.fillText(label, cx, ly);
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
  g.font = fontOf(T.hudValue);
  g.lineWidth = 4;
  g.strokeStyle = BAR.textOutline;
  g.strokeText(String(f.value), 0, -8);
  g.fillStyle = C.energyNumeral;
  g.fillText(String(f.value), 0, -8);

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
      side.toUpperCase(), side);
    const cx = side === 'discard' ? L.pileX : w - L.pileX;
    g.drawImage(pc, cx - box.boxW / 2, h - L.pileY - L.pileH / 2 - GEO.scrimPad);
  }
  return cv;
}

function emptyButtons(): Record<HudButtonId, HudButtonState> {
  return { pause: 'normal', x1: 'normal', x2: 'normal', x4: 'normal', settings: 'normal' };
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
      lives: 0, maxLives: 0, gold: 0, wave: 0, waveTotal: 1,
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
    this.bandH = barH + GEO.ruleH + GEO.bandSlack;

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
          p.kind.toUpperCase(), p.kind);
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
    const row = buttonRow(this.w, barH, pad);
    if (cy < row.y || cy > row.y + GEO.btn) return null;
    for (let i = 0; i < HUD_BUTTONS.length; i++) {
      const bx = row.x0 + i * (GEO.btn + GEO.btnGap);
      if (cx < bx || cx > bx + GEO.btn) continue;
      const id = HUD_BUTTONS[i]!;
      return this.buttons[id] === 'disabled' ? null : id;
    }
    return null;
  }

  setButtonState(id: HudButtonId, state: HudButtonState): void {
    if (this.buttons[id] === state) return;
    this.buttons[id] = state;
    this.dirty = true;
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