---
name: game-lab
description: A picture-book spread of seven browser games, dyed by the one about to be played.
colors:
  # Role slots. These four values are the resting :root paint (Zombie Attack). The active game replaces all four together.
  field: "#143018"
  ink: "#e7f6d8"
  btn: "#f2c14e"
  btn-ink: "#1a1408"
  gutter: "color-mix(in srgb, var(--field) 36%, black)"
  pelican-field: "#f6d7b0"
  pelican-ink: "#2a160f"
  pelican-btn: "#b81d32"
  pelican-btn-ink: "#fff6f4"
  spire-field: "#12100e"
  spire-ink: "#f6ecd8"
  spire-btn: "#e2a23a"
  spire-btn-ink: "#1a1208"
  zombie-field: "#143018"
  zombie-ink: "#e7f6d8"
  zombie-btn: "#f2c14e"
  zombie-btn-ink: "#1a1408"
  tank-field: "#d7ecf8"
  tank-ink: "#102033"
  tank-btn: "#e4572a"
  tank-btn-ink: "#2a0906"
  bounce-field: "#e7f3f8"
  bounce-ink: "#1b2a38"
  bounce-btn: "#0a5e57"
  bounce-btn-ink: "#f4fffd"
  cargo-field: "#0c1016"
  cargo-ink: "#f3efe6"
  cargo-btn: "#f5b321"
  cargo-btn-ink: "#1a1204"
  drift-field: "#123a72"
  drift-ink: "#f4f8ff"
  drift-btn: "#ff5a1f"
  drift-btn-ink: "#1a0a04"
typography:
  display:
    fontFamily: "Fredoka, \"Noto Sans SC\", sans-serif"
    fontSize: "clamp(2.5rem, 5vw, 4.75rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.03em"
  display-zh:
    fontFamily: "Fredoka, \"Noto Sans SC\", sans-serif"
    fontSize: "clamp(2.5rem, 5vw, 4.75rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "0em"
  headline:
    fontFamily: "Fredoka, \"Noto Sans SC\", sans-serif"
    fontSize: "1.35rem"
    fontWeight: 700
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Fredoka, \"Noto Sans SC\", sans-serif"
    fontSize: "0.95rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Fredoka, \"Noto Sans SC\", sans-serif"
    fontSize: "1.125rem"
    fontWeight: 500
    lineHeight: 1.45
  play:
    fontFamily: "Fredoka, \"Noto Sans SC\", sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    letterSpacing: "-0.02em"
  skip:
    fontFamily: "Fredoka, \"Noto Sans SC\", sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.45
  label:
    fontFamily: "Fredoka, \"Noto Sans SC\", sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.45
  label-current:
    fontFamily: "Fredoka, \"Noto Sans SC\", sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.45
rounded:
  control: "12px"
spacing:
  page: "1.25rem"
  page-desk: "1.7rem"
  spine: "16px"
  rail-x: "0.75rem"
  rail-y: "0.95rem"
components:
  button-play:
    backgroundColor: "{colors.btn}"
    textColor: "{colors.btn-ink}"
    typography: "{typography.play}"
    rounded: "{rounded.control}"
    padding: "0.7rem 1.35rem"
  button-skip:
    backgroundColor: "{colors.btn}"
    textColor: "{colors.btn-ink}"
    typography: "{typography.skip}"
    rounded: "{rounded.control}"
    padding: "0.6rem 1rem"
  button-lang:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    padding: "0.35rem 0"
  button-lang-current:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.label-current}"
    padding: "0.35rem 0"
  card-picture:
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    width: "100%"
  nav-mast:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    typography: "{typography.headline}"
    padding: "0.85rem 1.25rem 0.15rem"
---

# Design System: game-lab

## Overview

**Creative North Star: "The Open Picture Book"**

game-lab's hub is a picture book of the seven games, open to one page. The left page is a capture of that game. The right page is its name, one sentence, and a filled Play control, then the other six as picture-labels. The active game's field, ink, and button dye the whole spread: the ground, the type, text selection, the focus ring, and the scrollbar. This system is the hub page. The seven games keep their own interfaces.

