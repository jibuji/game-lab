# 漂移环道 · drift-circuit

街机漂移竞速：Shift 漂移、Ctrl 氮气、小喷与双喷、复位键，键位手感对标同类竞速游戏。
内置四张赛道：夜城（城市夜景 11 处弯 + 发卡弯）、爱琴海岸（爬坡连续弯）、
沙漠遗迹（直道末端跳台）、雪原飞驰（8 字形立交）。
三种比赛：竞速（6 车纯驾驶）、道具（同样 6 车，外加道具）、计时赛（单人刷圈，最佳单圈回放成半透明幽灵）。
赛后按本局数据给 0–3 颗星。赛道形状先用脚本生成俯视图检查弯道与交叉点，再进入正式开发。

| | |
|---|---|
| 在线体验 | <https://claude-opus-5-5-qqfeiche3d.pages.dev/> |
| 技术栈 | Three.js r169 + 原生 JS + esbuild |
| 规模 | JS 模块 + HTML → 单文件 HTML（体积见下方实测） |

> 上面这段玩法描述来自上游仓库的 README（见文末「来源」）。入库之后又加了计时赛（最佳单圈幽灵）和赛后星星；竞速 / 道具的手感没改。

## 一句话提示词

上游的完整输入（措辞有修订，原需求点名商业游戏，已去名）：

> 尽可能真实地还原经典街机竞速的游戏地图与手感。我需要一个真实的漂移竞速游戏，包括完整的竞速键位以及漂移玩法，生成一个 3D 页面，尽可能发挥你的所有能力。
> 做完之后上传到 CDN 上 把链接发给我

## 本地构建

```bash
npm ci          # 依赖全部来自 registry.npmjs.org
node build.mjs  # -> dist/index.html，单文件，浏览器直接打开即可玩
node build.mjs --dev   # 不压缩
```

实测产物 750,425 字节（同一构建在改动前是 737,390，大约多 13 KB）。构建只需要 `esbuild` 和 node 内置 `fs`；
`playwright-core`（自测）和 `wrangler`（`npm run deploy` 部署到 Cloudflare Pages）都不参与构建。

## 模式

| 模式 | 场上 | 记什么 |
|---|---|---|
| 竞速 | 6 车，漂移集气 / 小喷 / 双喷 / 氮气 | 不记幽灵 |
| 道具 | 同样 6 车，导弹、香蕉皮、天使、磁铁、氮气 | 不记幽灵 |
| 计时赛 | 只有自己。有最佳单圈时，半透明幽灵按那一圈的轨迹重放 | 每张图的最佳单圈和最佳完赛时间 |

纪录在 `localStorage['feiche3d.v1']` 里，和画质、圈数同一份存档：`ghosts[地图]` 是 `{ version, bestLapMs, bestRaceMs, sampleMs, origin, samples }`。旧存档没有 `ghosts` 时当作空表。采样是 10 Hz 的整数（位置分米、航向毫弧度、速度厘米/秒）。`origin` 为 `grid` 表示从发车格起的第 1 圈，`line` 表示之后从计时线起的整圈；下一次计时赛按同一种起跑方式对齐幽灵。HUD 在对齐之后显示与幽灵的时间差（负数表示你更快）。

结算画面三种模式都有 3 条目标，达成几条就亮几颗星，并记下该图该模式上次的星数（只显示在模式按钮上，没有生涯模式）。

## 操作

键位取自 `src/input.js` 的注释与实现：

| 键 | 作用 |
|---|---|
| `↑` `↓` `←` `→` | 驾驶 |
| `Shift` | 漂移 |
| `Ctrl` / `Space` | 氮气、道具 |
| `↑`（出弯点按）或 `W` | 小喷 |
| `Alt` | 道具换位 |
| `R` | 复位 |

`Ctrl+W` 在浏览器里是关闭标签页，所以比赛中会拦一道确认，避免双喷时误触。

## 结构

```
src/
  main.js       入口、主循环、对局流程
  vehicle.js    车辆物理（漂移/氮气/小喷双喷）
  carModel.js   程序化车模
  track.js      赛道几何
  layouts.js    赛道布局数据
  maps.js       四张地图与三种模式
  raceMode.js   模式 id
  ghost.js      最佳单圈记录与幽灵采样
  stars.js      赛后星星
  ai.js         对手 AI
  input.js      键鼠 / 触屏输入
  items.js      道具
  props.js      场景道具
  hud.js        HUD
  world.js      场景装配
  effects.js    粒子与后处理
  textures.js   程序化贴图（仓库里 0 张图片文件）
  audio.js      WebAudio 合成音效（0 个音频文件）
  util.js
  index.html
build.mjs       esbuild 构建脚本
wrangler.jsonc  Cloudflare Pages 部署配置
```

## 自完备性

运行时**不依赖任何外部服务**：esbuild 以 `bundle: true, format: 'iife'` 把 `three` 与 6 个 `three/addons/*`
全部内联进产物；源码里没有 `fetch` / XHR / WebSocket / importmap，没有 CDN `<script src>`。
产物里唯一的外部 URL 是两个 `<a href>` 署名链接（GitHub 源码仓库与作者 X）。

## 来源

上游仓库 `C:/code/projects/claude-opus-5-5-demo`，提交 `54adc1f`（2026-09-23）。
源码逐字节复制，未做任何修改：21 个文件全部 blob 一致，`package-lock.json` 也原样入库
（上游本来就指向 `registry.npmjs.org`，三个游戏里只有它不需要改）。
