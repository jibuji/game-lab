# Zombie Attack — Plants vs. Zombies parity specification

This is the contract for the whole project. Builders work from it; critics judge
against it. When it and the real game disagree, the game wins and this file gets
corrected — but every judgement starts here.

---

## 1. What we are building

A browser game (Three.js, WebGL2) that is a lane-defence strategy game in the
mould of *Plants vs. Zombies* Adventure mode. Not a clone of assets or names —
a game that holds the same standard in **feel, readability, pacing and
strategy** that PvZ holds.

The bar, stated concretely:

| Dimension | PvZ standard we must hit |
| --- | --- |
| Moment-to-moment | Every action has a clear cause, a clear cost and instant readable feedback |
| Strategy | Build order and lane allocation are the whole game; there is no dominant strategy |
| Pacing | Long calm opening, steady build, a scary spike, a crescendo. Never a flat line. |
| Readability | At a glance, and *while panicking*, you know what is happening in each lane |
| Art | Bright, saturated, thick-outlined cartoon. Instantly identifiable silhouettes |
| Juice | Nothing happens without a sound, a squash, a flash or a shake |

## 2. Reference numbers (Plants vs. Zombies)

All of these are the real PvZ values. They are in `src/config.js`. Change them
only with a reason.

### Economy
- Starting sun: **50**
- Natural sun drop: **25**, first at ~4.25s, then every 4.25–9.5s (PvZ randomises; we ramp deterministically 9.5s → 5.25s across 12 waves)
- Sunflower: 50 sun, **7s** to first sun, then **25 sun / 24.25s**
- Sun is clicked, not auto-collected

### Plants
| Plant | Cost | Recharge | HP | Behaviour |
| --- | --- | --- | --- | --- |
| Sunflower | 50 | 7.5s | 300 | +25 sun every 24.25s |
| Peashooter | 100 | 7.5s | 300 | 20 dmg pea every 1.425s |
| Wall-nut | 50 | 30s | 4000 | pure HP wall |
| Snow Pea | 175 | 7.5s | 300 | 20 dmg + 50% slow for 10s |
| Repeater | 200 | 7.5s | 300 | two peas per 1.425s |
| Potato Mine | 25 | 30s | 300 | arms in 14s, kills the next zombie (1800 dmg) |
| Cherry Bomb | 150 | 50s | 300 | 1800 dmg in a 3×3 |
| Squash | 50 | 30s | 300 | leaps on the nearest zombie, 1800 dmg |
| Chomper | 150 | 7.5s | 300 | eats one zombie whole, chews 42s |
| Jalapeno | 125 | 50s | 300 | 1800 dmg to a whole lane |
| Threepeater | 325 | 7.5s | 300 | shoots its lane and both neighbours |
| Torchwood | 175 | 7.5s | 300 | peas that pass through it become fire peas |
| Tall-nut | 125 | 30s | 8000 | blocks vaulters |

### Zombies
| Zombie | Total HP | Speed (tiles/s) | Notes |
| --- | --- | --- | --- |
| Zombie | 181 | 0.2135 (~4.7s/tile) | 100 dmg/s while eating |
| Flag Zombie | 181 | 0.2135 | always leads a huge wave |
| Conehead | 181 + 370 cone | 0.2135 | cone must break before body |
| Buckethead | 181 + 1100 bucket | 0.2135 | |
| Newspaper | 181 + 150 paper | 0.2135 → **0.46 enraged** | enrages when the paper dies |
| Screen Door | 181 + 1100 door | 0.2135 | door blocks peas from the front only |
| Football | 181 + 1400 helmet | **0.51** | 2.4× speed |

- Zombies deal **100 damage per second** to the plant in front of them.
- A Wall-nut (4000 HP) therefore survives ~40s against one zombie. That is the
  number that makes Wall-nut feel correct. Do not break it.

### Torchwood arithmetic (settled)
A pea that crosses a Torchwood becomes a fire pea: **40 damage on impact, plus
a burn spread over the next ~4 seconds** (about 5 dps, so ~20 more). Counted end
to end a torchwood'd pea is worth **roughly 3x** a plain pea, which is why
Torchwood is worth 175 sun over a plain Peashooter and why it only pays off when
several shooters fire through the same cell. Document any change to these numbers
here first; the whole economy balance assumes a plain pea is 20 and a
torchwood'd pea is meaningfully more, not marginally more.

