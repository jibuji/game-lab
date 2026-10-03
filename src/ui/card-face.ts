/**
 * card-face.ts — the measured numbers that describe one card face.
 *
 * These live in their own module because BOTH halves of the card need them and
 * one half needs the other:
 *
 *   card.ts (the painter)  -> needs FACE
 *   hand.ts (the placement)-> needs FACE, and needs paintCard from card.ts
 *   card.ts -> re-exports Hand from hand.ts so main.ts's existing import path
 *              keeps resolving without editing main.ts
 *
 * That re-export makes card.ts <-> hand.ts a real runtime cycle. Anything one of
 * them reads at module top level lands in the temporal dead zone, which is how
 * `CARD_MESH_H = L.cardH + FACE.padTop + FACE.padBottom` used to throw
 * "Cannot access 'FACE' before initialization" on boot while `tsc --noEmit`
 * stayed silent: the cycle is legal TypeScript, it is only fatal at runtime.
 *
 * FACE is pure data with no imports, so it is the natural leaf. Moving it here
 * puts a third module at the top of the dependency graph and the cycle is gone.
 * Nothing is re-exported from here: both halves import it directly, so there is
 * exactly one definition and no facade to get wrong.
 *
 * None of these has a token yet. All are measured against the 300x422 body that
 * L already carries, so they are gathered in one block that can be moved into
 * tokens.ts wholesale.
 */
export const FACE = {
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
      the matte behind them.
      MEASURED, two passes: at 1.25 the window measured 2.17% blown against a
      focus budget of ~6.65%, because the paint sat at 0.41-0.66 *surrounded by
      cream*, and the cream edge of every window was what actually clipped. With
      the body on slate the window's own contrast does the work, so 1.18 puts the
      paint at 0.39-0.63 — still inside BAR.tierSubject [40,70] — with p90 clear
      of the clip knee. */
  artGain: 1.18,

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

/**
 * The card's OWN value ladder.
 *
 * MEASURED, and this block exists because two earlier passes got the card's
 * brightness wrong in opposite directions, each time by trusting a number in a
 * comment instead of reading the reference:
 *
 *   1. The card body was C.paper (V93.7) on the theory that StS cards are
 *      cream. In reference/sts2-1.jpg they are not: the hand's cards measure a
 *      mean L of 30.5, and the cream belongs to the *table*.
 *   2. That over-correction pushed the body to BAR.uiPanelIn (V29) falling to
 *      BAR.plate (V10), which measured 60.2% of the hand band's pixels
 *      stranded in V20-40 — a 45.4-point pile-up against the reference's
 *      14.8%. The cards were no longer too bright; they were FLAT. One card's
 *      own column profile ran 13-30 from its title banner to its foot.
 *
 * So the fix is not "make it brighter", it is "give it the four tiers". These
 * are card-local on purpose: BAR is shared with the battlefield, and the
 * battlefield has its own (already failing, pre-existing) tier problems that
 * this track must not touch. Everything here is inside one card.
 *
 * Measured target, reference/sts2-1.jpg hand band:
 *   V buckets 35.9 / 14.8 / 20.1 / 14.6 / 14.5   meanL 30.5   meanV 42.7
 *
 * and each surface below is assigned the tier it should land in. The tiers
 * obey the audit's 20-30-point rule by construction:
 *
 *   faceGround  V 11  the deepest slate: the foot of the body ramp, the veil,
 *                       and the card's own drop side
 *   faceMid     V 27  the body plate's main tone, 16 above the ground
 *   facePlate   V 46  the banner / type plaque / window matte — the card's
 *                       largest structured surface, and the tier the
 *                       reference spends 20.1% of its hand on
 *   faceLift    V 62  one specular above facePlate: lit top edges only, never
 *                       a whole surface, or the 5% focus budget goes with it
 *   faceHot     V 88  numerals, the title glyphs, the rarity gem — the only
 *                       tier allowed above V70
 */
export const CARD_VALUE = {
  /** Deepest slate on the card: the body's lower gradient stop. */
  faceGround: '#1c2331',
  /** Body plate mid tone. The card's dominant surface. */
  faceMid: '#33475c',
  /** Structured surfaces: banner fill, type plaque, art-window matte. */
  facePlate: '#54687f',
  /** One specular above facePlate: lit top edges, never a full surface. */
  faceLift: '#7d8fa4',
  /** Focus tier: the cost numeral and the title glyphs. */
  faceHot: '#e8e2d0',
  /** The body ramp holds faceMid to `bodyHold` of the card's height before
      falling to faceGround, so the dark tier is a foot rather than a wash. */
  bodyHold: 0.55,
  /** The art window's matte ramp. Tighter than the body's: the painting sits
      on it, and a strong ramp underneath would fight the art for the eye. */
  artHold: 0.62,
  /** The banner's own ramp: lit at the top, falling to facePlate at its foot,
      which is what gives the widest plaque on the card a readable edge. */
  bannerHold: 0.42,
} as const;
