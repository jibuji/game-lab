# Bounce Hero 打磨战役（campaign）

目标：本地 Three.js 版（本仓库，`local` 分支）在手感、反馈、画面、音效、成长节奏上**达到或超过**对标品 <https://www.spawn.co/@buji/bounce-hero/play>（不含右侧 data-rail-column 平台功能）。最终判据：每个 piece 的 fresh-context 严厉 critic 在 **blind side-by-side** 对比后都 utterly wowed。零 spawn.co 运行时依赖。

## 运行与验证

- 开发服务器：`cd local && npx vite --port 5173` → <http://localhost:5173/>（手机真机经局域网 IP 亦可访问）。
- 浏览器自动化：必须加载 `web-access` skill 并遵循指引（CDP proxy `http://localhost:3456`，浏览器 Chrome，`check-deps.mjs --browser chrome`）。截图：`/screenshot?target=ID&file=路径`。用 `/eval` 驱动 `window.__bh` 调试钩子与合成指针事件。
- 测试基建细节见 `docs/testing.md`；对标品取материал见 `docs/reference/`。
- **证据规则**：任何「完成/改进」声明必须附证据（截图、对比图、控制台无报错输出、试玩记录）。无证据 = 未完成。

## Pieces（每个都能独立改进、独立评判）

| id | piece | 范围 | 主要写入面 |
|----|-------|------|-----------|
| P1 | 瞄准与弹道预览 | 瞄准手感、拖拽延迟、轨迹虚线、枪口跟随、触屏/鼠标一致性 | `scripts/game.js`（aim 区）、`scripts/ui.js`（aim 线 DOM）、`local/src/world.js`（aim 线渲染） |
| P2 | 弹球物理与连弹 | 飞行、弹墙、连撞、回收、拖尾、volley 节奏 | `scripts/game.js`（ball 区）、`local/src/world.js`（球渲染） |
| P3 | 怪物与网格节奏 | 出怪、血条名牌、下移、撞人、Boss、波次节奏 | `scripts/game.js`（spawn/step 区）、`scripts/gen/monster.js`、`scripts/gen/_box.js` |
| P4 | 命中反馈 | 粒子、伤害数字、顿帧、震屏、慢动作、击杀爆浆 | `local/src/fx.js`、`scripts/game.js`（fx 常量与反馈调用）、`local/src/ctx.js` |
| P5 | 成长卡与数值 | 技能卡池、金币经济、升级节奏、难度曲线 | `scripts/game.js`（card 区）、`scripts/lib/cards.js`、`scripts/lib/data/*.yml`、`scripts/ui.js`（卡 UI） |
| P6 | 结束/复活/关卡流转 | 失败、复活、通关、星级、选关、存档 | `scripts/game.js`（over/revive/win 区）、`scripts/ui.js`（结算/选关界面）、`local/src/store.js` |
| P7 | 场景美术与镜头 | 棋盘、围墙、背景、光照、阴影、镜头取景 | `local/src/world.js`（灯光/镜头/布景）、`scripts/gen/board.js`、`barrier.js`、`pillar.js`、`scripts/lib/board.js`（cameraPose）、`local/src/color.js` |
| P8 | 英雄表现 | 英雄卡、枪、朝向动画、受伤/死亡/复活反应 | `scripts/gen/hero.js`、`local/src/world.js`（hero 节点）、`scripts/game.js`（hero 常量） |
| P9 | HUD 与界面 | 顶栏、血量、金币、连击、波次横幅、Boss 血条、帮助、语言开关 | `scripts/ui.js`、`local/src/hud.js`、`local/index.html` |
| P10 | 音效与音乐 | 全部 SFX 本地、音高/音量/层叠、背景音乐 | `local/src/audio.js`、`local/public/cdn/`、`scripts/game.js`（sound 调用） |
| P11 | 手机适配与性能 | 触屏、安全区、横竖屏、帧率、发热 | `local/src/main.js`、`local/src/world.js`、`local/index.html` |

架构速览：`scripts/game.js` 是全部游戏逻辑（含 fx 粒子 DSL 脚本、音效触发、瞄准解算）；`local/src/ctx.js` 是引擎垫片（emit→音效/粒子/震屏/顿帧）；`local/src/world.js` 把 ctx.objects 渲染成 Three.js 场景；`scripts/ui.js` 渲染 DOM HUD；`local/src/fx.js` 跑粒子 DSL；`scripts/gen/*.js` 是几何生成器；`scripts/lib/data/*.yml` 是数值。

