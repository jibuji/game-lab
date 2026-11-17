# Port game interaction inventory (Heroes Rise / 英雄崛起)

Scope: every player-triggered interaction the **port** implements that changes observable state, in the same spirit/slug scheme as `interactions-original.md` (original = sanwan.ai 星陨战纪, evidence prefix `b:` there).
Evidence prefix here: file paths relative to `games/heroes-rise/`. Line numbers verified by reading source (key rows spot-checked against the files).
Test coverage column uses these tools (all under `tools/`): `capture-view --menu|--hud|--audio` (named gate), `view-parity --mode title|select|battle|shop|touch|death|result` (visual capture, no assertion), `i18n-smoke`, `portrait-probe`, `boot-bench`, `fps-probe`, `parity-diff` (sim trajectory only), `error-dialog-probe`, `context-loss-probe`, `boot-fail-probe`, `resize-probe`, `minimap-input`, `cdp-probe` (generic click/key harness, not a suite).
`none` = no tool drives or asserts this interaction. `LOW` = low confidence.

Legend for coverage shorthand: `CV-menu (a)` = capture-view --menu gate (a); `CV-hud (b)` = capture-view --hud gate (b); `CV-audio (b1)` = capture-view --audio gate b1; `VP` = view-parity (screenshot evidence only).

---

## 1. Boot shell / global error surfaces

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| back-hub-link | index.html fixed top-left | click 返回 game-lab | navigates to `https://tot.hk/` | index.html:21 | none | host-page addition, not in original |
| boot-ready-flag | window | (programmatic) boot completes | `window.__portReady = true` (orig `__mobaBooted`) | src/main.ts:703 | boot-bench (booted) | watchdog marker only |
| boot-shell-progress | boot shell | none (display) | staged progress bar/logo — `.sf-boot` styles exist in index.html but no element is created by src (vestigial, LOW) | index.html:13-24 | none | display-only |
| initfail-reload | boot page | init throw (theme/settings/audio) | 启动失败 page with detail + 重新载入 → `location.reload()`; settings/audio created inside boot()'s try | src/main.ts showInitFailPage + boot (Xq 77636) | boot-fail-probe A1-A3 | implemented 2026-11-17 (hr-interaction-parity 6f12efd) |
| webgl-unsupported-recheck | boot page | Rq WebGL2 probe fail at boot | phase "unsupported" + 无法启动{英雄崛起} page with 3-item list + 重新检测 re-runs F (fresh-boot path, same document) | src/main.ts Rq/F/showUnsupportedPage (F 77801) | boot-fail-probe B1-B2 | implemented 2026-11-17 (hr-interaction-parity 6f12efd) |
| error-resume / error-restart | runtime error dialog | window error/unhandledrejection, loop crash (fatal) | pause key "error" + 出了点状况 dialog; 重新开始 → restart p(); 继续游戏 only when not fatal and loop running; error while open appends detail; log cap 50 in `__port.errors` | src/main.ts reportRuntimeError (b:77617-77631) | error-dialog-probe 19 gates | implemented 2026-11-17 (hr-interaction-parity 1ebd96c) |
| contextlost-recover / contextlost-quit | WebGL context-loss dialog | `webglcontextlost` on stage (capture) | pause key "context" + 画面已中断 dialog; 恢复画面 → dispose + PI rebuild from live sim (viewRef cell reroute) + tint/shake re-assert; 返回主菜单 → quit; `webglcontextrestored` closes + resize dirty + clears pause | src/main.ts rebuildView + stage listeners (Xq 77272-77294) | context-loss-probe 16 gates | implemented 2026-11-17 (hr-interaction-parity 4c348df) |

## 2. Title screen (`BH`, src/ui/generated/menuTitle.ts)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| title-start | title | click 开始对战 | host swaps title → hero select; confirm sound | menuTitle.ts:137-144 | CV-menu (a)+(c), portrait-probe, VP --mode select | |
| title-enter | title | Enter or Space keydown (no repeat, no dialog, no focus-visible button) | same as title-start | menuTitle.ts:170-172 | none | guard `Sf()`/`Xx()` (uiKit.ts:879-900) |
| title-tutorial-toggle | title | click 新手引导 checkbox (role=checkbox) | `updateSettings({tutorial})` → localStorage `starfall.settings.v1`; `aria-checked` flips | menuTitle.ts:145-150 | none | |
| title-howto | title | click 操作说明 | how-to dialog `zH` opens | menuTitle.ts:151-155 | none | |
| title-settings | title | click 设置 | settings dialog `ny` (menu mode) opens | menuTitle.ts:156-167 | i18n-smoke (run B opens Settings, en locale) | i18n-smoke opens it only to test the locale chip |

## 3. 操作说明 dialog (src/ui/generated/menuHowto.ts)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| howto-tab-switch | how-to dialog | click tabs 键盘鼠标 / 触控 / 怎么赢 | pane swaps; default tab = touch on coarse pointer | menuHowto.ts:190-211 | none | no arrow-key tab nav |
| howto-close | how-to dialog | Escape / header ✕ / scrim pointerdown | dialog closes, focus restored | menuHowto.ts:212-216; uiKit.ts:926-939, 908-909 | none | shared `X8` dialog |

