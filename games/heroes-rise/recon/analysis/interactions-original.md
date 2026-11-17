# Original game interaction inventory (Starfall / 星陨战纪)

Scope: every player-triggered interaction that changes observable state, for the port parity test harness.
Evidence prefix: `b:` = `recon/original/bundle.pretty.js` (line numbers of the beautified file), `h:` = `recon/original/index.html`.
Confidence: rows without a marker are verified in the bundle source; `LOW` = inferred, needs runtime check.
Player input commands reach the sim through `wq.command` (b:76683) -> `Aj` (b:75163): `move`, `moveTo`, `stop`, `attack`, `cast`, `buy`, `sell`, `autoBuy`.
Input lock rule: HUD ignores field input while `inputBlocked()` = disabled, hero dead, paused, or game over (b:68944).

## 1. Boot / unsupported page

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| webgl-unsupported-recheck | unsupported page "无法启动星陨战纪" | click 重新检测 button | re-runs WebGL2 probe `Rq`; pass -> title screen mounts, fail -> page stays | b:77801-77816, b:76958 | boot placeholder (h:9505-9533), watchdog (h:9535-9552), nomodule (h:9553-9556) are display-only, no player action |
| initfail-reload | page "启动失败" | click 重新载入 | `location.reload()` | b:77636-77648 | shown only when settings/audio init throws |

## 2. Title screen (`BH`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| title-start | title | click 开始对战 | phase stays `menu`, hero-select screen mounts with fade-in; UI confirm sound | b:62804-62810, b:62913-62933 | also called by title-enter |
| title-enter | title | Enter or Space keydown (no repeat, no open dialog, not when a focus-visible button holds focus) | same as title-start | b:62836-62844 | guard `Sf()`/`Xx()` at b:59713/59723 |
| title-tutorial-toggle | title | click 新手引导 checkbox (`role=checkbox`) | `updateSettings({tutorial: !x})` -> localStorage `starfall.settings.v1` rewritten; `aria-checked` flips; click sound | b:62811-62824, b:62512, b:61751 | persists across reloads |
| title-howto | title | click 操作说明 | 操作说明 dialog (`zH`) opens over menu | b:62825-62827, b:62665 | |
| title-settings | title | click 设置 | settings dialog (`ny`, mode menu) opens | b:62827-62833 | |

## 3. 操作说明 dialog (`zH`, generic dialog `X8`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| howto-tab-switch | 操作说明 dialog | click tabs 键盘鼠标 / 触控 / 怎么赢 | content pane swaps (keys layout `LH`, touch figure `IH`, win rules `DH`); default tab = touch on coarse pointers | b:62665-62683 | |
| howto-close | 操作说明 dialog | Escape key, header X, or pointerdown on scrim | dialog removed after 180 ms, focus restored to opener | b:59736-59778 | `X8` is shared by settings/result-adjacent dialogs |

## 4. Hero select + difficulty (`RH`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| select-hero-pick | hero select | click a roster card | selected hero changes: card `is-active` + `aria-selected`, 3D preview swaps model, detail pane re-renders, choice persisted to `starfall.lastChoice.v1` | b:62284-62288, b:62336-62344, b:62847-62856 | roster = 5 heroes `Ml` |
| select-nav-prev | hero select | click left chevron (上一位英雄) | hero cycles backward with wrap | b:62289-62293 | |
| select-nav-next | hero select | click right chevron (下一位英雄) | hero cycles forward with wrap | b:62294-62299 | |
| select-arrow-keys | hero select | ArrowLeft/ArrowUp, ArrowRight/ArrowDown (not in an INPUT) | prev/next hero + select sound | b:62450-62466 | |
| select-difficulty | hero select | click 对手难度 segmented control (简单/普通/困难) | difficulty changes, desc line under it updates, persisted with hero | b:62305-62313, b:61576-61589 | labels/desc `hh` |
| select-skill-tab | hero select detail | click passive/s1/s2/ult icon | skill description panel swaps, preview stage plays that skill's cast animation + sound | b:62405-62418, b:62325-62330 | |
| select-start | hero select | click 开始对战 (button disables after first click) or Enter | `onConfirm` -> menu fades out (0.35 s) -> loading screen; choice persisted | b:62316-62323, b:62346-62352, b:62457-62461 | |
| select-back | hero select | click back icon (返回标题) or Escape | returns to title screen + back sound | b:62265-62268, b:62462-62464 | |
| select-settings | hero select | click settings icon (top-right) | settings dialog (menu mode) opens | b:62271-62279 | |
| select-summ-tip | hero select detail | hover/tap flash/heal/recall icons | tooltip: name, 通用技能, cooldown, brief, desc | b:62420-62424 | tooltip helper `M0` b:59827 |
| select-build-tip | hero select detail | hover/tap recommended item icons | item tooltip | b:62432-62436 | |