Latin is Fredoka and Chinese is Noto Sans SC, both self-hosted. Turning the page is one motion: the new capture opens from a still-visible inset over 700ms, and the field color eases over 400ms. Reduced motion swaps in place. At rest every surface is flat. Hover lifts Play and the picture-labels under a neutral black shadow.

Zombie Attack's four colors are the stylesheet's resting paint, and the no-JS first paint. With script, the book opens on the game for that calendar date, and choosing a picture-label turns to that game. Confirmed rejections, kept out of the palette: oxblood (#7d0c14) on grey paper (#e2e2e2), greyscale museum or stock photographs, and a TikTok Sans monument wordmark.

**Key Characteristics:**

- The active game dyes the spread through field, ink, button, and button ink.
- The capture is full-bleed and full color; the other games are picture-labels.
- One radius, 12px, on Play, the skip link, and the picture-labels.
- Fredoka for Latin, Noto Sans SC for Chinese, at weights 500 and 700.
- One 700ms clip-path reveal and a 400ms field ease; reduced motion is instant.
- Flat at rest; a neutral black shadow appears only on hover.

## Colors

The book has no shared palette. Four role colors are in play at once, and each of the seven games brings its own set. `field`, `ink`, `btn`, and `btn-ink` in the frontmatter are the resting `:root` values. `color-scheme` is `dark` for Zombie Attack, Spirehold, Cargo Deck, and Drift Circuit, and `light` for Pelican Bike, Tank Rally, and Bounce Hero. The theme-color meta follows the active field.

### Primary

The button color is the only accent. It fills Play and the skip link, paints text selection, draws the focus ring and the selected picture's outline, and colors the scrollbar thumb. The button ink is the type on that fill.

- **Scarf Red** (#b81d32) on **Foam** (#fff6f4): Pelican Bike.
- **Path Gold** (#e2a23a) on **Dark Oak** (#1a1208): Spirehold.
- **Sunflower** (#f2c14e) on **Seed Brown** (#1a1408): Zombie Attack. This pair is the resting `:root` button.
- **Signal Orange** (#e4572a) on **Scorched Brown** (#2a0906): Tank Rally.
- **Deep Teal** (#0a5e57) on **Mint White** (#f4fffd): Bounce Hero.
- **Cargo Gold** (#f5b321) on **Pitch** (#1a1204): Cargo Deck.
- **Flare Orange** (#ff5a1f) on **Asphalt** (#1a0a04): Drift Circuit.

### Neutral

The field is the ground of the spread, including the page, the text page, and the scrollbar track. The ink is the type on that ground: the wordmark, the game name, the sentence, the picture-labels, and the legal line. These grounds are the games' own colors.

- **Coast Sand** (#f6d7b0) with **Umber** (#2a160f): Pelican Bike.
- **Spire Black** (#12100e) with **Card Parchment** (#f6ecd8): Spirehold.
- **Deep Lawn** (#143018) with **Pale Leaf** (#e7f6d8): Zombie Attack. This pair is the resting field and ink.
- **Rally Sky** (#d7ecf8) with **Night Water** (#102033): Tank Rally.
- **Ice Lane** (#e7f3f8) with **Lane Slate** (#1b2a38): Bounce Hero.
- **Hull Night** (#0c1016) with **Deck Ivory** (#f3efe6): Cargo Deck.
- **Circuit Blue** (#123a72) with **Headlight** (#f4f8ff): Drift Circuit.

The gutter is the field mixed 36% toward black: `color-mix(in srgb, var(--field) 36%, black)`. From 960px it is the book ground and the 16px spine between the pages. Below 960px the spine is hidden and the book ground is the field. An unloaded picture sits on a well of ink mixed 14% into the field: `color-mix(in srgb, var(--ink) 14%, var(--field))`.

### Named Rules

**The Drenched Field Rule.** The active game's field, ink, button, and button ink own the ground, the type, text selection, the focus ring, and the scrollbar. No shared paper sits behind them.

**The Whole Set Rule.** A game change replaces field, ink, button, and button ink together. A button from one game never sits on a field from another.

## Typography

**Display and body face:** Fredoka, then Noto Sans SC, then sans-serif.

Fredoka is self-hosted from `site/fonts/fredoka-latin.woff2`, a variable face limited to weights 500–700 and to Latin (`unicode-range` covers the Latin block, so Chinese does not draw in Fredoka). Noto Sans SC is self-hosted as two static files, weight 500 and weight 700. The built page uses only those two weights. The wordmark is the Latin name "game-lab", so it draws in Fredoka.

**Character:** A rounded, plain voice. The game name is large and tight. The sentence is a normal reading line. Labels are the same face, only smaller or heavier. Nothing is set in a second display family.

### Hierarchy

- **Display** (700, `clamp(2.5rem, 5vw, 4.75rem)`, line-height 1.02, letter-spacing -0.03em): the game name, and the only display line. It balances wraps. When the page language is Chinese, that letter-spacing becomes 0.
- **Headline** (700, 1.35rem, letter-spacing -0.03em): the wordmark. It inherits the body line-height. Tracking stays -0.03em in both languages because the word is Latin.
- **Title** (700, 0.95rem, line-height 1.2): the name under a picture-label. Long names may break anywhere.
- **Body** (500, 1.125rem, line-height 1.45): the page default and the one sentence under the name. The sentence measures at most 28em.
- **Play** (700, 1.125rem, letter-spacing -0.02em): the Play control, in both languages.
- **Skip** (700, 1.125rem, line-height 1.45): the skip link. It inherits the body size and sets weight 700. It does not use Play's letter-spacing.
- **Label** (500, 1rem, line-height 1.45): an idle language control, and the legal line (the legal line measures at most 36em). The current language is the same size at weight 700, with a 2px underline offset 0.28em.

### Named Rules

**The Two Faces Rule.** Latin is self-hosted Fredoka, weights 500–700. Chinese is self-hosted Noto Sans SC, weights 500 and 700. The stack is Fredoka, then Noto Sans SC, then sans-serif. Fredoka's unicode-range is Latin, so a Chinese run falls through.

**The Display Ceiling Rule.** The game name is the only display line: weight 700, `clamp(2.5rem, 5vw, 4.75rem)`, line-height 1.02. Chinese sets its letter-spacing to 0. Latin keeps -0.03em.

## Layout

The hub is one spread. Below 960px the source order is the layout: wordmark and language, then the capture, then the text page. The capture's minimum height is 42dvh. The text page holds the game name, the sentence, a full-width Play control, a two-column rail of picture-labels, and the legal line. Horizontal inset is 1.25rem. The rail's gap is 0.95rem by 0.75rem, with 4px of padding so a selected outline is not clipped. The page does not scroll sideways.

From 960px the spread is a grid: `minmax(0, 1.55fr) 16px minmax(17rem, 1fr)`, at least 100dvh tall. The book ground becomes the gutter. The capture occupies the left column, spans both rows, sticks to the top, and is 100dvh tall. The 16px middle column is the spine, painted with the gutter. The right column is the field: the mast on the first row (inset 1.7rem, padding 1.15rem 1.7rem 0.2rem), then the text page (inset 1.7rem, bottom padding 1.35rem). Play hugs its label, at least 9.5rem wide, aligned to the start. The rail becomes four columns. The legal line sinks to the bottom of the text page.

### Named Rules

**The Spread Rule.** From 960px the capture is a sticky left page, full viewport height, in a 1.55fr column, with a 16px gutter before the text page. Below 960px the order is wordmark and language, then the capture (at least 42dvh), then the name, the sentence, a full-width Play control, then two columns of picture-labels.

**The Picture-Label Rule.** The other games are a picture plus its name. Two columns below 960px, four from 960px. They sit on the active game's field.

## Elevation & Depth

The spread is flat at rest. Depth shows up as hover, as the selected outline, and as the dye of the field, not as a stack of cards. Shadows are neutral black, with a vertical offset and a blur. They are hover-only.

Play's hover lift is `translateY(-2px)` under `box-shadow: 0 10px 22px rgb(0 0 0 / 28%)`. That lift snaps: Play transitions background and color over 400ms, and does not transition the transform or the shadow. Pressing Play clears the lift and the shadow. A picture-label's hover lift is `translateY(-3px)` under `box-shadow: 0 8px 18px rgb(0 0 0 / 32%)`, and that one eases over 180ms. Focus is a 3px solid outline in the button color, offset 3px, on the focused element. The selected picture-label draws the same outline on its image at rest, so the open page stays marked. Reduced motion removes the lift and every transition.

### Shadow Vocabulary

- **Play hover** (`box-shadow: 0 10px 22px rgb(0 0 0 / 28%)`, with `translateY(-2px)`): the Play control, hover only. Cleared on press.
- **Picture hover** (`box-shadow: 0 8px 18px rgb(0 0 0 / 32%)`, with `translateY(-3px)`): a picture-label image, hover or focus-visible. Eased over 180ms.

### Named Rules

**The Flat-at-Rest Rule.** Surfaces are flat at rest. Hover may lift Play by 2px under `0 10px 22px rgb(0 0 0 / 28%)`, and a picture-label by 3px under `0 8px 18px rgb(0 0 0 / 32%)`. Pressing Play clears both. Reduced motion removes the lift. Focus is a 3px button-colored outline, offset 3px, not a shadow.

## Shapes

The form language is a square-cut page plus one radius. The capture runs edge to edge: no radius, `object-fit: cover`, hidden overflow. Each capture keeps its own `object-position` so the subject stays in frame. Play, the skip link, and the picture-label images share a 12px radius. Picture-labels are 16 / 10. The reveal's clip is motion, not a resting shape: it starts at `inset(7% 7% 7% 7%)` and ends at `inset(0)`.

### Named Rules

**The One Radius Rule.** Play, the skip link, and the picture-labels use a 12px radius. The capture is square to the page edge.

## Components

### Buttons

Play is the primary control: a filled link, button color on button ink, 12px radius, padding 0.7rem 1.35rem, minimum height 48px, weight 700, size 1.125rem, letter-spacing -0.02em. Below 960px it stretches to the text column. From 960px it hugs the label and is at least 9.5rem wide. Hover lifts it; press sets it back down. It has no outline variant and no ghost variant.

The skip link is the same fill and radius. It inherits the body size (1.125rem) at weight 700, with padding 0.6rem 1rem. It sits above the page until it is focused, then drops to the 1.25rem inset.

Language controls are text buttons on the field: transparent ground, ink color, weight 500, size 1rem, minimum height 44px, padding 0.35rem 0, gap 0.9rem. The current language is weight 700 with a 2px underline, offset 0.28em.

### Cards / Containers

A picture-label is a column: the capture, then its name 0.4rem below. The image is full cell width, 16 / 10, 12px radius, `object-fit: cover`. Its unloaded ground is the ink-into-field well. Hover and focus-visible lift the image. The selected label outlines the image in the button color, 3px, offset 3px. The name is ink, weight 700, 0.95rem.

### Navigation

The mast is the wordmark on the left and the language pair on the right, on the field, with no separate bar. On a phone the padding is 0.85rem 1.25rem 0.15rem. From 960px it is 1.15rem 1.7rem 0.2rem. The wordmark is the headline role. There is no icon.

### Picture page

The picture page is a link to the same place as Play, filled by one JPEG capture, `object-fit: cover`. The seven files live in `site/media` (`pelican.jpg`, `spirehold.jpg`, `zombie.jpg`, `tank.jpg`, `bounce.jpg`, `cargo.jpg`, `drift.jpg`). Each is a capture of that game. Provenance is the JPEG comment, a sourced-capture note, not a stock credit. On a phone the page is at least 42dvh. From 960px it is the sticky left page at 100dvh.

When the active game changes, the new capture reveals over 700ms with `cubic-bezier(0.16, 1, 0.3, 1)`: `clip-path` runs from `inset(7% 7% 7% 7%)` to `inset(0)`, and `filter` runs from `saturate(0.55)` to `saturate(1)`. Field, ink, and button colors on the spread ease over 400ms on the same curve. The resting capture has no filter. Reduced motion cancels the reveal and the color transition.

### Named Rules

**The Filled Play Rule.** Play is filled with the button color and the button ink, radius 12px, minimum height 48px, weight 700. It is a solid control.

**The Darkroom Reveal Rule.** The new capture opens once, over 700ms, from `clip-path: inset(7% 7% 7% 7%)` at `saturate(0.55)` to the full frame at `saturate(1)`, with `cubic-bezier(0.16, 1, 0.3, 1)`. Field, ink, and button colors ease over 400ms on that curve. Reduced motion cancels the animation and the color transition. The resting picture has no filter.

### Feedback panel

Site-level chrome inside the seven games (`site/src/feedback/feedback.js`,
injected by the build, styled in a shadow root). A 44px corner badge,
bottom-right, subdued at rest (55% opacity, 80% on touch, full on hover)
and a 348px panel anchored above it that becomes a bottom sheet at 480px.
Each game also gets one extra entry beside its own back-to-hub surface: a
text link, an icon, or a sibling pill in that surface's own dress.

The panel dyes itself with the active game's four role colors under the
Whole Set Rule: field ground, ink type, button color as the only accent
(selected segment fill, caret, selection, scrollbar thumb, focus ring),
button ink on that fill. Input wells mix as
`color-mix(in srgb, var(--ink) 14%, var(--field))`. The panel, badge, and
submit use the 12px radius; nested controls step down to 10px and 8px.
Type is Fredoka and Noto Sans SC at 500/700 on a 12–16px component scale.
Elevation is one neutral black offset+blur shadow (panel `0 14px 36px
rgb(0 0 0 / 32%)` over `0 3px 10px rgb(0 0 0 / 22%)`, badge `0 4px 14px
rgb(0 0 0 / 22%)`); the panel and badge carry no border. Focus is the 3px
button-colored outline, offset 3px. One authored motion: the panel rises
240ms on the world's `cubic-bezier(0.16, 1, 0.3, 1)`; reduced motion
cancels it and every transition. The only icon is one authored
speech-bubble SVG path (fill-rule evenodd), never a Unicode glyph.
States: hover, disabled submit, loading, error (copy text + GitHub
fallback), success (real issue number and link).

## Do's and Don'ts

### Do:

- **Do** dye the ground, the type, text selection, the focus ring, the scrollbar, and the theme-color from the active game's field, ink, button, and button ink.
- **Do** mix the gutter as `color-mix(in srgb, var(--field) 36%, black)`, and show it as the desktop book ground and the 16px spine.
- **Do** set Latin in self-hosted Fredoka and Chinese in self-hosted Noto Sans SC, at weight 500 or 700.
- **Do** keep Play filled, with a 12px radius and a minimum height of 48px.
- **Do** show each game as its own full-color capture from `site/media`, `object-fit: cover`, with provenance in the JPEG comment.
- **Do** open a new capture with the 700ms clip-path reveal and ease the field over 400ms, and swap instantly when reduced motion is requested.

### Don't:

- **Don't** use oxblood (#7d0c14), grey paper (#e2e2e2), greyscale photographs, or museum and stock pictures.
- **Don't** set the wordmark in TikTok Sans or a system display face. It is Fredoka, 1.35rem, weight 700, letter-spacing -0.03em.
- **Don't** lay the seven games out as equal cards on a shared neutral paper.
- **Don't** pair one game's button with another game's field.
- **Don't** leave a saturate filter on the resting capture. `saturate(0.55)` belongs only to the first frame of the reveal.
