# game-lab

七个游戏，一个私有仓库，**一棵 Git 树**：每个游戏都是 `games/` 下的普通子文件夹，没有 submodule，
没有嵌套 `.git`。其中四个原本各自是独立的本地仓库，2026-10-04 起统一到这个仓库里就地开发，
老仓库已冻结并归档（见下文「已冻结的老仓库」）；另外三个是 2026-10-04 从 `claude-opus-5-5-demo`
整目录并入的 one-shot 成果（见下文「一批 one-shot 游戏」）。

| | 游戏 | 是什么 | 技术栈 | 入口 | 资源 |
|---|---|---|---|---|---|
| [`games/spirehold`](games/spirehold) | **Spirehold** | 塔防 roguelike，目标是盲选下"读起来就是杀戮尖塔 2" | Three.js + Vite + TS | `npm run dev` → :5173 | 26 张精灵图在 OSS |
| [`games/zombie-attack`](games/zombie-attack) | **Zombie Attack** | PvZ 冒险模式对标，9×5 草坪、13 种植物 | Three.js + WebGL2 | `npm run dev` → :5180 | 无（美术/音频全程序化） |
| [`games/tank-rally`](games/tank-rally) | **Tank Rally** | 第三人称 3D 坦克竞速，六辆坦克三圈 | Three.js + 自写 runtime 引擎 | `npm run dev` → :5173 | 音频/贴图在 OSS（尚未上传） |
| [`games/bounce-hero`](games/bounce-hero) | **弹射小英雄 Bounce Hero** | 俯视角弹射英雄射击，拖动瞄准、松手发射、弹丸反弹 | Three.js + 原生 JS | `npm run dev`（在 `local/`）→ :5173 | 音效/立绘/字体在 OSS |
| [`games/pelican-bike`](games/pelican-bike) | **鹈鹕骑自行车** | 海岸公路休闲骑行，围巾布料物理 + 昼夜循环 | Three.js r186 + 原生 JS + esbuild | `npm ci && node build.mjs` → 单文件 HTML | 无（程序化生成） |
| [`games/cf-transport-ship`](games/cf-transport-ship) | **穿越火线·运输船** | FPS 团队枪战，还原经典地图「运输船」 | Three.js r186 + 原生 JS + esbuild | `npm ci && node build.mjs` → 单文件 HTML | 无（程序化生成） |
| [`games/qq-speed`](games/qq-speed) | **QQ 飞车** | 竞速漂移，Shift 漂移 / Ctrl 氮气 / 小喷双喷，四张赛道 | Three.js r169 + 原生 JS + esbuild | `npm ci && node build.mjs` → 单文件 HTML | 无（程序化生成） |

各游戏的完整说明在它自己的目录里：`games/<名字>/README.md`。

## 资源为什么不在仓库里

七个游戏加起来 0 张图片、0 个音频文件。

- **spirehold**：37 MB 的手绘精灵图在 OSS，`src/render/sprites.ts` 直接读
  `https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/spirehold/assets/generated/<key>.png`。
  上传用 `games/spirehold/deploy/upload-assets.sh`（顺带设置 bucket 的 CORS）。
- **bounce-hero**：34 个 SFX mp3 + 2 张立绘 + Silkscreen 字体在
  `https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/bounce-hero/public/`，
  上传用 `games/bounce-hero/deploy/upload-assets.sh`。BGM 是运行时合成的，不占 OSS。
  它的 `docs/shots/` 里另有约 1.06 GB 取证截图/录音/视频，已从磁盘删除（只留抓帧脚本与测量清单）。
- **zombie-attack**：一张图都没有。美术是运行时生成的，音效全部由 WebAudio 合成——所以这个游戏不需要 OSS。
- **tank-rally**：树里写了 40 多个音频和贴图路径，但文件从不入库（README 里说清楚要你自己放）。
  `runtime/loader/asset.js` 是唯一的路径解析点，默认指向
  `https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/tank-rally/`。
- **pelican-bike / cf-transport-ship / qq-speed**：同样一张图、一个音频文件都没有，而且比上面四个还更彻底——
  esbuild 把 `three` 和全部 `three/addons` 内联进单个 HTML，贴图运行时程序化生成，音效 WebAudio 合成。
  产物里唯一的外部 URL 是上游作者的两个署名 `<a href>` 链接。

两个游戏都有商业游戏截图作为对标基准（`reference/sts2-*.jpg`、`reference/pvz/`）。它们**不入库**：本地盲选评审要用，但不是我们的东西，不该跟着仓库发布。

## 一批 one-shot 游戏

`pelican-bike`、`cf-transport-ship`、`qq-speed` 三个是一起进来的，来自独立仓库
`C:/code/projects/claude-opus-5-5-demo`（上游提交 `54adc1f`，2026-09-23）。那个仓库是一次代码生成能力实测：
每个游戏只给**一句话**提示词，单会话 one-shot 生成，源码零人工改动，直接部署上线。
上游自己的叙述和提示词原文在各游戏的 README 里，这里不重复。

和前四个不同，这三个是**一次性的外来成果**，不是在这里从零长出来的。所以有两条约定：

**一、源码逐字节复制，不许"顺手优化"。** 59 个文件里 57 个的 git blob 与上游完全一致，可以这样复核：

```bash
cd C:/code/projects/claude-opus-5-5-demo
for d in pelican-bike cf-transport-ship qq-speed; do git ls-tree -r HEAD $d; done
# 拿去和 game-lab 里 games/<d> 的 blob 对比
```