## 5. Settings dialog / in-match pause (`wH` + `ny` + `X8`)

Same dialog serves menu settings and in-match pause (title 游戏暂停, sim paused while open, b:61964).

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| settings-quality | settings > 画面 | click 低/中/高 segmented control | `updateSettings({quality})`; live `renderer.setQuality`; description line swaps; persisted | b:61808-61822, b:77246-77249 | quality probe `MI` b:28625 |
| settings-showfps | settings > 画面 | toggle 显示帧率 row (whole row is hit zone) | `showFps` persisted; FPS chip appears/updates 2 Hz | b:61846, b:63690-63706 | |
| settings-camerashake | settings > 画面 | toggle 镜头震动 row | `cameraShake` persisted; live `renderer.setCameraShake` | b:61847, b:77249 | |
| settings-autobuy | settings > 对战辅助 | toggle 自动出装 row | match mode: sends `{type:"autoBuy"}` command to player hero AND persists setting; hint line updates (incl. "卖了推荐装，本局已关闭" note) | b:61850-61856, b:69003-69010 | menu mode: setting only |
| settings-objectivehints | settings > 对战辅助 | toggle 当前目标提示 row | coach objective chip gated on/off next frame; persisted | b:61857, b:66764-66766 | |
| settings-tutorial | settings > 对战辅助 | toggle 新手引导 row | coach guide starts/stops next frame; persisted; finished match auto-clears it (b:77782) | b:61858, b:66714-66717 | |
| settings-tutorial-replay | settings (match only) | click 重看 next to 新手引导 | restarts guide from step 1 (directly if tutorial already on, else re-enables after delay); label flips 已从头开始 for 1.6 s | b:61848, b:61859-61867 | calls `hud.coach.restartGuide` b:66679-66683 |
| settings-volume | settings > 声音 | drag 主音量/音效/音乐 sliders | percent label updates live, `updateSettings` -> mixer `setVolumes` live; commit plays select sound (not for music) | b:61872-61886 | persisted `starfall.settings.v1` |
| settings-reset-defaults | settings footer | click 恢复默认 | restores all defaults EXCEPT quality and tutorial (they are destructured out) | b:61901-61909, b:61740 | defaults `dk` |
| settings-resume | settings footer | click 继续游戏 (match) / 完成 (menu) | dialog closes, sim unpauses (`onClose` -> `setPaused(false)`) | b:61929-61937, b:69011-69016 | |
| settings-quit-2step | settings footer (match) | click 返回主菜单 once -> button turns danger "再点一次确认退出" (3 s window) -> click again | `host.quit()` -> session resolves `{kind:"quit"}` -> title screen | b:61910-61936, b:77188, b:77763-77766 | single click only arms; timeout resets label |
| settings-close | settings dialog | Escape / header X / scrim pointerdown | dialog removed, sim unpauses, focus restored | b:59746, b:59764, b:59774, b:61967-61971 | Escape is captured by dialog before HUD keydown (`Sf()` guard) |

## 6. Loading screen (`XH`)

No player interaction: two team card rows, VS badge, rotating control tips every 4.2 s, progress bar driven by `setProgress` (b:63057-63120). Input is locked while it covers the HUD (`is-locked`, b:68916-68919, b:69107).

## 7. Match HUD topbar (`DG`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| topbar-scoreboard-btn | top-right | click 战况 icon button (shows Tab badge) | toggles PINNED scoreboard (open + pinned; shop closes first) | b:68864-68869, b:68994-68996 | Tab key opens unpinned instead |
| topbar-settings-btn | top-right | click 暂停/设置 icon button (shows Esc badge) | opens settings dialog and PAUSES sim | b:68870-68876, b:68997-69016 | |
| topbar-tooltips | topbar chips | hover tower counts / wave chip / KDA chip / gold chip | native `title` tooltips ("我方已推掉的塔" etc.) | b:68846-68858 | display-only otherwise (kills/towers/clock/wave/gold update per frame) |

