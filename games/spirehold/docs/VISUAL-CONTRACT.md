# VISUAL CONTRACT

**Binding on every track.** If a change violates a MUST here, it is wrong, no
matter how good it looks in isolation. This exists because five agents
rebuilding five surfaces in parallel will otherwise each invent their own idea
of what "StS-like" means, and the result will be five good things that do not
go together.

The law itself — measured numbers, not this prose — lives in
[`pipeline/sts2-law.json`](../pipeline/sts2-law.json). The colour/typography/
motion tokens live in [`src/design/tokens.ts`](../src/design/tokens.ts). Those
two files are the contract; this file is how to use them.

---

## 0. The one-sentence version

> Every frame is **dark at the edges, warm in the middle, and has exactly one
> bright thing in it** — and every object is drawn as **a contour in its own
> hue at V15–25, plus 2–3 flat tones, plus one specular**.

## 1. Where we actually are (measured, 2026-10-03)

| band | StS2 combat | ours | verdict |
| --- | --- | --- | --- |
| mean luminance | 25–52 / 255 | **75.5** | 2× too bright |
| crushed (L<32) | 38–82 % | **4.5 %** | 10× too few blacks |
| midtones (L 80–191) | 3–16 % | **38.5 %** | a midtone mush |
| tier ground (V<20) | 40–75 % | **8.2 %** | no ground tier exists |
| tier mid (V 20–40) | 12–36 % | **67.0 %** | everything is here |
| top hue share | ≤30 % | **30.2 %** | one hue owns the frame |

Plus, by eye, on `shots/now/`:

- No card hand at all in the combat frame. It is the most recognisable StS
  image in the genre and it is simply absent.
- No End Turn button, no draw/discard piles that read as cards.
- Black void in the top-left/top-right corners. StS never exposes a bare void.
- The "path" is a set of disconnected brown quads with gaps between them.
- Black rectangles behind tower/enemy sprites — the alpha matte failed.
- Trees are untextured black cones.

**The single sentence that summarises the current failure:** the frame is flat.
One enormous midtone band, a saturated lawn on top of it, no darks under it,
and nothing bright enough to be the focus.

## 2. MUSTs (non-negotiable)

1. **No colour, font size or timing is hardcoded outside `tokens.ts`.** If a
   track needs a new value it adds it to `tokens.ts` and every other track sees
   it. This is the project's original rule and it still holds.
2. **`npx tsc --noEmit` must be clean.** A track that does not typecheck does
   not land, regardless of how it looks.
3. **`node tools/gate.mjs <shotdir>` must improve.** A track that ships a
   frame and moves no band toward its target has not shipped anything. Paste
   the before/after numbers in the track's report.
4. **`node tools/soak.mjs` must not regress below 12/12.**
5. **The sim (`src/game/`) imports no Three and touches no DOM.** If the sim
   needs to know something visual, the answer is a token or an event on
   `combat.bus`, never a `document`.
6. **No track edits another track's owned files** (see §5). If you need
   something from another track, say so in your report and it gets wired at
   integration.

## 3. Visual law, in the order it applies

### 3.1 Value structure (this is what is broken)

Four tiers, adjacent tiers ≥20 points apart, focus ≥50 above ground:

| tier | V (max channel) | what lives there |
| --- | --- | --- |
| ground | 0–20 | backdrop, shadow sides, silhouetted scenery |
| mid | 20–40 | ground plane, path shoulder, mid props |
| subject | 40–70 | towers, enemies, the hero prop |
| focus | 85–100 | card frames, damage numerals, speculars, energy |

**≤5 % of a frame may be in the focus tier.** Ration it. A frame with four hot
spots has no focus.

The failure mode to watch for is the one we are currently in: raising the
midtones until everything is visible. StS gets its readability from *local*
contrast — a lit face against a dark ground — not from raising the black point.

### 3.2 Colour

- Shadows **keep their hue** and drop only value. `#16241d` (jungle) not
  `#000000`. `gate.mjs` enforces this as `shadowSat ≥ 0.20`; greying the
  shadows is the fastest way to look like an engine test.
- One saturated focus per frame plus one small accent. Not two portals, two
  towers and two neon pads all at S 90 / V 100.
- Every contour is its own fill hue at V 15–25, shifted one step toward the
  environment hue. Never `#000`. Never brighter than its fill. Never more
  saturated than its fill.
- Desaturate the environment. `tokens.ts` already carries the corrected
  albedos — the first attempt used the *lit* tier values as albedo and the
  ground came out a stop and a half too dark. Do not re-derive them; read the
  comments.

### 3.3 Composition

- **Never expose a bare void.** Frame the arena on all four sides with V 8–20
  coloured silhouettes (cave wall, tent folds, bone ribs). A black wedge in the
  corner is an automatic `voidPct` failure.
