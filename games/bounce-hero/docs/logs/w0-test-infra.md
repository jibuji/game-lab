# w0 测试基建验证记录（2026-09-30）

结论先行：**bot 自动打完一局（30 波通关、3 星、rank 1）、7 张场景截图落盘、三轮运行控制台 0 报错**。过程中发现并上报 1 个游戏 bug（当天已被游戏侧修复）与 1 个 CDP 环境故障（已写入常见坑）。

## 0. 交付物

| 文件 | 说明 |
|---|---|
| `local/src/debug.js` | 新建：`window.__bh` 调试钩子（零依赖，动作走真实输入路径） |
| `local/src/main.js` | 仅 +2 行：import + `mountDebug(ctx, view, hud)` |
| `tools/bot.mjs` | 自动试玩机器人（CDP 驱动 `window.__bh`） |
| `tools/capture.mjs` | 场景截图取证 + 任意 URL 截图 |
| `tools/lib/cdp.mjs` | web-access CDP Proxy 客户端 + `wake()`（bringToFront） |
| `docs/testing.md` | 用法、API 清单、常见坑 |
| `docs/shots/w0-test/` | 7 张场景截图（PNG 原尺寸 2241x1115）+ manifest |
| `tools/out/*.jsonl` | bot 运行原始日志（smoke / bot-w0-full / bot-w0-win） |

环境：dev server `http://localhost:5173/`（vite，HTTP 200）；CDP 经 web-access proxy `http://localhost:3456`
（`node "C:\Users\T14P\.agents\skills\web-access\scripts\check-deps.mjs" --browser chrome` → `proxy: ready (Chrome)`，已加载 web-access skill 并遵循其指引）。

## 1. bot 实际打了一局（`整局可自动打` 证据）

命令：

```
node tools/bot.mjs --waves 0 --speed 4 --max-min 12 --log tools/out/bot-w0-win.jsonl
```

结果摘要（原文见 `tools/out/bot-w0-win.jsonl` 的 `summary` 行）：

```json
{ "stop": "win", "elapsedSec": 403, "actions": 37, "volleys": 37, "cardsPicked": 18,
  "final": { "phase": "win", "round": 33, "hp": 3700, "maxHp": 3700, "bestCombo": 32,
             "coins": 2680, "kills": 91, "dmg": 536891, "monsters": 0,
             "skills": { "rocket": 3, "power": 3, "crit": 3, "multi": 3, "freeze": 1, "blast": 1, "pierce": 1, "poison": 1 } },
  "result": { "cleared": true, "score": 26119, "stars": 3, "wave": 30, "best": true, "level": 1, "rank": 1 },
  "consoleErrors": [] }
```

state 快照序列（每波一条，`__bh.state()`，节选字段；完整 JSONL 在 `tools/out/bot-w0-win.jsonl`）：

