#!/usr/bin/env bash
# Build every game + the hub shell, then deploy site/dist to
# Cloudflare Pages (project: game-lab). Requires wrangler auth:
#   npx wrangler login    (one-time, opens a browser)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

node "$HERE/build.mjs"
npx -y wrangler pages deploy "$HERE/dist" --project-name=game-lab
