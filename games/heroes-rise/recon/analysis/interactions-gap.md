# Interaction gap analysis: original vs port (document diff only)

Source documents:
- `interactions-original.md` (evidence `b:` / `h:` = original bundle)
- `interactions-port.md` (evidence = port file:line)

Method: match by slug first, then by trigger + surface semantics. No source code was re-checked.
Note on counts: the task brief said 134 original rows / 6 strip rows. The file actually holds
155 table rows, of which 5 are section 22 strip rows (out of scope by project ruling, ignored
here) -> 150 in-scope rows.

## 1. Summary counts

| metric | count |
|---|---|
| original in-scope rows (155 total - 5 strip) | 150 |
| matched with full parity (incl. 3 semantic matches: `hash-demo` via `param-skipmenu`, `tab-hidden-autopause` via `auto-pause-on-tab-away`, `status-gold-shop` via `shop-open` trigger) | 134 |
| matched by slug but flagged divergence/partial in port inventory | 9 |
| port-missing (7 original rows; port shows 4 of them as 2 combined "NOT implemented" rows) | 7 |
| port rows total (incl. 4 not-implemented + 2 missing-API rows) | 183 |
| port-extra slugs (absent from original inventory) | 41 |
| reverse gaps (original section 23 "verified absent" items that exist in port) | 0 |
| severity: BLOCKER / MAJOR / MINOR / INFO | 0 / 7 / 8 / 1 |

Reverse-gap check: port section 21 confirms every section 23 class (ping, wheel/camera hotkeys,
manual level-up, mute, in-match speed button, chat, surrender, tap-to-move, middle button,
player `stop`) is still absent. No port row contradicts them.

## 2. Gap table (original -> port)

Status 2026-11-17: all 7 MAJOR rows below are CLOSED by branch hr-interaction-parity —
error dialog 1ebd96c, context-loss 4c348df, init-fail + unsupported + api-phase 6f12efd,
resize-rebuild + tab-visible-clock baf00f8 — each gated by a CDP probe
(tools/{error-dialog,context-loss,boot-fail,resize}-probe.mjs). api-errors wired too
(cap-50 log aliased to `__port.errors`); api-session setPause now exposed. Rows kept for
history; still open: minimap-guide-dot, death-overlay close, topbar-tooltips, api-params, api-perf.

Full gaps (no working port row):

| original slug | surface | what the original does | port status | severity | port pointer |
|---|---|---|---|---|---|
| error-resume | runtime error dialog | click 继续/回到游戏: close dialog, clear error pause | CLOSED 2026-11-17 (1ebd96c): dialog + error pause + probe | ~~MAJOR~~ CLOSED | interactions-port.md:21; src/main.ts:472-476 |
| error-restart | runtime error dialog / init-fail | click 重新开始: dispose + re-enter title | CLOSED 2026-11-17 (1ebd96c): 重新开始 → p() | ~~MAJOR~~ CLOSED | interactions-port.md:21; src/main.ts:603-625 |
| contextlost-recover | WebGL context-loss dialog | click 恢复画面: rebuild renderer from saved state | CLOSED 2026-11-17 (4c348df): PI rebuild via viewRef cell + probe | ~~MAJOR~~ CLOSED | interactions-port.md:22; src/view/engine.ts:318 |
| contextlost-quit | same dialog | click 退出到主菜单 -> title | CLOSED 2026-11-17 (4c348df): 返回主菜单 → quit | ~~MAJOR~~ CLOSED | interactions-port.md:22; src/view/engine.ts:318 |
| initfail-reload | init-fail page | click 重新加载 -> `location.reload()` | CLOSED 2026-11-17 (6f12efd): boot try + page + probe | ~~MAJOR~~ CLOSED | interactions-port.md:19; src/main.ts:475-476 |
| webgl-unsupported-recheck | unsupported page | click 重新检测: re-run WebGL2 probe, mount title on pass | CLOSED 2026-11-17 (6f12efd): Rq gate + page + recheck + probe | ~~MAJOR~~ CLOSED | interactions-port.md:20; src/view/engine.ts |
| tab-visible-clock | browser tab | return to visible tab resets loop clock | CLOSED 2026-11-17 (baf00f8): visibilitychange → resetClock, dt==0 asserted | ~~MINOR~~ CLOSED | interactions-port.md:251; app/loop.ts:157-162 |

Partial divergences (slug matched, behavior differs):

| original slug | surface | original behavior | port status | severity | port pointer |
|---|---|---|---|---|---|
| resize-rebuild | window | resize/orientationchange sets renderer resize flag; minimap redraws | CLOSED 2026-11-17 (baf00f8): dirty flag + ResizeObserver/window/orientationchange, consumed at frame start | ~~MAJOR~~ CLOSED | interactions-port.md:252; src/view/engine.ts:406-423, 686 |
| minimap-guide-dot | minimap | coach draws pulsing guide marker + dashed line | `setGuide` is a stubbed no-op | MINOR | interactions-port.md:167; src/view/minimap.ts:711-713 |
| death-overlay (sub-effect) | system | game-over closes shop + scoreboard | not mentioned in port inventory | MINOR | interactions-port.md:215; src/ui/hudA.ts:288-345 |
| topbar-tooltips | topbar chips | native `title` tooltips on tower counts / wave / KDA / gold | only KDA + gold chips have titles | MINOR | interactions-port.md:96; src/ui/hudC.ts:1618-1625 |
| api-phase | API | phase includes `"unsupported"` | CLOSED 2026-11-17 (6f12efd): Phase type includes "unsupported" | ~~MINOR~~ CLOSED | interactions-port.md:283; src/main.ts:558-561 |
| api-params | API | `__moba.params` exposes parsed URL params | MISSING | MINOR (test-rig impact) | interactions-port.md:300 |
| api-perf | API | `__moba.perf` fps / snapshot / reset sampler | MISSING; port has `stats` instead | MINOR (test-rig impact) | interactions-port.md:301 |
| api-errors | API | error log array, cap 50, noise filtered | CLOSED 2026-11-17 (1ebd96c): reportRuntimeError pushes, `/ResizeObserver loop/i` filtered, `__port.errors` aliased live | ~~MINOR~~ CLOSED | interactions-port.md:298; src/main.ts:602 |
| api-session | API | session has `setPause(src, bool)` | CLOSED 2026-11-17 (1ebd96c): Session.setPause(key, bool) exposed | ~~INFO~~ CLOSED | interactions-port.md:290; src/main.ts:580-582 |

