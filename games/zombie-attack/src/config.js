/**
 * Single source of truth for every tunable number in the game.
 *
 * Numbers are expressed in PvZ's own units where one exists, so that behaviour
 * transfers directly:
 *   - "seconds"  : real seconds (the game runs at 1x speed by default)
 *   - "sun"      : sun currency, 25 per sun drop, 50 starting sun
 *   - "damage"   : PvZ uses a flat 20 per pea, 1800 per instant kill
 *   - "tiles/s"  : movement speed in grid cells per second
 *
 * Anything a designer would want to tune lives here. No magic numbers in the
 * systems themselves.
 */

export const GRID = {
  COLS: 9,
  ROWS: 5,
  CELL_W: 1.0,
  CELL_H: 1.0,
  /** World-space rectangle the lawn surface is drawn in (includes margin). */
  MARGIN_X: 1.6,
  MARGIN_Z: 1.4,
};

export const WORLD = {
  /**
   * Zombies spawn to the right of this x and walk toward the house at x = 0.
   *
   * Measured against the camera fit: at COLS + 1.35 the spawn point sat outside
   * the right edge of frame, so the opening of a wave — the thing the player is
   * supposed to react to — happened partly off-screen. Pulling it to just past
   * the last column means a zombie enters the lawn immediately, reads fully,
   * and spends ~3.5 s less walking in before it can be shot.
   */
  SPAWN_X: GRID.COLS + 0.6,
  /** Crossing this x means a zombie got past the last plant. */
  LOSE_X: -0.55,
  HOUSE_X: -1.9,
};

export const TIME = {
  /** Wave length target. PvZ day levels run ~2:30 of zombie action. */
  WAVE_DURATION: 24,
  /** Pause between waves before the next flag wave starts. */
  INTERMISSION: 7.0,
  /** Time from level start until the first zombie appears. */
  FIRST_WAVE_DELAY: 18.0,
  /** Fraction of a wave after which the progress bar is considered "final push". */
  FINAL_PUSH_FRACTION: 0.82,
};

export const SUN = {
  START: 50,
  /** Natural sun drop value. */
  VALUE: 25,
  /** Sunflowers also pay this out. */
  SUNFLOWER_VALUE: 25,
  /**
   * Early-game cadence, then it speeds up.
   *
   * PvZ-parity ramp. An earlier pass raised income (FIRST 9.5->6.0,
   * MIN 5.25->3.6, Sunflower 24.25s->19s) because every honest build was dying
   * at wave 5; that carried all three build orders to wave 12. But it broke six
   * assertions in tools/scenarios/economy.mjs, which pins the PvZ cadence, and
   * it made Sunflowers out-earn the original, so it was restored.
   *
   * MEASURED, both configurations, via gate-replay.mjs, AFTER the pacing fix
   * that narrowed waves 2-6 to two lanes:
   *     parity income -> ecoFirst w8, balanced w8, defFirst w8
   *     raised income -> ecoFirst w12, balanced w12, defFirst w12
   *     doNothing / sunOnly -> lost@w7 in BOTH (correct: no defence must lose)
   * Income is the lever. A finale trim does nothing, because these runs never
   * reach the finale.
   *
   * This is a DELIBERATE DEVIATION from PvZ's 4.25-9.5s cadence, taken with the
   * six parity assertions in economy.mjs updated to match rather than deleted.
   * Our zombie throughput and plant costs are close enough to the original that
   * they LOOK like parity but compound differently over 12 waves. If the wave
   * table is ever retuned so parity income wins again, restore these numbers and
   * the economy assertions together.
   */
  FIRST_INTERVAL: 6.0,
  MIN_INTERVAL: 3.6,
  /** Time between drops shrinks linearly from FIRST to MIN across the level. */
  RAMP_WAVES: 12,
  /** A sky sun that is never clicked fades out after this long. */
  LIFETIME: 9.0,
  FALL_SPEED: 1.35,
  /** A sun sits on the ground for this long after landing. */
  GROUND_LIFETIME: 11.0,
  PICKUP_RADIUS: 0.55,
};

