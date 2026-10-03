/**
 * card.ts — the hand, and the card face.
 *
 * The face is "chamfer + neon", which is StS2's whole UI law: every plate in
 * its menus is a cut-corner panel with a bright cyan rim, and its cards are
 * cream plates with a neon contour and a dark slate line just inside it. There
 * is not one rounded corner anywhere in either game — the audit's words are
 * "chamfer + neon edge, never rounded + shadow", and the reference card in
 * ref-sts2-1 is a cut rectangle with a cyan halo hugging its silhouette.
 *
 * Card geometry comes from `L` (300x422, banner 327 wide, orb 64 overhanging
 * the top edge — all measured off StS2's own `card.tscn`) and every colour from
 * `BAR` / `C`. Values with no token yet are gathered in FACE / HAND below, each
 * with the measurement that justifies it, and each is listed in the hand-off so
 * they can be moved into tokens.ts by whoever may edit it.
 *
 * The card is painted as one composited canvas texture rather than a stack of
 * DOM elements: a DOM card gives crisp text for free but cannot be composited
 * into a 3D screenshot at the same fidelity as the board, and cannot share the
 * world frame's exposure decisions.
 */
import * as THREE from 'three';
import { ease } from '../core/math';
import { Rng } from '../core/rng';
import { Ticker } from '../core/tween';
import { BAR, C, ELEV, FONT, L, M, RARITY_COLOR, T } from '../design/tokens';
import { cachedTexture, type SpriteKey } from '../render/sprites';
import type { CardInstance } from '../game/types';

/* ------------------------------------------------------------------ *
 * Card-face constants
 *
 * None of these has a token yet. All are measured against the 300x422 body
 * that L already carries, so they are gathered in one block that can be moved
 * into tokens.ts wholesale.
 * ------------------------------------------------------------------ */

const FACE = {
  /** Supersample. A card is only ever *read* while hovered, and at 1600x900 it
      lands at 0.45 screen scale, so 2x is the smallest factor that keeps the
      rules text off a resample. */
  ss: 2,
  /** Card-space px of canvas around the body. The cost orb overhangs the top
      edge by 30px and the drop shadow needs 6px offset + blur at the bottom. */
  padX: 18,
  padTop: 44,
  padBottom: 18,

  /** The two frame contours. 3px neon outside, then a 2px slate plate inside
      it: two strokes of the SAME colour (the old build) read as one 3.5px
      stroke, which is why the card had no frame hierarchy at all. */
  neonPx: 3,
  innerPx: 2,

  /** Header plaque: 18px below the body's top edge, 34 tall. The orb overlaps
      its left end and the upgrade mark its right end, so the header reads as
      one object rather than three floating bits. */
  bannerY: 18,
  bannerH: 34,

  /** Cost orb centre: 22px in from the body's left edge, sitting ON the top
      edge. The overhang is the detail that makes a row of cards read as
      stacked physical objects. */
  orbX: 22,
  orbY: 2,

  /** Art window top edge. The window itself is L.cardArtW x L.cardArtH. */
  artY: 74,

  /** Type plaque, flush inside the window's bottom-left corner. The slant is
      steeper than the body's 45-degree chamfer because at 92x22 a 45-degree
      cut eats a fifth of the label. */
  typeW: 92,
  typeH: 22,
  typeSlant: 9,

  /** Rarity gem: a 14px square rotated 45 degrees, inset from the window's
      bottom-right corner by more than half its diagonal so no point clips. */
  gemPx: 14,
  gemInset: 16,

  /** Rules text: 12.5px body at 1.28 leading = 16px. L.cardTextH (136) fits
      8.5 lines of it, so four lines plus flavour is the honest budget. */
  lineH: 16,
  maxLines: 4,

  /** Brightness multiplier on the card art. The twelve source paintings are
      cut-outs on alpha (14-52% of each PNG is transparent, and the painted
      pixels measure a mean L of 0.33-0.53), so the window's value is set by
      the matte behind them; 1.25 puts the paint at 0.41-0.66 — inside
      BAR.tierSubject [40,70] — and keeps p90 (0.69) under the clip knee. */
  artGain: 1.25,

  /** Unaffordable scrim: BAR.plate at 62%, which is enough to kill the card's
      chroma without hiding what the card does. */
  veilAlpha: 0.62,

  /** How far outside the body the legal-target neon ring reaches. */
  rimPx: 4,

  /** Flavour text alpha over the parchment. Below ~0.6 it disappears into the
      paper at the hand's 0.45 screen scale; at 1.0 it competes with the rules
      text it is supposed to sit underneath. */
  flavorAlpha: 0.66,
} as const;

/** Hand-band geometry. */
const HAND = {
  /** One card's height as a fraction of the frame. sts2-1's hand measures 22%
      of the frame (cards run y 437->562 of 562) with the card's foot cut off
      by the screen edge; 0.21 keeps the bottom chamfer on screen instead. */
  band: 0.21,
  /** How far the fan's outer cards rise, px at the 900px reference frame.
      8% of the frame height: enough to read as an arc, not enough to split the
      hand into two rows. Kept proportional so the arc survives a resize. */
  arc: 72,
  arcRefHeight: 900,
} as const;

const TAU = Math.PI * 2;

const TYPE_COLOR: Record<CardInstance['spec']['type'], string> = {
  attack: C.life,
  skill: C.frost,
  power: C.arcane,
  curse: C.textFaint,
};

/** Type plaque fills. BAR carries attack and skill; power takes the UI badge
    blue and curse the darkest plate, so all four types have a body colour
    instead of falling back to the banner accent. */
const TYPE_TAB: Record<CardInstance['spec']['type'], string> = {
  attack: BAR.typeAttack,
  skill: BAR.typeSkill,
  power: BAR.uiBadge,
  curse: BAR.plate,
};

const TYPE_LABEL: Record<CardInstance['spec']['type'], string> = {
  attack: 'ATTACK',
  skill: 'SKILL',
  power: 'POWER',
  curse: 'CURSE',
};

/* ------------------------------------------------------------------ *
 * Path helpers
 * ------------------------------------------------------------------ */

/**
 * The project's only corner geometry.
 *
 * StS2 draws no rounded corner anywhere in its UI — the battle bar, the relic
 * row, the card plaques and the menu buttons are all rectangles with 45-degree
 * cuts. `c` is the length of the cut, in the same units as the rect.
 */
