# The bar — what "as good as Tank Racer" means here

Written once so every critic judges against the same yardstick. No builder has seen this file's
verdicts; it describes the *target*, not this repository.

## The shape of the thing

A third-person tank race, camera low and close behind the player's hull, on a country circuit.
Chunky, toy-like, readable. 2.5D: it is 3D under the hood but it plays like a side-on arcade racer —
you always know where your tank is, what is in front of it and what is about to hit you.

## The loop, beat by beat

1. **Grid.** Six chunky tanks, two abreast, on a start line with a painted grid, a gantry over it and
   a grandstand beside it. The player's tank is in the pack, not alone at the front.
2. **3-2-1-GO.** A countdown you can feel. Everything held still, then everything launches together.
3. **Three laps** of a closed circuit roughly 1100 m long. About 55 s a lap.
4. **You fight while you drive.** A cannon that fires forward, a reload of about 1.2 s, and item
   boxes on the road that hand you a tool. Both exist to cost a rival *distance*, never their race.
5. **A shortcut** worth roughly 3 s if you dare it — narrow, rough, unforgiving.
6. **First tank across the line after lap 3 wins.** Everyone finishes. A results screen, then the
   next race starts on its own.

## What a player must feel

- **Tight.** Throttle and steering answer immediately. The tank has weight but never feels like it is
  fighting you. It slides, and the slide is fun, and you can hold it.
- **Fast.** 22 m/s flat out, 30 on turbo for two seconds. The world moves past you.
- **Readable.** In a single still frame you can tell which tank is yours, who is ahead, where the
  road goes, and where the next corner is.
- **Alive.** The engine note rises with the throttle. Things you hit make noise. Dust, smoke, sparks,
  camera shake. Nothing in frame is inert.
- **Fair.** Nothing you cannot see kills you. A rival you lose to was faster or cleverer, not lucky.

## The tools that make it a racer and not a drive

- **Cannon.** Aim where you point, about 70 m/s, about 90 m of range. A hit stalls the target about a
  second and shoves it — roughly 20 m, about one position in a close pack, never the race.
- **Six items**: turbo boost, homing shell, landmine, oil slick, energy shield, smoke grenade. One in
  the slot at a time, collected from boxes across the road.
- **Turbo** on a meter that refills.
- **Opponents that race.** They take a line, they overtake, they defend, they shoot the leader, they
  use items. They do not drive into walls, and they do not cheat to catch up.
- **A shortcut** that a good driver takes and a frightened driver does not.
- **Contact.** Six tanks on a 20 m road will lean on each other. It should shove, not crash.

## The finish

First across the line wins. There is no destruction, no elimination, no death screen. The best
moment in the game is a photo finish: you and one rival, side by side, the crowd noise up, and you
get there first by half a tank length.

---

## What a single frame has to look like

Real frames of the reference build are captured in `.shots/reference/` — open them with the image tool
before you judge anything:

- `ref-01.png` — first load: the HOW TO PLAY card, the WARM-UP banner, the HUD plates.
- `ref-04.png` — **the money shot.** Low chase camera behind a chunky orange tank, 78 km/h, another tank
  ahead on the road, a chequered gantry, a grandstand packed with a colourful crowd, bunting, flags,
  a wooden fence, kerbs, trees, hills on the horizon, blue sky.
- `ref-06.png` — under the gantry, the same road, the crowd and stands to the right.

Read those frames for the concrete, checkable things:

- **Camera.** Low, close, just above and behind the hull. The tank fills the lower-middle third. The
  road ahead and the next corner are completely unobstructed. It feels fast because the world moves.
- **The tank.** A modelled toy, not a box: turret, barrel, road wheels, tracks with visible links,
  exhausts, headlights, a rear grille. Saturated, high-contrast paint that reads instantly at 60 m.
- **The world.** Bright and specific, never flat: grey asphalt with white lane dashes, white-and-red
  kerbs, saturated green grass, brown timber fences, cone-canopy trees, hay bales, farm buildings,
  packed grandstands, chequered gantries, flag poles, distant hills, a graded sky. Nothing is an
  untextured grey plane. Nothing is an empty colour.
- **The HUD.** Cream paper plates, thick dark borders, hard offset drop shadows, blocky type. A big
  speed readout in km/h over a segmented TURBO bar, an ITEM panel, a cream minimap plate with the
  track outline and a coloured dot per racer, a small HOW TO PLAY tag. It sits in the corners and
  leaves the middle of the screen to the race.

Note: the reference also carries a vertical icon rail down the right edge. That is platform furniture
and is **out of scope** — do not count its absence as a gap.

## How a critic uses this

Play the build. Screenshot it. Then answer, without hedging:

- Which is better, this or *Tank Racer*, and why?
- If this build loses: **the single biggest gap**, stated as one thing, not a list.
- What evidence in the running build supports that verdict? Name the screenshot or the frame.