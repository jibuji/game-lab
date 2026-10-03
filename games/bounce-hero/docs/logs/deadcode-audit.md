# 死代码审计报告（只取证，不删改）

- 审计范围：`local/public/cdn/`、`scripts/`、`local/src/`、根级平台文件、`docs/*.md` 引用
- 分支：`local`　HEAD：`b27ff4b`
- 盘面：`git status --porcelain` = ` M local/public/cdn/p10-r3/harness.html`、`?? .chrome-headless-lead/`、`?? out`
  （p10-r3 harness 相对 HEAD 是 modified，是别的 builder 在途改动，**本轮未碰**）
- 本轮**没有删除/修改任何文件**，唯一写入就是本文件。未执行任何 git 写命令，未启动/未结束任何 chrome 进程。

## ⚠️ 本轮最重要的一条：上一轮的"2 个死音效"结论是错的，34/34 全在用

上一轮用 `sound\(\s*(ctx|[A-Za-z]+)\s*,\s*["']([a-z0-9\-]+)` 找音效引用，
得出 `sfx-ball-hit-block-thwack.mp3` / `sfx-crit-hit-smack.mp3` 无引用。
实际 `scripts/game.js:1173` 是：

```js
if (R.t - R.lastHitSfx > 0.035) { R.lastHitSfx = R.t; sound(ctx, crit ? "crit-hit-smack" : "ball-hit-block-thwack", cp, Math.min(1.8, 0.9 + S.combo * ...
```

两个名字是**同一个三元表达式的两个分支**，正则要求音效名紧跟 `sound(ctx, ` 且是字面量，匹配不上 → 误判。
**本轮改用的方法不可能重犯这个错**（见 §方法说明）：先做全仓库字面量搜索（找到即证明"有引用"），
再逐个把 `scripts/game.js` 里的**原始整行**抠出来贴证据。拿到的是行，不是正则匹配结果。

---

## 结论速览

| 对象 | 判定 | 依据（可复核） | 建议动作 |
|---|---|---|---|
| `local/public/cdn/moodboard-toon-vibrant/` 34 个 mp3 | **运行时必需** | 34/34 全部在 `scripts/game.js` 有字面量出现，且每处都是 `sound(ctx, "<stem>", …)` 调用点（§A 逐条列行号） | 不要动 |
| `local/public/cdn/p10-r1/harness.html` | **仅工具与文档使用（建议保留）** | `docs/shots/p10-r1/render-tests.mjs:12` 硬编码 URL `http://localhost:5173/cdn/p10-r1/harness.html` | 不要删；要挪走而不是删（见 B 注） |
| `local/public/cdn/p10-r2/harness.html` | **仅工具与文档使用（建议保留）** | `docs/shots/p10-r2/render-bgm.mjs:11` 同上 | 同上 |
| `local/public/cdn/p10-r3/harness.html` | **仅工具与文档使用（建议保留）** | **8 个**取证脚本引用（r3/r4/r4b/r5 的 render-bgm.mjs、render-trace.mjs、debug-scenarios.mjs、probe-ms.mjs、render-r5.mjs、acf-lab.mjs） | 同上；且 `docs/bug-inventory.md` E6 待修项就挂在这文件 `:152` |
| `scripts/gen/{monster,board,barrier,pillar}.js` + `_box.js` | **运行时必需** | `local/src/geom.js:3-6` **静态 import**；`local/src/world.js:404-411` 再以**字符串路径**传给 `scriptedGroup()`；`local/src/debug.js:6` 又一次字符串引用 | **不是"一次性生成器"，绝对不要删** |
| `scripts/gen/hero.js` | **一次性生成器（建议保留）** | 不在运行时路径；但 `docs/shots/nan-fix/_crossref.mjs:11`、`_gen-node.mjs:7` **真的 import 它**，`docs/campaign.md:23` 记录它 | 留。删了会打断 nan-fix 取证链 |
| `scripts/lib/{board,cards,i18n,progress}.js` | **运行时必需** | 逐个有静态 import（§C 图） | 不要动 |
| `scripts/lib/data/{tuning,levels}.yml` | **运行时必需** | `scripts/game.js:5,7` 静态 import | 不要动 |
| `scripts/lib/data/player.yml` | **运行时必需** | `scripts/player.js:9`、`scripts/humanoid-locomotion.js:25` import | 随其消费者定 |
| `scripts/lib/data/world.yml` | **仅工具与文档使用（建议保留）** | 唯一引用者 `scripts/flat-starter-terrain.js:3`，而后者疑似孤儿（见下） | 与 terrain 决定一起裁 |
| `scripts/lib/data/camera.yml` | **疑似死文件（需人工确认）** | **全仓 0 个路径引用**；也不在 `scripts/architecture.json` 的 `scriptPaths` 里；内容只有 `eyeHeight: 1.6` | 全仓最强孤儿候选，但需 lead 确认平台是否按约定读它 |
| `scripts/{game,ui}.js`、`local/src/*.js` 全部 | **运行时必需** | vite 入口图（§C） | 不要动 |
| `templates/{camera,player}.js`、`ui/nametag.js` | **运行时必需（平台侧）** | `world.config.yaml:4,37,41` | 不要动 |
| `scripts/{arrival,lighting,look-default,camera}.js` | **运行时必需（平台侧）** | `world.config.yaml:9,5`、`places/main/config.yaml:10`、`templates/camera.js:3` | 不要动 |
| `scripts/player.js` | **疑似死文件（需人工确认）** | 仅 `architecture.json:95` 提到（且该文件自己把它列进 `probableOrphans`）；`templates/player.js` 的 `behavior` 指向的是 `scripts/game.js` | 需平台约定信息才能定 |
| `scripts/humanoid-locomotion.js` | **疑似死文件（需人工确认）** | `scripts/lib/data/player.yml:2` 那处是 **`#` 注释**，不是配置键；`architecture.json:96` 列为 probableOrphans | 同上 |
| `scripts/flat-starter-terrain.js` | **疑似死文件（需人工确认）** | `places/main/config.yaml:15` 是 `terrain: { kind: "off" }`，没有任何 terrain script 配置；`architecture.json:97` 列为 probableOrphans | 同上 |
| `scripts/grass.js` + `scripts/grass-look.js` | **疑似死文件（需人工确认）** | 只有彼此的**注释**互指 + `architecture.json:98`；`grass.js` 头注释声称"layer 在 places/main/config.yaml 里"，**但该文件里没有 layer/terrain 条目** | 同上 |
| `scripts/db.js` | **疑似死文件（需人工确认）** | 仅 `architecture.json` 提到；无任何 yaml 引用。像是平台按约定加载的排行榜 schema | 不要凭"无引用"就删 |
| `scripts/architecture.json` | **仅工具与文档使用（建议保留）** | 0 处代码引用，但它是平台生成的架构清单，**是本轮 C/D 两节主要证据来源** | 留 |
| `sim.js`（根级） | **无法判定** | `architecture.json` 写的是 `scripts/sim.js`（该路径不存在）；仓库里在根级；无任何引用者 | 需平台 world-program 加载约定 |
| `places/main/cells/x0z0.scene` | **无法判定** | 只有 `architecture.json:44` 提到 | 需平台 places 加载约定 |
| `docs/logs/P10-*.md` 里的 `audio.js:796` / `audio.js:765` 指针 | **文档陈旧（D2）**，且指向的修复**已完成** | 见 D2-1，**照着改会改错层** | 建议 lead 订正 |
| `world.facts.yaml` 里 1 个 png 路径 | **坏引用（D1，清单级）** | 该文件不在 `local/public/cdn/` | 见 D1-1 |
| `scripts/architecture.json` 里 4 条 scriptPaths | **坏引用（D1，陈旧清单级）** | 路径在盘上不存在 | 见 D1-2 |