export function chamfer(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number,
): void {
  const k = Math.max(0, Math.min(c, Math.min(w, h) / 2));
  g.beginPath();
  g.moveTo(x + k, y);
  g.lineTo(x + w - k, y);
  g.lineTo(x + w, y + k);
  g.lineTo(x + w, y + h - k);
  g.lineTo(x + w - k, y + h);
  g.lineTo(x + k, y + h);
  g.lineTo(x, y + h - k);
  g.lineTo(x, y + k);
  g.closePath();
}

/** Trapezoid with its top edge pulled in — the type plaque's silhouette. */
function trapezoid(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, slant: number,
): void {
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x + w, y + h);
  g.lineTo(x + w - slant, y);
  g.lineTo(x + slant, y);
  g.closePath();
}

/** `weight sizePx family` for one type token, with the size scaled. */
function fontOf(t: { size: string; weight: number }, family: string, scale: number): string {
  return `${t.weight} ${parseFloat(t.size) * scale}px ${family}`;
}

/** Canvas size of one painted card, in device px. */
function cardCanvas(ss: number): { cw: number; ch: number } {
  return {
    cw: (L.cardW + FACE.padX * 2) * ss,
    ch: (L.cardH + FACE.padTop + FACE.padBottom) * ss,
  };
}

/* ------------------------------------------------------------------ *
 * Rules-text runs
 *
 * StS colours the *content* of a card, not its layout: verbs blue, status
 * effects violet, downside clauses red, values gold, prose cream. Colouring
 * the whole line one tone is what makes a hand read as twelve identical
 * rectangles of text.
 * ------------------------------------------------------------------ */

type RunKind = 'verb' | 'status' | 'negative' | 'number' | 'body';
interface Run { text: string; kind: RunKind }

const RUN_COLOR: Record<RunKind, string> = {
  verb: BAR.kwVerb,
  status: BAR.kwStatus,
  negative: BAR.kwNegative,
  number: BAR.textGold,
  /** BAR.textBody (#eae2d0, V90) on this card's parchment (#efe3cc, V93.7) is a
      4-point value gap, and the audit's own rule is 20-30 points between
      adjacent tiers — the prose measured as unreadable on cream. C.paperInk is
      the ink-on-paper token and lands 78 points below the paper. BAR.textBody
      is still the right token for the title and the type plaque, which sit on
      dark plates. */
  body: C.paperInk,
};

/* Keyword classes. These are card *content*, not design values — the colours
   they map to are the tokens above. */
const KW_VERB = new Set([
  'deal', 'gain', 'apply', 'draw', 'shove', 'summon', 'heal', 'reduce', 'double',
  'refresh', 'return', 'play', 'add', 'remove', 'increase', 'push', 'pull', 'restore',
]);
const KW_STATUS = new Set([
  'block', 'burn', 'weak', 'weaken', 'frost', 'chill', 'freeze', 'poison', 'shock',
  'stun', 'vulnerable', 'empower', 'fortify', 'energy', 'strength', 'shred',
  'corrode', 'bleed', 'slow',
]);
const KW_NEGATIVE = new Set([
  'unplayable', 'lose', 'loses', 'take', 'takes', 'discard', 'exhaust', 'curse', 'cursed',
]);

function classify(word: string): RunKind {
  const low = word.toLowerCase();
  if (/^\+?\d+%?$/.test(word)) return 'number';
  if (KW_NEGATIVE.has(low)) return 'negative';
  if (KW_STATUS.has(low)) return 'status';
  if (KW_VERB.has(low)) return 'verb';
  return 'body';
}

/**
 * Split rules text into coloured runs.
 *
 * Punctuation is peeled off the ends of each word so "damage." colours the word
 * and leaves the full stop in body cream — colouring the stop with the keyword
 * makes the sentence look underlined rather than highlighted.
 */
function tokenize(text: string): Run[] {
  const out: Run[] = [];
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) { out.push({ text: part, kind: 'body' }); continue; }
    const lead = part.match(/^[^\p{L}\p{N}]+/u)?.[0] ?? '';
    const body = part.slice(lead.length);
    const tail = body.match(/[^\p{L}\p{N}%]+$/u)?.[0] ?? '';
    const core = body.slice(0, body.length - tail.length);
    if (lead) out.push({ text: lead, kind: 'body' });
    if (core) out.push({ text: core, kind: classify(core) });
    if (tail) out.push({ text: tail, kind: 'body' });
  }
  return out;
}

/** Wrap runs to `maxWidth`. `g.font` must already be set. */
function wrapRuns(g: CanvasRenderingContext2D, runs: Run[], maxWidth: number): Run[][] {
  const lines: Run[][] = [];
  let line: Run[] = [];
  let width = 0;
  const flush = (): void => {
    while (line.length && line[line.length - 1]!.text.trim() === '') line.pop();
    if (line.length) lines.push(line);
    line = [];
    width = 0;
  };
  for (const run of runs) {
    const space = run.text.trim() === '';
    const advance = g.measureText(run.text).width;
    if (!space && width > 0 && width + advance > maxWidth) {
      // The space that separated the two lines is consumed by the break.
      flush();
      continue;
    }
    if (space && line.length === 0) continue;
    line.push(run);
    width += advance;
  }
  flush();
  return lines;
}

function drawRuns(
  g: CanvasRenderingContext2D, lines: Run[][], x: number, y0: number, lineH: number,
): void {
  g.textAlign = 'left';
  g.textBaseline = 'top';
  lines.forEach((line, i) => {
    let cx = x;
    for (const run of line) {
      // One face, four colours. A weight change for numerals would need a
      // second measuring pass for a 1-2% width difference at a 5.6px screen
      // size, which buys nothing the colour does not already buy.
      g.fillStyle = RUN_COLOR[run.kind];
      g.fillText(run.text, cx, y0 + i * lineH);
      cx += g.measureText(run.text).width;
    }
  });
}

/** Single-colour wrap, for the flavour line. */
function wrapText(g: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  return wrapRuns(g, tokenize(text), maxWidth).map((line) => line.map((r) => r.text).join(''));
}

