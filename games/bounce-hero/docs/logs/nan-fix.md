# NaN 几何体诊断报告（nan-fix）

- 诊断人：NaN 几何体诊断 agent（子 agent，只诊断 + 最小修复）
- 时间：2026-09-30 21:35 – 21:55
- 分支：`local`（HEAD `81c55ff`）
- 结论一句话：**NaN 不在 `scripts/gen/{board,barrier,pillar}.js` 或 `local/src/geom.js`，而在 `local/src/world.js` 的静态合批 `mergeStatic()`；该缺陷已被 P11 在 21:34 修好（commit `1a36202`），本次未改任何源码，只做了定位、机制证明与验证。**

---

## 1. 根因（确切文件与行）

**文件**：`local/src/world.js`，函数 `mergeStatic()`（P11 静态街景合批）
**修复前的第 182 行**（`git show 042be55:local/src/world.js` 可复现，042be55 = 21:25 的版本）：

```js
180:      for (let i = 0; i < cnt; i += 3) {
181:        for (const [dst, src] of mirror ? [[0,0],[1,2],[2,1]] : [[0,0],[1,1],[2,2]]) {
182:          const k = (o + i + src) * 3, d = (o + i + dst) * 3;   // ← BUG
183:          const x = p[k], y = p[k + 1], z = p[k + 2];
184:          pos[d] = tmp.elements[0]*x + ... ;
```

- `p` = **当前 item 自己**的顶点数组（长度 `cnt*3`）
- `o` = 写进合批大数组 `pos` 的**累计偏移**（第 j 个 item 之前已经写过多少顶点）
- 写用 `d = (o+i+dst)*3`（对的），读却也加了 `o`：`k = (o+i+src)*3`

后果有两层，第二层更隐蔽：

1. **越界读 → NaN**：除第一个 item（`o === 0`）外，所有 `o + i + src >= cnt`，在 `Float32Array` 上越界读出的是 `undefined`（不是 NaN），一参与四则运算立刻变成 `NaN`。
2. **越界前的那一段读到的是同一 item 的错误顶点**（索引被平移了 `o`），数值有限但几何错位。

所以每个合批批次的第 1 个 item 顶点正常、其余基本全 NaN —— 这与实测 dump 完全一致。

**为什么报错是 `computeBoundingSphere` 而不是别的**：`Frustum.intersectsObject()` 对每个 `frustumCulled` 的 mesh 调 `geometry.computeBoundingSphere()`；半径算成 NaN 后 `intersectsSphere()` 恒 false → **整批 mesh 被静默剔掉，画面上就是「半个街景凭空消失」**，同时每条几何体各打一条 `console.error`（三月的 dump 里一共 120 条 = 119 个几何体 + 1 条别的）。

## 2. 为什么不是 gen 脚本 / geom.js

- 用**纯 Node**（`docs/shots/nan-fix/_gen-node.mjs`）直接跑 5 个生成脚本，每次 `tri()` 都断言 9 个参数有限：
  `board 8722 tris / barrier 3112 / pillar 2188 / monster(green|blue|boss|heal|mystery) / hero(body|gun)` → **badTris = 0，nanNums = 0**。
- `local/src/geom.js` 的 `tri()` 里 `Math.hypot(...) || 1` 已经防了零向量；`addOutline()`（world.js）里 `Math.hypot(...) || 1` 同样防了零向量。两者都**不是** NaN 来源。
- 家长给的坐标线索（x≈-3.66~-4.30 / y≈1.19~1.72 / z≈2.79~3.14）确实是左立柱那对绿紫大荚（`pillar.js:56-60`，世界坐标 x = -3.95∓0.19±0.18、y = 1.19~1.72、z ≈ 2.75~3.15），但那**不是病灶、只是恰好在同一条合批几何体里**：录下来的 dump 显示被污染的是**整棵街景的每一个合批批次**（board 地砖、棋盘格、斑马线、路缘、路灯、树、售货亭、侧楼、护栏、两侧立柱…… 共 119 个几何体）。dump 里有限顶点的坐标是**世界坐标**（例如立柱荚 x≈-4.3，而 pillar 局部坐标只有 ±0.19），这本身就证明它们是**烘焙过世界矩阵的合批结果**，不是原始 bucket。

## 3. 复现与定位到具体对象（方法与结果）

