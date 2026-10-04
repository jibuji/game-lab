# 穿越火线·运输船 · cf-transport-ship

还原《穿越火线》经典地图「运输船」的 FPS 团队枪战。模型在动手前先检索了官方布局图与攻略核对地图结构
（长条形甲板、两端船舱出生点、中部 V 形斜放集装箱、两侧单向管道），再按考据结果搭建。
完整 FPS 玩法：枪械弹道与后坐力、bots AI 对战、命中反馈与击杀播报、程序化合成的枪声与音效、触屏支持。

| | |
|---|---|
| 在线体验 | <https://claude-opus-5-5-cf-transport-ship.pages.dev> |
| 技术栈 | Three.js r186 + 原生 JS + esbuild |
| 规模 | 18 个 JS 模块 + HTML/CSS → 单文件 HTML 842 KB |

> 上面这段玩法描述来自上游仓库的 README（见文末「来源」）。本仓库只做了入库所需的技术性改动，未改玩法。

## 一句话提示词

上游的完整输入就这两句，一字未改：

> 尽可能真实的还原穿越火线中的运输船地图，我需要一个真实的枪战游戏，生成一个3d页面，尽可能发挥你的所有能力
> 做完之后上传到 CDN 上 把链接发给我

## 本地构建

```bash
npm ci          # 依赖全部来自 registry.npmjs.org
node build.mjs  # -> dist/index.html，单文件，浏览器直接打开即可玩
node build.mjs --dev   # 不压缩
```

实测产物 861,782 字节。构建只需要 `esbuild` 和 node 内置 `fs`；`playwright-core` 是上游自测用的，不参与构建。

## 操作

键位取自 `src/player.js`：

| 键 | 作用 |
|---|---|
| `W` `A` `S` `D` / 方向键 | 移动 |
| 鼠标左键 / 右键 | 开火 |
| 滚轮 | 切换武器 |
| `Space` | 跳跃 |
| `Shift` | 静步 |
| `C` | 蹲 |
| `Esc` | 主菜单（帧率低时可在里面把画质调到「均衡」或「流畅」） |

点击画面锁定鼠标后进入对战；另有触屏支持。

## 结构

```
src/
  main.js        入口、主循环
  game.js        对局流程、计分、击杀播报
  map.js         「运输船」地图布局（按考据结果搭建）
  player.js      移动、碰撞、输入
  bots.js        bots AI
  guns.js        枪械定义
  weapons.js     弹道、后坐力、换枪
  physics.js     物理与碰撞
  actor.js       角色基类
  character.js   角色构建
  viewmodel.js   手上武器视图模型
  hud.js         HUD、击杀播报
  env.js         天空与环境
  effects.js     粒子与后处理
  render.js      渲染
  textures.js    程序化贴图（仓库里 0 张图片文件）
  audio.js       WebAudio 合成的枪声与音效（0 个音频文件）
  touch.js       触屏控制
  style.css
  index.html
build.mjs        esbuild 构建脚本
```

## 自完备性

运行时**不依赖任何外部服务**：esbuild 以 `bundle: true, format: 'iife'` 把 `three` 与 9 个 `three/addons/*`
全部内联进产物；源码里没有 `fetch` / XHR / WebSocket / importmap，没有 CDN `<script src>`。
产物里唯一的外部 URL 是两个 `<a href>` 署名链接（上游作者的 GitHub 与 X），另有一个内联的
`data:image/svg+xml` favicon。

## 来源

上游仓库 `C:/code/projects/claude-opus-5-5-demo`，提交 `54adc1f`（2026-09-23）。
源码逐字节复制，未做任何修改：23 个文件全部 blob 一致。
唯一的改动是 `package-lock.json` 的 registry 域名——上游 29 条 `resolved` 全部指向内网镜像
`https://bnpm.byted.org/`，外网 `npm ci` 必然失败；本仓库改为 `https://registry.npmjs.org/`，
版本号与 integrity 一律未动（`f12a9de8` → `060378e3`）。理由见仓库根 `README.md` 的「一批 one-shot 游戏」。