/* ------------------------------------------------------------------ *
 * Card face
 * ------------------------------------------------------------------ */

function drawParchment(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, seed: string,
): void {
  const grad = g.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, C.paper);
  grad.addColorStop(0.55, C.paperShade);
  grad.addColorStop(1, C.paperDeep);
  g.fillStyle = grad;
  chamfer(g, x, y, w, h, c);
  g.fill();

  // Fibre speckle from the card's own Rng stream, so a given card paints the
  // identical face on every frame the harness compares.
  const rng = new Rng(`card-fibre:${seed}`);
  g.save();
  g.globalAlpha = 0.05;
  g.strokeStyle = C.paperInk;
  g.lineWidth = 1;
  for (let i = 0; i < 220; i++) {
    const px = x + rng.next() * w;
    const py = y + rng.next() * h;
    const len = 3 + rng.next() * 9;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + (rng.next() - 0.5) * len, py + (rng.next() - 0.5) * len);
    g.stroke();
  }
  g.restore();
}

function drawOrb(
  g: CanvasRenderingContext2D, cx: number, cy: number, r: number, value: number, ss: number,
): void {
  const grad = g.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
  grad.addColorStop(0, C.energyGlow);
  grad.addColorStop(0.6, C.energy);
  grad.addColorStop(1, C.energyDeep);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.fill();

  // Contour in the orb's own hue darkened, never black — the audit's rule.
  g.strokeStyle = BAR.plate;
  g.lineWidth = r * 0.11;
  g.stroke();

  // The numeral is the loudest element on the card and it is pure green on
  // purpose; C.energyNumeral says so in as many words.
  g.font = fontOf(T.cardCost, FONT.impact, ss * 0.78);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 2.5 * ss;
  g.strokeStyle = C.energyOutline;
  g.strokeText(String(value), cx, cy + r * 0.04);
  g.fillStyle = C.energyNumeral;
  g.fillText(String(value), cx, cy + r * 0.04);
}

/**
 * Paint one card face.
 *
 * `affordable` bakes the unaffordable scrim into the canvas, which is what an
 * offline caller (a contact sheet, a card-reward popup) wants. The live hand
 * passes nothing and composites the scrim as its own quad instead: energy
 * changes twice a turn, and re-uploading a 672x968 texture each time is a
 * stutter the player can feel.
 */