| wave | phase | hp | monsters | ballsLeft | bestCombo | coins | kills |
|---|---|---|---|---|---|---|---|
| 1 | aim | 3700/3700 | 4 | 1 | 0 | 0 | 0 |
| 2 | aim | 3700/3700 | 5 | 2 | 1 | 20 | 1 |
| 3 | aim | 3700/3700 | 6 | 3 | 2 | 40 | 2 |
| 4 | cards | 3700/3700 | 6 | 4 | 3 | 115 | 5 |
| 5 | aim | 3700/3700 | 1 | 5 | 3 | 255 | 12 |
| 6 | aim | 3700/3700 | 2 | 6 | 3 | 265 | 13 |
| 7 | cards | 3700/3700 | 3 | 7 | 3 | 265 | 14 |
| 8 | aim | 3700/3700 | 4 | 8 | 7 | 315 | 17 |
| 9 | aim | 3700/3700 | 7 | 9 | 7 | 335 | 18 |
| 10 | cards | 3700/3700 | 6 | 10 | 13 | 430 | 22 |
| 11 | aim | 3700/3700 | 6 | 13 | 20 | 490 | 25 |
| 12 | cards | 3700/3700 | 4 | 14 | 20 | 880 | 31 |
| 13 | cards | 3700/3700 | 6 | 15 | 20 | 900 | 32 |
| 14 | aim | 3700/3700 | 7 | 16 | 20 | 940 | 34 |
| 15 | aim | 3700/3700 | 7 | 17 | 20 | 980 | 36 |
| 16 | cards | 3700/3700 | 5 | 18 | 20 | 1075 | 41 |
| 17 | aim | 3700/3700 | 7 | 21 | 20 | 1105 | 43 |
| 18 | aim | 3700/3700 | 8 | 22 | 20 | 1180 | 46 |
| 19 | cards | 3700/3700 | 9 | 23 | 20 | 1200 | 47 |
| 20 | aim | 3700/3700 | 2 | 24 | 22 | 1370 | 56 |
| 21 | aim | 3700/3700 | 5 | 25 | 24 | 1370 | 56 |
| 22 | cards | 3700/3700 | 8 | 26 | 24 | 1390 | 57 |
| 23 | cards | 3700/3700 | 6 | 27 | 27 | 1780 | 63 |
| 24 | aim | 3700/3700 | 8 | 28 | 27 | 1800 | 64 |
| 25 | cards | 3700/3700 | 10 | 29 | 27 | 1820 | 65 |
| 26 | aim | 3700/3700 | 10 | 32 | 27 | 1915 | 69 |
| 27 | aim | 3700/3700 | 12 | 33 | 27 | 1935 | 70 |
| 28 | cards | 3633/3700 | 5 | 34 | 32 | 2100 | 79 |
| 29 | aim | 3566/3700 | 5 | 35 | 32 | 2140 | 81 |
| 30 | aim | 3499/3700 | 4 | 36 | 32 | 2220 | 85 |
| 31 | cards | 3499/3700 | 2 | 37 | 32 | 2320 | 87 |
| 32 | aim | 3700/3700 | 3 | 38 | 32 | 2340 | 88 |
| 33 | cards | 3700/3700 | 1 | 39 | 32 | 2660 | 90 |

动作全走真实输入路径（`__bh.aimTo`/`fire`/`pickCard` → `ctx.pushInput` → `game.js onInput`）。JSONL 事件统计：
`snapshot` 38、`fire` 37、`pickCard` 18、`summary` 1、`eval-error` 1（08:53:03 一次瞬时 `/eval` 返回 `{"error":"Uncaught"}`，
bot 记录后 500ms 重试继续，未影响对局）。示例事件：

```json
{"event":"fire","target":{"id":"o199","kind":"green","x":1,"z":-4.5,"hpText":"330"},"result":{"ok":true,"phase":"fire","u":0.5276,"v":0.2452,"a":2.0108}}
{"event":"pickCard","i":1,"card":"rocket","result":{"ok":true,"lastPick":"rocket","phase":"aim"}}
```

另有冒烟运行（`tools/out/smoke.jsonl`）：3 波 / 3 volleys / 4 kills / 选 1 卡（crit），`consoleErrors: []`；
以及首次 30 波运行（`tools/out/bot-w0-full.jsonl`）：打到 wave 31 后按 `--waves 30` 停，该轮捕获到 §5 的 heal() bug。

## 2. 截图取证（≥5 张 ✅，实际 7 张）

命令：

```
node tools/capture.mjs --scenes start,aim,volley,hit,card,boss,gameover --out docs/shots/w0-test
```

输出（PNG 原尺寸 2241x1115，文件名带时间戳 + 场景标签；`manifest.json` 记录每张图截取时的 state 快照）：

| 文件（`docs/shots/w0-test/`） | 截取时 state | 画面（人工核验） |
|---|---|---|
| `20260930-171707_start.png` (357,797 B) | phase=aim round=1 hp=3700/3700 monsters=4 | 开局：两排怪 + 英雄 + HUD |
| `20260930-171707_aim.png` (378,767 B) | phase=aim round=1 hp=3700/3700 monsters=5 | 瞄准最下排怪，预览弹道虚线 + 枪管转向 |
| `20260930-171707_volley.png` (354,762 B) | phase=fire round=1 hp=3700/3700 monsters=4 | volley 飞行中（ballsLeft>0） |
| `20260930-171707_hit.png` (364,087 B) | phase=fire round=1 combo=1 monsters=3 | 首次命中瞬间：伤害数字「528」+ 金币爆点 |
| `20260930-171707_card.png` (222,028 B) | phase=cards round=4 cards=pierce+vigor+freeze | 「PICK A SKILL」三选一面板 + REROLL |
| `20260930-171707_boss.png` (409,487 B) | phase=aim round=10 boss=15300/15300 | 「⚠ BOSS INCOMING ⚠」+ BOSS 血条 15,300/15,300 |
| `20260930-171707_gameover.png` (213,888 B) | phase=over round=1 hp=0/3700 | 死亡：「REVIVE / SO CLOSE! / FREE REVIVE」结算面板 |

