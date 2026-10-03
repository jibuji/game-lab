#!/usr/bin/env bash
# upload-assets.sh — push the runtime assets to OSS, the way the game reads them.
#
#   bash deploy/upload-assets.sh
#
# Up: local/public/cdn/moodboard-toon-vibrant/*.mp3 (20 in use, 34 on disk),
# local/public/cdn/value.*.png (hero + gun art), local/public/fonts/* (Silkscreen).
# The OSS prefix mirrors local/public/ one-to-one, so the game can swap between
# them by flipping a base URL instead of rewriting paths:
#
#   scripts/game.js  OSS_ASSET_BASE = <base URL printed below> + "/public"
#   local/index.html <link id="bh-font"> href = <base URL>/public/fonts/silkscreen.css
#
# Not up: BGM. It is synthesised at runtime in local/src/audio.js, so it never
# needed an object. Not up: docs/shots/** — 1.1 GB of review screenshots, WAVs
# and videos. Process evidence, reproducible from tools/ and docs/shots/*/*.mjs.
set -euo pipefail

OSS="${OSSUTIL:-$HOME/tools/ossutil/ossutil-v1.7.19-windows-amd64/ossutil64.exe}"
BUCKET="${OSS_BUCKET:-oss://pub-static1}"
PREFIX="${OSS_PREFIX:-game-lab/bounce-hero}"
REGION="${OSS_REGION:-oss-cn-qingdao}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
BASE="https://${BUCKET#oss://}.${REGION}.aliyuncs.com/${PREFIX}"

echo "==> bucket   $BUCKET"
echo "==> prefix   $PREFIX"
echo "==> base URL $BASE/public/"
echo

# The page runs on a vite server (or GitHub Pages) and pulls these cross-origin:
# SFX via fetch() in audio.js, art via TextureLoader, fonts via @font-face.
# Without this rule the browser refuses before a single byte arrives. GET/HEAD
# only; the bucket stays public-read, this only tells browsers they may read.
# Safe to re-run — it replaces the same rule spirehold's deploy/ already sets.
if [ -f "$HERE/deploy/oss-cors.xml" ]; then
  echo "==> setting bucket CORS (GET/HEAD, any origin)"
  "$OSS" cors --method put "$BUCKET/" "$HERE/deploy/oss-cors.xml"
fi

echo "==> uploading SFX ($(ls "$HERE/local/public/cdn/moodboard-toon-vibrant"/*.mp3 | wc -l) mp3)"
"$OSS" cp -r -f -j 4 "$HERE/local/public/cdn/moodboard-toon-vibrant/" "$BUCKET/$PREFIX/public/cdn/moodboard-toon-vibrant/"

echo "==> uploading art ($(ls "$HERE"/local/public/cdn/value.*.png | wc -l) png)"
for f in "$HERE"/local/public/cdn/value.*.png; do
  "$OSS" cp -f "$f" "$BUCKET/$PREFIX/public/cdn/"
done

echo "==> uploading fonts ($(ls "$HERE/local/public/fonts" | wc -l) files)"
"$OSS" cp -r -f "$HERE/local/public/fonts/" "$BUCKET/$PREFIX/public/fonts/"

echo
echo "==> done. The game reads these URLs:"
printf '    %s/public/cdn/value.<sha>.png          (hero + gun)\n' "$BASE"
printf '    %s/public/cdn/moodboard-toon-vibrant/    (SFX)\n' "$BASE"
printf '    %s/public/fonts/silkscreen.css          (font)\n' "$BASE"
echo
echo "    Smoke test: open the game, then in devtools the Network panel must show"
echo "    200s under that prefix. ?assets=local bypasses OSS entirely."