## 8. Match field pointer input (`A$`, field canvas `sf-hud__field`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| field-rightclick-move | field | right-click ground | `command {type:"moveTo", pos}` -> hero pathfinds; cyan move ripple at click point | b:64594-64611 | blocked when dead/paused |
| field-rightclick-enemy | field | right-click enemy unit (pickUnit) | `command {type:"attack", targetId}` + attack ripple | b:64598-64604 | ally/neutral clicks = no command |
| field-leftclick-enemy | field | left-click enemy unit | `command {type:"attack", targetId}` + attack ripple | b:64613-64619 | |
| field-leftclick-ground | field | left-click ground or ally | NO command (assert zero state change) | b:64613-64619 | move is right-click only in kbm mode |
| field-rightclick-drag | field | hold right button and drag across ground | repeated `moveTo` throttled to 90 ms (`w$`), capture kept until pointerup | b:64627-64646, b:64259 | camera does NOT pan; it issues orders |
| field-rightclick-aimcancel | field | right-click while a skill aim is active | aim cancelled (`cancelAim`), no move issued | b:64594-64597 | documented "Esc / 右键取消" b:62590 |
| field-contextmenu-blocked | field | right-click context menu | `contextmenu` default prevented | b:64741 | |
| field-dblclick-blocked | field | double-click outside shop cards | default prevented (no zoom/selection) | b:64747-64749 | `.sf-hud__card` dblclick allowed (buy) |
| field-touch-joystick | field (touch mode) | press in lower-left region (portrait: x<56%,y>45%; landscape: x<50%,y>30%), drag | joystick spawns at touch point, knob clamps to 1.05x button size, emits `{type:"move", dir}` while moved (deadzone ~14%, 80 ms/7 deg throttle); release stops | b:64343-64379, b:64588-64593, b:64276-64277 | region test `C` b:64374 |
| field-touch-tap | field (touch mode) | tap outside joystick region | NO command — touch field taps do nothing (attack via attack button, move via joystick) | b:64588-64593 | MEDIUM confidence: read of `h(O)` early-return; verify at runtime |
| field-mode-switch-pointer | field | any pointerdown: mouse -> `sf-hud--kbm`, touch/pen -> `sf-hud--touch` (unless mode forced) | mode class swaps, HUD layout re-flows, `getInputMode()` changes | b:64297-64302, b:64587, b:68945-68951 | initial mode from `ey()` b:61729 |
| field-touchmove-blocked | field | touch drag not on `.sf-scroll`/input | `touchmove` prevented -> page cannot scroll/zoom while playing | b:64742-64746 | pinch `gesture*` also prevented b:64752-64755 |
| field-selectstart-blocked | field | text selection attempt | `selectstart` prevented | b:64750 | |

