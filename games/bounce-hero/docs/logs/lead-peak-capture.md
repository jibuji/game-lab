# 取证 agent · 弹丸命中敌人的「整场景峰值帧」

> 取帧时间：**2026-10-01 04:52:17 UTC**（本地 12:52）
> 交付目录：`docs/shots/p4-lead-peak/`
> **全程没有改过任何游戏源码**（`local/src/**`、`scripts/**`、`local/index.html` 一个字节都没动），
> **没有执行过任何写 git 的命令**（`add / commit / checkout / restore / stash / push` 一次都没有）。
> 新增文件只在 `docs/shots/p4-lead-peak/`（取证脚本与产物）和本文件。

---

## 0. 结论先说

| 项 | 值 |
|---|---|
| 峰值整帧 | `docs/shots/p4-lead-peak/peak-full.png` |
| **它的实际像素** | **2208 × 968**（当场解码 PNG 的 IHDR 校验通过，不是估的） |
| 峰值帧特写 | `docs/shots/p4-lead-peak/peak-zoom.png`（1248 × 792，clip 520×330 @2.4×） |
| 取帧时源码树哈希 | **`25d3292a3082a07e505a`**（61 个文件；PASS B 取帧前/取帧后**逐位相同**） |
| 命中点（世界坐标） | `x=0.00124, y=0.35, z=-4.08`（`game.js onHit` 的真实接触点 `cp`） |
| 命中点（整帧像素） | `(1104, 208)` |
| ROI 热度 | **10721 px**（占 170×130 ROI 的 **48.511%**）：white 10272 / gold 449 / magenta 0 |
| 控制台报错 | **0**（两路都是） |
| 画幅闸门 | 尺寸 **PASS**、平铺 **PASS**（minMAD 见 §4） |

### 一句明确定性

> **这是「语义命中帧」，不是「撞击峰值帧」。**
>
> 峰值帧的年龄是 **80ms**（球接触怪物之后约 4.8 帧 @60fps）。这一帧里冲击环已经完全张开、
> 金色核心 + 白色环带把接触点那一块 ROI 填到 48.5%、`-541` 的跳字满亮 —— 也就是
> 「打中了、掉了多少伤害」这件事在画面上**最好读**的一帧。
>
> **真正的撞击瞬间是另一个文件**：`docs/shots/p4-lead-peak/passB/a000.png`（age=0ms，
> 粒子被钉在接触那一刻）。它的 ROI 热度只有 **5842 px（26.4%）**，反而**低于** 80ms 那一档。
>
> 所以如果 critic 要判的是「打击反馈的**瞬时**冲击力」，该看 `a000.png`；
> 如果要判的是「命中这件事在整场景里读不读得出来」，该看本轮的 `peak-full.png`。
> 两者我都放在交付目录里，不替你选。

---

## 1. 怎么绕过那个代理（lead 交代的坑）

`docs/shots/p4-r3/_burst.mjs` 经 `tools/lib/cdp.mjs`，而 `cdp.mjs` 的 `PROXY` 默认
`http://localhost:3456`（web-access skill 的 CDP 代理），依赖**用户宿主 Chrome 的「允许远程调试」开关**。
用户刚重启浏览器、开关没开，`POST /new` 一直 500 —— 报的就是「本次指定的浏览器是 chrome，但没连上」。

**没有去绕 `CDP_PROXY` 那三个环境变量，直接换了整条链路**（`docs/shots/p4-lead-peak/_lib.mjs`）：

```
GET  http://127.0.0.1:9499/json/version        → 拿带 GUID 的 webSocketDebuggerUrl
WS   ws://127.0.0.1:9499/devtools/browser/<guid>
       Target.createTarget → Target.attachToTarget(flatten) → 自建 Runtime.evaluate 会话
```

