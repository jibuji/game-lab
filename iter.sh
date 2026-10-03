#!/usr/bin/env bash
# iter.sh — one turn of the loop: settle -> typecheck -> capture -> gate -> grid.
# The settle step exists because vite full-reloads the page on every save, and a
# capture that starts inside that reload boots half a scene and reports
# "Inspected target navigated or closed". Editing then capturing is the normal
# cadence here, so the wait belongs in the loop rather than in every command.
set -u
cd C:/code/wt/ground

SCENES="${1:-terrain,battle}"
OUT="${2:-shots/ground}"
URL="${3:-http://127.0.0.1:5212/}"

echo "--- settle (vite full-reload window) ---"
sleep "${SETTLE:-8}"

echo "--- tsc ---"
if npx tsc --noEmit >/dev/null 2>&1; then echo "tsc: clean"; else echo "tsc: FAILED"; npx tsc --noEmit 2>&1 | head -20; exit 1; fi

echo "--- capture ---"
STAMP_BEFORE="$(ls -l --time-style=+%s "$OUT"/terrain.png 2>/dev/null | awk '{print $6}')"
CAP="$(node tools/capture.mjs --out "$OUT" --scene "$SCENES" --w 1600 --h 900 --url "$URL" --port 9342 2>&1 | grep -v "THREE.Clock")"
echo "$CAP"
# A capture that lost the race with vite's reload writes nothing, and then the
# gate silently re-reports the PREVIOUS numbers as if they were this turn's.
# That is the worst possible failure for a measurement loop, so it is a hard
# error here rather than something to notice by eye.
if echo "$CAP" | grep -q "FAILED"; then
  echo "!! capture failed (usually vite reloaded mid-boot). Re-running once."
  sleep 8
  CAP="$(node tools/capture.mjs --out "$OUT" --scene "$SCENES" --w 1600 --h 900 --url "$URL" --port 9342 2>&1 | grep -v "THREE.Clock")"
  echo "$CAP"
  if echo "$CAP" | grep -q "FAILED"; then echo "!! capture failed twice; numbers below would be STALE."; exit 1; fi
fi
# Second guard: the artefact must be NEWER than it was before this capture.
# A successful-looking capture that saved nothing still leaves the old file, and
# the gate would then report it with this turn's authority.
STAMP_AFTER="$(ls -l --time-style=+%s "$OUT"/terrain.png 2>/dev/null | awk '{print $6}')"
if [ "$STAMP_BEFORE" = "$STAMP_AFTER" ]; then
  echo "!! shots unchanged by this capture ($STAMP_AFTER) - numbers below are STALE"; exit 1
fi
echo "shots refreshed at $STAMP_AFTER"

echo ""
echo "--- gate ---"
node tools/gate.mjs "$OUT" 2>&1 | grep -E "FAIL|PASS|^ +(HIGH|LOW)|frames inside|gate —" | sed 's/^ *//'

echo ""
echo "--- where the tiers are (terrain) ---"
if [ -f "$OUT/terrain.png" ]; then node grid.mjs "$OUT/terrain.png" 8 5 2>&1 | tail -4; fi