export function paintCard(card: CardInstance, affordable = true): HTMLCanvasElement {
  const ss = FACE.ss;
  const { cw, ch } = cardCanvas(ss);
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const g = cv.getContext('2d')!;
  const spec = card.spec;
  const accent = TYPE_COLOR[spec.type];

  const x = FACE.padX * ss;
  const y = FACE.padTop * ss;
  const w = L.cardW * ss;
  const h = L.cardH * ss;
  const c = BAR.uiCorner * ss;
  /** Card-space px -> device px. */
  const sc = (v: number): number => v * ss;

  g.clearRect(0, 0, cw, ch);
  g.lineJoin = 'miter';

  // --- body: parchment, then the neon rim, then the slate plate inside it ---
  g.save();
  g.shadowColor = `rgba(0,0,0,${L.cardDropShadow / 100})`;
  g.shadowBlur = 18 * ss;
  g.shadowOffsetY = 6 * ss;
  drawParchment(g, x, y, w, h, c, spec.id);
  g.restore();

  const neon = sc(FACE.neonPx);
  g.strokeStyle = BAR.neon;
  g.lineWidth = neon;
  chamfer(g, x + neon / 2, y + neon / 2, w - neon, h - neon, c - neon / 2);
  g.stroke();

  const inner = sc(FACE.innerPx);
  g.strokeStyle = BAR.uiPanelIn;
  g.lineWidth = inner;
  chamfer(g, x + neon + inner / 2, y + neon + inner / 2, w - 2 * neon - inner, h - 2 * neon - inner, c - neon - inner / 2);
  g.stroke();

  // --- header plaque, deliberately wider than the card ---
  const bw = L.cardBannerW * ss;
  const bx = x + (w - bw) / 2;
  const by = y + sc(FACE.bannerY);
  const bh = sc(FACE.bannerH);
  g.fillStyle = spec.type === 'curse' ? BAR.plate : C.panel;
  chamfer(g, bx, by, bw, bh, c * 0.55);
  g.fill();
  g.strokeStyle = spec.type === 'curse' ? BAR.plateEdge : accent;
  g.lineWidth = 2 * ss;
  g.stroke();

  g.font = fontOf(T.cardTitle, FONT.display, ss);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // StS forbids pure white on a body: the title is BAR.textBody, carved with a
  // 3px keyline rather than lifted to #ffffff, which is what the old build did
  // and why every parchment surface measured as blown.
  g.lineWidth = 3 * ss;
  g.strokeStyle = BAR.textOutline;
  g.strokeText(spec.name, x + w / 2, by + bh / 2 + ss);
  g.fillStyle = spec.type === 'curse' ? C.textDim : BAR.textBody;
  g.fillText(spec.name, x + w / 2, by + bh / 2 + ss);

  // --- art window ---
  const aw = L.cardArtW * ss;
  const ah = L.cardArtH * ss;
  const ax = x + (w - aw) / 2;
  const ay = y + sc(FACE.artY);
  const ac = c * 0.5;

  g.save();
  chamfer(g, ax, ay, aw, ah, ac);
  g.clip();

  // The window is the card's ground tier: BAR.uiPanelIn (V29) falling to
  // BAR.plate (V10). The old window backed onto C.panelDeep at V8 over a
  // cut-out painting, which is why the whole window measured as one black
  // block at V 8.4%.
  const matte = g.createLinearGradient(0, ay, 0, ay + ah);
  matte.addColorStop(0, BAR.uiPanelIn);
  matte.addColorStop(1, BAR.plate);
  g.fillStyle = matte;
  g.fillRect(ax, ay, aw, ah);

  const art = cachedTexture(spec.art as SpriteKey);
  if (art && art.image) {
    const img = art.image as HTMLCanvasElement | HTMLImageElement;
    const iw = Math.max(1, img.width);
    const ih = Math.max(1, img.height);
    // CONTAIN, not cover. The twelve source paintings are portrait (aspect
    // 0.37-0.93) and this window is landscape (1.32), so cover-fit threw away a
    // median 53% of each painting and centred what was left. Fitting by the
    // limiting axis keeps the whole subject in frame, and the plate showing
    // either side of it is the letterbox matte — until the art is re-authored
    // landscape, which is the real fix.
    const k = Math.min(aw / iw, ah / ih);
    const dw = iw * k;
    const dh = ih * k;
    g.filter = `brightness(${FACE.artGain})`;
    g.drawImage(img, ax + (aw - dw) / 2, ay + (ah - dh) / 2, dw, dh);
    g.filter = 'none';
  } else {
    g.fillStyle = BAR.textBody;
    g.font = fontOf(T.cardBody, FONT.body, ss);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('art missing', ax + aw / 2, ay + ah / 2);
  }

  // One specular: a lit 2px along the window's top edge. The audit's recipe is
  // 2-3 flat tones plus exactly one highlight; without it a window is a
  // rectangle of averages.
  g.fillStyle = BAR.hudBarEdgeHi;
  g.globalAlpha = 0.45;
  g.fillRect(ax, ay, aw, 2 * ss);
  g.globalAlpha = 1;
  g.restore();

  g.strokeStyle = BAR.plateEdge;
  g.lineWidth = 2 * ss;
  chamfer(g, ax + ss, ay + ss, aw - 2 * ss, ah - 2 * ss, Math.max(2, ac - ss));
  g.stroke();

  // --- type plaque, flush inside the window's bottom-left corner ---
  const tw = sc(FACE.typeW);
  const th = sc(FACE.typeH);
  const tx = ax;
  const ty = ay + ah - th;
  g.fillStyle = TYPE_TAB[spec.type];
  trapezoid(g, tx, ty, tw, th, sc(FACE.typeSlant));
  g.fill();
  g.strokeStyle = BAR.plate;
  g.lineWidth = ss;
  g.stroke();

  g.fillStyle = BAR.textBody;
  g.font = fontOf(T.cardType, FONT.body, ss);
  g.letterSpacing = `${parseFloat(T.cardType.tracking) * ss}px`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(TYPE_LABEL[spec.type], tx + tw / 2, ty + th / 2 + ss);
  g.letterSpacing = '0px';

  // --- rarity gem, rotated 45 degrees at the window's bottom-right ---
  const gem = sc(FACE.gemPx);
  g.save();
  g.translate(ax + aw - sc(FACE.gemInset), ay + ah - sc(FACE.gemInset));
  g.rotate(Math.PI / 4);
  g.fillStyle = RARITY_COLOR[spec.rarity];
  g.fillRect(-gem / 2, -gem / 2, gem, gem);
  g.strokeStyle = BAR.plate;
  g.lineWidth = ss;
  g.strokeRect(-gem / 2, -gem / 2, gem, gem);
  g.restore();

  // --- rules text, run by run ---
  g.font = fontOf(T.cardBody, FONT.body, ss);
  const textW = L.cardTextW * ss;
  const textX = x + (w - textW) / 2 + 5 * ss;
  // 14px below the window, not 8: the type plaque is 22 tall and flush inside
  // the window's foot, and at 8 the first rules line touches it.
  const textY = ay + ah + 14 * ss;
  const lines = wrapRuns(g, tokenize(spec.text), textW - 10 * ss);
  drawRuns(g, lines.slice(0, FACE.maxLines), textX, textY, sc(FACE.lineH));

  // --- flavour, italic, at the foot ---
  if (spec.flavor && lines.length <= 3) {
    g.save();
    g.font = fontOf(T.cardFlavor, FONT.italic, ss);
    g.fillStyle = C.paperInk;
    g.globalAlpha = FACE.flavorAlpha;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const fl = wrapText(g, spec.flavor, textW - 8 * ss).slice(0, 2);
    fl.forEach((ln, i) => {
      g.fillText(ln, x + w / 2, y + h - 40 * ss - (fl.length - 1 - i) * 13 * ss);
    });
    g.restore();
  }

  // --- cost orb, overhanging the top-left corner ---
  drawOrb(g, x + sc(FACE.orbX), y + sc(FACE.orbY), (L.cardOrb / 2) * ss, card.cost, ss);

  // --- upgrade mark, at the far end of the header ---
  if (card.upgraded) {
    g.save();
    g.translate(bx + bw - 16 * ss, by + bh / 2);
    g.rotate(Math.PI / 4);
    g.fillStyle = C.gold;
    g.fillRect(-6 * ss, -6 * ss, 12 * ss, 12 * ss);
    g.strokeStyle = C.goldDeep;
    g.lineWidth = 1.5 * ss;
    g.strokeRect(-6 * ss, -6 * ss, 12 * ss, 12 * ss);
    g.restore();
  }

  // --- baked scrim, for callers that want one flat PNG ---
  if (!affordable) {
    g.save();
    chamfer(g, x, y, w, h, c);
    g.clip();
    g.globalAlpha = FACE.veilAlpha;
    g.fillStyle = BAR.plate;
    g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
    g.restore();
  }

  return cv;
}

