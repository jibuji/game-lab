# 鹈鹕骑自行车 · pelican-bike

海岸公路休闲骑行。戴头盔墨镜、脖子系红围巾的鹈鹕骑车抓鱼：围巾是布料物理模拟，昼夜循环从黄昏到星空月夜，
海面有波浪与岸边碎浪。浏览器实时合成的音效音乐节奏跟随踏频，另有触屏按钮与按帧率自适应画质；
不操作时它会自动驾驶去追鱼。

| | |
|---|---|
| 在线体验 | <https://claude-opus-5-5.riba2534.cn/> |
| 技术栈 | Three.js r186 + 原生 JS + esbuild |
| 规模 | 11 个 JS 模块 → 单文件 HTML 818 KB |

> 上面这段玩法描述来自上游仓库的 README（见文末「来源」）。本仓库只做了入库所需的技术性改动，未改玩法。

## 一句话提示词

上游的完整输入就这一句，一字未改：

> 生成一个鹈鹕骑自行车的 3D 页面，尽可能把你所有的能力全部都用上. 然后上传到 CDN 上, 把访问链接给我

## 本地构建

```bash
npm ci          # 依赖全部来自 registry.npmjs.org
node build.mjs  # -> dist/index.html，单文件，浏览器直接打开即可玩
node build.mjs --dev   # 不压缩
```

实测产物 818,345 字节。构建只需要 `esbuild` 和 node 内置 `fs`；`playwright-core` 是上游自测用的，不参与构建。

`build.mjs` 支持一个环境变量：设置 `OG_IMAGE` 时会把 `<meta property="og:image">` 注入页面，用于生成分享卡片。
不设置就不注入——产物里没有任何 baked 进去的外链图片。

## 操作

键位取自 `src/main.js` 的 keymap，另有触屏按钮：

| 键 | 作用 |
|---|---|
| `W` / `S` | 加速 / 减速 |
| `A` / `D` | 左移 / 右移（变道抓鱼） |
| `Space` | 跳跃 |
| `T` | 展翅抬前轮 |

## 结构

```
src/
  main.js       入口、主循环、键位与触屏
  pelican.js    鹈鹕本体（围巾布料、动作）
  bicycle.js    自行车物理与骑行
  ocean.js      海面波浪与岸边碎浪
  sky.js        昼夜循环
  fish.js       鱼的生成与被抓判定
  world.js      场景装配
  textures.js   程序化贴图（仓库里 0 张图片文件）
  effects.js    粒子与后处理
  audio.js      WebAudio 实时合成的音效与音乐（0 个音频文件）
  util.js
index.template.html   页面模板（构建时注入打包后的 JS）
build.mjs             esbuild 构建脚本
```

## 自完备性

运行时**不依赖任何外部服务**：esbuild 以 `bundle: true, format: 'iife'` 把 `three` 与 9 个 `three/addons/*`
全部内联进产物；源码里没有 `fetch` / XHR / WebSocket / importmap，没有 CDN `<script src>`。
产物里唯一的外部 URL 是两个 `<a href>` 署名链接（上游作者的 GitHub 与 X）。

## 来源

上游仓库 `C:/code/projects/claude-opus-5-5-demo`，提交 `54adc1f`（2026-09-23）。
源码逐字节复制，未做任何修改：15 个文件全部 blob 一致。
唯一的改动是 `package-lock.json` 的 registry 域名——上游 30 条 `resolved` 全部指向内网镜像
`https://bnpm.byted.org/`，外网 `npm ci` 必然失败；本仓库改为 `https://registry.npmjs.org/`，
版本号与 integrity 一律未动（`2fc0fa5b` → `3604927`）。理由见仓库根 `README.md` 的「一批 one-shot 游戏」。