共享文件（`scripts/game.js`、`local/src/world.js`、`local/src/hud.js`）多人要动时：只改自己 piece 的函数/区域，改前先 read，遇到 FS_STALE_VERSION 就重读重试。写入面重叠是协调信号，不是锁。

## 工作流（每 piece /loop）

1. **builder**（就某个 piece 的一轮）：读 `docs/reference/notes.md` 与自己的历史日志 → 真玩自己负责的部分 → 修「最大差距」→ 自测取证 → 写日志 `docs/logs/<piece>-r<N>.md`（干了什么、为什么、证据路径、自认剩余风险）。绝不改别的 piece 的区域。
2. **critic**（fresh context，绝不读 builder 日志与总结）：真玩运行中的游戏（自己开浏览器、自己操作），对照 `docs/reference/` 里对标品的实拍材料做 **blind side-by-side**：lead 提供 A/B 两张匿名截图对（顺序随机），critic 必须先盲判「哪个更好、好在哪」，再给出**单一最大差距**。只要判「对标品更好」或「不够 wow」，该 piece 就回 builder 修（下一轮只修 critic 给的 single biggest gap）。
3. 每轮结束 lead 更新 `docs/progress.md` 与 `local/public/progress.html`，并 git commit。
4. **major wave 之间**：spawn 一个 fresh 整体评审 agent，完整玩通整个游戏（开局→打一波→选卡→Boss→死/通关），判「整体是否一个 coherent、爽快的东西」，列出全局 top 差距，重新排 piece 优先级。

## 判定标准（critic 通用）

- 盲评问题固定为：「这两组画面/这段体验，哪个更好？好在哪？」不透露来源。
- **防幻觉条款（干跑血泪教训）**：critic 必须先分步输出「对每张图的客观描述」（里面有什么物体/UI/文字/颜色），再做判断；lead 会把描述与真实图像核对，描述失实的整份判定作废重跑。critic 报告里引用的任何画面文字必须是图里真实存在的。
- **read_image 预览故障校验（2026-09-30 shot-audit 教训）**：read_image 的预览附件可能「错位/粘滞」（不同文件显示同一画面、与文件真实内容矛盾）。critic 若对描述无把握或两图描述高度可疑相似，必须用**只读像素统计**校验「内容↔文件」绑定（尺寸、特定颜色像素、文字行存在性、分区饱和度），以文件真实内容为准作判断，并在报告里注明校验方法。
- **控制台关键字验收必须 `-CaseSensitive`（2026-09-30 NaN 教训）**：PowerShell `Select-String` 默认**不区分大小写**，用它查 `NaN`/`Error` 等关键字会命中路径名（如目录 `nan-fix`）造成**假阴性**。口径：`Select-String "关键字" -CaseSensitive`，且以 capture 输出里 `consoleErrors=N unique=[...]` 那一整行为准（长 JSON 没换行，全在该行内）。
- **视觉结论必须由实测属性确认（2026-09-30 波次读数教训）**：critic 与 lead 对「两款字体两种描边」的目视描述，被 builder 的属性实测推翻——**实际只有一款字族，病因是描边/字号比 2.18:1 + 小字 opacity 0.85**。症状相同、机制不同、修法完全不同。凡涉及「字体/描边/透明度/尺寸不一致」的判断，critic 与 lead 都必须附**实测属性值**（font-family、font-size、stroke-width、opacity、实测外高与圆角），不得只凭观感下结论。
- **引用 critic 判决里的具体句子前，必须确认它属于哪一侧（2026-09-30 P1 判决教训）**：lead 误把「「1/30」被关卡建筑压掉一半」记成我方缺陷，实为**对标品**的缺陷（盲对 KEY 是 A=对标品 / B=我方，lead 按反了），差点让 R5 去修一个不存在的问题。规则：凡要把 critic 报告里的某句转成我方靶子，必须先在判决里定位该句属于 A 还是 B 段，并用独立实测（如 `elementFromPoint` 命中测试）复核归属，再写进派单。
- **改 `scripts/ui.js` 必须「过语法 + 开页面」两步（2026-09-30~10-01 P9-R4/R5/R6 三次教训）**：该文件的 CSS 整块在 JS 模板字符串里，**CSS 注释中出现一个反引号就会截断模板字符串**，整模块 SyntaxError、页面全白，而报错只有一句 `SyntaxError: Unexpected identifier '…'`，指不到 CSS。
  **⚠️ 关键更正（10-01 P9-R6 实测）：`node --check scripts/ui.js` 通过 ≠ 安全。** 注释里写 `` `@media (...)` `` 时，**`node --check` 通过、浏览器却报 `SyntaxError @ ui.js:135:4` 整页白屏**（Node 与 Vite 的解析路径不同）。**所以必须真的开一次页面。** 自检命令在 `docs/shots/p9-r6/_boot-check.mjs`（打印 console 异常 + 失败请求 + 异常 URL:行列）。