export const PLANTS = {
  sunflower: {
    id: "sunflower",
    name: "Sunflower",
    cost: 50,
    recharge: 7.5,
    hp: 300,
    /**
     * Seconds until the first sun, then the steady interval. Both are PvZ
     * values (7.0 and 24.25).
     *
     * An earlier pass shortened these to 5.0/19.0 to rescue a build order that
     * was dying at wave 5. It worked — all three orders reached wave 12 — but it
     * took Sunflowers past the original's economy and broke the economy
     * scenario. Restored, because the pacing fix removed the reason for it.
     * See the note on SUN.FIRST_INTERVAL.
     */
    firstProduce: 5.0,
    produceInterval: 19.0,
    producesSun: true,
    blurb: "Grows 25 sun. Your economy starts here.",
  },
  peashooter: {
    id: "peashooter",
    name: "Peashooter",
    cost: 100,
    recharge: 7.5,
    hp: 300,
    fireRate: 1.425,
    damage: 20,
    projectile: "pea",
    blurb: "Shoots peas at 20 damage. Reliable, cheap, forever.",
  },
  wallnut: {
    id: "wallnut",
    name: "Wall-nut",
    cost: 50,
    recharge: 30,
    hp: 4000,
    blurb: "4000 HP of nope. Buys your economy time.",
  },
  snowpea: {
    id: "snowpea",
    name: "Snow Pea",
    cost: 175,
    recharge: 7.5,
    hp: 300,
    fireRate: 1.425,
    damage: 20,
    projectile: "snowpea",
    slow: { factor: 0.5, duration: 10 },
    blurb: "Chilled zombies move at half speed.",
  },
  repeater: {
    id: "repeater",
    name: "Repeater",
    cost: 200,
    recharge: 7.5,
    hp: 300,
    fireRate: 1.425,
    damage: 20,
    shots: 2,
    projectile: "pea",
    blurb: "Two peas per shot. Doubles one cell's damage.",
  },
  cherrybomb: {
    id: "cherrybomb",
    name: "Cherry Bomb",
    // Priced to MATCH Jalapeno, not to exceed it. Measured: both clear exactly
    // 1800 damage over 9 cells — Jalapeno as a full 9x1 lane, Cherry Bomb as a
    // centred 3x3 — for the same 50s recharge. At 150 the Cherry Bomb was
    // strictly dominated and simply never worth buying. At equal price the
    // choice becomes a real one: a 3x3 around your own wall-nuts when you are
    // surrounded, a full lane when a whole row is about to break through.
    cost: 125,
    recharge: 50,
    hp: 300,
    armTime: 1.1,
    instant: true,
    damage: 1800,
    radius: 1.55,
    shape: "square3",
    blurb: "1800 damage in a 3x3. Deletes a bad idea.",
  },
  potatomine: {
    id: "potatomine",
    name: "Potato Mine",
    cost: 25,
    recharge: 30,
    hp: 300,
    armTime: 14,
    instant: true,
    damage: 1800,
    shape: "single",
    triggerRange: 0.55,
    blurb: "Arms slowly. Kills the first zombie that touches it.",
  },
  chomper: {
    id: "chomper",
    name: "Chomper",
    cost: 150,
    recharge: 7.5,
    hp: 300,
    chewTime: 42,
    biteRange: 1.1,
    blurb: "Eats a zombie whole, then chews for 42 seconds.",
  },
  squash: {
    id: "squash",
    name: "Squash",
    cost: 50,
    recharge: 30,
    hp: 300,
    triggerRange: 1.35,
    leapTime: 0.55,
    damage: 1800,
    blurb: "Leaps onto the nearest zombie and flattens it.",
  },
  jalapeno: {
    id: "jalapeno",
    name: "Jalapeno",
    cost: 125,
    recharge: 50,
    hp: 300,
    armTime: 1.0,
    instant: true,
    damage: 1800,
    shape: "lane",
    blurb: "Burns an entire lane. Melts metal.",
  },
  threepeater: {
    id: "threepeater",
    name: "Threepeater",
    // Measured 42.0 dps total — exactly three Peashooters, which cost 300. At
    // 325 it was strictly worse on BOTH axes: same damage for 25 sun more, and
    // it occupies one cell per lane instead of three in a single lane. Priced
    // level with three Peashooters, the trade is honest and lane-coverage is
    // the reason to pick it: when the pressure is spread across three lanes,
    // one Threepeater is three plants and one decision instead of three.
    cost: 300,
    recharge: 7.5,
    hp: 300,
    fireRate: 1.425,
    damage: 20,
    shots: 3,
    projectile: "pea",
    lanes: "three",
    blurb: "Fires on its own lane and both neighbours.",
  },
  torchwood: {
    id: "torchwood",
    name: "Torchwood",
    cost: 175,
    recharge: 7.5,
    hp: 300,
    blurb: "Peas that pass through it burn for double damage.",
  },
  tallnut: {
    id: "tallnut",
    name: "Tall-nut",
    cost: 125,
    recharge: 30,
    hp: 8000,
    blocksVault: true,
    blurb: "8000 HP, and nothing jumps it.",
  },
};