## 4. Hero select + difficulty (src/ui/generated/menuSelect.ts)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| select-hero-pick | hero select | click roster card | hero selected (`is-active`), 3D preview swaps, detail re-renders, persisted to `starfall.lastChoice.v1` | menuSelect.ts:313-318, 366-377; menuTitle.ts:181, 201-206 | none | CV-menu (b) only asserts the default active card exists |
| select-nav-prev | hero select | click ‹ chevron | cycles roster backward (wrap) | menuSelect.ts:321-325, 361-364 | none | |
| select-nav-next | hero select | click › chevron | cycles roster forward | menuSelect.ts:326-331 | none | |
| select-arrow-keys | hero select | ArrowLeft/Up, ArrowRight/Down | prev/next hero + select sound | menuSelect.ts:476-485 | none | blocked while dialog open/confirmed/INPUT focused |
| select-hero-swipe | hero select stage | touch/pen pointerdown→up, dx > 48 px | next/prev hero | menuSelect.ts:515-523 | none | mouse ignored |
| select-difficulty | hero select | click 对手难度 segmented (简单/普通/困难) | difficulty set + desc swap + persisted | menuSelect.ts:333-347; icons.ts:1233-1247 | none | |
| select-skill-tab | hero select detail | click 被动/一技能/二技能/大招 | description panel swaps; preview plays cast anim + sound | menuSelect.ts:438-447, 386-390 | none | |
| select-start | hero select | click 开始对战 (`.sf-select__go`) | onConfirm → fade → loading; choice persisted; button disables | menuSelect.ts:348-355, 379-384 | CV-menu (c) | |
| select-enter-key | hero select | Enter keydown | starts match (same as select-start) | menuSelect.ts:486-489 | none | suppresses native card activation — MEDIUM on intent |
| select-back | hero select | click 返回标题 icon | returns to title + back sound | menuSelect.ts:295-300 | none | |
| select-back-escape | hero select | Escape keydown | returns to title | menuSelect.ts:490-492 | none | |
| select-settings | hero select | click 设置 icon | settings dialog (menu mode) opens | menuSelect.ts:301-309 | none | |
| select-summ-tip | hero select detail | hover/tap flash/heal/recall icon | summoner tooltip (name/cd/brief/desc) | menuSelect.ts:449-456; uiKit.ts:993-1036 | none | touch = tap toggle, 4.2 s auto-hide |
| select-build-tip | hero select detail | hover/tap recommended item slot | item tooltip | menuSelect.ts:461-468 | none | |

## 5. Settings dialog / in-match pause (`wH`+`ny`, hudData.ts + hudC.ts `openSettings`)

Shared dialog: menu settings and in-match pause (title 游戏暂停). Opening pauses sim + locks input (`.is-locked`).

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| escape-open-pause | match | Escape (no aim/shop/pinned scoreboard) | `openSettings()` → sim paused, input locked | hudA.ts:1425-1429; hudC.ts:1759-1780 | CV-hud (g) Esc open + pause-time assert | |
| topbar-pause-btn | top-right | click 暂停/设置 icon | same as escape-open-pause | hudC.ts:1633-1638 | none | button never clicked in tests |
| settings-close | dialog | Escape / ✕ / scrim pointerdown | dialog closes → `paused=false`, input unlocked, sim resumes | hudData.ts:332-340; uiKit.ts:926-939; hudC.ts:1777-1779 | CV-hud (g) Esc close + resume-time assert | |
| settings-quality | settings > 画面 | click 低/中/高 | `updateSettings({quality})` → `engine.setQuality` live; persisted | hudData.ts:175-191; main.ts:434 | none | |
| settings-showfps | settings > 画面 | toggle 显示帧率 row (whole row) | `showFps` persisted; FPS chip updates 2 Hz | hudData.ts:199-213; hudA.ts:404-421 | none | |
| settings-camerashake | settings > 画面 | toggle 镜头震动 row | `cameraShake` persisted → `rig.shakeEnabled` | hudData.ts:199-213; main.ts:429-432 | none | |
| settings-autobuy | settings > 对战辅助 | toggle 自动出装 row | match mode: `{type:"autoBuy"}` command + persist; hint refreshes | hudData.ts:199-213; hudC.ts:1766-1770 | none | |
| settings-objectivehints | settings > 对战辅助 | toggle 当前目标提示 row | objective-hint pill gated next frame; persisted | hudData.ts:199-213; coachUi.ts:334, 358-359 | none | |
| settings-tutorial | settings > 对战辅助 | toggle 新手引导 row | coach starts/stops; persisted | hudData.ts:199-213; coachUi.ts:330-331 | none | |
| settings-tutorial-replay | settings (match only) | click 重看 | `coach.restartGuide()` from step 1 (or re-enables tutorial after 700 ms); label flips 1.6 s | hudData.ts:217, 228-240; hudC.ts:1774 | none | button only built when mode==="match" (LOW on menu mode) |
| settings-volume | settings > 声音 | drag 主音量/音效/音乐 sliders | live `setVolumes` + % label; commit sound (not music); persisted | hudData.ts:242-256; main.ts:161-167 | none | |
| settings-reset-defaults | settings footer | click 恢复默认 | resets all except quality + tutorial; form refreshes | hudData.ts:270-278 | none | |
| settings-resume | settings footer | click 继续游戏 (match) / 完成 (menu) | closes dialog, unpauses | hudData.ts:298-310; hudC.ts:1776-1779 | none | tests resume via Escape instead |
| settings-quit-2step | settings footer (match) | click 返回主菜单 → danger arm "再点一次确认退出" (3 s) → click again | `host.quit()` → outcome quit → title screen | hudData.ts:282-297; hudC.ts:1775; main.ts:669-673 | CV-menu (d) (double click verified) | |
| settings-persist | store | any settings change | JSON written to localStorage `starfall.settings.v1` immediately | hudData.ts:120, 133-135; settings.ts:30-52, 81-84 | none | reload persistence untested |
| locale-chip | settings footer `.sf-settings__foot` | click 中 / EN | `setLocale()` → localStorage `gl.locale`, `html.lang`/`data-locale`, full DOM retranslation, `aria-pressed` swap | src/i18n/index.js:53, 66-78, 137-157, 345-349; chip inject 366-406 | i18n-smoke (runs b/c: live toggle + persistence) | port addition (original is zh-only) |
| auto-pause-on-tab-away | document | tab hidden mid-match (autoPause on, not over) | settings/pause dialog opens automatically → sim paused | hudC.ts:1869-1872; hud.ts:33-39 | none | HIGH impact for headless tests |

