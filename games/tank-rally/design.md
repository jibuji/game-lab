# Tank Rally: design

What it is: third-person tank racing in the spirit of Tank Racer (Glass Ghost, 1999). Chunky tanks
race 3 laps of a dressed countryside circuit. You win by crossing the line first, not by killing.
Cannons and items only slow rivals down (spin, stall, knock off line). 2.5D feel: low chase camera,
readable toy-like tanks, fast bursts.

Win: first racer across the line after lap 3. Lose: anyone else first. Everyone finishes; results screen,
then a new race after 15 s.

Loop: spawn into your tank on the grid -> 3-2-1-GO -> drive (W/S throttle, A/D turn), SHIFT turbo
(meter refills), LMB/F cannon (1.2 s reload, a hit stalls the target 1 s and pushes it), RMB/E use item
from the item boxes (boost, homing shell, mine, oil slick, shield) -> checkpoints in order -> lap 3 line.
R resets you onto the track if stuck. AI rivals fill the grid to 6.

Numbers that agree: tank top speed 22 m/s (turbo 30 for 2 s), lap ~1100 m = ~55 s, race ~3 min.
Shell 70 m/s, 90 m range: you can hit the car ahead from ~2 s behind. Stall 1 s costs ~20 m, one
position in a close pack, never the race. Gully shortcut is 42 m shorter and worth 2.3–3.5 s; it is 14 m
wide and loose-surfaced, and all six racers take it.

Shared contract: scripts/lib/data/track.yml (track), templates/tank.js + scripts/tank.js (tank),
places/main/sim.js (race referee), scripts/lib/items.js (items), scripts/bot-drive.js (bots: arcade
line drivers). scripts/tank-ai.js and scripts/lib/data/ai.yml — the retired physics bot driver and its
numbers — were deleted 2026-10-01; the measurements they carried are kept in "Bot driving, measured" below.

## Running it locally

The game runs entirely on one machine. `runtime/` is a small three.js engine written for this project:
it loads the tree, owns the object model and the `ctx` API, integrates the hulls and draws the scene.
There is no server, no account and no network call; the earlier platform hosting, its CDN and its
pushed-build loop are gone. Audio and textures are referenced by local `assets/` paths and the media
files are supplied by whoever runs it — until then the game is silent and textures are flat colour,
which is a deliberate first-boot state, not a break.

Multiplayer is therefore gone as a feature: one local player against the AI grid. The refereer's roster
still models a human and a bot separately, so restoring a second player is a matter of adding a second
player record, not of restructuring the race.

Decisions
- 2026-09-29: buji asked for a Tank Racer-class game, first-over-the-line wins, AI + multiplayer,
  built by a crew with harsh critic loops. ThreeJS ask: the engine draws it (it is three.js underneath).

- 2026-09-29: bots stop driving a physics tank (throttle/steer on belts, 11-33 rescues a race, leader ~8.6 m/s) and become kinematic arcade drivers that ride the racing line (scripts/bot-drive.js, numbers in scripts/lib/data/bots.yml). Humans keep full physics. @buji said "做" after weighing complexity, server cost and multiplayer.

- 2026-09-29 buji: steering felt stiff and hits/rams jolted too hard. Turn rate up (pivotTurn 2.4→3.1, speedTurn 1.8→2.6, steerRate 7→13); human-only hit scaling (tank.yml humanHit: stall ×0.6, spin ×0.55, push ×0.45, keep ≥55%, shake ×0.5); bot rams on a human softened (contactSoften). Bots keep their own hit response.

- 2026-09-30 buji: steering now a touch too twitchy → pivotTurn 3.1→2.75, speedTurn 2.6→2.2, steerRate 13→10. Cannon auto-aim for drivers (tank.yml aim): a shot swings the barrel to the nearest rival within 90 m and ±80° of the nose, aimed at where it stands at the trigger (drop allowed for, no lead), so a moving target can still slip it. Nothing in the arc = straight down the nose. Bots keep their own aiming.