* 不用写死 GUID：每次现读 `/json/version`，所以换 Chrome 也不用改代码。
* **裸 `/devtools/browser` 别名确实不能用**（P12 的结论复现），全程走 GUID 全路径。
* **全程没碰 3456 代理、没碰用户浏览器、没 spawn 任何 chrome.exe**，
  只 `Target.closeTarget` 掉自己开的 tab，收尾用 `Browser.close` 关掉 lead 给的那一棵（见 §6）。

### 画幅

`Emulation.setDeviceMetricsOverride({width:2208, height:968, deviceScaleFactor:1})`
+ `Page.captureScreenshot{fromSurface:true}` ⇒ 实测出图**正好 2208×968**，
`innerWidth/innerHeight` 与 canvas backing store 也都是 2208×968 / dpr=1。

---

## 2. 两条取证路线（互为交叉验证，都不肉眼挑帧）

| | PASS A · 慢放连拍 | **PASS B · 1× 原速命中即冻（主证据）** |
|---|---|---|
| 手法 | `ctx.emit('slowMo',{scale:0.02})` 把 dt 拉低，世界/粒子/冲击环一起变慢 | 1× 原速跑真实对局，在 `shockwave` emit 里把 `ctx.hitUntil` 顶到未来并每 10ms 重挂 ⇒ `timeScale()≡0`、`fx.step(0)`，粒子停在撞击那一刻；之后用 `__fx.step(dt)` 手动推进 |
| 为什么是它 | 交叉验证用 | 慢放下球的拖尾吃**未缩放**的 dt，会把 alpha 池灌到 **420/420**，**挤掉命中自己的粒子**（P4-R5 的取证假象）。PASS A 每帧 `alpha:420/420` 就是这个；PASS B 是 78~108，干净 |
| 采样 | 命中后连拍 10 帧，age 8~165ms | age = 0/16/32/48/80/112/144/176/208/256/320 ms（12 帧） |
| 峰值 | burst-07，roiA 34464 | **a080，接触点 ROI 10721** |

两路的热度曲线形状一致（都是先升后降），互为佐证。

**年龄阶梯为什么铺到 320ms**：实测 0→80ms 热度**单调上升**（5842→6275→6861→7880→10721），
在 80ms 收尾就等于把**边界当峰值**。铺到 320ms 后确认 80ms 是**内部极大值**
（112ms=10420 已回落，144ms 直接掉到 3544），`manifest.json` 里 `ladderPeakIsInterior: true`。

### 对游戏逻辑动过的地方（只有观察，没有逻辑）

1. `ctx.hitUntil` 每 10ms 重挂 —— P4-R7 的老配方，不重挂会被 hitstop 处理器夹回 120ms。
2. `__fx.trail = () => {}` —— 掐掉球的拖尾（P4-R7 同款，理由同上）。
3. `ctx.flashes` 的 `until` 重挂，**仅 age=0 那一档**：50ms 的怪物白剪影否则会在抓帧的
   1~6 秒里过期几十次，冻结帧就只剩「撞击减去白剪影」，那不是玩家看到的那一帧。
4. age>0 的档按 P4-R7 的 NOFLASH 纪律 `ctx.flashes.clear()`（3 帧的剪影会盖住接触点核心窗）。
   —— 所以 **age 0 与 age>0 之间不可直接比大小**，各档内部可比。
   （本轮实测 a000 与 a000-noflash 的 ROI 热度只差 2px：5842 vs 5840，说明剪影基本不在 ROI 里。）

---

## 3. 选帧口径（逐字沿用 `_rank.mjs`，不肉眼）

* ROI = 接触点邻域 **170×130 CSS px**（dsf=1 ⇒ 就是 170×130 图上像素），刻意避开两侧护栏黄柱。
* `heat = white(R≥235,G≥225,B≥200) + gold(R≥200,G≥130,B≤110,R−B≥100) + magenta(R≥170,B≥140,G≤90)`。
* 峰值帧 = heat 最大的一帧。分类阈值与 `p4-r3/_lib.mjs`、`p4-r7/_lib.mjs` **完全一致**（同一把尺子）。
* 两把尺子各自排：
  * `roiA` = 特写图固定分数位（`_rank.mjs` 原版口径）
  * `roiB` / `fullRoi` = 以 `game.js onHit` 的**真实接触点** `cp` 为心
  * 两者结论一致：都是 **a080**。