## 6. Loading screen (src/ui/generated/menuLoading.ts)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| loading-tips-rotate | loading | none (timer 4.2 s) | control tips rotate; progress from `setProgress`; input locked (`is-locked`) | menuLoading.ts:79, 138-157 | CV-menu (c) observes loading mounts | display-only, no player action |

## 7. Match HUD topbar (hudC.ts)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| topbar-scoreboard-btn | top-right | click 战况 icon (Tab badge) | toggles PINNED scoreboard (pin closes shop first) | hudC.ts:1627-1632, 1757, 1754-1756 | none | Tab path is tested, button path is not |
| topbar-settings-btn | top-right | click 暂停/设置 icon (Esc badge) | opens pause dialog + pauses | hudC.ts:1633-1638 | none | |
| topbar-tooltips | topbar chips | hover KDA / gold chips | native `title` tooltips; display-only otherwise | hudC.ts:1618-1625 | none | |

## 8. Match field pointer input (`.sf-hud__field`, hudA.ts)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| field-rightclick-move | field (kbm) | right-click ground | `{type:"moveTo",pos}` + green ripple; starts drag pointer | hudA.ts:1322-1332 | none | |
| field-rightclick-enemy | field (kbm) | right-click enemy (pickUnit) | `{type:"attack",targetId}` + red ripple | hudA.ts:1314-1321 | none | |
| field-leftclick-enemy | field (kbm) | left-click enemy | `{type:"attack",targetId}` + red ripple | hudA.ts:1333-1339 | none | |
| field-leftclick-ground | field (kbm) | left-click ground/ally | NO command (assert zero change) | hudA.ts:1333-1339 (button-0 branch checks pickUnit) | none | |
| field-rightclick-drag | field (kbm) | hold right button + drag | repeated `moveTo` throttled 90 ms | hudA.ts:1344-1355, 973 | none | |
| field-rightclick-aimcancel | field | right-click while aiming | aim cancelled, no move issued | hudA.ts:1309-1313 | none | |
| field-contextmenu-blocked | field | right-click | `contextmenu` prevented | hudA.ts:1455 | none | |
| field-dblclick-blocked | field | double-click outside shop cards | `dblclick` prevented (shop `.sf-hud__card` allowed) | hudA.ts:1462-1463 | none | |
| field-touch-joystick | field (touch) | press lower-left zone (portrait x<0.56,y>0.45; landscape x<0.5,y>0.3), drag | joystick spawns at finger, emits `{type:"move",dir}` (14% dead zone, 80 ms/7° throttle), release stops | hudA.ts:1036-1095, 1303-1308, 1341-1343, 1357-1360 | none | VP --mode touch only screenshots first frame |
| field-touch-tap | field (touch) | tap outside joystick region | NO command (MEDIUM confidence) | hudA.ts:1303-1308 early-return | none | |
| field-mode-switch-pointer | HUD root | any pointerdown: mouse→`--kbm`, touch/pen→`--touch` (unless forced) | mode class swaps, layout reflows, `getInputMode()` changes | hudA.ts:1300-1301, 1021-1023; hudC.ts:1726-1733 | none | |
| field-touchmove-blocked | field | touch drag not on `.sf-scroll`/input | `touchmove` prevented (no page scroll) | hudA.ts:1455-1457 | none | |
| field-pinch-blocked | field | iOS pinch `gesturestart/change/end` | prevented | hudA.ts:1460-1461 | none | |
| field-selectstart-blocked | field | text-selection attempt | `selectstart` prevented | hudA.ts:1464 | none | |
| input-reset-blur | window/document | window blur or tab hidden | releases move keys/joystick/attack/aim, closes unpinned scoreboard | hudA.ts:1444-1455 | none | |
| input-reset-lock | match | `inputBlocked` rises (dead/paused/over) | aim cancelled, joystick zeroed, cast no-op | hudA.ts:1471-1474; hudC.ts:1707 | none | CV-hud (d) covers dead overlay visually only |

