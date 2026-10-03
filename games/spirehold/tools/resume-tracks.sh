#!/usr/bin/env bash
# resume-tracks.sh — relaunch tracks that were cut off by the acpx wall clock.
#
# Two things were wrong with the first launch and both are fixed here:
#
#   --format quiet   swallowed every token of agent output, so when a track died
#                    there was no record of what it had found. `text` streams.
#   --timeout 5400   a 90-minute ceiling killed six agents mid-edit. It is now
#                    four hours, and `timeout 0` on the wrapper as a backstop.
#
# Each prompt is a CONTINUATION: it tells the agent what it was doing, what it
# already found, and what state its work is in, so it resumes rather than
# restarts. Restarting would throw away the diagnosis.
set -u
LOGS="C:/code/wt/_logs"
mkdir -p "$LOGS"
TIMEOUT=14400

launch () {
  local track="$1" agent="$2" model="$3" prompt="$4" wd="C:/code/wt/$1"
  local args=(--approve-all --max-turns 600 --timeout "$TIMEOUT" --format text)
  [ -n "$model" ] && args+=(--model "$model")
  args+=(--cwd "$wd" "$agent" exec "$prompt")
  ( cd "$wd" && nohup acpx "${args[@]}" > "$LOGS/$track.log" 2>&1 & echo "$track -> pid $!" )
}

launch ground pi "" \
"You are RESUMING the GROUND track. Your previous session was cut off by a wall-clock timeout mid-task; your work is committed on branch track/ground and nothing is lost. RESUME — do not start over.

Your last commit is a salvage snapshot. Read it with: git -C C:/code/wt/ground log -1 --stat  and git -C C:/code/wt/ground diff master..HEAD --stat to see where you got to.

Do this now, in order:
1. Re-read docs/VISUAL-CONTRACT.md and the sts2-law bands. Do NOT re-read the reference images in full — you already studied them.
2. git diff master..HEAD and assess: what is finished, what is half-finished, what is broken.
3. Get back to the loop in the brief: capture -> gate -> look at the frame -> fix. Verify your worktree still builds: npx tsc --noEmit.
4. Keep iterating until the gate targets are met: meanL < 50, crushed > 40%, tier.ground > 40%, tier.mid < 36%, voidPct <= 2%.
5. Look at your own frame with the read tool. Then build the blind sheet and LOOK AT THE SHEET and judge honestly which side is better. Iterate until ours is at least as good. A tie is a failure.
6. Commit as you go, not just at the end — if you are cut off again, salvage.sh will protect you.
7. Finish with TRACK-REPORT.md: gate table before -> after, the blind sheet, your honest read, what you need from main.ts.

Priority order if you run short of time: (a) kill the green lawn and get the value structure right, (b) frame the arena so no void shows, (c) continuous raised path, (d) depth/fog/vignette, (e) scatter props."

launch units pi "" \
"You are RESUMING the UNITS track. Your previous session was cut off by a wall-clock timeout mid-task; your work is committed on branch track/units. RESUME — do not start over.

Your last commit is a salvage snapshot. Read: git -C C:/code/wt/units diff master..HEAD --stat

You had ALREADY FOUND THE ROOT CAUSE before you were cut off, and it is the right one:
  'alphaTest: 0.02 lets near-transparent texels through the cut while depthWrite is on — the quad punches a depth hole and shows the dark board through it. That is the black box.'
You had also identified a bloom blowout from a transient muzzle flash that was eating the focus budget, and was about to bound it.

Do this now, in order:
1. Finish the alphaTest/depthWrite fix. Make sure the fix is principled: a sprite that writes depth must not write depth where it is transparent, and the material must not fall back to drawing a silhouette when a texture fails to load. Check every material that uses alphaTest, not just the units.
2. Finish the bloom bound on the muzzle flash.
3. Then the rest of the brief: scale and staging (units are specks in a vast field), contact shadows actually being called, per-unit contours in their own hue, per-instance armour/status tint, HP bars that scale with their number.
4. Loop: capture -> gate -> read the frame with the read tool -> fix. npx tsc --noEmit must stay clean.
5. Blind sheet vs reference/sts2-0.jpg. Look at the sheet yourself and judge honestly which side is better. Iterate until ours is at least as good.
6. Commit as you go. Finish with TRACK-REPORT.md.

Note tier.subject (V40-70) must hold 12-30% of the frame — the units ARE the subject tier."

launch cards codex openrouter/stealth/space-bunny-alpha \
"You are RESUMING the CARDS track. Your previous session was cut off by a wall-clock timeout mid-task; your work is committed on branch track/cards. RESUME — do not start over.

Read: git -C C:/code/wt/cards diff master..HEAD --stat
You created src/ui/hand.ts and src/ui/card-face.ts and heavily edited src/ui/card.ts. NOTE: that diff shows ~800 deletions in card.ts — CHECK whether you deleted something you needed, and make sure it still typechecks and still renders.

You had already diagnosed that the hand is invisible. Do not re-diagnose; finish.