---

## A 音频复核（34/34）

### 方法（报备）

1. **建立全仓文本语料**：递归收集 `.js .mjs .cjs .html .json .md .yaml .yml .txt .css .xml .ps1 .sh .bat .cmd .toml .ini .cfg .scene .ts`，
   排除 `node_modules/`、`.git/`、`.chrome-headless*/`、`local/dist/`、`.vite/`。
   结果 **1221 个文件 / 65,521,603 字节**（含 `scripts/`、`local/src/`、`local/index.html`、三个根 yaml、`tools/`、`docs/**` 含 `docs/shots/`）。
2. **子串碰撞自检**：先验证 34 个 stem 互不为子串（`fire-whoosh` vs `rocket-launch-whoosh` 这类）。结果 **0 碰撞**，
   所以"命中即真命中"，不会把 A 的引用误算成 B 的。
3. **字面量搜索**（`String.Contains`，非正则）：对每个 stem 记录命中文件与次数。
4. **反向取证**：对每个 stem，把 `scripts/game.js` 里命中的**原始整行**整行抠出来，确认它确实是 `sound(ctx, …)` 调用点，
   并记录三元/条件/变量等所有非字面量形态。**这是本轮与上一轮的关键差别 —— 证据是行，不是匹配结果。**

### 运行时链路（已逐段核实）

```
scripts/game.js:12    const SFX = (n) => `/cdn/moodboard-toon-vibrant/sfx-${n}.mp3`;
scripts/game.js:412   function sound(ctx, name, pos, pitch=1, volume=1) { out(ctx, "playSound", { clip: SFX(name), ... }); }
local/src/main.js:1   import { update, onInput } from "../../scripts/game.js";     ← 跨目录引用，不是"没被引用"
local/src/ctx.js:2    import { playClip, unlockAudio } from "./audio.js";
local/src/audio.js:122 const m = String(url).match(/sfx-([^/?#.]+)\.mp3/);        ← 从 URL 反解名字查 CLIP_DB
```