## 3. Stubs / no-ops / missing API flagged by the port inventory itself

1. `initfail-reload` - NOT implemented (src/main.ts:475-476).
2. `webgl-unsupported-recheck` - NOT implemented (src/view/engine.ts, no probe UI).
3. `error-resume / error-restart` - NOT implemented (src/main.ts:472-476).
4. `contextlost-recover / contextlost-quit` - NOT implemented (src/view/engine.ts:318).
5. `minimap-guide-dot` - `setGuide` stubbed no-op (src/view/minimap.ts:711-713).
6. `minimap-frustum-rect` - dead code, `v.on` never set true (src/view/minimap.ts:131, 627, 708).
7. `api-errors` - `__port.errors` never populated (src/main.ts:602).
8. `api-params` - `__moba.params` equivalent not exposed.
9. `api-perf` - `__moba.perf` sampler not exposed (only `stats`).
10. `api-phase` - no `"unsupported"` value.
11. `resize-rebuild` - match renderer never listens for window resize (src/view/engine.ts:406-423, 686).
12. `boot-shell-progress` - vestigial: CSS exists, no element created by src (index.html:13-24).
13. `tab-visible-clock` - no explicit port row (verify `loop-gap-reset` covers it).

## 4. Port-extra rows (41 slugs not in the original inventory)

Justified additions:
- `back-hub-link` - game-lab hub link to https://tot.hk/ (host-page addition, intended).
- `locale-chip` - zh/EN toggle, required by the site-wide bilingual rule.
- Debug/test-rig params: `param-script`, `param-headless`, `param-topview`,
  `param-only / param-nohud`, `param-minidebug`, `gpuTimings` (also honored by original).
- Test API additions: `api-ready` (orig `__mobaBooted` parity), `api-view`,
  `api-updateSettings`, `api-stats`, `api-portrait / api-portraitStats`.

Re-splits of one original row into finer rows (parity, no new behavior):
`escape-open-pause`, `topbar-pause-btn`, `select-enter-key`, `select-back-escape`,
`auto-pause-on-tab-away`, `loading-tips-rotate`, `field-pinch-blocked`, `key-enter-buy`,
`minimap-drag-peek`, `minimap-peek-release`, `minimap-coords`, `minimap-resize`,
`shop-esc-close`, `buy-validation`, `death-blocks-input`, `coach-restart-guide`,
`coach-auto-off-first-match`, `result-enter`, `result-escape`, `settings-persist`.

New behavior, benign but needs a one-line justification in the inventory:
- `select-hero-swipe` - touch swipe to change hero (new affordance, untested).
- `audio-visibility-mute` - audio suspends on tab hide (new; original not documented).
- `loop-gap-reset` / `boot-ready-flag` - almost certainly parity with original internals,
  the original inventory just has no row for them.

Should be deleted or implemented:
- `boot-shell-progress` - vestigial.
- `minimap-frustum-rect` - dead code.

## 5. Recommended fix order (top 10)

Status 2026-11-17: items 1-5 and 7-8 are DONE (branch hr-interaction-parity; see §2 banner).
Remaining: 6 (setGuide implement-or-drop), 9 (`__port.params`), 10 (perf sampler ruling +
game-over close + tower/wave tooltips).

1. Runtime error dialog: 继续 + 重新开始 (reuses `__port.restart()`) - src/main.ts:472-476.
2. WebGL context-loss dialog: 恢复画面 + 退出到主菜单 - src/view/engine.ts:318.
3. Init-fail page with 重新加载 button - src/main.ts:475-476.
4. WebGL-unsupported page with 重新检测 button (restores `phase === "unsupported"`) - src/view/engine.ts.
5. Window-resize listener for the match renderer (resize flag + min viewport) - src/view/engine.ts:406-423.
6. Implement or formally drop `setGuide` on the minimap - src/view/minimap.ts:711-713.
7. Wire `__port.errors` (push + cap 50 + ResizeObserver noise filter) - src/main.ts:602.
8. Verify tab-visible path resets the loop clock; add a `tab-visible-clock` row either way.
9. Expose `__port.params` (parsed URL params) - src/main.ts:557-605.
10. Expose a perf sampler (or document `stats` as the replacement), plus the two MINOR
    display fixes: game-over closes shop/scoreboard, `title` tooltips on tower/wave chips.

Coverage reminder (from port section 22, not part of this diff): 132 of 183 port rows have no
test coverage; the minimap pointer surface and touch skill buttons are the riskiest.