## 9. Keyboard bindings in match (`A$` keydown/keyup, b:64672-64730)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| key-wasd-move | match | hold W/A/S/D or Arrow keys | `{type:"move", dir}` (diagonal normalized / SQRT1_2); release -> zero dir command; preventDefault on arrows | b:64650-64678 | ignored if a text input has focus or Ctrl/Meta/Alt held |
| key-space-attack | match | Space or J press | `{type:"attack"}` (auto-target: heroes > low-HP minions > towers > camps); hold repeats every 150 ms | b:64680-64686, b:64719-64721, b:64264 (`_$`), update b:64763 | |
| key-qer-aim | match | Q / E / R press | enters aim state: indicator follows mouse cursor via `screenToGround`; button gets `is-aim` | b:64687-64690, b:64519-64531 | unlearned skill (level 0) -> toast 技能尚未学会 + error sound, no aim |
| key-qer-release-cast | match | release Q/E/R | computes solution at cursor (`g$`) and sends `{type:"cast", slot, dir/pos/targetId}`; Esc or right-click cancels instead | b:64722-64727, b:64494-64498 | smart-ish cast: target skills pick nearest enemy in 22 deg cone |
| key-f-flash | match | F press | `{type:"cast", slot:"flash", dir toward cursor}` (or null if cursor unknown) | b:64691-64698 | no aim state |
| key-g-heal | match | G press | `{type:"cast", slot:"heal"}` | b:64699-64701 | |
| key-b-recall | match | B press | `{type:"cast", slot:"recall"}` -> 5 s channel bar | b:64702-64703, b:63672-63689 | interrupted by move/attack/damage (sim side) |
| key-tab-scoreboard | match | hold Tab | scoreboard opens unpinned ("松开 Tab 关闭"); release Tab closes it unless pinned | b:64704-64707, b:64730-64732 | preventDefault (no focus move) |
| key-p-shop | match | P | toggles shop panel + UI click sound | b:64708-64710 | |
| key-esc-chain | match | Escape | 1) cancel active aim, 2) else close shop, 3) else unpin scoreboard, 4) else open settings/pause dialog | b:64711-64716 | order matters for tests |
| key-mode-switch-kbm | match (touch mode) | press any of WASD/arrows/Space/J/Q/E/R/F/G/B/P/Tab (`S$`) | input mode flips to kbm (unless forced touch) | b:64676-64677, b:64267 | |
| input-reset-blur | window | window blur OR tab hidden | aim cancelled, all keys/joystick released, attack repeat stops, unpinned scoreboard closes | b:64733-64743 | visibilitychange handler |
| input-reset-lock | match | `inputBlocked` rises (death, pause, game over) while aiming | aim cancelled, move dir zeroed | b:64755-64760 | |

## 10. Skill / attack buttons & aiming (`p$` + `A$`, buttons `sf-hud__sk`)

Buttons: [recall, heal, flash, s1, s2, ult, attack] laid out around a center point; keys shown as Q/E/R/F/G/B/空格 (b:63761-63777, b:63954-63988).

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| skillbtn-mouse-tap | skill button (mouse) | press + release with <8 px drag | smart cast: `{type:"cast", slot}` with no explicit solution (casts at cursor/nearest) | b:64436-64451, b:64454-64470 | |
| skillbtn-mouse-drag-aim | skill button (mouse) | drag >= 8 px (`B4`) while pressed (aimable skill) | enters aim: indicator follows cursor, `is-aim` on button, cancel ring shown; release casts with dragged solution | b:64475-64505, b:64258 | position skills scale range by drag magnitude |
| skillbtn-aim-cancel | skill button | release pointer inside 取消 ring (radius 1.2x zone) | cast suppressed, aim cleared, button released | b:64406-64411, b:64439-64442, b:64501-64503 | `setCancelHot` highlights ring |
| skillbtn-aim-void | skill button | drag > 50% button width on non-aimable skill | state `void`: release does nothing (no cast) | b:64484-64493, b:64261 (`M$`) | |
| skillbtn-hover-tip | skill button (mouse) | pointerenter | tooltip appears: name, level, tags, brief, cooldown (with CDR), mana, description, key hint; pointerleave hides | b:64513-64517, b:64004-64036 | attack button hover shows 普通攻击 explainer |
| skillbtn-touch-tap | skill button (touch) | tap released within 400 ms | smart cast | b:64441-64444, b:64226 (`_k`=400) | |
| skillbtn-touch-longpress | skill button (touch) | hold > 400 ms without dragging | info tooltip opens (4.2 s); release does NOT cast | timer b:64467-64477, release branch b:64443-64445 | "原地长按查看技能说明" b:62599 |
| skillbtn-touch-drag | skill button (touch) | drag >= 12 px (`O4`) | aim mode; same cancel-zone rules; release casts | b:64479-64505, b:64258 | |
| skillbtn-unlearned | skill button / any cast | press or key for skill with level <= 0 | toast 技能尚未学会 (warn) + error sound; no command sent | b:64387-64393, b:64519-64524 | |
| attackbtn-press | attack button | press (mouse left / touch) | immediate `{type:"attack"}`; hold repeats every 150 ms until release | b:64462-64466, b:64763 | release clears repeat set |
| skill-forbid-state | skill buttons | stun/airborne/silence buffs | buttons show forbid/lock marks; presses still blocked by `inputBlocked` when dead | b:64046-64056 | state display, not an input |