## 9. Keyboard bindings in match (hudA.ts keydown/keyup, :1386-1442)

Global guard: skipped if input disabled, dialog open (`Sf()`), focus in input, or Ctrl/Meta/Alt held (hudA.ts:1386-1388).

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| key-wasd-move | match | hold W/A/S/D or Arrows | `{type:"move",dir}` (normalized; 80 ms/7° throttle); release → zero dir | hudA.ts:1364-1380, 1036-1062 | CV-hud (e) WASD → hero moves in sim | |
| key-space-attack | match | Space or J press | immediate `{type:"attack"}`; hold repeats 150 ms | hudA.ts:1394-1398, 1122-1127, 1474 | none | |
| key-qer-aim | match | Q / E / R press | aim state; indicator tracks cursor; unlearned → toast 技能尚未学会 + error sound | hudA.ts:1399-1403, 1262-1273, 1251-1256 | CV-audio (b1) exercises Q press→release (audio asserts only) | |
| key-qer-release-cast | match | release Q/E/R | solve at cursor → `{type:"cast",slot,dir/pos/targetId}` | hudA.ts:1436-1439, 1107-1119 | CV-audio (b1) Q keypress → cast sound fires | sim cast side also covered by parity-diff scripts |
| key-f-flash | match | F press | `{type:"cast",slot:"flash",dir toward cursor}` | hudA.ts:1405-1412 | none | |
| key-g-heal | match | G press | `{type:"cast",slot:"heal"}` | hudA.ts:1413-1415 | none | |
| key-b-recall | match | B press | `{type:"cast",slot:"recall"}` → 5 s channel | hudA.ts:1416-1418 | none | CV-audio (a3) recalls via script fixture, not the B key |
| key-tab-scoreboard | match | hold Tab / release | open unpinned / close unless pinned | hudA.ts:1419-1421, 1440 | CV-hud (c) held-Tab rows=10 | |
| key-p-shop | match | P | toggles shop + click sound | hudA.ts:1422-1424 | CV-hud (b), VP --mode shop | |
| key-esc-chain | match | Escape | ① cancel aim ② close shop ③ unpin scoreboard ④ open settings | hudA.ts:1425-1429 | CV-hud (b→Esc closes shop, g→step ④); CV-menu (d) full match quit chain | steps ①②③ not individually asserted |
| key-mode-switch-kbm | match (touch) | press any of `S$` (WASD/arrows/Space/J/Q/E/R/F/G/B/P/Tab) | mode flips to kbm unless forced | hudA.ts:981, 1389 | none | Esc deliberately not in `S$` |
| key-enter-buy | shop open | Enter / NumpadEnter | buys selected buy-detail item (guards: enabled, not paused, no dialog/modifiers/repeat, `kind==="buy"`) | hudC.ts:1170-1173 | none | |

## 10. Skill / attack buttons & aiming (hudA.ts `st()` :1166-1231)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| skillbtn-mouse-tap | skill button (mouse) | press+release < 8 px drag | smart cast `{type:"cast",slot}` | hudA.ts:1183-1197, 1163-1164 | none | |
| skillbtn-mouse-drag-aim | skill button | drag ≥ 8 px (aimable skill) | aim mode, indicator follows, cancel ring shown; release casts solution | hudA.ts:1204-1216, 1143-1148, 1157-1162 | none | |
| skillbtn-aim-cancel | skill button | release inside 取消 ring (1.2×) | cast suppressed, aim cleared | hudA.ts:1133-1138, 1218, 1157-1161 | none | |
| skillbtn-aim-void | skill button | drag > 50 % button width on self-only skill | `void`: release does nothing | hudA.ts:1206-1210, 974 | none | |
| skillbtn-hover-tip | skill button (mouse) | pointerenter / leave | tooltip shows / `zi()` hides | hudA.ts:1227-1230, 704-711 | none | |
| skillbtn-touch-tap | skill button (touch) | tap release ≤ 400 ms | smart cast | hudA.ts:940, 1163-1164 | none | |
| skillbtn-touch-longpress | skill button (touch) | hold > 400 ms no move | info tooltip 4.2 s; release does NOT cast | hudA.ts:1177-1187 | none | |
| skillbtn-touch-drag | skill button (touch) | drag ≥ 12 px | aim mode, same cancel rules | hudA.ts:1204-1216, 971-972 | none | |
| skillbtn-unlearned | any cast path | press/key for level ≤ 0 skill | toast + error sound, no command | hudA.ts:1109-1112, 1264-1267 | none | |
| attackbtn-press | attack button | press (left mouse/touch) | immediate `{type:"attack"}`; hold repeats 150 ms | hudA.ts:1169-1197, 1474 | none | |
| skill-forbid-state | skill buttons | stun/silence/lock/dead | grayscale/lock visuals (input gate) | hudA.ts:757-785, 617 | none | display, not an input |