`scripts/game.js:12` 只做字符串拼接，**不枚举任何音效名**，所以"名字表"不在 URL 层；
名字表全在 `sound()` 的调用点 + `local/src/audio.js:26-91` 的 `CLIP_DB` / `CLIP_GROUP`。
本节下面这张表覆盖的是**调用点**。

### 逐个状态（34/34，`scripts/game.js` 行号）

| # | mp3 | `sound()` 调用点（game.js 行号） | 判定 |
|---|---|---|---|
| 1 | sfx-armor-pierce-zing.mp3 | 1096 | 运行时必需 |
| 2 | sfx-ball-hit-block-thwack.mp3 | **1173（三元 false 分支）** | 运行时必需 |
| 3 | sfx-ball-launch-pop.mp3 | 548, 1070, 1315 | 运行时必需 |
| 4 | sfx-ball-return-clack.mp3 | 1111 | 运行时必需 |
| 5 | sfx-boss-defeated-explosion-fanfare.mp3 | 570 | 运行时必需 |
| 6 | sfx-boss-monster-roar-arrival.mp3 | 531 | 运行时必需 |
| 7 | sfx-boss-monster-roar-short.mp3 | 537 | 运行时必需 |
| 8 | sfx-car-crash-bump.mp3 | 1329 | 运行时必需 |
| 9 | sfx-card-panel-whoosh.mp3 | 1397 | 运行时必需 |
| 10 | sfx-card-pick-powerup.mp3 | 1408, 1494 | 运行时必需 |
| 11 | sfx-card-shuffle.mp3 | 1533, 1534 | 运行时必需 |
| 12 | sfx-coin-collect-jingle.mp3 | 661 | 运行时必需 |
| 13 | sfx-combo-record-fanfare.mp3 | 1162 | 运行时必需 |
| 14 | sfx-combo-streak-chime.mp3 | 1138 | 运行时必需 |
| 15 | sfx-crit-hit-smack.mp3 | **1173（三元 true 分支）** | 运行时必需 |
| 16 | sfx-electric-zap.mp3 | 1245 | 运行时必需 |
| 17 | sfx-fire-whoosh.mp3 | 1279 | 运行时必需 |
| 18 | sfx-firework-pop-crackle.mp3 | 571, 1471, 1478 | 运行时必需 |
| 19 | sfx-game-over-sting.mp3 | 1416 | 运行时必需 |
| 20 | sfx-heal-sparkle-chime.mp3 | 1204, 1356, 1375 | 运行时必需 |
| 21 | sfx-hero-hurt-oof.mp3 | 1347 | 运行时必需 |
| 22 | sfx-ice-freeze-crackle.mp3 | 1228 | 运行时必需 |
| 23 | sfx-level-clear-victory-fanfare.mp3 | 1464 | 运行时必需 |
| 24 | sfx-magic-shield-up-shimmer.mp3 | 559 | 运行时必需 |
| 25 | sfx-monster-squish-pop.mp3 | 634 | 运行时必需 |
| 26 | sfx-mystery-box-powerup-sparkle.mp3 | 631 | 运行时必需 |
| 27 | sfx-perfect-clear-cheer-fanfare.mp3 | 1480 | 运行时必需 |
| 28 | sfx-poison-bubble.mp3 | 1284 | 运行时必需 |
| 29 | sfx-revive-power-surge-whoosh.mp3 | 1505 | 运行时必需 |
| 30 | sfx-rocket-launch-whoosh.mp3 | 669 | 运行时必需 |
| 31 | sfx-rows-step-thud.mp3 | 1304 | 运行时必需 |
| 32 | sfx-rubber-ball-tick-off-wall.mp3 | 1151 | 运行时必需 |
| 33 | sfx-small-explosion-boom.mp3 | 677, 1232 | 运行时必需 |
| 34 | sfx-soft-ui-click-tick.mp3 | 1549 | 运行时必需 |

**结论：34/34 全部在用，0 个死文件。上一轮报的两个"死音效"是误判，若删除会导致暴击命中音整个消失。**

补充事实（不改变结论）：
- `local/src/audio.js` 的 `CLIP_DB` 收录 **34** 条（32 条本地 + 补齐的 `ball-hit-block-thwack` / `crit-hit-smack`，
  见 `audio.js:59-61` 注释：本地化漏拷、已用官方文件回填）。**表条数与文件数一致，无"有文件无表项"的孤儿。**
- `world.facts.yaml` 只登记了 34 个里的 **20** 个 duration。这是清单不全，不是死文件 —— mp3 由 URL 直接加载，不走 facts 预取。
- `docs/shots/p10-r1/gen-missing-sfx.mjs` 就是当初补齐那两个音效的脚本，仍在（工具）。

---

## B public/cdn 其它目录（p10-r1 / p10-r2 / p10-r3）