## 11. Minimap (`mG`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| minimap-rightclick-move | minimap | right-click | `{type:"moveTo", pos}` at map coordinates (pointer -> world via `D2` clamp to map bound) | b:67213-67220 | map is 172u square, click maps linearly |
| minimap-hold-peek | minimap | press left (or any non-right) button and hold/drag | `setCameraPeek(mapPoint)` -> camera pans toward that point (`is-peek` class); pointerup/cancel/lostcapture -> `setCameraPeek(null)`, camera returns to hero | b:67222-67240, b:29372 | touch uses same peek path (no moveTo on touch) |
| minimap-guide-dot | minimap | (system) coach `setGuide(point)` | pulsing guide marker + dashed line drawn | b:67248-67256 | not player-triggered |
| minimap-pings | minimap | (system) kill/alert/tower/epic events | expanding ring pings drawn | b:67303-67345 | there is NO player ping command |

## 12. Shop (`AG`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| shop-open | shop bar / status | click gold round button (P badge) or status gold button | panel opens (resets to 推荐 tab, cancels aim, closes scoreboard); button gets `is-open` | b:67956-67960, b:68642, b:68990-68996, b:69171 | also P key |
| shop-close-x | shop header | click 关闭商店 X | panel closes | b:68053-68058 | |
| shop-close-backdrop | shop backdrop | pointerdown on dim backdrop (target === root) | panel closes | b:68085-68087 | |
| shop-tab-switch | shop header tabs | click 推荐/攻击/法术/防御/鞋 | item grid re-renders (recommend = staged build, others = category sorted by cost) | b:68024-68031, b:68163-68176 | tabs `wG` b:67936 |
| shop-card-select | shop grid | click item card | card marked `is-sel`, detail pane shows name/category/stats/passive/price | b:68117-68129 | |
| shop-card-double-buy | shop grid | 2nd click on same card within 320 ms | buys the stage's base item directly (double-click buy) | b:68117-68129, b:67940 (`EG`=320) | |
| shop-buy-button | shop detail | click 购买 button (回车 badge) | `actions.buy` -> `{type:"buy", itemId}`; success toast 已购买 X + buy sound; blocked -> error toast with reason | b:68240-68247, b:69021-69027 | gold/boots/full checks in `M1` |
| shop-enter-buy | shop (open) | Enter / NumpadEnter | buys currently selected buy-detail item (not while typing/modifiers) | b:68407-68409 | |
| shop-quickbuy | shop bar | click quick-buy bubble (推荐 · 可购买) | buys next affordable recommended item (only visible when autobuy OFF and item affordable) | b:67965-67971, b:68333-68339 | |
| shop-autobuy-row | shop header | click 自动出装 row (whole row hotzone) | flips toggle -> `{type:"autoBuy"}` command + `updateSettings({autoBuy})`; hint text swaps; toast on change | b:68043-68045, b:68033-68041 | |
| shop-inv-select | shop footer 我的装备 | click an occupied inventory slot | detail switches to item with 出售 button | b:68074-68081 | empty slot = no-op |
| shop-sell-button | shop detail | click 出售 (+N 金币) | `{type:"sell", index}` + confirm toast with refund amount; warning note if selling a recommended item while autobuy on (turns autobuy off) | b:68229-68239, b:69028-69035, b:68262-68267 | refund rate `Yh` |
| shop-autobuy-notice | shop dock | (system) auto-buy / full-inventory events | dock notices: 自动出装暂停 / 推荐出装已买齐 / 已自动购买 X (transient, max 3 queued) | b:67983-68002, b:68283-68292, b:68350-68362 | display-only but observable |

## 13. Scoreboard (`bG`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| scoreboard-tab-hold | match | hold Tab | panel opens unpinned (`is-open`, not `is-pinned`); header hint 松开 Tab 关闭 | b:64704-64707, b:67549 | |
| scoreboard-pin | top-right | click 战况 button | opens pinned (`is-open is-pinned`); refresh rate 4 Hz | b:68864-68869, b:67654-67657 | |
| scoreboard-close-x | scoreboard header | click 关闭战况 X | closes (works pinned or not) | b:67550-67556 | |
| scoreboard-backdrop | scoreboard backdrop | pointerdown on backdrop | closes ONLY when pinned | b:67644-67647 | unpinned (Tab-held) ignores backdrop |
| scoreboard-esc | match | Escape while pinned | closes scoreboard (step 3 of Esc chain) | b:64713-64715 | |

