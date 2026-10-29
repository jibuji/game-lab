# site/ — hub site: build, deploy, assets

Authoritative doc for how the game-lab site is built, deployed, and how game
assets reach the browser. Update this file whenever the pipeline changes.

## Production URL

`https://game.youme.xin` (custom domain, primary)

Fallback: `https://game-lab-4cg.pages.dev` (still serves; pages.dev URLs keep
working and are not redirected).

- Custom domain set up 2026-10-29: Pages → Custom domains has
  `game.youme.xin`; Aliyun DNS (domain `youme.xin`, NS `*.hichina.com`) has
  the CNAME record `game` → `game-lab-4cg.pages.dev` (TTL 600,
  RecordId `2115631366330206208`). Subdomains work via CNAME from any DNS
  provider; apex domains would require moving the zone to Cloudflare.
- TLS is fully managed by Cloudflare: the ~90-day edge cert (Google Trust
  Services) is re-issued and renewed automatically, at no cost. The only
  maintenance duty is keeping the Aliyun CNAME record intact — deleting or
  editing that record breaks revalidation and takes the domain offline.
- The Pages subdomain gets a random suffix per project. The clean name
  `game-lab.pages.dev` is globally owned by a stranger.
- Pages project name: `game-lab` (created once via
  `wrangler pages project create game-lab --production-branch master`).

## Architecture

```
visitor → game.youme.xin (CNAME → game-lab-4cg.pages.dev, Cloudflare edge)
  ├── /                    hub landing page        site/index.html (hand-written, no JS)
  ├── /games/<name>/       seven games             build output per game
  └── /assets/<key>        game media              functions/assets/[[path]].js → R2 bucket
```

Static hosting: Cloudflare Pages (free tier: unlimited bandwidth/requests,
500 builds/month). Assets: R2 `game-lab-assets` (free tier: 10 GB storage,
egress always $0). Aliyun OSS (Qingdao, bucket `pub-static1`) keeps a full
copy as backup; no game code points at it anymore.

## i18n (zh / en, 2026-10-29)

Every page and game is bilingual. Canonical implementation and the full
rationale: `games/zombie-attack/src/i18n/index.js`.

- Locale resolution, same everywhere: `localStorage["gl.locale"]` (shared
  site-wide, so one click follows the player across hub and games) →
  `navigator.languages` first preference (`zh*` → zh, else en) → en fallback.
- Each game: `i18n/index.js` (+ `locales/{en,zh}.js` static imports, no
  fetch) + a 中/EN toggle in its HUD + an `npm run i18n` static coverage
  check (key parity, zh≠en, no unwired user-visible strings). Run it after
  touching UI strings; a missing key returns the key itself by design.
- Canvas-baked text must re-bake on `onLocaleChange` (see zombie-attack
  `src/render/fx.js`).
- Hub `index.html`/`404.html` are plain HTML: inline script + `data-i18n`
  attributes, same rules, no build step.

## Build

```bash
node site/build.mjs                          # build everything -> site/dist/ (gitignored)
node site/build.mjs && npx serve site/dist   # local preview
```