三个目录各只有 1 个 `harness.html`，内容都是离线渲染测试台（`OfflineAudioContext` 跑真实 `audio.js` 混音路径）。
**判定依据是"有没有工具/文档在用"，不是"游戏有没有用"** —— 三个都在用。

| 文件 | 被谁引用（精确 URL 常量） | 判定 |
|---|---|---|
| `local/public/cdn/p10-r1/harness.html` | `docs/shots/p10-r1/render-tests.mjs:12` `const URL = "http://localhost:5173/cdn/p10-r1/harness.html";` | 仅工具与文档使用（建议保留） |
| `local/public/cdn/p10-r2/harness.html` | `docs/shots/p10-r2/render-bgm.mjs:11` | 仅工具与文档使用（建议保留） |
| `local/public/cdn/p10-r3/harness.html` | `docs/shots/p10-r3/render-bgm.mjs:11`、`p10-r3/probe-ms.mjs:5`、`p10-r4/render-bgm.mjs:11`、`p10-r4b/render-bgm.mjs:11`、`p10-r4b/render-trace.mjs:10`、`p10-r4b/debug-scenarios.mjs:12`、`p10-r5/render-r5.mjs:22`、`p10-r5/acf-lab.mjs:20` | 仅工具与文档使用（建议保留） |

### 三条补充事实

1. **测试基建，不是死文件。** `docs/logs/P10-r1.md:76` 自己写着"仅测试用"，`docs/testing.md` 是它们的说明书。
2. **p10-r3 尤其不该删。** `docs/bug-inventory.md` E6（状态 `待修`）的根因就写死在这文件 `:152`。
   本轮已核实：全文件**唯一**一处 `Math.random()` 就在第 152 行，且位于 `mixedBurst` 场景内（147-160 行块）——
   **文档完全准确**。删掉 harness，E6 就失去取证载体。
3. **但它们确实被 `local/dist/` 带出去了**（实测）：
   ```
   local/dist/cdn/p10-r1/harness.html   10184 bytes
   local/dist/cdn/p10-r2/harness.html    8872 bytes
   local/dist/cdn/p10-r3/harness.html   10975 bytes
   ```
   因为 `vite.config.js` 的 `root` 是 `local/`，`public/**` 原样拷进 `dist/`。
   `docs/logs/P10-r1.md:133` 早就提过"若 `cdn/**` 会同步到 spawn 世界资产，下轮记得剔除（或挪走）"，一直没做。
   → **正确动作是"挪到 `public/` 之外 + 把 URL 改掉"，不是删。** 挪动会同时改 10 个 .mjs 脚本的 URL 常量，
   属于会引入 bug 的改动，本轮不做，交 lead 裁定。

---

## C 源码文件

### C-1 vite 运行时导入图（本仓库 `local/` 跑起来的部分）

```
local/index.html:76          <script type="module" src="/src/main.js">
local/src/main.js:1-5        → ../../scripts/game.js, ./ctx.js, ./world.js, ./hud.js, ./debug.js
local/src/ctx.js:1-3         → ./tween.js, ./audio.js, ./store.js
local/src/world.js:1-5       → three, ../../scripts/lib/board.js, ./color.js, ./geom.js, ./fx.js
local/src/geom.js:1-6        → three, ./color.js,
                               ../../scripts/gen/monster.js   (geometry as monsterGeo)
                               ../../scripts/gen/board.js     (geometry as boardGeo)
                               ../../scripts/gen/barrier.js   (geometry as barrierGeo)
                               ../../scripts/gen/pillar.js    (geometry as pillarGeo)
local/src/hud.js:1-2         → ../../scripts/ui.js, ../../scripts/lib/board.js
local/src/debug.js:4         → ../../scripts/lib/board.js
local/src/fx.js:1            → three
local/src/color.js:1         → three
scripts/game.js:3-7,10       → ./lib/i18n.js, ./lib/board.js, ./lib/data/tuning.yml,
                               ./lib/cards.js, ./lib/data/levels.yml, builtin/tween(→local/src/tween.js)
scripts/ui.js:4-7            → ./lib/board.js, ./lib/cards.js, ./lib/progress.js, ./lib/i18n.js
```

`local/vite.config.js:10-14` 的 `resolve.alias` **只**把 `builtin/tween` 指到 `local/src/tween.js`。已核实。

### C-2 ★ `scripts/gen/` 是运行时必需的，不是"一次性生成器"

任务提示要求"特别区分 gen/lib 是一次性生成器"。**实测结论相反**，必须写清：

`gen/{monster,board,barrier,pillar}.js` 有**两条并行的运行时引用路径**：

1. **静态 import**：`local/src/geom.js:3-6` → 再经 `geom.js:8-13` 的 `SCRIPTS` 表以字符串键 `"scripts/gen/*.js"` 暴露。
2. **字符串路径**：`local/src/world.js:404-411` 直接写
   `scenery.add(scriptedGroup("scripts/gen/board.js"))` / `"scripts/gen/barrier.js"` / `"scripts/gen/pillar.js"`；
   `local/src/debug.js:6` `const MONSTER_SCRIPT = "scripts/gen/monster.js";`

