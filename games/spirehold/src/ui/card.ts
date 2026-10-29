/**
 * card.ts — the card FACE: one painted texture per card.
 *
 * The face is "chamfer + neon", which is StS2's whole UI law: every plate in
 * its menus is a cut-corner panel with a bright cyan rim. There is not one
 * rounded corner anywhere in either game — the audit's words are "chamfer +
 * neon edge, never rounded + shadow", and the reference card in ref-sts2-1 is
 * a cut rectangle with a cyan halo hugging its silhouette.
 *
 * Placement, hover, drag and play live in hand.ts. They were split out because
 * they have a different reason to change: the fan's geometry moves when L moves,
 * and this file's colours move when BAR moves, and neither edit should have to
 * read the other half.
 *
 * MEASURED, and this is the part the previous build got wrong. reference/
 * sts2-1.jpg was sampled row by row (Chrome's decoder, 1920x1080):
 *
 *   y=828  mean L 14.0   sat 50.1%   cyan/neon 0%     <- ground, below the hand
 *   y=858  mean L 35.5   sat 61.5%   cyan/neon 5.9%   <- hand arrives
 *   y=888  mean L 62.9   sat 54.8%   cyan/neon 1.0%
 *   y=954  mean L 78.5   sat 51.2%   cyan/neon 10.6%
 *
 * and the hand's bright span runs x=359..1550, 62% of the frame. So the hand is
 * a DARK slate object with a cyan contour against a dark ground — not cream
 * cards on a table. The previous build painted the card body C.paper (V93.7),
 * 70 points above the band it sits in, and measured 2.17% blown against a
 * ~6.65% focus budget.
 *
 * Card geometry comes from `L` (300x422, banner 327 wide, badge 64 overhanging
 * the top edge — all measured off StS2's own card.tscn) and every colour from
 * `BAR` / `C`. Values with no token yet are gathered in FACE below, each with
 * the measurement that justifies it, and each is listed in TRACK-REPORT.md so
 * they can be moved into tokens.ts by whoever may edit it.
 *
 * The card is painted as one composited canvas texture rather than a stack of
 * DOM elements: a DOM card gives crisp text for free but cannot be composited
 * into a 3D screenshot at the same fidelity as the board, and cannot share the
 * world frame's exposure decisions.
 */
import { Rng } from '../core/rng';
import { BAR, C, FONT, L, RARITY_COLOR, T } from '../design/tokens';
import { cachedTexture, type SpriteKey } from '../render/sprites';
import type { CardInstance } from '../game/types';
import { t, tc } from '../i18n';
import { CARD_VALUE as CV, FACE } from './card-face';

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

