# Tank Rally: invariants

Design facts that must not change. Read this before a review or a bug fix: if a
change breaks one of these, the change is wrong, not the invariant. Removing or
changing an item is a design decision that belongs in `design.md`, never a side
effect of a bug fix. Tuning numbers and decision history live in `design.md`;
the tree format, the `ctx` API reference and the directory map live in
`AGENTS.md`.

1. **First across the line wins; nothing is destroyed.** Cannons and items only
   slow a rival down (stall, spin, push). No object in the race can be
   destroyed. The rescue is the only penalty in the game, and it must stay
   finite and legible.

2. **The race skeleton.** Six tanks, three laps, everyone finishes (current
   values; the structure is the invariant). A results screen follows the flag;
   the next race starts by itself 15 s later, and the panel's "again" starts it
   at once.

3. **Two driving models, by design.** The human tank is a physics body: belt
   contacts, side grip, suspension, drift. Bot tanks are kinematic:
   `scripts/bot-drive.js` moves them along the racing line — there is no physics
   under a bot. The split is a measured decision (2026-09-29): physics-driving
   bots logged 11–33 rescues a race and led at 8.6 m/s. Do not merge the two
   models as a cleanup. The `bot*` fields in `tank.yml` (`botAssist`, `hits`,
   `glance`, `unstick`) act on the human path only; no bot code reads them.
   Giving bots a new driver is a design decision for `design.md`, not a bug fix.

4. **Combat is paid in metres.** A hit's value is the distance the target loses
   (about one place in a close pack), never whether an effect played. A hit that
   changes nothing is not a hit.

5. **Engine/game boundary.** `runtime/` is the engine. The game data is
   `world.config.yaml`, `places/`, `templates/`, `scripts/`, `ui/` and the root
   `sim.js`. Game code never imports from `node_modules` directly — only through
   `builtin/*` or the three.js re-exports.

6. **The `ctx` contract.** There are no ambient globals. `ctx.now()` is the only
   clock, `ctx.random()` the only randomness, `ctx.after()` the one-shot timer.
   Durable per-player data is `player.state.*`; place-shared data is
   `ctx.place.state.*`; room-life data is `ctx.session.*`. Every script in the
   tree is written against this contract; changing it rewrites them all.

7. **Media is absent on purpose.** The repository is text-first; no binary asset
   is committed. A missing media file is a supported state — a sound is skipped,
   a texture falls back to flat colour — never an error. Do not turn a silent
   fallback into a thrown one. `runtime/loader/asset.js` is the only place that
   turns a tree path into a URL.

8. **One copy of three.js.** The hub build serves one vendored three through an
   importmap (`HUB_EXTERNALS=1` externalizes `three`, `three/tsl`). The one
   build is the WebGPU one: the game renders through `WebGPURenderer`
   (issue #10 slice 1, 2026-11-06), and "three" and "three/tsl" map to the
   same file. Bundling three into the game bundle plants a second
   instance — the "Multiple instances of three.js" bug, fixed in PR #11
   (761 KB → 127 KB). Also: `three.webgpu.js` has no classic `WebGLRenderer`;
   it is not a superset.

9. **Gates before commit.** `npm test` (track math, referee, HUD, YAML) and
   `npm run i18n` (en/zh completeness, storage key `gl.locale`) must pass. UI
   copy lives only in the `scripts/i18n/` dictionaries.

10. **Wall-like scenery is solid, by whitelist.** `runtime/builtins/colliders.js`
    stamps a tri-soup collider on exactly five gen scripts (fence, hedge,
    barrier, gantry, shortcut-gate) and on box/sphere/cylinder primitives
    authored `physics: static`. Every other object stays pass-through, collider
    export or not (issue #31 A2, PR #37). Tank-vs-tank contact — shove, and the
    moving-body ray answers — is unchanged by this.