`_box.js` 是它们共同依赖的图元库（`gen/{barrier,board,hero,monster,pillar}.js` 全部 `import ... from "./_box.js"`）。

→ 删 `gen/` = **整页白屏**。这一条正好又是"正则搜不到就以为没引用"的反面教材：
`world.js` 里根本没有 `import ... gen/pillar.js`，只有字符串字面量路径，任何 import 正则都搜不到。

`scripts/gen/hero.js` 是 `gen/` 里**唯一**不在运行时路径上的（`geom.js` 没引它、`world.js` 没引它）。
但它被 nan-fix 取证脚本真的 import 着 → **一次性生成器（建议保留）**。

### C-3 平台侧引用（走 yaml，不走 import）

| 引用者 | 指向 |
|---|---|
| `world.config.yaml:4` | `camera: templates/camera.js#camera` |
| `world.config.yaml:5` | `lighting: scripts/lighting.js` |
| `world.config.yaml:9` | `engine.behaviors: [scripts/arrival.js]` |
| `world.config.yaml:37` | `player: templates/player.js#player` |
| `world.config.yaml:39` | `ui.render: scripts/ui.js` |
| `world.config.yaml:41` | `nametag: ui/nametag.js` |
| `templates/camera.js:3` | `behavior: ["scripts/camera.js"]` |
| `templates/player.js:3` | `behavior: ["scripts/game.js"]` |
| `places/main/config.yaml:10` | `atmosphere.look.script: scripts/look-default.js` |

→ `scripts/{arrival,camera,lighting,look-default}.js`、`templates/{camera,player}.js`、`ui/nametag.js`
都是**运行时必需（平台侧）**。

### C-4 疑似孤儿（`architecture.json` 的 `probableOrphans` 与我的独立扫描互相印证）

`scripts/architecture.json:93-99` 是一份平台生成的清单，`updatedAt: 2026-09-30T03:47:14Z`，
里面已经列了 5 条 probableOrphans。我用**独立的路径 token 扫描**重跑了一遍，结论一致：

| 文件 | 我的独立扫描结果 | 与 architecture.json 一致？ |
|---|---|---|
| `scripts/gen/hero.js` | 仅 `docs/shots/nan-fix/_crossref.mjs:11`、`_gen-node.mjs:7`、`docs/campaign.md:23` | 一致（但那两处是真 import → 建议保留） |
| `scripts/player.js` | 仅 `architecture.json:27,95`（清单自述） | 一致 |
| `scripts/humanoid-locomotion.js` | `scripts/lib/data/player.yml:2` 是 **`#` 注释**，不是配置键；其余仅 `architecture.json` | 一致（且比清单更确定：那处引用是注释） |
| `scripts/flat-starter-terrain.js` | 仅 `architecture.json:10,97` | 一致（`places/main/config.yaml:15` 是 `terrain: { kind: "off" }`） |
| `scripts/grass.js` + `grass-look.js` | 只有彼此的**注释**互指 + `architecture.json` | 一致（`grass.js` 头注释说 layer 在 `places/main/config.yaml`，但该文件里没有 layer/terrain 条目） |

另外两条**不在** architecture.json 清单里的：

- **`scripts/lib/data/camera.yml`** — 全仓 0 个路径引用，连 `architecture.json` 的 `scriptPaths` 都没列它。
  内容仅 `eyeHeight: 1.6`。同目录的 `tuning.yml`/`levels.yml`/`player.yml`/`world.yml` 都至少有一个真实引用者。
  **本轮全仓最强孤儿候选。**
- **`scripts/db.js`** — 仅 `architecture.json` 提到，无任何 yaml 引用。
  但它导出 `migrate(sql)` 建排行榜表，`architecture.json:51` 说 `game.js` 会提交/查询。
  这是典型的"平台按约定加载"，**不能凭"无引用"判死**。

> 判定用词一律落到 `疑似死文件（需人工确认）`。理由见 §我无法判定的 第 4 条。

---

## D 错误引用

### D1 会导致运行失败的坏引用

**D1-1　`world.facts.yaml` 指向一个不存在的文件**

```
world.facts.yaml:26   "/cdn/value.d595fba299ad27cae4d0ce7ee3c5be133876b5641b8057b685075400f494b827.png": {sprite2d: {...}}
```
`local/public/cdn/` 上实际只有：
```
value.0cb315f9ebacf5cbec3cddaaefa7608182b680fce150b0340fcd9c5d6b76b5e8.png   ← facts 里有
value.e612f29bc6f7a7612bb957e1c5e024f530815cce6c3c0900a19f74fe6d2a7959.png   ← facts 里有
```
→ **3 条登记，2 条存在，1 条缺失。**
当前**不会**在运行时 404（全仓没有任何代码引用那个 hash），但若平台按 facts 清单预取/校验 sprite2d 就会失败。
判定：坏引用（清单级），严重度低，**需 lead 确认是"文件被删未清清单"还是"清单来自远端、本地本就不该有"**。