## 14. Status panel + hover/tap tooltips (`IG`, tooltip system `M0`/`Q8` b:59827/59840)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| status-passive-tip | bottom-left status | hover/tap passive icon | passive tooltip (name + desc) | b:68577-68581 | |
| status-xp-tip | bottom-left status | hover/tap XP bar | tooltip: level, xp/next, "技能会自动升级" (confirms NO manual level-up) | b:68591-68600 | |
| status-stats-tip | bottom-left status | hover/tap stats block | full stat table (15 rows) + CDR cap / lifesteal notes | b:68620-68644 | |
| status-item-tip | bottom-left status | hover/tap an item slot | item tooltip (same as shop detail body) | b:68646-68650 | |
| status-buff-tip | bottom-left status | hover/tap a buff icon | tooltip: buff name, remaining seconds, stacks, description | b:68697-68712 | |
| status-gold-shop | bottom-left status | click gold/shop button | toggles shop open | b:68642-68645 | |
| tooltip-dismiss-any | anywhere | pointerdown outside tooltip /4.2 s timeout / Escape via `zi()` | tooltip closes | b:59840-59870, b:59872 | shared by all tooltips |

## 15. Passive HUD surfaces (display-only; included so tests know NOT to expect clicks)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| death-overlay | center | (system: player death) | grayscale backdrop, 你已阵亡, respawn countdown ring, killer/assist line, low-HP vignette, death tip; game-over closes shop/scoreboard | b:63574-63630, b:69141-69146 | NO clickable controls |
| channel-bar | center-bottom | (system: recall buff) | 回城中 bar with countdown | b:63672-63689 | |
| fps-chip | corner | settings.showFps | "N FPS" chip, color thresholds <28 / <50 | b:63690-63706 | |
| tips-strip-close | bottom tip strip | click X on 操作提示 strip | strip hides for good (localStorage `starfall.hud.tips.v1`="1") | b:63714-63740, b:63708 | otherwise auto-hides after 8 s |
| kill-feed | right under topbar | (system events) | transient kill rows, max 4 | b:66833-66870 | |
| announce-banner | center top | (system events) | big banner (victory/ace/epic...), `pointer-events:none` | b:64898-64910 | coach yields to it |
| toast-stack | center | (system) | warn/info/good toasts, dedupe by text, max 3 | b:63632-63668 | reject events -> reason text |

## 16. Tutorial coach / objective hints (`oG`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| coach-skip | guide card | click 跳过引导 | guide cleared, `tutorial` setting set false (persisted), toast 已关闭新手引导，可在设置里重新打开 | b:66534-66541, b:66679-66683 | skip callback in `oG` |
| coach-auto-advance | guide card | (system: player performs guided actions) | card advances, step dots fill, glow highlight moves between joystick/attack/s1/recall/shop; finish -> auto-disables tutorial setting | b:66736-66760, b:65923 (`tG` selectors) | cards themselves are `role=status`, not clickable |
| objective-chip | top center | (system) | 当前目标 chip text/tone swaps; gated by objectiveHints + banner yield | b:66629-66668 | `pointer-events:none` |

## 17. Result / victory-defeat screen (`QH`)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| result-again | result footer | click 再来一局, or Enter (when no focus-visible button holds focus) | 0.35 s close animation -> hero select (start="select"); music stops | b:63370-63377, b:63356-63364, b:77787-77789 | Enter guard `Xx` |
| result-title | result footer | click 返回主菜单, or Escape | -> title screen | b:63367-63376, b:63364, b:77789 | |
| result-item-tip | result rows | hover/tap item icons | item tooltip | b:63314-63320 | rows are static otherwise (KDA/CS/gold/damage bars/score/MVP badges) |
| result-autopause-off | result | (system) | first match with tutorial on auto-clears `tutorial` setting when result shows (if not autoplay) | b:77782-77785 | |

## 18. Runtime error / context-loss dialogs

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| error-resume | dialog 出了点状况 | click 继续 / 继续游戏 | closes dialog, clears error pause; hidden if loop already dead | b:77617-77631 | |
| error-restart | dialog 出了点状况 / 启动失败 | click 重新开始 | disposes session, aborts menu, clears app div, re-enters title (page reload if boot never completed) | b:77572-77592, b:77623-77626 | same code as `__moba.restart` |
| contextlost-recover | dialog 画面已中断 (webglcontextlost) | click 恢复画面 | renderer disposed + rebuilt from saved state, pause released | b:77283-77298 | sim kept paused meanwhile |
| contextlost-quit | same dialog | click 返回主菜单 | `{kind:"quit"}` -> title | b:77299-77305 | |

