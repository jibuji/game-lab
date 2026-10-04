# game-lab

四个游戏，一个私有仓库，**一棵 Git 树**：每个游戏都是 `games/` 下的普通子文件夹，没有 submodule，
没有嵌套 `.git`。四个游戏原本各自是独立的本地仓库，2026-10-04 起统一到这个仓库里就地开发，
老仓库已冻结并归档（见下文「已冻结的老仓库」）。

| | 游戏 | 是什么 | 技术栈 | 入口 | 资源 |
|---|---|---|---|---|---|
| [`games/spirehold`](games/spirehold) | **Spirehold** | 塔防 roguelike，目标是盲选下"读起来就是杀戮尖塔 2" | Three.js + Vite + TS | `npm run dev` → :5173 | 26 张精灵图在 OSS |
| [`games/zombie-attack`](games/zombie-attack) | **Zombie Attack** | PvZ 冒险模式对标，9×5 草坪、13 种植物 | Three.js + WebGL2 | `npm run dev` → :5180 | 无（美术/音频全程序化） |
| [`games/tank-rally`](games/tank-rally) | **Tank Rally** | 第三人称 3D 坦克竞速，六辆坦克三圈 | Three.js + 自写 runtime 引擎 | `npm run dev` → :5173 | 音频/贴图在 OSS（尚未上传） |
| [`games/bounce-hero`](games/bounce-hero) | **弹射小英雄 Bounce Hero** | 俯视角弹射英雄射击，拖动瞄准、松手发射、弹丸反弹 | Three.js + 原生 JS | `npm run dev`（在 `local/`）→ :5173 | 音效/立绘/字体在 OSS |

各游戏的完整说明在它自己的目录里：`games/<名字>/README.md`。

## 资源为什么不在仓库里

四个游戏加起来 0 张图片、0 个音频文件。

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

两个游戏都有商业游戏截图作为对标基准（`reference/sts2-*.jpg`、`reference/pvz/`）。它们**不入库**：本地盲选评审要用，但不是我们的东西，不该跟着仓库发布。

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
