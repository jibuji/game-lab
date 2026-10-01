# Common brief — every agent working on Tank Rally

You are one of several agents working on **Tank Rally**, a 2.5D third-person tank racing game that must
reach the quality bar of *Tank Racer* (1991). This file is shared: read it whole before you touch
anything. Your own task is in your prompt, on top of this.

## Where things are

- Repo: `C:\code\projects\tank-rally-local`, branch **`local`**. Commit here, never switch branches.
- The game: `world.config.yaml`, `places/main/`, `scripts/`, `templates/`, `ui/`, `sim.js`.
  The engine: `runtime/`. Do not confuse them — see `AGENTS.md`.
- `design.md` is the game's one page. Read it before changing a decision that several systems read,
  and update it when you move one.

## Running it

A dev server is **already running** on `http://localhost:5173/`. Do not start another one; do not kill
that one. It serves the working tree live, so your edits show up on the next page load.

```
npm test                       # pure logic suite — must stay green
node tools/check-imports.mjs   # every import and tree path resolves (assets/* warnings are expected)
npm run build                  # the static bundle still builds
```

## Measuring is a trap in this project. Read this before you quote a number.

**The dev server can serve a build from before your edit.** A data file (`bots.yml`, `tank.yml`, any
`config.yaml`) replaced on disk does not always invalidate vite's transform cache, so `localhost:5173` can
keep running the *previous* file — and a measurement taken right after an edit then measures an edit you
did not make. This caught a builder whose change appeared to have worked: its telemetry came back with the
wrong column count and a tuning value was bimodal at exactly the old number.

**So stamp the running config out of the live module and print it in your log**, and assert something you
changed is actually loaded. That check is the only reason it was caught. If a result looks like it ignored
your edit, say so rather than reporting it as a result.

**Do not quote a frame rate.** Headless Chrome pins `requestAnimationFrame` to a fixed cadence, so
`--probe`'s `fps` measures nothing. Use `tools/play.mjs --gpu` and quote `msPerFrame` — and remember a
whole-frame probe is dominated by whatever scenery happens to be in view rather than by your change: two
consecutive probes with *identical* draw calls and triangle counts have differed 2x. The numbers that
reproduce are geometry counts and behavioural measurements, not frame times. Claiming a frame-rate win you
cannot reproduce is worse than claiming nothing.

**Units.** `ctx.now()` is **milliseconds**. A harness that reads it as seconds silently disables every
rate-limited system in a behaviour — sense loops, rubber bands, state rows, cooldowns — and produces a
confident wrong answer. This has happened twice on this project, both times leading to a conclusion that
had to be publicly retracted. Check your units before concluding anything is broken.

**Long runs die.** Vite reloads the page when any agent saves, which restarts the race and throws away a
three-minute measurement. `tools/play.mjs` now waits for the game to come back and re-runs the session,
printing that it did; `--no-retry` opts out. Prefer that over quoting a partial run.

## Playing and photographing it — this is how you prove anything

`tools/play.mjs` launches a **throwaway headless Chrome with its own temporary profile**. It never
touches the developer's own browser. You must use it for every claim you make.

```powershell
# boot, wait for the countdown, one frame + the race state as JSON
node tools/play.mjs --dir .shots/my-piece --shot boot --probe

# actually drive: hold throttle, steer into the first corner, photograph while moving
node tools/play.mjs --dir .shots/my-piece --wait 5000 --hold w:6000 --shot driving --probe

# a whole recorded session, including clicks to aim the cannon
node tools/play.mjs --script session.json --dir .shots/my-piece
```

`screenshot <name>` writes `.shots/<dir>/<name>.png`. **`--probe` prints the refereer's race table,
every tank's position/speed, camera pose, draw calls and triangle count.** Read the PNG with the image
tool — a frame you did not look at proves nothing.

`session.json` is an array of steps:
`{"do":"hold","key":"w","ms":2500}`, `{"do":"tap","key":"h"}`, `{"do":"wait","ms":1000}`,
`{"do":"shot","name":"corner"}`, `{"do":"probe"}`, `{"do":"click","x":900,"y":300}`.

Controls: `W/S` throttle/brake · `A/D` steer · `Shift` turbo · click to fire at the cursor ·
`E` item · `R` reset · `H` how-to-play card.

## Parallel work

Several agents are editing this repository at the same time. You own a named set of files.

- **Touch only your files.** Another agent's files are not yours to edit, even if they look wrong.
- If you see a change in a file you do not own, another agent made it. Ignore it and carry on.
- If you genuinely need a change in someone else's file, write what you need into your own report
  rather than editing it yourself.
- `git add -A` is **wrong**: it would commit other agents' in-flight work. Stage only your own paths:
  `git add <your files>`, then commit with `git commit -m "<what changed for the player>"`.
- Commit subjects are one plain sentence about what changed for the player, never a file name.
- Do not `git checkout`, `git reset`, `git stash`, `git rebase` or otherwise rewrite shared history.

## The bar

*Tank Racer* (1991) is the reference: chunky toy tanks, a low third-person chase camera, a 20 m country
circuit, three laps, six tanks on a grid, a 3-2-1 start, a cannon that only ever slows a rival down,
item boxes, a shortcut, and **first across the line wins — nobody is destroyed**. Tight, loud, readable,
60 fps.

Rules that are not negotiable:

- **First across the line wins.** Combat is interference: stalls, spins, shoves, smoke. Never a
  kill-death that ends someone's race.
- **Nobody dies and nobody is eliminated.** Every racer finishes; there is a results screen and the
  next race starts by itself.
- **Everything runs on this machine.** No network calls, no CDN, no accounts, no telemetry.
  There are no media files in `assets/` — if you need a sound, synthesise it in the audio engine; if
  you need a texture, make it procedurally or draw flat colour honestly. Never reference a remote URL.
- **The tree stays text-first.** No binary assets committed.

## Finishing your piece

1. `npm test` green, `node tools/check-imports.mjs` clean, `npm run build` succeeds.
2. You have **driven** the game with `tools/play.mjs` and **looked at** your own screenshots, and you
   can say from the evidence what changed for the player.
3. Your report states: the files you changed, what a player can now do that they could not before,
   the screenshots that prove it, and the one thing you know is still wrong.

Be honest about what is unfinished. An overclaimed piece costs the project more time than an admitted
gap.