## 19. Window / document level

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| tab-hidden-autopause | browser tab | switch away from page mid-match | settings/pause dialog opens automatically (autoPause default on) -> sim paused | b:69105-69109 | HIGH impact for headless tests: hidden tab = paused game |
| tab-visible-clock | browser tab | return to visible tab | loop clock reset (no unpause by itself) | b:77256-77257 | |
| resize-rebuild | window | resize / orientationchange | renderer resize flag; minimap redraws on ResizeObserver | b:77253-77255, b:67258-67266 | |
| ui-sound-unlock | menu/HUD root | first pointerdown / keydown | audio context unlocked; hover/click sounds keyed by `data-sf-snd` | b:59691-59711 | |

## 20. URL / hash test rig (`Bq` b:77374, `Hq` b:77382)

Parser reads `location.search` first, then `location.hash` as fallback (`Hq(location.search, location.hash)` b:77536). Truthy rule `C1`: value not null and not `"0"/"false"/"off"` (b:77370-77373). Hash forms: `#k=v&...` parsed as query; `#demo` expands to `skipmenu=1&auto=1`; any other bare `#name` becomes `name=1` (b:77374-77381).

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| param-hero | URL | `?hero=panyue\|chijin\|xingli\|fengling\|yeque` | picks player hero (esp. with skipmenu); invalid value -> null -> default chijin | b:77390, b:77405, b:3610 | `kr` list |
| param-difficulty | URL | `?difficulty=easy\|normal\|hard` | sets bot difficulty; invalid -> null -> normal | b:77391, b:77406 | |
| param-seed | URL | `?seed=<number>` | `floor(abs(n))>>>0` becomes sim seed (deterministic runs); empty/invalid -> random `qq()` | b:77394-77401, b:77767 | |
| param-skipmenu | URL | `?skipmenu=1` (or `#demo`) | skips title+select; goes straight to loading with demo choice | b:77402, b:77817, b:77756-77759 | |
| param-auto | URL | `?auto=1` | autoPlay: bots control player hero; tutorial disabled; result does not clear tutorial | b:77403, b:77767-77769, b:77782 | |
| param-speed | URL | `?speed=<n>` | clamps 0.1..64 (default 1); >1 -> fast sim mode (maxSteps 30, budget 240 ms, no gap reset, game-over speed forced to 1) | b:77405-77411, b:77214-77226, b:77345 | no in-game speed button |
| param-quality | URL | `?quality=low\|medium\|high` | overrides saved quality setting for this session (`$q` overlay) | b:77392, b:77407, b:77665-77667 | invalid -> ignored |
| param-fps | URL | `?fps=1` | forces showFps on | b:77408 | |
| param-autobuy | URL | `?autobuy=0/1` | forces autoBuy on/off over saved value | b:77409 | |
| param-tutorial | URL | `?tutorial=0/1` | forces tutorial on/off | b:77410 | |
| param-hints | URL | `?hints=0/1` | forces objectiveHints on/off | b:77411 | |
| hash-demo | URL | `#demo` | equals skipmenu=1 + auto=1 | b:77377-77379 | |

