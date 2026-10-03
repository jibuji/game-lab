# Zombie Attack — Lawn Defense

一款用 Three.js（WebGL2）做的浏览器分路塔防游戏，对标 *Plants vs. Zombies* 冒险模式的手感：9 列 × 5 行的草坪、13 种植物、7 种僵尸、阳光经济、割草机一次性救命，以及一条刻意做出节奏起伏的波次曲线。

不是 PvZ 的素材或名称克隆——目标是在**可读性、节奏、策略、手感**四项上和它站平。

设计文档（英文）：[DESIGN.md](DESIGN.md) · [CONTRACTS.md](CONTRACTS.md) · [CRITIC.md](CRITIC.md)

---

## 快速开始

前置：**Node.js 18+**（本机实测 v24.20.0 / npm 11.19.0）。

```bash
cd C:\code\projects\zombie-attack
npm install
npm run dev
```

然后打开 **http://localhost:5180/**。

### 让局域网其它设备也能玩

```bash
npm run dev -- --host
```

`--host` 是必须的。[vite.config.js](vite.config.js) 里 `host` 写死为 `"127.0.0.1"`，默认只监听本机回环，别的设备连不上。加上之后 Vite 会额外打印一行：

```
➜  Network: http://192.168.3.14:5180/
```

同一 Wi-Fi 下的手机、平板直接访问这个地址即可（`192.168.3.14` 是本机当前地址；其余 `172.2x.x.x` 是虚拟网卡，不要用）。连不上时先查 Windows 防火墙是否放行了 Node.js 的入站连接。

### 命令一览

| 命令 | 作用 |
|---|---|
| `npm run dev` | 开发服务器，`http://localhost:5180/` |
| `npm run dev -- --host` | 同上，额外监听局域网 |
| `npm run build` | 生产构建，输出到 `dist/` |
| `npm run preview` | 预览已构建的 `dist/`，端口 `5181` |
| `npm run suite` | 跑全部浏览器测试场景（Playwright） |
| `npm run i18n` | 国际化 key 覆盖检查（纯静态，秒级） |
| `npm run critic` | 跑一遍 `critic-play.mjs` 评审场景 |

> ⚠️ `npm run serve`（`node tools/static-server.mjs`）**当前不可用**——该文件不在仓库里，是 [package.json](package.json) 里残留的脚本。想用静态服务预览 `dist/`，请改用 `npm run preview`，或用任意静态服务器（如 `npx serve dist`）。

`dev` 和 `preview` 都设了 `strictPort`，端口被占用时会直接报错退出而不是静默换端口。

---

## 怎么玩

- **种植**：点顶部的种子卡片选中，再点草坪格子放下。**种完卡片会自动收回**，想连种要重新点一次——这是 PvZ 的原版行为。
- **收集阳光**：阳光需要点，不会自动进账。开局 50 点，天上自然掉落，向日葵每 24.25 秒产 25。
- **铲子**：点铲子按钮进入铲除模式，再点植物移除。
- **暂停**：屏幕上没有任何选中物时按 `Esc` 打开暂停菜单；手里拿着种子时 `Esc` 是取消选中。
- **键盘**：方向键在格子间移动选区。
- **图鉴 / 帮助**：标题页和暂停菜单里都有按钮。
- **语言**：HUD 上的语言按钮在 **English / 简体中文** 之间切换。也可以用 `?lang=zh` / `?lang=en` 强制指定，方便调试。

每条道有 **1 台割草机**，僵尸冲到家门口时自动启动一次；5 台全部用完即判负。撑过所有波次即通关。

---

## 项目结构

```
index.html            入口，挂载 canvas + HUD + overlay
vite.config.js        dev 端口 / 打包配置
src/
  config.js           所有可调数值（经济、植物、僵尸、波次）
  main.js             启动引导
  debug.js            暴露 window.ZOO 评审 API
  core/               bus 事件总线、主循环、种子随机数、数学工具
  game/               游戏逻辑：game.js 是中枢，grid.js 负责格子↔世界坐标
                      plants / zombies / projectiles / sun / lawnmowers
                      director（波次节奏）/ input（指针与键盘）
  art/                网格生成：plants.js / zombies.js / props.js
  render/             renderer、scene、camera、lawn（草坪与背景）、toon、textures、fx（粒子与特效）
  ui/                 hud.js（种子栏、阳光计数、界面）、help.js（图鉴）、plant-art.js（卡片 SVG）、style.css
  audio/              音效与音乐
  i18n/               locale 解析、t()、en.js / zh.js 文案
tools/                构建与评审工具链（见下）
reference/pvz/        PvZ 原版截图，作为美术/可读性对标基准（**不入库**，见下）
dist/                 构建产物
```

