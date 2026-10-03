// The run's HUD: top bar (pause, 2x, round, coins), combo, hero HP under the hero, skill cards, game over + revive, and the progress board.
// Aim is a full-screen pad: pointer down / move / up go to the body as normalized screen points (scripts/game.js unprojects them).
// Phone-first: every panel crossing the rail's rows stops at calc(rail inset + 24px) from the right edge.
import { project } from "./lib/board.js";
import { CARDS } from "./lib/cards.js";
import { PIECES, WAVE } from "./lib/progress.js";
import { LEVEL_EN, CARDS_EN } from "./lib/i18n.js";

const REVIVE_S = 8;          // the revive window, seconds
const REROLL_COST = 60;      // mirrors tuning.yml rerollCost
const RAIL = "var(--spawn-chrome-reservation-right-inset, 50px)";
// the tutorial strip owns a reserved lane at the very bottom of the screen; the hero status plate is
// clamped to stay above whatever height that lane currently takes (see clampBottom / tidyTick)
const HINT_LANE_BOTTOM = 10;

// one icon set: a rounded tile in the card's colour, a white glyph with an ink outline
const G = (d) => `<path d="${d}" fill="#fff" stroke="#1d2340" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
const ICONS = {
  pierce: { bg: "#f39a2b", svg: G("M24 5c6 5 8 11 8 17v15H16V22c0-6 2-12 8-17z") + `<path d="M16 37h16v6H16z" fill="#ffd23f" stroke="#1d2340" stroke-width="2.6" stroke-linejoin="round"/>` + `<path d="M20 22h8" stroke="#1d2340" stroke-width="2.6" stroke-linecap="round"/>` },
  burn: { bg: "#ef4444", svg: G("M24 4c2 8 12 12 12 24a12 12 0 0 1-24 0c0-6 3-9 5-12 1 4 3 6 5 6-1-7 0-12 2-18z") + `<path d="M24 26c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-5 5-10z" fill="#ffd23f"/>` },
  rocket: { bg: "#c0395a", svg: G("M34 6c4 0 8 0 8 0s0 4 0 8c0 8-7 15-14 20l-8-8C25 19 26 6 34 6z") + G("M14 26l6 0-6 8-6-2zM22 34v6l8-6-2-6z") + `<circle cx="32" cy="16" r="3.5" fill="#6ec6ff" stroke="#1d2340" stroke-width="2.4"/>` + `<path d="M14 36l-6 6" stroke="#ffd23f" stroke-width="4" stroke-linecap="round"/>` },
  vigor: { bg: "#22b35e", svg: G("M24 41S7 30 7 18a8.5 8.5 0 0 1 17-3 8.5 8.5 0 0 1 17 3c0 12-17 23-17 23z") + `<path d="M24 19v12M18 25h12" stroke="#22b35e" stroke-width="4" stroke-linecap="round"/>` },
  strong: { bg: "#16a3a0", svg: G("M24 5l15 5v12c0 10-7 17-15 21-8-4-15-11-15-21V10z") + `<path d="M17 24l5 5 9-10" fill="none" stroke="#16a3a0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` },
  power: { bg: "#f5b50e", svg: G("M28 4L10 27h11l-3 17 20-25H27z") },
  multi: { bg: "#3b82f6", svg: `<path d="M24 40V26M24 26L12 12M24 26L36 12M24 26V8" stroke="#fff" stroke-width="3" stroke-dasharray="3 3"/>` + [[24, 40, 6], [12, 11, 5], [24, 8, 5], [36, 11, 5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="#1d2340" stroke-width="2.6"/>`).join("") },
  crit: { bg: "#ff6a2a", svg: G("M24 3l5 12 12-5-6 12 11 5-12 4 4 12-11-7-6 11-3-12-12 3 7-10-9-8 12-1-2-12 10 8z") + `<circle cx="24" cy="24" r="5" fill="#ff6a2a"/>` },
  heal: { bg: "#34c46a", svg: G("M18 6h12v12h12v12H30v12H18V30H6V18h12z") },
};
const icon = (id, size = 48) => {
  const k = ICONS[id];
  if (!k) return `<div class="ic" style="width:${size}px;height:${size}px;background:#8aa0c8;font-size:${size * 0.55}px">${CARDS[id]?.icon ?? "?"}</div>`;
  return `<div class="ic" style="width:${size}px;height:${size}px;background:${k.bg}"><svg viewBox="0 0 48 48" width="${size * 0.78}" height="${size * 0.78}">${k.svg}</svg></div>`;
};
// pixel-styled glyphs for chrome that used to fall back to color emoji (one visual language, Silkscreen + ink outlines)
const SW = `stroke="#1d2340" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
// P9-r7 · the trophy, redrawn heavier. The R6 blind read it as "small and pale next to the gold ?", and a
// 6x crop of the pair says why: the old mark filled ~22% of its box with thin gold shapes and carried an
// ink outline in #1d2340 — the SAME colour as the key it sits on, so the outline was a no-op and the
// silhouette was the gold alone. The shapes are now wider and the highlight is a solid cream bar instead
// of a 2.6-unit cross that turned to noise at key size. Same construction as before (one 48-unit viewBox,
// 2.6/48 ink), so the R6 ink-ring measurement still applies.
const trophySvg = (size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 48 48"><path d="M13 8h22v11c0 6.5-4 11.5-11 11.5s-11-5-11-11.5z" fill="#ffd23f" ${SW}/><path d="M13 11H6v4c0 4 2.4 6.6 5.5 7.2M35 11h7v4c0 4-2.4 6.6-5.5 7.2" fill="none" ${SW}/><path d="M20 30h8v6h-8zM11 36h26v5H11z" fill="#f0a300" ${SW}/><path d="M19 13h5v11h-5z" fill="#fff8d8"/></svg>`;
// P9-r6 · the help "?", drawn instead of typed. It used to be <span style="font-size:24px">?</span> — a
// text glyph, so its weight, its curve and its size were whatever the HUD font happened to render at 24px,
// with no relation to the trophy 24px away. Now it is the same mark in the same language: one 24x24 box,
// one 0 0 48 48 viewBox, and the same 2.6/48 ink ring the trophy strokes its shapes with (measured on
// screen: the trophy's ring is 1.25px, this one's is 1.30px). The hook is one path stroked twice — a fat
// ink pass with a white core over it — which is the only way to keep a constant ring around a curve of
// varying curvature; the dot is the same idea as two concentric discs. The hook starts at 10 o'clock, not
// 9: started at 9 the two terminals ended 2.4 units apart and the mark read as a closed "e".
const Q_INK = 8.4, Q_CORE = 3.2, Q_DOT_R = 4.3, Q_DOT_CORE = 1.7;
const Q_HOOK = "M16.64 15.25A8.5 8.5 0 0 1 32.5 19.5c0 4-3.5 5.5-8.5 6";
// P9-r7 · the two round-key marks come back to the SAME size tier after the R6 blind read the trophy as
// "small and pale next to the gold ?". 24px in a 48px key is 50%; 26px is 54% and both marks move
// together, so "same size" survives the change (measured: both mark boxes go 24x23 / 24x24 -> 26x25 /
// 26x26, coverage 72.0% / 73.3% -> within 1.5 points of each other). The residual difference in measured
// weight is polarity, not mass: a gold mark on an ink key and an ink mark on a gold key cannot have the
// same mean contrast, and the numbers are reported rather than tuned away (docs/logs/P9-r7.md §3).
const helpQSvg = (size = 26) => `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">`
  + `<path d="${Q_HOOK}" fill="none" stroke="#1d2340" stroke-width="${Q_INK}" stroke-linecap="round"/>`
  + `<path d="${Q_HOOK}" fill="none" stroke="#fff" stroke-width="${Q_CORE}" stroke-linecap="round"/>`
  + `<circle cx="24" cy="36" r="${Q_DOT_R}" fill="#1d2340"/><circle cx="24" cy="36" r="${Q_DOT_CORE}" fill="#fff"/></svg>`;
const crownSvg = (size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 48 48"><path d="M8 34L5 12l11 7 8-13 8 13 11-7-3 22z" fill="#ffd23f" ${SW}/><path d="M8 34h32v6H8z" fill="#f0a300" ${SW}/></svg>`;
const closeGlyph = `<span style="display:block;transform:translateY(-1px)">✕</span>`;

const CSS = `<style>
/* P9-r4 · one container language, one control size.
   Before this round the HUD carried five different container fills (#1d2340b8 / c0 / c8 / e8 / a8),
   four ring colours, three drop-shadow depths and four control heights (32 / 38 / 44 / 46px), so the
   blind review read "three diameters in one row" and "a half-transparent trophy key" off a control bar
   that was in fact the same three components spelled three ways. One token per property ends that:
   every HUD box is the same opaque ink, the same 2px white ring, the same 3px hard drop, the same pill
   radius, and every top-bar control is the same outer size. */
#hud{--ctl:48px;            /* the one size of every top-bar control, ring included — 48px on every input
                               type, touch included: the old pointer:coarse bump pushed row 2's bottom to
                               safeTop+120, which ran 6px into the BOSS bar's safeTop+114 on a 390 phone
                               (measured: r4.bossVsRow2 in docs/shots/p9-r4/run-boss-phone.json) */
     --plate:#1d2340;       /* container fill — fully opaque: the world never shows through a HUD box */
     --plate-drop:0 3px 0 #0b1030a0;
     --plate-radius:999px;
/* P9-r7 · the ring is a FUNCTION of the background, not a constant. R6 shipped one hard-coded ring,
   #d6d7dd, on every container in the HUD. The R6 blind then measured the two bottom chips against the
   light road and got dE 0.0 on the dark one — the ring and the road are the same three channels, so
   the ring was not "subtle", it was absent — and 6.2 on the green one, on all four sides. The top bar
   survived the same measurement only because R6 had also put a dark backdrop under it: its ring was
   safe there because of a scrim, not because of a rule. A ring rule that needs a backdrop to hold is
   not a rule; it is a scrim with extra steps.
   So: ONE token, THREE values, and the pixels choose. Every container is var(--ring); ringSample()
   below reads the band just outside each control and decides which value the pixels can live with.
   The light candidate is R6's own ring, unchanged, so every scene R6 already passed is bit-identical
   unless the background forces the other value. The dark one is #2e3370 — a deep indigo navy, and a
   MEASURED choice, twice over:
     * Lightness. The two candidates' own L* are 86.45 (the light ring composited on --plate) and 24.10,
       so a neutral backdrop ties them at L* 55.3 — and 55 is the switch the sampler uses, on the light
       side of the tie, because the light branch is the one that has to stay on top of the bar.
     * Chroma. The first attempt was #0b1030 (L* 5.44) and it was wrong in a way only a pixel could say:
       the road carries painted lane markings, and one of them runs 4px from the HP chip's left edge,
       where a near-black ring scored dE 11.5. A lightness-matched but deeper-chroma navy is the fix —
       the marking is a desaturated teal (Lab ~29, -1, -14) and the ring's own b* is what separates the
       two, not its L*. #2e3370 measures 29.1 against that marking, 73.0 against the road, 32.9 against a
       dark seam, and 21.8 against its OWN plate fill, so the rim is visible as a rim as well as safe.
     
   P9-R8 · THE THIRD CANDIDATE, and why it is gold and not a mid grey.
   R7 closed with two chips it could not fix: on the boss frame the HP chip's rim read dE 9.31 (2208) and
   9.66 (390), against a purple warning strip and a zebra crossing at the same time. R7's own note is the
   right one — no single 2px colour lives there: on the same pixels the light candidate scored 3.3 and the
   dark one 5.5. R7 built a third candidate, a pale periwinkle at L* 57, and REJECTED IT ON SIGHT because
   it read washed out. So the open question was never "add a mid tone", it was "what KIND of mid tone", and
   the pixels answer it. The band under the chips is not two poles, it is an unsaturated grey/teal
   CONTINUUM: L* 3.8..93.9 across four real bands and 169k pixels (docs/shots/p9-r8/band-*.json). A
   candidate in the MIDDLE of that continuum in LIGHTNESS has a crossing at its own lightness somewhere,
   always. Measured on the shell the acceptance is actually written in, at almost identical lightness:
       #7d88a8  L* 56.9  C* 18.5   worst  4.3   <- neutral: the worst possible seat on that continuum
       #b0b6c4  L* 74.0  C*  7.8   worst  4.5   <- neutral again, the same result
       #c9973a  L* 65.6  C* 55.0   worst 58.0   <- chromatic
       #c08a2e  L* 61.3  C* 55.9   worst 59.8   <- chromatic, darker, and the one shipped
   CHROMA is the lever, not lightness — which is also why R7's candidate read washed out AND scored badly
   at the same time. Those were not two independent problems; they were the same one. #c08a2e is the run's
   own gold family (--gold #ffc21a, the coin, the crown, the level chip), it measures dE 87.5 against its
   own plate so the rim still reads AS a rim, and it is the only tier that clears the boss crossing.
   It is the FALLBACK tier and not a replacement: ringSample() keeps R7's two candidates as the answer and
   only reaches for gold when neither of them is readable on the band in front of it (RING_FLOOR below). */
     --plate-ring:2px solid rgba(255,255,255,.82);
     --plate-ring-dark:2px solid #2e3370;
     --plate-ring-gold:2px solid #c08a2e;
     --ring:var(--plate-ring);
/* P9-r6 · one spacing scale, three tiers, and the top bar uses ONE of them.
   The R5 blind read the benchmark's own top bar and called its 26px gap an outlier against its 12px
   rhythm. Our bar had the same disease with different numbers: every gap was 8px except the 22px between
   the speed key and the wave plate (an 8px flex gap plus a 14px margin nobody could explain), and the
   row-to-row gap was 4px, a value that belongs to neither tier. So the scale is stated once here:
     --sp       8px  control to control inside a row, AND row to row  (the top bar: this one value only)
     --sp-chip  5px  inside one chip: its icon against its label       (the TIGHT tier)
     --sp-group 16px chip to chip inside a grouped cluster            (the WIDE tier)
   The two bottom chips are two groups of one idea each — "how many shots" and "how much life" — so they
   get the wide tier between them and keep the tight tier inside. Two tiers, 3.2x apart, by construction
   rather than by nudging a number until two capsules stop touching. */
     --sp:8px;
     --sp-chip:5px;
     --sp-group:16px;
/* P9-r6 · the top bar's backdrop. A narrow fade from the HUD's own ink at the screen edge to nothing by
   the time the second row ends: no band, no edge, and it is the first thing the HUD paints so it sits
   UNDER every control and UNDER nothing else. It is deliberately dark and narrow rather than a wide pale
   wash — the controls are ink plates with a white ring, so what they need behind them is less light, and
   the vignette/damage-flash layers stay BELOW #hud-host (z 4 vs 5) so a hit still reads on the bar. */
     --scrim-ink:rgba(11,16,48,.5);
     --scrim-hold:calc(var(--ctl) * 2 + var(--sp) + 14px);
                              /* held until the second row's bottom edge PLUS the 14px band that anything
                                 is ever measured across. R6 held to 74%, which was the second row's bottom
                                 edge and nothing more, so the ring band under that row was still inside the
                                 fade. Measured on the R7 build before this change, the language chip's band
                                 read mean L* 63.7 spread over 28.3..89 while the rest of the bar read a flat
                                 51.0: one control of seven was the only place on the bar where the backdrop
                                 was not flat, and it is the exact control the R6 blind charged at dE 18.4. */
     --scrim-h:calc(var(--ctl) * 2 + var(--sp) + 40px);}
                              /* R6's own footprint, kept to the pixel: 48*2 + 8 + 40 = 144px on every
                                 viewport. The fade got shorter and the plateau got longer; the screen the
                                 scrim covers did not grow by a single pixel. */
#hud{--ink:#1d2340;--red:#ff2d2d;--gold:#ffc21a;--green:#2fc265;--blue:#3b82f6;--panel:#f3f7ff;color:#fff;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation;font-weight:700}
/* P9-r8 · the menu's controls are real <button>s now, so the UA's button styling has to be taken back
   before the components below can be the single source of truth. font:inherit is the load-bearing part:
   a button does not inherit its font, so without it the resume and no-thanks keys would render in the
   UA default while every div around them rendered in the HUD's — one control, two typefaces, and a 15px
   line quietly becoming 13.33px. Everything else here is what the UA adds that a div never had. */
#hud button{font:inherit;color:inherit;text-align:inherit;padding:0;background:none;border:0;border-radius:0;box-shadow:none;appearance:none;-webkit-appearance:none;line-height:inherit}
#hud button:disabled{cursor:default}
/* the underline link-style control (no thanks, the progress board close): a button with no chrome */
#hud .lnkbtn{background:none;border:0;box-shadow:none;text-decoration:underline;cursor:pointer}
/* the leaderboard level stepper: two small square keys flanking my rank */
#hud .navstep{background:#fff;border:2px solid #d5e0f3;border-radius:8px;cursor:pointer;padding:2px 10px;font-size:14px;color:var(--ink);min-width:34px}
#hud .stroke{text-shadow:-2px -2px 0 var(--ink),2px -2px 0 var(--ink),-2px 2px 0 var(--ink),2px 2px 0 var(--ink),0 -2px 0 var(--ink),0 2px 0 var(--ink),-2px 0 0 var(--ink),2px 0 0 var(--ink),0 4px 0 var(--ink)}
#hud .stroke-s{text-shadow:-1.5px -1.5px 0 var(--ink),1.5px -1.5px 0 var(--ink),-1.5px 1.5px 0 var(--ink),1.5px 1.5px 0 var(--ink)}
/* ink ring measured as a share of the type, not a fixed px: one rule then serves every size instead of
   reading 4.2% of a 48px digit and 9.1% of a 22px one (P9-r4 — the "two fonts" complaint in the R3 blind) */
#hud .inkstroke{--sk:.075em;text-shadow:calc(var(--sk)*-1) calc(var(--sk)*-1) 0 var(--ink),calc(var(--sk)*1) calc(var(--sk)*-1) 0 var(--ink),calc(var(--sk)*-1) calc(var(--sk)*1) 0 var(--ink),calc(var(--sk)*1) calc(var(--sk)*1) 0 var(--ink),0 calc(var(--sk)*-1) 0 var(--ink),0 calc(var(--sk)*1) 0 var(--ink),calc(var(--sk)*-1) 0 0 var(--ink),calc(var(--sk)*1) 0 0 var(--ink)}
/* P9-r5 · the wave readout as ONE type specification, and the HUD's place in the paint order.
   Four numbers, all measured (docs/logs/P9-r5.md §1):
     family   already one  — Silkscreen for both parts, verified glyph-by-glyph against the fallback stack
     baseline already one  — both at y=50.00, spread 0.00px (the R3 "baselines differ" note described the
                               older bare-glyph build; R4's flex baseline alignment already fixed it)
     size     32 / 19 = 1.684 — a non-integer ratio, and the only reason the em-based ink read as "two fonts"
     ink      2.40px on the 1, 1.43px on /30 — 1.68x, THE defect. .inkstroke scales its ring in em
                               (--sk:.075em), so a size step silently becomes a weight step.
   The fix states the type once and stops deriving it: ONE ink weight in absolute px for both parts, and a
   4:3 size step instead of 1.684. The step has to stay modest because Silkscreen's digits are narrow — at
   19px the "0" is 8.8px wide with a ~2px counter, and a 2px ring already eats most of it, so an absolute
   ink any heavier forces both parts up to a single size and throws the hierarchy away.
   P9-r7 · that answer was half right and the R6 blind said so: equal ink bought token consistency
   and spent the hierarchy. Measured off the R6 frame, the "1" stands 20px tall and "/30" 15px —
   1.33:1 — so "which wave am I on" no longer reads as the primary number, while the benchmark's own
   readout sits at 2.33:1 and was praised for exactly that. The brief asks for equal stroke AND a
   visible step, so the stroke stays absolute and equal (2px on both parts: R4/R5's win, not being
   traded away here) and the step is bought back from the SIZE — 32 : 20 = 1.60:1, with the large
   digit left at the 32px R5 already approved. Shrinking the small half instead of growing the large
   one is the deliberate half of the trade: the plate's height is half of the BOSS-bar coupling that
   local/index.html pins with !important, so a larger digit would have meant moving two rows P11
   owns. At 20px the counters are untouched anyway — the 2px ink is drawn outside the glyph. */
#hud .waveplate{--wfs:32px;--wfs-sub:20px;--ink-w:2px;  /* 32 : 20 = 1.60:1; one 2px ink for both parts (P9-r7) */
     display:flex;align-items:center;justify-content:center;box-sizing:border-box;height:var(--ctl);
     padding:6px 15px 6px 13px;background:var(--plate);border:var(--ring);border-radius:var(--plate-radius);
     box-shadow:var(--plate-drop);line-height:1;white-space:nowrap}
/* the two parts live in ONE inline run: a single line box gives them one baseline by construction,
   instead of asking flex baseline alignment to line up two different font sizes by hand */
#hud .waverun{line-height:1;letter-spacing:0;white-space:nowrap}
#hud .waveplate .wave-n{font-family:inherit;font-weight:inherit;font-style:normal;font-size:var(--wfs);letter-spacing:0}
#hud .waveplate .wave-s{font-family:inherit;font-weight:inherit;font-style:normal;font-size:var(--wfs-sub);letter-spacing:0}
#hud .waveplate .wave-n,#hud .waveplate .wave-s{color:#fff;-webkit-text-stroke:0;
     text-shadow:calc(var(--ink-w)*-1) calc(var(--ink-w)*-1) 0 var(--ink),calc(var(--ink-w)*1) calc(var(--ink-w)*-1) 0 var(--ink),
       calc(var(--ink-w)*-1) calc(var(--ink-w)*1) 0 var(--ink),calc(var(--ink-w)*1) calc(var(--ink-w)*1) 0 var(--ink),
       0 calc(var(--ink-w)*-1) 0 var(--ink),0 calc(var(--ink-w)*1) 0 var(--ink),
       calc(var(--ink-w)*-1) 0 0 var(--ink),calc(var(--ink-w)*1) 0 0 var(--ink)}
/* P9-r5 · paint order. local/index.html stacks #hud-host at z-index 2 and #vignette / #flash at 4, so the
   screen-edge vignette was multiplying the whole top-left control block — the wave plate's declared fill
   rgb(29,35,64) reached the screen darkened and 5.79% of its painted pixels were no longer the HUD's own
   colour. The world already loses to the HUD (#hud-host 2 > #app auto, measured 100% on the hit grid);
   the tint layers did not. A damage flash washing out your own HP bar is a defect, not a feature.
   One rule, from ui.js, because local/index.html is another agent's write surface this round. */
#hud-host{z-index:5}
/* P9-r6 · the two control rows are one flex column, so the row-to-row gap is a value the stylesheet owns
   instead of a number typed into an inline top: offset. The rows used to sit at safeTop+14 and
   safeTop+66 — a 4px gap that was neither the 8px in-row gap nor anything else, and that had to be
   re-derived by hand every time --ctl changed. The bar now starts at safeTop+10 and the rows are
   separated by --sp, which lands row 2's bottom back on exactly safeTop+114: the value P11's
   "@media (max-width:1150px), (max-height:520px)" BOSS bar is pinned to with !important in
   local/index.html. The two are one number and have to move together (r6.bossVsRow2 guards it). */
#hud .topbar{position:absolute;display:flex;flex-direction:column;align-items:flex-start;gap:var(--sp)}
#hud .toprow{display:flex;align-items:center;gap:var(--sp)}
/* First child of #hud, so it paints under every control: the world's only job here is to be behind it.
   height is derived from --ctl and --sp, so moving the rows moves the fade with them. */
#hud .topscrim{position:absolute;left:0;right:0;top:0;height:var(--scrim-h);pointer-events:none;
     background:linear-gradient(to bottom,var(--scrim-ink) 0,var(--scrim-ink) var(--scrim-hold),rgba(11,16,48,0) 100%)}
#hud .rbtn{width:var(--ctl);height:var(--ctl);box-sizing:border-box;border-radius:var(--plate-radius);background:var(--plate);border:var(--ring);box-shadow:var(--plate-drop);display:flex;align-items:center;justify-content:center;cursor:pointer;position:relative}
#hud .rbtn:active{transform:translateY(3px);box-shadow:none}
#hud .btn{border:3px solid var(--ink);border-radius:12px;box-shadow:inset 0 -5px 0 #0000002a,0 4px 0 var(--ink);cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;color:#fff;min-height:44px}
#hud .btn:active{transform:translateY(3px);box-shadow:inset 0 -3px 0 #0000002a,0 1px 0 var(--ink)}
#hud .btn.off{background:#aeb8c6 !important;cursor:default}
#hud .coin{width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff7c2,#ffd23f 45%,#f0a300 75%,#c77a00);border:2px solid #7a4600;box-shadow:inset -2px -2px 0 #d68a00;display:inline-block;flex:none}
/* currency capsule: the same container token as every other chip. P9-r3 pulled the coin back inside
   the pill (it used to hang 8px outside the left edge) and gave the pill the run's drop shadow; P9-r4
   finishes the job — the box was 101px wide holding a 28px coin and one digit, with 27px of dead air
   between them. Padding, gap and the number's reserved width are now sized to the content. */
#hud .coinplate{display:flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;height:var(--ctl);padding:0 11px 0 7px;background:var(--plate);border:var(--ring);border-radius:var(--plate-radius);box-shadow:var(--plate-drop)}
#hud .coinplate .coin{width:24px;height:24px}
#hud .coinnum{font-size:20px;line-height:1;min-width:28px;text-align:right;letter-spacing:.5px}
#hud .ic{border-radius:12px;border:3px solid var(--ink);box-shadow:inset 0 -5px 0 #00000030,inset 0 3px 0 #ffffff50;display:flex;align-items:center;justify-content:center;flex:none}
#hud .panel{position:absolute;left:max(12px,calc(50% - 180px));width:min(360px,calc(100vw - 24px - ${RAIL}));max-height:calc(100vh - 28px);overflow-y:auto;overscroll-behavior:contain;background:var(--panel);border:4px solid var(--ink);border-radius:18px;box-shadow:0 8px 0 #0b1030a0;-webkit-overflow-scrolling:touch}
#hud .phead{position:sticky;top:0;z-index:2;text-align:center;font-size:24px;padding:9px 0 11px;background:linear-gradient(#5b9bff,#3b78e8);border-bottom:4px solid var(--ink)}
#hud .xbtn{position:absolute;right:8px;top:8px;width:36px;height:36px;border-radius:50%;background:#ff4d4d;border:3px solid var(--ink);display:flex;align-items:center;justify-content:center;font-size:16px;line-height:1;cursor:pointer;box-shadow:0 3px 0 #0b1030a0}
#hud .xbtn:active{transform:translateY(2px);box-shadow:none}
#hud .spd{flex-direction:column;gap:1px}
#hud .spd-x{font-size:10px;line-height:11px;letter-spacing:.5px} /* inside the button now: a straddling corner badge read as sloppy (P9-r1 blind) */
#hud .bossbar{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--spawn-safe-area-top, 0px) + 58px);z-index:12}
@media (max-width:720px){#hud .bossbar{top:calc(var(--spawn-safe-area-top, 0px) + 106px) !important}#hud .toast{top:calc(var(--spawn-safe-area-top, 0px) + 106px) !important}}
#hud .toast{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--spawn-safe-area-top, 0px) + 2px);max-width:calc(100vw - 24px - ${RAIL});gap:10px;background:#1d2340e8;border:2.5px solid #ffffff40;border-radius:14px;padding:6px 16px 6px 6px;box-shadow:0 4px 0 #0b1030a0;animation:toastin .25s ease-out,toastout .3s 2.2s forwards}
/* tutorial hint: a footer strip in a RESERVED bottom lane (the street/curb zone, where no monster
   ever walks) instead of a pill parked on the battlefield's top row (P9-r1 blind).
   P9-r3: it used to ride 46px up the bottom edge, which at 2208x968 and 2241x1115 swallowed the hero
   status plate whole — 3,700 and x1 fully hidden behind it (5 overlapping leaf boxes, measured).
   The strip now owns the bottom lane outright, and the hero plate is clamped above whatever height
   that lane takes (tidyTick -> clampBottom), so the two can never touch at any viewport. Semi-
   transparent, and the first press anywhere still dismisses it — now in 0.2s. */
#hud .hintdock{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--spawn-safe-area-bottom, 0px) + ${HINT_LANE_BOTTOM}px);max-width:calc(100vw - 24px - ${RAIL});text-align:center;pointer-events:none;z-index:6}
#hud .hintpill{display:inline-block;max-width:100%;background:#1d2340b0;border:2.5px solid #ffffff50;border-radius:999px;padding:6px 15px;font-size:13px;line-height:1.4;text-align:center;letter-spacing:.4px;animation:hintfade 8.5s ease-out forwards}
#hud .hintpill.bye{animation:hintbye .2s ease-out forwards}
/* ammo chip + hero HP chip: one height, one ring, one drop, one radius. The R3 blind called the pair
   "mismatched capsules"; measured, both were already 29px, but only by accident — the HP chip declares
   its height and the ammo chip merely summed its padding + content + border to the same number, so any
   font or dot-size change would have split them. One shared height makes the equality structural. */
#hud .ballchip{display:flex;align-items:center;gap:var(--sp-chip);box-sizing:border-box;height:29px;padding:0 11px 0 7px;background:var(--plate);border:var(--ring);border-radius:var(--plate-radius);box-shadow:var(--plate-drop);white-space:nowrap}
#hud .balldot{width:15px;height:15px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#e3edff 55%,#9db8e8);border:2px solid #26314f;flex:none}
/* hero status plate: ammo chip + HP chip share one anchored row and one container language
   (ink pill, white border, pixel-stroke digits) — they used to float as two unmatched capsules (P9-r1 blind).
   P9-r6: the pair sat 6px apart with 5px inside each chip, i.e. one tier — two tiers is 1.2x, and at that
   distance the R5 blind read them as one ragged composite bar rather than two controls. They are two
   groups (shots / life), so they take the wide tier between them and keep the tight tier within. */
#hud .heroplate{display:flex;align-items:center;gap:var(--sp-group);justify-content:center}
#hud .hpchip{position:relative;width:128px;height:29px;box-sizing:border-box;background:var(--plate);border:var(--ring);border-radius:var(--plate-radius);box-shadow:var(--plate-drop);overflow:hidden;flex:none}
#hud .hplag{position:absolute;left:0;top:0;bottom:0;background:#ffe27a;transition:width .5s .3s ease-out}
#hud .hpfill{position:absolute;left:0;top:0;bottom:0;box-shadow:inset 0 2px 0 #ffffff60;transition:width .12s}
/* Flex-centred, not a line-height. A percentage line-height on a block resolves against the FONT SIZE
   (CSS 2.1), not the box, so line-height:100% put the digit 5.5px high — worse than the hard-coded 24px it
   replaced. Centring the line box with align-items tracks whatever height the chip is declared at, which
   is the whole point of the pair sharing one number. P9-r5. */
#hud .hpnum{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;font-size:14px}
#hud .skilltray{display:flex;gap:6px;flex-wrap:wrap;max-width:calc(100vw - 24px - ${RAIL});background:#1d2340a8;border:2px solid #ffffff30;border-radius:12px;padding:5px 7px}
#hud .rank{width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;border:2px solid var(--ink);flex:none}
#hud .langchip{display:flex;align-items:stretch;box-sizing:border-box;height:var(--ctl);border-radius:var(--plate-radius);border:var(--ring);background:var(--plate);box-shadow:var(--plate-drop);overflow:hidden;font-size:13px;font-weight:800;cursor:pointer}
#hud .card{background:#fff;border:3px solid #bcd0f0;border-radius:14px;display:flex;gap:12px;align-items:center;padding:11px;min-height:56px;cursor:pointer;box-shadow:0 4px 0 #9fb4d8}
#hud .card:hover{border-color:var(--blue)}
#hud .card:active{transform:translateY(3px);box-shadow:0 1px 0 #9fb4d8}
@keyframes recpop{0%{transform:translateX(-50%) scale(.3);opacity:0}12%{transform:translateX(-50%) scale(1.2);opacity:1}22%{transform:translateX(-50%) scale(1)}80%{opacity:1;transform:translateX(-50%) scale(1)}100%{opacity:0;transform:translateX(-50%) translateY(-30px)}}
@keyframes kick{0%{transform:scale(1.8) rotate(-14deg)}55%{transform:scale(.9) rotate(-5deg)}100%{transform:scale(1) rotate(-8deg)}}
@keyframes cfade{to{opacity:0;transform:scale(.8) rotate(-8deg) translateY(-10px)}}
@keyframes pop{0%{transform:scale(.3);opacity:0}70%{transform:scale(1.06);opacity:1}100%{transform:scale(1)}}
@keyframes slidein{0%{transform:translateX(-40px);opacity:0}100%{transform:none;opacity:1}}
@keyframes out{to{opacity:0;transform:translateX(-30px)}}
@keyframes pulse{50%{transform:scale(1.06)}}
@keyframes shake{20%{transform:translateX(-4px)}40%{transform:translateX(4px)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}
@keyframes ring{from{stroke-dashoffset:0}to{stroke-dashoffset:251}}
@keyframes fadein{from{opacity:0}}
@keyframes toastin{from{opacity:0;transform:translateX(-50%) translateY(-12px)}to{opacity:1;transform:translateX(-50%)}}
@keyframes toastout{to{opacity:0;transform:translateX(-50%) translateY(-10px)}}
@keyframes hintfade{0%{opacity:0;transform:translateY(8px)}8%{opacity:1;transform:none}72%{opacity:1}100%{opacity:0}}
@keyframes hintbye{to{opacity:0;transform:translateY(6px)}}
@keyframes bossin{0%{transform:scale(.6);opacity:0}12%{transform:scale(1.1);opacity:1}22%{transform:scale(1)}80%{opacity:1}100%{transform:scale(1);opacity:0}}
@keyframes confall{0%{transform:translateY(-8vh);opacity:1}85%{opacity:1}100%{transform:translateY(105vh);opacity:0}}
@keyframes confspin{50%{scale:1 .2}}
@keyframes cheerbeat{50%{transform:translateX(-50%) scale(1.08)}}
[id^="conf-"] i{position:absolute;top:0;border-radius:2px;display:block}
@keyframes cheer{0%{transform:translateX(-50%) scale(.2) rotate(-10deg);opacity:0}25%{transform:translateX(-50%) scale(1.25) rotate(3deg);opacity:1}40%{transform:translateX(-50%) scale(1) rotate(0)}100%{transform:translateX(-50%) scale(1)}}
@media (pointer:coarse){#hud .xbtn{width:40px;height:40px;font-size:18px}#hud .tab{min-height:48px}#hud .btn{min-height:48px}#hud .tile{min-height:52px}#hud .card{min-height:64px}}
/* level chip. The name is the first thing to go on a narrow phone: five controls in one row already
   fill a 390px screen, and without this the chip wraps "第1关" onto two lines (P9-r4). */
#hud .lvchip{display:flex;align-items:center;gap:6px;box-sizing:border-box;height:var(--ctl);padding:0 14px;border-radius:var(--plate-radius);background:var(--plate);border:var(--ring);font-size:15px;cursor:pointer;box-shadow:var(--plate-drop);white-space:nowrap;flex:none}
@media (max-width:560px){#hud .lvname{display:none}}
#hud .tile{position:relative;aspect-ratio:1;border-radius:12px;border:3px solid var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;box-shadow:inset 0 -4px 0 #00000030,0 3px 0 var(--ink)}
#hud .tile:active{transform:translateY(2px)}
#hud .tab{flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;padding:6px 0;border-radius:10px;font-size:15px;cursor:pointer;border:3px solid var(--ink)}
#hud .brow{display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:10px;background:#fff;border:2px solid #d5e0f3;font-size:15px}
@keyframes starin{0%{transform:scale(0) rotate(-40deg);opacity:0}70%{transform:scale(1.3) rotate(8deg);opacity:1}100%{transform:scale(1)}}
@keyframes glow{50%{box-shadow:0 0 0 4px #b6ffc8}}
</style>`;

// ---- P9-r7 · the ring sampler: one token, two values, and the pixels choose --------------
// Every container in the HUD is `border: var(--ring)`. `--ring` is a whole shorthand (like
// --plate-ring before it), so a group can be flipped by setting one custom property on the group
// element and letting it inherit. Two groups, because they are the only two places the world reaches
// the HUD at the same time: the top bar (which sits on R6's .topscrim) and the bottom chip pair
// (which sits straight on the road). One decision per GROUP, not per control: the top bar is read as
// one row, and a control that disagreed with its neighbours would cost more than the dE it bought back.
//
// THE BAND is the brief's: 3.5..10 CSS px outside a control's silhouette, every pixel that lands on
// another HUD control dropped. The neighbours sit 8px away, so 3.5..8 of the band is clean gap and
// 8..10 is all neighbour.
//
// THE THRESHOLD is 55, and it is 55 for a measured reason, not a taste one:
//   * The two candidates' own lightness is L* 86.45 (the light ring composited on --plate) and L* 24.10
//     (#2e3370), so a neutral backdrop ties them at L* 55.3. The switch sits at 55, just under the tie,
//     because the light branch is the one that has to stay on top of the bar.
//   * Headroom at the switch: the light ring is 31.5 dE from an L* 55 backdrop and the dark ring 30.9,
//     so neither branch can produce the crossing the R6 blind photographed (dE 0.0 and 6.2).
//   * Measured on this build at 2208x968, 3.5..14px band: the top bar reads mean L* 31 (p05 17.2,
//     p50 29.2) once R7's scrim plateau outlasts the band, and the bottom pair reads mean L* 88.4
//     (p05 80.6, p50 89.8). The bar keeps #d6d7dd on all seven controls; the pair takes the navy.
//   * A measured minimum is not a typical crossing, and the acceptance is a minimum, so the numbers
//     that decide this are the mins and the medians together: the top bar's worst control goes
//     24.47 -> 36.27, and the bottom pair's goes 0.0 / 6.2 -> 29.1, median 70.5.
// R8 additions, and the reason each number is the number it is:
//   RING_SHELL 5.0   the band the rule is judged on. R6/R7's acceptance (nearestMinDE) pairs each ring
//                    pixel with the SPATIALLY NEAREST pixel outside it, so it only ever sees the ~1px
//                    shell at 3.5..5px. Triggering the fallback on the sampler's own 3.5..10px band
//                    instead is a stricter question, and answering it here would flip rings on frames the
//                    acceptance calls fine.
//   RING_FLOOR  18    the brief's line for the bottom chips. A candidate that cannot reach it on the band
//                    in front of it is not a ring, whatever the rest of the frame looks like.
//   RING_RETURN 25    the dead band between leaving the fallback and coming back. Without it a chip whose
//                    primary scores 19 on one sample and 30 on the next would flip tiers every 400ms.
//                    Same reason R7 keeps 4 L* of hysteresis: a control standing near a switch must not
//                    dance on it.
const RING_IN = 3.5, RING_OUT = 10, RING_SWITCH = 55, RING_HYST = 4, RING_PERIOD = 400;
const RING_SHELL = 5.0, RING_FLOOR = 18, RING_RETURN = 25, RING_PLATE_MIN = 18;
// Each candidate carries the sRGB it actually PAINTS, not the token it comes from: the light one is
// rgba(255,255,255,.82) composited on --plate #1d2340 -> rgb(215,216,221), and the ring sampler has to
// compare against the colour a reader sees, not against the declaration. plateDE is that colour against
// --plate, i.e. "can this rim still be told from the surface it is drawn on" — R7 measured 8.7 for the
// near-black #0b1030 and called the rim gone, so 18 is the floor and it is a floor on the CANDIDATE, not
// on the background.
const RING_CANDIDATES = [
  { name: "light", css: "var(--plate-ring)",       rgb: [215, 216, 221] },
  { name: "dark",  css: "var(--plate-ring-dark)",  rgb: [46, 51, 112] },
  { name: "gold",  css: "var(--plate-ring-gold)",  rgb: [192, 138, 46] },
];
const RING_GROUPS = [
  // `fallback` is per GROUP, and the two groups genuinely differ — which is the whole reason a third
  // candidate can be needed at all. The top bar sits on R6's .topscrim, and that scrim is the HUD's OWN
  // paint: a backdrop whose job is to flatten the band under the controls, so on it the worst case IS
  // the mean case and R7's lightness switch is the whole rule. The footer's band is the raw road —
  // unflattened, and two-ended at once on the boss frame — and there both candidates can fail.
  // Letting the fallback reach the top bar flipped all eight of its rings to navy and cost the
  // language chip 36.27 -> 22.86; this flag is how that is now said out loud instead of happening.
  { name: "topbar", apply: [".topbar", "#coinplate"], measure: [".rbtn", ".waveplate", ".lvchip", ".langchip", "#coinplate"], fallback: false },
  { name: "footer", apply: [".heroplate"], measure: [".ballchip", ".hpchip"], fallback: true },
];
// picked[] is also read back by render(), so a HUD re-render (ui.js rewrites #hud on any state tick)
// carries the decision forward instead of flashing back to the default for one frame.
const ringState = { picked: { topbar: 0, footer: 0 }, at: 0, samples: 0, skipped: 0, stats: null };
const ringCss = (g) => RING_CANDIDATES[ringState.picked[g] ?? 0].css;

const srgbLin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const labF = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
// CIE L* of one sRGB triple. Only the lightness is needed here: the decision is a lightness switch, and
// the chroma-aware dE that the acceptance is written in is measured off the composited frame by the
// evidence probe, which is where it belongs — a HUD control cannot see its own painted pixels.
const lstarOf = (r, g, b) => 116 * labF(0.2126729 * srgbLin(r) + 0.7151522 * srgbLin(g) + 0.0721750 * srgbLin(b)) - 16;
// P9-r8 · the rule now needs CHROMA as well as lightness, because "which of the two ends of the band is
// this" is not the same question as "can anything in this band be read at all". CIE76 dE*ab, D65, the
// same metric the acceptance probe measures off the composited frame — the two are deliberately the same
// maths, so the rule and the gate can be compared number for number instead of by vibe.
const labOf = (r, g, b) => { const R = srgbLin(r), G = srgbLin(g), B = srgbLin(b);
  const y = labF(0.2126729 * R + 0.7151522 * G + 0.0721750 * B);
  return [116 * y - 16,
    500 * (labF((0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047) - y),
    200 * (y - labF((0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883))]; };
const de76 = (A, B) => Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);

// Precomputed once: the candidates in Lab, and each one's distance to --plate. That distance is why the
// fallback cannot pick a rim that is invisible ON THE CHIP while being clear of the road: a rim has to
// read against the surface it is drawn on too. Measured: #2e3370 is 21.8 from the plate, #0b1030 was 8.7
// and R7 called that "the ring is gone".
const CAND_LAB = RING_CANDIDATES.map((c) => labOf(c.rgb[0], c.rgb[1], c.rgb[2]));
const CAND_PLATE_DE = CAND_LAB.map((L) => de76(L, labOf(29, 35, 64)));   // --plate #1d2340
const CAND_SHELL_INIT = CAND_LAB.map(() => 1e9);
// signed distance to a rounded box: negative inside, positive outside — the same shape R6's edge probe used
const sdRound = (px, py, cx, cy, hx, hy, r) => {
  const qx = Math.abs(px - cx) - hx + r, qy = Math.abs(py - cy) - hy + r;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
};

function ringSample() {
  const cv = document.querySelector("#app canvas");
  if (!cv || !cv.width || !cv.height) return;
  let gl = null;
  try { gl = cv.getContext("webgl2") || cv.getContext("webgl"); } catch { return; }
  if (!gl) return;
  const sx = cv.width / Math.max(1, innerWidth), sy = cv.height / Math.max(1, innerHeight);
  // A WebGL canvas without preserveDrawingBuffer reads as all-zero once the frame is composited. That
  // is the failure this whole function is built around, so it is checked rather than assumed: a zero
  // alpha here means "read too late", and the tick below simply tries again.
  const probe = new Uint8Array(4);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
  if (probe[3] === 0) { ringState.skipped++; return; }
  const hud = document.getElementById("hud");
  if (!hud) return;
  const stats = {};
  for (const g of RING_GROUPS) {
    const rects = [];
    for (const sel of g.measure) for (const el of hud.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width < 6 || r.height < 6) continue;
      rects.push({ x: r.left, y: r.top, w: r.width, h: r.height, rad: Math.min(r.width, r.height) / 2 });
    }
    if (!rects.length) continue;
    let sum = 0, n = 0, lo = 1e9, hi = -1e9;
    // per-candidate worst crossing on the shell, and the candidate's own separation from the plate
    const shellMin = CAND_SHELL_INIT.slice();
    let shellN = 0, cssD = 0;
    for (const rc of rects) {
      const x0 = Math.max(0, Math.floor((rc.x - RING_OUT) * sx));
      const y0 = Math.max(0, Math.floor((rc.y - RING_OUT) * sy));
      const w = Math.min(cv.width, Math.ceil((rc.x + rc.w + RING_OUT) * sx)) - x0;
      const h = Math.min(cv.height, Math.ceil((rc.y + rc.h + RING_OUT) * sy)) - y0;
      if (w < 2 || h < 2) continue;
      const px = new Uint8Array(w * h * 4);
      gl.readPixels(x0, cv.height - y0 - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (let j = 0; j < h; j++) {
        const cy = (y0 + j + 0.5) / sy;
        for (let i = 0; i < w; i++) {
          const cx = (x0 + i + 0.5) / sx;
          cssD = sdRound(cx, cy, rc.x + rc.w / 2, rc.y + rc.h / 2, rc.w / 2, rc.h / 2, rc.rad);
          if (cssD < RING_IN) continue;
          let blocked = false;
          for (const o of rects) {
            if (o === rc) continue;
            if (cx > o.x - 1 && cx < o.x + o.w + 1 && cy > o.y - 1 && cy < o.y + o.h + 1) { blocked = true; break; }
          }
          if (blocked) continue;
          const k = (j * w + i) * 4;
          const L = lstarOf(px[k], px[k + 1], px[k + 2]);
          sum += L; n++;
          if (L < lo) lo = L;
          if (L > hi) hi = L;
          // P9-r8 · the worst crossing per candidate, on the SHELL only. Three dE76 per pixel every
          // 400ms over a ~24k-pixel band is a rounding error next to the frame; what it buys is the ability
          // to ask "can this rim be read HERE" instead of only "is this band light or dark".
          if (cssD < RING_SHELL) {
            const P = labOf(px[k], px[k + 1], px[k + 2]);
            for (let ci = 0; ci < CAND_LAB.length; ci++) { const v = de76(CAND_LAB[ci], P); if (v < shellMin[ci]) shellMin[ci] = v; }
            shellN++;
          }
        }
      }
    }
    if (n < 40) { ringState.skipped++; continue; }   // too little to decide on: hold the current value
    const meanL = sum / n;
    // Hysteresis, not a raw comparison: a chip standing near the switch (the scrim puts the top bar at
    // L* 51 and the road at 88, so neither is near it today) would otherwise flip on every slow drift of
    // the world. 4 L* is ~1/20 of the distance between the two bands.
    const cur = ringState.picked[g.name] ?? 0;
    // R7's rule, untouched: the two-value lightness switch. This is the answer wherever it is readable.
    const primary = cur === 0 ? (meanL >= RING_SWITCH + RING_HYST ? 1 : 0) : (meanL <= RING_SWITCH - RING_HYST ? 0 : 1);
    // P9-r8 · the fallback. R7 left the boss HP chip at dE 9.31 / 9.66 and said no single 2px colour
    // lives on that band. The third candidate is only consulted when the lightness switch has produced a
    // rim that cannot be read — i.e. when the band holds both ends at once, which is a different question
    // from "is this band light or dark" and cannot be answered by it. Everywhere R7's pick clears
    // RING_FLOOR, this is a no-op and the frame is bit-identical to R7.
    // A candidate that cannot be told from the chip it is drawn on is not eligible, whatever the road
    // says. (All three currently are: 74.0 / 21.8 / 87.5. The filter is here so the next candidate added
    // cannot quietly buy a safe rim that is an invisible one.)
    const eligible = [];
    for (let i = 0; i < RING_CANDIDATES.length; i++) if (CAND_PLATE_DE[i] >= RING_PLATE_MIN) eligible.push(i);
    if (!eligible.length) eligible.push(primary);
    let best = primary;
    let why = "r7-lightness";
    if (!g.fallback) {
      // top bar: R7's rule, unchanged and complete. Not a shortcut — see RING_GROUPS.
    } else if (shellN < 12) {
      why = "shell-too-thin";            // under 12 shell pixels: not enough evidence to leave the R7 answer
    } else {
      const bestOf = eligible.reduce((a, b) => (shellMin[b] > shellMin[a] ? b : a));
      if (shellMin[primary] < RING_FLOOR) {
        // the lightness switch cannot be read here. Take the best eligible tier — but only leave the
        // current one when this is a real gain, so a chip that is merely mediocre does not oscillate.
        if (shellMin[cur] < RING_FLOOR || shellMin[bestOf] >= shellMin[cur] + RING_HYST) { best = bestOf; why = "fallback"; }
        else { best = cur; why = "fallback-held"; }
      } else if (bestOf !== cur && shellMin[cur] < RING_RETURN && shellMin[bestOf] >= shellMin[cur] + RING_HYST) {
        // and the way back: a control only returns to the lightness switch when that switch is safe
        // again, with the same dead band so the two tiers cannot trade the frame back and forth.
        best = bestOf; why = "return-to-best";
      }
    }
    if (best !== cur) {
      ringState.picked[g.name] = best;
      for (const sel of g.apply) for (const el of document.querySelectorAll("#hud " + sel)) el.style.setProperty("--ring", RING_CANDIDATES[best].css);
    }
    stats[g.name] = { controls: rects.length, bandPx: n, shellPx: shellN, meanL: +meanL.toFixed(1), minL: +lo.toFixed(1), maxL: +hi.toFixed(1),
      ring: RING_CANDIDATES[best].name, why, switched: best !== cur,
      shellDE: RING_CANDIDATES.map((c, i) => ({ name: c.name, plateDE: +CAND_PLATE_DE[i].toFixed(1), worst: shellN >= 12 ? +shellMin[i].toFixed(1) : null })) };
  }
  ringState.samples++;
  ringState.stats = stats;
}

// The read has to happen in the same task as renderer.render(), and that is the whole reason this is
// a microtask. local/src/main.js runs update -> hud.sync -> view.render inside one rAF callback;
// render() here is called from inside hud.sync, so a microtask queued now runs after that callback
// RETURNS — i.e. after view.render() has drawn, and after the loop re-registered itself, which is
// exactly where the rAF it arms has to sit for its next turn to be behind the render. A plain nested
// rAF would race the browser's callback queue, and a setTimeout would land after the compositor.
let ringArmed = false;
function armRing() {
  if (ringArmed) return;
  ringArmed = true;
  const loop = () => {
    const now = performance.now();
    if (now - ringState.at >= RING_PERIOD) { ringState.at = now; try { ringSample(); } catch { ringState.skipped++; } }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// language: the player's pick (state.lang) or the browser's; L(zh, en) picks the line
let LANG = "zh", autoSent = "", autoAt = 0;
function detectLang() { try { const ls = (navigator.languages?.length ? navigator.languages : [navigator.language || ""]).map((x) => String(x).toLowerCase()); for (const l of ls) { if (l.startsWith("zh")) return "zh"; if (l.startsWith("en")) return "en"; } return "en"; } catch { return "zh"; } }
const L = (zh, en) => (LANG === "en" ? en : zh);
const cardName = (id) => (LANG === "en" ? CARDS_EN[id]?.name : null) ?? CARDS[id]?.name ?? id;
const cardDesc = (id) => (LANG === "en" ? CARDS_EN[id]?.desc : null) ?? CARDS[id]?.desc ?? "";
const lvName = (n, zh) => (LANG === "en" ? LEVEL_EN[n] ?? zh : zh) ?? "";
const lvTag = (n) => L(`第${n}关`, `Lv ${n}`);
let lastSend = 0, down = false, skew = 0, declinedFor = -1;

// P9-r8 · focus retention across the whole-HUD rewrite. See the note at the queueMicrotask in render() for
// why this is a microtask and not a rAF. Two functions, no state beyond one string, and the only thing
// they touch is .focus({preventScroll:true}) — preventScroll because the HUD is rebuilt while the page is
// scrolled to the hero plate on a phone, and a plain focus() would yank the viewport out from under a
// player who is reading the menu.
let focusKey = null;
function captureFocus() {
  const a = document.activeElement;
  if (!a || a === document.body || a === document.documentElement) return;
  const k = a.dataset && a.dataset.k;
  if (k) focusKey = k;
}
function restoreFocus() {
  if (!focusKey) return;
  // keys are literal strings written by mbtn() below, so this only has to survive quotes
  const el = document.querySelector('#hud [data-k="' + focusKey.replace(/["\\]/g, "") + '"]');
  if (!el) { focusKey = null; return; }            // that control is gone (menu closed): stop trying
  if (el === document.activeElement) return;
  el.focus({ preventScroll: true });
}
// P9-r5: ui.js rewrites the whole HUD on ANY state tick, so a CSS animation left on the wave plate replays
// every time the round counter, a coin or a monster id changes — the "1/30" re-popped several times a
// second and, worse, could never be photographed at rest. The pop belongs to the wave changing, so it is
// armed from the round number instead of from the element's birth.
let lastRound = 0;
// the counter shows `shown`, which trails the real total while coins are in the air and steps up as each lands
let coinTarget = 0, shown = null, flying = 0, settleT = 0;
function paintCoins() { const el = document.getElementById("coins"); if (el) el.textContent = fmt(shown); }
function syncCoins(total) {
  coinTarget = total;
  if (shown === null || total < shown) { shown = total; return; }
  if (total > shown && flying === 0 && !settleT) settleT = setTimeout(() => { settleT = 0; if (flying === 0) { shown = coinTarget; paintCoins(); } }, 300);
}
function send(p, e, why) { sendAction("aim", { p, u: e.clientX / innerWidth, v: e.clientY / innerHeight, a: innerWidth / innerHeight }); }
// touch = slingshot: press anywhere, pull DOWN, the shot goes UP the opposite way; the finger stays under the hero, off the line.
// the aim point is the hero's screen spot + the pull flipped x3, so a small pull is fine control.
const PULL_MIN = 14, PULL_GAIN = 3;
let sling = null;
const isTouch = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
function heroScreen() {
  const a = innerWidth / innerHeight, hv = project({ x: 0, y: 0.35, z: 5.75 }, a).v * innerHeight;
  const el = document.querySelector("[data-hero-hp]"), r = el?.getBoundingClientRect();
  return { x: r && r.width ? r.left + r.width / 2 : innerWidth / 2, y: hv };
}
function slingPoint(e) {
  const dx = e.clientX - sling.x, dy = e.clientY - sling.y, len = Math.hypot(dx, dy);
  if (len < PULL_MIN || dy < 4) return null; // not pulled down enough: no aim, a release here cancels
  const h = heroScreen();
  return { clientX: h.x - dx * PULL_GAIN, clientY: h.y - dy * PULL_GAIN, s: [dx / innerWidth, dy / innerHeight] };
}
function slingSend(p, e) {
  const q = slingPoint(e);
  if (q) { sendAction("aim", { p: sling.armed ? p : "down", u: q.clientX / innerWidth, v: q.clientY / innerHeight, a: innerWidth / innerHeight, s: q.s }); sling.armed = true; } // the game turns the pull into the aim from the gun's own pivot
  else if (sling.armed) { const h = heroScreen(); send(p === "up" ? "up" : "move", { clientX: h.x, clientY: innerHeight * 1.2 }); if (p !== "up") sling.armed = false; } // pulled back: disarm, a release fires nothing
  const ring = document.getElementById("slingring");
  if (ring) { ring.style.display = p === "up" ? "none" : "block"; ring.style.left = sling.x + "px"; ring.style.top = sling.y + "px"; ring.style.borderColor = q ? "#ffd23f" : "#ffffff90"; }
}
export function aimDown(e) {
  down = true; try { e.target.setPointerCapture(e.pointerId); } catch {}
  // touch aims like the mouse: the finger IS the target, the line shows the moment it lands (buji: tap, gun and shot must agree)
  sling = null; send("down", e); lastSend = performance.now();
}
export function aimMove(e) { if (!down) return; const t = performance.now(); if (t - lastSend < 30) return; lastSend = t; if (sling) slingSend("move", e); else send("move", e); }
export function aimLost(e) { if (down) send("move", e, "lostcapture"); }
export function aimCancel(e) { if (!down) return; down = false; sling = null; send("up", { clientX: innerWidth / 2, clientY: innerHeight * 1.2, type: "cancel", pointerType: e.pointerType }, "cancel:" + e.type); } // the browser took the touch: no shot
export function aimUp(e) {
  if (!down) return; down = false;
  if (sling) { if (sling.armed) slingSend("up", e); else { const r = document.getElementById("slingring"); if (r) r.style.display = "none"; } sling = null; return; }
  send("up", e);
}
// "不，谢谢" / ✕ / the countdown running out: the revive card gives way to the result card
export function declineRevive() {
  const el = document.getElementById("revive"); declinedFor = Number(el?.dataset.over ?? -1);
  showResult();
}
function showResult() {
  const r = document.getElementById("revive"), g = document.getElementById("result");
  if (r) r.style.display = "none"; if (g) g.style.display = "";
}

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const scoreLine = (s) => { const r = s.result; if (!r) return ""; return `<div style="background:#1d2340;border-radius:12px;padding:6px 10px 8px;margin-bottom:10px;color:#fff"><div style="font-size:11px;opacity:.75;font-weight:400">${L("本局得分", "Score")}${r.best ? ` <span style="background:#f5a300;border-radius:6px;padding:0 5px;color:#fff">${L("最佳", "BEST")}</span>` : ""}</div><div class="stroke-s" style="font-size:32px;color:#ffd23f;line-height:1.1">${fmt(r.score)}</div><div style="font-size:13px;opacity:.9">${r.rank ? L(`本关排名 第${r.rank}名`, `Rank #${r.rank} on this level`) : L("排名计算中…", "Ranking…")}</div></div>`; };
// P9-r8 · one way to write a menu control. The top bar keeps a11y() (R5/R6) and is not touched:
// role=button on a div is a preserved win and re-deciding it is not this round's business. What was
// wrong with it was that it was never applied to the MENU, where every control was a bare <div onclick>
// — no role, no accessible name, and not in the tab ring at all, so the whole menu was a mouse-only room.
//
// A real <button> is strictly better than role=button on a div for the same amount of markup: the element
// brings focusability, Enter and Space activation, the disabled state and the correct role for free, so
// the inline onkeydown dance the top bar still needs is not repeated here. Every one of them also gets a
// STABLE data-k, and that is what makes item 3 possible at all: #hud is rebuilt from a string on every
// state tick, so a node identity is worth nothing across a tick and a NAME is everything.
const mbtn = (k, zh, en, extra = "") => `type="button" data-k="${k}" aria-label="${esc(L(zh, en))}"${extra}`;
// a full-bleed dismiss layer is not a control, and putting one in the tab ring is a bug of its own. It is
// marked as what it is so an accessibility audit can skip it instead of guessing from its size.
const SCRIM = 'aria-hidden="true"';

const fmt = (n) => Math.max(0, Math.round(n ?? 0)).toLocaleString("en-US");

// ---- 玩法帮助: the ? button (and H) opens it; everything a new player needs, one scrolling card
const MON_EN = [["#7dd35a", "Green", "Basic monster: steps down one row per turn and rams you at the bottom"], ["#4f7fe0", "Blue Robot", "More HP, hits harder"], ["#9b3fe0", "Super", "Purple outline: fires a red orb at you every turn"], ["#f08ab4", "Healer", "Hit it to heal yourself: more hits, more healing"], ["#f5c21a", "Mystery", "Pops on one touch and gives a bonus skill card"], ["#d8323a", "BOSS", "Arrives on waves 10/20/30, fills 2×2 cells, takes turns summoning, raining orbs and shielding; drops 300 coins and a card"]];
const MON = [["#7dd35a", "绿怪", "普通怪，每回合往下走一格，到最底下会撞你"], ["#4f7fe0", "蓝机器人", "血更厚，撞得更疼"], ["#9b3fe0", "超级怪", "紫色描边，每回合朝你打一发红色光球"], ["#f08ab4", "补血怪", "打它就给你回血，连打越多回得越多"], ["#f5c21a", "问号怪", "碰一下就爆，送一张额外技能卡"], ["#d8323a", "魔王 BOSS", "第10/20/30波出场，占2×2格，轮流召唤小弟、光球雨、全员护盾；打爆送300金币和技能卡"]];
function helpPanel(topPad) {
  const sec = (t) => `<div style="font-size:16px;color:#1d2340;margin:12px 0 6px;border-left:5px solid #3b82f6;padding-left:8px">${t}</div>`;
  const line = (t) => `<div style="font-size:14px;font-weight:400;color:#33405e;line-height:1.5;margin:3px 0">${t}</div>`;
  return `<div class="absolute inset-0 pointer-events-auto" style="background:#0b1030a0;z-index:40" ${SCRIM} onclick="sendAction('menu',{m:'help'})"></div>
    <div class="panel pointer-events-auto" style="top:calc(${topPad} + 10px);z-index:41;animation:pop .25s ease-out">
      <div class="phead stroke" style="background:linear-gradient(#ffd45a,#f0a300)">${L("玩法帮助", "How to Play")}<button class="xbtn" ${mbtn("x-help", "关闭玩法帮助", "Close how to play")} onclick="sendAction('menu',{m:'help'})">${closeGlyph}</button></div>
      <div style="max-height:min(66vh,560px);overflow-y:auto;padding:4px 14px 16px;touch-action:pan-y">
        ${sec(L("怎么玩", "How to play"))}
        ${line(L("电脑：按住鼠标拖到想打的地方，白色虚线就是子弹真实的路线；松手开火。", "Desktop: hold the mouse and drag to your target. The white dashed line is the real path; release to fire."))}
        ${line(L("手机：手指按住想打的位置，瞄准线马上出现，按住拖动微调，松手发射；拖回小兵下方再松手就取消。", "Phone: press where you want to hit and the aim line appears. Drag to adjust, lift to fire; drag back below the soldier to cancel."))}
        ${line(L("子弹会在墙壁和怪物之间来回弹，<b>从空出来的那条通道打进后排</b>，一颗子弹能连撞几十下。", "Shots bounce between walls and monsters. <b>Send them up the open lane into the back rows</b> and one shot can hit dozens of times."))}
        ${line(L("子弹全部回来后，怪物往下走一格，新的一排从上面出来。", "When every shot is back, monsters step down a row and a new row appears at the top."))}
        ${sec(L("输赢", "Win & lose"))}
        ${line(L("撑过第30波并把场上的怪全部清掉，就通关。血量掉到0就输了，每局可以复活一次。", "Survive wave 30 and clear the board to win. HP at 0 loses; you can revive once per run."))}
        ${line(L("通关时剩的血越多星越多：80%以上且没复活拿三星。", "More HP left means more stars: 80%+ with no revive earns three."))}
        ${sec(L("怪物", "Monsters"))}
        ${(LANG === "en" ? MON_EN : MON).map(([c, n, d]) => `<div style="display:flex;gap:10px;align-items:center;margin:6px 0"><div style="width:26px;height:26px;border-radius:7px;background:${c};border:3px solid #1d2340;flex:none"></div><div style="font-size:14px;color:#1d2340">${n}<div style="font-weight:400;color:#33405e;font-size:13px">${d}</div></div></div>`).join("")}
        ${sec(L("技能卡", "Skill cards"))}
        ${line(L("每隔几波可以挑一张技能卡，同一张可以升级。", "Every few waves you pick a skill card; picking the same one levels it up."))}
        ${Object.entries(CARDS).map(([id, c]) => `<div style="display:flex;gap:10px;align-items:center;margin:6px 0">${icon(id, 34)}<div style="font-size:14px;color:#1d2340">${cardName(id)} <span style="font-weight:400;font-size:12px;opacity:.6">${L(`最高${c.max > 20 ? "∞" : c.max}级`, `max Lv ${c.max > 20 ? "∞" : c.max}`)}</span><div style="font-weight:400;color:#33405e;font-size:13px">${cardDesc(id)}</div></div></div>`).join("")}
        ${sec(L("小技巧", "Tips"))}
        ${line(L("连击破本关纪录会回血，连得越多回得越多。", "Beating this level's combo record heals you; the bigger the combo, the bigger the heal."))}
        ${line(L("左上角可以暂停、切换2倍速；点「第几关」选关，🏆看排行榜。键盘：P暂停、F倍速、R重来、H帮助。", "Top left: pause and 2x speed; tap the level chip to pick a level, 🏆 for the leaderboard. Keys: P pause, F speed, R restart, H help."))}
      </div></div>`;
}

// ---- display-layer tidy pass, one rAF loop for the whole run -------------------------------
// Monster nameplates are world sprites spawned by scripts/game.js (shared content layer); this pass
// never touches game logic — it only reshapes how the plates present: shrink to breathing size, tuck
// each plate at its own monster's feet, and cull a plate when it would overlap a nearer one (front row
// wins; plates come back on their own once rows spread out). It also keeps the world-anchored HUD chips
// (hero HP, ball count) inside the bottom safe band on any aspect ratio — and above the tutorial
// strip's reserved bottom lane while that strip is on screen (P9-r3: it used to cover the plate whole).
const tidy = { ctx: null, alt: 0, lane: 0 };
function safeBottom() { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--spawn-safe-area-bottom")); return Number.isFinite(v) ? v : 0; }
function railInset() { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--spawn-chrome-reservation-right-inset")); return Number.isFinite(v) ? v : 50; }
// how many pixels at the bottom of the screen the tutorial strip currently owns, measured from its
// rendered box (so a wrapped EN line on a narrow phone reserves more, and a faded-out strip reserves
// nothing). 0 when the strip is gone or fully transparent.
function hintLane() {
  const dock = document.getElementById("hintdock"), pill = dock?.firstElementChild;
  if (!pill) return 0;
  const cs = getComputedStyle(pill);
  if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity <= 0.02) return 0;
  const r = dock.getBoundingClientRect();
  const band = innerHeight - r.top;
  // capped so a pathologically tall strip can never squeeze the status plate off the screen
  return band > 0 ? Math.min(band, Math.round(innerHeight * 0.4)) : 0;
}
function clampBottom(el) {
  if (!el.dataset.baseTf) el.dataset.baseTf = el.style.transform || "translate(-50%,0)";
  const top = parseFloat(el.style.top) || 0;
  const h = el.offsetHeight || 26;
  // floor: 10px of air above the safe-area bottom, plus whatever the tutorial strip is holding
  const over = Math.max(0, top + h - (innerHeight - safeBottom() - tidy.lane - 10));
  // horizontal: a hero-width plate must stay on screen when the hero hugs a wall (the pair is wider than the old lone HP bar)
  let dx = 0;
  if (el.dataset.clampX !== undefined && el.style.left) {
    const half = (el.offsetWidth || 0) / 2, ax = parseFloat(el.style.left) || 0;
    const minX = 10, maxX = innerWidth - railInset() - 10;
    if (ax - half < minX) dx = minX - (ax - half);
    else if (ax + half > maxX) dx = maxX - (ax + half);
  }
  const tf = over || dx ? `${el.dataset.baseTf} translateX(${dx}px) translateY(${-over}px)` : el.dataset.baseTf;
  if (el.style.transform !== tf) el.style.transform = tf;
}
function tidyTick() {
  try {
    const c = tidy.ctx;
    if (c && c.objects) {
      tidy.alt ^= 1;
      if (tidy.alt === 0) {
        const asp = innerWidth / Math.max(1, innerHeight);
        const plates = [];
        for (const o of c.objects.values()) {
          if (!o.vector || !o.parent || !o.state || o.state.t == null) continue;
          const m = c.getObject(o.parent);
          if (!m || m.primitive?.kind !== "scripted" || !String(m.primitive.script || "").includes("monster")) continue;
          const boss = m.primitive.params?.kind === "boss";
          if (!boss) {
            // shrink only: the ORIGINAL anchor (y .12 / z .55, from scripts/game.js) is the one proven
            // to render clear of the monster's own geometry — tucking closer makes the billboard sprite
            // pass behind the monster's front face in depth and disappear (verified with overlay probes).
            if (o._tidy !== 1) { o._tidy = 1; o.scale = (o.scale ?? 1) * 0.78; }
            else if (o.scale === 1) o.scale = 0.78;
          }
          const wp = { x: m.feetPosition.x + o.feetPosition.x, y: m.feetPosition.y + o.feetPosition.y, z: m.feetPosition.z + o.feetPosition.z };
          const a = project(wp, asp), s = o.scale ?? 1;
          const hw = 0.5 * s, hh = 0.383 * s; // sprite half-width and full height in metres (1.0m wide billboard)
          const u0 = (project({ x: wp.x - hw, y: wp.y, z: wp.z }, asp).u) * innerWidth, u1 = (project({ x: wp.x + hw, y: wp.y, z: wp.z }, asp).u) * innerWidth;
          const v1 = a.v * innerHeight, v0 = (project({ x: wp.x, y: wp.y + hh, z: wp.z }, asp).v) * innerHeight;
          plates.push({ o, z: wp.z, r: [u0, u1, v0, v1] });
        }
        plates.sort((p, q) => q.z - p.z); // nearest first
        const kept = [];
        for (const p of plates) {
          let hide = false;
          for (const k of kept) {
            const [a0, a1, a2, a3] = p.r, [b0, b1, b2, b3] = k.r;
            if (a0 < b1 + 4 && a1 > b0 - 4 && a2 < b3 + 4 && a3 > b2 - 4) { hide = true; break; }
          }
          const want = hide ? false : true;
          if (p.o.visible !== want) p.o.visible = want;
          if (!hide) kept.push(p);
        }
      }
    }
    tidy.lane = hintLane();
    for (const el of document.querySelectorAll("[data-clamp='bottom']")) clampBottom(el);
  } catch { /* display-only: never let the tidy pass break the game loop */ }
  requestAnimationFrame(tidyTick);
}
function ensureTidy(ctx) {
  if (tidy.ctx) return;
  tidy.ctx = ctx;
  requestAnimationFrame(tidyTick);
}

export default function render(ctx, player) {
  ensureTidy(ctx);
  // P9-r7 · arm the ring sampler from HERE, not from onMount. render() is called from inside the
  // game's own rAF callback (local/src/hud.js sync -> render), so the microtask runs at the end of that
  // callback — after view.render() and after the loop re-registered itself. See armRing.
  queueMicrotask(armRing);
  // P9-r8 · the HUD is a STRING assigned to innerHTML on every state tick (local/src/hud.js), so every
  // tick destroys the node that had focus and focus lands on <body>. That is backlog item B: found in R5
  // and carried through R6 and R7 because the fix is structural — keyboard reachability was "the first
  // key" and no more, and a menu in that state is worse than useless, because the skill cards are the only
  // way to spend a pick.
  //
  // The fix is two functions and it does not touch the render path: remember WHICH control had focus by
  // its stable data-k, and put it back. The timing is the microtask armRing already uses, for the same
  // reason — render() is called from inside hud.sync, so a microtask queued here runs after that callback
  // returns, which is after view.innerHTML = render(...) has already replaced the DOM.
  captureFocus();
  queueMicrotask(restoreFocus);
  const s = player.state ?? {}, now = ctx.now();
  const det = detectLang();
  LANG = s.lang === "zh" || s.lang === "en" ? s.lang : det;
  if (s.langAuto !== det && (autoSent !== det || Date.now() - autoAt > 3000)) { autoSent = det; autoAt = Date.now(); try { sendAction("lang", { auto: det }); } catch {} }
  skew = Date.now() - now;
  const phase = s.phase ?? "aim";
  const hpPct = Math.max(0, Math.min(100, 100 * (s.hp ?? 0) / (s.maxHp || 1)));
  const hurt = now - (s.hurtAt ?? 0) < 400, healed = now - (s.healAt ?? 0) < 600;
  const topPad = `calc(var(--spawn-safe-area-top, 0px) + 10px)`;
  const fast = (s.speed ?? 1) === 2;
  const roundPop = (s.round ?? 1) !== lastRound; lastRound = s.round ?? 1;
  syncCoins(Math.max(0, Math.round(s.coins ?? 0)));

  let html = `${CSS}<div id="hud" class="fixed inset-0 pointer-events-none">`;
  // P9-r6 · the top bar's backdrop, painted first so every control sits on top of it (docs/logs/P9-r6.md
  // §2). Its height comes from --ctl and --sp, so it tracks the rows instead of being a magic number.
  // Always on, including under a menu panel: the panels carry their own 0.63-0.75 alpha wash, so it is
  // invisible there, and a conditional element would make the probe's target come and go with the phase.
  html += `<div class="topscrim"></div>`;
  if (phase === "aim" && !s.paused && !s.menu) html += `<div id="aimpad" class="absolute inset-0 pointer-events-auto" style="touch-action:none;cursor:crosshair" onpointerdown="aimDown(event)" onpointermove="aimMove(event)" onpointerup="aimUp(event)" onpointercancel="aimCancel(event)" onlostpointercapture="aimLost(event)"></div><div id="slingring" style="display:none;position:absolute;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;border:4px dashed #ffffff90;pointer-events:none"></div>`;

  // ---- top bar: pause, speed, round | coins
  // P9-r5 · every control here is a bare <div> with onclick, which is no control at all to a screen reader
  // and unreachable by keyboard. a11y() adds role + a localized name + tabindex + Enter/Space activation
  // (this.click() re-dispatches, so the same inline handler runs — no second code path to keep in sync).
  // Scope note: the menu chrome (.xbtn / .tab / .card) has the same gap and is NOT fixed here — see
  // docs/logs/P9-r5.md §5 for the hand-off.
  const a11y = (zh, en) => ` role="button" tabindex="0" aria-label="${esc(L(zh, en))}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}"`;
  // P9-r6 · both control rows are ONE flex column (.topbar), so the gap between them is --sp, the same
  // value as the gap inside them. They used to be two independently positioned divs at safeTop+14 and
  // safeTop+66 — a 4px row gap belonging to no tier, and a row-2 offset that had to be re-derived by hand
  // against P11's safeTop+114 BOSS bar every time --ctl moved. Nothing about the paint order changes:
  // the BOSS plate carries z-index 12 and the banner z-index 30, and the rows sit at the left anyway.
  html += `<div class="topbar" style="left:14px;top:${topPad};--ring:${ringCss("topbar")}">
    <div class="toprow">
    <div class="rbtn pointer-events-auto" data-k="pause"${a11y(s.paused ? "继续游戏" : "暂停游戏", s.paused ? "Resume" : "Pause")} onclick="sendAction('pause')">${s.paused
      ? `<svg width="18" height="18" viewBox="0 0 18 18"><path d="M4 2l12 7-12 7z" fill="#fff"/></svg>`
      : `<svg width="18" height="18" viewBox="0 0 18 18"><rect x="3" y="2" width="4.5" height="14" rx="1.5" fill="#fff"/><rect x="10.5" y="2" width="4.5" height="14" rx="1.5" fill="#fff"/></svg>`}</div>
    <div class="rbtn spd pointer-events-auto" data-k="speed"${a11y(fast ? "关闭 2 倍速" : "开启 2 倍速", fast ? "Turn off 2x speed" : "Turn on 2x speed")} style="${fast ? "background:#f5a300" : ""}" onclick="sendAction('speed')">
      <svg width="13" height="12" viewBox="0 0 20 18">${fast ? `<path d="M1 2l9 7-9 7zM10 2l9 7-9 7z" fill="#fff"/>` : `<path d="M5 2l12 7-12 7z" fill="#fff"/>`}</svg>
      <span class="stroke-s spd-x">x${fast ? 2 : 1}</span></div>
    <div id="round-${s.round ?? 1}" class="waveplate" role="status" aria-label="${esc(L(`第 ${Math.min(s.round ?? 1, s.waves ?? 30)} 波，共 ${s.waves ?? 30} 波`, `Wave ${Math.min(s.round ?? 1, s.waves ?? 30)} of ${s.waves ?? 30}`))}" style="animation:${roundPop ? "pop .35s ease-out" : "none"}"><span class="waverun" aria-hidden="true"><span class="wave-n">${Math.min(s.round ?? 1, s.waves ?? 30)}</span><span class="wave-s">/${s.waves ?? 30}</span></span></div>
    </div>
    <div class="toprow">
    <div class="pointer-events-auto lvchip" data-k="lvchip"${a11y(`选择关卡：${lvTag(s.level ?? 1)} ${lvName(s.level ?? 1, s.levelName)}`, `Choose level: ${lvTag(s.level ?? 1)} ${lvName(s.level ?? 1, s.levelName)}`)} onclick="sendAction('menu',{m:'levels'})"><span style="color:#ffd23f">${lvTag(s.level ?? 1)}</span><span class="lvname" style="font-weight:400;opacity:.9;font-size:13px">${lvName(s.level ?? 1, s.levelName)}</span><span style="font-size:11px">▼</span></div>
    <div class="rbtn pointer-events-auto" data-k="board"${a11y("排行榜", "Leaderboard")} onclick="sendAction('menu',{m:'board',tab:'level'})">${trophySvg(26)}</div>
    <div class="rbtn pointer-events-auto helpbtn" data-k="help"${a11y("玩法帮助", "How to play")} style="background:linear-gradient(#ffd45a,#f0a300)" onclick="sendAction('menu',{m:'help'})">${helpQSvg(26)}</div>
    <div class="pointer-events-auto langchip" data-k="lang" role="button" tabindex="0" aria-label="${esc(L(`切换语言，当前${LANG === "zh" ? "中文" : "English"}`, `Switch language, currently ${LANG === "zh" ? "Chinese" : "English"}`))}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}" onclick="sendAction('lang',{pick:'${LANG === "en" ? "zh" : "en"}'})">${[["zh", "中"], ["en", "EN"]].map(([id, t]) => `<div style="min-width:36px;display:flex;align-items:center;justify-content:center;padding:0 7px;${LANG === id ? "background:#3b82f6;color:#fff" : "color:#ffffff80"}">${t}</div>`).join("")}</div>
    </div>
  </div>`;
  // BOSS: a compact crimson-and-gold plate in the free top-centre strip while it lives, and a warning banner as it lands
  if (s.boss && (s.boss.max ?? 0) > 0) {
    const bp = Math.max(0, Math.min(100, 100 * s.boss.hp / s.boss.max));
    html += `<div class="bossbar" style="width:min(58vw,440px)">
      <div style="display:flex;align-items:center;gap:8px;background:#2a0d16f0;border:3px solid #12060a;border-radius:14px;padding:5px 10px;box-shadow:0 4px 0 #0b1030a0">
        ${crownSvg(20)}<span class="stroke-s" style="font-size:13px;color:#ffd23f;white-space:nowrap">${L("魔王", "BOSS")}</span>
        <div style="flex:1;height:18px;border-radius:9px;background:#3a0d16;border:2px solid #27131a;box-shadow:inset 0 2px 4px #00000060;overflow:hidden;position:relative">
          <div style="height:100%;width:${bp.toFixed(1)}%;background:linear-gradient(#ff6b6b,#c4122f);transition:width .15s"></div>
          <div class="stroke-s" style="position:absolute;inset:0;text-align:center;font-size:12px;line-height:14px">${fmt(s.boss.hp)} / ${fmt(s.boss.max)}</div></div></div></div>`;
  }
  if (now - (s.bossAt ?? 0) < 2400) html += `<div id="bossin-${s.bossAt}" class="absolute inset-x-0 text-center" style="top:22%;z-index:30;pointer-events:none">
    <span class="stroke" style="display:inline-block;background:#2a0d16cc;border:3px solid #7a1020;border-radius:14px;padding:8px 20px;font-size:34px;color:#ff5252;letter-spacing:2px;animation:bossin 2.4s ease-out both">${L("⚠ BOSS 来袭 ⚠", "⚠ BOSS INCOMING ⚠")}</span></div>`;
  html += `<div id="coinplate" class="absolute coinplate" style="right:calc(${RAIL} + 20px);top:${topPad};--ring:${ringCss("topbar")}">
    <span class="coin" id="coinicon"></span><span id="coins" class="stroke-s coinnum">${fmt(shown)}</span></div>`;

  // ---- 连击新纪录 banner: rides S.record for 2.4 s after the volley lands
  if (s.record && Date.now() - (recSeen[s.record.at] ??= Date.now()) < 2400) {
    const r = s.record;
    html += `<div id="rec-${r.at}" style="position:absolute;left:50%;top:30%;transform:translateX(-50%);text-align:center;pointer-events:none;animation:recpop 2.4s ease-out forwards;z-index:30">
      <div class="stroke-s" style="font-size:${L(34, 24)}px;color:#ffd23f;letter-spacing:${L(2, 0)}px;white-space:nowrap">${L(`连击新纪录 ${r.n}!`, `New combo record ${r.n}!`)}</div>
      ${r.prev ? `<div class="stroke-s" style="font-size:15px;color:#fff;opacity:.85">${L(`上次最高 ${r.prev}`, `Previous best ${r.prev}`)}</div>` : ""}
      <div class="stroke-s" style="font-size:28px;color:#46ff6e;margin-top:2px">${r.heal > 0 ? L(`回血 +${fmt(r.heal)}`, `Heal +${fmt(r.heal)}`) : L("血量已满", "HP full")}</div></div>`;
  }
  // ---- combo: red number + 连击, tilted, near the right wall; it kicks per hit and fades itself 1.2 s after the last
  if ((s.combo ?? 0) >= 2 && (phase === "fire" || phase === "step")) {
    const big = s.combo >= 20 ? "#ff1f6a" : "var(--red)";
    // P4-R7：右侧按字号多留一段「踢一下」必须的空间（这一条修的是**被右屏边裁掉一截**）。
    // 病根不在锚点，在动画：#combo-N 上是 `transform:rotate(-8deg)` + `animation:kick`，
    // 而 @keyframes kick 的 0% 帧是 `scale(1.8) rotate(-14deg)` —— 整块的**绘制 bbox 从中心甩出去**，
    // 最右点超出盒右沿 (1.8·(W·cos14 + H·sin14) − W)/2。实测三画幅同一时刻都超 **34.3px**
    // （combo=5、fs=54：W=47.25、H=76.6），再加 5px 白描边阴影 ×1.8 = 9px；
    // 而锚点离右边只有 18px、视口 390/2208/2241 —— 于是**每一拍连击的头 200ms 都被切掉一截**
    // （R6 §1.4 记的「被右屏边裁掉一截」就是它，不是量错）。
    // 所以留白是**按字号算的**，不是一个定值：连击越大、位数越多，留白越大
    //   W ≈ 0.875·fs·位数（Silkscreen 数字，fs=54 时实测 47.25）、H ≈ 0.9·fs + 28（连击那行 4+24）。
    // 推导与实测落在 docs/shots/p4-r7/combo/，改 @keyframes kick 的话这段要跟着重算。
    const cfs = Math.min(80, 50 + s.combo * 0.8);
    const cW = 0.875 * cfs * String(s.combo).length, cH = 0.9 * cfs + 28;
    const cKick = Math.ceil((1.8 * (cW * Math.cos(14 * Math.PI / 180) + cH * Math.sin(14 * Math.PI / 180)) - cW) / 2) + 9;
    html += `<div class="absolute text-center" style="right:calc(${RAIL} + 18px + ${cKick}px);top:calc(${topPad} + 70px)">
      <div id="combo-${s.combo}" style="transform:rotate(-8deg);animation:kick .2s ease-out,cfade .35s 1.2s forwards">
        <div style="color:${big};font-size:${Math.min(80, 50 + s.combo * 0.8)}px;line-height:.9;-webkit-text-stroke:0;text-shadow:-3px -3px 0 #fff,3px -3px 0 #fff,-3px 3px 0 #fff,3px 3px 0 #fff,0 -3px 0 #fff,0 3px 0 #fff,-5px 0 0 #fff,5px 0 0 #fff,0 7px 0 #7a0014,4px 7px 0 #7a0014">${s.combo}</div>
        <div style="color:${big};font-size:19px;margin-top:4px;text-shadow:-2px -2px 0 #fff,2px -2px 0 #fff,-2px 2px 0 #fff,2px 2px 0 #fff,0 3px 0 #7a0014">${L("连击", "COMBO")}</div>
      </div></div>`;
  }

  // ---- hero status plate, pinned under the hero: ammo chip + HP chip in one container language
  // (ink pill · white border · pixel-stroke digits; green stays as the bar fill) on ONE world anchor
  if (s.heroId) {
    const col = hpPct < 30 ? "linear-gradient(#ff7a7a,#e52e2e)" : "linear-gradient(#7cf09a,#2fbf5c)";
    const balls = (phase === "aim" || phase === "fire") ? `<div class="ballchip"><span class="balldot"></span><span class="stroke-s" style="font-size:16px;line-height:1.15">×${phase === "fire" ? s.ballsLeft : s.balls}</span></div>` : "";
    html += `<div data-hero-hp data-clamp="bottom" data-clamp-x data-world-anchor="${s.heroId}" data-anchor-offset="0 0.1 0.92" style="transform:translate(-50%,0)"><div class="heroplate" style="--ring:${ringCss("footer")}">${balls}
      <div class="hpchip" style="${hurt ? "animation:shake .3s" : healed ? "animation:glow .6s" : ""}">
        <div class="hplag" style="width:${hpPct}%"></div>
        <div class="hpfill" style="width:${hpPct}%;background:${col};border-radius:${hpPct > 92 ? 999 : 11}px 0 0 ${hpPct > 92 ? 999 : 11}px"></div>
        <div class="hpnum stroke-s" style="color:${healed ? "#d8ffe2" : "#fff"}">${fmt(s.hp)}</div></div></div></div>`;
  }

  // ---- skill toast after a pick: centred chip under the top bar, fades in and out on its own
  if (s.lastPick && now - (s.pickedAt ?? 0) < 2600 && phase !== "cards") {
    const c = { name: cardName(s.lastPick), desc: cardDesc(s.lastPick) };
    html += `<div id="toast-${s.pickedAt}" class="toast flex items-center">
      ${icon(s.lastPick, 44)}<div><div style="font-size:17px">${c.name ?? ""}</div><div style="font-size:11px;opacity:.85;font-weight:400">${c.desc ?? ""}</div></div></div>`;
  }

  // ---- owned skills, bottom-left
  const owned = Object.entries(s.skills ?? {});
  if (owned.length) html += `<div class="absolute skilltray" style="left:12px;bottom:calc(var(--spawn-safe-area-bottom,0px) + 12px)">${owned.map(([k, l]) => `<div style="position:relative">${icon(k, 32)}${l > 1 ? `<span class="stroke-s" style="position:absolute;right:-3px;bottom:-4px;font-size:12px">${l}</span>` : ""}</div>`).join("")}</div>`;

  // ---- first-seconds hint: a fading strip in the reserved bottom lane — the battlefield's top row stays clear
  // (never under a menu/pause panel: a full-screen panel owns the whole viewport, P9-r3)
  if (phase === "aim" && !s.menu && !s.paused && (s.round ?? 1) === 1 && now - (s.startedAt ?? 0) < 9000) html += `<div id="hintdock" class="hintdock"><div class="hintpill" id="hintpill">${isTouch() ? L("按住目标瞄准，松手发射", "Press your target to aim, lift to fire") : L("按住拖动瞄准，松手发射", "Hold & drag to aim, release to fire")}</div></div>`;

  // ---- skill cards
  if (phase === "cards" && s.cards) {
    const free = (s.rerolls ?? 0) > 0, rich = (s.coins ?? 0) >= REROLL_COST;
    html += `<div class="absolute inset-0 pointer-events-auto" ${SCRIM} style="background:#0b1030b0;animation:fadein .2s"></div>
    <div data-modal class="panel pointer-events-auto" style="top:50%;transform:translateY(-50%)"><div style="animation:pop .3s ease-out">
      <div class="phead stroke" style="${s.cardsBonus ? "background:linear-gradient(#ffd23f,#f0a300)" : ""}">${s.cardsBonus ? L("❓ 技能补给", "❓ Bonus Card") : L("选择技能", "Pick a Skill")}</div>
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
      ${s.cards.map((id, i) => { const c = { name: cardName(id), desc: cardDesc(id) }, lvl = s.skills?.[id] ?? 0; return `<button class="card" id="card-${i}-${id}-${s.cardsAt}" ${mbtn(`card-${i}`, `${L("选择技能卡", "Choose skill card")}: ${c.name ?? id}`, `Choose skill card: ${c.name ?? id}`)} style="animation:pop .3s ${i * 0.07}s ease-out both" onclick="sendAction('pick',{i:${i}})">
        ${icon(id, 52)}
        <div style="color:var(--ink);flex:1;min-width:0"><div style="font-size:18px;color:#2a5bd7">${c.name ?? id}${lvl ? ` <span style="font-size:11px;color:#fff;background:#f5a300;border-radius:6px;padding:1px 5px;vertical-align:2px">Lv${lvl}→${lvl + 1}</span>` : ` <span style="font-size:11px;color:#fff;background:#2fc265;border-radius:6px;padding:1px 5px;vertical-align:2px">${L("新", "NEW")}</span>`}</div><div style="font-size:12px;color:#5a6484;font-weight:400;line-height:1.3">${c.desc ?? ""}</div></div></button>`; }).join("")}
      <div class="flex justify-center" style="margin-top:4px;gap:12px">
        <button class="btn ${free ? "" : "off"}" ${mbtn("reroll-free", `${L("免费重置技能卡", "Free reroll")} x${s.rerolls ?? 0}`, `Free reroll x${s.rerolls ?? 0}`)} style="background:linear-gradient(#5be38a,#27b556);height:44px;flex:1;max-width:140px;font-size:17px" onclick="sendAction('reroll',{paid:false})">
          <svg width="20" height="20" viewBox="0 0 20 20"><path d="M16 7a7 7 0 1 0 1 5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M17 2v6h-6z" fill="#fff"/></svg><span class="stroke-s">${L("重置", "Reroll")}</span><span class="stroke-s" style="font-size:12px">×${s.rerolls ?? 0}</span></button>
        <button class="btn ${rich ? "" : "off"}" ${mbtn("reroll-paid", `${L("花金币重置技能卡", "Reroll with coins")} ${REROLL_COST}`, `Reroll with coins ${REROLL_COST}`)} style="background:linear-gradient(#ffd966,#f5a300);height:44px;flex:1;max-width:140px;font-size:17px" onclick="sendAction('reroll',{paid:true})">
          <span class="coin" style="width:18px;height:18px"></span><span class="stroke-s" style="font-size:13px">${REROLL_COST}</span><span class="stroke-s">${L("重置", "Reroll")}</span></button>
      </div></div></div></div>`;
  }

  // ---- paused
  if (s.paused) html += `<div class="absolute inset-0 pointer-events-auto flex flex-col items-center justify-center" ${SCRIM} style="background:#0b1030a8;gap:16px;padding-right:${RAIL};padding-left:12px" onclick="sendAction('pause')"><div class="stroke" style="font-size:46px;letter-spacing:2px">${L("暂停", "Paused")}</div><button class="btn" ${mbtn("resume", "继续游戏", "Resume")} style="background:linear-gradient(#5be38a,#27b556);height:54px;width:200px;font-size:22px"><span class="stroke-s">${L("继续", "Resume")}</span></button><div style="font-size:13px;opacity:.75;font-weight:400">${L("点击任意处继续 · P / ESC", "Tap anywhere to resume · P / ESC")}</div></div>`;

  // ---- game over: the revive card counts down first, then the result card
  if (phase === "over") {
    const overAt = s.overAt ?? now, elapsed = Math.max(0, now - overAt);
    const left = Math.max(0, Math.ceil(REVIVE_S - elapsed / 1000));
    const canRevive = !s.revived && left > 0 && declinedFor !== overAt;
    html += `<div class="absolute inset-0 pointer-events-auto" ${SCRIM} style="background:#0b1030c0;animation:fadein .4s"></div>`;
    html += `<div id="revive" data-modal data-over="${overAt}" class="panel pointer-events-auto text-center" style="top:50%;transform:translateY(-50%);${canRevive ? "" : "display:none"}"><div style="animation:pop .35s ease-out">
      <div class="phead stroke">${L("复活", "Revive")}<button class="xbtn" ${mbtn("x-revive", L("放弃复活", "Give up the revive"), L("Give up the revive", "Give up the revive"))} onclick="declineRevive()">${closeGlyph}</button></div>
      <div style="color:var(--ink);padding:12px 14px 14px">
        <div style="font-size:19px">${L("差一点就守住了！", "So close!")}</div>
        <div style="position:relative;width:118px;height:118px;margin:10px auto 12px">
          <svg width="118" height="118" viewBox="0 0 100 100" style="transform:rotate(-90deg)"><circle cx="50" cy="50" r="40" fill="#fff" stroke="#dde6f5" stroke-width="12"/>
            <circle cx="50" cy="50" r="40" fill="none" stroke="#ffc21a" stroke-width="12" stroke-linecap="round" stroke-dasharray="251" style="animation:ring ${REVIVE_S}s linear -${(elapsed / 1000).toFixed(2)}s forwards"/></svg>
          <div id="rv-num" class="stroke" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:50px;color:#ffd23f">${left}</div></div>
        <div style="display:flex;align-items:center;gap:10px;background:#fff;border:3px solid #bcd0f0;border-radius:14px;padding:8px 10px;text-align:left">
          <svg width="44" height="40" viewBox="0 0 48 44" style="flex:none"><path d="M24 41S5 29 5 16a9 9 0 0 1 19-4 9 9 0 0 1 19 4c0 13-19 25-19 25z" fill="#ff4d6a" stroke="#1d2340" stroke-width="3" stroke-linejoin="round"/><path d="M13 14a5 5 0 0 1 6-3" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>
          <div style="flex:1"><div style="font-size:17px">${L("100% 满血", "100% HP")}</div><div style="font-size:12px;color:#5a6484;font-weight:400">${L("并清除最靠近英雄的三排怪物", "and clear the three rows closest to you")}</div></div></div>
        <button class="btn" ${mbtn("revive", L("免费复活", "Free Revive"), L("Free Revive", "Free Revive"))} style="background:linear-gradient(#5be38a,#27b556);height:54px;font-size:23px;margin:14px auto 10px;width:210px;animation:pulse 1s infinite" onclick="sendAction('revive')"><span class="stroke-s">${L("免费复活", "Free Revive")}</span></button>
        <button class="lnkbtn" ${mbtn("no-thanks", L("不，谢谢", "No thanks"), L("No thanks", "No thanks"))} style="font-size:15px;color:#6b7597;padding:12px 24px" onclick="declineRevive()">${L("不，谢谢", "No thanks")}</button>
      </div></div></div>`;
    html += `<div id="result" data-modal class="panel pointer-events-auto text-center" style="top:50%;transform:translateY(-50%);${canRevive ? "display:none" : ""}"><div style="animation:pop .35s ease-out">
      <div class="phead stroke" style="background:linear-gradient(#ff7a7a,#e53b3b)">${L("游戏结束", "Game Over")}</div>
      <div style="color:var(--ink);padding:14px">
        <div style="font-size:15px;color:#5a6484">${L(`第${s.level ?? 1}关 · 坚持到第`, `Level ${s.level ?? 1} · reached wave`)}</div>
        <div class="stroke" style="font-size:64px;line-height:1.05;color:#ffd23f">${s.round ?? 1}</div>
        <div style="font-size:15px;color:#5a6484;margin-bottom:12px">${L("波", "")} / ${s.waves ?? 30}${(s.round ?? 1) >= (s.best ?? 0) ? ` <span style="color:#fff;background:#f5a300;border-radius:6px;padding:1px 6px;font-size:12px">${L("新纪录", "NEW BEST")}</span>` : ""}</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px">
          ${[[L("最高连击", "Best combo"), s.bestCombo ?? 0, "#ff2d2d"], [L("击败", "Kills"), s.kills ?? 0, "#2a5bd7"], [L("最佳回合", "Best wave"), s.best ?? s.round ?? 1, "#f5a300"]].map(([l, v, c]) => `<div style="background:#fff;border:3px solid #bcd0f0;border-radius:12px;padding:6px 2px"><div style="font-size:11px;color:#6b7597;font-weight:400">${l}</div><div style="font-size:22px;color:${c}">${fmt(v)}</div></div>`).join("")}
        </div>
        ${scoreLine(s)}
        <div style="display:flex;gap:8px;justify-content:center">
          <button class="btn" ${mbtn("retry", L("重新挑战", "Try Again"), L("Try Again", "Try Again"))} style="background:linear-gradient(#6aa8ff,#2f6fe0);height:52px;font-size:20px;flex:1" onclick="sendAction('restart')"><span class="stroke-s">${L("重新挑战", "Try Again")}</span></button>
          <button class="btn" ${mbtn("trophy-result", L("查看排行榜", "Open the leaderboard"), L("Open the leaderboard", "Open the leaderboard"))} style="background:linear-gradient(#ffd45a,#f0a300);height:52px;font-size:20px;width:64px" onclick="sendAction('menu',{m:'board',tab:'level'})">${trophySvg(26)}</button></div>
      </div></div></div>`;
  }

  // ---- level clear: stars drop in one by one, the score, the rank, then next / again / board
  if (phase === "win") {
    const r = s.result ?? {}, st = r.stars ?? 1;
    html += `<div class="absolute inset-0 pointer-events-auto" ${SCRIM} style="background:#0b1030b0;animation:fadein .4s"></div>`;
    // 喜庆: confetti rain + a big 恭喜通关 banner, then the result card pops in under it
    const CC = ["#ff4d6d", "#ffd23f", "#3ddc84", "#4dabff", "#c77dff", "#ff9a3c"];
    let conf = "";
    for (let i = 0; i < 46; i++) { const k = (i * 37 + (s.level ?? 1) * 11) % 100; conf += `<i style="left:${(i * 53) % 100}%;background:${CC[i % 6]};width:${6 + (k % 6)}px;height:${10 + (k % 8)}px;animation:confall ${2.4 + (k % 20) / 10}s ${(i % 12) * 0.12}s linear both, confspin ${0.6 + (k % 7) / 10}s linear infinite"></i>`; }
    html += `<div id="conf-${s.overAt}" class="absolute inset-0" style="pointer-events:none;overflow:hidden;z-index:45">${conf}</div>`;
    html += `<div id="cheer-${s.overAt}" class="absolute stroke" style="left:50%;top:9%;z-index:46;pointer-events:none;white-space:nowrap;font-size:44px;color:#ffd23f;letter-spacing:4px;animation:cheer 2.6s ease-out both${st >= 3 ? ", cheerbeat 0.9s 2.6s infinite" : ""}">${st >= 3 ? L("🌟 完美通关 🌟", "🌟 PERFECT 🌟") : L("🎉 恭喜通关 🎉", "🎉 LEVEL CLEAR 🎉")}</div>`;
    html += `<div id="win-${s.overAt}" data-modal class="panel pointer-events-auto text-center" style="top:50%;transform:translateY(-50%)"><div style="animation:pop .4s .9s ease-out both">
      <div class="phead stroke" style="background:linear-gradient(#ffd45a,#f0a300)">${L(`第${s.level}关 通关!`, `Level ${s.level} clear!`)}</div>
      <div style="color:var(--ink);padding:12px 14px 14px">
        <div style="display:flex;justify-content:center;gap:6px;margin:2px 0 6px">${[1, 2, 3].map((i) => `<svg width="${i === 2 ? 70 : 56}" height="${i === 2 ? 70 : 56}" viewBox="0 0 48 48" style="${i === 2 ? "margin-top:-8px;" : ""}animation:starin .45s ${0.25 + i * 0.25}s both"><path d="M24 4l6 13 14 1.5-10.5 9.5 3 14L24 35l-12.5 7 3-14L4 18.5 18 17z" fill="${i <= st ? "#ffd23f" : "#d5dcea"}" stroke="#1d2340" stroke-width="3" stroke-linejoin="round"/></svg>`).join("")}</div>
        <div style="font-size:12px;color:#6b7597;font-weight:400;margin-bottom:8px">${st >= 3 ? L("完美通关!", "Perfect clear!") : st === 2 ? L("血量 ≥80% 且不复活 得三星", "HP ≥80% with no revive for three stars") : L("通关时血量 ≥50% 得两星", "Clear with HP ≥50% for two stars")}</div>
        ${scoreLine(s)}
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px">
          ${[[L("最高连击", "Best combo"), s.bestCombo ?? 0, "#ff2d2d"], [L("击败", "Kills"), s.kills ?? 0, "#2a5bd7"], [L("剩余血量", "HP left"), s.hp ?? 0, "#22a355"]].map(([l, v, c]) => `<div style="background:#fff;border:3px solid #bcd0f0;border-radius:12px;padding:6px 2px"><div style="font-size:11px;color:#6b7597;font-weight:400">${l}</div><div style="font-size:20px;color:${c}">${fmt(v)}</div></div>`).join("")}
        </div>
        <div style="display:flex;gap:8px">
          ${(s.level ?? 1) < 20 ? `<button class="btn" ${mbtn("next", L("下一关", "Next level"), L("Next level", "Next level"))} style="background:linear-gradient(#5be38a,#27b556);height:52px;font-size:20px;flex:1.4;animation:pulse 1.2s infinite" onclick="sendAction('next')"><span class="stroke-s">${L("下一关 ▶", "Next ▶")}</span></button>` : `<button class="btn" disabled aria-disabled="true" ${mbtn("allclear", L("已全部通关", "All levels cleared"), L("All levels cleared", "All levels cleared"))} style="background:linear-gradient(#c77dff,#8b2fd6);height:52px;font-size:18px;flex:1.4"><span class="stroke-s">${L("全部通关!", "All clear!")}</span></button>`}
          <button class="btn" ${mbtn("again", L("再来一次", "Play again"), L("Play again", "Play again"))} style="background:linear-gradient(#6aa8ff,#2f6fe0);height:52px;font-size:17px;flex:1" onclick="sendAction('restart')"><span class="stroke-s">${L("再来", "Again")}</span></button>
          <button class="btn" ${mbtn("trophy-win", L("查看排行榜", "Open the leaderboard"), L("Open the leaderboard", "Open the leaderboard"))} style="background:linear-gradient(#ffd45a,#f0a300);height:52px;font-size:20px;width:56px" onclick="sendAction('menu',{m:'board',tab:'level'})">${trophySvg(26)}</button>
        </div></div></div></div>`;
  }

  // ---- level map: 20 tiles, stars under each, locked ones grey
  if (s.menu === "help") html += helpPanel(topPad);
  if (s.menu === "levels") {
    const un = s.devOpen ? 20 : s.unlocked ?? 1;
    html += `<div class="absolute inset-0 pointer-events-auto" style="background:#0b1030a0;z-index:40" ${SCRIM} onclick="sendAction('menu',{m:'levels'})"></div>`;
    html += `<div data-modal class="panel pointer-events-auto" style="top:50%;transform:translateY(-50%);z-index:41"><div style="animation:pop .3s ease-out">
      <div class="phead stroke">${L("选择关卡", "Levels")}<button class="xbtn" ${mbtn("x-levels", L("关闭选关", "Close the level map"), L("Close the level map", "Close the level map"))} onclick="sendAction('menu',{m:'levels'})">${closeGlyph}</button></div>
      <div style="padding:12px;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;color:var(--ink)">
        ${Array.from({ length: 20 }, (_, i) => { const n = i + 1, open = n <= un, st = s.stars?.[n] ?? 0, cur = n === s.level;
          return `<button class="tile" ${open ? mbtn(`tile-${n}`, `${L("进入关卡", "Go to level")} ${lvTag(n)}${st ? ` ${L("已得", "earned")} ${st} ★` : ""}`, `Go to level ${lvTag(n)}${st ? ` ${st} stars earned` : ""}`) : 'type="button" disabled aria-disabled="true"'} style="background:${!open ? "#aeb8c6" : cur ? "linear-gradient(#ffd45a,#f0a300)" : n % 5 === 0 ? "linear-gradient(#c77dff,#8b2fd6)" : "linear-gradient(#6aa8ff,#2f6fe0)"};${open ? "" : "cursor:default"}" ${open ? `onclick="sendAction('level',{n:${n}})"` : ""}>
            ${open ? `<div class="stroke-s" style="font-size:22px;line-height:1;color:#fff">${n}</div><div style="font-size:10px;letter-spacing:-1px;margin-top:2px">${[1, 2, 3].map((k) => `<span style="color:${k <= st ? "#ffe45c" : "#ffffff55"}">★</span>`).join("")}</div>` : `<svg width="20" height="22" viewBox="0 0 20 22"><rect x="2" y="9" width="16" height="12" rx="3" fill="#fff" stroke="#1d2340" stroke-width="2"/><path d="M6 9V6a4 4 0 0 1 8 0v3" fill="none" stroke="#1d2340" stroke-width="2.4"/></svg><div style="font-size:11px;color:#fff">${n}</div>`}</button>`; }).join("")}
      </div>
      <div style="text-align:center;font-size:13px;color:#5a6484;padding:0 0 12px;font-weight:400">${L("总星数", "Stars")} <b style="color:#f0a300">${Object.values(s.stars ?? {}).reduce((a, b) => a + b, 0)}</b> / 60 · ${L("通关解锁下一关", "clear a level to unlock the next")}</div>
    </div></div>`;
  }

  // ---- leaderboard: this level's top 10, or the total-stars board
  if (s.menu === "board") {
    const b = s.board, tab = b?.tab ?? "level", lvl = b?.level ?? s.level ?? 1;
    html += `<div class="absolute inset-0 pointer-events-auto" style="background:#0b1030a0;z-index:40" ${SCRIM} onclick="sendAction('menu',{m:'board'})"></div>`;
    html += `<div data-modal class="panel pointer-events-auto" style="top:50%;transform:translateY(-50%);z-index:41;max-height:calc(100vh - 40px);overflow:auto"><div style="animation:pop .3s ease-out">
      <div class="phead stroke" style="background:linear-gradient(#ffd45a,#f0a300)"><span style="display:inline-flex;align-items:center;gap:6px">${trophySvg(22)}${L("排行榜", "Leaderboard")}</span><button class="xbtn" ${mbtn("x-board", L("关闭排行榜", "Close the leaderboard"), L("Close the leaderboard", "Close the leaderboard"))} onclick="sendAction('menu',{m:'board'})">${closeGlyph}</button></div>
      <div style="padding:10px 12px 12px;color:var(--ink)">
        <div style="display:flex;gap:6px;margin-bottom:8px;text-align:center">
          <button class="tab" ${mbtn("tab-level", `${L("本关排行榜", "Leaderboard for")} ${lvTag(lvl)}`, `Leaderboard for ${lvTag(lvl)}`)} aria-pressed="${tab === "level"}" style="background:${tab === "level" ? "#3b82f6;color:#fff" : "#fff"}" onclick="sendAction('menu',{m:'board',tab:'level',lvl:${lvl}})">${lvTag(lvl)}</button>
          <button class="tab" ${mbtn("tab-stars", L("总星榜", "Total stars board"), L("Total stars board", "Total stars board"))} aria-pressed="${tab === "stars"}" style="background:${tab === "stars" ? "#3b82f6;color:#fff" : "#fff"}" onclick="sendAction('menu',{m:'board',tab:'stars'})">${L("总星榜", "Total Stars")}</button></div>
        ${tab === "level" ? `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:14px">
          <button class="navstep" ${lvl > 1 ? `${mbtn("board-prev", L("上一关的排行榜", "Previous level board"), L("Previous level board", "Previous level board"))} onclick="sendAction('menu',{m:'board',tab:'level',lvl:${lvl - 1}})"` : 'type="button" disabled aria-disabled="true" style="opacity:.3"'}>◀</button>
          <span>${b?.rank ? `${L("我的名次", "My rank")} <b style="color:#f0a300">${L(`第${b.rank}名`, `#${b.rank}`)}</b>` : L("还没有成绩", "No score yet")}</span>
          <button class="navstep" ${lvl < 20 ? `${mbtn("board-next", L("下一关的排行榜", "Next level board"), L("Next level board", "Next level board"))} onclick="sendAction('menu',{m:'board',tab:'level',lvl:${lvl + 1}})"` : 'type="button" disabled aria-disabled="true" style="opacity:.3"'}>▶</button></div>` : ""}
        <div style="display:flex;flex-direction:column;gap:5px">
          ${!b ? `<div style="text-align:center;padding:20px;color:#6b7597">${L("读取中…", "Loading…")}</div>` : b.error ? `<div style="text-align:center;padding:20px;color:#e53b3b">${L("排行榜暂时读不到", "Leaderboard unavailable")}</div>` : !b.top.length ? `<div style="text-align:center;padding:20px;color:#6b7597">${L("还没有人上榜，快来当第一名!", "No one here yet. Be the first!")}</div>` :
            b.top.map((r, i) => `<div class="brow" style="${r.me ? "background:#fff4c9;border-color:#f0a300" : ""}">
              ${i < 3 ? `<span class="rank" style="background:${["#ffd23f", "#d8e2f0", "#f0b27a"][i]}">${i + 1}</span>` : `<span style="width:24px;text-align:center;font-size:13px;color:#8a94ad;flex:none">${i + 1}</span>`}
              <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.name)}${r.me ? ` <span style="font-size:11px;color:#f0a300">(${L("我", "me")})</span>` : ""}</span>
              ${tab === "stars" ? `<span style="color:#f0a300">★${r.stars}</span><span style="font-size:12px;color:#6b7597;width:66px;text-align:right">${fmt(r.score)}</span>` : `<span style="font-size:12px;color:#f0a300;letter-spacing:-1px">${"★".repeat(r.stars ?? 0)}</span><span style="font-size:12px;color:#6b7597">${r.stars ? "" : L(`${r.wave}波`, `W${r.wave}`)}</span><span style="width:70px;text-align:right;color:#2a5bd7">${fmt(r.score)}</span>`}</div>`).join("")}
        </div></div></div></div>`;
  }

  // ---- progress board
  if (s.showProgress && player.isEditor) {
    html += `<div class="absolute pointer-events-auto" style="left:12px;top:calc(${topPad} + 88px);width:min(330px,calc(100vw - 36px - ${RAIL}));max-height:65vh;overflow:auto;background:#1d2340ee;border:3px solid #000;border-radius:12px;padding:10px;font-size:12px;font-weight:400">
      <div style="font-size:16px;margin-bottom:6px">打磨进度 · 第 ${WAVE} 波 <button class="lnkbtn" ${mbtn("progress-close", L("关闭进度面板", "Close the progress board"), L("Close the progress board", "Close the progress board"))} style="float:right;font-size:14px;padding:0 2px" onclick="sendAction('progress')">✕</button></div>
      ${PIECES.map((p) => `<div style="border-top:1px solid #ffffff22;padding:5px 0"><div><b>${p.name}</b> <span style="opacity:.7">第${p.round}轮</span> <span style="float:right;color:${p.verdict === "胜" ? "#39d26b" : p.verdict === "负" ? "#ff7a7a" : "#ffd23f"}">${p.verdict}</span></div><div style="opacity:.75">${p.note}</div></div>`).join("")}
    </div>`;
  }
  html += `</div>`;
  return html;
}

// coins burst from the kill, arc to the counter, and the counter bumps as each lands
const recSeen = {};
export function onMount(container) {
  // the tutorial hint steps aside on the first press anywhere: the player has the message (capture: aimpad's own handlers must still get it)
  const hintBye = () => document.getElementById("hintpill")?.classList.add("bye");
  container.addEventListener("pointerdown", hintBye, true);
  const off = window.spawn?.on?.("event", (name, payload) => {
    if (name !== "coins") return;
    const a = innerWidth / innerHeight, p = project({ x: payload.x, y: 0.5, z: payload.z }, a);
    const target = document.getElementById("coinicon")?.getBoundingClientRect();
    const tx = target ? target.left + target.width / 2 : innerWidth - 60, ty = target ? target.top + target.height / 2 : 30;
    const sx = p.u * innerWidth, sy = p.v * innerHeight;
    const n = payload.n ?? 4; flying += n;
    for (let i = 0; i < n; i++) {
      const c = document.createElement("div");
      c.style.cssText = "position:fixed;left:0;top:0;width:20px;height:20px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff7c2,#ffd23f 45%,#f0a300 75%,#c77a00);border:2px solid #7a4600;box-shadow:inset -2px -2px 0 #d68a00;pointer-events:none;z-index:50";
      container.appendChild(c);
      const ang = Math.random() * Math.PI * 2, r = 22 + Math.random() * 36, mx = sx + Math.cos(ang) * r, my = sy + Math.sin(ang) * r - 18;
      const cx = (mx + tx) / 2 - 60, cy = Math.min(my, ty) + 40;
      const anim = c.animate([
        { transform: `translate(${sx - 10}px,${sy - 10}px) scale(.3)`, easing: "cubic-bezier(.2,.8,.3,1)" },
        { transform: `translate(${mx - 10}px,${my - 10}px) scale(1.15)`, offset: 0.28, easing: "linear" },
        { transform: `translate(${mx - 10}px,${my - 10}px) scale(1.05)`, offset: 0.38, easing: "cubic-bezier(.55,0,.9,.5)" },
        { transform: `translate(${cx - 10}px,${cy - 10}px) scale(1)`, offset: 0.72, easing: "cubic-bezier(.3,0,.8,1)" },
        { transform: `translate(${tx - 10}px,${ty - 10}px) scale(.7)` },
      ], { duration: 720 + i * 70, fill: "forwards" });
      anim.onfinish = () => {
        c.remove();
        flying = Math.max(0, flying - 1);
        shown = flying === 0 ? coinTarget : Math.min(coinTarget, shown + Math.ceil((coinTarget - shown) / (flying + 1)));
        paintCoins();
        document.getElementById("coinicon")?.animate([{ transform: "scale(1.45) rotate(20deg)", filter: "brightness(1.6)" }, { transform: "scale(1)" }], { duration: 180 });
        document.getElementById("coins")?.animate([{ transform: "scale(1.3)", color: "#ffe27a" }, { transform: "scale(1)" }], { duration: 180 });
      };
    }
  });
  // the revive countdown ticks on its own clock; at zero the result card takes over
  const iv = setInterval(() => {
    const r = document.getElementById("revive"), n = document.getElementById("rv-num");
    if (!r || !n || r.style.display === "none") return;
    const over = Number(r.dataset.over), left = Math.max(0, Math.ceil(REVIVE_S - (Date.now() - skew - over) / 1000));
    if (n.textContent !== String(left)) { n.textContent = String(left); n.animate([{ transform: "scale(1.35)" }, { transform: "scale(1)" }], { duration: 200 }); }
    if (left <= 0) { declinedFor = over; showResult(); }
  }, 200);
  container._off = () => { off?.(); clearInterval(iv); clearTimeout(settleT); container.removeEventListener("pointerdown", hintBye, true); };
}
export function onDestroy(container) { container._off?.(); }