## 21. `window.__moba` API surface (b:77694-77724, assigned b:77724)

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| api-phase | API | read `__moba.phase` | `"boot"` (init b:77542), `"menu"` (b:77759), `"loading"` (b:77080), `"match"` (b:77365), `"result"` (b:77782), `"unsupported"` (b:77803) | b:77695-77697 | phase is the primary screen-state assertion |
| api-state | API | read `__moba.state` | live sim state: `tick/time/units/heroes/teams/kills/wave/nextWaveIn/playerId/over/winner/endTime` | b:77698-77700, b:76566 | null outside battle |
| api-world | API | read `__moba.world` | sim instance: `command(playerId, cmd)`, `drainEvents()`, `getUnit`, `step` | b:76683-76690 | tests can inject commands directly |
| api-session | API | read `__moba.session` | `{config, world, state, renderer, hud, loop, stage, finished, setPause(src,bool), disposeHud(), halt(), dispose()}` | b:77348-77364 | `finished` resolves {kind:quit\|finished} |
| api-hud | API | `__moba.hud` | `setShopOpen(b)`, `setScoreboardOpen(b)`, `openSettings()`, `announce(key,team,unit,victim)`, `getInputMode()`, `setInputEnabled(b)`, `setProfiling(b)`, `coach.restartGuide()`, `coach.debug()`, `getProfile()` | b:69171-69200 | direct HUD drive without input |
| api-loop | API | `__moba.loop` | `Sq` loop: start/stop/resetClock, `speed`, `paused`, `isPaused`, frame/step counters | b:76807-76892, b:77187 | `session.setPause` gates it |
| api-renderer | API | `__moba.renderer` | `render/screenToGround/worldToScreen/pickUnit/setAim/setQuality/setCameraShake/snapCamera` (via host ct b:77176-77196) | b:77167-77196 | null outside battle |
| api-config | API | `__moba.config` | `{seed, playerHero, difficulty, autoPlay, autoBuy}` of current match | b:77105-77111 | |
| api-settings | API | `__moba.settings` | live merged settings object (mutated in place by update) | b:77713, b:77498-77520 | read-only for tests; use settings store for writes |
| api-params | API | `__moba.params` | parsed `Hq` result (see section 20) | b:77715 | |
| api-matches | API | `__moba.matches` | integer count of battles started this page load | b:77716, b:77761 | |
| api-errors | API | `__moba.errors` | array of error detail strings, cap 50, ResizeObserver-loop noise filtered | b:77717, b:77605-77612 | |
| api-restart | API | call `__moba.restart()` | dispose + abort + clear app + re-enter title (reload if boot incomplete) | b:77572-77592, b:77718 | |
| api-audio | API | `__moba.audio` | mixer: `setVolumes`, `setMusic`, `ui(key)`, `handleEvents` | b:77711 | |
| api-perf | API | `__moba.perf` | `y0` sampler: `fps`, `snapshot()` {sim/render/hud/audio/work p95...}, `reset()` | b:77437-77494, b:77712 | |

## 22. Out of scope by project ruling — platform additions to strip

These live in `index.html` and are NOT part of the game; the port must not reproduce them.

| id | surface | trigger | expected observable effect | evidence | notes / uncertainty |
|---|---|---|---|---|---|
| strip-comment-board | host page | comment widget UI (nickname, post, like) | posts to `/api/comments`, admin `/api/admin/comments/` | h:9560-10431 (`sf-community-style` 9560-9736, `sf-community-plugin` 9737-10431) | calls `window.__moba.audio.ui` for its own buttons; removing does not affect game |
| strip-track-beacon | host page | widget events | `POST /api/track` | h:9742 | |
| strip-visit-counters | host page | page load | vercount UV counter (`events.vercount.one`), sanwan.ai counters | h:9743+ | |
| strip-stats-beacon | host page | page load | hidden img `/stats?p=<path>` | h:10432 | |
| strip-nickname-store | host page | nickname entry | localStorage `starfall.nickname.v1` | h:9737+ | distinct from game's `starfall.lastChoice.v1` / `settings.v1` |

## 23. Verified ABSENT (checked in source; a test should assert these do NOT exist)

- No player ping / alert wheel: minimap pings are event-driven only (b:67303-67345); no ping command in `Aj` (b:75163).
- No wheel zoom, no camera hotkeys, no edge-pan: `setCameraPeek` callers are minimap only (b:67211-67230); camera otherwise follows hero (`snapCamera` b:77149).
- No manual skill level-up: XP tooltip states skills auto-upgrade (b:68591-68600); `Aj` has no level-up command.
- No mute button and no in-match speed button: only volume sliders (b:61872) and URL `speed` (b:77405).
- No chat, no surrender, no pause menu beyond the settings dialog.
- No tap-to-move / tap-to-attack on touch field: touch field pointerdown early-returns except joystick region (b:64588-64593) — MEDIUM confidence, verify.
- No middle-button function: field handler only branches on `button === 2` and `button === 0` (b:64594-64619).
- `stop` command exists in sim (b:75193) but is only issued by bots (b:69695), never by player UI.