Do this now, in order:
1. npx tsc --noEmit. If card.ts is broken from the rewrite, fix it first — a half-finished rewrite is worse than the bug.
2. Finish the hand: the arc, overlap, rotation, hover lift/scale, neighbour shift, draw-in at M.cardDraw with M.cardStagger, play animation. Use the measured L.* geometry verbatim.
3. The card face: neon border, chamfered art window corners, title banner wider than the card, cost orb overhanging the top, trapezoid type banner, keyword colouring.
4. Get it VISIBLE. The capture scene 'ui-card' must show a hand of cards at the bottom of the frame. If it does not, keep debugging until it does — the single most recognisable image in the genre is currently absent from our game.
5. Loop: capture -> gate -> read the frame -> fix. tier.focus must stay <= 5%; cards mostly live in the subject tier V40-70 with only borders and numerals in focus.
6. Blind sheet vs reference/sts2-1.jpg. Look at the sheet, judge honestly, iterate until ours is at least as good.
7. Commit as you go. Finish with TRACK-REPORT.md including the exact wiring contract you need from main.ts."

launch chrome codex openrouter/stealth/space-bunny-alpha \
"You are RESUMING the CHROME track. Your previous session was cut off by a wall-clock timeout mid-task; your work is committed on branch track/chrome. RESUME — do not start over.

Read: git -C C:/code/wt/chrome diff master..HEAD --stat
You had done detailed reference analysis: you wrote .eyes-sts2-0.txt, .eyes-sts2-1-bar.txt, .hist-ref-topbar.json, .probe-ref.json and tools/eyes.mjs, tools/hudhist.mjs, tools/hudprobe.mjs. That analysis is already done — USE IT, do not redo it.

Your tracked edit so far is small (hud.ts +15/-6). The bulk of the work is still ahead of you.

Do this now, in order:
1. npx tsc --noEmit, then read your own reference analysis files.
2. Build the top bar to spec: slate BAR.hudBar #3c4a5e at L.hudBarRatio, hand-drawn irregular lower edge with 1-2 notches, 2px warm #c06a2a rule, icons as flat silhouettes with 1px near-black outline and a 1px top inner highlight, uniform size.
3. The typography ladder: display serif 600-700 with a dark outline, body in warm white #eae2d0 (never #ffffff), numeric largest. All three tiers present in one frame with a wide size gap.
4. End Turn button (12px radius, #3e4d5c, 2px top highlight, 1px bottom shadow). Card-shaped draw/discard piles on a scrim plate. Hexagonal energy orb.
5. Loop: capture -> gate -> read the frame -> fix.
6. Blind sheets vs reference/sts2-3.jpg (merchant/buttons) and sts2-1.jpg (top bar + hand). Judge honestly, iterate until ours is at least as good.
7. Commit as you go. Finish with TRACK-REPORT.md.

Remember: the HUD is pinned at V33-42% regardless of scene brightness. Do NOT raise the scene's black point to fix a bright frame — that is the ground track's job."

launch map pi "" \
"You are RESUMING the MAP track. Your previous session was cut off by a wall-clock timeout mid-task; your work is committed on branch track/map. RESUME — do not start over.

Read: git -C C:/code/wt/map diff master..HEAD --stat
You have src/game/map.ts, src/game/relics.ts, src/game/bosses.ts written. You were about to start the shared screen shell, which you called the biggest design surface.

NOTE: bosses.ts may duplicate work the sim track already merged — master now has 3 bosses with real threshold phases in src/game/content.ts, and 12 relics. CHECK master before writing more of them, and integrate with what is there rather than shipping a parallel implementation.

Do this now, in order:
1. npx tsc --noEmit. Check for duplication with the merged sim work.
2. Build the shared screen shell, then the MAP screen. That is the highest-value piece — a branching 12-floor route with hand-drawn wobble, circular typed node tokens, revealed-ahead and dim-unvisited states.
3. Build a standalone harness page so you can screenshot your screens WITHOUT editing main.ts.
4. Screenshot, gate, and read your own frames.
5. Blind sheets: map vs reference/sts2-5.jpg, reward vs sts2-2.jpg, shop vs sts2-3.jpg. Judge honestly and iterate until ours is at least as good.
6. Commit as you go. Finish with TRACK-REPORT.md and the exact wiring contract integration needs.

Remember: you ADD files only — never edit an existing one."

launch shell pi "" \
"You are RESUMING the SHELL track. Your previous session was cut off by a wall-clock timeout mid-task; your work is committed on branch track/shell. RESUME — do not start over.

Read: git -C C:/code/wt/shell diff master..HEAD --stat
You have src/audio/{audio,synth,voices}.ts and src/core/save.ts written. You were building the shared shell (stage, field, chrome, strips) generated from tokens.

Do this now, in order:
1. npx tsc --noEmit.
2. Finish the shared shell and the TITLE screen. That is the first thing anyone sees and it currently does not exist.
3. Finish save.ts with a versioned schema and corrupt/future-version handling.
4. Build tools/audioscan.mjs and PROVE every voice is non-silent. A silent voice that does not throw is the audio equivalent of the black box we just found behind the sprites.
5. Build a standalone harness page to screenshot title and summary without editing main.ts.
6. Blind sheet: title vs reference/sts2-5.jpg. Judge honestly, iterate until ours is at least as good.
7. Commit as you go. Finish with TRACK-REPORT.md.

Remember: you ADD files only — never edit an existing one. And audio must never be required for a capture to succeed; headless Chrome runs --mute-audio."

echo
echo "resumed: ground units cards chrome map shell"
