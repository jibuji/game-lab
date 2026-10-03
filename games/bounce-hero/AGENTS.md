# AGENTS.md —— 弹射小英雄（Bounce Hero）项目速览

> 给**新接手这个仓库的 agent** 读。目标是 5 分钟内知道：这是什么、代码在哪、怎么跑、改之前必须知道什么。
> 细节查 `docs/`（见末尾索引）。

---

## 1. 这是什么

浏览器里的**俯视角弹射英雄射击游戏**。玩家拖动瞄准，松手发射弹丸，弹丸会反弹，击毁敌人。
手机可玩。代码零依赖；运行期资源（音效/立绘/字体）放在 OSS 上，
**断网也能跑**：带 `?assets=local` 走 `local/public/` 里的本地副本，音效另有程序合成兜底。

本仓库已并入汇总仓库 game-lab，实际位置是 `C:\code\projects\game-lab\games\bounce-hero`。
从 game-lab 同步进来用 `git subtree pull --prefix games/bounce-hero <源仓库> master --squash`。
技术栈：**Three.js + 原生 JS**，无框架、无打包器魔法，构建用 Vite。

## 2. 怎么跑

**必须从 `local/` 目录跑**（根目录没有 package.json）：

```powershell
cd C:\code\projects\game-lab\games\bounce-hero\local
npm install     # 首次；node_modules 已就位可跳过
npm run dev     # → http://localhost:5173/
```

其他命令：
- `npm run build` → 产物 `local/dist/`（纯静态，可丢给任意静态服务器）
- `npm run preview` → 预览产物

**端口 5173 固定**（`strictPort`），被占用会直接报错而不是换端口。
要跟别的游戏（汇总仓库里 spirehold 也占 5173）并行就换端口：`npm run dev -- --port 5174`。
`host: true`，所以手机开 `http://<电脑IP>:<端口>/` 就能真机测试。

**运行期资源默认从 OSS 读**，基址在 `scripts/game.js` 顶部的 `OSS_ASSET_BASE`
（`https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/bounce-hero/public`），
字体在 `local/index.html` 的 `<link id="bh-font">`。重传用 `bash deploy/upload-assets.sh`。
`?assets=local` 切回 `local/public/` 的本地副本（断网跑就带这个）。

## 3. 代码在哪（这是最容易搞错的地方）

```
game-2/                          ← 仓库根
├─ local/                        ← ★ npm 命令在这里跑
│  ├─ index.html                 入口 DOM
│  ├─ vite.config.js             端口/host/yaml 插件/resolve.alias
│  └─ src/                       渲染与音频层
│     ├─ main.js   入口，装配下面所有模块
│     ├─ ctx.js    引擎上下文（对象池、spawn、随机源）
│     ├─ world.js  场景图、静态合批、标签 sprite
│     ├─ fx.js     粒子/冲击波（DSL 描述 + 图集）
│     ├─ audio.js  BGM 程序合成 + SFX 播放
│     └─ ...
├─ scripts/                      ← ★ 游戏逻辑在【仓库根】，不在 local/ 里
│  ├─ game.js      137KB  ★ 主逻辑：玩法、关卡、碰撞、弹道、瞄准
│  ├─ ui.js        108KB  ★ DOM HUD（CSS 整块在 JS 模板字符串里）
│  └─ lib/ gen/    工具与关卡/美术生成器
├─ local/public/                 静态资源（会原样拷进 dist）
│  ├─ cdn/moodboard-toon-vibrant/  34 个 SFX mp3      ← 不入库，已上 OSS
│  ├─ cdn/value.*.png              英雄/枪立绘        ← 不入库，已上 OSS
│  └─ fonts/                     Silkscreen woff2    ← 不入库，已上 OSS
├─ deploy/                      上传脚本：upload-assets.sh + oss-cors.xml
└─ docs/                         战役文档（很长，按需查）
```

**关键跨目录引用**：`local/src/main.js` 用 `../../scripts/game.js` 引主逻辑；
根目录的 `world.config.yaml` / `world.assets.yaml` / `world.facts.yaml` 靠 vite 的自定义 yaml 插件加载。
**这些文件不能移动。**

## 4. 改代码前必须知道的 5 条

1. **`scripts/ui.js` 的 CSS 整块在 JS 模板字符串里。** 注释里出现一个反引号就会截断字符串 → 整页白屏，
   而且 **`node --check` 可能照样通过**。改完必须真的开一次页面
   （用 `docs/shots/p9-r6/_boot-check.mjs`）。**优先用片段替换，别用整行替换**（整行替换曾静默吃掉一整段）。

2. **`local/src/world.js` 的合批路径是验过的。** 改它必须跑 `docs/shots/p11-r1/_visual-ab.mjs`
   做整帧逐字节对比（P11 的口径是 differingChannels 0.054%）。它还有两个开关：
   `?nomerge=1` / `?novcmerge=1` / `?noaiminst=1` 可逐层关掉对应优化。

3. **`renderer.info.render.calls` 不含阴影 pass。** three.js 先画阴影、之后才 `info.reset()`。
   引用 draw call 数字必须写清口径。

