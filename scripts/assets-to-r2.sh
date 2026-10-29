#!/usr/bin/env bash
# Mirror game assets from Aliyun OSS (current source of truth) into R2.
# The Pages function functions/assets/[[path]].js then serves them same-origin
# under /assets/<key>. Safe to re-run — object puts are idempotent.
#
# Needs: ossutil configured (see games/*/deploy/upload-assets.sh) and
# `npx wrangler login` once.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OSS="${OSSUTIL:-$HOME/tools/ossutil/ossutil-v1.7.19-windows-amd64/ossutil64.exe}"
BUCKET="${R2_BUCKET:-game-lab-assets}"
STAGING="$ROOT/.r2-staging"

# <path under game-lab/ on OSS> — R2 key keeps the same layout.
PAIRS=(
  "spirehold/assets/generated"
  "bounce-hero/public"
)

content_type() {
  case "$1" in
    *.png)   echo "image/png" ;;
    *.mp3)   echo "audio/mpeg" ;;
    *.css)   echo "text/css" ;;
    *.woff2) echo "font/woff2" ;;
    *.html)  echo "text/html" ;;
    *)       echo "application/octet-stream" ;;
  esac
}

rm -rf "$STAGING"
mkdir -p "$STAGING"

for pair in "${PAIRS[@]}"; do
  echo "==> oss://pub-static1/game-lab/$pair  ->  $BUCKET/$pair"
  "$OSS" cp -r -f "oss://pub-static1/game-lab/$pair/" "$STAGING/$pair/"
  find "$STAGING/$pair" -type f | sort | while read -r f; do
    key="${f#"$STAGING"/}"
    # --remote is REQUIRED: wrangler v4 defaults `r2 object` commands to the
    # local miniflare state, which silently no-ops the real bucket.
    npx wrangler r2 object put "$BUCKET/$key" \
      --file "$f" --content-type "$(content_type "$key")" --remote >/dev/null
    echo "    put $key"
  done
done

rm -rf "$STAGING"
echo
echo "==> done. Sanity check one URL after the next Pages deploy:"
echo "    https://game-lab-4cg.pages.dev/assets/spirehold/assets/generated/card-bolt.png"
