# Spirehold

A browser tower-defence roguelike built to one testable claim: **side by side,
blind, this reads as a peer of the genre's best deckbuilding roguelikes.**
Not "inspired by". Not "in the genre".

Three.js + Vite + TypeScript. No engine, no art pipeline vendor, no build step
beyond `tsc`. Every sprite, every texture and every screenshot is produced by a
script in `tools/` against a headless Chrome — and the 26 finished sprites are
served from OSS, not from this repository (see [Assets](#assets)).

```
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # tsc && vite build
```

Requires Node ≥ 20.19 (Vite 8). Chrome must be installed for the capture tools;
set `CHROME_PATH` if it is somewhere unusual.

---

## Status

| Milestone | What it means | State |
| --- | --- | --- |
| **M0** | sim correct, tokens no longer drifted | 11/12 soak assertions pass, `tsc` clean — see below |
| **M1** | units and terrain stop being a test scene | done — painted units, procedural terrain, contact shadows, HUD chrome |
| **M2** | VFX and feel — 3 seconds of combat must read as impact | next |
| **M3** | the card system, in full | face + hand built and wired into `main.ts`; draw/drag/energy work still open |
| **M4** | run structure — branching map, rewards, relics, shop, rest | open |
| **M5** | content and balance | open |
| **M6** | audio, title, save/load, 60fps | open |

Full plan, with the reasoning and the gates: [`docs/PLAN.md`](docs/PLAN.md).

When time is short the order is **M3 → M1 → M2 → M4 → M5 → M6**. A game that
plays like StS with twelve units beats a beautiful one that does not.

---

## The loop

This project does not "look at it and decide". Every visual decision is settled
by a capture, a measurement, or a blind sheet. That loop is the reason `tools/`
is the largest thing in the repo.

```bash
npm run dev &                                        # serve on 5173

# 1. put the game in an interesting state and photograph it, deterministically
node tools/capture.mjs --out shots/ --scene all --w 1600 --h 900

# 2. correctness: is the simulation still pure, and are the M0 bugs still fixed?
node tools/soak.mjs            # --verbose prints the numbers  (needs the dev server up)

# 3. stop squinting at a PNG and measure it
node tools/expose.mjs shots/battle.png     # luminance histogram, crushed/washed share
node tools/meter.mjs  shots/battle.png     # the objective read on a frame (--json too)

# 4. build a blind A/B/C sheet against the real game, labels stripped
node tools/review.mjs sheet m2-battle shots/battle.png reference/sts2-3.jpg
#    -> review/sheets/m2-battle.png  +  m2-battle.key.json   (never show the critic the key)
```

`tools/review.mjs contest <ourShotDir> <refDir>` does the same for a whole
directory at once. The order is shuffled by a seed derived from the filename, so
the same contest is reproducible and the critic can never learn which side is
ours. **A tie is a failure** — it means the comparison was not earned.

Capture scenes: `battle`, `wave-heavy`, `boss`, `ui-card`, `full`.

### Open failure

`soak.mjs` is at **11/12** on `master` as of this commit:

```
FAIL  a tower kills things
      0 kills, 126 damage in 30s
```

Towers are dealing damage and nothing is dying. Everything else — determinism,
per-instance armour, bounty gold, leaking lives, sell refunds, no NaN over 600s,
a run reaching an ending — passes. Either a damage/`death` path stopped
connecting, or enemy HP outran tower output after the M1 content pass. Worth
naming before M2, because "impact" is the whole of M2's gate and a tower that
cannot kill anything will not produce one.

### Art pipeline

```bash
node tools/assets.mjs plan               # what is in the manifest, what is missing
node tools/assets.mjs build [name...]    # generate + matte (default: everything missing)
node tools/assets.mjs matte <png>        # matte one already-generated file
node tools/assets.mjs audit              # alpha coverage / edge quality per asset

node tools/matte.mjs        # blue-screen key-out, StS2 value ladder, contour pass
node tools/alphacheck.mjs assets/generated/*.png   # is that alpha actually a matte?
node tools/sheet.mjs review/sheets/sprites.png --cols 8 assets/generated/*.png
```

`assets/raw/` is what came back from the image model. `assets/generated/` is the
matted, contoured result — **that** is what the game loads. Nothing in the repo
loads a raw asset.

### Not eyeballed

| Tool | Answers |
| --- | --- |
| `alphacheck.mjs <png…>` | is the "transparent" region actually transparent, or is every sprite drawing its own rectangle of scenery? |
| `expose.mjs` | where is the histogram mass piled up? Washed-out is a number, not a vibe. |
| `meter.mjs` | contrast, black-crush, highlight-clip on a frame you are about to argue about. |
| `soak.mjs` | is the sim still pure and deterministic, and are the seven M0 bugs still fixed? |
| `probe.mjs` / `probe2.mjs` / `diag2.mjs` | what does the GPU/runtime actually say when the frame is wrong? |

`pipeline/sts2-yardstick.json` is the measured colour law — hue families, value
bands, saturation ranges — pulled off the reference frames in `reference/`. It
exists so "make it look like StS2" is a checkable claim instead of an opinion.

---

## Layout

```
src/
  core/       rng, tween, pool, events, math       — no Three, no DOM
  game/       combat, board, cards, content,       — the pure simulation
              run-controller, types
  render/     stage (post chain), battlefield,      — Three; reads state, never owns it
              sprites
  art/        noise, textures                      — procedural material bakers
  design/     tokens.ts                            — every colour, size, timing
  ui/         card, hud, card-harness              — canvas-painted, composited in 3D
  main.ts     boot + window.__td capture harness
tools/        every harness in the repo (see above)
deploy/       upload-assets.sh + the bucket CORS rule
assets/       raw/ and generated/ — LOCAL ONLY, not in git (see Assets)
review/       the blind-sheet keys (the PNGs are local only too)
reference/    real Slay the Spire 2 frames — the yardstick, local only
pipeline/     the measured colour law
docs/         PLAN.md
deploy/       oss-cors.xml, upload-assets.sh
.agents/      workflow skills + run logs
.tmp/, .view/, shots/   working captures — none of it in git
```

## Assets

**The art is not in this repository.** `assets/generated/` (26 matted sprites,
37 MB) lives in OSS, and `src/render/sprites.ts` reads it from there:

```
https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/spirehold/assets/generated/<key>.png
```

```bash
bash deploy/upload-assets.sh          # re-push after running the art pipeline
```

That script also (re)applies the bucket CORS rule — the game is served from a
different origin than the bucket, and without CORS the browser refuses the
texture before a byte arrives. A missing sprite is not fatal: it logs and falls
back to a procedural tower.

Override the location without touching code:

```bash
VITE_ASSET_BASE=https://my-mirror.example/spirehold/ npm run dev
```

What stays local and is gitignored, on purpose:

| Path | Why |
| --- | --- |
| `assets/generated/`, `assets/raw/` | 37 MB + 34 MB of painted art — in OSS, reproducible from the pipeline |
| `reference/sts2-*.jpg` | screenshots of a commercial game; needed for the blind sheets, not ours to publish |
| `.tmp/`, `.view/`, `shots/`, `review/**/*.png` | process evidence, reproducible from `tools/` |
| `review/sheets/*.key.json` | **kept in git** — tiny, and it is the only record of which side of a blind sheet was ours |

### The seams

These already exist. Build on them, not around them.

- **`combat.bus`** — the typed sim → presentation channel. Everything visual
  subscribes to it. It is a real typed `Emitter`, not an event name string.
- **`Pool<T>`** in `core/pool.ts` — written for projectiles, particles, damage
  numbers. Not wired to anything yet.
- **`Battlefield` pads** carry `userData.cell = {c, r}`, and `worldToCell()`
  exists. Picking is pre-staged.
- **`RunController`** — the one place lives fall, bounties are collected, and
  towers are placed/sold/upgraded. `Battlefield.placeTower` delegates to it, so
  gold has exactly one authority.
- **`M`, `L`, `T`, `ELEV`, `BAR` in `design/tokens.ts`** — every timing and
  measurement for cards, the HUD and the world, already decided.

### Rules

- No colour, font size or timing is hardcoded outside `design/tokens.ts`.
- `npm run build` must be clean before a milestone is called done.
- Every milestone ships with a screenshot, not a description.
- The sim (`src/game/`) imports no Three and touches no DOM. If it needs to know
  something visual, the answer is a token or an event, never a `document`.

---

## Agent workflows

`.agents/` holds two project-local workflows, generated by `workflow-skill`:

- **`spire-fix`** — read-only multi-track audit; parallel reviewers, no write
  calls, no worktree rented.
- **`spire-contest`** — the blind A/B contest above, run as a workflow instead of
  by hand.

Run them through the user-level `workflow` skill
(`run.js run spire-fix --arg …`); run state and dashboards land in
`.agents/workflows/<name>/runs/<timestamp>/`.

> **Repo hygiene note.** `state.json` in a run directory carries a
> `runner.heartbeatAt` that a live run rewrites every ~20s, and `*.events.ndjson`
> grows while the run is going. While a workflow is active, `git status` in this
> repo will never be clean. If that noise starts costing you, untrack the run
> logs:
> ```bash
> printf '\n# workflow run logs: state churns on every heartbeat\n.agents/workflows/*/runs/\n' >> .gitignore
> git rm -r --cached -q .agents/workflows
> git commit -m "stop tracking workflow run logs"
> ```
> The skills in `.agents/skills/` stay tracked.

---

## Where this repo lives

`spirehold` is **one game out of three**. Each game is its own independent local
Git repository with its own history, its own remote (or none), and its own
working habits — and all of them are published into **one private GitHub
repository** so they can be browsed and cloned together.

That combination is standard, and the tool for it is **`git subtree`**: a real
subdirectory in the parent repository that carries the child's content, while
the child stays a completely ordinary repository you never have to think about.

```
C:/code/projects/          ← the independent repos. You work here, every day.
  spirehold/                Slirehold            (own .git, no remote)  ← you are here
  zombie-attack/            Zombie Attack        (own .git, no remote)
  tank-rally/               Tank Rally           (own .git, no remote)

C:/code/projects/game-lab/ ← the super repo. ONE private GitHub remote.
  .git/
  README.md                  the index of all games
  games/
    spirehold/               mirror, synced by subtree
    zombie-attack/
    tank-rally/
```

### Daily commands

Work always happens in the game's own directory. The copy under
`games/` is a mirror that only ever moves in one direction.

```bash
# ---- 1. work in the game repo, as if the super repo did not exist ----
cd C:/code/projects/spirehold
git add -A && git commit -m "…"

# ---- 2. sync into the super repo ----
cd C:/code/projects/game-lab
git subtree pull --prefix games/spirehold C:/code/projects/spirehold master --squash
git push origin master
```

One command per game, then one push. That is the whole cost.

### First-time setup

Already done for these three. For reference:

```bash
# 1. create the super repo
mkdir C:/code/projects/game-lab && cd C:/code/projects/game-lab
git init -b master
printf '# game-lab\n\nIndex of every game in here.\n' > README.md
git add -A && git commit -m "game-lab: init"
gh repo create jibuji/game-lab --private
git remote add origin git@github.com:jibuji/game-lab.git
git push -u origin master

# 2. adopt each existing game repo as a subtree
git subtree add --prefix games/spirehold    ../spirehold    master --squash
git subtree add --prefix games/zombie-attack ../zombie-attack master --squash
git subtree add --prefix games/tank-rally   ../tank-rally   master --squash
git push origin master
```

The child repos need **no remote at all** — `git subtree` pulls from a local
path. Their `.gitignore` comes along as a plain file and keeps working inside the
mirror, so `node_modules` and the 37 MB of art never cross over (both are
untracked in the child, and subtree only ever moves git-tracked files).

### Rules that keep this from rotting

1. **Commit in the game repo, never in the mirror.** `cd game-lab/games/spirehold`
   and `git commit` will commit to the *super* repo — the mirror has no `.git`
   of its own. Work in `C:/code/projects/<game>`.
2. **Always `--squash` on both ends.** `subtree add --squash` then
   `subtree pull … --squash`. Mixing them fails with
   `fatal: refusing to merge unrelated histories`.
3. **Never `git subtree push`.** It pushes the *child's* commits at the
   super repo's branch and will clobber `origin/master`. Sync is
   `subtree pull` into the super repo, then a normal `git push`.
4. **Ignore the merge commits** in the super repo's log — `Squashed
   'games/…' content from commit abc..def` is the sync marker, not content.

### The alternatives, and why not

| Option | Verdict |
| --- | --- |
| **`git subtree`** | chosen. Mirror is real files; child untouched; no clone-time commands; GitHub renders it natively. |
| `git submodule` | the child keeps its own remote and everyone must run `git submodule update --init --recursive` after every clone. Bad fit for local-only children. |
| one repo, no children | simplest, but you lose per-game history and per-game `git` freedom — which is the thing you asked to keep. |
| symlinks | not tracked by git; the mirror breaks on every other machine. |

### Adding a game later

```bash
# work in the new game's own repo, as always
cd C:/code/projects/<new-game> && git init && git commit -am "first"

cd C:/code/projects/game-lab
git subtree add --prefix games/<new-game> C:/code/projects/<new-game> master --squash
git push origin master
```

Then add a row to `C:/code/projects/game-lab/README.md` — that file is the only
thing anyone sees first.