- **跨文件耦合数值清单（改一处必须验另一处）**：P11 的 `local/index.html` BOSS 血条 `safeTop+114`（带 `!important`）↔ P9 的 `ui.js` 第二行 `topPad+52px` + 控件高 48px。**单独改任一处，第 10 波起 BOSS 血条会压住第二行**（实测曾压 6px）。探针断言：`bossVsRow2`。
- **派续任 brief 的两条硬规则（2026-09-30 P4-R4 接手教训）**：
  1. **不能只依据前任的日志**——builder 写完日志后可能还在继续干活。brief 必须要求接任者自己 `git status` + `git diff` 做「接手盘面盘点」，并把「日志里有但盘上已变」的地方标出来。
  2. **引用别的 agent 的中间产物文件前必须重读并核对字段名**——中间产物会被同一 agent 的续作覆盖（`ceiling-table.json` 的字段从 `ceilY_top0035` 变成 `ceilY`，badge 宽从各画幅不同变成四画幅同值 `0.17`）。转述必须回到一手来源核对，不能凭记忆写进 brief。
  - **⚠️ lead 自己已在这条上栽过三次**（2026-10-01 复盘）：`ceiling-table.json` 的字段名、错标行号 `world.js:220`（实际在 **410**）、把「R3 已交付」当成「R3 已停手」。**规则：brief 里凡是出现「文件:行号」「某文件的某字段」「某 agent 某轮已完成某事」，一律先 `grep`/读文件当场核对再写。**
- **「贴到可见物」的元素必须用屏幕空间像素验收（2026-09-30 P1-r2 教训）**：P1-R2 报「线尾-枪口间距 p50 1.7px」已修好，critic 的**像素**量出 **65px**——因为 builder 量的是游戏空间里那个 `muzzle` 变量，并**为了归零把锚点整体上移**，而枪管 sprite 在画面上的可见尖端根本没动。**逻辑间隙归零、视觉间隙从 39px 恶化到 65px。**
  规则：瞄准线↔枪口、准星↔血牌、名字↔脸、粒子↔接触点——凡「应该贴在某个可见物上」的效果，**验收一律以截图像素测量为准**；builder 自测与 critic 像素结论冲突时**以像素为准**，并要求 builder 说明两者坐标系差异。**注：后续查明 r2 那张图是旧帧（见下条），但「像素验收」这条本身仍然成立——P1-R2 的自测数据确实来自游戏空间而非屏幕空间。**
- **取证 agent 收工必须关掉自己起的 Chrome**（2026-10-01 00:22 负载诊断）：失联/已完成的 agent 其 headless 实例没人回收，每个实例派生大量渲染进程——一次清掉 4 个已结束实例释放了 **71 个进程**（全机 137 → 126）。**测量失真与 agent 泄漏是同一问题的两面**：并行度越高机器越脏，性能数字越不可信。清理口径：只杀命令行含 `Temp\<自己的 profile 目录名>` 的 chrome.exe；**绝不按窗口标题、绝不碰无 flag 的用户日常 Chrome、绝不碰共享的 `.chrome-headless` / `bh-capture-profile`**。
- **before/after 对照必须绑定源码 hash，但验收只能用指标、不能用产物哈希（2026-10-01 P10 教训，我判断错过一次）**：
  - 我看到「渲的 WAV 时间 02:55、源码改于 03:04」就断定「渲的是旧码」——**错了**：那份 WAV 里其实**已含两条修复**（ILD −0.03、折回 −1.71、HF drop −3.96），它只是来自一个**无法对应到任何可校验版本**的中间状态。
  - **规则①（定身份）**：对照必须记录所依据的源码 `hash-object`/SHA256，并在该 hash 上渲；**渲染前后各校验一次 hash**。**时间戳只能证明先后，证明不了「渲的就是这份码」。**
  - **规则②（定判据）**：**渲染不是逐字节确定的**——同一份 `audio.js` 两次渲染 WAV 哈希不同，但**所有指标复现误差 ≤0.06dB**。**所以绑 hash 是为了确定「测的是哪份码」，不是为了得到「可复现的产物」；验收判据只能用指标。**
