/**
 * ENGLISH — the game's original copy, verbatim. This file is the baseline
 * tools/i18n-check.mjs checks zh against: same key set, no value byte-equal
 * to English, placeholders intact. Keyboard names (W S, SHIFT, ESC) and the
 * KM/H unit stay Latin by design in both locales.
 */
export default {
  "meta.lang": "en",
  "meta.name": "English",
  "meta.native": "English",
  "meta.title": "Tank Rally",

  /* waiting room */
  "wait.racers": "WAITING FOR RACERS…",
  "wait.tanks": "ROLLING OUT THE TANKS…",

  /* top-left: position, lap, standings board */
  "hud.pos": "POS",
  "hud.lap": "LAP",
  "board.p": "P",
  "board.racer": "RACER",

  /* the clock */
  "time.race": "RACE TIME",
  "time.over": "RACE OVER",
  "time.lap": "LAP TIME",
  "time.best": "BEST {t}",

  /* speed plate */
  "speed.kmh": "KM/H",
  "speed.turbo": "TURBO",

  /* item slot */
  "item.slot": "ITEM",
  "item.empty": "EMPTY",
  "item.full": "SLOT FULL · USE IT",
  "item.tooSoon": "TOO SOON",
  "item.rolling": "STILL ROLLING · {s}s",

  /* banners and warnings */
  "warn.homing": "⚠ INCOMING HOMING",
  "warn.smoke": "SMOKE · NO AIM",
  "warn.rescue": "TRACK LIMITS — RESET",
  "warn.wrongWay": "WRONG WAY",
  "hit.shell": "SHELL HIT",
  "hit.homing": "HOMING HIT",
  "hit.mine": "MINE!",
  "hit.oil": "OIL SLICK",
  "hit.generic": "HIT",
  "hit.by": "BY {name}",
  "land.homing": "HOMING HIT!",
  "land.hit": "HIT!",

  /* countdown and lap banners */
  "cd.go": "GO!",
  "cd.ready": "READY",
  "banner.finalLap": "FINAL LAP!",

  /* the finish */
  "fin.win": "YOU WIN!",
  "fin.winsIn": "{name} WINS · FINISH IN",

  /* warm-up for late arrivals */
  "warm.title": "WARM-UP",
  "warm.sub": "you join the next race",

  /* the desktop control hint under the countdown */
  "hint.keys": "W/S OR ↑↓ DRIVE · A/D OR ←→ STEER · CLICK TO FIRE WHERE YOU POINT · E ITEM · SHIFT TURBO · R RESET",

  /* the results sheet */
  "res.title": "RACE {no} RESULTS",
  "res.again": "RACE AGAIN",
  "res.you": "YOU",
  "res.win": "WIN",
  "res.lapOf": "LAP {n}/{total}",
  "res.ahead": "AHEAD",
  "res.behind": "BEHIND",
  "res.nobodyAhead": "NOBODY — YOU LEAD",
  "res.nobodyBehind": "NOBODY — YOU ARE LAST",
  "gap.fin": "FIN",
  "res.wins": "{name} WINS",
  "res.youWon": "YOU WON",
  "res.finishedOf": "YOU FINISHED {pos} OF {total}",
  "res.th.pos": "POS",
  "res.th.racer": "RACER",
  "res.th.time": "TIME",
  "res.th.gap": "GAP",
  "res.th.best": "BEST LAP",
  "res.next": "NEXT RACE IN",
  "res.crossing": "THE PACK IS STILL CROSSING",
  "res.auto": "the next race lines up on its own if you do nothing",
  "quit.short": "QUIT",
  "quit.race": "QUIT RACE",

  /* the how-to-play card */
  "help.title": "HOW TO PLAY",
  "help.ok": "GOT IT",
  "help.pitch":
    "{laps} laps. <b>first across the line wins</b>. drive through a <b>? box</b> for an item — you cannot destroy a rival, only slow them down.",
  "help.controls": "CONTROLS",
  "help.items": "ITEMS",
  "help.rules": "RULES",

  /* desktop control rows — the kbd names stay English in both locales */
  "help.c.drive": "throttle / brake and reverse",
  "help.c.steer": "steer",
  "help.c.fire": "fire the cannon where you point",
  "help.c.item": "use your item — not while the box is still rolling",
  "help.c.turbo": "turbo — a budget, not a button",
  "help.c.reset": "stuck? back on the road beside you",
  "help.c.help": "open and close this card",
  "help.c.quit": "quit this race — everyone parks, the next starts itself",

  /* touch control rows */
  "help.k.stick": "STICK",
  "help.k.fire": "FIRE",
  "help.k.item": "ITEM",
  "help.k.turbo": "TURBO",
  "help.k.reset": "RESET",
  "help.t.stick": "left thumb drives and steers",
  "help.t.fire": "tap to shoot ahead · hold and drag to aim",
  "help.t.item": "use what the box gave you",
  "help.t.turbo": "a budget, not a button — see RULES",
  "help.t.reset": "back on the road beside you",
  "help.t.card": "this card, any time",
  "help.t.quit": "quit the race",

  /* the rules */
  "help.r.turbo":
    "<b>TURBO is a budget, not a button.</b> The bar is {s} s of boost. It empties, and then it takes {f} s to fill again.",
  "help.r.oneItem":
    "<b>You carry one item.</b> A second ? box will not replace it. Use it or it is wasted — the slot says SLOT FULL for a moment and then looks ordinary. It is not ordinary.",
  "help.r.behind":
    "<b>From the back of the pack, MINE and OIL SLICK land on the LEADER's road ahead</b>, not behind you. From the front they drop behind.",
  "help.r.rescue":
    "<b>Two rescues, two rules.</b> <span class=\"q\">R</span> puts you on the road beside you at {half} m/s. The referee fetches you after {stuck} s of no progress past {edge} m off the middle — or {off} s past {offM} m. R lands at once, and the referee may set you down up to about 12 m ahead of the furthest point you drove to.",
  "help.r.gully":
    "<b>The gully on the east side is 42 m shorter and worth about 2.5 s.</b> Narrow, loose, and a gamble — not a shortcut you can lean on.",
  "help.r.cannon":
    "<b>The cannon reloads in {r} s</b> and can only spin, stall or shove. Nobody is ever destroyed; every racer finishes.",

  /* the items, keyed by the ids items.yml and scripts/lib/items.js use */
  "item.boost.name": "TURBO BOOST",
  "item.boost.short": "TURBO",
  "item.boost.desc": "a shove forward — longer the further back you are",
  "item.shell.name": "HOMING SHELL",
  "item.shell.short": "HOMING",
  "item.shell.desc": "hunts the racer ahead; from 5th or 6th, the LEADER",
  "item.mine.name": "MINE",
  "item.mine.short": "MINE",
  "item.mine.desc": "behind you — from 5th or 6th, it lands on the leader's road",
  "item.oil.name": "OIL SLICK",
  "item.oil.short": "OIL",
  "item.oil.desc": "spins whoever drives in — the leader's road from 5th or 6th",
  "item.shield.name": "SHIELD",
  "item.shield.short": "SHIELD",
  "item.shield.desc": "up to 7 s, breaks on one hit",
  "item.smoke.name": "SMOKE GRENADE",
  "item.smoke.short": "SMOKE",
  "item.smoke.desc": "9 m behind you for 9 s; blinded 1.3 s after you leave",

  /* the bots' callsigns, from race.yml */
  "racer.ironside.name": "Ironside",
  "racer.rusty.name": "Rusty",
  "racer.bulldog.name": "Bulldog",
  "racer.majortom.name": "Major Tom",
  "racer.kettle.name": "Kettle",
  "racer.sgtboom.name": "Sgt. Boom",
  "racer.panzy.name": "Panzy",
  "racer.gravel.name": "Gravel",

  /* boot screen (runtime/main.js) */
  "boot.loading": "loading the world tree…",
  "boot.failed": "failed to start: {msg}\n\nSee the browser console for the full trace.",
  /* ------------------------------------------------------------------
   * crawlable content card (index.html, end of body) — see zh.js.
   * ------------------------------------------------------------------ */
  "seo.about": "About this game",
  "seo.h1": "Tank Rally",
  "seo.lead": "Tank Rally is a three-lap countryside race: a field of tanks starts together and the first across the line wins. Shells and items cannot destroy anyone — they only spin, stall and slow rivals down. Grab one item from a ? crate and pick your moment to overtake on the inside.",
  "seo.pitch": "Free, no install, no account: open this page and race, with keyboard and mouse on desktop or touch on a phone.",
  "seo.chip1": "Three laps",
  "seo.chip2": "? crate items",
  "seo.chip3": "Turbo is a budget",
  "seo.chip4": "Plays on phones",
  "seo.chip5": "Countryside circuit",
  "seo.hub": "Back to the game hub",
  "seo.sib1": "Spirehold",
  "seo.sib2": "Drift Circuit",
  "seo.helph": "Controls",
  "seo.help1": "W/S or ↑↓ to drive, A/D or ←→ to steer.",
  "seo.help2": "Click to aim and fire. Shells only spin, stall and shove rivals — nobody is destroyed, everybody finishes.",
  "seo.help3": "Turbo is a budget, not a button: a full bar buys a short burst, then it refills. Save it for the straight.",
  "seo.help4": "Drive through ? crates to take an item and press E to use it; you carry one at a time. Six items: boost, homing shell, mine, oil slick, shield and smoke.",
  "seo.help5": "Stuck? Press R to be placed back on the track. H toggles the how-to-play card.",
  "seo.help6": "On a phone, the left half of the screen is a driving stick and the right half holds FIRE, TURBO, ITEM and RESET buttons.",
  "seo.playh": "Race notes",
  "seo.playb": "Every rival has a callsign — Ironside, Rusty, Bulldog, Major Tom — and all of them want your line. Items read the standings too: mines and oil taken from the back of the field drop on the leader's road ahead, while the leader drops them behind. Same item, opposite use depending on where you run.",
  "seo.playb2": "The eastern gully is 42 m shorter and saves about 2.5 s, but it is narrow and loose — a gamble, not a habit. Turbo is the same: fire it on the straight out of a corner instead of holding it down. Rivals are local bots, the whole race runs offline, R gets you back on track, and the next race starts the moment this one ends.",
  "seo.faqh": "Questions",
  "seo.faq1q": "Do I need to download it?",
  "seo.faq1a": "No. Open the page in a browser and race — phones and tablets work too, no account, no sign-up.",
  "seo.faq2q": "Is this a shooter?",
  "seo.faq2a": "No. Firing is only there to slow rivals down; the result is decided at the line, and even a shot-up tank can still finish.",
  "seo.faq3q": "How do I play something else?",
  "seo.faq3a": "Use the game-hub link to return to the hub, where more free mini games — tower defense, shooters, more — are one click away.",
};
