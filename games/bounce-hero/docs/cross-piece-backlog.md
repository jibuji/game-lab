# 跨块待修（lead 维护，2026-10-01 02:50）

> 下面是各 piece 的 builder 交回来的、**超出自己写入面**的问题。lead 负责排期派单。
> 每条都带：现象、根因、建议改法、影响面。**没排期的都还开着。**

## A. ~~`world.js` · VSM 阴影把所有 mesh 当投影体~~ **【2026-10-01 04:00 已完成，line 号已订正】**

- **⚠️ 行号订正**：`mesh.receiveShadow = true` 在 **`local/src/geom.js:76/122`**，**`world.js` 从来没写过它**（world.js 只覆盖了 `castShadow`）。lead 先前记成 `world.js:122`，以此为准更正。
- **修法（P1-R4 实做）**：`contentFor` 改为 `obj.receiveShadow !== false`；出口用**已透传的 tag `norsv`**，因为 `ctx.spawn` 的白名单里没有 `receiveShadow`（world.js 读它目前是 no-op，等哪天 ctx.js 补上字段就自动生效）。
- **验收（差分法，同一把尺子同一帧）**：停住时钟 → 藏非弹道部分拍 A → 只藏白色弹道本体拍 B → 逐像素 |A−B|；`--mode legacy` 在页面里把 receiveShadow 拨回 true 复现旧态。**差分最外沿离线芯 p90：11px → 3px。**
- **⚠️ 不要用静态横截面量这条**：地板棋盘格相邻砖差 **19 级**、幽灵影压暗 20~95 级、描边压 30 级，**两把尺子打架**会量出「79%→44%」这种看似合理的假数。直接用 `docs/shots/p1-r4/ghostdiff.mjs`。
- **P11 整帧逐字节护栏已重跑**：differingChannels 1599 / 0.054% / maxDelta 53，与基线逐位相同。**但注意这个护栏证明不了什么**：街景走 scriptedGroup+addOutline 不经过 contentFor，且护栏隐藏了全部 ctx.objects——它只证明「没把合批改坏」，**game.js 的改动由差分法覆盖**。

## B. `ui.js` · HUD 整块 innerHTML 重写导致 Tab 焦点丢失

- **现象**：P9-R5 把六个顶栏控件做成了真 `<button>` + `aria-label` + `tabindex` + Enter/Space，键盘可达性到位。
  但 **HUD 在任何状态变化时整块 `innerHTML` 重写**，所以**下一次状态变化时 Tab 焦点丢回 `<body>`**——
  键盘实际只能到达「第一个键」。
- **建议改法**：重渲染后把焦点移回同 id 的节点（或改成就地更新受影响的子树，而不是整块重写）。
- **风险**：P9-R5 明确说这是**结构性改动**，不该塞进当轮。`ui.js` 现在是 P9-R6 的写入面，**R6 结束后再排**。
- **归属**：P9 下一轮。

## C. `ui.js` · 菜单内控件仍是裸 `<div onclick>`

- `.xbtn`（✕）、`.tab`（关卡/总星榜切换）、`.card`（技能卡）同样无 `role`、无 `aria-label`、不可 Tab 到达。
- 顶栏六个已补齐，菜单内这批没有。**与 B 同一轮做最省事**（都要动渲染路径）。

## D. `local/index.html` · 地标与装饰性覆盖层（**无人在写，随时可派**）

- 现状：`local/index.html` 里 **`<html lang="zh">` 已有**，但 `<div id="app">` / `<div id="hud-host">` / `<div id="vignette">` / `<div id="flash">` / `<div id="err">` **全部没有任何 role / aria**（`grep 'role='` 零命中）。
- **已想好的最小改法（按风险从低到高）**：
  1. **`#vignette` 与 `#flash` 加 `aria-hidden="true"`**——**这两个是纯装饰性视觉覆盖层**（暗角与受伤白闪），没有任何文本，屏幕阅读器本就不该念它们。**这是零风险且语义上完全正确的改动，建议第一个做。**
  2. `#app` 加 `aria-label`（说明这是游戏画面）。
  3. `#hud-host` 加 `role="region"` + `aria-label`（**有名字的 region 才会被暴露成 landmark**）。