/** Plaque labels resolve through the dictionary; these are the keys. */
const TYPE_LABEL: Record<CardInstance['spec']['type'], string> = {
  attack: 'cardtype.attack',
  skill: 'cardtype.skill',
  power: 'cardtype.power',
  curse: 'cardtype.curse',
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
export function cardCanvasSize(ss: number): { cw: number; ch: number } {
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
  /** BAR.textBody (#eae2d0, V90) on the card's slate body (BAR.uiPanelIn,
      V29) is a 61-point gap: inside the audit's 20-30-points-per-tier rule, and
      the reason prose is readable. C.paperInk was a deliberate workaround for a
      parchment body — with the body back on slate that workaround became the
      bug, dropping the rules text to V18 on a V29 plate. */
  body: BAR.textBody,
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

/* The same classes for zh, per the StS official glossary (block 格挡,
   weak 虚弱, burn 灼烧). Longer forms first in the split pattern so
   "无法打出" is never cut in half by a shorter alternative. */
const ZH_KIND: Record<string, RunKind> = {
  造成: 'verb', 获得: 'verb', 施加: 'verb', 抽: 'verb', 推开: 'verb', 双倍: 'verb',
  格挡: 'status', 灼烧: 'status', 虚弱: 'status', 冻结: 'status', 易伤: 'status',
  能量: 'status', 护甲: 'status',
  无法打出: 'negative', 受到: 'negative', 失去: 'negative', 消耗: 'negative',
};
const ZH_SPLIT =
  /(\d+%?|无法打出|双倍|推开|造成|获得|施加|灼烧|虚弱|冻结|易伤|格挡|能量|护甲|受到|失去|消耗|抽)/g;

function classify(word: string): RunKind {
  const low = word.toLowerCase();
  if (/^\+?\d+%?$/.test(word)) return 'number';
  if (KW_NEGATIVE.has(low)) return 'negative';
  if (KW_STATUS.has(low)) return 'status';
  if (KW_VERB.has(low)) return 'verb';
  return 'body';
}

/**
 * Split a CJK chunk around numerals and known keywords.
 *
 * Chinese carries no spaces, so the whitespace split hands the whole sentence
 * to the classifier as one token and everything would paint in body cream —
 * a hand of twelve identical grey sentences. Numbers and glossary keywords
 * are lifted out wherever they occur; the remaining prose stays body-coloured.
 */
function tokenizeCJK(part: string, out: Run[]): void {
  let last = 0;
  for (const m of part.matchAll(ZH_SPLIT)) {
    const i = m.index!;
    if (i > last) out.push({ text: part.slice(last, i), kind: 'body' });
    const kw = m[0]!;
    out.push({ text: kw, kind: /^\d/.test(kw) ? 'number' : ZH_KIND[kw] ?? 'body' });
    last = i + kw.length;
  }
  if (last < part.length) out.push({ text: part.slice(last), kind: 'body' });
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
    // CJK chunks have no word boundaries for the Latin path to peel; they get
    // their own splitter. English strings take the original path unchanged,
    // so an en card paints byte-identical runs to before.
    if (/\p{Script=Han}/u.test(part)) { tokenizeCJK(part, out); continue; }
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

/**
 * The card body: BAR.uiPanelIn, the slate plate the reference's own UI uses.
 *
 * Not parchment. StS2's cards are cut-corner slate plates with a neon contour;
 * the cream in the reference screenshot is the *table* behind them. Painting the
 * body cream put the single largest surface on the card at V93.7 against a hand
 * band at V14, which is a 70-point gap and the reason the old capture measured
 * 2.17% blown and 38.66% subject mass.
 *
 * A shallow vertical fall to BAR.plate keeps the plate from reading as one flat
 * average, and the grain is drawn from a seeded stream so a given card paints
 * the identical face on every frame the harness compares.
 */
function drawPanelBody(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, seed: string,
): void {
  // MEASURED: this ramp is what undoes the V20-40 pile-up. One flat plate put
  // 60.2% of the hand band's pixels in a single tier against the reference's
  // 14.8%, and one card's own column profile ran 13-30 from banner to foot.
  // A 16-point internal fall puts a real dark tier back at the card's foot.
  const grad = g.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, CV.faceMid);
  grad.addColorStop(CV.bodyHold, CV.faceMid);
  grad.addColorStop(1, CV.faceGround);
  g.fillStyle = grad;
  chamfer(g, x, y, w, h, c);
  g.fill();

  // Plate grain: a seeded speckle at a low alpha, kept dark. The point is to stop
  // the slab being perfectly uniform, not to add visible texture at 0.45 scale.
  const rng = new Rng(`card-grain:${seed}`);
  g.save();
  chamfer(g, x, y, w, h, c);
  g.clip();
  g.globalAlpha = 0.07;
  g.strokeStyle = BAR.hudBarEdgeHi;
  g.lineWidth = 1;
  for (let i = 0; i < 180; i++) {
    const px = x + rng.next() * w;
    const py = y + rng.next() * h;
    const len = 3 + rng.next() * 8;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + (rng.next() - 0.5) * len, py + (rng.next() - 0.5) * len);
    g.stroke();
  }
  g.restore();
}

/**
 * The cost badge: a chamfered hexagonal plate overhanging the card's top edge.
 *
 * The old badge was a green sphere with a green numeral. Both were wrong twice
 * over. The sphere is not in the UI law — the law is "chamfer + neon, never
 * rounded + shadow" — and the numeral was C.energyNumeral green sitting on a
 * green radial gradient, i.e. the badge had almost no internal contrast and the
 * single number a player reads first was the least legible thing on the card.
 *
 * StS2's cost badge is a cut-corner plate in the card's own accent, with a
 * near-white numeral keyed by a dark outline. That is what this draws: the
 * numeral now measures ~90 points against a ~35 plate, which is the 20-30-point
 * tier rule the audit actually asks for.
 */
function drawCostBadge(
  g: CanvasRenderingContext2D, cx: number, cy: number, r: number, value: number,
  accent: string, ss: number,
): void {
  // Hexagonal, flat-topped: four cut corners on a wide hexagon reads as the
  // StS badge at 0.45 screen scale, where a circle reads as a sphere.
  const flat = r * 0.62;
  // The badge falls to the card's dark tier, not to BAR.plate: the orb
  // overhangs the top edge, so its foot is the one place on the card where
  // the ground tier is seen against the battlefield rather than against the
  // body, and it has to be the same slate the body ends on.
  const grad = g.createLinearGradient(cx, cy - r, cx, cy + r);
  grad.addColorStop(0, accent);
  grad.addColorStop(1, CV.faceGround);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(cx - flat, cy - r);
  g.lineTo(cx + flat, cy - r);
  g.lineTo(cx + r, cy - flat * 0.55);
  g.lineTo(cx + r, cy + flat * 0.55);
  g.lineTo(cx + flat, cy + r);
  g.lineTo(cx - flat, cy + r);
  g.lineTo(cx - r, cy + flat * 0.55);
  g.lineTo(cx - r, cy - flat * 0.55);
  g.closePath();
  g.fill();

  // Contour in the plate's own dark edge, never black — the audit's rule.
  g.strokeStyle = CV.faceGround;
  g.lineWidth = Math.max(1.5 * ss, r * 0.09);
  g.stroke();

  // Near-white numeral on a dark keyline. The keyline is what makes a light
  // numeral survive a saturated plate: without it the digit's edge dissolves
  // into the accent wherever the two values converge.
  g.font = fontOf(T.cardCost, FONT.impact, ss * 0.72);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 3 * ss;
  g.strokeStyle = BAR.textOutline;
  g.strokeText(String(value), cx, cy + r * 0.04);
  g.fillStyle = BAR.textBody;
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
  const { cw, ch } = cardCanvasSize(ss);
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const g = cv.getContext('2d')!;
  const spec = card.spec;
  const accent = TYPE_COLOR[spec.type];
  // Display strings resolve through the dictionary; the spec keeps its
  // canonical English as both the data and the fallback (see i18n/tc).
  const name = tc(`card.${spec.id}.name`, spec.name);
  const rules = tc(`card.${spec.id}.text`, spec.text);
  const flavor = spec.flavor ? tc(`card.${spec.id}.flavor`, spec.flavor) : '';
  const typeLabel = t(TYPE_LABEL[spec.type]);

  const x = FACE.padX * ss;
  const y = FACE.padTop * ss;
  const w = L.cardW * ss;
  const h = L.cardH * ss;
  const c = BAR.uiCorner * ss;
  /** Card-space px -> device px. */
  const sc = (v: number): number => v * ss;

  g.clearRect(0, 0, cw, ch);
  g.lineJoin = 'miter';

  // --- body: a dark panel, then the neon rim, then the inner contour ---
  //
  // The old body was parchment (C.paper, V93.7). MEASURED against
  // reference/sts2-1.jpg the hand sits at mean L 14 over its dark ground and the
  // card faces are slate plates with a cyan contour — the reference's card band
  // measures L 14.0 at y=828 rising to 35.5 by y=858, and its cream is the
  // *frame's* parchment, not the card's. A card body painted at V93.7 is 70 points
  // above everything around it, which is what made every capture read as a row of
  // white slabs and blew the focus budget.
  g.save();
  g.shadowColor = `rgba(0,0,0,${L.cardDropShadow / 100})`;
  g.shadowBlur = 18 * ss;
  g.shadowOffsetY = 6 * ss;
  drawPanelBody(g, x, y, w, h, c, spec.id);
  g.restore();

  const neon = sc(FACE.neonPx);
  g.strokeStyle = BAR.neon;
  g.lineWidth = neon;
  chamfer(g, x + neon / 2, y + neon / 2, w - neon, h - neon, c - neon / 2);
  g.stroke();

  // The inner contour is the card's lit edge: it is one tier above the plate,
  // which is what stops the neon and the body reading as one flat outline.
  const inner = sc(FACE.innerPx);
  g.strokeStyle = CV.faceLift;
  g.lineWidth = inner;
  chamfer(g, x + neon + inner / 2, y + neon + inner / 2, w - 2 * neon - inner, h - 2 * neon - inner, c - neon - inner / 2);
  g.stroke();

  // --- header plaque, deliberately wider than the card ---
  const bw = L.cardBannerW * ss;
  const bx = x + (w - bw) / 2;
  const by = y + sc(FACE.bannerY);
  const bh = sc(FACE.bannerH);
  // The banner is the card's widest plaque (327 vs a 300 body) and its largest
  // flat surface, so it carries the plate tier outright: a top-lit ramp rather
  // than one fill, because a 34px band of one value reads as a pasted label.
  const bg = g.createLinearGradient(0, by, 0, by + bh);
  if (spec.type === 'curse') {
    bg.addColorStop(0, CV.faceGround);
    bg.addColorStop(1, BAR.plate);
  } else {
    bg.addColorStop(0, CV.faceLift);
    bg.addColorStop(CV.bannerHold, CV.facePlate);
    bg.addColorStop(1, CV.faceGround);
  }
  g.fillStyle = bg;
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
  g.strokeText(name, x + w / 2, by + bh / 2 + ss);
  // Gold, not body cream. MEASURED: in the reference the card titles carry the
  // frame's own gold (BAR.textGold), which is what separates a name from the
  // rules text below it at hand scale. Both were BAR.textBody, so the title and
  // the prose were the same value and the card had no hierarchy at the top.
  g.fillStyle = spec.type === 'curse' ? C.textDim : BAR.textGold;
  g.fillText(name, x + w / 2, by + bh / 2 + ss);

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
  // The matte behind the painting sits one tier above the body's foot so the
  // window reads as an inset lit well rather than a hole cut in the card.
  const matte = g.createLinearGradient(0, ay, 0, ay + ah);
  matte.addColorStop(0, CV.facePlate);
  matte.addColorStop(CV.artHold, CV.faceMid);
  matte.addColorStop(1, CV.faceGround);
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
  g.fillStyle = CV.faceLift;
  g.globalAlpha = 0.55;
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
  // The type plaque is a saturated tab, so it keeps its own colour; only its
  // contour moves to the card's dark tier so the trapezoid keeps an edge when
  // the tab colour happens to sit close to the window behind it.
  g.fillStyle = TYPE_TAB[spec.type];
  trapezoid(g, tx, ty, tw, th, sc(FACE.typeSlant));
  g.fill();
  g.strokeStyle = CV.faceGround;
  g.lineWidth = ss;
  g.stroke();

  g.fillStyle = BAR.textBody;
  g.font = fontOf(T.cardType, FONT.body, ss);
  g.letterSpacing = `${parseFloat(T.cardType.tracking) * ss}px`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(typeLabel, tx + tw / 2, ty + th / 2 + ss);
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

  // --- the text plate, then the rules text run by run ---
  //
  // MEASURED, and this is the second half of the V20-40 pile-up fix. The body's
  // own ramp is what the rules text sits on, and with nothing between them a
  // per-row scan of the hand band found the lower 100px of every card — a third
  // of its height — running 80-95% inside V20-40. The art window directly above
  // was already at V40-60 (53-70% of its pixels), so the card had a bright
  // middle and a dead foot.
  //
  // The plate is an inset panel at the card's mid tier, chamfered like
  // everything else and sitting directly on the card, so the face reads as three
  // stacked tiers rather than as a slab with a picture in it.
  const tpY = ay + ah + 4 * ss;
  const tpH = h - (tpY - y) - 10 * ss;
  const tpW = L.cardTextW * ss + 10 * ss;
  const tpX = x + (w - tpW) / 2;
  const tpGrad = g.createLinearGradient(0, tpY, 0, tpY + tpH);
  tpGrad.addColorStop(0, CV.faceMid);
  tpGrad.addColorStop(1, CV.facePlate);
  g.save();
  chamfer(g, tpX, tpY, tpW, tpH, c * 0.4);
  g.clip();
  g.fillStyle = tpGrad;
  g.fillRect(tpX, tpY, tpW, tpH);
  // A lit top edge, mirroring the window's own specular. This is what puts a
  // V60-80 tier BELOW the art window, where the reference has one: our p90
  // measured 49.6 against its 72.5, i.e. the cards had no lit edge anywhere
  // below the painting.
  g.fillStyle = CV.faceLift;
  g.globalAlpha = 0.7;
  g.fillRect(tpX, tpY, tpW, 2 * ss);
  g.globalAlpha = 1;
  g.restore();
  g.strokeStyle = CV.faceGround;
  g.lineWidth = sc(1.5);
  chamfer(g, tpX, tpY, tpW, tpH, c * 0.4);
  g.stroke();

  g.font = fontOf(T.cardBody, FONT.body, ss);
  const textW = L.cardTextW * ss;
  const textX = x + (w - textW) / 2 + 5 * ss;
  // 14px below the window, not 8: the type plaque is 22 tall and flush inside
  // the window's foot, and at 8 the first rules line touches it.
  const textY = ay + ah + 14 * ss;
  const lines = wrapRuns(g, tokenize(rules), textW - 10 * ss);
  drawRuns(g, lines.slice(0, FACE.maxLines), textX, textY, sc(FACE.lineH));

  // --- flavour, italic, at the foot ---
  if (flavor && lines.length <= 3) {
    g.save();
    g.font = fontOf(T.cardFlavor, FONT.italic, ss);
    g.fillStyle = BAR.textBody;
    g.globalAlpha = FACE.flavorAlpha;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const fl = wrapText(g, flavor, textW - 8 * ss).slice(0, 2);
    fl.forEach((ln, i) => {
      g.fillText(ln, x + w / 2, y + h - 40 * ss - (fl.length - 1 - i) * 13 * ss);
    });
    g.restore();
  }

  // --- cost badge, overhanging the top-left corner ---
  drawCostBadge(g, x + sc(FACE.orbX), y + sc(FACE.orbY), (L.cardOrb / 2) * ss, card.cost, accent, ss);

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
    g.fillStyle = CV.faceGround;
    g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
    g.restore();
  }

  return cv;
}

/* ------------------------------------------------------------------ *
 * Compatibility re-exports
 *
 * main.ts imports `Hand` from './ui/card' and this track is not allowed to edit
 * main.ts. Rather than thread a second import path through the boot, the hand's
 * public surface is re-exported here so the existing import keeps resolving.
 *
 * This is a facade, not a cycle: hand.ts imports the painter from this module,
 * and this module re-exports the hand's types and functions. The bindings below
 * are `export ... from`, which does not evaluate the importing module, so the
 * cycle resolves at runtime in one pass.
 * ------------------------------------------------------------------ */

export { FACE } from './card-face';
export { Hand, ensureHand, currentHand } from './hand';
export type { CardView } from './hand';