`site/build.mjs` installs deps (`npm ci`, skipped when `node_modules` exists,
with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`) and builds each game into
`site/dist/games/<name>/`:

| Games | Toolchain | Hub build treatment |
|---|---|---|
| spirehold, tank-rally, zombie-attack, bounce-hero (in `local/`) | Vite | `vite build --base=/games/<name>/` — base is mandatory or assets 404 |
| pelican-bike, cargo-deck, drift-circuit | esbuild → single HTML | build, then copy `dist/index.html` verbatim |

Special cases handled in the script:
- **spirehold**: `tsc` typecheck skipped (dev-only, no deploy value).
- **zombie-attack**: built through `tools/build.mjs` (wraps vite for a
  workspace-local TEMP on Windows; extra argv passes through to vite).
- **bounce-hero**: font fallback paths rewritten to be subpath-relative.

Adding a new game: add its build step to `site/build.mjs`, then a card to
`site/index.html`. Nothing else.

## Deploy

**CI (default)** — `.github/workflows/deploy-site.yml`: push to `master`
touching `site/**`, `games/**`, or the workflow redeploys automatically.

Required repo secrets (Settings → Secrets and variables → Actions):
- `CLOUDFLARE_API_TOKEN` — token with **Cloudflare Pages: Edit**
- `CLOUDFLARE_ACCOUNT_ID`

**Manual** — `site/deploy.sh` (needs `npx wrangler login` once; wrangler is
already authorized on this machine).

CI runs `wrangler pages deploy site/dist --project-name=game-lab` from the
repo root, so root `wrangler.toml` supplies the project config AND the R2
binding for every deploy path.

## AdSense (2026-10-29)

Monetization is build-time injected; game sources never change.

- Config: `site/src/ads.config.json` — `enabled` + `adsenseClient` (`ca-pub-XXXXXXXXXXXXXXXX`). This is the single source of truth.
- `site/build.mjs` (`injectAdSense`) injects the loader `<script>` before `</head>` in every deployed page: hub `index.html`, `404.html`, and all seven `games/*/index.html`, and writes `ads.txt` to the deploy root.
- Safety: the client ID must match `ca-pub-\d{16}` or nothing is injected at all — a placeholder can never half-ship. Injection is idempotent (skips pages already containing `adsbygoogle.js`).
- Console side (one-time, in the AdSense account): add the site, enable **Auto ads** (anchor/vignette/inline place themselves — no `<ins>` units are hard-coded), confirm `https://game.youme.xin/ads.txt` resolves, and turn on GDPR/consent messaging for EEA traffic.
- Ad units are created in-console under auto ads; if a fixed manual unit (e.g. a leaderboard on the hub) is ever wanted, add its slot ID to the config and render an `<ins>` — not needed today.

## Game assets (R2)

Bucket `game-lab-assets`, bound as `GAME_ASSETS` via `wrangler.toml`.
`functions/assets/[[path]].js` serves `GET /assets/<key>` → `bucket.get(key)`
with content-type metadata from the object and `Cache-Control: max-age=86400`
(sprite names are stable keys, not hashes). Same origin → no CORS anywhere.

Key layout mirrors the old OSS prefix with `game-lab/` stripped:

| Game | Asset base in code | Reads |
|---|---|---|
| spirehold | `/assets/spirehold/` | `assets/generated/<key>.png` |
| bounce-hero | `/assets/bounce-hero/public` | `/cdn/...`, `/fonts/...` |
| tank-rally | `/assets/tank-rally/` | optional overrides only — audio and terrain grains are synthesised at runtime (see `world.assets.yaml`) |

Each base is the `??` fallback in one file (override via `VITE_ASSET_BASE`):
- `games/spirehold/src/render/sprites.ts`
- `games/bounce-hero/scripts/game.js` (imported by `local/src/main.js`)
- `games/tank-rally/runtime/loader/asset.js`

### Asset operations

```bash
bash scripts/assets-to-r2.sh   # mirror OSS -> R2, idempotent, ~70 objects
```

When tank-rally wants real sampled media later, drop files under its `assets/`
(or point the manifest at them) — the engine prefers them over the built-in
synthesis. The R2 route already serves `/assets/tank-rally/assets/**`.
Until then nothing needs uploading.

## Gotchas — each of these bit us once (2026-10-28)

1. **wrangler v4 `r2 object put/get` defaults to LOCAL miniflare state.**
   Without `--remote` the command reports success while the real bucket stays
   empty. `scripts/assets-to-r2.sh` passes `--remote` for this reason.
2. **CI cannot auto-create the Pages project.** `wrangler pages deploy` in
   non-interactive mode fails with `Project not found [code: 8000007]` until
   the project exists — create it once manually.
3. **`game-lab.pages.dev` is not ours.** pages.dev subdomains are globally
   unique; ours is `game-lab-4cg.pages.dev`.
4. **Never commit `.wrangler/`.** wrangler writes local R2/dev state there
   (~40 MB of blobs). It is gitignored; keep it that way.
5. **Local http.server holding `site/dist` as cwd** blocks `rmSync` on
   Windows (`EPERM`). Serve with `--directory` from the repo root instead.
6. **R2 had to be enabled in the dashboard first** (requires a payment card
   on file even for the free tier) — `bucket create` fails with
   `[code: 10042]` otherwise.
7. **tank-rally needs its authored data tree shipped by hand.**
   `vite build` only bundles the JS entry; the yaml/scene/template/script
   tree is fetched and `import()`ed at runtime. `site/build.mjs`
   (`tankRallyData`) copies the tree next to the bundle, precompiles
   `from "...yml"` imports, and injects an importmap for `builtin/*` and
   `three` — none of which the dev server needs, which is why the game
   worked in dev while the built copy silently failed on boot.