4. **定种只种 `ctx.random`，不要碰全局 `Math.random`。** `scripts/ui.js` 里每枚飞行金币调两次
   `Math.random`，金币数取决于 DOM 时序 ⇒ 全局随机流每轮被消费的次数不同 ⇒ 同一脚本会落到不同局面。

5. **并行抓帧会静默产出假证据。** `captureScreenshot` 带 `scale` 的 clip 会临时改渲染缩放，
   与并发整帧抓帧打架 → 整帧变成**横向平铺、但尺寸仍然正确**的假图。**抓帧必须串行 + 落盘前过闸门。**

6. **「正则搜不到」≠「没被引用」，两个方向都会翻车。**
   - 反面：判"死文件"要穷举所有引用路径（import / 动态 import / 模板字符串 / 拼接 / 三元 /
     条件表达式 / 对象查表 / 数组索引 / yaml / URL / HTML 属性 / 工具脚本 / 文档命令）。
     **穷举不了就别下"死"结论。**
   - 正面：`scripts/gen/*.js` 被 `geom.js` 静态 import **和** `world.js` 的字符串路径
     `scriptedGroup("scripts/gen/board.js")` 同时引用 —— **`world.js` 里没有 import，任何 import 正则都搜不到。
     删 `gen/` = 整页白屏。**
   - **要引用某行代码，先搜函数名，别用历史行号**（行号会随每轮改动漂移，见 §9 的已知坑）。

## 5. 性能现状（别照着旧结论下判断）

- 手机档 390×844@2 + 4× CPU 节流曾测得 **7~9 fps**（`docs/logs/PERF-baseline.md`）。
- 之后 draw call 从 200~285 一路降到 **最坏帧 31**（主 pass）。
- **但帧率至今没有可信结论**：机器太吵，同一档跑两遍会出现符号翻转。
  **不要引用任何未标注口径的帧率数字。**
- 下一步方向不是继续合批，而是**降三角形数**（街景占 90%）或**降像素**。

## 6. 素材版权（⚠️ 发布前必读）

- **BGM 是程序合成的**（`audio.js` 里的 `synthBuffer` / `makeNoiseBuffer`），自有。
- **`local/public/cdn/moodboard-toon-vibrant/` 的 34 个 SFX mp3 来自第三方音效库**。
  已全量上传 OSS（`game-lab/bounce-hero/public/`），运行时零外部依赖之外的代码改动，
  **但素材本身不是原创**。
  **对外发布前需要处理**：换自制/授权音源，或确认授权条款。
- `docs/shots/` 里的 3819 张截图 / 107 个 wav / 2 段 mp4 / 65 个 jsonl（共约 1.06 GB）
  **不入 git，也已从磁盘删除**；那里只留 306 个取证脚本（.mjs/.py）与 555 份测量清单（.json/.txt）。
  要图就重跑对应的抓帧脚本（`tools/capture.mjs`、`docs/shots/<piece>/*.mjs`），
  数值结论都在 `docs/*.md` 里，clone 下来也有。
- `local/public/cdn/p10-r1|r2|r3/harness.html` 是**测试台**，被 `docs/shots/p10-*/` 下的脚本引用。
  它们会被构建原样拷进 `dist/`（严格说属于测试资产混进了发布产物），
  **但它们在用，不要删** —— 要清理得连带改 10 个脚本的 URL，属于独立一轮改动。

## 7. 已知未修缺陷

看 **`docs/bug-inventory.md`**（按 A 性能 / B 命中 / C 瞄准 / D HUD / E 音效 / F 取证 / G 诚实边界 分类，
每条带实测证据与出处）。

两条**必须真人试听**才能定（数字推不出结论）：
- bar 8 后半小节那记重拍是「build 推进」还是「breakdown 提前泄底」
- loop 点还有没有豁口

**真机测试完全缺失**：触屏手感、按钮误触、热降频都只在 CDP 模拟下验过，
而 CDP 只节流 CPU、GPU 仍是桌面核显 ⇒ **真机只会更差**。

## 8. 文档索引（`docs/`）

| 文件 | 什么时候看 |
|---|---|
| `bug-inventory.md` | **动手前先看这个**：已实测缺陷清单 + 状态 |
| `testing.md` | 怎么取证：`tools/capture.mjs`、`tools/bot.mjs`、CDP 用法 |
| `lead-notes.md` | 踩过的坑与方法论教训（**派单前扫一眼，能省几轮**） |
| `command-log.md` | 逐轮决策流水（188KB，很长，**只在追溯某个决定为什么这么做时才查**） |
| `campaign.md` | 战役规约与验收纪律 |
| `cross-piece-backlog.md` | 跨模块待修项 |
| `progress.md` / `local/public/progress.html` | 各 piece 进度 |
| `levels-design.md` | 关卡设计 |

## 9. 硬规矩

- **不要执行任何 git 写命令**（`add` / `commit` / `checkout` / `restore` / `stash`）。
  `HEAD` 里可能没包含其他 agent 尚未提交的成果，**一个 `restore` 就会全丢**。
- **不要杀任何 `chrome.exe`**。只能用你自己启动时记下 PID 的那个。
  （历史上出过误杀用户浏览器的严重事故，教训在 `docs/lead-notes.md` 顶部。）
- **完成必须带证据**：像素级/指标级的实测输出，不接受"应该好了"。