- **`??` 只在 null/undefined 生效，`[]` 不触发默认值（2026-10-01 静默失败）**：`const only = opt("only","").split(",").filter(Boolean); const todo = only?.filter(...) ?? [...]`——不带参数时 `only = []`（空数组非 nullish）→ `todo = []` → **一个场景都不渲、退出码仍为 0、只写出一张空表**，白跑两轮才发现。**规则：工具类「产出为空但退出码 0」是最危险的失败模式；空输入/空结果必须显式报错退出。**
- **派单前必须逐字核对每一个「文件:章节/字段/行号」引用（2026-10-01 再次栽）**：我在 P4-R8 的派单里写「补齐**上一任日志末尾自己列的欠账段落**」——**`P4-r7.md` 末尾根本没有欠账段落**（文件在 §5 截断、§6 不存在、产物 0 字节，上一任中途断掉）。builder 自己纠正了。**规则**：引用「某文件某处说 X」之前先 grep/read 确认 X 真在那里；**派单里凡是「按上一任说的去做」的表述，必须先核实上一任真说了**。
- **取证产物必须晚于最后一次改码（2026-10-01）**：P1-r2（critic 用了旧帧）、P4-r4（lead 用了非峰值帧）、P10-R4（builder 先渲 after 再改码）各导致一次误判。**但请配合下一条：时间戳只是必要条件，hash 绑定才是充分条件。** 开工姿势：**先证明我用的是同一把尺子**（P10-R4 与收尾代理都用 critic 的脚本把旧成品逐位复现），**再动刀**。
- **固定种子 ≠ 固定抽样（2026-10-01 P4-R8）**：`P4_SEED` 接管 `Math.random` 的**流**、**不接管调用次数**。同种子同接触点连跑三次：隔离口径 0.917/0.917/0.923（稳），**全开口径 0.583/0.583/0.308（很不稳）**。**规则：报数一律用不依赖抽样顺序的口径（如隔离单层），并把另一套口径标为不稳定**；两者混报会自相矛盾。
- **「被画出来但其实在地板下面」只有逐颗粒子读高度才看得见（P4-R8）**：`sdir()` 各向同性 ⇒ 一半火花 96ms 内沉 0.25~0.35m，而接触点只有 y=0.35m ⇒ **沉到不透明跑道下被深度剔除、一个像素都不画**。实测同帧 fire 高度 0.573m→0.097m。**指纹：`ΔE76(本层,基线)` 精确为 0 = 被世界几何剔掉了，不是「画得淡」。**
- **量「细尖端点」必须先目视确认阈值选中的物体（2026-10-01 P1-r2 判决翻案）**：枪管在头盔以上是一根**细尖**，critic 的深色金属阈值**跳过尖、量到了管身/头盔**（y=704 → 真值 671），据此误判「65px 脱节」。规则：凡量「A 的端点 vs B 的端点」，**当 A 比 B 细/短/暗时**，必须裁切放大**目视确认选中的点在目标物体上**再采信数字，并把裁切图作为证据写进报告。
  - 配套打法：**先用自己的工具复现对方的数、拿到逐位吻合的坐标，证明量法一致，再指出对方错在哪**——比直接反驳有力得多。
- **量「A 是否盖住 B」禁止用两帧相减（2026-10-01 P9-R5 方法论）**：世界/UI 逐帧动画时，两帧截图相减量到的是**位移**不是**遮挡**，会得出完全错误的结论。正确做法是**哨兵色法**：把被测元素临时重绘成**对方不可能产生**的颜色（例：底板改洋红 `#ff00ff`、文字改青 `#00ffff`），`Page.captureScreenshot` 读回帧缓冲、按**色相**分类（`r≈b,g≤10` / `g≈b,r≤10`，不要用逐色相等，抗压缩与混合误差差）计数，`被覆盖% = 1 − 哨兵像素 / 实画面积`（分母要扣掉元素**自己**的透明圆角等非实画区域）。哨兵样式必须同一次调用内还原并加断言核对。
- **subagent 中途传不了话**（2026-10-01 实测）：`send_message` 只对 `spawn_teammate` 建的 teammate 生效，**background subagent 无法追加指令**。所以给 subagent 的补充信息必须**写进它开局就会读的文件**（日志/判决/brief 里点名的文件），或直接写进 brief；lead 另需在验收时亲自复核，不指望把话递进去。
- 「utterly wowed」= 单看我们的版本已挑不出与对标品同级别的差距；不是「接近」，是「想一直玩」。
- 每轮 critic 必须产出：盲判结果（A/B 选谁）、single biggest gap、是否 wowed（是/否）。
