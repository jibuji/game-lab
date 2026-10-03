# 测试基建使用说明（w0 test infra）

目标：用脚本驱动**真实运行中**的游戏（`window.__bh` 调试钩子 + CDP），复现关键场景、截图取证，让后续 builder/critic 都能脚本化验证。

组成：

| 文件 | 作用 |
|---|---|
| `local/src/debug.js` | 调试钩子 `window.__bh`（零依赖；动作走真实输入路径，不改 `scripts/game.js`） |
| `local/src/main.js` | 仅多 2 行：import + `mountDebug(ctx, view, hud)` |
| `tools/lib/cdp.mjs` | web-access CDP Proxy 极简客户端 + `wake()`（bringToFront） |
| `tools/bot.mjs` | 会玩的机器人：自动打多波/整局，输出 state 快照序列 |
| `tools/capture.mjs` | 场景截图取证（PNG 原尺寸）+ 任意 URL 截图（盲评对） |

## 0. 前置条件

1. **dev server**（挂了才需要起）：
   ```bash
   cd local && npx vite --port 5173
   ```
   验证：`http://localhost:5173/` 返回 200。
2. **CDP proxy**（每次新会话先跑一次）：
   ```bash
   node "C:\Users\T14P\.agents\skills\web-access\scripts\check-deps.mjs" --browser chrome
   ```
   预期输出 `proxy: ready (Chrome)`；proxy 地址 `http://localhost:3456`（环境变量 `CDP_PROXY` 可覆盖）。
   **必须加载 web-access skill 并遵循其指引**（含对用户的自动化风险提示、tab 用完即关等）。
   换浏览器前先 `pkill -f cdp-proxy.mjs` 再重跑 check-deps。

## 1. `window.__bh` API 清单

页面加载后 `window.__bh` 可用（`__bh.ready === true`）。所有“玩家动作”都走 `ctx.pushInput -> scripts/game.js onInput` 真实输入路径。

| API | 说明 |
|---|---|
| `ctx` / `view` / `hud` | 宿主引用（`local/src/ctx.js`、`world.js`、`hud.js`） |
| `state()` | 快照：phase/level/round/waves/hp/maxHp/coins/combo/bestCombo/balls/ballsLeft/flyingBalls/kills/dmg/revives/speed/paused/menu/cards/rerolls/skills/lastPick/boss/monsterCount/monsters[]/result。`monsters[]` 每项 `{id,kind,x,z,hpText,visible}` |
| `monsters()` | 只要怪物列表（同上 `monsters[]`） |
| `target()` | 当前最佳目标：最下排（z 最大）优先，其次靠中线 |
| `aimTo(point)` | 瞄准，真实指针路径（down→move）。point 三选一：`{x,z}` 世界坐标（球平面）、`{u,v}` 屏幕 0..1、`{px,py}` 像素 |
| `fire()` | 松手发射（真实 up 事件）。无前置 `aimTo` 时自动瞄 `target()`。返回 `{ok, phase}` |
| `pickCard(i)` | 选第 i 张技能卡（0..2，真实 pick 输入） |
| `startLevel(n)` | 开第 n 关（真实 level 输入；钩子先把 `S.unlocked` 提到 n 以绕过关卡锁，本地 ctx `devOpen=false`） |
| `revive()` | 免费复活（真实 revive 输入，仅 `phase==="over"` 且未复活过） |
| `setSpeed(x)` | 游戏倍率 0.1..20（`update()` 直接读 `S.speed`；真实 speed 输入只在 1/2 间切换） |
| `setHp(x)` | 调试：直接写 `state.hp`（真实路径只有 hurt/heal；gameover 场景用它稳定复现） |
| `forceWave(n)` | **跳波测试（仅调试钩子）**：只改 `state.round`，不动场上怪物；下一次出怪/涨血按新波次计算 |
| `demoStep(opts?)` | 一步演示：aim→打最下排怪 / cards→按优先级选卡 / over→（`opts.revive` 时）复活；返回 `{action,...}` |
| `worldToScreen({x,z})` / `screenToWorld({u,v})` | board.js 投影换算 |
| `errors()` | 从页面加载起收集的 `console.error` / `window.onerror` / `unhandledrejection`（控制台报错取证） |
| `board` / `colX` / `rowZ` | 棋盘常量与列/行坐标 |

## 2. 跑 bot（自动打一局）

```bash
# 整局（打到自然结束：通关/死亡），状态快照落 tools/out/bot-<时间戳>.jsonl
node tools/bot.mjs --waves 0 --speed 4

# 指定关卡/波数/复活/日志路径
node tools/bot.mjs --level 1 --waves 10 --revive --speed 2 --log tools/out/demo.jsonl
```

