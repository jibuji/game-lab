/**
 * ENGLISH — the reference locale.
 *
 * This file is the SOURCE OF TRUTH for the shape of the catalogue: every other
 * locale must have exactly these keys. `tools/i18n-check.mjs` enforces that,
 * including that no value here was left behind as an untranslated copy.
 *
 * Placeholders are `{name}` style. `t()` substitutes them; a placeholder with
 * no argument renders as an empty string, and an argument with no placeholder is
 * appended rather than silently dropped — a mistyped key must be loud, not
 * invisible.
 */
export default {
  /* ---- locale identity, for the switcher ---- */
  "meta.name": "English",
  "meta.native": "English",
  "meta.lang": "en",
  "meta.title": "Lawn Defense · Zombie Attack — free browser tower defense",
  "meta.desc": "Play lawn defense in the browser: a nine-by-five grid, thirteen plants, sunflowers first. Free, nothing to install, from game-lab.",

  "seo.h1": "Lawn Defense",
  "seo.lead": "A nine-by-five lawn and thirteen plants. Plant sunflowers first to collect sun, then hold the lanes against the zombies.",
  "seo.pitch": "A free browser tower defense from game-lab. Press start to play on this page — nothing to download, and no account.",
  "seo.chip1": "9×5 lawn",
  "seo.chip2": "Thirteen plants",
  "seo.chip3": "Sunflowers first",
  "seo.chip4": "Plays in the browser",
  "seo.start": "Play",
  "seo.hub": "Back to game-lab",
  "seo.pelican": "Pelican Bike",
  "seo.drift": "Drift Circuit",
  "seo.helph": "Controls",
  "seo.help1": "Click a seed packet, then click a lawn cell. You can also drag the packet onto the lawn.",
  "seo.help2": "Click sun to collect it. If you are short, plant more sunflowers.",
  "seo.help3": "Press S to dig up a plant you regret.",
  "seo.help4": "Press Esc for the pause menu. If you are holding a seed, Esc puts it down first.",
  "seo.help5": "On a phone, tap and drag the same way. There is no separate fast-forward control.",
  "seo.playh": "How a round goes",
  "seo.playb": "Zombies advance in waves along the lanes. Sun falls from the sky and sunflowers make more; click it to collect. Mix production with attackers and hold the lanes under pressure. A round is short — change the layout and try again.",
  "seo.faqh": "Questions",
  "seo.faq1q": "Do I need to download it?",
  "seo.faq1a": "No. Open it in a browser.",
  "seo.faq2q": "Is this an official web version of a commercial lawn-defense game?",
  "seo.faq2a": "No. This is game-lab's own lawn defense, written and drawn here. It is not an official game and not a port.",
  "seo.faq3q": "How do I get back to the hub?",
  "seo.faq3a": "Use Back to game-lab to return to tot.hk and pick another game. A phone browser works too, with no account; landscape is more comfortable.",
  "seo.chip5": "One mower per lane",
  "seo.playb2": "Every lane starts with one mower, and it runs once: clear the lane and it is gone for good — a lane that spent its mower gets no second chance. Familiar troublemakers: a newspaper zombie sprints once its paper is gone, and a screen-door zombie hides behind its door. Cherry bombs clear a 3×3 circle and jalapenos burn a whole lane — save the bursts for the most crowded wave.",
  "seo.featureh": "Highlights",
  "seo.feature": "Thirteen plants, thirteen jobs: sunflowers run the economy, peashooters deal the damage, wall-nuts hold the line, snow peas slow everything down. Seed slots are locked in at the start and cannot be changed — how a round goes is decided the moment you pick.",
  "seo.faq4q": "How many zombies are there?",
  "seo.faq4a": "The almanac lists seven: basic, conehead, buckethead, flag, newspaper, football and screen-door, each with its own health and pace. The buckethead and football zombies are in the almanac only; neither appears in these 12 waves.",
  "seo.faq5q": "What happens when I lose?",
  "seo.faq5a": "The round ends when a zombie reaches the house. Restart it, or change the seed loadout and try again — and be extra careful with a lane whose mower is already spent.",

  /* ---- HUD chrome ---- */
  "hud.sunTitle": "Sun",
  "hud.shovelLabel": "SHOVEL",
  "hud.shovelTitle": "Shovel (S)",
  "hud.menuLabel": "MENU",
  "hud.menuTitle": "Menu",

  /* ---- progress bar label ---- */
  "hud.levelBase": "Level 1 · Day",
  "hud.levelWave": "Level 1 · Day · Wave {wave} / {total}",
  "hud.levelWaveOpen": "Level 1 · Day · Wave {wave}",

  /* ---- banners ---- */
  "hud.banner.wave": "Wave {wave}",
  "hud.banner.huge": "A HUGE WAVE OF ZOMBIES IS APPROACHING!",
  "hud.banner.hugeSub": "A flag zombie leads them. Get your shooters up.",
  "hud.banner.final": "THE FINAL WAVE!",
  "hud.banner.finalSub": "Every zombie left is coming. Hold the lawn.",

  /* ---- toasts ---- */
  "hud.msg.recharging": "{name} is recharging — {sec}s",
  "hud.msg.tooPoor": "Not enough sun for {name} ({cost})",
  "hud.msg.potatoReady": "Potato Mine is ready",
  "hud.msg.lastStragglers": "The last stragglers drop.",
  "hud.msg.cannotPlantHere": "cannot plant here",

  /* ---- refusal reasons, straight out of PlantSystem.canPlant ---- */
  "refuse.unknownPlant": "unknown plant",
  "refuse.offLawn": "off the lawn",
  "refuse.cellOccupied": "cell occupied",
  "refuse.recharging": "still recharging",
  "refuse.notEnoughSun": "not enough sun",

  /* ---- seed tooltip ---- */
  "tip.costs": "Costs {cost} sun",
  "tip.recharges": "Recharges in {sec}s",

  /* ---- title screen ---- */
  "title.line1": "ZOMBIE",
  "title.line2": "ATTACK",
  "title.tagline": "Defend the lawn",
  "title.hint1": "Nine columns, five lanes, and a queue of very hungry zombies coming from the right.",
  "title.hint2": "Plant sunflowers, then shooters, then something to hold the line.",
  "title.hintSlots": "{slots} seed slots",
  "title.hintSlotsTail": "choose them carefully, you cannot swap mid-level.",
  "title.start": "Choose your seeds",
  "title.keyhint": "Click sun to collect it · <kbd>S</kbd> shovel · <kbd>Esc</kbd> menu",

  /* ---- seed chooser ---- */
  "chooser.heading": "CHOOSE YOUR SEEDS",
  "chooser.sub": "Pick up to {slots}. Sunflowers pay for everything — but they do not shoot.",
  "chooser.randomise": "Randomise",
  "chooser.back": "Back",
  "chooser.start": "Start the level",
  "chooser.slots": "Seed slots",
  "chooser.needOne": "Choose at least one seed.",

  /* ---- pause menu ---- */
  "menu.heading": "PAUSED",
  "menu.sub": "Level 1 · Day · {n} waves survived",
  "menu.statSun": "Sun",
  "menu.statScore": "Score",
  "menu.resume": "Resume",
  "menu.restart": "Restart",
  "menu.quit": "Main menu",

  /* ---- end screens ---- */
  "end.winTitle": "THE ZOMBIES ARE DEAD!",
  "end.winSub": "Every last one. The lawn is yours.",
  "end.loseTitle": "THE ZOMBIES ATE YOUR BRAINS!",
  "end.loseSub": "They got through. Your sun went with them.",
  "end.finalScore": "Final score — {score}",
  "end.statWaves": "Waves held",
  "end.statSun": "Sun left",
  "end.statSeeds": "Seed slots",
  "end.playAgain": "Play again",
  "end.tryAgain": "Try again",
  "end.mainMenu": "Main menu",

  /* ---- language switcher ---- */
  "lang.label": "Language",
  "lang.switchTo": "Switch to {name}",

  /* ---- help page (src/ui/help.js) ---- */
  "help.title": "HOW TO PLAY",
  "help.sub": "Everything the lawn expects of you.",
  "help.back": "Back",
  "help.open": "Help",

  "help.goal.h": "The goal",
  "help.goal.b":
    "Hold the lawn for {waves} waves. Zombies walk in from the right; the moment one reaches the house, the level is over.",

  "help.sun.h": "Sun is the only resource",
  "help.sun.b":
    "Sun falls from the sky and Sunflowers grow it. Click it to collect — anything you leave lying fades. Sun buys seeds, so the economy comes before the shooting.",

  "help.controls.h": "Controls",
  "help.controls.collect": "Click sun to collect it",
  "help.controls.place": "Click a seed packet, then click a cell",
  "help.controls.drag": "Or drag the packet straight onto the lawn",
  "help.controls.shovel": "<kbd>S</kbd> — dig up a plant you regret",
  "help.controls.menu": "<kbd>Esc</kbd> — pause menu",
  "help.controls.cancel": "<kbd>Esc</kbd> — put down the seed you are holding",

  "help.plants.h": "Plants",
  "help.plants.note":
    "Cost is what you pay; recharge is the wait before you may buy another. A packet greys out while either one blocks you.",
  "help.group.economy": "Economy",
  "help.group.offence": "Shooting",
  "help.group.defence": "Holding the line",
  "help.group.burst": "One-shot removal",
  "help.group.amplify": "Amplifiers",

  "help.zombies.h": "Zombies",
  "help.zombies.note": "All of them deal {dps} damage a second while they chew.",
  "help.zombie.basic": "The baseline: slow, endless, and never stronger.",
  "help.zombie.conehead": "A traffic cone worth about double the health.",
  "help.zombie.buckethead": "A bucket worth six times the health. Bring ice, or bring a wall.",
  "help.zombie.flag": "Walks at the head of a huge wave. Its flag is the marker, not the threat.",
  "help.zombie.newspaper":
    "Harmless until you hurt it — then it drops the paper and runs at {speed}x speed.",  "help.zombie.football":
    "{speed}x speed in a helmet. It crosses the lawn faster than a fresh economy can answer.",
  "help.zombie.screendoor":
    "A screen door held in front: plain peas hit the door, not the head. Use a potato mine, squash, cherry bomb or jalapeno: its one-shot damage ignores the door and hits the body.",

  "help.mowers.h": "Lawnmowers",
  "help.mowers.b":
    "One waits at the left of each lane. It runs once, clears everything in that lane, and is gone for good — a lane that has spent its mower has no second chance.",

  "help.opening.h": "How an opening actually goes",
  "help.opening.b1":
    "Buy cheap first. A {mine}-sun mine or a {wall}-sun wall buys you time; a {three}-sun Threepeater does not.",
  "help.opening.b2":
    "Never spend the whole purse. Sun you are not holding is sun you cannot react with when a lane breaks.",
  "help.opening.b3":
    "A dead sunflower takes its share of your income with it. Wall the back columns, not the front ones.",

  /* ---- impact words, drawn into the 3D scene ---- */
  "word.KABOOM": "KABOOM!",
  "word.BOOM": "BOOM!",
  "word.SPUDOW": "SPUDOW!",
  "word.SPLOT": "SPLOT!",
  "word.CRUNCH": "CRUNCH!",
  "word.CHOMP": "CHOMP!",
  "word.GULP": "GULP!",
  "word.SPLAT": "SPLAT!",
  "word.FROST": "FROST!",
  "word.YUM": "YUM!",
  "word.BONK": "BONK!",

  /* ---- plants ----
   * Blurbs may quote numbers, and those numbers are PASSED IN from config rather
   * than typed: {cost} {hp} {damage} {interval} {chew} {sun} {recharge}. A blur b
   * with a hard-coded "20 damage" starts lying the moment someone retunes the
   * pea, and nothing would notice. tools/i18n-check.mjs requires placeholder
   * parity between locales, and the i18n scenario requires both languages to
   * render the SAME numbers. */
  "plant.sunflower.name": "Sunflower",
  "plant.sunflower.blurb": "Grows {sun} sun every {interval}s. Your economy starts here.",
  "plant.peashooter.name": "Peashooter",
  "plant.peashooter.blurb": "Shoots peas at {damage} damage. Reliable, cheap, forever.",
  "plant.wallnut.name": "Wall-nut",
  "plant.wallnut.blurb": "{hp} HP of nope. Buys your economy time.",
  "plant.snowpea.name": "Snow Pea",
  "plant.snowpea.blurb": "Chilled zombies move at half speed.",
  "plant.repeater.name": "Repeater",
  "plant.repeater.blurb": "Two peas per shot. Doubles one cell's damage.",
  "plant.cherrybomb.name": "Cherry Bomb",
  "plant.cherrybomb.blurb": "{damage} damage in a 3x3. Deletes a bad idea.",
  "plant.potatomine.name": "Potato Mine",
  "plant.potatomine.blurb": "Arms slowly. Kills the first zombie that touches it.",
  "plant.chomper.name": "Chomper",
  "plant.chomper.blurb": "Eats a zombie whole, then chews for {chew} seconds.",
  "plant.squash.name": "Squash",
  "plant.squash.blurb": "Leaps onto the nearest zombie and flattens it.",
  "plant.jalapeno.name": "Jalapeno",
  "plant.jalapeno.blurb": "Burns an entire lane. Melts metal.",
  "plant.threepeater.name": "Threepeater",
  "plant.threepeater.blurb": "Fires on its own lane and both neighbours.",
  "plant.torchwood.name": "Torchwood",
  "plant.torchwood.blurb": "Peas that pass through it burn for double damage.",
  "plant.tallnut.name": "Tall-nut",
  "plant.tallnut.blurb": "{hp} HP, and nothing jumps it.",

  /* ---- zombies ---- */
  "zombie.basic.name": "Zombie",
  "zombie.conehead.name": "Conehead Zombie",
  "zombie.buckethead.name": "Buckethead Zombie",
  "zombie.flag.name": "Flag Zombie",
  "zombie.football.name": "Football Zombie",
  "zombie.newspaper.name": "Newspaper Zombie",
  "zombie.screendoor.name": "Screen Door Zombie",

  /* ---- what a zombie is wearing ---- */
  "armor.cone": "traffic cone",
  "armor.bucket": "bucket",
  "armor.helmet": "helmet",
  "armor.newspaper": "newspaper",
  "armor.screendoor": "screen door",
};