* **热像素质心**（`manifest.json` → `peak.roiCentroid`）= `(1102, 199)`，接触点 `(1104, 208)` ——
  质心落在接触点旁边 2px/9px，证明 ROI 真的盖住了爆点（这是 P4-R7 闸门②的加强版：
  上一轮栽过「clip 按开火前投影算、接触点在 ROI 外，于是抓到一片静止空画面」）。

---

## 4. 修掉的三个 bug（都是这一轮踩出来、且都会**静默产出假证据**的）

### ① 并行抓帧 ⇒ 整帧被吐成横向平铺的假图（最危险）

`Promise.all([grabBuf(整帧), grabBuf(clip scale=2.4 的特写)])` 时，
带 `scale` 的 clip 抓帧会临时改渲染缩放，和并发中的整帧抓帧打架，
整帧被吐成**横向平铺**的图 —— **平铺周期恰好 = 特写图像素宽 520×2.4 = 1248**。

* 它**不报错**，**尺寸还是对的 2208×968**，肉眼看只是「画面重复了」——
  上一轮就是因为「来路不明的图」毁掉一次判决，这种正好是来路不明的图。
* 修法：① 抓帧改**串行**（多花 ~150ms）；② 加**平铺闸门**。
* 平铺闸门不能用「逐像素相等」抓 —— 屏震的 `Math.random()` 让两份拷贝有细微差异，
  实测逐像素相似度只有 0.05~0.15，抓不到。
  改用**块级周期性**：降采样成 64×64 块均值网格，扫所有位移取平均绝对差 MAD 的最小值。
  标定结果（`docs/shots/p4-lead-peak/_calib.mjs`）：

  | 帧 | minMAD | 判定 |
  |---|---|---|
  | `smoke-full.png`（好） | 18.47 | ok |
  | `probe-a-plain.png`（好） | 18.47 | ok |
  | `passB/a000-zoom.png`（好，特写） | 20.37 | ok |
  | `peak-full.png`（坏，平铺） | 8.43 | **TILED** |
  | `passB/base.png`（坏，平铺） | 9.14 | **TILED** |
  | `passA/burst-00.png`（坏，平铺） | 10.08 | **TILED** |

  阈值取 12（好坏之间 10.1 / 18.5 的中间）。**每一张整帧落盘前都过这道闸门，不过就抛错整轮作废。**

### ② 排名器把两套坐标系的接触点搞混 ⇒ 整帧 ROI 恒为 0

`contactLocalInZoom`（520×330 clip 局部 CSS px）和 `contactPx`（整帧图上像素）被我当成同一个用，
结果整帧 ROI 切到一片空地，**每一帧 heat 都是 0**，排名整个作废（还差点把 burst-00 当峰值交上去）。
两套坐标系必须分开传。

### ③ PASS B 的年龄档在解冻后才推进 ⇒ 16/32/48/80ms 四档全是空画面

我原来在拍完 a000 后 `clearInterval` + `ctx.flashes.clear()`，**顺手把冻结也解了**。
主循环的 `fx.step(dt×1)` 立刻把撞击粒子全飞完，等到再 `__fx.step(0.004)` 时已经没有粒子了 ——
实测四档的活体粒子全是 `0/0/0`（P4-R7 踩过一模一样的坑：5 档 heat 完全相同、暖像素 0）。
修法：**只关白剪影的重挂、`hitUntil` 继续续**（并加断言 `timeScale()===0`），age>0 才允许粒子为 0。