参数：`--url`（默认 `http://localhost:5173/`）、`--level`、`--waves`（打到超过该波即停；**0 = 不设上限，打到自然结束**）、`--revive`（死了用免费复活继续）、`--speed`、`--max-min`（墙钟上限，默认 15）、`--step-ms`、`--log`、`--keep-open`。

行为：开自己的后台 tab → `wake()` 置前 → `startLevel` → 循环：读 `state()`，aim 阶段瞄最下排怪物并 `aimTo+fire`，volley/step 等打完，cards 阶段按优先级（power>multi>crit>rocket>pierce>…）选卡，over 阶段按参数复活或停。结束打印 summary（wavesPlayed / kills / dmg / coins / bestCombo / consoleErrors）并关 tab。

## 3. 截图取证

```bash
# 游戏场景序列（默认全跑），输出 docs/shots/w0-test/<YYYYMMDD-HHmmss>_<scene>.png + manifest.json
node tools/capture.mjs --scenes start,aim,volley,hit,card,boss,gameover

# 只截某几个场景
node tools/capture.mjs --scenes boss,gameover --out docs/shots/w0-test

# 任意 URL 截图（后续截对标品做盲评对）
node tools/capture.mjs --url https://example.com --label ref-home --wait 5000
```

场景定义（每个场景都从 `startLevel` 全新开局，互不污染）：

| 场景 | 驱动方式 | 画面 |
|---|---|---|
| `start` | 开局静置 | 初始两排怪 + 英雄 |
| `aim` | `aimTo` 最下排怪物，不发射 | 预览弹道虚线 + 枪管转向 |
| `volley` | `fire` 后 `flyingBalls>0` 立刻截 | 子弹飞行中 |
| `hit` | volley 中 `combo>0` 的瞬间 | 命中特效 + 伤害数字 |
| `card` | `forceWave(3)` 打完一 volley 进第 4 波 | 技能卡三选一面板 |
| `boss` | `forceWave(9)` 打完一 volley 进第 10 波 | BOSS 登场（落地动画后截） |
| `gameover` | `setHp(0)` 走真实 `gameOver` 判定 | 死亡结算面板 |

输出文件名带时间戳与场景标签；同目录 `manifest.json` 记录每张图截取时的 state 快照；`manifest.jsonl` 追加历史。

## 4. 常见坑

1. **隐藏 tab 里游戏不跑**（最重要）：Chrome 对不可见 tab 暂停 `requestAnimationFrame`，而游戏主循环是 rAF 驱动的 —— 后台 tab 里 state 永远是 `phase:null`。`tools/bot.mjs` / `tools/capture.mjs` 已自动 `wake()`（CDP `Page.bringToFront` + `Emulation.setFocusEmulationEnabled`）。wake 的 browser-WS 地址从 Chrome 的 `DevToolsActivePort` 读取真实 wsPath（`/devtools/browser/<GUID>`，支持多客户端；**裸 `/devtools/browser` 别名在多客户端下会挂死**，可用 `CDP_BROWSER_WS`/`CDP_PORT` 覆盖）。**手动在控制台调试时也要把游戏 tab 置前**。bot 运行中用户切走 tab 会被抢回前台；两个工具并发跑会互相抢前台，串行跑。
2. **AudioContext 不出声**：浏览器要求用户手势才允许出声，脚本驱动（合成输入）不解锁音频 —— 静音是正常的，不影响任何游戏逻辑与画面。用 `/clickAt`（真实鼠标）或手动点一下页面可解锁。
3. **vite 热更新 vs 刷新**：改 `local/src/**` 或 `scripts/**` 后 vite HMR 会整页 reload（该工程没有模块热接受）；已经开着的 tab 若错过 reload 或 HMR 断线，手动 Ctrl+R。`window.__bh` 是页面加载时由 `debug.js` 建的，刷新后重建；`__bh.errors()` 也是从加载起重新收集。**验证脚本前先确认目标 tab 跑的是新代码**（`__bh.version` 可查）。
4. **`startLevel` 的关卡锁**：本地 ctx `devOpen=false`，game.js 只允许 `S.unlocked` 以内的关卡；`__bh.startLevel(n)` 会先把 `unlocked` 提到 n（改 state 不改逻辑），并走真实 level 输入。注意 `store.js` 会把 state 持久化到 localStorage（unlocked/level/speed…）。
5. **`forceWave` 只改 `state.round`**：不动场上已有怪物；BOSS 只在 `round % 10 === 0` 的出怪时生成（`bossEvery: 10`），技能卡每 3 波一送（`cardEvery: 3`，进入第 4/7/10… 波时弹出）。跳波后下一 volley 的出怪/血量按新波次算。
6. **截图尺寸 = 浏览器窗口视口**（原尺寸 PNG，不缩放）；盲评对要求同尺寸时先统一窗口。
7. **`__bh.errors()` 只收 `console.error` 级**：`console.warn`（如 `ctx.log` 的“score submit failed”，本地 store 的正常提示）不算报错。
8. **代理超时/掉线**：`CDP 命令超时` 时先 `curl -s http://localhost:3456/health`，再重跑 check-deps；tab 失效就重新 `/targets` 拿新 id。
   **已遇到过的真实故障**：Chrome 弹出远程调试**授权弹窗**（check-deps 会提示「浏览器可能有授权弹窗，请点击『允许』」），
   在点「允许」之前所有 CDP WebSocket 握手都会挂起（TCP/HTTP 正常、WS 不响应），bot/capture 全部报
   `wake(bringToFront) failed: browser WS connect timeout` 或 `/new` 超时。处理：重跑
   `node "C:\Users\T14P\.agents\skills\web-access\scripts\check-deps.mjs" --browser chrome`，看到提示后去浏览器点「允许」，
   输出 `proxy: ready` 即恢复（2026-09-30 实测约几分钟内恢复）。