> An earlier build had the burn at 20 dps for 4 s, which made a torchwood'd pea
> worth ~7x a plain pea. At that ratio Torchwood was a strictly dominant 175-sun
> purchase and the decision space collapsed. The 3x figure is the design target.

### Zombie roster is a deliberate subset
Seven types, chosen because each one asks a different question of the player.
Out of scope for now: Pole Vaulter, Bungee Zombie, Digger, Pogo, Bobsled Team,
Zomboni, Imp, Gargantuar. `Tall-nut.blocksVault` exists as a hook but no current
zombie vaults — do not report "vaulters are not blocked" as a bug until a
vaulter is actually in the roster.

### Board
- **9 columns × 5 lanes**
- Zombies enter at the right edge and walk left
- One **lawnmower** per lane; it saves the lane exactly once
- Lose when the last mower is spent

## 3. Pacing curve (the thing most clones get wrong)

PvZ day levels do not ramp linearly. The shape is:

```
pressure
   |                              ██ huge wave (every 10th)
   |                          ▁▂▃                            ████ FINAL
   |                    ▁▂▃▄                                 ████
   |              ▁▂▃▄▅                                         ██
   |        ▁▂▃▄                                                 ██
   |  ▁▂▃▄                                                        █
   +-------------------------------------------------------------> time
      opening      build              huge        final assault
```

Rules we hold ourselves to:
1. **The opening is quiet.** First zombie at ~18s. The player must be able to
   plant 3–5 sunflowers before pressure arrives, or the economy never starts.
2. **A huge wave is announced** ("A huge wave of zombies is approaching!") and
   is roughly 2× a normal wave, with the flag zombie at the front.
3. **Zombies trickle, they do not appear.** Spreads inside a wave are 1.4–3.4s.
4. **The last wave is a genuine wall** and must be survivable only with a
   well-built lawn, not with a lucky save.
5. **There is a breather between waves.** ~7s of quiet is what makes the next
   wave land.

## 4. Readability requirements

These are not aesthetic preferences; they are the game.

- **Lane identity**: the player must identify a lane instantly. That means
  consistent vertical ordering, consistent shadows, and no lane-occluding props.
- **Threat legibility**: a player glancing at the screen must be able to answer
  "which lane is about to break?" in under a second. This is why zombies are
  colour-coded by type and why their armour is visible at a glance.
- **Damage feedback**: a pea landing, a nut cracking, an armour piece flying off
  — each is a distinct, unmissable event.
- **Placement feedback**: hovering a seed shows exactly which cell it lands in,
  and turns red when the placement is illegal.
- **UI legibility**: seed packets must be readable at a glance — cost readable
  from arm's length, cooldown unmistakable, "can't afford" unmistakable.

## 5. Art direction

- Bright, saturated, **cartoon with thick dark outlines** (inverted-hull).
- **Cel-shaded**, hard light bands, no specular hotspots, no PBR.
- Silhouette first: a plant must be identifiable as a black shape.
- Squash-and-stretch on everything that moves. Nothing moves linearly.
- Colour families: plants green/warm, zombies desaturated grey-green, sun gold,
  UI cream-and-brown.

### 5a. Measured from the real thing
Read off `reference/pvz/*.png`. These are the specific values to hit, not vibes.