### 3.1 事后取证：解析历史 dump
`docs/shots/lead-check20/manifest.json`（21:31 那次 capture，lead 第一次看到刷屏的那次）里存了 120 条完整报错，`docs/shots/nan-fix/_analyze-dumps.mjs` 把每条 geometry JSON 切出来解析：

- 119 个几何体含 NaN，共 `board+barrier+双柱` 全街景；
- NaN 位图（`#`=NaN）：**每个批次开头 6 个顶点有限，之后几乎全 `#`**，中间偶尔夹一小段有限值 —— 正是「越界前读错顶点、越界后变 NaN」的指纹（例：uuid `f9e65b1a-582b-4b1a-a535-537a875d54cb`，534 顶点，位图 `......############............###########...`）；
- 全部 119 个几何体在 Node 侧**一个都没匹配上干净 bucket**（顶点内容已被合批改写），反向印证它们是合批产物。

### 3.2 活体重扫（已修复后的现状）
`docs/shots/nan-fix/_probe.mjs`：CDP 开 tab → `wake()` → 等 `__bh.ready` → 在页面里 `scene.traverse` 扫每个 geometry 的 position（interleaved 安全），并在 load / 开局 / 三次 volley / 结算 六个时点各扫一次，另外强制把所有 mesh 的 `computeBoundingSphere` 重算一遍逼出警告：

```
load:        geoms=298 meshes=412 nan=0 radiusBad=0 errs=0
level-start: geoms=318 meshes=436 nan=0 radiusBad=0 errs=0
volley-1/2/3: geoms=302/338/324  nan=0 radiusBad=0 errs=0
settle:      geoms=378 meshes=508 nan=0 radiusBad=0 errs=0
```
（`radiusBad` = 重算后 `boundingSphere.radius` 非有限的 geometry 数；`errs` = `__bh.errors()` 条数。）

### 3.3 机制证明（`_prove-merge.mjs`，纯 Node，真实数据）
用真实 gen 数据 + 真实合并逻辑（含左柱 translate/scale、右柱 `scale.x=-1` 镜像），只切换「读源数组的索引」这一处：

| 场景 | 源数据自身 NaN | 旧索引 `(o+i+src)*3` | 新索引 `(i+src)*3` |
|---|---|---|---|
| board | 0 | **66726** | 0 |
| barrier | 0 | **21078** | 0 |
| pillar 左 / 右 | 0 | **9846 / 9846** | 0 |
| 全街景（board+barrier+双柱，100 个合批批） | 0 | **121068** | **0** |

最小复现（两个 6 顶点 item，单位阵）：

```
旧：(o+i+src)*3 → NaN=18  写入=[0,0,0, 1,0,0, 1,0,1, 0,0,0, 1,0,1, 0,0,1, NaN,NaN,...×18]
新：(i+src)*3   → NaN=0   写入=[0,0,0, 1,0,0, 1,0,1, 0,0,0, 1,0,1, 0,0,1, 10,0,0, 11,0,0, 11,0,1, 10,0,0, 11,0,1, 10,0,1]
```
第一个 item 正常、第二个 item 全 NaN —— 与浏览器 dump 逐项吻合。

### 3.4 确认浏览器跑的是修好的代码
`GET http://localhost:5173/src/world.js`（dev server 实际吐给浏览器的内容）：

```
const k = (i + src) * 3, d = (o + i + dst) * 3;
merged.computeBoundingSphere(); // 视锥剔除要用它：数据里一旦有 NaN，包围球就是 NaN，整批会被静默剔掉
droppedNonFinite: dropped,
```

## 4. 修了没有

**本次没有改任何源码**，理由如下（不是偷懒，是判断结论）：

1. 根因在 `local/src/world.js`，而该文件归 P11/P4，本任务明令**不许动**。
2. 它**已经被人修好了**：`git diff 042be55 1a36202 -- local/src/world.js` 显示 21:34 的改动（21:35 提交）包含
   - `const k = (i + src) * 3`（根因修正）；
   - 保险丝：合批结果里只要有非有限值就整批作废、原样保留（`droppedNonFinite` 计数）；
   - `merged.computeBoundingSphere()`：合批完立刻算包围球，把问题在生成处就暴露出来，而不是等到视锥剔除时。