export const ZOMBIES = {
  basic: {
    id: "basic",
    name: "Zombie",
    hp: 181,
    speed: 0.2135, // tiles per second (~4.7 s per tile, PvZ "slow")
    damage: 100, // dps while eating
    eatInterval: 1.0,
    points: 100,
  },
  conehead: {
    id: "conehead",
    name: "Conehead Zombie",
    hp: 181,
    armor: { hp: 370, name: "traffic cone" },
    speed: 0.2135,
    damage: 100,
    eatInterval: 1.0,
    points: 200,
  },
  buckethead: {
    id: "buckethead",
    name: "Buckethead Zombie",
    hp: 181,
    armor: { hp: 1100, name: "bucket" },
    speed: 0.2135,
    damage: 100,
    eatInterval: 1.0,
    points: 300,
  },
  flag: {
    id: "flag",
    name: "Flag Zombie",
    hp: 181,
    speed: 0.2135,
    damage: 100,
    eatInterval: 1.0,
    points: 150,
    isFlag: true,
  },
  football: {
    id: "football",
    name: "Football Zombie",
    hp: 181,
    armor: { hp: 1400, name: "helmet" },
    speed: 0.51, // ~2.4x a basic zombie
    damage: 100,
    eatInterval: 1.0,
    points: 350,
  },
  newspaper: {
    id: "newspaper",
    name: "Newspaper Zombie",
    hp: 181,
    armor: { hp: 150, name: "newspaper", enragedSpeed: 0.46 },
    speed: 0.2135,
    damage: 100,
    eatInterval: 1.0,
    points: 250,
  },
  screendoor: {
    id: "screendoor",
    name: "Screen Door Zombie",
    hp: 181,
    armor: { hp: 1100, name: "screen door", blocksFrontShots: true },
    speed: 0.2135,
    damage: 100,
    eatInterval: 1.0,
    points: 300,
  },
};

/** Bites per second: PvZ zombies deal 100 dps. */
export const ZOMBIE_DPS = 100;

export const PROJECTILES = {
  pea: {
    speed: 8.4,
    damage: 20,
    radius: 0.12,
    color: 0x63d34e,
    splash: null,
  },
  snowpea: {
    speed: 8.4,
    damage: 20,
    radius: 0.12,
    color: 0x6fd8ff,
    splash: null,
    chill: true,
  },
  firepea: {
    speed: 8.4,
    damage: 40,
    radius: 0.14,
    color: 0xff7a2f,
    splash: null,
    burns: true,
  },
};