## 11. Minimap (src/view/minimap.ts, mounted via src/ui/miniAdapter.ts)

Binding: root div `.sf-hud__mini[data-hud-hit]` (minimap.ts:96-102); all listeners on that div (minimap.ts:675-685). CSS re-enable chain: `.sf-hud button, .sf-hud [data-hud-hit] {pointer-events:auto}` (hudA.ts:1843); `is-locked` kills it during pause/death (hudC.ts:1680) — the past dead-pointer bug lives here.

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| minimap-hold-peek | minimap | left button (or touch/pen) pointerdown + hold | `setCameraPeek(point)` → camera pans; `is-peek` glow; pointer capture | minimap.ts:654-667, 675; miniAdapter.ts:41; main.ts HudHost; camera.ts:173-176 | minimap-input (a)+(c1) | mouse path covered; touch/pen not covered |
| minimap-drag-peek | minimap | pointermove while peek held | camera follows drag | minimap.ts:669-671 | minimap-input (c2) | |
| minimap-peek-release | minimap | pointerup/cancel/lostpointercapture | `setCameraPeek(null)` → camera returns to hero | minimap.ts:647-652, 672-681 | minimap-input (c3) | only pointerup covered |
| minimap-rightclick-move | minimap | right button pointerdown (mouse) | `{type:"moveTo",pos}` at map coords (guarded by `inputBlocked`) | minimap.ts:654-658; main.ts HudHost | minimap-input (b) | |
| minimap-coords | minimap | any pointer pos | canvas rect → world coords clamped to map bound | minimap.ts:639-646, 84 | minimap-input (b)+(c) | |
| minimap-resize | minimap | window resize / ResizeObserver | canvas recompute + static redraw (30 fps peek vs 12 fps idle) | minimap.ts:682-694, 704-714 | none | |
| minimap-pings | minimap | (system) kill/tower/epic events | transient markers/ripples | minimap.ts:716-744 | none | visual only |
| minimap-guide-dot | minimap | (system) coach | **stubbed no-op** `setGuide` (orig draws pulsing guide, b:67248) | minimap.ts:711-713 | none | divergence from original (LOW: may be intentional) |
| minimap-frustum-rect | minimap | camera view rect | **dead**: `v.on` never set true | minimap.ts:131, 627, 708 | none | dead code (LOW) |

## 12. Shop (hudC.ts `AG`)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| shop-open | shop bar / status | click gold round button (P badge) or status gold button, or P key | panel opens (推荐 tab reset, aim cancelled, scoreboard pin closed) | hudC.ts:718-720, 1403-1405, 1749-1753 | CV-hud (b) via P key; button clicks untested | |
| shop-close-x | shop header | click 关闭商店 ✕ | panel closes | hudC.ts:816-821 | none | |
| shop-close-backdrop | shop backdrop | pointerdown on dim backdrop | panel closes | hudC.ts:848-850 | none | |
| shop-esc-close | match | Escape while shop open (chain step ②) | panel closes + back sound | hudA.ts:1427-1428; hudC.ts:1749-1753 | CV-hud (b) fires Esc after gate (b) (close not asserted) | LOW coverage |
| shop-tab-switch | shop header tabs | click 推荐/攻击/法术/防御/鞋 | grid re-renders | hudC.ts:783-791, 897-906 | CV-hud (b) clicks every tab, asserts 17 non-recommend items | |
| shop-card-select | shop grid | click item card | selection + detail pane | hudC.ts:880-894 | none | |
| shop-card-double-buy | shop grid | 2nd click on same card < 320 ms | buys resolved buyId directly | hudC.ts:881-887, 703 | none | |
| shop-buy-button | shop detail | click 购买 (回车 badge) | `{type:"buy",itemId}` + toast/sound; blocked → error toast | hudC.ts:1003-1011, 1781-1788 | none | |
| shop-enter-buy | shop open | Enter / NumpadEnter | buys selected buy item | hudC.ts:1170-1173 | none | |
| shop-quickbuy | shop bar | click 推荐·可购买 bubble | buys next affordable recommended item (autobuy OFF only) | hudC.ts:725-731, 1136-1147 | none | |
| shop-autobuy-row | shop header | click 自动出装 row | `{type:"autoBuy"}` command + `updateSettings({autoBuy})`; hint swaps | hudC.ts:793-808 | none | |
| shop-inv-select | shop footer 我的装备 | click occupied slot | detail switches to item with 出售 | hudC.ts:836-841 | none | |
| shop-sell-button | shop detail | click 出售 | `{type:"sell",index}` + refund toast; selling recommended item turns autobuy off | hudC.ts:992-1001, 1789-1796 | none | |
| shop-autobuy-notice | shop dock | (system) auto-buy events | transient notices; `.sf-hud__autobuy` pointer-events:none | hudC.ts:1096-1157, 476 | none | display-only |
| buy-validation | shop | buy attempt with gold/full/boots issues | error sound + reason toast, no command | hudC.ts:246-261, 1781-1788 | none | |