3. 允许我改的 4 个文件（`gen/{board,barrier,pillar}.js`、`geom.js`）经 Node 全量扫描 + 浏览器全场景扫描，**没有发现任何缺陷**。在 `geom.js` 里加「过滤非有限顶点」的兜底只会掩盖真 bug、给 10 万级顶点加每帧开销、还可能悄悄改变画面 —— 属于「猜着改」，所以没做。

## 5. 验证结果

| 检查 | 命令 | 结果 |
|---|---|---|
| 规定口径（start,volley） | `node tools/capture.mjs --scenes start,volley --out docs/shots/nan-fix` | `consoleErrors=0 unique=[]`，2 张截图成功 |
| 规定 grep 口径 | `Get-Content capture-final.log \| Select-String -CaseSensitive "NaN" \| Measure-Object` | **命中数 = 0** |
| 加场景（hit, card, boss） | `node tools/capture.mjs --scenes hit,card,boss --out docs/shots/nan-fix` | `consoleErrors=0`，3 张截图成功 |
| 关掉合批的分支 | `node tools/capture.mjs --url "http://localhost:5173/?nomerge" --label nomerge-check` | `consoleErrors=0` |
| 活体全场景扫描 | `docs/shots/nan-fix/_probe.mjs` | 6 个时点、378 个几何体，NaN 数 = 0，强制重算包围球后 radiusBad = 0 |
| 画面完整性 | `20260930-215343_start.png` | 地砖/花坛/路灯/树/售货亭/侧楼/斑马线/路障/两侧糖果柱/英雄/怪 全部在位，无缺失 |

### ⚠️ 给下一个验收者的坑：`Select-String "NaN"` 会假命中
PowerShell 的 `Select-String` **默认不区分大小写**。本任务的输出目录名 `docs/shots/nan-fix` 本身含 "nan"，所以
`node tools/capture.mjs ... --out docs/shots/nan-fix 2>&1 | Select-String "NaN"` 会出现 4 条**假命中**（全是路径里的 `nan-fix`），
只有加 `-CaseSensitive` 才是真口径（0 命中）。另外 `capture.mjs` 本身只把 `consoleErrors` 的**每条消息整行**打进
`consoleErrors=N unique=[...]` 那一行（三月的刷屏里 geometry JSON 就在这一行里，因为它没有换行），
所以判断标准应该是 `consoleErrors=0` + 该行不含 `radius is NaN`。

## 6. 产物

只写在自己的目录里，没碰 `docs/shots/` 下别人的目录，也没碰任何源码。

- `docs/logs/nan-fix.md`（本报告）
- `docs/shots/nan-fix/_probe.mjs` —— CDP 活体扫描（对象名/类型/parent 链/uuid/材质/有限包围盒/NaN 顶点下标）
- `docs/shots/nan-fix/_analyze-dumps.mjs` + `dump-analysis.json` —— 解析历史报错里的 geometry JSON、统计 NaN 位图
- `docs/shots/nan-fix/_crossref.mjs` —— 历史 dump 与「Node 干净 bucket」对账（0 匹配 → 证明是合批产物）
- `docs/shots/nan-fix/_gen-node.mjs` —— 纯 Node 跑 5 个 gen 脚本、逐三角断言（0 NaN）
- `docs/shots/nan-fix/_prove-merge.mjs` —— 旧/新索引对照，机制证明
- `docs/shots/nan-fix/scan.json`、`capture-final.log`、`capture-run1/2/3-nomerge.log`、`manifest.json(l)`、7 张 PNG

## 7. 遗留建议（不在本次范围，仅报告）

1. **`droppedNonFinite` 这个保险丝值得盯一眼**：如果哪天它 > 0，说明合批又坏了，但画面会「安静地少东西」。建议在验收脚本里把它当断言读出来（`mergeStatic` 的返回值目前没挂到 `window.__bh`，要用得先在 world.js 暴露一下 —— 那是 P11 的地盘，本次没动）。
2. **合批是静默视觉风险源**：P11 的优化把「画错」变成「看不见」。后续任何改 `mergeStatic` 的提交，建议固定跑一遍 `?nomerge` vs 合批的双截图 A/B（`docs/shots/p11-r1/visual-ab-*.png` 已是现成套路）。
3. 家长线索里「左侧路缘/修补块/障碍物」那种「按坐标找病灶」的思路在合批场景下会误导 —— 建议今后先确认 dump 里的坐标是局部还是世界（看是否被世界矩阵烘焙过）。