- Asymmetric mass, and a direction. StS battles read left → right: player
  left, enemy right, and a clear channel through the middle third where
  effects and damage numbers live.
- One directional key light, ~5:1 to 8:1 ratio, warm from upper-left, cool
  bounce in the shadows. Ambient-only lighting is what makes a 3D scene look
  like a 3D scene.

### 3.4 Materials

Each material must be identifiable inside three values — base, one shadow
plane, one highlight — and **the shape of the highlight is the material's
identity**:

- **Metal** — hard-edged, narrow, near-white wedge specular (V 88–95) + a
  reflected light band on the shadow side. No soft round highlight.
- **Stone / bone / clay** — *no specular at all.* A lit plane and a shadow
  plane, plus a few carved lines and dark speckles.
- **Cloth** — every fold is one flat value, separated by a slightly deeper
  line; the light/dark boundary is soft (3–8 px feather).
- **Skin** — base + one warm shadow + one pale highlight. No oily highlight.
- **Blood / damage red** — flat, unreflective, V 60–75 / S 70–90, ringed with
  a darker edge. Never glass or liquid.

### 3.5 UI language

**Chamfer + neon, never rounded + drop shadow.** That is the whole StS UI
vocabulary and getting it backwards dates the game instantly.

- Top bar: slate `#3c4a5e` (V 33–42 %), hand-drawn irregular lower edge with
  1–2 notches, 2 px warm rule `#c06a2a` beneath. Never black, never brown.
- Panels: flat dark scrim `#1a1a24` at 55–65 % alpha, soft fade on **one**
  edge only. No radius, no border, no blur.
- Cards: 2–3 px neon border `#35e0e8`, inner panel `#2a3a4a`, art window
  corners cut at 45° (chamfer, never radius), type banner as a trapezoid
  clipped to the bottom of the art window.
- Buttons: 12 px radius, `#3e4d5c` body, 2 px top highlight, 1 px bottom
  shadow. Event options: 45° cut corners, no radius.
- Badges/energy: **hexagons, not circles.**

### 3.6 Typography

Three tiers with a wide size gap, and they must all appear in one frame:

| tier | face | size @1080 | colour |
| --- | --- | --- | --- |
| display | serif 600–700 | 48–64 px | gold `#e8b23a`, 1–2 px dark outline |
| body | text face 400 | 22–26 px | warm white `#eae2d0` — **never `#ffffff`** |
| numeric | impact, largest on screen | 60–90 px (damage) | ivory, dark outline |

Damage numerals are the heaviest transient on the frame — 1.4–3× the HP
numeral. Keyword colouring is a system, not decoration: verbs `#4aa8e0`,
statuses `#b06ce0`, negatives `#d94a3d`, card names gold.

## 4. The loop every track runs

```
implement  →  npx tsc --noEmit        →  capture  →  gate  →  blind sheet
                                        ↑                        ↓
                                        └──── rework ──── fails ─┘
```

```bash
# 1. serve (one is usually already up on 5173)
npm run dev

# 2. build your shots — the harness refuses to save a flat frame
node tools/capture.mjs --out shots/<track>/ --scene <yours> --w 1600 --h 900

# 3. does it move the numbers?
node tools/gate.mjs shots/<track>/
node tools/gate.mjs shots/<track>/ --json > <track>.gate.json

# 4. does it beat the real thing, blind?
node tools/review.mjs sheet <track>-<scene> shots/<track>/<scene>.png reference/sts2-1.jpg

# 5. the sim still works
node tools/soak.mjs
```

**A tie is a failure.** It means the comparison was not earned.

## 5. Ownership — who may write what

Tracks run in separate git worktrees. Each may only write its own files.
`tokens.ts` is read-only for every track: a track that needs a new token adds
it to its report and integration adds it, so two tracks cannot invent two
different golds.

| track | owns | must not touch |
| --- | --- | --- |
| `sim` | `src/game/**` | anything visual |
| `ground` | `src/render/ground.ts`, `src/art/ground/**` | `main.ts`, `hud.ts`, `card.ts` |
| `units` | `src/render/sprites.ts`, `src/render/units.ts`, `tools/matte.mjs`, `tools/alphacheck.mjs` | `main.ts`, `ground.ts` |
| `cards` | `src/ui/card.ts`, `src/ui/hand.ts`, `src/game/cards.ts` | `main.ts`, `hud.ts`, `ground.ts` |
| `chrome` | `src/ui/hud.ts` | `main.ts`, `card.ts`, `ground.ts` |
| `vfx` | `src/render/vfx.ts`, `src/render/fx/**` | `main.ts`, `hud.ts` |
| `post` | `src/render/stage.ts` | `main.ts`, everything else |

Integration (wiring in `main.ts`, reconciling tokens, merging worktrees) is a
single serial step owned by the orchestrator, not a track.