## 13. Scoreboard (hudC.ts `bG`)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| scoreboard-tab-hold | match | hold Tab / release | opens unpinned / closes unless pinned | hudA.ts:1419-1421, 1440; hudC.ts:323 | CV-hud (c) | |
| scoreboard-pin | top-right | click 战况 button | opens pinned (+scrim); closes shop | hudC.ts:1630, 1757, 1754-1756 | none | |
| scoreboard-close-x | header | click 关闭战况 ✕ (pinned only) | closes | hudC.ts:315-321 | none | |
| scoreboard-backdrop | backdrop | pointerdown (pinned only) | closes | hudC.ts:385-387 | none | |
| scoreboard-esc | match | Escape while pinned (chain step ③) | unpins/closes | hudA.ts:1428-1429 | none | |

## 14. Status panel tooltips (hudC.ts + uiKit `M0`)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| status-passive-tip | status bar | hover/tap passive icon | passive tooltip | hudC.ts:1343; hudA.ts:648-652 | none | |
| status-xp-tip | status bar | hover/tap XP bar | level/XP tooltip | hudC.ts:1354-1363 | none | |
| status-stats-tip | status bar | hover/tap stats block | full attribute sheet | hudC.ts:1369-1393 | none | |
| status-item-tip | status bar | hover/tap item slot | item tooltip | hudC.ts:1434; hudData.ts:89-96 | none | |
| status-buff-tip | status bar | hover/tap buff icon | buff name/duration tooltip | hudC.ts:1477, 1453-1459 | none | |
| tooltip-dismiss-any | anywhere | outside pointerdown / 4.2 s / `zi()` | tooltip closes | uiKit.ts:967-971, 993-1036, 1038-1040 | none | touch tap-toggle + 350 ms longpress modes |

## 15. Passive HUD surfaces (display-only; tests must not expect clicks)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| death-overlay | center | (system: player death) | grayscale overlay, 你已阵亡, respawn countdown ring, killer/assist row, tip; pointer-events:none | hudA.ts:179, 288-345 | CV-hud (d) death fixture screenshot | NO controls (sim auto-respawns) |
| death-blocks-input | match | `!me.alive` | movement/skills/attack/cast all no-op | hudC.ts:1707; hudA.ts:617 | none | |
| channel-bar | center-bottom | (system: recall) | 回城中 bar; pointer-events:none | hudA.ts:227 | none | interruption sim-driven |
| fps-chip | corner | settings.showFps / `?fps=1` | "N FPS" chip, color thresholds | hudA.ts:404-421, 235 | fps-probe reads `__port.stats` (chip itself unasserted) | LOW |
| tips-strip-close | bottom tips | click ✕ on 操作提示 | hides for good → localStorage `starfall.hud.tips.v1`="1"; else auto-hides ~8 s | hudA.ts:422-449, 451-459 | none | kbm vs touch content |
| kill-feed | right | (system events) | transient rows (hudB has zero handlers) | hudB.ts:53-104 | none | |
| announce-banner | center top | (system events) | big banner; pointer-events:none, NO tap-to-dismiss | hudA.ts:1492, 1624, 1792 | none | orig also non-clickable |
| toast-stack | center | (system) | transient toasts; aria-live, no click | hudA.ts:346-385, 236 | none | |

## 16. Tutorial coach / objective hints (coachLogic/coachUi/hintEngine)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| coach-skip | guide card header | click 跳过引导 | guide ends, `tutorial=false` persisted, toast | coachUi.ts:103-106, 244-246 | CV-menu (e) asserts button PRESENCE only | tabIndex=-1 (mouse/touch only) |
| coach-auto-advance | guide card | (system: player does guided actions) | card advances, glow highlight moves; finish → tutorial off | coachLogic.ts:60-61, 226-231; coachUi.ts:336 | none | |
| coach-restart-guide | settings (match) | click 重看 | restarts from step `move` | hudData.ts:217, 228-240; coachUi.ts:287-289 | none | |
| objective-chip | top center | (system, gated by objectiveHints) | pill text/tone swap; pointer-events:none, no dismiss | hintEngine.ts:38-58, 524-563; coachUi.ts:180, 334-359 | none | |
| coach-auto-off-first-match | result | (system, after first non-auto match) | `tutorial` auto-set false | main.ts:677-678 | CV-menu (g) asserts `res.tutorialOff` | |

## 17. Result screen (src/ui/generated/menuResult.ts)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| result-again | result footer | click 再来一局 | resolves `"again"` → hero select | menuResult.ts:301-308, 284-292; main.ts:684-686 | CV-menu (h) | |
| result-title | result footer | click 返回主菜单 | resolves `"menu"` → title | menuResult.ts:296-301 | none | |
| result-enter | result | Enter keydown | → again | menuResult.ts:293-295, 308 | none | guards `Sf()`/repeat/`Xx()` |
| result-escape | result | Escape keydown | → menu | menuResult.ts:294 | none | |
| result-item-tip | result rows | hover/tap item icon | item tooltip | menuResult.ts:250-259 | none | rows otherwise static |
| result-autopause-off | result | (system) | first match auto-clears tutorial (see coach-auto-off-first-match) | main.ts:677-678 | CV-menu (g) | |

