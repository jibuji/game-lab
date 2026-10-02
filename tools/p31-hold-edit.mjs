// p31-hold-edit.mjs — one-shot rewrite of the two "to the flag" numbers in bots.yml: an item hit's no-catch-up
// hold (band.recover) and its re-pass lock (band.lock.kinds). Run once; kept because it says what it changed.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const P = resolve(ROOT, "scripts/lib/data/bots.yml");
const lines = readFileSync(P, "utf8").split("\n");

const at = (re) => lines.findIndex((l) => re.test(l));
const iHoming = at(/^ {4}homing: \[600000, 0\]/);
const iMine = at(/^ {4}mine: \[600000, 0\]/);
const iOil = at(/^ {4}oil: \[600000, 0\]/);
const iKinds = at(/^ {4}kinds: \{ homing: 600000, mine: 600000, oil: 600000 \}/);
if ([iHoming, iMine, iOil, iKinds].some((i) => i < 0)) {
  console.error("bots.yml does not look the way this expects — refusing to splice.");
  process.exit(2);
}

// "a hit costs a place for most of a lap" is what the comment on this line always said, and 600000 ms is not
// that: it is the rest of the race. Measured 2026-10-02 P31 over 30 bot-laps, a bot that had taken one item
// hit had lift 0.000 for the rest of the race — the whole catch-up budget, 13% of top speed — and its own
// laps drifted 8-12 s apart. 35000 + 20000 is one lap: it loses the places it lost, and then it is in the
// race again.
const NEW = {
  homing: "    homing: [35000, 20000]  # 2026-10-02 P31: was [600000, 0], which is the rest of the race and not",
  mine: "    mine: [35000, 20000]    # what the comment on this line has always claimed: a homing hit costs a place",
  oil: "    oil: [35000, 20000]     # for most of a lap. Measured: one item hit switched the catch-up lift off",
  kinds: "    kinds: { homing: 90000, mine: 90000, oil: 90000 }   # for the victim for the whole race (lift 0.000 in 19",
};

lines[iHoming] = NEW.homing;
lines[iMine] = NEW.mine;
lines[iOil] = NEW.oil;
lines[iKinds] = NEW.kinds;
// extend the comments in place, so the number and its reasoning stay together
const tail = [
  "",
  "#            of 30 bot-laps), and a bot's own laps then drifted 8-12 s apart. 35 s of no catch-up then a 20 s",
  "#            ramp is one lap: the hit costs the places it cost, and the race goes on. wave 13: to the flag",
  "#            (was [25000, 10000]: the catch-up erased a homing hit within a lap). wave 10: the rest of the race",
  "#            (was [30000, 15000]: race 80, pack + draft erased it in ~60 s). wave 8: [9000, 9000].",
];
lines.splice(iHoming + 1, 0, ...tail);
// the lock comment line after `kinds`
const j = lines.findIndex((l, k) => k > iKinds && /^ {4}#?/.test(l) === false && l.trim().startsWith("# wave 15 (items, race 107): oil was 70000"));
if (j > 0) lines[j] = "    # of 30 bot-laps). wave 15 (items): was { homing: 600000, mine: 600000, oil: 600000 } - to the flag. 90 s is over a lap:";

writeFileSync(P, lines.join("\n"), "utf8");
console.log(`bots.yml: recover.homing/mine/oil -> [35000, 20000], lock.kinds -> 90000 ms`);