- **⚠️ 谨慎处理 `role="application"`**：它会让屏幕阅读器把**所有按键直接透传给应用**，对这个自带键盘处理的游戏可能反而更糟。**除非实测过读屏行为，否则不要加。**
- **⚠️ 派单时机**：`index.html` 改动会触发 Vite 整页 reload，**会打断当时正在截图的 agent**。**P4-R6 / P9-R8 在跑的时候别动它**，等机器安静再派。
- **注意**：`local/index.html` 里 P11 用 `!important` 把 BOSS 血条钉在 `safeTop+114`，与 `ui.js` 第二行是一对数；**加属性不影响 CSS，但别顺手改布局数值**。

## E. `local/index.html` · 5173 的 vite 配置风险

- 5173 现在跑的是 P10-R3 为了绕开 Windows chokidar EBUSY 而加的 `docs/shots/p10-r3/vite.config.r3.mjs`，
  该配置**只有 `usePolling`，没有 `resolve.alias`、没有插件**——**正是 20:30「整页白屏」事故的同一个成因**。
  实测此刻 `game.js` 仍 200、页面正常。
- **建议**：把 `usePolling` 合进 `local/vite.config.js`（保留 alias 与插件），恢复用标准配置起 5173。
- **归属**：lead 自己（配置文件，不属于任何 piece 的写入面）。

## F. P4 · 场内连击角标不渲染（**三处独立证据**）

- P4-R4 自报抓不到实拍；r4b 判「本帧无连击读数」；r4c 扫右上区域饱和红 **0 个 ≥60px 红簇**。
- 根因高度指向 `svgTexture()` **异步上墨**（伤害数字在 R1/R2 踩过同一个坑：贴图 234~325ms 才出像素）。
- **⚠️ 与 A 同处但请分开处理**：P1-R4 本轮动了 `contentFor` 一处，**`svgTexture` 一行未动**。合并排期时**别顺手改 `svgTexture`**，那是另一条因果链。
- **归属**：P4-R5 正在做（它的靶④），做完再决定是否还要单独排。

## G. P11 · 真机复核缺失

- P11 全部结论建立在 CDP 模拟上：触屏手感、按钮误触、**热降频**都**未在真机 touch 事件链与真机热状态下验过**。
- 本环境无法做真机测试，**如实记账，不要在对外结论里写成「已验证」**。

## I. `audio.js` · SFX 三场景不可复现（2026-10-01 P10-R4 发现）

- `makeImpulseResponse()` 用 **`Math.random()`** 生成混响 IR，**每次 `createAudioEngine()` 都重建**。
- 把**完全确定性的 `volley10`**（无 BGM、无随机参数）连渲 6 次：峰值 −1.73…−1.83、RMS 极差 **0.53 dB**、crest 17.49…18.11。
- **后果**：「SFX 与 R3 逐项一致」这条保持项在当前代码下**只能验到 ±0.5 dB，验不到「逐项」**。任何拿 SFX 做 before/after 的结论都要带上这个 ±0.5dB 底噪。
- **建议**：改用**确定性噪声**（复用 BGM 已有的 `h01()` 种子 hash）。**归属**：P10 下一轮。
- **⚠️ 别把它当成 bug 报给用户**：它**不是功能缺陷，是可测性问题**（同一个「敌人开火」听不出可测的差别），但会让所有 SFX 对照失去零位基准。

## J. `audio.js` · HEAD 保护（2026-10-01 已处理）

- 曾一度：`HEAD` 里的 `local/src/audio.js` 是 **R2 之前的版本**，R3 整段重写 + R4 两处修复**全在工作区未提交**。
- **已在 commit `265b6fc` 保护性提交**。
- **仍需注意**：本仓库的 builder **一律不跑 git 写命令**，`local/src/{fx,world}.js`、`scripts/{game,ui}.js` 仍是「交付后才提交」的约定。**任何人不得对这几个文件执行 checkout / restore / stash。**

## H. P11 · 移动端性能基线（wave-1 唯一未取证的大项）

- 需在**机器空闲、所有 agent 停手**的窗口跑 `docs/shots/p11-r1/_perf.mjs` 的 dev/prod 配对。
- **在拿到干净数字前，不得对「手机端能不能跑」下任何结论**，也不得引用此前那批受污染的数字。