## 18. Window / document level

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| ui-sound-unlock | window | first pointerdown/touchend/keydown | AudioContext unlocked, mixer+music start | audio/director.ts:30, 141-173; uiKit.ts:855-875 | CV-audio (a1) injected keydown unlock | |
| audio-visibility-mute | document | tab hidden/visible | fade+`ctx.suspend()` / resume | audio/director.ts:141, 194-208 | none | |
| loop-gap-reset | loop | frame gap > 5 s | dt zeroed (no spiral) | app/loop.ts:157-162 | none | |
| resize-rebuild | window/stage | resize/orientationchange/ResizeObserver | dirty flag consumed at frame start → engine.resize(); visibilitychange → loop.resetClock(); teardown removes all | src/main.ts markResize + frame callback (Uq 77253-77255) | resize-probe (viewport/backing-store/dt assertions) | implemented 2026-11-17 (hr-interaction-parity baf00f8) |

## 19. URL / hash test rig (src/app/params.ts `Hq`/`Bq`)

Parser: search first, hash fallback; `C1` truthy = not null/"0"/"false"/"off" (params.ts:7-9, 15-26). Original `Hq` (b:77383) parses the SAME 11 names — verified 1:1.

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| param-hero | URL | `?hero=panyue\|chijin\|xingli\|fengling\|yeque` | direct-mode player hero (default chijin) | params.ts:29, 66; main.ts:643 | VP passes `--hero` (evidence only, no assert) | |
| param-difficulty | URL | `?difficulty=easy\|normal\|hard` | bot difficulty (default normal) | params.ts:67-69; main.ts:643 | fps-probe passes it (no assert) | |
| param-seed | URL | `?seed=<n>` | `floor(abs)>>>0` sim seed (else random `qq()`) | params.ts:52-57, 79-81; main.ts:654 | all battle tools + parity-diff determinism | covered at sim level |
| param-skipmenu | URL | `?skipmenu=1` / `#demo` | skips title+select → direct match | params.ts:17-25, 45; main.ts:712-714 | CV-hud, CV-menu, VP, boot-bench (all battle runs) | hash `#demo` = skipmenu+auto (params.ts:19-23) |
| param-auto | URL | `?auto=1` | autoPlay bots control player; tutorial not auto-cleared | params.ts:46; main.ts:655 | VP result/touch modes, fps-probe | |
| param-speed | URL | `?speed=<n>` 0.1–64 | loop speed; >1 fast budgets; reset to 1 at game over | params.ts:58-63; main.ts:479-484, 465-469; app/loop.ts:46-58 | CV-menu/CV-hud use speed=16/32 (observed, not asserted directly) | no in-game speed button |
| param-quality | URL | `?quality=low\|medium\|high` | session override of saved quality | params.ts:64-66; settings.ts:72 | CV tools `--quality` flag | |
| param-fps | URL | `?fps=1` | forces showFps on | settings.ts:73 | CV-hud URL includes `fps=1` (chip unasserted) | LOW |
| param-autobuy | URL | `?autobuy=0/1` | forces autoBuy over saved | settings.ts:74 | none for port (only record-original uses it on orig) | |
| param-tutorial | URL | `?tutorial=0/1` | forces tutorial | settings.ts:75 | CV-menu (e) `tutorial=1` | |
| param-hints | URL | `?hints=0/1` | forces objectiveHints | settings.ts:76 | none | |
| param-script | URL | `?script=<url>` | fetches scripted command rows injected each step | main.ts:66-82, 342-350, 441 | CV-menu/CV-hud/CV-audio use fixtures | port-only (orig has no `script` param — verified 0 hits) |
| param-headless | URL | `?headless=1` (or webdriver) | capture-rig flag (no autoplay policy tweaks etc.) | params.ts:83-90; main.ts:149, 320 | CV tools pass it | port-only debug |
| param-topview | URL | `?topview=1` | overhead camera | params.ts:83-90; main.ts:325; camera.ts:146-151 | VP/CV set `rig.setTopView` via eval too | port-only debug |
| param-only / param-nohud | URL | `?only=units,fx` / `?nohud=1` | view-module bisect / HUD off (capture rig) | main.ts:308-316 | CV supports `--only` | port-only debug |
| param-minidebug | URL | `?miniDebug=0..6` | minimap draw-level bisect | view/minimap.ts:585 | CV supports `--miniDebug` | port-only debug |
| gpuTimings | URL | `?gpuTimings=1` | read by three.js perf (orig also honors it, b:27780) | (three.js internal) | fps-probe passes it | shared with orig |

## 20. `window.__port` API surface (src/main.ts exposeDebugHandle; orig `window.__moba` b:77694-77724)