function toTexture(cv: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------ *
 * Shared overlays
 * ------------------------------------------------------------------ */

let overlayCache: { rim: THREE.CanvasTexture; veil: THREE.CanvasTexture } | null = null;

/**
 * The neon rim and the unaffordable scrim, built once for the whole game.
 *
 * Both are pure silhouette geometry of the card — no per-card content — so
 * sharing them costs two textures where per-card copies would cost twenty
 * (ten cards would be 20MB of identical GPU memory), and neither has to be
 * re-uploaded when energy changes.
 */
function sharedOverlays(): { rim: THREE.CanvasTexture; veil: THREE.CanvasTexture } {
  if (overlayCache) return overlayCache;
  const ss = FACE.ss;
  const { cw, ch } = cardCanvas(ss);
  const x = FACE.padX * ss;
  const y = FACE.padTop * ss;
  const w = L.cardW * ss;
  const h = L.cardH * ss;
  const c = BAR.uiCorner * ss;

  const rc = document.createElement('canvas');
  rc.width = cw;
  rc.height = ch;
  const rg = rc.getContext('2d')!;
  const rw = FACE.rimPx * ss;
  rg.lineJoin = 'miter';
  rg.strokeStyle = BAR.neon;
  rg.shadowColor = BAR.neon;
  rg.shadowBlur = 5 * ss;
  rg.lineWidth = rw;
  // Two passes over the same path: the shadow pass is translucent on its own,
  // and a neon line that is not at full value reads as a grey outline.
  for (let i = 0; i < 2; i++) {
    chamfer(rg, x - rw / 2, y - rw / 2, w + rw, h + rw, c + rw / 2);
    rg.stroke();
  }

  const vc = document.createElement('canvas');
  vc.width = cw;
  vc.height = ch;
  const vg = vc.getContext('2d')!;
  vg.globalAlpha = FACE.veilAlpha;
  vg.fillStyle = BAR.plate;
  chamfer(vg, x, y, w, h, c);
  vg.fill();
  vg.globalAlpha = 1;
  vg.strokeStyle = BAR.plateEdge;
  vg.lineWidth = 2 * ss;
  chamfer(vg, x + ss, y + ss, w - 2 * ss, h - 2 * ss, Math.max(2, c - ss));
  vg.stroke();

  overlayCache = { rim: toTexture(rc), veil: toTexture(vc) };
  return overlayCache;
}

/** One 1x1 quad, shared by every card, its rim and its scrim. Never disposed:
    it is four vertices, and the alternative is a geometry per card. */
const UNIT_QUAD = new THREE.PlaneGeometry(1, 1);

/* ------------------------------------------------------------------ *
 * Hand
 * ------------------------------------------------------------------ */

export interface CardView {
  card: CardInstance;
  mesh: THREE.Mesh;
  /** Neon rim, drawn behind the card. Visible while `legalTarget`. */
  rim: THREE.Mesh;
  /** Unaffordable scrim, drawn over the card. Visible while `veil`. */
  scrim: THREE.Mesh;
  /** Resting transform in the fan — the card *body's* centre, in overlay px. */
  restX: number;
  restY: number;
  restRot: number;
  /** Where the card animates in from when dealt. */
  fromX: number;
  fromY: number;
  fromRot: number;
  /** Animated values, recomputed every frame. */
  lift: number;
  scale: number;
  glow: number;
  /** Pointer hover ONLY. Affordability is `veil` — the old build reused this
      field for both, so the moment setHand was wired every unaffordable card
      popped up in a hover state it had never been given. */
  hovered: boolean;
  /** 0..1 hover animation factor, driven through the Ticker. */
  hoverT: number;
  /** Target of the hover tween, so `hovered` can be written by any caller. */
  hoverWant: number;
  hoverTween: ReturnType<Ticker['to']> | null;
  /** Not enough energy (or unplayable): draw the scrim. */
  veil: boolean;
  /** A legal target exists for this card right now: light the neon rim. */
  legalTarget: boolean;
  dragging: boolean;
  /** Pointer-to-body offset at grab time, so a dragged card doesn't jump. */
  grabX: number;
  grabY: number;
  /** Rejected-play shake, seconds remaining. Decays to an explicit zero. */
  nudge: number;
  /**
   * Seconds remaining of the return-to-slot animation, 1 -> 0 over
   * M.cardReturn. Non-zero means fromX/fromY are the pointer position the card
   * was dropped at rather than the pile it was dealt from.
   */
  returnT: number;
  /** Fan slot, so renderOrder can be rebuilt when hover bumps a card up. */
  slot: number;
  /** 0 = in hand, 1 = just played (fading out). */
  playT: number;
  born: number;
  /** Every GPU resource this view owns, so disposal is one loop. */
  disposables: { dispose(): void }[];
}

/**
 * The hand as 3D quads.
 *
 * Cards live in a dedicated orthographic overlay scene rather than in the world
 * scene: they must never be occluded by a tower and never fogged, and they must
 * stay crisp while the board moves under them. The overlay is one unity = one
 * pixel, which is why every number in this file can be a screen px.
 */
export class Hand {
  readonly group = new THREE.Group();
  private readonly cards: CardView[] = [];
  private readonly overlay: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private width: number;
  private height: number;

  /** Card-space px -> overlay px for the current viewport. */
  private cardScale = 1;
  /** The hand currently on screen, in fan order. */
  private hand: readonly CardInstance[] = [];
  private uidInHand = new Set<number>();
  private signature = '';

  /** Stepped by update() unless the game hands over its own ticker. */
  private readonly ticker = new Ticker();
  private gameTicker: Ticker | null = null;

  /** Pointer in overlay px, written by update() and by moveDrag(). */
  private pointerX = 0;
  private pointerY = 0;
  private dragged: CardView | null = null;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.overlay = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(
      -width / 2, width / 2, height / 2, -height / 2, 0.1, 2000,
    );
    this.camera.position.set(0, 0, 100);
    activeHand = this;
  }

  get scene(): THREE.Scene { return this.overlay; }
  get cam(): THREE.OrthographicCamera { return this.camera; }
  get views(): readonly CardView[] { return this.cards; }
  /** True while a card is mid-play and the simulation is waiting on it. */
  get animating(): boolean { return this.cards.some((c) => c.playT > 0); }
  /** The card being dragged, or null. */
  get dragging(): CardView | null { return this.dragged; }
  /** Card height in overlay px at the current viewport. */
  get cardHeightPx(): number { return L.cardH * this.cardScale; }

  /**
   * Hand the hand the game's ticker instead of its own.
   *
   * Without this the Hand steps a private Ticker, which is correct but means a
   * paused game still animates its cards; with it, pausing the game freezes the
   * hand too. Either way the caller must NOT let both be stepped in one frame.
   */
  attachTicker(t: Ticker): void { this.gameTicker = t; }

  resize(w: number, h: number): void {
    this.width = w;
    this.height = h;
    this.camera.left = -w / 2;
    this.camera.right = w / 2;
    this.camera.top = h / 2;
    this.camera.bottom = -h / 2;
    this.camera.updateProjectionMatrix();
    this.layout();
  }

  /** Rebuild the fan from a hand. Anything already on screen animates in. */
  setHand(hand: readonly CardInstance[], energy: number, now: number): void {
    this.hand = hand.slice();
    this.uidInHand = new Set(hand.map((c) => c.uid));
    this.signature = Hand.signature(hand, energy);

    // Drop views for cards that have left the hand and are no longer in
    // flight. A played card leaves `run.hand` on the frame it is played, so
    // dropping on uid alone would free the mesh before its travel had drawn a
    // single frame — the play animation would exist but never be visible.
    for (let i = this.cards.length - 1; i >= 0; i--) {
      const v = this.cards[i]!;
      if (this.uidInHand.has(v.card.uid) || v.playT > 0) continue;
      this.destroyView(i);
    }

    for (let i = 0; i < hand.length; i++) {
      const card = hand[i]!;
      let view = this.cards.find((v) => v.card.uid === card.uid);
      if (!view) {
        view = this.createView(card, i, now);
        this.cards.push(view);
      }
      view.veil = card.cost > energy || card.spec.type === 'curse';
    }
    this.layout();
  }

  /**
   * Idempotent setHand.
   *
   * Called every frame, this rebuilds nothing: the fan is only recomputed when
   * the set of uids or the energy actually changed. That is what makes it safe
   * to call from the render loop instead of from every place that mutates
   * `run.hand` — and there are five of those.
   */
  ensure(hand: readonly CardInstance[], energy: number, now: number): void {
    const sig = Hand.signature(hand, energy);
    if (sig === this.signature) return;
    this.setHand(hand, energy, now);
  }

  private static signature(hand: readonly CardInstance[], energy: number): string {
    let s = `${energy}`;
    for (const c of hand) s += `,${c.uid}`;
    return s;
  }

  /** Body centre offset from the canvas centre, in card-space px (y down). */
  private bodyOffsetY(): number {
    return (FACE.padTop - FACE.padBottom) / 2;
  }

  private createView(card: CardInstance, index: number, now: number): CardView {
    const tex = toTexture(paintCard(card));
    const overlays = sharedOverlays();
    const material = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      // Stage.setOverlay() walks the overlay scene once, when it is attached,
      // and the cards do not exist yet at that point — so a card material keeps
      // toneMapped and the parchment (C.paper, V93.7) comes back #ffffff and
      // desaturated. Marking it here is the only place card.ts can fix it; the
      // durable fix belongs in Stage.render(), see the hand-off.
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(UNIT_QUAD, material);
    mesh.renderOrder = CARD_ORDER + index * ORDER_STRIDE;

    const rimMat = new THREE.MeshBasicMaterial({
      map: overlays.rim, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const rim = new THREE.Mesh(UNIT_QUAD, rimMat);
    rim.renderOrder = mesh.renderOrder - 1;
    rim.visible = false;

    const scrimMat = new THREE.MeshBasicMaterial({
      map: overlays.veil, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const scrim = new THREE.Mesh(UNIT_QUAD, scrimMat);
    scrim.renderOrder = mesh.renderOrder + 1;
    scrim.visible = false;

    // Children, not siblings: the rim and the scrim are the same silhouette at
    // the same size, so inheriting the parent's transform is exactly right and
    // costs no per-frame bookkeeping.
    mesh.add(rim, scrim);
    this.group.add(mesh);

    // Dealt from the draw pile at the bottom-left of the frame.
    const ui = this.height / L.refH;
    return {
      card, mesh, rim, scrim,
      restX: 0, restY: 0, restRot: 0,
      fromX: -this.width / 2 + L.pileX * ui,
      fromY: -this.height / 2 - L.pileY * ui,
      fromRot: 0,
      lift: 0, scale: 1, glow: 0,
      hovered: false, hoverT: 0, hoverWant: 0, hoverTween: null,
      veil: false, legalTarget: false,
      dragging: false, grabX: 0, grabY: 0, nudge: 0, returnT: 0, slot: index,
      playT: 0, born: now + index * M.cardStagger,
      disposables: [tex, material, rimMat, scrimMat],
    };
  }

  private destroyView(i: number): void {
    const v = this.cards[i]!;
    v.hoverTween?.cancel();
    v.hoverTween = null;
    this.group.remove(v.mesh);
    for (const d of v.disposables) d.dispose();
    if (this.dragged === v) this.dragged = null;
    this.cards.splice(i, 1);
  }

  private view(uid: number): CardView | undefined {
    return this.cards.find((v) => v.card.uid === uid);
  }

  /**
   * Place the fan.
   *
   * The band is a fraction of the *frame height*, not a fixed px size: the old
   * 300px card was 47% of a 900px frame and 33% of a 1080p one, so the hand was
   * a different object on every display.
   */
  private layout(): void {
    const n = this.hand.length;
    this.cardScale = (HAND.band * this.height) / L.cardH;
    if (n === 0) return;

    // Step for a 77% visible body (L.cardOverlap = 0.23), minus the transparent
    // margin the wider canvas carries on the covering side — without that
    // subtraction the pad widens the fan and only 70% of each card stays visible.
    const step = (L.cardW * (1 - L.cardOverlap) - FACE.padX) * this.cardScale;
    const totalW = step * (n - 1);
    const bodyH = L.cardH * this.cardScale;
    // A third of the shadow padding, so the card's own shadow lands inside the
    // frame instead of being cut by the bottom edge.
    const baseY = -this.height / 2 + (FACE.padBottom / 3) * this.cardScale + bodyH / 2;
    const arc = HAND.arc * (this.height / HAND.arcRefHeight);
    const maxRot = (L.cardMaxRot * Math.PI) / 180;

    for (let i = 0; i < n; i++) {
      const v = this.view(this.hand[i]!.uid);
      if (!v) continue;
      // t: -1 at the left end, 0 dead centre, +1 at the right end.
      const t = n > 1 ? (i - (n - 1) / 2) / ((n - 1) / 2) : 0;
      v.restX = -totalW / 2 + step * i;
      // The ends of the fan rise: a hand is an arc around a point below the
      // frame, and a flat row of cards is the single clearest tell of a
      // programmer-drawn hand.
      v.restY = baseY - arc * t * t;
      // Left cards lean their top to the left, right cards to the right, which
      // is the same sign the arc curves in.
      v.restRot = -t * maxRot;
      v.slot = i;
    }
  }

  /** Per-frame: hover, drag, play animation. */
  update(dt: number, now: number, pointerX: number, pointerY: number): void {
    if (!this.gameTicker) this.ticker.update(dt);
    const ticker = this.gameTicker ?? this.ticker;
    this.pointerX = pointerX;
    this.pointerY = pointerY;

    /** The body's offset from the canvas centre, in card-space px. */
    const bodyOffset = this.bodyOffsetY();

    for (let i = this.cards.length - 1; i >= 0; i--) {
      const v = this.cards[i]!;

      // --- hover: M.cardHoverIn with an overshoot, M.cardHoverOut on the way
      // back. outBack peaks at 1.0999, so the card overshoots its hover scale
      // by ~10% mid-tween and settles back — that pop is the StS feel, and it
      // is the reason this cannot be a plain lerp.
      const want = v.hovered || v.dragging ? 1 : 0;
      if (want !== v.hoverWant) {
        v.hoverWant = want;
        const from = v.hoverT;
        v.hoverTween?.cancel();
        v.hoverTween = ticker.to(
          want ? M.cardHoverIn : M.cardHoverOut,
          (k) => { v.hoverT = from + (want - from) * k; },
          { ease: want ? ease.outBack : ease.outCubic },
        );
      }

      // --- rejected-play shake: ±NUDGE_PX decaying to an explicit zero ---
      if (v.nudge > 0) {
        v.nudge = Math.max(0, v.nudge - dt);
        // Reset explicitly instead of letting the offset decay asymptotically:
        // an offset that outlives its signal is exactly how the old
        // `lift = -18` left unaffordable cards sunk for the rest of the turn.
        if (v.nudge === 0) {
          v.hoverTween?.cancel();
          v.hoverTween = null;
          v.hoverWant = 0;
          v.hoverT = 0;
          v.lift = 0;
        }
      }
      // M.cardReturn is the phase a failed play already uses to come back to
      // hand, so the shake shares it rather than inventing a duration.
      const decay = v.nudge / M.cardReturn;
      const shake = decay > 0 ? Math.sin(TAU * 1.5 * (1 - decay)) * NUDGE_PX * decay : 0;

      v.hoverT = Math.max(0, v.hoverT);
      v.scale = 1 + (L.cardHoverScale - 1) * v.hoverT;
      v.lift = L.cardHoverLift * v.hoverT;
      v.glow = Math.max(v.hoverT, v.legalTarget ? 1 : 0);
      v.rim.visible = v.legalTarget && v.playT <= 0;
      v.scrim.visible = v.veil && v.playT <= 0;

      // Hovered and dragged cards draw over their neighbours, the way a real
      // hand parts around the card being looked at.
      const order = CARD_ORDER + v.slot * ORDER_STRIDE
        + (v.hovered || v.dragging ? HOVER_ORDER_BUMP : 0);
      v.mesh.renderOrder = order;
      v.rim.renderOrder = order - 1;
      v.scrim.renderOrder = order + 1;

      const material = v.mesh.material as THREE.MeshBasicMaterial;
      const rimMaterial = v.rim.material as THREE.MeshBasicMaterial;
      const scrimMaterial = v.scrim.material as THREE.MeshBasicMaterial;

      if (v.playT > 0) {
        // --- played: travel, spin flat, converge, then a separate fade ---
        v.playT = Math.max(0, v.playT - dt / M.cardPlay);
        const p = 1 - v.playT;
        const travel = ease.outCubic(p);
        // The fade is its own short phase at the END of the travel: dissolving
        // across the whole 280ms reads as the card leaking away rather than as
        // being played.
        const elapsed = p * M.cardPlay;
        const fadeStart = M.cardPlay - M.cardPlayFade;
        const fade = elapsed <= fadeStart ? 1 : 1 - (elapsed - fadeStart) / M.cardPlayFade;
        // Commits up and forward from wherever it was released.
        const s = (1 + (CARD_PLAY_SCALE - 1) * travel) * this.cardScale;
        v.mesh.position.x = v.restX + (v.fromX - v.restX) * (1 - travel);
        v.mesh.position.y = v.restY + (v.fromY - v.restY) * (1 - travel)
          + ELEV.cardPlaying * travel + bodyOffset * s;
        v.mesh.rotation.z = v.restRot + (CARD_PLAY_ROT - v.restRot) * travel;
        v.mesh.scale.set(CARD_MESH_W * s, CARD_MESH_H * s, 1);
        material.opacity = fade;
        rimMaterial.opacity = fade;
        scrimMaterial.opacity = fade;
      } else {
        // --- dealt, resting, returning, or dragged ---
        // `k` is how far the card is from its rest pose: 0 at the pile it was
        // dealt from (or at the point it was dropped), 1 at rest.
        let k = 1;
        let fade = 1;
        let grow = 1;
        if (v.returnT > 0) {
          // Dropped somewhere illegal: come back over M.cardReturn instead of
          // teleporting back into the fan.
          v.returnT = Math.max(0, v.returnT - dt / M.cardReturn);
          k = ease.outCubic(1 - v.returnT);
        } else {
          const age = now - v.born;
          if (age < M.cardDraw) {
            // Dealt in on its own stagger slot, so a five-card draw reads as
            // five cards rather than as the hand popping into existence.
            k = ease.outCubic(Math.max(0, age / M.cardDraw));
            fade = age < 0 ? 0 : k;
            grow = 0.6 + 0.4 * k;
          }
        }
        const px = v.dragging ? this.pointerX + v.grabX : v.restX + shake;
        const py = v.dragging ? this.pointerY + v.grabY : v.restY + v.lift;
        // A dragged card is a held object: drilled up to hover scale, flat.
        const held = v.dragging ? L.cardHoverScale : 1;
        const s = v.scale * held * grow * this.cardScale;
        v.mesh.position.x = px + (v.fromX - px) * (1 - k);
        v.mesh.position.y = py + (v.fromY - py) * (1 - k) + bodyOffset * s;
        v.mesh.rotation.z = v.dragging ? 0 : v.restRot * k;
        // The body hangs below the canvas centre by the top padding, so the
        // offset is scaled WITH the card: otherwise a hover pops the body
        // up-screen instead of growing it about its own centre.
        v.mesh.scale.set(CARD_MESH_W * s, CARD_MESH_H * s, 1);
        material.opacity = fade;
        rimMaterial.opacity = fade;
        scrimMaterial.opacity = fade;
      }

      if (v.playT === 0 && !this.uidInHand.has(v.card.uid)) this.destroyView(i);
    }
  }

  /** Start a card leaving the hand. */
  play(card: CardInstance): void {
    const v = this.view(card.uid);
    if (!v) return;
    v.playT = 1;
    v.returnT = 0;
    // Commit from wherever the card actually is — a dragged card is played
    // from the point it was released, not from its slot in the fan.
    const s = v.scale * this.cardScale;
    v.fromX = v.mesh.position.x;
    v.fromY = v.mesh.position.y - this.bodyOffsetY() * s;
  }

  /**
   * The rejected-play feedback: a ±8px decaying shake, then an explicit reset.
   *
   * The old wiring set `lift = -18` and left it there, so a card the player
   * could not afford sat permanently sunk below its neighbours for the rest of
   * the turn — a state, not a signal.
   */
  reject(card: CardInstance | CardView): void {
    const v = 'mesh' in card ? card : this.view(card.uid);
    if (v) v.nudge = M.cardReturn;
  }

  /** Light the neon rim on a card that has somewhere legal to go. */
  setLegalTarget(card: CardInstance | CardView, legal: boolean): void {
    const v = 'mesh' in card ? card : this.view(card.uid);
    if (v) v.legalTarget = legal;
  }

  /** Clear every rim — call when the drag ends or the target set changes. */
  clearLegalTargets(): void {
    for (const v of this.cards) v.legalTarget = false;
  }

  /**
   * Begin dragging the topmost card under the pointer.
   *
   * Returns the view so the caller can ask the controller whether the card can
   * play; grab offsets are recorded so the card does not snap to the cursor.
   */
  beginDrag(px: number, py: number): CardView | null {
    const v = this.hitTest(px, py);
    this.pointerX = px;
    this.pointerY = py;
    if (!v) return null;
    v.dragging = true;
    v.returnT = 0;
    v.grabX = v.mesh.position.x - px;
    v.grabY = v.mesh.position.y - py;
    this.dragged = v;
    return v;
  }

  /** Feed the pointer while dragging. update()'s own pointer works too. */
  moveDrag(px: number, py: number): void {
    this.pointerX = px;
    this.pointerY = py;
  }

  /** Release the drag. `commit` false animates the card back to its slot. */
  endDrag(commit: boolean): CardView | null {
    const v = this.dragged;
    if (!v) return null;
    v.dragging = false;
    v.grabX = 0;
    v.grabY = 0;
    this.dragged = null;
    if (!commit) {
      // Dropped on nothing legal. Return to the fan over M.cardReturn from the
      // point of release, so the hand answers "no" instead of silently
      // snapping the card back and looking like it was never picked up.
      const s = v.scale * this.cardScale;
      v.fromX = v.mesh.position.x;
      v.fromY = v.mesh.position.y - this.bodyOffsetY() * s;
      v.returnT = 1;
    }
    return v;
  }

  /**
   * Index under the pointer, topmost first.
   *
   * Tests the card *body*, not the canvas: the canvas carries a transparent
   * margin for the orb overhang and the drop shadow, and a hit box that
   * includes it would steal hovers from the card behind.
   */
  hitTest(px: number, py: number): CardView | null {
    let best: CardView | null = null;
    const scale = this.cardScale;
    const hw = (L.cardW / 2) * scale;
    const hh = (L.cardH / 2) * scale;
    for (const v of this.cards) {
      if (v.playT > 0) continue;
      const cy = v.mesh.position.y - this.bodyOffsetY() * scale * v.scale;
      if (Math.abs(px - v.mesh.position.x) > hw) continue;
      if (Math.abs(py - cy) > hh) continue;
      if (!best || v.mesh.renderOrder > best.mesh.renderOrder) best = v;
    }
    return best;
  }

  dispose(): void {
    for (let i = this.cards.length - 1; i >= 0; i--) this.destroyView(i);
    if (activeHand === this) activeHand = null;
  }
}

/**
 * Mesh size of one card, in CARD-space px (the canvas is supersampled, so its
 * device size is FACE.ss times this). Sizing the quad from the canvas instead
 * of from these two numbers drew every card at 2x — measured as a hand band
 * 30.9% of the frame height where the reference measures 21.0%.
 */
const CARD_MESH_W = L.cardW + FACE.padX * 2;
const CARD_MESH_H = L.cardH + FACE.padTop + FACE.padBottom;

/** renderOrder stride per fan slot, so its rim and scrim fit either side. */
const ORDER_STRIDE = 3;
const CARD_ORDER = 100;
/** A hovered or dragged card jumps the queue so it is never clipped by the
    neighbour it is being compared against. */
const HOVER_ORDER_BUMP = 1000;

/** Radius of the rejected-play shake, in overlay px. 8px is visible at the
     hand's scale without moving the card out from under the pointer. */
const NUDGE_PX = 8;

/** The card rolls flat as it is played: 0.18 rad ~ 10 degrees, the same order
    as L.cardMaxRot (9.5), so the fan's tilt resolves instead of reversing. */
const CARD_PLAY_ROT = -0.18;
/** Committed size on the way out. */
const CARD_PLAY_SCALE = 1.12;

/* ------------------------------------------------------------------ *
 * Wiring seam
 * ------------------------------------------------------------------ */

/**
 * The Hand the app constructed.
 *
 * main.ts builds the hand before the RunController exists and hands its scene
 * to Stage, so there is no other place for a caller to get a reference from.
 * Registering here is what lets `ensureHand` be called from the render loop
 * with nothing but the run state.
 */
let activeHand: Hand | null = null;

/**
 * Idempotent hand sync — call it every frame, it rebuilds nothing when nothing
 * changed.
 *
 *   ensureHand(run.hand, run.energy, elapsed)      // main.ts frame()
 *
 * `elapsed` must be the same seconds-based clock that Hand.update() receives,
 * because the draw-in stagger is scheduled on it. Passing a hand overrides the
 * registered one, for callers that kept their own reference.
 */
export function ensureHand(
  hand: readonly CardInstance[], energy: number, now: number, owner: Hand | null = activeHand,
): void {
  owner?.ensure(hand, energy, now);
}

/** The hand the app constructed, or null before it exists. Lets a caller reach
    the view of one card (drag, legal-target rim) without threading a reference
    through the whole boot. */
export function currentHand(): Hand | null { return activeHand; }