**D1-2　`scripts/architecture.json` 的 `scriptPaths` 有 4 条路径在盘上不存在**

| architecture.json 写的 | 盘上实际 |
|---|---|
| `scripts/sim.js`（:28） | `sim.js`（根级） |
| `scripts/templates/camera.js`（:29） | `templates/camera.js` |
| `scripts/templates/player.js`（:30） | `templates/player.js` |
| `scripts/ui/nametag.js`（:32） | `ui/nametag.js` |

→ 有人把 `scripts/{sim.js,templates/,ui/}` 挪到了根级，但清单没跟着更新。
只有当某个工具读 `architecture.json` 并按路径解析文件时才会失败（当前仓内没找到这种工具）。
判定：坏引用（陈旧清单级）。

**D1-3（备注，非当前 bug）　`builtin/*` 模块只有 `builtin/tween` 有别名**

以下文件 import 了 vite 侧**无法解析**的 specifier：
```
scripts/lighting.js:6              from "builtin/tsl"
scripts/grass-look.js:13-15        from "builtin/tsl" / "builtin/lighting" / "builtin/three"
scripts/humanoid-locomotion.js:26  from 'builtin/math'
scripts/look-default.js:9          from 'builtin/postfx'
```
`local/vite.config.js:10-14` 只 alias 了 `builtin/tween`。
**当前这些文件都不在 vite 图里**（见 C-1），所以构建不受影响。
但任何人一旦把它们 import 进 `local/src/`，构建会立刻失败。
判定：架构事实，不是当前缺陷。**别把这几个文件"顺手接进 vite"**。

### D2 仅文档陈旧（行号 / hash / 结论漂移）

**★ D2-1　`audio.js:796` 和 `audio.js:765` 两个指针都已漂移，且它们说的修复 R5 已经做完了**
**——照着改会改错层。这是本轮最值得 lead 处理的一条。**

文档原话（多处重复）：
- `docs/command-log.md:287`：「**下一任要把①做到达标，就是这一行**」（指 `audio.js:796` 的 `p.linearRampToValueAtTime(0.0001, t+dur)`）
- `docs/command-log.md:316`：`docs/progress.md:13`：`docs/logs/P10-r4b.md:186,200,384,409`
- `docs/critic-trials/P10-audio-critic.md:398,506,511,539`（指 `audio.js:762-767` 是 `airBed()`，含 `b * 4 * STEP_T`）

盘上实测（当前工作区）：
```
audio.js:803   function airBed(t, dur)   ← airBed 现在在这里
audio.js:820     else p.linearRampToValueAtTime(v, t + b * STEPS_BAR * STEP_T);   ← 已修，注释 816-818 解释了原 bug
audio.js:827     p.linearRampToValueAtTime(Math.max(G.airBed * BAR_PLAN[0][8] * BGM_TRIM, 0.0002), t + dur);
                 ↑ 已修：不再拉到 0.0001，改拉回循环起点值；注释 822-826 明说这就是 R5 靶1
```
而文档指的：
```
audio.js:765   g.gain.exponentialRampToValueAtTime(pk, t + 0.55);   ← 这是 pad 层，不是 airBed
audio.js:796   g.gain.exponentialRampToValueAtTime(0.0001, t + dur); ← 这也是 pad 层（G.padHiss），不是 airBed
```
→ **796/765 现在落在 pad 层上。若按 command-log.md:287 去改 796，会动到 pad 的收尾斜坡，把一个已经修好的东西改坏。**
→ 另：文档把 796 描述成 `linearRampToValueAtTime`，实际是 `exponentialRampToValueAtTime`；airBed 那处（827）才是 `linearRampToValueAtTime`。

**D2-2　`docs/command-log.md:611` 的陈述与事实相反**

原文：「P10-R3 已把 `local/public/cdn/p10-r3/harness.html` 这个测试台从 cdn 资产目录里清掉」。
事实：文件还在，且被 **8 个** .mjs 取证脚本引用（§B）。该陈述**不成立**，且按它行事会删掉活跃测试基建。

**D2-3　已核实为「准确」的指针（lead 可放心引用，不必重新核）**

