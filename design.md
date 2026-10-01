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
position in a close pack, never the race. Gully shortcut saves ~3 s but is 8 m wide and rocky.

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
- 2026-09-30: road widened 13 m → 20 m (buji: too narrow for two tanks abreast, no room to overtake). Lane walls, kerbs, barriers, town rows, grid (±5.5) and item boxes (±7, ±2.4) moved out with it; the gully stays 8 m.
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