上游的卖点就是"模型写出的原样"，任何改动都会让这个实验失去意义。要改就在 game-lab 里改，别回上游改。

**二、`package-lock.json` 的 registry 被改过一次，别改回去。** 上游 `pelican-bike`（30 条）和
`cf-transport-ship`（29 条）的 `resolved` 全部指向内网镜像 `https://bnpm.byted.org/`，
外网 `npm ci` 必然失败（实测 `ECONNRESET`）。本仓库把它们换成 `https://registry.npmjs.org/`，
**只换域名，版本号和 integrity 一律没动**——`npm ci` 能过正说明两个镜像的 tarball 是同一份。
改动可复核：`pelican-bike` 的 lock 从 `2fc0fa5b` 变成 `3604927`，`cf-transport-ship` 从 `f12a9de8`
变成 `060378e3`，其余字节不动。`qq-speed` 上游本来就指向 npmjs，原样入库。

三个游戏都已实测 `npm ci` + `node build.mjs` 通过，产物 818 KB / 842 KB / 701 KB，与上游 README 声称的一致。
上游的在线链接仍然可玩（见各游戏 README）；本仓库只保证能构建。

## 建站：site/ 下的 hub 站

`site/` 是整个仓库的静态门面：landing page + 七个游戏各占一个子路径
（`/games/<名>/`），托管在 Cloudflare Pages（项目名 `game-lab`）。纯静态，
无后端；游戏自身的工具链不变，`site/build.mjs` 只负责挨个构建并收进
`site/dist/`（Vite 游戏带 `--base=/games/<名>/`，esbuild 单文件游戏直接拷贝）。

```bash
node site/build.mjs        # 本地构建，产物在 site/dist/（已 gitignore）
node site/build.mjs && npx serve site/dist   # 本地预览
site/deploy.sh             # 构建 + wrangler 手动部署（先 npx wrangler login）
```

CI 在 `.github/workflows/deploy-site.yml`：推到 master 且动了 `site/**` 或
`games/**` 就自动重建并部署，需要仓库 Secrets `CLOUDFLARE_API_TOKEN`（Pages:Edit
权限）和 `CLOUDFLARE_ACCOUNT_ID`。游戏资产（spirehold/bounce-hero，tank-rally 以后
补）在 R2 桶 `game-lab-assets`，由 `functions/assets/[[path]].js` 以 `/assets/<key>`
同源路由提供（零 CORS、边缘缓存）；桶内容用 `scripts/assets-to-r2.sh` 从青岛 OSS
镜像过来（OSS 保留作国内备份，游戏代码已不再指向它）。

## 怎么干活：只有一种方式

**所有游戏都在这个仓库里就地开发。** `games/` 下每个目录都没有自己的 `.git`，
在哪个游戏目录里 `git commit`，提交的都是这个仓库的 `master`：

```bash
cd C:/code/projects/game-lab/games/<name>
git add -A && git commit -m "…"
cd C:/code/projects/game-lab && git push
```

不需要再按游戏分仓库，也不需要 `git subtree` 同步。提交信息里写清是哪个游戏即可。

### 已冻结的老仓库（2026-10-04）

这些目录的代码都已与 game-lab 内的副本逐文件核对：blob 级**零差异**（tank-rally 只少一条指向
早已停服的 `git.spawn.co` 的 `.spawn/engine` gitlink）。它们的历史已全部收进本仓库的 `archive/*` 分支，
所以老仓库随时可以删，也不用担心丢东西。

| 老仓库 | 最后的提交 | 归档分支 | 本地 bare 备份 |
|---|---|---|---|
| `C:/code/projects/spirehold` | `981ceaa`（4 个提交） | `archive/spirehold-master` | `backup/spirehold-legacy.git` |
| `C:/code/projects/tank-rally` | `c05fbf7`（`local` 104 个提交；`master` 只有 1 个） | `archive/tank-rally-local`、`archive/tank-rally-master` | `backup/tank-rally-legacy.git` |
| `C:/code/projects/zombie-attack` | `436774a`（22 个提交） | `archive/zombie-attack-legacy22` | `backup/zombie-attack-legacy-22.git` |
| submodule 时期的 `jibuji/zombie-attack` | `86f423f`（4 个提交） | `archive/zombie-attack-submodule4` | `backup/zombie-attack-submodule.git` |

另外 `backup/tank-rally-spawn-engine.git` 存着 `git.spawn.co/engine/6.0.0.git` 那份克隆，
它的工作区是空的，game-lab 里只保留了一个 gitlink 指针（现已移除），引擎对象本身只存在于这份备份里。

老仓库根目录都放了 `ARCHIVED.md` 标记，通过 `.git/info/exclude` 排除，不弄脏 `git status`。
查老历史用 `git log archive/tank-rally-local`。**不要**再往老仓库里提交。

`games/bounce-hero` 没有外部仓库——它的代码从来只在 game-lab 里。

### 新游戏加进来

```bash
cd C:/code/projects/game-lab
mkdir -p games/<new-game>          # 把代码放进这个目录
git add games/<new-game>
git commit -m "add games/<new-game>"
git push origin master
```

然后在上面那张表里加一行。**不要**在新游戏目录里 `git init`——那会把它变成嵌套仓库，
`git add` 时又变回 gitlink 指针，就是我们刚从 zombie-attack 上拆掉的那个东西。
