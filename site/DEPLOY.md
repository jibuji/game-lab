# site/ — hub site: build, deploy, assets

Authoritative doc for how the game-lab site is built, deployed, and how game
assets reach the browser. Update this file whenever the pipeline changes.

## Production URL

`https://tot.hk` (custom domain, primary; `www.tot.hk`, `game.youme.xin` and `game-lab-4cg.pages.dev` 301-redirect here via `functions/_middleware.js`; preview `*.game-lab-4cg.pages.dev` stays reachable with `X-Robots-Tag: noindex`).

- **tot.hk became primary 2026-10-29.** Its zone lives on Cloudflare (NS
  `sid/zoe.ns.cloudflare.com`, moved off `*.hichina.com`). Apex + www are
  proxied CNAMEs to `game-lab-4cg.pages.dev`; the apex works via CF CNAME
  flattening, which is exactly why the zone had to move. Pages → Custom
  domains has both `tot.hk` and `www.tot.hk`.
- **The `youme.xin` zone stays on `*.hichina.com`, untouched**: `game` CNAME →
  `game-lab-4cg.pages.dev` (TTL 600, RecordId `2115631366330206208`), `t`
  CNAME → OSS token domain (live static site, must stay DNS-only/grey),
  `test-btb` CNAME → netlify. Do not migrate this zone without re-checking
  those three records first.
- AdSense client `ca-pub-4340233415362951`: tot.hk's root serves the hub,
  so `ads.txt` sits at the root domain where Google's checker looks.
  `site/build.mjs` writes
  `google.com, pub-4340233415362951, DIRECT, f08c47fec0942fa0`
  (account `pub-` id, product prefix removed). `game.youme.xin/ads.txt`
  also resolves.
- TLS is fully managed by Cloudflare: the ~90-day edge cert (Google Trust
  Services) is re-issued and renewed automatically, at no cost. On the
  `youme.xin` side the only maintenance duty is keeping the Aliyun CNAME
  record intact — deleting or editing that record breaks revalidation and
  takes the domain offline.
- The Pages subdomain gets a random suffix per project. The clean name
  `game-lab.pages.dev` is globally owned by a stranger.
- Pages project name: `game-lab` (created once via
  `wrangler pages project create game-lab --production-branch master`).

## Architecture