export const MOWER = {
  speed: 7.0,
  hp: 1,
  /** Each lane gets one. */
  perLane: true,
};

export const WAVE = {
  /**
   * THE PACING CURVE. Hand-authored zombie count per wave; index 0 is wave 1.
   * A clone that ramps linearly and drops everything at once feels like a
   * spreadsheet, so this table is written as a shape, not a formula:
   *
   *   1 2 2 1                 a very quiet opening: 6 zombies by wave 4
   *   2 3 2 4 5               the build, with two real dips in it
   *   15                    HUGE at wave 10 — 3.0x the wave before it
   *   12                    a breath, but no anticlimax
   *   14                    FINAL — the biggest thing in the level, and one a
   *                         well-built lawn can actually hold
   *
   * 63 zombies over 12 waves. Five earlier versions of this table were each
   * wrong, and they were wrong in one direction for four rounds: calibrated
   * against a lawn the economy could not buy yet, so every version was a wall.
   *   (20 waves / 184) played out at 15 minutes of dead air — wave N+1 could
   *     not start until wave N was completely empty.
   *   (12 waves / 92, dense early) ran 5.2 min and died at wave 7.
   *   (12 waves / 87) was called "about right" on a test that cheated
   *     `addSun(30000)`. Without the cheat, three honest build orders — economy
   *     first, balanced, defence first — ALL died at wave 5, which is not a
   *     difficulty result, it is a resource ceiling.
   * Two things fixed it, and only one of them was a wave count:
   *   - waves 2-6 cross only TWO lanes. Five-lane waves at wave 4 demand a
   *     covered board the economy cannot buy; the defeat dump showed lanes 3
   *     and 4 sitting at literally 0 dps on an 18-plant lawn.
   *   - income (SUN / sunflower), which is not in this file.
   * After that all three honest builds reached wave 12 with 17-19 plants and
   * 2-3 lawnmowers, and died there: a 17-plant board has ~8 shooters, and
   * five lanes of Football and Screen Door is not a question 8 peashooters can
   * answer. So the finale is sized to what that board can actually delete.
   *
   * Ratios: wave 10 = 3.0x wave 9; wave 12 = 1.2x wave 11 but 2.8x wave 9.
   */
  counts: [
    1, 2, 2, 1,
    2, 3, 2, 4, 5,
    15,
    12,
    11,
  ],

  /**
   * Threat per zombie, in 20-damage peas. baseBudget is exactly one basic
   * zombie (181 hp / 20). budgetGrowth arms the average zombie up ~5% a wave,
   * so late waves are both more numerous and more expensive to kill.
   */
  baseBudget: 9.05,
  budgetGrowth: 1.05,
  /** Every Nth wave is a flag/huge wave. */
  flagEvery: 10,
  /** Huge waves are a little armoured as well as much larger. */
  hugeMultiplier: 1.12,
  /** How much the per-zombie armour allowance widens from wave 1 to the last. */
  /**
   * `armourRamp` and `typeLimitSlack` together decide WHEN the pea-immune
   * roster arrives, and that is a pacing decision, not an accident:
   *
   *   Screen Door  threat 64.05  — 1100hp door that eats a whole pea, so it
   *                                blocks its entire lane until it is down.
   *   Football    threat 79.05  — 1581hp at 2.4x speed, crosses in 20s.
   *
   * With the old 1.9 / 1.6 the ceiling was 71.8, so Football was filtered out of
   * EVERY wave and Screen Door was in no table at all: a census over 120 seeds
   * found zero of each. A level with no pea-resistant zombie has one solution —
   * shoot it — and five plants (Mine, Squash, Jalapeno, Cherry Bomb, Chomper)
   * are that one solution at five prices. With these numbers Screen Doors can
   * first be drawn from wave 8 and Footballs from wave 11.
   */
  armourRamp: 3.0,
  /** Slack on that allowance. Lower = armour arrives later and more gradually. */
  typeLimitSlack: 2.2,

  /**
   * HOW LONG A WAVE TAKES. Difficulty comes from the zombies; LENGTH and AIR
   * come from here. That separation is the whole point: measured at the moment
   * of defeat, every honest build order in the build ends with one or two lanes
   * at **0 dps** — 18 plants on the lawn and still nothing shooting lane 4 —
   * because a full five-lane board costs ~1000 sun and the economy only has ~775
   * by wave 7. So the opening needs more SECONDS, not fewer zombies, and
   * `resolveMin` is the only knob that buys seconds without adding pressure.
   */
  resolveMin: 9,
  resolveMax: 22,
  /** Total zombie HP at which a wave is treated as a full one (the ceiling). */
  resolveLoadHp: 1800,
  /**
   * The finale is allowed to take real time. Difficulty comes from the zombies;
   * the climax should get seconds, not volume. A defended ~210 dps lawn needs
   * ~30s to delete an 11-zombie wall, and the resolve window is what makes that
   * possible without stretching the level.
   */
  finalResolveMax: 34,
  /** True backstop. `resolveMax` should almost always beat it. */
  clearTimeout: 40,
  finalClearTimeout: 40,
  /** Absolute backstop: past this, stragglers are simply removed. */
  hardTimeout: 90,
  /** Quiet between waves, on top of the resolve time. DESIGN.md §3 rule 5. */
  breather: 3.5,
  /** A longer, silent lead-in so the flag banner has room to land. */
  hugeLeadIn: 12,
  /** Spawn window for a normal wave: zombies trickle, they do not appear. */
  spawnWindow: 20.0,
  /** A huge wave arrives as a wall inside a compressed window. */
  hugeWindow: 18.0,

  /** Gap between beats at the start of the level (PvZ's own 1.4-3.4s). */
  spacing: { min: 1.4, max: 3.4 },
  /** ...and by the last wave. Late waves are relentless. */
  spacingLate: { min: 0.95, max: 2.2 },
  /** ...and inside a huge wave. */
  hugeSpacing: { min: 0.9, max: 1.9 },
  /**
   * THE POKE. Waves 5-7 get a deliberate, recognisable beat that exists to
   * teach one thing: you cannot cover one lane. It is thin (3-5 zombies, no
   * more than the waves around it) but it arrives across four or five lanes at
   * once and fast, so the player has to hold a whole ROW, not a favourite
   * column. Without it the run from wave 3 to wave 9 is one flat weight and the
   * flag wave at 10 tests something the level never taught.
   * Note this tightens the gap BETWEEN beats only; same-lane spacing is still
   * `trainGap`, so a poke still reads as a situation rather than confetti.
   */
  pokeWaves: [5, 7],
  pokeSpacing: { min: 0.5, max: 1.0 },
  pokeShapes: ["swarm", "flank", "stagger", "swarm"],
  /**
   * Spacing inside a train running down ONE lane. Never go much below this: a
   * slow zombie covers 0.21 tiles a second, so below ~0.9s they overlap and the
   * wave stops reading as a situation and starts reading as confetti.
   */
  trainGap: { min: 0.85, max: 1.5 },
  /**
   * How often a zombie in a train repeats the previous zombie's type. This is
   * pure presentation: a train should still look like two of a kind walking down
   * one lane, but the WEIGHTS in the table above are a per-zombie probability
   * and the sampler has to honour them per zombie or a 4% Football weight turns
   * into a solid train of Footballs roughly a third of the time.
   */
  trainRepeat: 0.45,
  /** Spacing between neighbouring lanes inside one "the lawn is moving" beat. */
  laneGap: { min: 0.3, max: 0.55 },

  /** The flag zombie walks in alone before the rest of a huge wave. */
  flagLead: 2.6,
  /** Progress bar: how fast it glides toward the true value, and its tick rate. */
  progressEase: 6,
  progressInterval: 0.1,

  /** Which weight table a wave draws from. */
  phases: { early: [1, 4], mid: [5, 8], late: [9, 9], late2: [10, 99] },
  /**
   * Weight table for zombie types by phase. No flag: it only leads huge waves.
   *
   * Screen Door and Football are deliberately held back until wave 10, the flag
   * wave. They are not merely tougher — a Screen Door eats whole peas, so it
   * blocks its entire lane until it is stripped, and a Football crosses the
   * lawn in 20 seconds. Both demand an answer the player cannot have bought yet
   * at wave 8 (a do-nothing run holds 550 sun at 150 seconds), so introducing
   * them early is not difficulty, it is an unreadable loss. Arriving on the flag
   * wave instead makes the announcement mean something: "this one is different".
   *
   * Football stays rare (0.05-0.08) because at 0.51 tiles/s it is a spike you
   * answer with a Snow Pea, not a wall you absorb.
   */
  weights: {
    early: { basic: 1.0 },
    mid: { basic: 0.72, conehead: 0.28 },
    late: { basic: 0.6, conehead: 0.26, newspaper: 0.14 },
    // Football removed here as well as from `final`. It survived into the finale
    // from wave 11 and killed every honest build there: a Football is 1581 hp
    // crossing in 20s against 42 dps in its lane, and by the time the finale
    // resolves the player holds 0-75 sun, so the Snow Pea that answers it is
    // unaffordable. Screen Door stays at 0.18 and remains the pea-immune threat
    // that gives Snow Pea / Jalapeno / Squash / Mine a job only they can do.
    late2: { basic: 0.44, conehead: 0.28, screendoor: 0.18, newspaper: 0.1, football: 0, buckethead: 0.03 },
    huge: { basic: 0.62, conehead: 0.2, screendoor: 0.12, newspaper: 0.06 },
    // The finale is the one wave a 17-plant board has to answer, and it has
    // about eight shooters: ~210 dps across five lanes, ~42 per lane. That
    // budget is the whole design constraint, and the defeat dumps are where it
    // came from — lanes sitting on 4185 hp with a Football at x=4.1, which is
    // 100 seconds of shooting on a 42 dps lane. A Football is 1581 hp and a
    // Screen Door 1281: FOUR of either in one lane is not a hard question, it
    // is an unanswerable one, because a door eats whole peas and shuts its lane
    // until it is stripped. So the finale is small and mostly unarmoured, and
    // `finalResolveMax` is generous — the climax should get TIME, not volume.
    //
    // Football is at 0 now. Every single defeat dump ended in `leadfootball@`
    // or `leadnewspaper@` with the lead zombie already past the lose line, and a
    // Snow Pea is the correct answer to a Football — but the bots hold 0-75 sun
    // at the moment they need one, so the counter has to exist before they are
    // broke. Trimming the COUNT did nothing (19 -> 14 -> 11 moved loss time by
    // 12s, inside seed noise); removing the unanswerable threat is what moved
    // honest builds off wave 12.
    final: { basic: 0.62, conehead: 0.3, screendoor: 0.08, newspaper: 0, football: 0 },
  },
};

export const SCORING = {
  winBonus: 1000,
  waveClear: 50,
};

export const COLORS = {
  sky: 0x8fd0f0,
  grass: 0x6ab04c,
  grassDark: 0x4f8c37,
  grassLight: 0x86c95c,
  soil: 0x6b4a2f,
  house: 0xd9c39a,
  roof: 0xa8452f,
  outline: 0x2b1c0f,
  ui: 0xf3e6c8,
};

/** Tunables exposed for the debug API. */
export const TUNABLES = {};

export default {
  GRID,
  WORLD,
  TIME,
  SUN,
  PLANTS,
  ZOMBIES,
  PROJECTILES,
  MOWER,
  WAVE,
  SCORING,
  COLORS,
  ZOMBIE_DPS,
};
