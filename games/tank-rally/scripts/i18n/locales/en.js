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
    "<b>Two rescues, two rules.</b> <span class=\"q\">R</span> puts you on the road beside you at {half} m/s. The referee fetches you after {stuck} s of no progress past {edge} m off the middle — or {off} s past {offM} m. About 1.5 s, and never back where you already were.",
  "help.r.gully":
    "<b>The gully on the east side is 42 m shorter and worth about 0.7 s.</b> Narrow, loose, and a gamble — not a shortcut you can lean on.",
  "help.r.cannon":
    "<b>The cannon reloads in {r} s</b> and can only spin, stall or shove. Nobody is ever destroyed; every racer finishes.",

  /* the items, keyed by the ids items.yml and scripts/lib/items.js use */
  "item.boost.name": "TURBO BOOST",
  "item.boost.short": "TURBO",
  "item.boost.desc": "a shove forward — longer the further back you are",
  "item.shell.name": "HOMING SHELL",
  "item.shell.short": "HOMING",
  "item.shell.desc": "hunts the racer ahead; from mid or back, the LEADER",
  "item.mine.name": "MINE",
  "item.mine.short": "MINE",
  "item.mine.desc": "behind you — unless you are last, when it lands on the leader's road",
  "item.oil.name": "OIL SLICK",
  "item.oil.short": "OIL",
  "item.oil.desc": "spins whoever drives in — the leader's road, if you are last",
  "item.shield.name": "SHIELD",
  "item.shield.short": "SHIELD",
  "item.shield.desc": "7 s, nothing hurts you",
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
};
