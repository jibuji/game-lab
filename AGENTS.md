# Project agent memory

game-lab: this file is the always-loaded memory for agents working in this repo.
It is kept short on purpose - every line here is paid on every session.

## Learnings

- One Git tree, seven games, all developed in place under `games/` — no submodules, no nested `.git`, no `git subtree` sync. `cd games/<name> && git commit` commits this repo's master. Never `git init` inside a game dir: that recreates the gitlink problem zombie-attack had until `b047bf7` (2026-10-04).
- The hub site lives in `site/`: Cloudflare Pages (project `game-lab`; primary URL `tot.hk` since 2026-10-29 — its zone is on Cloudflare, apex CNAME flattened; `game.youme.xin` still serves, zone on hichina) + R2 bucket `game-lab-assets` for game media, served same-origin by `functions/assets/[[path]].js`. Build with `node site/build.mjs`; deploys fire on push to master. Read `site/DEPLOY.md` before touching deploys or assets — it lists the traps (wrangler v4 `r2 object` is LOCAL-by-default, CI can't create the Pages project, `.wrangler/` must stay uncommitted, `t.youme.xin` is a live OSS site).
- `C:/code/projects/{spirehold,tank-rally,zombie-attack}` are frozen legacy copies (`ARCHIVED.md`, excluded via `.git/info/exclude`); their histories live in `archive/*` branches here and as bare clones in `C:/code/projects/backup/`. Don't commit to them.
- Blob-level equality is the cheap proof when moving code between repos: `git ls-tree -r HEAD games/<n>` vs the source repo's `git ls-tree -r <ref>`, strip the prefix, `sort`, `diff`. Tree hash `182ba55` for `games/zombie-attack` is what showed the submodule→folder switch changed bookkeeping only.
- Whole site is zh/en bilingual (2026-10-29): locale = `localStorage["gl.locale"]` → first `navigator.languages` tag → en. Each game has its own `i18n/` + `npm run i18n` coverage check; edit UI strings there or the check fails. Canonical pattern: `games/zombie-attack/src/i18n/index.js`; table in `site/DEPLOY.md` § i18n.
- In-game feedback → GitHub issues (2026-10-31): widget `site/src/feedback/feedback.js` is build-injected into every game page (AdSense pattern — game toolchains untouched), function `functions/api/feedback.js` creates the issue (secret `GITHUB_TOKEN`, labels `feedback` + `game/<slug>`). Setup, spam posture, and verify curl: `site/DEPLOY.md` § Feedback.
- Fix→PR workflow (user rule, 2026-11-10): do the fix in a dedicated worktree (treehouse pool), commit and push the branch from there, open the PR, then remove the worktree. PR-bound changes stay out of the primary checkout.

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