9. **[历史坑，已修复] `heal()` 曾刷 `TypeError: Cannot create property 'x' on number '1'`**：`heal()` 的回血柱动画
   早期写法 `animate(..., { "scale.x": ..., "scale.z": ... })`，而 ctx 对象 `scale` 是数字，`tween.js setPath`
   走到 `1.x = v` 就每帧抛错（`#err` 红条盖在画面底部、tween 全停）。2026-09-30 由游戏侧修复
   （`scripts/game.js` heal() 改为标量 `scale` 动画，见该行注释）。若再见 `setPath` 报错，按同模式排查
   「对数字 `scale` 用 `a.b` 点路径动画」的调用。
10. **并发负载会污染性能数字（P11 实测踩到）**：同一台机器上并行 agent 跑自己的 Chrome/vite 时，
    相隔几分钟的两次帧率测量**不可直接比较**（P11 曾测到「优化后平板 20.5→11.4 fps」这种反向结果）。
    要判断「有没有变快」必须用 `docs/shots/p11-r1/_paired.mjs` 的**交替配对 A/B**（A/B 在同一循环里来回跑，
    逐轮配对后取中位数），不要用单点对比。
11. **几何合批的失败模式是「静默消失」**：合并时如果顶点算出 NaN，`geometry.boundingSphere` 就是 NaN，
    `frustumCulled` 会把整批**静默剔掉**——画面少一半，`renderer.info` 一个异常都不报。
    合批类改动必须配「整帧像素对比」（`docs/shots/p11-r1/_visual-ab.mjs`），靠 `renderer.info` 兜不住。
12. **headless ≠ 软件渲染**：`--headless=new` 在本机会拿到真 GPU（ANGLE/D3D11/Iris Xe）。
    如果换到别的机器/参数落到 SwiftShader，帧时结论全部作废——先用
    `node docs/shots/p11-r1/_gl.mjs` 确认 `UNMASKED_RENDERER_WEBGL`。

## 5.1 手机适配与性能取证（P11）

单独一套脚本，因为手机这件事有几条和桌面取证完全不同的规则。

### 前置：自己的 dev server

`docs/shots/p11-r1/vite.config.p11.mjs` 是 P11 自建的镜像配置（`root` 仍是 `local/`），起在 **:5175**：

```powershell
cd local; npx vite --config ..\docs\shots\p11-r1\vite.config.p11.mjs
```

原因见本文件 §4-11 之后的「跨块发现」：`local/vite.config.js` 里的 `resolve.alias["builtin/tween"]` 和 yaml 插件
是 `scripts/game.js` 能不能加载的关键，谁用裸对象配置接管 5173，页面就整个起不来。
配置里还有 `server.fs.allow`（配置文件放在 `docs/` 下会让 vite 的 workspace-root 探测落到 `docs/`，
`scripts/` 就 403 了）和 `watch.usePolling`（绕开 Windows 上别的 agent 写临时文件把 vite 打死的 EBUSY）。

### 脚本一览（都在 `docs/shots/p11-r1/`，`node <file> --help` 看参数）