**这个仓库里没有一张图片、一个音频文件。** 美术是运行时生成的（canvas / SVG / 程序化贴图），音效与音乐全部由 WebAudio 合成——所以没有东西需要传到 OSS，本地 clone 下来 `npm i && npm run dev` 直接能跑。

`reference/pvz/` 是唯一的例外，而它刻意不入库：那是 *Plants vs. Zombies* 的原版截图，是本项目的对标基准，但它们不属于我们，不该跟着仓库发布出去。目录和路径在文档里保留，文件只在这台机器上。

架构约定很硬：**一个文件一个 owner**，系统之间只通过事件总线和 `game.*` 中枢通信，彼此不 import 对方的实体类。改别人拥有的文件前，先看 [CONTRACTS.md](CONTRACTS.md)。

---

## 测试与评审工具

**所有浏览器工具都需要先开着 `npm run dev`**——它们不会自己拉起服务器，默认连 `http://127.0.0.1:5180/`。换地址用环境变量 `ZOO_URL`。

```bash
node tools\harness.mjs shot shots\myshot.png              # 加载 + 截图 + 打印状态
node tools\harness.mjs run tools\scenarios\basic-play.mjs # 跑单个场景
node tools\harness.mjs look shots\myshot.png --prompt "描述你看到的"
```

首次使用若提示缺浏览器：`npx playwright install chromium`。

### 盲测对比（A/B）

把本作截图和 `reference/pvz/` 里的原版截图放在一起，隐去来源交给视觉模型打分：

```bash
node tools\ab.mjs --frames shots\a.png,shots\b.png,shots\c.png,shots\d.png \
                 --theirs reference/pvz/level1-10.png --repeat 3
```

`level1-10.png` 是唯一正确的基准图，**不要换**（原因见 [CONTRACTS.md](CONTRACTS.md)）。`--repeat` 取中位数并报告各维度抖动，单次采样是没有意义的。

### `window.ZOO` 调试 API

游戏在 `window` 上暴露了一整套评审接口，进游戏后直接可在控制台调用：

```js
ZOO.state()          // 阳光、植物、僵尸、波次、fps、draw call 快照
ZOO.catalog()        // 全部植物与僵尸的数值
ZOO.startLevel(seed) // 跳过标题页进入关卡
ZOO.advance(3)       // 确定性快进（会遵守暂停标志）
ZOO.pause()          // 要测量就先暂停，否则结果不可复现
ZOO.help()           // 完整 API 列表
```

---

## 故障排除

| 现象 | 原因与处理 |
|---|---|
| `Port 5180 is already in use` | `strictPort` 生效，关掉占用的旧 vite 进程，或改 [vite.config.js](vite.config.js) 里的端口 |
| 局域网设备打不开 | 少了 `--host`；再检查 Windows 防火墙 |
| 构建报 `Access is denied` | 本机系统临时目录被拒写。**用 `npm run build`**，它会自动把 TEMP/TMP 指到工作区的 `.buildtmp`；直接跑 `npx vite build` 会失败 |
| 文件改动不生效 | [vite.config.js](vite.config.js) 开了 `watch.usePolling`（Windows 上原生 watcher 遇到自身临时文件会 EBUSY），有约 0.4s 延迟，属正常 |
| 场景脚本没有输出 | 控制台报错会让整个 suite 判失败。先看 `REPORT console:` 那一行 |
| 测试数值每次都不一样 | 测量类场景必须先 `ZOO.pause()` 再用 `ZOO.advanceDeterministic(s)`。带着实时循环跑，负载会污染结果——详见 [CONTRACTS.md](CONTRACTS.md) 的第 26 条 |

---

## 语言与技术栈

**en**（默认）/ **zh**（简体中文），共 151 个文案 key，覆盖 13 种植物与 7 种僵尸。语言解析顺序为 `localStorage` → `navigator.languages` → `navigator.language` → `en`。改文案后跑 `npm run i18n` 校验 key 覆盖。

Three.js 0.169 · Vite 5.4 · Playwright 1.49 · 原生 ES Modules，无框架、无状态管理库。