| 文档出处 | 声称 | 实测 | 结论 |
|---|---|---|---|
| `docs/lead-notes.md:6` | `scripts/game.js:1173` 是三元命中音效 | 完全一致 | ✅ 准确 |
| `docs/lead-notes.md:80` | `scripts/ui.js:1072` 每枚金币调两次 `Math.random`；`game.js` 里一个都没有 | `ui.js:1072` 确有 2 次；`game.js` 全文 `Math.random` 计数 **0** | ✅ 准确 |
| `docs/cross-piece-backlog.md:8` / `command-log.md:343` / `P1-r4.md:78,84,297` | `mesh.receiveShadow = true` 在 `geom.js:76/122`，`world.js` 从没写过 | `geom.js:76` 与 `geom.js:122` **两行都是** `mesh.receiveShadow = true;`；`world.js` 无此行 | ✅ 准确 |
| `docs/bug-inventory.md` E6 | `p10-r3/harness.html:152` 的 `Math.random()` 致 SFX 不可复现 | 该文件**唯一** `Math.random()` 就在 152 行，且在 `mixedBurst` 场景内 | ✅ 准确 |
| `docs/logs/P4-r9.md:430` | `local/src/geom.js` sha256 = `3FA602…E4EA8E7A` | `Get-FileHash` 实测**完全一致** | ✅ 准确 |

（`docs/logs/P4-r4.md:69`、`P10-r5.md:12`、`P12-r1.md:357` 提到 p10-r3 harness 相对 HEAD 为 modified —— 与本轮 `git status` 一致，✅ 准确。）

### D3 模板字符串反引号隐患（F4 复核）

**任务要求实际 grep 一遍，我做了三层，结论：当前没有残留反引号缺陷。**

**第 1 层｜奇偶性 + 语法**：`scripts/` + `local/src/` 共 34 个 `.js`，反引号计数全部为偶；`node --check` 全部 `OK`。

**第 2 层｜定位 `ui.js` 里每个反引号**（这是 F4 真正担心的那一段）：

`ui.js` 1..365 行区间内，反引号只出现在 6 行：
```
line 60,61,62,63,64   各 2 个  ← SVG helper 模板（trophySvg / helpQSvg / crownSvg / closeGlyph / G）
line 66               1 个    ← const CSS = `  开
line 322              1 个    ← </style>`;            闭
line 325              4 个    ← 在 // 注释里（--plate-ring 说明），惰性字符
```
→ **66 与 322 之间没有任何反引号。**

**第 3 层｜直接抽取 `CSS` 模板字面量做结构校验**（F4 指认的具体构造）：
```
覆盖行号      66..322
长度          27627 字符
开头          '<style>'   ✓
结尾          '</style>'  ✓
花括号        { = 144 , } = 144  → 平衡 ✓
内部反引号    0           ✓   ← 截断在结构上不可能发生
内部 ${       5 处（CSS 变量回退 / RAIL token），全部闭合
```
→ **`scripts/ui.js` 的 CSS 块完好。** F4 描述的"注释里一个反引号截断模板字符串"这一具体形态**当前不存在**。

**其余文件的反引号**：
- `scripts/grass.js`（6 个）、`scripts/humanoid-locomotion.js`（8 个）：**全部位于 `//` 行注释内**，惰性字符，无模板字面量。
- `local/src/fx.js`(58)、`world.js`(38)、`game.js`(200)、`ui.js`(302)：绝大多数是 FX DSL / HTML 模板。

**⚠️ 我主动丢弃了一条证据**：我另外写了一个递归词法分析器想把每个模板字面量的开闭配对全部列出来。
它在 `ui.js` 上给出 `open=145 / close=143 / unterminated=2`，指向 925 与 1079 行。
**我读了这 1074-1080 行的源码**（`c.animate([...])` 里的 `{ transform: \`translate(${sx - 10}px,…)\`, … }`），
**每一行都是格式良好的单行模板字面量**；`925` 行也是一条正常的多行 `html +=` 模板。
结论：**是我那个分析器自己跑偏了**（在某个更早的位置丢了同步）。
按"宁可报无法判定也不要报错结论"，**我把这个工具的判决整条作废，不作为发现上报**，只保留上面三层可人工复核的结论。

**仍然无法判定的部分**：F4 明确说过"`node --check` 通过 ≠ 安全，浏览器整页白屏而 Node 却通过"。
本轮**没有真开页面**（本轮不启动/不结束 chrome），所以我只能证明**静态上没有可截断模板字符串的反引号**，
**不能证明页面渲染正常**。这一条进 §我无法判定的 第 6 条。

---

## 我无法判定的

