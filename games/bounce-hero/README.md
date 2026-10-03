# 弹射小英雄 Bounce Hero

俯视角弹射英雄射击。拖动瞄准，松手发射，弹丸在墙上反弹，击毁推进的怪物。
手机可玩，键鼠也玩。**Three.js + 原生 JS**，无框架，构建用 Vite。

```bash
cd local
npm install
npm run dev        # → http://localhost:5173/  （端口被占就 -- --port 5174）
```

手机真机：配置里 `host: true`，同一局域网开 `http://<电脑IP>:<端口>/`。

## 运行期资源在哪

音效、英雄/枪立绘、Silkscreen 字体在 OSS：

```
https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/bounce-hero/public/
```

| 资源 | 数量 | 说明 |
|---|---|---|
| `cdn/moodboard-toon-vibrant/*.mp3` | 34（20 个在用） | 第三方音效库，**非原创**，发布前要处理授权 |
| `cdn/value.*.png` | 2 | 英雄、枪的立绘 |
| `fonts/silkscreen.css` + 4 个 woff2 | 5 | HUD 字体 |
| BGM | — | 不在 OSS：`local/src/audio.js` 运行时合成 |

- 基址常量：`scripts/game.js` 顶部的 `OSS_ASSET_BASE`；字体：`local/index.html` 的 `<link id="bh-font">`。
- 重传资源：`bash deploy/upload-assets.sh`（顺带把 bucket 的 CORS 规则装上）。
- **断网跑**：地址栏加 `?assets=local`，全部走 `local/public/` 里的本地副本（副本在本机磁盘，不入库）。
  取不到音效时 `audio.js` 的 `ensureBuf()` 还会退回程序合成，不会静默。

`docs/shots/` 下曾有约 1.06 GB 取证截图 / 录音 / 视频（3819 png + 107 wav + 2 mp4 + 65 jsonl）：
**不入 git，也已从磁盘删除**，只留 306 个取证脚本与 555 份测量清单。需要图就重跑抓帧脚本。

## 文档

| 文件 | 内容 |
|---|---|
| [`AGENTS.md`](AGENTS.md) | **先读这个**：项目速览、代码在哪、改前必知、硬规矩 |
| `docs/bug-inventory.md` | 已实测缺陷清单（动手前先看） |
| `docs/testing.md` | 取证方法：抓帧、bot、CDP |
| `docs/lead-notes.md` | 踩过的坑与方法论教训 |
| `docs/levels-design.md` | 关卡设计 |
| `docs/command-log.md` | 逐轮决策流水（188 KB，只在追溯决定时查） |

## 硬规矩

- 不要执行任何 git 写命令（`add` / `commit` / `checkout` / `restore` / `stash`）。
- 不要杀任何 `chrome.exe`，只能用你自己启动时记下 PID 的那个。
- 完成必须带证据：像素级/指标级的实测输出。