场景驱动方式：card 用 `__bh.forceWave(3)` 跳到第 3 波再打完一 volley（真实出卡流程）；boss 用 `__bh.forceWave(9)` 打完一 volley
（真实 BOSS 生成）；gameover 用 `__bh.setHp(0)` 后走真实 `gameOver` 判定（`nextRound: S.hp<=0 -> gameOver`）。
capture 全程 `consoleErrors=0`。

## 3. 控制台无报错 ✅

`__bh.errors()`（`debug.js` 从页面加载起收集 `console.error` / `window.onerror` / `unhandledrejection`）：

| 运行 | errors() |
|---|---|
| bot 冒烟 3 波（smoke.jsonl） | `[]` |
| bot 整局 33 波通关（bot-w0-win.jsonl） | `[]` |
| capture 7 场景（manifest.json `consoleErrors`） | `[]`（`consoleErrors=0 unique=[]`） |

## 4. 过程中发现的问题（发现即上报）

1. **游戏 bug（基建发现，当天已由游戏侧修复）**：首次 30 波运行捕获到 `console.error` 每帧刷屏
   `TypeError: Cannot create property 'x' on number '1' at setPath (tween.js:20) ... stepTweens (tween.js:40) ... ctx.tick (ctx.js:112) ... frame (main.js:30)`，
   连续 9s+（`__bh.errors()` 截取尾部 200 条，证据在 `tools/out/bot-w0-full.jsonl` 的 `summary.consoleErrors`）。
   根因：`heal()` 的回血柱对数字 `scale` 用 `"scale.x"` 点路径 tween，`tween.js setPath` 每帧抛错并卡死整个 tween 列表。
   **当天游戏侧已修复**：`scripts/game.js` heal() 行现为 `animate(ctx, ph, { scale: [0.3, 1.1, 0] }, ...)`（该行注释记录了这次故障）。
   修复后两轮运行（含整局）均 0 报错。⚠️ 修复在 `scripts/game.js`，非本基建改动（本基建禁改游戏逻辑）。
2. **CDP 远程调试授权弹窗**：17:00 前后 Chrome 弹出授权确认，未点「允许」期间所有 CDP WebSocket 握手挂起
   （TCP/HTTP 正常、WS 无响应，bot/capture 报 `wake(bringToFront) failed`、`/new` 超时）。
   `check-deps.mjs` 会提示「浏览器可能有授权弹窗，请点击『允许』」；点过后 `proxy: ready` 恢复（实测 ~20 分钟窗口）。
   已写入 `docs/testing.md` 常见坑 #8。
3. **隐藏 tab 不跑游戏**：proxy 新建 tab 是 `visibilityState:hidden`，Chrome 暂停 rAF → 游戏循环冻结（state 永远 `phase:null`）。
   工具已内置 `wake()`（`Page.bringToFront` + `Emulation.setFocusEmulationEnabled`，wsPath 从 `DevToolsActivePort` 发现）。
   已写入 `docs/testing.md` 常见坑 #1。

## 5. 已知限制 / 后续注意事项

- bot/capture 会把自建 tab 置前（必要），与其他 agent 的 CDP 工具或人工操作并行时会互相抢前台 —— **串行使用**。
- 整局运行约 6.7 分钟（speed 4）；`--speed` 越大越快但截图取证建议 1x（capture 内部已如此）。
- 一次瞬时 `/eval` 400 出现过 1 次（见 §1），bot 有重试；若高频需查 proxy。
- gameover 场景依赖 `__bh.setHp(0)`（调试钩子，非真实伤害路径），其余场景全部为真实输入/真实游戏流程。
- 截图尺寸 = 当前浏览器窗口视口（本次 2241x1115）；盲评对要求同尺寸时先统一窗口。
