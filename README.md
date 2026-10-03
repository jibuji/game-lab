# game-lab

四个游戏，一个私有仓库。每个游戏在汇总仓库外都曾是**独立的本地 Git 仓库**，各自开发、各自提交；
这个仓库把它们放在一起，方便浏览和整体 clone。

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

## 日常同步

开发永远在各自的老地方，镜像只单向流动：

```bash
# 1. 在游戏自己的仓库里干活
cd C:/code/projects/spirehold
git add -A && git commit -m "…"

# 2. 同步进汇总仓库
cd C:/code/projects/game-lab
git subtree pull --prefix games/spirehold C:/code/projects/spirehold master --squash
git push origin master
```

四条规则，踩过坑的：

1. **在游戏仓库里提交，不要在镜像里。** `cd game-lab/games/spirehold && git commit` 提交的是**汇总仓库**——镜像目录自己没有 `.git`。
2. **`add` 和 `pull` 两头都要 `--squash`。** 只加不拉会报 `fatal: refusing to merge unrelated histories`。
3. **永远不要用 `git subtree push`。** 它推的是子仓库的提交，会把 `origin/master` 顶掉。同步只有 `pull` + 普通 `push`。
4. **tank-rally 的开发分支是 `local`，不是 `master`。** 它的 104 个提交都在 `local` 上，`master` 只有一个初始提交。同步时 ref 要写 `local`。

新游戏加进来：

```bash
cd C:/code/projects/<new-game> && git init && git commit -am "first"
cd C:/code/projects/game-lab
git subtree add --prefix games/<new-game> C:/code/projects/<new-game> master --squash
git push origin master
```

然后在上面那张表里加一行。