另外还修了一个低级但致命的死锁：`browserWs()` 里 `ws.onopen` 挂在 `st.ready` 这个 Promise
**创建之前**赋值，于是 `onopen` 根本没装上、`await bws.ready` 永久挂住（第一次冒烟测试卡了 3 分钟）。

---

## 5. 取帧时源码树在动（重要，lead 需要知道）

任务里点名的树哈希 **`779afd42831204f165ed`**，我开跑前复核过，**当时确实还是这个**；
但取帧期间有并行 agent 一直在改 `local/src/world.js`（28015 → 43794 → 44713 → 45132 字节…），
树哈希连续变了 6 次：`779afd42… → 8d61f03f… → 345249dc… → 6198c76d… → ce2f5782… → 77d7b15b… → 937e8a71… → f9e7102a… → 5e4eefb8… → 25d3292a…`。

**所以本轮交付的帧不可能绑定在 `779afd42831204f165ed` 上 —— 那个源码状态已经不存在于磁盘。**
本轮绑定的是 **`25d3292a3082a07e505a`**，取帧前/取帧后**逐位相同**（`manifest.json` → `srcHash`）。

为这件事专门改的判定逻辑：
* 树哈希**只包住 PASS B 那 ~40 秒**（交付帧就来自 PASS B）；PASS A 那 2.5 分钟的窗口
  如实记录（`stableDuringPassA`）但**不参与作废判定** —— 实测 3 次尝试全被 PASS A 窗口里的
  并行改动否掉，而 PASS B 窗口一直是稳的。
* 取帧前先等源码树静默 30s（上限 90s），静默不下来就带警告开跑并如实记哈希，**不装作没看见**。
* 页面侧另有 RELOAD 守卫（`performance.now()` 单调 + `__bh`/`__pg` 存活）——
  并行改文件触发 Vite 整页 reload 时立刻判废重来，绝不拿半份证据当完整证据。

---

## 6. Chrome 处置

* **全程一个 chrome.exe 都没杀过**，只 `Target.closeTarget` 掉自己开的 tab。
* 收尾用 CDP `Browser.close` 优雅关掉 lead 给的那一棵（**只针对 :9499 那个无头实例**），
  不是 `Stop-Process` 扫 `chrome.exe`。
* 用户自己的浏览器（PID 89780 的 3456 代理那一套）**全程没碰**。

---

## 7. 产物清单

| 文件 | 说明 |
|---|---|
| `peak-full.png` | **峰值整帧，2208×968** |
| `peak-zoom.png` | 同帧命中点特写，1248×792 |
| `manifest.json` | 峰值帧名/实际像素宽高/命中点坐标/ROI 热度/四个年龄档/完整年龄阶梯/源码树哈希/时间戳/两路交叉验证/逐帧全量读数 |
| `passB/a000.png` | **真正的撞击瞬间**（age=0ms），2208×968 |
| `passB/a016…a320.png` | 精确年龄档阶梯（每档都有整帧 + 特写） |
| `passA/burst-00…09.png` | 慢放连拍（交叉验证） |
| `capture-summary.json` | 取帧摘要 + 四个树哈希 |
| `_lib.mjs` | 直连 CDP 库 + 零依赖 PNG 解码 + 平铺闸门 |
| `_peak.mjs` | 取帧（PASS A + PASS B） |
| `_rank.mjs` | 复判选帧 + 产出交付物 |
| `_diag.mjs` `_tile.mjs` `_period.mjs` `_calib.mjs` `_probe.mjs` `_smoke.mjs` | 排障脚本（bug①②③ 的定位过程，留档） |

复现：

```powershell
cd docs/shots/p4-lead-peak
$env:PEAK_QUIET="30000"; $env:PEAK_TRIES="4"
node .\_peak.mjs     # 取帧（需 :9499 的无头 Chrome + :5173 的 dev server 都在跑）
node .\_rank.mjs     # 复判 + 产出 peak-full.png / peak-zoom.png / manifest.json
```