**Palette.** Lawn green is a vivid mid green (roughly #3E9B2F–#5CBF3A), with a
lighter mottle on top; it is NOT the desaturated sage green a naive "realistic"
lawn goes to. Soil is a warm mid brown (#8B6B4A). The lawn is bordered by a grey
stone paver path. Sky is a pale blue that fades lighter toward the horizon.

**Sun.** Not a flat disc. A bright yellow-white core inside a saturated gold ring,
surrounded by an 8–12 pointed starburst of tapering rays, with a soft warm halo.
It must be the brightest thing on screen and unmistakable at 20% size.

**Peashooter.** The reference silhouette: a rounded lime-green head with a
cylindrical snout pointing right, a single large white eye with a black pupil, a
slender curved stem, and two broad leaves at the base. Roughly 0.8 cells tall.
Nobody should need a label to know what it is.

**Zombie.** Grey-green skin, dark sunken eye sockets, slack open jaw, arms held
out straight forward, a slight forward hunch, torn clothing. The silhouette is
"sloping shoulders, arms out" — that is the whole read.

**Density.** PvZ's lawn looks *full*. Plants are large relative to their cell
(roughly 70–85% of cell height) and nearly touch each other. Under-filling the
lawn is the single fastest way to look unlike PvZ — an empty lawn reads as a
prototype no matter how good the textures are.

**UI.** Warm brown panels with a darker brown border, cream seed packets, chunky
outlined type, everything with a hard drop shadow. Nothing is flat or modern-flat.

**Camera caveat.** The 2009 original is a flat side-on 2D view. Ours is a 3D
board with real perspective. Judge **the game** — readability, pacing, strategy,
character — not the projection. A 3D board that reads as well as PvZ's 2D board
wins; matching the 2D camera would lose the thing we have.

## 6. Non-goals

- No 3D free camera. The camera is authored and does not move except for
  subtle life and event beats.
- No multiplayer, no meta-progression, no accounts.
- Not every PvZ plant — only what earns its place on a 9×5 board.

## 7. How quality is judged

A critic with no access to any builder's claims:
1. Launches the real game in a real browser.
2. Plays it — planting, collecting sun, reacting to waves, losing and winning.
3. Looks at screenshots of those moments.
4. Compares, side by side and blind, against the real Plants vs. Zombies.
5. Names the single biggest gap and sends it back.

## 8. Measured values — the numbers the build actually produces

These were measured by running the game, not read off the config. If a change
makes one of these move, that is a design change and it belongs in this file.

| Quantity | Target | Measured |
| --- | --- | --- |
| Peashooter DPS | 14.03 (20 / 1.425 s) | **14.04** |
| Repeater DPS | 28.06 | **28.07** |
| Snow Pea DPS | 14.03 | **14.04** |
| Plain pea damage | 20 | **20** |
| Torchwood'd pea damage | ~3x plain | **60** (40 impact + 20 burn over 4 s) |
| Torchwood marginal return, behind ONE shooter | — | **2.31x**, and a net LOSS on dps-per-sun |
| Torchwood marginal return, behind TWO shooters | — | **2.13x**, and the best dps-per-sun in the game |
| Snow pea chill damage | 0 (chill only) | **0** — chill applies, no damage |
| Peas to kill a basic zombie (181 hp) | 10 | **10** (181→161→…→21→dead) |
| A pea landing twice | never | never — `hits == shots` across 100 volleys |
| Zombies to eat a Wall-nut (4000 hp) | ~40 s | **40.02 s**, error ≤0.01 hp vs the 100 dps model |
| Zombie mouth reach | inside the plant's own cell | **0.49 tiles** (was 1.45) |
| Basic zombie, seconds per tile | ~4.7 | **4.68** |
| Football zombie, seconds per tile | ~1.96 | **1.96** (2.39x basic) |
| Screen Door front-blocked peas | all | **55/55 blocked**, body stayed at 181 |
| Sky sun gap (min / mean / max) | 4.25–9.5 s | **5.13 / 7.12 / 10.02 s** |
| Sun income per minute, start → late | rising | **225 → 400** (×1.78) |
| Sunflowers affordable before first zombie | 3–5 | **4** |
| Wave gap | ~20–25 s | **14.2 → 32.4 s, a 2.3× spread** (target ≥2×) |
| Quiet before the flag wave | ~5–8 s | **14 s** |
| Late-wave pea-immune threats | must exist | screendoor **327**, football **93** per 40-seed census |
| Draw calls per zombie | <12 | **18.8** (from 85) |
| Draw calls, 70 zombies + 25 plants | <1200 | **1833** |
| Geometries across respawns | flat | **1050, flat** (was 4014 and climbing) |

A note on Torchwood, because it is the clearest case in this build of a number
that looked right and was not. The 60 damage figure is correct and is asserted in
`zombie-behaviour.mjs`. But "3x a plain pea" is misleading: behind **one**
shooter Torchwood is a net LOSS on damage-per-sun, and only becomes the best
marginal rate in the game behind **two**. That conditionality is the point — it
is a build-order commitment, not a flat upgrade — but it has to be stated, or a
future tuner will read "3x" and assume it is always right.

The draw-call line matters for a different reason: a 60-zombie wave is ~180k
triangles, which is nothing. It was 5,221 draw calls, which is why the board
stuttered exactly when it was supposed to feel most dramatic. Geometry is built
once per zombie **type** and shared across instances; the face is painted into
the skull texture rather than assembled from 13 small meshes.

The 40.02 s wall-nut figure is the anchor for eating: it is what makes a Wall-nut
feel like a decision rather than a decoration. Break it and the whole mid-game
stops working.

The damage and eat figures above are **asserted inside the test scenarios**, not
merely recorded here — if a future change moves one, the test fails loudly
instead of the number quietly drifting out of the spec.