```
visitor → tot.hk (apex CNAME flattened → game-lab-4cg.pages.dev, Cloudflare edge)
  ├── /                    hub landing page        site/index.html (hand-written)
  ├── /games/<name>/       eight games             build output per game
  ├── /guides/, /guides/<name>/   guide pages      generated from site/src/content/
  ├── /articles/, /articles/<slug>/ devlog posts   generated from site/src/content/articles/
  ├── /about, /contact, /terms, /privacy           generated from site/src/content/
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
- heroes-rise is the inverted case: its UI lives in generated modules that
  write zh verbatim, so zh is the source of truth and `src/i18n/index.js`
  applies en as a DOM overlay (exact + `{1}`-template patterns), with the
  toggle chip injected into the settings footer. Data copy comes from
  `src/i18n/generated-copy.js` (regenerate with `node tools/gen-i18n.mjs`
  after touching `src/data`; en translations live in `tools/copy-en.json`).
- Canvas-baked text must re-bake on `onLocaleChange` (see zombie-attack
  `src/render/fx.js`).
- Hub `index.html`/`404.html` are plain HTML: inline script + `data-i18n`
  attributes, same rules, no build step.
- The fixed back-to-hub chip on game pages is authored zh in each game's own
  HTML. `site/build.mjs` injects a tiny swap script into every **deployed**
  game page (issue #7): same resolution order, English players see
  "Back to game-lab". pelican-bike's anchor text differs, so the exact-text
  match skips it and its own `data-i18n` translation stands. zombie-attack's
  anchor does match; its own i18n re-writes the same string, so the injected
  label must stay equal to zombie-attack's `seo.hub` en string. Per-game dev
  servers keep the zh chip.
- Content pages (`/guides/**`, about, contact, terms) are generated with zh in
  the markup and an inline `UI.en` dictionary. The page's own script swaps
  `innerHTML` and attributes through `data-i18n-html` / `data-i18n-attr`, with
  the same resolution order and the same `gl.locale` key.

## Build

```bash
node site/build.mjs                          # build everything -> site/dist/ (gitignored)
node site/build.mjs && npx serve site/dist   # local preview
```

`site/build.mjs` installs deps (`npm ci`, skipped when `node_modules` exists,
with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`), runs the i18n coverage check of
the game when its `package.json` has an `i18n` script (all eight games have
one), and builds each game into `site/dist/games/<name>/`:

| Games | Toolchain | Hub build treatment |
|---|---|---|
| spirehold, tank-rally, zombie-attack, heroes-rise, bounce-hero (in `local/`) | Vite | `vite build --base=/games/<name>/` — base is mandatory or assets 404 |
| pelican-bike, cargo-deck, drift-circuit | esbuild → single HTML | build, then copy `dist/index.html` verbatim |

Special cases handled in the script:
- **spirehold**: `tsc` typecheck skipped (dev-only, no deploy value).
- **zombie-attack**: built through `tools/build.mjs` (wraps vite for a
  workspace-local TEMP on Windows; extra argv passes through to vite).
- **bounce-hero**: font fallback paths rewritten to be subpath-relative.
- **content pages**: `site/src/content/render.mjs` validates the sources and
  writes the pages (see Content pages). A failed check throws, so the build
  and the CI deploy stop.
- **guide link**: every deployed game page gets
  `<a data-gl="guide" href="/guides/<name>/">完整攻略</a>` directly after its
  hub link in the crawl card. The same swap script that translates the hub
  link turns the text into "Full guide". Per-game dev servers do not have it.
- **sitemap.xml**: `site/src/sitemap.xml` holds the URLs with
  `<lastmod>auto</lastmod>`; the build resolves each to the newest commit
  touching the page's sources (game tree, `site/build.mjs`, and the injected
  feedback widget source; `site/src/content` + `site/build.mjs` for the
  guides and the about, contact and terms pages; hub = `index.html` +
  `media/` + the AdSense injection glue) and drops the tag where git has no
  answer. CI checks out full history (`fetch-depth: 0`) for this.

Adding a new game: add its build step to `site/build.mjs`, its row to `GAMES`
in `site/src/content/render.mjs`, a link to `site/index.html`, and a guide
`site/src/content/guides/<name>.json`. The build fails without the guide.

## Content pages (guides, about, contact, terms, privacy) (2026-11-30)

Text pages that stand on their own: one guide per game, a guide index, and
four trust pages, rendered statically in both Chinese (`/guides/**`, `/about`,
`/contact`, `/terms`, `/privacy`) and English (`/en/guides/**`, `/en/about`,
`/en/contact`, `/en/terms`, `/en/privacy`) alongside the `/en/` hub. Each pair
carries reciprocal `hreflang` (`zh`, `zh-CN`, `en`, `x-default`).

Sources: `site/src/content/`. Every string is a `{ "zh": …, "en": … }` pair.

| File | Output | Floor |
|---|---|---|
| `guides/<game>.json` | `/guides/<game>/index.html`, `/en/guides/<game>/index.html` | 1500 zh chars, 6 sections, 5 FAQ items, an info table |
| `articles/<slug>.json` | `/articles/<slug>/index.html`, `/en/articles/<slug>/index.html` | 1500 zh chars, 4 sections, `published` + `updated` dates |
| `about.json` | `/about.html`, `/en/about.html` | 900 zh chars, 3 sections |
| `contact.json` | `/contact.html`, `/en/contact.html` | 500 zh chars, 2 sections |
| `terms.json` | `/terms.html`, `/en/terms.html` | 900 zh chars, 4 sections |
| `privacy.json` | `/privacy.html`, `/en/privacy.html` | 500 zh chars, 4 sections |
| `page.css` | `/page.css` | copied verbatim |

Cloudflare Pages serves `about.html` at `/about` and answers `/about.html`
with a 308 redirect. Pages does this by default: `site/src/_redirects`
holds only the 301 rules for the old game names. Every link, canonical
and sitemap entry uses the clean `/about` form.

The gate (`validate` in `render.mjs`) rejects, and so stops the build:
- a missing zh or en side, CJK in an en string, or zh equal to en where zh
  has CJK (table cells and info rows are exempt);
- inline markup that is not `strong`, `em`, `kbd`, `a`, `br`, `code`. The
  gate reads each tag. An element carries no attribute, except one
  double-quoted `href` on an `a` element. An unclosed tag fails;
- an `a` element that does not carry exactly one href, an href that is not
  a site path, or a link to an `.html` file, with or without a query or
  fragment. The root path `/` is a valid site path;
- a section id that is not kebab-case, is reserved (`main`, `faq`, `info`,
  `more-h`, `set-zh`, `set-en`, `toc-h`) or a duplicate;
- a table without a head or without a row, a list without an item, a table
  row whose cell count differs from its head, more than one `note` in a
  section;
- a zh title over 60 characters, an en title over 75 characters, a zh
  description under 30 CJK characters or over 110 characters, an en
  description outside 50-165 characters, an `updated` date that is not
  `YYYY-MM-DD` or is more than one day ahead of the build (the slack covers
  time zones);
- a guide with fewer than 5 FAQ items or without an info table;
- a kind outside guide, about, contact and terms;
- a guide slug that is not a game in `GAMES`, or a trust-page slug that is
  not the same as its kind;
- a second guide for one game;
- a game in `GAMES` without a guide file, or without its capture
  `site/media/<stem>.jpg` (the fifth column of `GAMES`; the stem is not
  always the slug, `bounce-hero` uses `bounce.jpg`);
- a game folder in `site/dist/games/` that `GAMES` does not list. The build
  injects a guide link into every game page, so that game would link to a
  guide that does not exist;
- an internal link to a path that is not in `site/dist/` after the games are
  built.

The link check also accepts a page that the gate writes in the same run.
The gate writes nothing until every check has passed: a failed gate writes
no page.

Blocks in a section: `p`, `h3`, `ul`, `ol`, `table` (`caption`, `head`,
`rows`), `note`. Each page carries breadcrumb, canonical and JSON-LD
(`BreadcrumbList` + a page type + `Article` for guides; about is
`AboutPage`, contact is `ContactPage`, terms is `WebPage`, because
schema.org has no TermsPage type), a table of contents,
links to the game and to the other guides, and the feedback line.

To change a page, edit its JSON and run `node site/build.mjs`. The build log
prints one `content:` line per page with its zh and en size. The gate cases
live in `site/src/content/render.test.mjs`; run them with
`node --test site/src/content/render.test.mjs` (11 tests). Check every
number and name against the game source before you write it: the guides were
read line by line against the code, and that review found wrong values in
first drafts (a star count, an item count, three monster names).

The landing page’s game captures live in `site/media/` and are copied to
`site/dist/media/` (any `.json` beside them is a local record and is not
deployed). Self-hosted faces in `site/fonts/` are copied to `site/dist/fonts/`.

## Deploy

**CI (default)** — `.github/workflows/deploy-site.yml`: push to `master`
touching `site/**`, `games/**`, or the workflow redeploys automatically.
The workflow runs only `node site/build.mjs`, so a failed i18n check (see
Build) stops the deploy.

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
- `site/build.mjs` (`injectAdSense`) injects the loader `<script>` before `</head>` only on text-rich reading/landing pages: `/` + `/en/`, the eight `/guides/<game>/` + `/en/guides/<game>/` pages, and the `/articles/<slug>/` + `/en/articles/<slug>/` devlog posts (30 pages total). Fullscreen game canvases (`/games/<game>/`), `404.html`, directory indexes (`/guides/`, `/en/guides/`, `/articles/`, `/en/articles/`), and trust pages (`about`, `contact`, `terms`, `privacy` in both locales) carry no ad code. The script query stays `client=ca-pub-XXXXXXXXXXXXXXXX`.
- The same step writes `ads.txt` at the deploy root. That file lists the account publisher ID **without** the product prefix: `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`. Google's checker treats a present file that only contains `ca-pub-…` (or `ca-video-pub-…`) as not listing the account, which shows up as Ads.txt status **Unauthorized**. The generator strips a leading `ca-` or `ca-video-` from `adsenseClient` and does not hardcode a second id. See [Ads.txt guide](https://support.google.com/adsense/answer/12171612) and [Ads.txt FAQs](https://support.google.com/adsense/answer/9785052) ("Only include the `pub-` prefix… Delete the product-specific prefix").
- Safety: the client ID must match `ca-pub-\d{16}` or nothing is injected at all — a placeholder can never half-ship. Injection is idempotent (skips pages already containing `adsbygoogle.js`).
- Console side (one-time, in the AdSense account): add the site **tot.hk**
  (its root serves the hub, so code + ads.txt are already live for the
  checker), enable **Auto ads** (anchor/vignette/inline place themselves — no
  `<ins>` units are hard-coded), and turn on GDPR/consent messaging for EEA
  traffic. `youme.xin` sits in the Sites list as pending; either remove it or
  ignore it — tot.hk is the review target.
- Ad units are created in-console under auto ads; if a fixed manual unit (e.g. a leaderboard on the hub) is ever wanted, add its slot ID to the config and render an `<ins>` — not needed today.

## Feedback → GitHub issues (2026-10-31)

Players send feedback from inside any game; it lands as an issue in
`jibuji/game-lab`. Two pieces, both shipped:

- **Widget** `site/src/feedback/feedback.js`: one script for all eight games,
  copied to `/feedback/feedback.js` and injected before `</body>` of every
  built game page by `site/build.mjs` (same pattern as AdSense, idempotent).
  Shadow DOM, so game CSS cannot reach it. Dyes itself per game with the
  four role colors from DESIGN.md. Locale reads `gl.locale` with the shared
  resolution order. Per-game dev servers never load it (absolute URL 404s
  there) — that is the intended degradation, not a bug.
- **Function** `functions/api/feedback.js`: `POST /api/feedback`. Validates
  (game whitelist, type `bug|idea`, message 2–2000 chars, `honeypot` field
  empty, widget timestamp within a staleness window — older than 1 h or
  more than 5 min in the future is rejected; client clocks are never
  trusted beyond that), rate-limits per IP (6/hour, isolate-memory, best
  effort), and creates the
  issue with labels `feedback`, `game/<slug>`, `bug`/`enhancement`. Returns
  the issue URL. The widget shows that URL only while the repository is
  public (see `REPO_PUBLIC` below). On any failure it shows the error text.
- **`REPO_PUBLIC`** in `site/src/feedback/feedback.js` (2026-11-29): the
  repository `jibuji/game-lab` went public on 2026-11-29, so the constant is
  `true` and the widget shows the issue URL plus the prefilled
  `github.com/.../issues/new` fallback link. If the repository ever goes
  private again, flip it to `false`, which hides both links. The function
  still returns `url` either way, and `privacy.html` describes where a
  report goes in words that stay true in both states.

Required one-time setup (until done, the function answers 500 and every
submission falls back to the GitHub link):

1. Create a fine-grained PAT: Repository access → only `jibuji/game-lab`;
   Permissions → Issues: Read and write. Short expiry, note the rotation
   date.
2. Set it as a Pages secret for BOTH environments:
   `npx wrangler pages secret put GITHUB_TOKEN --project-name game-lab`
   (answer the prompt; repeat with `--environment preview`). Optional:
   `GH_REPO` overrides the target repo, default `jibuji/game-lab`.
3. Create the labels it uses (`gh label create feedback --repo jibuji/game-lab`
   and `game/<slug>` for the eight slugs; `bug`/`enhancement` exist by
   default). A missing label makes GitHub answer 422; the function retries
   without labels, so this degrades gracefully.
4. Verify: `curl -X POST https://tot.hk/api/feedback -H 'content-type: application/json' -H "origin: https://tot.hk" -d '{"game":"zombie-attack","type":"bug","message":"test","ctx":{},"ts":<now-5000>}'`
   → expect `{"ok":true,...}` (or 500 while the secret is unset).

### Rate limiting / anti-abuse layers

Three layers, cheapest-first. Layer 1 ships with the code; layer 2 is a
one-time dashboard step (do it before announcing the feature); layer 3 is
only for real distributed abuse.

1. **In-function (shipped).** Same-origin Origin check, honeypot field,
   staleness window on the widget timestamp, 2–2000 char caps, per-IP
   limiter at 6/hour. The limiter lives in isolate memory: it resets on
   deploy and is per-colo — a brake against single-IP floods, not a wall
   against distributed scripts.
2. **Edge WAF rate limiting rule (free plan includes exactly ONE).** Runs
   before the Function, so blocked floods never invoke it and never burn
   the Workers free quota (100k invocations/day). One-time setup:
   zone tot.hk → Security → WAF → Rate limiting rules → Create rule:
   - Expression: `(http.request.uri.path eq "/api/feedback")`
   - With the same characteristics: IP address
   - Rate: higher than 3 requests over 10 seconds → Block for 10 minutes
   Use Block, not Managed Challenge: this path is fetch-only, and fetch
   cannot solve a challenge — a challenged human still sees the widget's
   error card with the GitHub fallback. **Verified live 2026-10-31**:
   an immediate 8-request burst drew 429 at the 6th request (edge counting
   is eventually consistent, so a few requests near the threshold slip
   through — fine against flooding), and the block lifted after its
   window. Slow 1-per-second pacing never triggered it, which is the
   intended shape: humans pass, floods do not.
   The rule covers the zone only. The `pages.dev` fallback domain sits
   outside the zone, and so does `game.youme.xin` (its zone lives on
   hichina, no Cloudflare WAF), so the FUNCTION refuses non-production
   hosts itself (`hostAllowed` in `functions/api/feedback.js`:
   tot.hk / www + localhost → everything else 404). On a pages.dev- or
   youme.xin-served page the widget always gets 404 and shows the GitHub
   fallback; scripts lose the zone bypass. The free plan's one rule is spent here because
   this is the site's only public write endpoint; if another endpoint ever
   needs one, that is the signal to move both behind Turnstile instead.
3. **Escalation for distributed bombing (rotating IPs): Turnstile.** Free:
   render the widget when the panel opens, attach the token to the POST,
   verify via `challenges.cloudflare.com/turnstile/v0/siteverify` in the
   function (`TURNSTILE_SECRET`), site key committed in
   `site/src/feedback.config.json`. Wire it only when layer 1+2 prove
   insufficient — it is the first thing a script cannot bypass.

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
   `three` — one vendored WebGPU build serves both `three` and `three/tsl`,
   one URL, one instance — none of which the dev server needs, which is why
   the game worked in dev while the built copy silently failed on boot.
