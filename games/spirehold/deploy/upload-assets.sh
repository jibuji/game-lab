#!/usr/bin/env bash
# upload-assets.sh — push the runtime art to OSS, the way the game will read it.
#
#   bash deploy/upload-assets.sh
#
# Only assets/generated/ goes up. Those 26 PNGs are the matted, contoured
# sprites the game actually loads (src/render/sprites.ts). assets/raw/ stays on
# this machine: it is what came back from the image model before the matte pass,
# and nothing in the game ever reads it.
#
# Review screenshots (.tmp/, review/, shots/) are process evidence and are
# deliberately not uploaded — they are reproducible from the capture tools.
set -euo pipefail

OSS="${OSSUTIL:-$HOME/tools/ossutil/ossutil-v1.7.19-windows-amd64/ossutil64.exe}"
BUCKET="${OSS_BUCKET:-oss://pub-static1}"
PREFIX="${OSS_PREFIX:-game-lab/spirehold}"
REGION="${OSS_REGION:-oss-cn-qingdao}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"

echo "==> bucket   $BUCKET"
echo "==> prefix   $PREFIX"
echo "==> base URL https://${BUCKET#oss://}.${REGION}.aliyuncs.com/${PREFIX}/"
echo

# A browser on another origin must be allowed to read these. Safe to re-run:
# this bucket had no CORS configuration before, so nothing is overwritten.
if [ -f "$HERE/deploy/oss-cors.xml" ]; then
  echo "==> setting bucket CORS (GET/HEAD, any origin)"
  "$OSS" cors --method put "$BUCKET/" "$HERE/deploy/oss-cors.xml"
fi

echo "==> uploading assets/generated/ ($(ls "$HERE/assets/generated" | wc -l) files)"
"$OSS" cp -r -f -j 4 "$HERE/assets/generated/" "$BUCKET/$PREFIX/assets/generated/"

echo
echo "==> done. The game reads these URLs:"
for f in "$HERE"/assets/generated/*.png; do
  printf '    https://%s.%s.aliyuncs.com/%s/assets/generated/%s\n' "${BUCKET#oss://}" "$REGION" "$PREFIX" "$(basename "$f")"
done | head -3
echo "    …"