| id | surface | trigger | expected observable effect | evidence | test coverage | notes |
|---|---|---|---|---|---|---|
| api-ready | API | read `window.__portReady` | `true` after boot | main.ts:703 | boot-bench | orig `__mobaBooted` |
| api-phase | API | read `__port.phase` | boot/menu/loading/match/result/unsupported | main.ts Phase + exposeDebugHandle | CV-menu/waitMatch, i18n-smoke, boot-fail-probe (B1) | implemented 2026-11-17 (hr-interaction-parity 6f12efd) |
| api-state | API | read `__port.state` | live sim state (null outside match) | main.ts:562-564 | CV-hud (a), VP, boot-bench, fps-probe | |
| api-world | API | read `__port.world` | sim instance (command/drainEvents/step) | main.ts:565-567 | none | orig tests inject commands via world |
| api-renderer | API | read `__port.renderer` | view engine | main.ts:568-570 | fps-probe (renderer.stats/gl) | |
| api-view | API | read `__port.view` | ViewContext (rig, engine, getStats) | main.ts:571-573 | CV default mode `setTopView` eval | port-only getter |
| api-loop | API | read `__port.loop` | loop (`setPaused`) | main.ts:574-576 | VP pause/resume eval | orig used `session.setPause` |
| api-hud | API | read `__port.hud` | HUD root (setShopOpen/announce/getInputMode/setInputEnabled/setProfiling/coach/getProfile) | main.ts:577-579; hudC.ts:1933-1971 | none | orig api-hud same set |
| api-session | API | read `__port.session` | session object with `setPause(key, bool)` | main.ts Session + exposeDebugHandle | error-dialog-probe, context-loss-probe | implemented 2026-11-17 (hr-interaction-parity 1ebd96c) |
| api-settings | API | read `__port.settings` | settings snapshot | main.ts:583-585 | CV-menu (g) `settings.tutorial` | |
| api-updateSettings | API | call `__port.updateSettings(partial)` | writes settings + notifies subscribers | main.ts:590 | none | orig exposed only via menuHost |
| api-audio | API | read `__port.audio` | director (setVolumes/setMusic/ui/debug) | main.ts:586-588 | CV-audio (c1/c2, d) | |
| api-stats | API | read `__port.stats` | `{fps,drawCalls,triangles}` | main.ts:591-593 | CV default mode, fps-probe | orig equivalent inside `perf` |
| api-portrait / api-portraitStats | API | call | portrait dataURL + cache stats | main.ts:594-595 | portrait-probe, CV-menu (f), CV-hud (f) | port-only |
| api-config | API | read `__port.config` | `{seed,playerHero,difficulty,autoPlay,autoBuy}` | main.ts:596-598 | none | |
| api-matches | API | read `__port.matches` | battles started this page load | main.ts:599-601 | none | |
| api-errors | API | read `__port.errors` | live error log, cap 50, ResizeObserver-loop noise filtered | main.ts reportRuntimeError + exposeDebugHandle | error-dialog-probe | implemented 2026-11-17 (hr-interaction-parity 1ebd96c) |
| api-restart | API | call `__port.restart()` | teardown + re-enter title (reload if not booted) | main.ts:603, 607-625 | none | orig same code path as error-restart dialog |
| api-params | API | — | **MISSING**: orig `__moba.params` (b:77715) not exposed | — | — | PARITY GAP (LOW impact) |
| api-perf | API | — | **MISSING**: orig `__moba.perf` fps/snapshot/reset sampler (b:77437-77494) not exposed | — | — | PARITY GAP; port has `stats` instead |

## 21. Verified ABSENT in the port (parity notes; tests may assert non-existence)

- No wheel zoom / camera hotkeys / edge-pan — matches original (b:23 section 23); port's `setPointerReach/setReach/setTallFocus` are unwired dead code like the original's absence (view/camera.ts:125-142).
- No player ping command, no chat, no surrender, no manual skill level-up, no mute button, no in-match speed button — same as original.
- Touch field: taps outside joystick do nothing (same as orig, MEDIUM).
- `stop` command exists in sim (src/sim/sim.ts:455) but no player-UI path issues it (bots only) — same as original.
- No `__moba`-style `params`/`perf` getters — diverges (see §20).

## 22. Coverage summary

- Total interaction rows: **183** (including 2 missing-API rows).
- Rows with **no** test coverage: **119** (117 marked `none` + 2 missing-API `—`). About 64 rows have some coverage, and much of it is screenshot-only (VP) or presence-only assertions.
- Covered ones are concentrated on: menu mount/start flow, P/Tab/Esc/WASD/Q keys, shop open + tabs, scoreboard hold, death/result screenshots, quit two-step, locale chip, boot/error/context-loss/resize probes, minimap mouse input, and URL-param plumbing used by the rigs.
- Riskiest gaps (all `none`): ① touch skill buttons + joystick (all touch gestures); ② shop buy/sell/quickbuy/autobuy/Enter-buy (only open+tabs asserted); ③ settings dialog option toggles + `starfall.settings.v1` persistence; ④ field right-click move/attack + aim cancel chain steps ①–③.