| # | 问题 | 卡在哪 | 需要什么信息 |
|---|---|---|---|
| 1 | `sim.js` 该在根级还是 `scripts/sim.js`？ | `architecture.json:28,62` 说 `scripts/sim.js`，盘上是根级 `sim.js`，无任何引用者。两种位置我都没法从仓内证明哪个对 | 平台 world program（`export const cadence` / `export function tick`）的加载路径约定 |
| 2 | `places/main/cells/x0z0.scene` 是否真被加载？ | 只有 `architecture.json:44` 提到；没有 js/yaml 引用它 | 平台 places/cells 的约定加载规则 |
| 3 | `scripts/db.js` 是否被加载？ | 无任何 yaml 引用；但 `architecture.json:51` 说 game.js 会提交/查询它建的表 | 同上，schema 类脚本的约定位置 |
| 4 | `scripts/player.js`、`humanoid-locomotion.js`、`flat-starter-terrain.js`、`grass.js`、`grass-look.js`、`lib/data/camera.yml` 是不是真的死？ | **穷举不完。** 平台可能按固定文件名/目录约定隐式加载（`db.js`/`sim.js`/`player.js` 都是这类惯例名），这类隐式约定在本仓库内**没有任何声明文件可查**。我只能证明"没有显式引用"，证不了"平台不会加载" | 平台的 script 加载约定文档 / 编辑器 `world.config.yaml` 的 schema 里"未声明即不加载"这条是否成立 |
| 5 | `builtin/tsl` `builtin/lighting` `builtin/three` `builtin/math` `builtin/postfx` 由谁提供？ | 这 5 个 specifier 在本仓库无实现也无别名 | 平台内置模块清单 |
| 6 | 页面现在能不能真起来（白屏风险）？ | F4 要求真开页面；本轮禁止启动/结束 chrome，我只做了静态反引号核对 | 跑 `node docs/shots/p9-r6/_boot-check.mjs`（文件已确认存在） |
| 7 | `world.assets.yaml` 里 14 个远程资产（jpeg/mp4/png）本地该不该有？ | 它们带 `uploadedAt`/`bytes`，看起来是**远端平台 CDN 的上传记录**，不是本地文件清单。本地一个都没有。删/留都不该由我定 | 这份 yaml 的语义（远端上传日志 vs 本地资产清单） |
| 8 | `local/dist/` 是当前构建产物还是陈旧产物？ | 目录存在且已含 3 个 harness；我没有跑 `npm run build`，也没有删它 | 需要 lead 指定是否重跑构建 |

---

## 方法说明（每条判定是怎么证的）

### 通用原则

> **证明"有引用"只需找到任意一处字符串出现；证明"无引用"需要穷举所有可能的引用路径；穷举不了就不下"死文件"的结论。**

本报告里所有 `运行时必需` / `仅工具与文档使用` / `一次性生成器` 三档判定，
**依据方向都是"找到了引用"**，不是"没搜到"。所有 `疑似死文件（需人工确认）` 都在 §我无法判定的 里有对应缺口。

### 各节具体手段

| 判定类型 | 手段 | 为什么这个手段可靠 / 不可靠 |
|---|---|---|
| A 音频"在用" | 全仓 1221 文件字面量搜索 + **把 `scripts/game.js` 命中行整行抠出** | 可靠。证据是原始行，能直接看出三元/变量/模板等所有形态。**上一轮失败正是因为只信正则匹配结果、没看行** |
| A 音频"无引用" | —— | **本轮没有对任何音效下这个结论**，因为不需要：34/34 都找到了 |
| 子串误命中 | 先自检 34 个 stem 互不为子串（结果 0 碰撞） | 可靠。排除了"命中 A 其实是 B" |
| B harness"在用" | `Select-String` 搜字面量 `/cdn/p10-rN/harness.html`，只保留**前面带路径分隔符**的 token | 可靠。这些是 `.mjs` 里的 URL 常量，不可能误命中 |
| B harness"该不该删" | 交叉核对 `docs/bug-inventory.md` E6、`docs/logs/P10-*.md` 的用途声明 | 可靠。判断依据是"有没有工具/文档在用" |
| C import 图 | 逐文件读 `import ... from` / `require(` / `import(` 首行 | 可靠。**但只覆盖 import 语法** —— 所以我额外做了字符串路径扫描 |
| C 字符串路径引用 | 独立扫 `scenery.add(scriptedGroup("…"))` 这类**字符串字面量路径** | 可靠。这正是 `world.js:404-411` 引用 `gen/*` 的方式，任何 import 正则都看不到 |
| C yaml 引用 | 逐行读 `world.config.yaml`、`world.assets.yaml`、`world.facts.yaml`、`places/main/config.yaml` | 可靠 |
| C 孤儿判定 | 严格路径 token 扫描（要求 token 内含路径分隔符、排除自身路径），与 `architecture.json:93-99` 的 `probableOrphans` 交叉印证 | **不可靠之处已显式承认**：隐式约定穷举不了，所以只给"疑似"不给"死" |
| D2 行号核对 | 对每条行号断言，`Read` 那一行并贴原文；hash 用 `Get-FileHash` 实测 | 可靠 |
| D3 反引号 | 三层：奇偶+`node --check` → 逐行定位反引号 → **直接抽取 `CSS` 字面量做结构校验** | 第 1、2、3 层可靠。**第 4 层（自写词法分析器）不可靠，已主动作废并说明原因** |

### 本轮没做的事（按指令）

- 未删除、未修改任何文件（唯一写入：本文件）
- 未执行任何 git 写命令（`add`/`commit`/`checkout`/`restore`/`stash`）；只用了 `status` / `log` / `rev-parse`
- 未启动、未结束任何 `chrome.exe`（因此 D3 的"真开页面"这一环未做，已列入无法判定）