| 脚本 | 干什么 |
|---|---|
| `_perf.mjs` | 四档视口（390×844 竖 / 844×390 横 / 768×1024 平板 / 1280×720 桌）× 真实输入跑 N 秒，输出帧时均值/p50/p95/p99/max、>33ms/>50ms 占比、每 5s 分桶、`Runtime.getHeapUsage` 曲线、GC 后泄漏轮次、`Performance.getMetrics` 的脚本/布局拆分 |
| `_paired.mjs` | 交替配对 A/B（A/B 在同一循环来回跑），抵消机器漂移。**判断「优化有没有用」只能用这个** |
| `_ab.mjs` | 渲染质量档位 A/B（关阴影 / 降 DPR / 关 fx），用 `window.__bh.view.renderer` 在线切 |
| `_touch.mjs` | 真 `Input.dispatchTouchEvent`：单指拖动发射 / 轻点 / 鼠标对照 / 多点误触（战场 + HUD 芯片两档） |
| `_layout.mjs` | 安全区审计（注入模拟刘海/横条 → 逐个 HUD 叶子节点量是否被遮、重叠多少）+ 横竖屏旋转审计 |
| `_visual-ab.mjs` | 合批前后整帧 `gl.readPixels` 逐字节对比 + 逐物体三角面/包围盒不变量对比 |
| `_probe-*.mjs`、`_gl.mjs` | 单点诊断：draw call、材质签名分布、合批产物、NaN 溯源、fx 手机档、WebGL 后端 |

### 常用命令

```powershell
# 帧率矩阵（手机/平板 4× CPU 降速，桌面 1×）
node docs/shots/p11-r1/_perf.mjs --tag mytag --sec 20

# 60s 连打 + 泄漏轮次（每轮 GC 后读活对象堆）
node docs/shots/p11-r1/_perf.mjs --tag soak --sec 60 --cycles 3 --vps phone-portrait --noshot

# 合批前后的配对 A/B
node docs/shots/p11-r1/_paired.mjs --vp phone-portrait --cpu 4 --sec 10 --reps 3

# 触屏取证
node docs/shots/p11-r1/_touch.mjs --tag before     # 改代码前
node docs/shots/p11-r1/_touch.mjs --tag after      # 改代码后

# 安全区 + 横竖屏（六个 HUD 状态 × 三档视口）
node docs/shots/p11-r1/_layout.mjs --tag after
```

### 新增的页面内开关（都只在取证时用）

| 开关 | 作用 |
|---|---|
| `?perf=1` | `window.__perf` 暴露每帧四段耗时（update / ctx.tick / hud.sync / view.render）——定位瓶颈用 |
| `?nomerge=1` | 关闭静态街景合批与角色合批——`_paired.mjs` 的 A/B 侧与视觉回归都用它 |
| `window.__bh.view` | 多了 `renderer / scene / camera / views / syncSize / mergeInfo`——在线切质量档、读 draw call |

### P11 沉淀下来的取证规矩

1. **截图必须 `fromSurface:true`**（后台 tab 用 `false` 永远返回冻结帧）。
2. **窄视口必须走 `Emulation.setDeviceMetricsOverride`**（Chrome 桌面最小窗宽 500）。
3. **自己的 Chrome + 自己的 CDP 端口 + 自己的 tab**，绝不关别人的 tab。
4. **页面内仪表要用 `Page.addScriptToEvaluateOnNewDocument` 注入**（Vite 会在别的 agent 改文件时整页 reload，
   手动注入的仪表会被冲掉，然后整个取证用例「莫名其妙地什么都不发生」）。
5. **rAF 帧时要去重同时间戳**（Chrome 追帧时会对同一帧回调多次），否则会造出 0ms 假帧把分位数拉漂亮。
6. **安全区要用注入 CSS 模拟**（把 `--spawn-safe-area-*` 钉成 iPhone 级别值）并画红纹覆盖层，
   断言用「每个 HUD 叶子节点的 rect vs 安全矩形」，不靠肉眼。
7. **合批类改动必须配整帧像素对比**，理由见 §4-11。

## 5. 目录与产物约定

- bot 运行日志：`tools/out/*.jsonl`（JSONL：snapshot/fire/pickCard/revive/summary）
- 截图产物：`docs/shots/w0-test/*.png` + `manifest.json`
- 验证证据：`docs/logs/w0-test-infra.md`
- 手机适配与性能取证：`docs/shots/p11-r1/`（工具 + JSON 数据 + 截图），结论在 `docs/logs/P11-r1.md`