- 2026-09-30 buji (said yes to Savi's pick): perf first, then a new item. Ground cover lighter (grass density 52→32, decorations to 40 m, budget 7000→4500). New item SMOKE GRENADE (items.yml smoke): lobbed 9 m behind, a 7 m cloud for 9 s; a tank inside is blinded 1.3 s after leaving: auto-aim off, bots hold fire, top speed ×0.8, a grey fog on the driver's screen. Weighted toward the front of the pack (it answers the car chasing you). Bots drop it with a rival behind.
- 2026-09-30 buji: the cannon fires at the point under the mouse cursor on click (was: auto-aim at the nearest rival). Camera pointer lock off so the cursor is free; turret swings up to 110° either side of the nose; F fires down the nose-free aim only when no cursor ray exists. Smoke-blinded: straight down the nose.
- 2026-09-30: road widened 13 m → 20 m (buji: too narrow for two tanks abreast, no room to overtake). Lane walls, kerbs, barriers, town rows, grid (±5.5) and item boxes (±7, ±2.4) moved out with it.
- 2026-10-02: the gully widened 8 m → 14 m and given its own surface row, because at 8 m it cost more in
  speed than it saved in distance and nobody took it. It was 42 m shorter and worth 0.00–0.34 s.
- 2026-11-06 (#28): the gun seats into the turret again. The barrel's root collar was a cylinder whose
  crown stood 0.22 m above the drum's roof, so from the chase camera the gun read as riding ON the drum —
  a floating stick once the traverse carried it off the drum's silhouette, and a full unseat on every shot,
  because recoil drove the barrel 0.55 m FORWARD (out the drum's front; its comment said back). The collar
  is gone; the drum now carries a squared mantlet jacket (hull y 1.36..2.04 vs the drum's 1.34..2.02,
  proud 0.28 m) that stays coaxial with the bore through the whole traverse — drum and barrel yaw about
  the hull origin as one rigid body — and the barrel slams 0.35 m back INTO it on fire. Probe:
  `tools/sessions/tc11-unseat.mjs` (yaws 0..±65°, chase stills, recoil stroke numbers).
- 2026-09-30 buji: a HOW TO PLAY card (scripts/ui.js): controls, the rule, the six items. Opens on a first visit until closed; H or the ? tag toggles it (player.state.helpOpen, written by tank.js / player.js onInput).
- 2026-09-30 buji: phones. A designed touch surface (world.config.yaml inputs.touch): left stick drives; FIRE (big, red) taps down the nose or hold-drag-release aims the turret (tank.js reads actionData.fire, up = ahead); TURBO, ITEM, RESET chips; paper-plate style. HUD zooms to 0.66 under 520 px tall / 600 px wide, standings list hides, the HOW TO PLAY button joins the left column there.
- 2026-09-30 buji: phone driving felt laggy. Touch stick now maps thumb direction: throttle full at ~40% throw, stick angle = steer (±55° full), no pivot-in-place from a sideways push; reverse past 120°.

- 2026-09-30 buji (phone felt choppy; "pixel style should be light"): the look becomes real chunky pixels (pixelate 3 px phone / 4 px desktop) over the grade; clouds and stars off; terrain textures flat (pbr off); view haze 170-380 m, camera far 620 -> 400; tank contact rays 8 -> 6 (per-contact spring/grip x 8/6), glance side probes dropped; item boxes no longer spin (tween cost). Measured before: phone sim 24 ms/tick of 33 with game time shed, terrain 233k triangles.
- 2026-09-30 buji: the pixels were too coarse, road unreadable. Phone: no pixelate pass (render scale is already low); desktop pixelate 4 -> 2.
- 2026-09-30 buji: shaky in turns on the phone. Chase camera yaw was written only past 1.1 deg, so turns stepped; now written every frame, fov eased in 0.05 deg steps instead of whole degrees. Terrain generator trimmed (same heights): segment boxes skip far road pieces, hill noise only sampled where it counts.
- 2026-09-30 buji: small thumb moves swung the nose, hairpins turned slow. Phone steer = sideways slide on a soft curve (dead 0.08, full lock at 0.7 throw, power 1.8), full lock eases throttle to 65%; steerRate 18->12; human turn servo top-speed rate 1.6->1.8, lateral cap 26->34.
- 2026-09-30 buji: turns too big at the start. Standing turn rate 2.0->1.2 rad/s (humanTurn.pivot); top-speed rate stays 1.8.
- 2026-09-30 buji: still too big at the start. Standing turn 1.2->0.85 rad/s, touch dead zone 0.08->0.12, curve 1.8->2.3.
- 2026-09-30 buji: desktop blurry again. Desktop pixelate 2 px removed (the engine's quality ladder already had her at render scale 0.55 x canvas 0.6); the look is the grade alone on every device.

- 2026-10-01 dracket: deleted the retired bot driver. scripts/tank-ai.js, scripts/lib/data/ai.yml and
  scripts/camera.js were attached to nothing (no object, template or scene named them) and had not changed
  since 2026-09-29 — the day scripts/bot-drive.js replaced them. ai.yml alone carried 47 tuning commits,
  more than any live file, and every one of them described a code path no room runs. Their reasoning is
  kept below; the numbers are gone.

## Bot driving, measured

Kept from scripts/lib/data/ai.yml, the retired physics driver's tuning file, so the reasoning survives it.
These are lap-by-lap observations from real races, not theory — the number after each is what was measured.

- Cornering speed is the knob that decides whether bots stay on the road. Lateral acceleration of 9 held an
  18 m/s average with 11-14 m/s corners; 11 gave 16-17 m/s corners and a 53 s ideal lap; 12 overran the
  corners outright (resets at 89,-174 / 156,-139 / 185,-78 / 105,195 in race 27); race 38 found 11 still ran
  bots wide onto the outside hedge, stopping 6-8 m off centre at points[3],[4],[8],[11],[13].
- The line's margin from the road edge is the other one. 1.9 m put the hull edge on the hedge: 7-10 resets
  per bot per race. Lane bias of 2.4 m did the same (race 29, resets at v0, 7-9 m off centre). Both sat
  fine when the road was 13 m and both are why the live numbers are re-derived from the track width now.
- The gully beaches bots against its walls: rescues at 157,18 and 171,-9, which is why taking it is rare
  and a gamble rather than a racing line.
- Stuck is progress along the track, never speed. Speed alone let race 34's bots sit at 0-2 m/s for 2-8 s
  against the hedge at (-9,-66), the points[9] merge, and (49,-140).
- A stopped human on the road is a wall to bots: race 37 piled them onto a parked tank at 6,-101, which was
  roughly 40% of that race's resets.

## Repairs, and the decisions they moved (2026-10-01)

The tree this document describes had not run in a long time. These are the decisions that changed, and the
measurement that changed them. Most were not tuning: they were facts that had stopped being true.

- **The tarmac is asphalt.** `terrain.marks` was never read by the mesh builder, and `materialAt` returned
  `dirt 0.85 / grass 0.15` on the carriageway — the road was 85% dirt by weight, and the `asphalt` material
  was dead code nothing asked for. `road-lines.js` was painting a dark band along each road edge to hide
  the seam, which is why the middle 15 m of every road was bare sand. `asphalt` is now retinted from a
  near-white placeholder (0.98 — an albedo map that does not exist) to a real surface (0.50).
- **Two different tanks, not two driving models.** The human hull is a physics body with belt contacts,
  side grip and suspension. Bots are kinematic: `bot-drive.js` moves them along the racing line and they
  never beach. So `tank.yml`'s `botAssist`, `hits`, `glance` and `unstick` describe behaviour on a path no
  bot exercises. Read them as the human's, or do not trust them.
- **Belt contacts ask for the terrain explicitly.** `raycast(..., { physicsOnly: true })` means bodies but
  *not* terrain, so the six contact rays never found the road: `grounded` was 0 and the hull slid like a
  puck at 4–7 m/s with its nose ~100° from its direction of travel. Now `{ terrain: true, bodies: "none" }`.
  0–22 m/s in 2.1 s; heading-vs-velocity error 1.1° over a lap.
- **`humanTurn.latAccel` 34 → 15.** The belts can hold `sideGrip 1.1 × load × 6 / 2500 kg` = 26.4 m/s²
  sideways; asking for 31 at 20 m/s is a guaranteed drift. At 15 the tank pulls a 32 m radius at top speed
  and the circuit's tightest corner (56 m) is takeable flat out.
- **The noise hash is 32-bit.** It multiplied hash constants in float64, where a product wider than 2^53
  has its low bits rounded away — and those low bits are the hash. `fbm2` returned −0.91…−0.62 across the
  whole circuit, so every hill and grass tone was driven by a constant. `Math.imul` fixes it: −0.76…0.73,
  mean 0.01.
- **`feetPosition: { y: { terrain: N } }` is resolved at spawn.** It never was. The object reached three.js
  with a Vector3 component that was an object, its matrix went NaN, and the renderer frustum-culled it:
  28 placements — both grandstands, the start gantry, the grid paint, every flag pole, all five
  farmsteads, the bridge, all four chevrons — built their whole mesh every frame and drew nothing, with
  nothing in the console to say so. (The cells still carry baked heights as well; they are redundant and
  will go stale if the terrain is retuned.)
- **`children:` on a spawn spec are built.** They were authored and never instantiated: a gantry's five
  lamps and both banner faces did not exist, and the script meant to animate them animated nothing.
- **Colour is quantised to 1/64 per channel in `toGeometry`.** This is a real coupling: `countryside.js`
  wrote a jittered `oklch` per crown, so every crown was its own material and the cell cost 4,680 draw
  groups. The quantisation is the renderer's half of the bargain; the generator's half is a named palette
  per species. Change one and you have changed the other's frame cost.
- **Draw calls are the frame budget, not triangles.** 11,468 → 1,394 draw groups across the generators;
  the live scene is ~860 calls and ~256k triangles at ~3.5–4 ms a frame at 1280×720 in a software
  rasteriser. Frame rate measured through `requestAnimationFrame` in a headless browser is meaningless —
  rAF is pinned to a fixed cadence and reads the same across a 9× cut in draw calls. `tools/play.mjs --gpu`
  times real draws instead.
- **A rival is not scenery.** The chase rig's anti-occlusion query answered with one word for everything
  standing between the eye and the hull, so a tank alongside, ahead, behind or overtaking read as a hedge.
  In a six-tank pack the rig walked in toward its 3.2 m floor and the player's own deck filled the bottom
  third of the frame — the camera failed exactly when the racing was best. The query now answers with the
  kind of thing it found, and racer-ness is asked over the whole parent chain, because a tank's tracks,
  barrel and number plates are separate objects. Measured on both sides of that flag with the same driving:
  with a rival inside 10 m behind, median eye-to-hull **7.33 m → 9.00 m**, and **60.8 % → 0.0 %** of those
  frames under 8.9 m; a hedge in the sightline still lifts the rig to 6.51 m exactly as before. No authored
  camera number changed — `camera.yml` gained one flag.
- **A hit that exists and changes nothing is not a hit.** The cannon's stall was 420 ms, which cost a rival
  under 5 m and was gone before the tank behind had finished reacting. 1300 ms. The combat economy is in
  metres lost, not in whether an effect played.
- **A shell's `radius` is a bore width, not a terrain probe.** An earlier runtime read it as "anything
  within the radius of the height field is a hit", so a shell fired level from a muzzle 2 m up found ground
  on its second sample and died under a metre from its own gun. `radius` now fattens the body box.
- **Ears are per behaviour.** `deliverEar` read `.ears` off the array `hooksOf` returns, so it was always
  undefined and **no tank had ever received a hit** — no cannon, no mine, no oil, no homing shell.
- **A build that throws inside a geometry script vanishes silently.** `buildScripted` catches, logs and
  returns. A grandstand can disappear with nothing in the console. Smoke-test every generator.
- **A child's id is `<parent>/<its own id>`.** Behaviour modules resolve children that way — `child(ctx,
  "barrel")` is `ctx.getObject(`${ctx.self.id}/barrel`)` — so a child spawned under any other id exists,
  draws, and can never be found by the code that drives it. `children` on a definition are objects in the
  parent's frame, and they were never instantiated at all, which is why every tank's barrel, exhaust, dust
  and number plates had to be rebuilt from nothing after a gun was written against them.
- **An ear is per behaviour.** `deliverEar` read `.ears` off the *array* `hooksOf` returns, so it was
  always undefined and **no tank had ever received a hit** — no cannon, no mine, no oil, no homing shell.
- **A ray's `radius` is a bore width, not a terrain probe.** It fattens the body box on every side and
  lifts its centre, and it never invents a hit against the ground. An earlier version called anything
  within the radius of the height field a terrain hit, so a shell fired level from a muzzle 2 m up found
  "ground" on its second sample and died under a metre from its own gun.
- **A body with no primitive draws nothing, so there is nothing there to hit.** The player's avatar is a
  character controller with a collider and no mesh, left standing on the circuit at the origin: an invisible
  3.2 × 6 m box on the racing line that shells died on and that a tank could scrape.
- **A scenery item's height is sampled where the item stands, never baked at authoring time.** The placer
  measured the ground into the scene cell, the terrain was tuned afterwards, and nothing told the cell:
  **921 of 1,636 countryside items — 56% — sat more than a metre off the ground**, up to fifteen metres out.
  Most land below the horizon and are never seen; the ones that land above read as trees hanging in the sky.
  Baked heights survive only where they are structural — the gully's arch, whose legs stand 21 m apart.
- **A non-finite vertex is an assertion, not a console warning.** A NaN bounding sphere is something
  three.js refuses to cull, so the mesh silently stops drawing. `tests/generators.test.js` runs every
  scripted placement and fails on one.
- **The lap's pace is set by `paceMul`, not by the circuit.** Thirteen of the circuit's fifteen points are
  followed by a hard corner, which looked like the cause of a 68–80 s lap. Measured corner by corner, **81.6%
  of the lap was limited by top speed or by the rubber band and only 2.8% by a corner** — the band
  governed a clear bot to 69% of top speed for two-thirds of every lap. The circuit was never the problem
  and was not changed; a bot's best lap went to ~53 s.
- **A rescue names the rule it enforces.** "BACK ON TRACK", in soft blue, for 1.6 s said what had happened
  and not why, and read as information rather than as a cost. It is now `TRACK LIMITS — RESET`, in the
  wrong-way flag's own red and blink.
- **A shortcut is only a shortcut if it is faster.** The gully is 42 m shorter than the road it cuts, which
  at road pace is the reference's 3 s — and it measured **worth 0.00–0.34 s**, because 8 m of rough lane
  made a bot do 11.6 m/s where the road allowed 15.2. The how-to-play card advertised it by name.
- **A rescue costs about 1.2 seconds and never repeats.** It used to snap a hull back to the last *noticed*
  progress, and a hull sliding along a bank keeps accumulating arc with no off-road test, so the snap point
  never advanced: a tank resting on the north bank was rescued **nineteen times to the same metre** and
  never gained ground. `snapTarget()` is now bounded **four** ways, not three — never behind by more than
  `gainM`, never ahead of driven ground by more than `nudgeM`, never the same spot twice in a row, and **the
  snap's own gift does not count as driven** (`rescue.giftM`). That fourth one matters because a rescue sets
  a stalled hull rolling at `exitSpeed` and the 30–47 m it coasts was raising `best`, the very mark every
  other ceiling is measured against, so each rescue handed further forward than the last. Without it a
  parked player drew thirteen rescues in 190 s and finished 65 m *ahead*. Measured over
  6,096 incidents at every metre of the circuit: **5–90 m given back (mean 39.2, worst 4.85 s) is now
  5–10 m (mean 9.2, worst 1.22 s)**, and the repeating case converges 10 → 3 → 0. In a game where nothing
  can be destroyed this is the only penalty there is, so it has to be legible and it has to be finite.
- **An assist must never push against the drive it is assisting.** `unstick()` shoved along the road's
  driving direction, which at the headings a tank beaches at is *behind its own nose* — so every belt then
  applied its saturated forward force as a brake, −4.6 m/s², and the tank crawled back in and stalled
  again, eight or nine times in twelve seconds. The nose-swing was applied with an **inverted sign** as
  well, walking the nose 9.5° *further* from the road each time, so each shove made the next one worse:
  **two bugs, one loop**. A shove is now never rotated more than 60° behind the belts' own direction — 25°
  was measured too and gave six shoves and fifteen seconds to recover — and leaving the tarmac costs three
  shoves instead of nine, with the nose converging 10.6° per shove instead of walking away.
- **`idle` meant two opposite things to two systems.** It was set by *being stuck* — no progress for
  `idleMs` — and the bots read it as *do not race this one*, so a tank that ran wide, sat on a bank for six
  seconds and was rescued was returned to a field that had quietly stopped racing it. The referee's stuck
  rule and the bots' pacing rule were reading the same number with opposite meanings, and nothing on the
  HUD said either. `idle` is now "nobody in the seat", and `RACE.idleMs` is no longer read.
- **A rule the player cannot see is a bug.** The card now reads every number it states out of the files —
  turbo's 2 s and 8 s, the two rescues' trigger and cost, the box roll, R's reset — so tuning a number can
  no longer leave the card quoting a number the referee stopped using. An item press inside the 900 ms
  roulette is **refused and says so** rather than queued: queueing spends the item on a later tick, in a
  different place, against a different rival, and choosing the moment is the whole of what an item is.
- **The ? box is a menu of six again.** The four situational tools had been squeezed to fractions of a
  share and the share went to boost and shell instead, so the box was not random over six items. Measured
  over 500 live rolls of `pickItem` per band, the **back** band — where a human sits, because
  `race.yml humanSlots` puts the player fourth on the grid — came back boost 46.0 / shell 43.0 / mine 5.2 /
  shield 3.4 / smoke 1.6 / oil 1.8: four of the reference's six items shared 12.1%, and P(no mine in a
  five-race career's 14 pickups) = 0.46. There was never a second weighting path — one table, one draw —
  so the bots "getting all six" is only that six racers rotate through four bands. Every band now gives
  every item a real share (back: boost 31.8 / shell 30.2 / shield 11.6 / mine 10.8 / smoke 10.3 / oil 9.8
  over 1,200 rolls; P(no mine in 14) 0.20, P(no mine in 40) 0.011), and boost + shell are still 34% of the
  leader's hand against 61% of the back marker's, so the leader still races short on punch.
- **The lap clock stops at the flag.** A row in the race table survives the flag, and the clock ran on
  `now` for every racer with one — so for `race.yml graceMs` (20 s) after the winner crossed, a racer
  still on LAP 1 / 3 watched a LAP TIME climb past three and a half minutes on a race they were no longer
  in. It stops at the flag, the label becomes RACE OVER and the digits are struck through: a lap that was
  never finished now looks like one.
