// p31-band-edit.mjs — one-shot rewrite of the bots.yml `band:` block (lines 109..135, 1-based), replacing the
// human-keyed rubber band with the field-keyed one. Run once; kept because it says exactly what it changed.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const P = resolve(ROOT, "scripts/lib/data/bots.yml");
const lines = readFileSync(P, "utf8").split("\n");

const NEW = [
  '  aheadSlow: 0.09        # x up (0 at the back of the field, 1 at the front). Was 0.10, but keyed to the human:',
  '                          # a bot 82 m clear of a parked player was 10% slower — and so was every other car,',
  '                          # which is a field-wide speed limit wearing a band\'s name.',
  '  behindTop: 0.11        # x dn (1 at the back, 0 at the front). Was 0.09 and, measured against the human, it',
  '                          # was almost never non-zero. Leader -9%, tail +11% is a 4.4 m/s differential, against',
  '                          # the 0.66 m/s at which the 3% pace roll lets a field drift apart on its own.',
  '  behindCorner: 0.04     # corner-grip lift for a bot well behind',
  '  finishedPace: 0.6',
  '  holdPace: 1.0           # wave 10: top-speed share while an item hit\'s hold runs (homing/mine: the rest of the',
  '                          # race): the victim cannot re-pass the pack it fell into',
  '  liftCap: 0.13           # 2026-10-02 P31: was 0.11, and behindTop alone is now 0.11, so the cap was eating most',
  '                          # of the catch-up the band exists to give. behind + chase + draft together cannot beat',
  '                          # it. This is what keeps the band a reel-in and not a teleport, and `draftHeld` below',
  '                          # keeps a hit bot from drafting its way back.',
  '  # packDead / packRange / packSlow are gone. They belonged to the median-of-the-field term, which was the',
  '  # other half of the flat penalty: a parked player dragged the median down with them, so the term read "the',
  '  # whole field is ahead of the pack" and handed its ceiling to everyone at once. stretch / up / dn replaces',
  '  # all three.',
];

const from = 108;                 // 0-based: line 109 ("aheadSlow")
const to = 134;                   // 0-based inclusive: line 135 (end of liftCap comment)
if (!/^\s*aheadSlow:/.test(lines[from]) || !/not a teleport/.test(lines[to])) {
  console.error("bots.yml does not look the way this expects — refusing to splice. Line 109:", JSON.stringify(lines[from]), "line 135:", JSON.stringify(lines[to]));
  process.exit(2);
}
lines.splice(from, to - from + 1, ...NEW);
writeFileSync(P, lines.join("\n"), "utf8");
console.log(`bots.yml: replaced lines ${from + 1}..${to + 1} with ${NEW.length} lines`);