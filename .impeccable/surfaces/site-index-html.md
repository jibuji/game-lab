---
version: 1
slug: "site-index-html"
primary_target: "site/index.html"
related_targets: []
---

# Hub homepage

Scope: `site/index.html` only. Mode: persuade. Replacement visual world for the hub. Code-led: this session had no image generation, so there is no comp.

Audience: a person who opens the site in Chinese or English to play one game in the current tab.

Job: recognize a specific game and start it. Proof: a capture of that game’s own screen.

Constraints: seven paths under `/games/<slug>/`; locale is only `localStorage["gl.locale"]`; games and the 404 stay as they are; the AdSense injector stays; museum and stock photographs are anti-reference.

Memorable moment: choosing a picture dyes the spread that game’s color, and the left page reveals the new capture in one clip.

## Direction contract

THESIS: The hub is an open picture book of the seven games. The left page is a capture of the chosen game; the right page is its name, one true sentence, and Play. It refuses a shared museum palette, greyscale stock photos, and a grid of equal cards on neutral paper.

OWN-WORLD: Drenched. The active game’s field, ink, and button own every region, including the ground, text selection, and scrollbar. Components are a full-bleed picture page, a filled Play control with a 12px radius, and picture-labels (image plus name). Latin is Fredoka; Chinese is Noto Sans SC; both are self-hosted. No oxblood, no grey paper, no grayscale filter.

STORY: The visitor sees one real game, believes it plays in this tab, and hits Play or the picture. The other six are picture-labels that turn to their own page of the book.

FIRST VIEWPORT: On a desktop screen the capture fills the left page edge to edge, full viewport height, about three fifths of the width. The right page starts with the wordmark and the language control, then the game name (under 6rem), one sentence, and a filled Play button, all in the first screen, then the seven picture-labels. On a phone: wordmark and language, then the capture as the largest element with Play still in the first screen, then the name, the sentence, a full-width Play control, then two columns of picture-labels. Signature motion, darkroom reveal: one clip-path from a still-visible inset to the full picture over 700ms, with a short saturate; the field color eases over 400ms. Reduced motion swaps instantly.

CRT scale: the capture occupies most of one page. Cyc bands: the active game’s ground owns the whole spread. Label-first: the other games are pictures with names. Mezzotint commitment: no neutral paper; the spread is dyed by the active game.

FORM: Picture-book spread, position 3 on the ordered grounded list. seed:2746528d23355f97

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
