// The whole run, on the player's own machine: aim, volley, bounces, monsters, rows stepping down, cards, death.
// Everything drawn here is a local entity (only this player sees their own run); the HUD reads ctx.self.state.
import { tr } from "./lib/i18n.js";
import { B, colX, rowZ, unproject, project } from "./lib/board.js";
import T from "./lib/data/tuning.yml";
import { CARDS } from "./lib/cards.js";
import LV from "./lib/data/levels.yml";
const WAVES = LV.waves ?? 30, NLV = LV.levels.length;
const lvRow = (n) => LV.levels[Math.max(1, Math.min(NLV, n)) - 1];
import { animate } from "builtin/tween";

// 运行期资源（音效/立绘/字体）在 Cloudflare R2，经 Pages 的 /assets/* 同源路由读，
// 仓库不再入库二进制。断网或想用 local/public 里的本地副本时：地址栏加 ?assets=local。
// 音效另有兜底：audio.js 的 ensureBuf() 取不到会退回程序合成（synth/synthBuffer）。
const OSS_ASSET_BASE = "/assets/bounce-hero/public";
const assetBase = new URLSearchParams(location.search).get("assets") === "local" ? "" : OSS_ASSET_BASE;
const A = (p) => assetBase + p;
const SFX = (n) => A(`/cdn/moodboard-toon-vibrant/sfx-${n}.mp3`);
const RUNS = new Map(); // body id -> run (working memory; only the HUD's numbers go to state)
const R_BALL = T.ballRadius;

const TRAIL = `fx
pop trail rate=?mobile:30|50 life=.12..0.2 size=.2..0.28 sz=$size*(1>.2) col=<1,.97,.8>><1,.9,.55> a=.8>0 r=sprite(soft-disc,alpha)
pop glint rate=?mobile:6|10 life=.15..0.3 v=sdir()*(.3..0.8) size=.04..0.07 acc=drag(3) col=hdr(3,2.6,1.2) a=1>0 r=sprite(ember,add,velocity,.02)`;
const WALL_TICK = `fx
pop spark burst=3..5 life=.08..0.16 v=<%n|1,0,0>*(1.5..3)+sdir()*(1..2) size=.03..0.05 acc=drag(4) col=hdr(4,4,2.5)>hdr(2,1.6,.6) a=1>0 r=sprite(ember,add,velocity,.02)`;
const BURN_IDLE = `fx
pop flame rate=?mobile:5|9 on=disc(.28) life=.35..0.6 v=up(.9..1.5) size=.14..0.24 acc=buoy(.6)+curl(.4) sz=$size*(1>.2) col=hdr(4,1.8,.4)>hdr(1.4,.3,.08) a=0>.15:1>0 rot=spin(.3) r=sprite(flame-wisp,add)`;
const HURT_FX = `fx
pop shard burst=14 life=.3..0.55 v=sdir()*(2..4)+up(1.5) size=.07..0.12 spin=-8..8 acc=grav()+drag(1) col=hdr(3,.5,.4)>(<.6,.1,.1>) a=1>0 rot=$age*$spin r=sprite(shard,add)
pop flash burst=1 life=.2 size=2.2 sz=$size*(.4>1.1) col=hdr(3,.6,.5) a=.7>0 r=sprite(soft-disc,add)`;
// R2 命中主反馈：沿命中法线放射的金橙火花 32-44 颗（spark 12-16 / core 6-8 / bolt 6-8 / streak 4-6 / chip 4-6）
// + 内外双 ring + 1 帧白色星芒爆闪 ——「顿帧→炸→数字」三段式的「炸」。
// spark/bolt/chip 走 alpha 混合：加色粒子会被亮色地板整片吃掉，这是 R1 粒子发灰发脏的根因之一；
// core/streak 走加色并开 velocity 拖尾拉伸（streak 即灰蓝放射速度线）。暴击由 SPARK_CRIT 另叠一层
// 品红 star + flare + 速度线，配合 damage() 的顿帧/震屏/闪屏做颜色—体量—时序三重分级。
// R3 靶子②：把「冲击核心」补成盲评点名的三件套 —— ① 1-2 帧纯白爆闪（flash）② 一圈快速扩张消散的细环
//   （pin，寿命 0.07s = 60fps 下 4 帧，比 ring2 还快一档，专门当「撞击几何」）③ 星芒 star。
//   R2 现状：flash life .16 / size 1.15，且普通命中根本不触发 fx.shock —— 接触点上没有白闪也没有环。
//   现在 onHit 每次命中都发 shockwave，SPARK 这边再叠一层 4 帧细环，两条路合成同一个爆点。
//
// ===== P4-R4 靶子①（全白无暖核 → 暖芯）与靶子②（粒子没有质量）=====
//
// 【为什么「再亮一点的白」不管用】接触点底下是**近白的跑道地砖 + 一帧全白剪影的怪物**。
// 加色混合在数学上永远不可能让画面变暖：dst=(1,1,1) 时 (1+a·r, 1+a·g, 1+a·b) 只会**继续变白**。
// 所以「有暖芯」只有一条路：**一层 alpha 混合的饱和琥珀把底色顶掉**（普通混合是替换，不是叠加），
// 再在最内芯压一个**小而亮**的加色白针尖。于是读出来是街机惯例的三段：过曝白针尖 → 琥珀热体 → 暖橙外圈消散。
// fx.js 的 shock() 里同步把大白星缩成针尖、另加一圈**加色琥珀日冕**（比白星大、比白星活得久）——
// 日冕必须加色：它叠在琥珀热体**之上**，只负责把边缘推亮，不负责定色。
//
// 【为什么之前的粒子「读不出来」】R3 修掉全场粒子发黑之后火花确实回来了，但计数口径上仍然读不出：
//   ① 所有粒子都**生在同一个点**（age=0 时完全同心），60 颗叠成一块 130px 的白盘子 = 1 个大连通块；
//      数量在，可数性不在 —— 盲评的「仅 2 个 3×3 白点」说的正是这个。
//   ② 三层里**根本没有尘土**，碎屑用的是 round 的 soft-disc/chip，不是能读出棱角的 shard。
// R4 补的是「可数」不是「更多」：加一层 `shard`（菱形、自转、带重力、落地弹一下）与一层 `dust`
// （smoke-puff、暖灰、低 alpha），并把 spark/bolt/shard 的速度半径拉开，让它们在撞击后 2-3 帧散成可数的点。
// ===== P4-R5 靶子①（明度层级拉不开）与靶子②③（暖核 / 粒子层次）=====
//
// 【靶子①的物理前提：白核这条路是死的】跑道地砖实测 V≈0.92，白核 V 封顶 1.0，
//   所以「把白核调得更亮」ΔV 的**数学上限只有 0.08** —— R4 之前三轮调的全在上限之下。
//   要拉开明度层级只有一条路：**把脚下压暗**。
//   fx.js 的 `shock()` 里因此新加了 **scorch 暗池**（软边深色椭圆铺在接触点地面上，
//   普通混合 + #0d1a2b，α0.9，0.22s 铺开），脚下 V 掉到 ~0.45，白核与脚下的 ΔV 才有 0.5 量级。
//   同一张暗池也是**环的暗底** —— 环压在暗池上才读得出来。
//   加上 critic 指定的「环内侧 #1B2A38 α0.35 宽 3px 暗描边」（shock() 里的 shade 窄环）。
//
// 【靶子②：暖核为什么以前在真实帧上量不到】
//   两个原因，第二个是本轮实测出来的：
//   ① R4 的 `heat` 靠**顶点色**给暖（<1,.46,.05>）乘一张**白**贴图。白贴图的 rgb 在圆心是 1，
//      越靠边越小；暖色一乘上去就变成「亮处很暖、暗处几乎是白」，20px 窗口里被白色剪影一稀释，
//      实测真实帧暖像素 4/400、色相 231°（蓝）。
//      R5 把暖色阶**烘进贴图**（fx.js 的 tile 8 重画成 #FFF9DC→#FFF3C4→#FFD24A→#FF8A2B 四段），
//      顶点色改成近白 —— 色相由贴图自己带，不再被"白贴图的边缘"吃掉。
//   ② 更硬的一条：**真实对局里球的拖尾会灌满 alpha 池，把命中自己的 alpha 粒子挤掉**。
//      TRAIL 走 `fx.trail`（吃的是**未缩放**的 dt），慢放时寿命又被拉长 20 倍，
//      实测 alpha 池 418/420 全是 age 0 的拖尾 soft-disc，命中的一颗都没剩。
//      冻结取证时同样会发生（fx.step(0) 让粒子不过期，墙钟几秒就灌满）。
//      这条是**取证方式的坑**，不是游戏本身的 —— docs/shots/p4-r5/hit/before/hit.json 的 fxdump 记着。
//      缓解：scorch + 更暗的底让热核在**同一张**贴图里立刻读得出来；粒子预算见下。
//
// 【靶子③：三层速度梯度】critic 实测「3-11px 档 32 块、≥40px 仅 5 块、彩屑只有 21 片，���爆发帧偏稀」，
//   并且指出**没有火花 / 尘土 / 暗色碎屑**三层。现在 SPARK 严格按三层重排，每层一个速度档：
//     火花 fire    14 片 · 3×9px 拉长条 · 初速 ~13 m/s（≈18px/帧@60fps）· 寿命 8 帧 · 寿命内出 3 颗火星
//     碎屑 shard    9 块 · 4-6px 三色（淡金 / 琥珀 / 暗赭）· 初速 ~5 m/s · 寿命 14 帧 · 自转 + 落地弹
//     尘土 dust     5 个 · 12-20px 柔边圆 · 初速 ~1.8 m/s · 寿命 20 帧 · 慢、轻、微浮
//   配色的粉彩感来自 `<1,.74,.22>` 这类**低饱和高亮度**的色 + 平涂无渐变；
//   现在碎屑走三档明确的色相（62° 淡金 / 38° 琥珀 / 22° 暗赭），暗赭那一档是重量感的关键。
//
// ===== P4-R8：让「火花」真的读得出来（R7 归因的 ①配色尺寸 / ②被加色环埋掉）=====
//
// R7 逐 pop 隔离量到的事实（seed 12345 / age 96ms）：
//   `fire` 隔离下可辨率只有 **桌面 0.462 / 笔记本 0.214 / 手机 0.538**，且读不出来的那些颗
//   **全部落在 ΔE 5.6~7.9、ΔV 0.04~0.06** 上 —— 判据是 8，**就差一口气**。原因拆成两条：
//   ① `fire` 是**加色**火花：加色在 V≈0.92 的浅跑道上必然被钳成 **rgb(255,255,255) S=0**，
//      ΔV 的**数学上限**只有 1.0-0.92 = 0.08（这是物理事实，不是调参问题）。标称直径 2.1~3.5px。
//   ② `ring`（下面那条 size=1.5 的加色细环）在 96ms 的**环带半径实测 ≈35px**，
//      而 `fire` 的质心正好飞到 **≈40px** —— 环带正压在火花上。关掉 ring：桌面 0.462→0.769。
//
// 【① 的解法：改混合方式，不是「把白调更白」】
//   **普通混合是「替换」，加色是「叠加」**：加色 out = dst + a·src，dst 已经贴到 1.0，
//   再怎么调 src 都只会更白 —— 这条死路 R4~R7 走了四轮。改成普通混合之后，
//   out = src·a + dst·(1-a) 能把脚下的底色**换成**饱和暖橙，ΔE 从 6~8 直接上到 40+。
//   这和 `heat` 为什么必须用普通混合是同一条物理（R4 注释里已经写过一遍）。
//   配套三件：① 标称尺寸 .036~.05 → **.052~.074**（×1.45，屏上从 ~7px 到 ~10px）；
//   ② alpha 曲线 `1>0` → **`1>.72>0`**（96ms 时 life=.14~.18 ⇒ u≈0.53~0.69，本来要只剩 0.3~0.47 的
//   透明度，现在有 0.62~0.73，一半的火花死在半透明上）；③ 色阶从「近白→琥珀」改成
//   **「亮金→深橙」** `<1,.88,.46>><(1,.24,.03)>`，让它在亮跑道和暗池两种底上都拉得开。
//   `fire2` 同病同治（它是同一层的三档速度梯度，不能只改一档）。
//
// 【② 的解法：改**混合方式 + 层序 + 半径**，不动环的寿命/尺寸曲线/alpha 曲线】
//   几何全部来自 iso 实测的落屏 bbox（桌面，接触点 (157,158)）：
//     `ring`  落屏 bbox 97×97 ⇒ 环带半径 **≈35px**、带宽 2.3px；`ring2` 环带半径 **≈38px**；
//     `fire`  落屏 bbox 29×42 ⇒ 质心离接触点 **≈40px**、占 y 177~218（半径 19~62px）；
//     `heat` 热核半径 20px；`shock:mesh` 金环在 89~103px。
//   ⇒ 96ms 那一帧环带**正压在**火花环上（关掉 ring：桌面 fire 全开可辨率 0.154→0.538）。
//   注意一个几何上的硬事实：**火花是径向喷的，它经过 0~60px 之间每一个半径**，
//   所以任何半径落在 (0,60) 的同心环都**必然**与火花环交叉。
//   可选只有两个：把环推到 62px 以外（那是 `shock:mesh` 的活，R5 的胜果，不碰），
//   或者把环推到 19px 以内（缩到热核里）。前者对手机档是灾难（见下面的失败记录）。
//
//   **失败记录一：把环放大（size 1.5→3.0）但仍走加色 ⇒ 手机档屏上变成一坨白甜甜圈。**
//   `ring` 贴图的环带宽度是半径的**固定比例**（45.5%~54.5% 半径），放大 = 同时加粗；
//   实测手机档（dsf=2、uPx=innerHeight·3=2532）环带外径 55px→110px 设备像素、软晕同步翻倍，
//   `fire` 全开可辨率 0.929→**0.083**。结论：**SPARK 的粒子环不能靠 scale 调半径**。
//
//   **失败记录二：环放大 + 改成普通混合（只调层序不调半径）⇒ 桌面 fire 全开只有 0.538。**
//   因为环带半径 35px 仍然压在质心 40px 的火花上；即便把火花排到环之后画，
//   环的**软晕**（贴图里 0.234R→0.34R 的渐变，Q=103px 时约 12px 宽）仍会把火花周围
//   的局部底色抬成同一片琥珀，**局部对比（top-hat）被自己人抹掉**。
//
//   **最终取法（after3）**：环**不放大也不缩小**（size 1.5 / 1.05 一个数字没动），
//   只做两件事 —— ① 从**加色**改成**普通混合 + 饱和琥珀**（在 V≈0.92 的浅跑道上，
//   加色白环 ΔV 的数学上限只有 0.08，改成替换式琥珀后在亮底和暗池上都拉得开）；
//   ② 层序排到 `heat` 之后、`fire` 之前：暗池 → 碎屑/尘土 → 热核 → 环 → 火花 → 加色核/闪。
//   火花画在环之上本来也是对的层序：环是往外扩的冲击锋，火花是从接触点飞出来的近景。
//   fx.js 的 `shock()` 一行没动 —— R5 那个「环 ΔV 0.55~0.77」的胜果在 `shock:mesh`+`shock:shade` 上。
//
// 【为什么不反过来「让火花躲开环」】火花的落点由 `v=<%n|0,0,1>*(7..12)` + `drag(3.4)` 决定，
//   要把它推远就得加初速或减阻力，那会连带改掉 critic 点名的「三档速度梯度」。
// 【③ 为什么「亮金→深橙」的改完还有几颗一颗像素都不画】
//   iso 的逐颗读数里有 3~4 颗的 **ΔE76(本层, 基线) 精确等于 0** —— 不是画得淡，
//   是**一个像素都没画上**。把每颗的世界坐标 dump 出来才看清：`fire` 的速度项
//   `<%n|0,0,1>*(7..12)+sdir()*(2..4)` 里 `sdir()` 是**各向同性**的球向，
//   有一半的 y 分量是负的，96ms 里 `drag(3.4)` 积分下来沉 **0.25~0.35m**，
//   而接触点本身只有 **y=0.35m** ⇒ 沉到地板面以下，被**不透明的跑道网格深度剔除**。
//   实测同一帧里 fire 的世界高度从 0.573m 一路降到 **0.097m**。
//   这不是取证口径的毛病，是**真的有一半火花扎进地里看不见了**。
//   改法：给速度项加一个 `up()` 抬升（地面撞击的火花本来就该朝上扇形喷），
//   于是最坏情况下沉 0.085m，留在 y=0.26m 以上。再把 `fire`/`fire2` 挪到 SPARK **最后**，
//   让它们在同一个 alpha 缓冲里画在 shard/dust/heat **之上** —— 之前它们是加色、永远在最上层，
//   改成普通混合后掉到了 heat/dust 底下，被埋掉的比例明显上升（手机档 all 可辨率 0.385）。
const SPARK = `fx
pop scorch burst=1 life=.26 size=2.4 sz=$size*(.55>1.25) col=<.05,.1,.17> a=.95>0 r=sprite(scorch,alpha)
pop shard burst=8..10 life=.2..0.28 v=sdir()*(3..5.5)+up(.8..2)+<%n|0,0,1>*(1..2.5) size=.05..0.075 spin=-22..22 acc=grav()*1.5+drag(.8) col=<1,.86,.5>><(.98,.5,.08) a=1>0 rot=$age*$spin floor=bounce(.3) r=sprite(shard,alpha)
pop emberd burst=3..5 life=.26..0.36 v=sdir()*(2.4..4)+up(.6..1.6) size=.055..0.08 spin=-16..16 acc=grav()*1.7+drag(.7) col=<.72,.3,.1>><(.35,.12,.05) a=1>0 rot=$age*$spin floor=bounce(.25) r=sprite(chip,alpha)
pop dust burst=4..6 life=.3..0.42 v=sdir()*(1..2.2)+up(.3..1) size=.14..0.24 acc=drag(2.4)+buoy(.3) sz=$size*(.6>1.6) col=<.78,.68,.52> a=.34>0 r=sprite(smoke-puff,alpha)
pop heat burst=1 life=.26 size=.5 sz=$size*(.62>1.1) col=<1,.99,.94>><(1,.9,.7)> a=1>0 r=sprite(heat-core,alpha)
pop ring burst=1 life=.2 size=1.5 sz=$size*(.32>1) col=<1,.62,.18>><(.95,.3,.05)> a=.9>0 r=sprite(ring,alpha)
pop ring2 burst=1 life=.12 size=1.05 sz=$size*(.45>1.15) col=<1,.72,.24>><(1,.4,.08)> a=1>0 r=sprite(ring,alpha)
pop pin burst=1 life=.08 size=1.5 sz=$size*(.28>1.25) col=<1,.78,.3>><(1,.45,.1)> a=1>0 r=sprite(ring,alpha)
pop fire burst=12..14 life=.14..0.18 v=<%n|0,0,1>*(7..12)+up(1.6..2.6)+sdir()*(1.6..3) size=.052..0.074 acc=drag(3.4) sz=$size*(.5>1.1) col=<1,.88,.46>><(1,.24,.03)> a=1>.72>0 r=sprite(ember,alpha,velocity,.018)
pop fire2 burst=6..8 life=.12..0.17 v=sdir()*(11..16)+up(1.6..2.8) size=.038..0.055 acc=drag(3.8) sz=$size*(.55>1.05) col=<1,.95,.66>><(1,.42,.05)> a=1>.72>0 r=sprite(ember,alpha,velocity,.012)
pop core burst=5..7 life=.12..0.2 v=sdir()*(2.5..4.5)+up(1) size=.05..0.085 acc=drag(2.6) col=hdr(4.6,2.5,.7)>hdr(2.2,.85,.14) a=1>0 r=sprite(ember,add,velocity,.02)
pop flash burst=1 life=.09 size=.24 sz=$size*(.7>1.4) col=hdr(4.6,4,2.9) a=1>0 rot=0..6.28 r=sprite(star,add)`;
const SPARK_CRIT = SPARK + `
pop star burst=10..14 life=.26..0.44 v=sdir()*(4..7) size=.11..0.18 spin=-8..8 acc=drag(2.2) col=<.92,.2,.85>><.5,.1,.5> a=1>0 rot=$age*$spin r=sprite(ember,alpha)
pop flare burst=1 life=.2 size=1.5 sz=$size*(.4>1.35) col=hdr(5,2.6,4.6) a=.95>0 rot=0..6.28 r=sprite(star,add)
pop streak burst=8..10 life=.14..0.24 v=sdir()*(7..10) size=.08..0.13 acc=drag(2.2) col=<.55,.2,.62> a=.9>0 r=sprite(ember,alpha,velocity,.02)`;
// R4 靶子①的三个关键改（都在这一层，全场每一种怪都走 POP_*）：
//   ① `ring` 从 soft-disc(col=hdr(2.6,2.6,2.2), size 2.2) 改成 **ring 贴图的暖橙细环**。
//      盲评说的「白色冲击打在近白的跑道地面上吃掉对比」，物理来源就是这层 2.2m 的**实心**加色圆盘 ——
//      它不是「冲击环」，它是一张 212px 的白盘子，正好盖住接触点。
//   ② `flash` 白星 2.3m→0.7m（222px→68px 精灵，核心 76px→23px），色 hdr(6,5.6,5)→hdr(5.5,3.6,1.6) 偏暖。
//   ③ 新增 `heat`：**平顶** heat-core 贴图（见 fx.js 的 TILE 注释）+ alpha 混合的饱和琥珀 ——
//      它是唯一能把「全白剪影」替换成饱和暖色的手段：加色做不到（dst=(1,1,1) 时只会继续变白），
//      普通混合配软圆盘又会被白底从 (1-a) 那条稀释掉（实测退化成 sat 0.19 的发绿浅色）。
// 靶子②：新增 `shards`（9-13 片棱角碎片，自转 + 重力 + 落地弹）与 `dust`（6-9 团暖灰尘土）。
// 顺带把 `smoke` 收小压淡：R2 那 5 团 size .4~.6 / a=.6 的**白蓝**烟叠起来是另一张 ~100px 的
// 浅色盘子（改完第一版的实拍里，压在琥珀热体上面的那层灰白就是它），现在只留一点余韵。
const POP = (c) => `fx
pop scorch burst=1 life=.26 size=1.6 sz=$size*(.4>1.5) col=<.05,.1,.17> a=.92>0 r=sprite(scorch,alpha)
pop chunks burst=18..24 life=.4..0.7 v=sdir()*(2.5..5)+up(2..3.5) size=.11..0.22 spin=-8..8 acc=grav()*1.6+drag(.6) col=${c} a=1>.7:1>0 sz=$size rot=$age*$spin floor=bounce(.35) r=sprite(soft-disc,alpha)
pop shards burst=9..13 life=.38..0.68 v=sdir()*(2.5..5)+up(1.4..3.2) size=.1..0.18 spin=-13..13 acc=grav()*1.8+drag(.6) col=hdr(3,1.5,.42)>hdr(1.1,.38,.07) a=1>0 rot=$age*$spin floor=bounce(.3) r=sprite(shard,add)
pop emberd burst=5..7 life=.44..0.7 v=sdir()*(2..4.2)+up(1..2.6) size=.07..0.11 spin=-14..14 acc=grav()*1.9+drag(.6) col=<.66,.28,.09>><(.3,.1,.04) a=1>0 rot=$age*$spin floor=bounce(.26) r=sprite(chip,alpha)
pop dust burst=6..9 life=.5..0.9 v=sdir()*(.4..1.1)+up(.3..0.9) size=.3..0.52 acc=drag(2.2)+buoy(.2) sz=$size*(.5>1.75) col=<.68,.58,.46> a=.3>0 r=sprite(smoke-puff,alpha)
pop heat burst=1 life=.3 size=1.15 sz=$size*(.62>1.1) col=<1,.99,.94>><(1,.9,.7)> a=1>0 r=sprite(heat-core,alpha)
pop flash burst=1 life=.16 size=.6 sz=$size*(.35>1.25) col=hdr(5.5,3.6,1.6) a=.95>0 rot=0..6.28 r=sprite(star,add)
pop ring burst=1 life=.32 size=2.2 sz=$size*(.25>1) col=hdr(3,1.5,.35) a=.8>0 r=sprite(ring,add)
pop smoke burst=3 life=.5..0.8 v=sdir()*(.6..1.2)+up(.5) size=.28..0.4 acc=drag(2) sz=$size*(.6>1.6) col=<.95,.97,1> a=.26>0 r=sprite(smoke-puff,alpha)`;
// R2：金币从 POP 里拆出来单独一拍（kill() 延后 2-3 帧再抛），体量 .22→.15——撞击先当主角，金币只是余韵
// R3 靶子③：盲评嫌「偏小偏少、像摆出来的一圈贴图」。**不回退 R2 的单枚尺寸**（.15 不动），
//   体量改用「枚数 + 扇形 + 拖尾 + 金色火星」四件套补：
//   ① coin 6..8 → 13..16 枚；② up(3.4..5) 为主 + sdir()*(1.6..2.8) 的横向铺开 = 喷泉式扇形，不是平铺圆盘
//   ③ sprite(soft-disc,add,velocity,.03) 打开速度拉伸 → 每枚拖一条金色尾迹（原来没有 = 读不出速度）
//   ④ glint 金色火星 6..8 颗跟着一起炸，crit 之外也给「能量感」；⑤ 每枚带自转 + 落地弹一次
// R3：⑥ grow=.05 —— critic 的「3 帧内缩放 0 → 1（pop-in）」。sz 曲线是按整段寿命均分采样的，
//   在寿命 0.6-0.9s 的金币上表达不出「只占前 3 帧」，grow 按绝对秒数计才做得到（fx.js 新 token）。
// R4 遗留④补验：R3 自己标了「观感未取证」，本轮用冻结+手动步进的胶片把它拍下来了（docs/shots/p4-r4/kill/）。
//   **顺带查出一个 R3 没看见的问题**：单枚是 `r=sprite(soft-disc,add,...)` **加色**，
//   而金币是在浅蓝近白的跑道地面上飞的 —— 加色 (2.6,1.85,.35) 叠在 (180,220,235) 上直接钳到 (255,255,255)：
//   实拍里 13-16 枚金币**全是白点**（盲评同一把尺子的「金色连通块」在一个 200×150 ROI 里只有 34 px）。
//   R4 把币体改成 **alpha 混合的饱和金**（拖尾/自转/弹跳/grow 全保留），火星 glint 仍走加色。
const POP_COIN = `fx
pop coin burst=13..16 life=.6..0.9 grow=.05 v=up(3.4..5)+sdir()*(1.6..2.8) acc=grav()*1.7+drag(.5) rot=$age*$spin spin=-6..6 size=.15 floor=bounce(.42) col=<1,.66,.07>><(.8,.34,.03)> a=1>0 r=sprite(soft-disc,alpha,velocity,.03)
pop glint burst=6..8 life=.26..0.46 v=up(3..4.4)+sdir()*(1..2) acc=drag(1.4) size=.05..0.08 col=hdr(3.2,2.2,.5)>hdr(1.4,.7,.12) a=1>0 r=sprite(ember,add,velocity,.02)`;
const POP_GREEN = POP("<.45,.9,.35>><.25,.6,.2>");
const POP_BLUE = POP("<.4,.6,1>><.2,.3,.7>");
const POP_HEAL = POP("<1,.55,.75>><.9,.3,.5>");
const POP_GOLD = POP("hdr(3,2.2,.5)>(<.9,.6,.1>)");
const HEAL_TICK = `fx
pop plus burst=5 on=disc(.3) life=.5..0.8 v=up(1.5..2.5) size=.12..0.2 acc=drag(1) col=hdr(1,3.5,1.3)>hdr(.4,1.6,.6) a=1>0 r=sprite(soft-disc,add)`;
const HEAL_TRAIL = `fx
pop spark rate=70 life=.2..0.35 v=sdir()*.4 size=.08..0.14 sz=$size*(1>.2) col=hdr(1.2,4,1.6)>hdr(.3,1.4,.5) a=1>0 r=sprite(soft-disc,add)`;
const HEAL_LAND = `fx
pop plus burst=12 on=disc(.35) life=.5..0.9 v=up(1.8..3)+sdir()*.4 size=.14..0.24 acc=drag(1.4) col=hdr(1.4,4.5,1.8)>hdr(.4,1.6,.6) a=1>0 r=sprite(soft-disc,add)
pop ring burst=1 life=.35 size=2.2 sz=$size*(.3>1.1) col=hdr(1,3.5,1.4) a=.8>0 r=sprite(soft-disc,add)`;
const CARD_BURST = `fx
pop star burst=40 life=.5..0.9 v=sdir()*(4..8)+up(3) size=.1..0.2 acc=grav()*.6+drag(2) col=hdr(5,3.8,1)>hdr(2,1,.2) a=1>0 r=sprite(ember,add,velocity,.04)
pop ring burst=1 life=.35 size=4 sz=$size*(.2>1) col=hdr(4,3,.8) a=.9>0 r=sprite(soft-disc,add)
pop glow burst=1 life=.4 size=3 sz=$size*(.5>1.3) col=hdr(3,2.2,.6) a=.7>0 r=sprite(soft-disc,add)`;
const BOOM = `fx
pop fire burst=26 life=.3..0.6 v=sdir()*(3..6) size=.3..0.55 acc=drag(4) sz=$size*(1>.2) col=hdr(5,2.6,.6)>hdr(2,.5,.1) a=1>0 r=sprite(flame-wisp,add)
pop smoke burst=8 life=.6..1 v=sdir()*(1..2)+up(1) size=.5..0.8 acc=drag(2)+buoy(.5) sz=$size*(.6>1.8) col=<.3,.3,.32> a=.6>0 r=sprite(smoke-puff,alpha)
pop glow burst=1 life=.3 size=2.6 sz=$size*(.4>1.2) col=hdr(2.5,1.4,.5) a=.6>0 r=sprite(soft-disc,add)`;
const BURN_FX = `fx
pop flame burst=10 on=disc(.35) life=.3..0.6 v=up(1.5..2.5) size=.2..0.35 acc=buoy(1) sz=$size*(1>.2) col=hdr(4.5,2,.4)>hdr(1.6,.4,.1) a=1>0 r=sprite(flame-wisp,add)`;
const HEAL_FX = `fx
pop ring burst=1 life=.7 size=3 sz=$size*(.25>1) col=hdr(.8,3,1) a=.8>0 r=sprite(soft-disc,add)
pop rise burst=46 on=disc(.55) life=.6..1.1 v=up(3..6) size=.12..0.26 acc=drag(.8) col=hdr(1,4,1.4)>hdr(.4,2,.6) a=1>0 r=sprite(soft-disc,add)
pop plus burst=8 on=disc(.5) life=.8 v=up(1.5..2.5) size=.3 col=hdr(1.2,3.5,1.2) a=1>0 r=sprite(soft-disc,add)
pop glow burst=1 life=.8 size=2.4 sz=$size*(.5>1.1) col=hdr(.6,2.2,.8) a=.5>0 r=sprite(soft-disc,add)`;
const REVIVE_FX = `fx
pop burst burst=40 life=.5..0.9 v=sdir()*(4..8)+up(2) size=.12..0.25 acc=drag(2.5) col=hdr(3.5,3.2,1.4)>hdr(1,2.2,.7) a=1>0 r=sprite(ember,add,velocity,.03)`;
const PIERCE_FX = `fx
pop shard burst=8..12 life=.15..0.3 v=sdir()*(2..4) size=.06..0.1 acc=drag(3) col=hdr(5,1.6,.6)>hdr(2,.3,.1) a=1>0 r=sprite(ember,add,velocity,.04)
pop ring burst=1 life=.18 size=.9 sz=$size*(.3>1.1) col=hdr(4,1.2,.5) a=.8>0 r=sprite(soft-disc,add)`;
const FREEZE_FX = `fx
pop shard burst=14 life=.3..0.55 v=sdir()*(2..4)+up(1.5) size=.07..0.13 spin=-8..8 acc=grav()*.8+drag(1.2) col=hdr(2,3.4,4.5)>hdr(.8,1.4,2.2) a=1>0 rot=$age*$spin r=sprite(shard,add)
pop mist burst=6 life=.5..0.8 v=sdir()*(.5..1) size=.4..0.6 acc=drag(2) sz=$size*(.6>1.6) col=<.8,.93,1> a=.6>0 r=sprite(smoke-puff,alpha)`;
const THAW_FX = `fx
pop shard burst=10 life=.3..0.5 v=sdir()*(2..3.5)+up(2) size=.06..0.11 spin=-8..8 acc=grav()*1.4 col=<.75,.92,1> a=1>0 rot=$age*$spin floor=bounce(.3) r=sprite(shard,alpha)`;
const BLAST_FX = `fx
pop fire burst=30 life=.25..0.5 v=sdir()*(4..7) size=.3..0.6 acc=drag(4.5) sz=$size*(1>.2) col=hdr(5,2.4,.5)>hdr(2,.4,.1) a=1>0 r=sprite(flame-wisp,add)
pop ring burst=1 life=.25 size=3.2 sz=$size*(.2>1) col=hdr(4,2,.6) a=.8>0 r=sprite(soft-disc,add)
pop glow burst=1 life=.25 size=3 sz=$size*(.4>1.2) col=hdr(2.5,1.3,.4) a=.6>0 r=sprite(soft-disc,add)`;
const ZAP_FX = `fx
pop spark burst=22 life=.12..0.3 v=sdir()*(4..8)+up(1.5) size=.05..0.1 acc=drag(3) col=hdr(5,5,7)>hdr(1.6,1.8,5) a=1>0 r=sprite(ember,add,velocity,.05)
pop ring burst=1 life=.22 size=1.8 sz=$size*(.2>1.1) col=hdr(3,3.4,6) a=.9>0 r=sprite(soft-disc,add)
pop glow burst=1 life=.2 size=2.2 sz=$size*(.6>1.2) col=hdr(1.8,2,3.5) a=.7>0 r=sprite(soft-disc,add)`;
const POISON_IDLE = `fx
pop bub rate=?mobile:4|7 on=disc(.3) life=.5..0.9 v=up(.5..0.9) size=.08..0.14 acc=buoy(.3) sz=$size*(.6>1.2) col=<.6,1,.3>><.5,.2,.8> a=0>.2:.9>0 r=sprite(soft-disc,alpha)`;
const POISON_FX = `fx
pop bub burst=12 on=disc(.35) life=.4..0.7 v=up(1..2)+sdir()*.5 size=.12..0.22 acc=drag(1.5) col=hdr(1.2,3,.6)>(<.4,.15,.6>) a=1>0 r=sprite(soft-disc,add)`;
const ROCKET_TRAIL = `fx
pop smoke rate=90 life=.3..0.5 size=.14..0.22 sz=$size*(.6>1.6) col=hdr(3,1.6,.4)>(<.5,.5,.5>) a=.9>0 r=sprite(smoke-puff,alpha)`;

const hpText = (n) => Math.max(0, Math.ceil(n)).toLocaleString("en-US");
const LABEL_FILL = { blue: "#2d63d8", super: "#8b2fd6", green: "#d8323a", heal: "#e0428a", mystery: "#c98a00", boss: "#c4122f" };
// the name plate IS the HP bar: its coloured fill shrinks right-to-left over a dark pill (baked per 5% step, rewritten only when the step changes)
const labelSvg = (kind, frac = 1, lvl = 0) => { const w = Math.max(0, Math.min(1, frac)) * 112;
  const badge = lvl > 0 && kind !== "heal" && kind !== "mystery" && kind !== "boss" ? `<circle cx='14' cy='8' r='13' fill='#ffd23f' stroke='#27131a' stroke-width='4'/><text x='14' y='15' text-anchor='middle' font-family='display' font-size='${lvl > 99 ? 12 : lvl > 9 ? 16 : 19}' font-weight='bold' fill='#27131a'>${lvl}</text>` : "";
  return `<svg viewBox='0 -6 120 46' width='1.0m' billboard='full'><rect x='4' y='5' width='112' height='30' rx='9' fill='#4a2a33'/>${w > 1 ? `<rect x='4' y='5' width='${Math.max(18, w).toFixed(1)}' height='30' rx='9' fill='${LABEL_FILL[kind] ?? LABEL_FILL.green}'/>` : ""}<rect x='4' y='5' width='112' height='30' rx='9' fill='none' stroke='#27131a' stroke-width='5'/><text x='60' y='29' text-anchor='middle' font-family='display' font-size='30' font-weight='bold' fill='#ffffff' stroke='#27131a' stroke-width='3' paint-order='stroke'>{{ state.t }}</text>${badge}</svg>`; }; // the gold coin on the left is its level: the higher, the harder it rams

// hit numbers: bold outlined SVG text that pops, floats and stacks above the monster (the engine number has no outline)
// R3：命中瞬间这一帧必须**肉眼可见且醒目**。R2 的教训是「跳字生下来就是隐形的」——
//   出场 scale 0.35 + 曲线首帧 0.3，顿帧里 tween 不走（dt=0），于是撞击那一帧字身只有 ~12px；
//   再加上 world.js 的 svgTexture 走 Image.onload 异步，贴图还要 2-3 帧才画上去。
//   三件事一起改：① 尺寸 3.0→5.0（字身峰值 ~23px→~43px，1.9 倍）② 出场即 0.95 缩放，撞击帧就可读
//   ③ 描边 26→34 并垫一层更暗更宽的晕圈 —— 纯白字压在白到淡蓝的地砖上，描边不够粗就是看不见。
// R2：跳字放大 ~1.5-1.6 倍（盲评：中等偏小）、暗描边 20→26 加粗；暴击独立色 + 更大字号
// R3：第二项不再是绝对米数，而是**目标屏高倍率** —— 绝对尺寸交给 numInkH 按所在排反解（见下）。
//   R3 之前 hit 的绝对宽度是 4.6m：3 字符时看着够狠，但连撞出 "-14235" 时它既宽到糊住整条通道，
//   又把字顶出视口上沿（lead 20:55 在 burst/hit-66 抓到被裁切的 -14235）。
const NUM_STYLE = { freeze: ["#9fe6ff", 0.8], blast: ["#ff9a3c", 0.92], zap: ["#fff27a", 0.82], poison: ["#b6ff5c", 0.82], hit: ["#ffffff", 1.0], crit: ["#ff2bd6", 1.24], burn: ["#ff8a1f", 0.85], rocket: ["#ffb02e", 0.95], hurt: ["#ff3a3a", 0.95], heal: ["#46ff6e", 0.92], rally: ["#ffd23f", 1.12] };
// ---------- R3：数字排版（按字符数分档）----------
// 原来的 viewBox 固定 '0 0 220 90'，而六字符的 "-14235" 按 82 号粗体算要 6×49≈295 单位宽 ——
// 超出 220 的部分被 SVG **左右各裁掉约 37 单位**，所以长数字天生就缺头尾。
// 现在 viewBox 宽度随字长长，字号（世界里的字身高度）反推：3 字最大，往后每多一位收一点，硬底封顶。
const NUM_FS = 82;               // viewBox 内的字号（三层 text 共用）
const NUM_ADV = NUM_FS * 0.6;    // 粗体数字的字宽（含负号）
const NUM_PAD = NUM_FS * 0.5;    // 左右留白
const NUM_VH = 104, NUM_BASE_Y = 86; // viewBox 高 104：基线 86，墨迹顶（含 36 号晕圈上半）在 y≈9，下沿正好贴边
const NUM_INK = NUM_VH - 9;         // 墨迹顶边离贴片底边的距离（viewBox 单位）= 95
const NUM_SCREEN_H = 0.038;         // 弹出峰值那一帧的字身占屏高比例（968px 画幅 ≈ 37px；crit 盲评的参考品是 3.6%）
const NUM_SCREEN_STEP = 0.07;      // 每多一位，字号收 7%（乘法，不是减法 —— 减法会在 4 字就直接见底）
const NUM_SCREEN_MIN = 0.72;       // 硬底：再长的数字也至少保有 72% 的字号，不会缩成看不清的一行
const numViewW = (text) => {
  const len = Math.max(1, String(text).length);
  return Math.max(200, Math.ceil((len * NUM_ADV + NUM_PAD) / 8) * 8);
};
const numTargetH = (text, mul) => NUM_SCREEN_H * Math.max(NUM_SCREEN_MIN, 1 - NUM_SCREEN_STEP * Math.max(0, String(text).length - 3)) * mul;
// 反解：要让「峰值缩放后的墨迹顶边」在 baseY 之上抬 targetV 个屏幕 v，墨迹（未缩放）得有多高（米）。
// 弹出的 sprite 是绕**底边**放大的（center=(0.5,0) + pivot=feet），所以峰值 scale 时墨迹顶抬得最多。
const numInkH = (ctx, x, z, baseY, peakK, targetV) => {
  const a = aspectOf(ctx);
  const vAt = (h) => project({ x, y: baseY + h, z }, a).v;
  const v0 = vAt(0);
  let h = 1;
  for (let i = 0; i < 6; i++) { const have = Math.abs(vAt(h) - v0); if (!(have > 1e-7)) break; h *= targetV / have; }
  return h / peakK;   // 换成未缩放的墨迹高
};
// 三层：晕圈(半透明黑,比描边宽 10) → 粗描边(近黑) → 填充(带同色细描边)。
// 白字压在白到淡蓝的地砖上时，26 的描边本身已经接近半个字身高；晕圈再垫一层是为了在任何底色上都读得出来。
const numSvg = (text, fill, w) => {
  const vw = numViewW(text), cx = (vw / 2).toFixed(1);
  const f = `font-family='display' font-size='${NUM_FS}' font-weight='bold'`;
  return `<svg viewBox='-8 0 ${vw} ${NUM_VH}' width='${w.toFixed(3)}m' billboard='full'><text x='${cx}' y='${NUM_BASE_Y}' text-anchor='middle' ${f} fill='none' stroke='#0d0206' stroke-opacity='.45' stroke-width='36' stroke-linejoin='round'>${text}</text><text x='${cx}' y='${NUM_BASE_Y}' text-anchor='middle' ${f} fill='#14040a' stroke='#14040a' stroke-width='26' stroke-linejoin='round'>${text}</text><text x='${cx}' y='${NUM_BASE_Y}' text-anchor='middle' ${f} fill='${fill}' stroke='${fill}' stroke-width='3.5'>${text}</text></svg>`;
};
// ---------- R3：数字不出视口上沿（数字塔出屏的根治）----------
// 天花板 = 数字**峰值缩放下的墨迹顶边**落在 v=NUM_TOP_V 的最大「底边世界 y」。
// 对底边 y 单调，二分 14 步；每次 popNumber 算一次，代价可忽略。屏幕 v 与世界 y 的换算走 board.js 的
// 真投影，手机竖屏、桌面宽幅都对上，不需要按取景手写常数。
const NUM_TOP_V = 0.06;            // 墨迹顶边至少离视口上沿 6%（968px 画幅 ≈ 58px）—— 在顶部那排建筑之下
const aspectOf = (ctx) => ctx.world?.camera?.aspect || 0.5625;
function numCeil(ctx, x, z, inkTopH) {
  const a = aspectOf(ctx);
  const topV = (y) => project({ x, y: y + inkTopH, z }, a).v;
  const LO = 0.05, HI = 20;
  // 天花板是「上界」。前排（z≥2）离相机近、贴地就已经远在上沿之下，约束根本不起作用 ——
  //   这时返回 Infinity，popNumber 里的 min/上限全是恒等变换，数字按原样飘。
  //   R3 第一版的守卫写反了（拿 HI 处的 v 判），结果前排的数字被按到 y=0.2 的地面上。
  if (topV(LO) <= NUM_TOP_V) return Infinity;
  if (topV(HI) > NUM_TOP_V) return LO;   // 取景异常（20m 仍越线）：贴回基准，宁可小也别出屏
  let lo = LO, hi = HI;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (topV(m) > NUM_TOP_V) lo = m; else hi = m; }
  return hi - 0.01;   // 1cm 余量：吸收二分残差，保证严格落在天花板之下
}
// 弹出曲线：R3 起手就是可读尺寸（keys[0]≈0.95），前 20% 冲到过冲，然后稳住、末段缩没。
// delay 归零 —— R2 的「撞击先炸、数字后弹」把数字推出了命中峰值那一帧，那是本轮靶子①要修的病。
// rise 也从 0.8 收到 0.5：后排怪在屏幕最上沿，字再往上飘会被视口顶边切掉。
// 顿帧（18-62ms）本身已经把「炸」那一拍拉长了，数字在冻帧里亮着才是对标品的读法。
const NUM_POP = {
  hit: { keys: [0.95, 1.5, 1.12, 1.06, 1.02, 0.94, 0], ease: "easeOutQuad", life: 0.8, rise: 0.5, delay: 0 },
  crit: { keys: [0.9, 1.72, 1.26, 1.14, 1.08, 1.0, 0.88, 0], ease: "easeOutExpo", life: 1.05, rise: 0.7, delay: 0 },
  rally: { keys: [0.8, 1.9, 1.28, 1.2, 1.12, 1.04, 0], ease: "easeOutExpo", life: 1.25, rise: 0.9, delay: 0 },
};
function popNumber(ctx, R, pos, text, kind = "hit", key = null, sizeMul = 1) {
  const [fill, w0] = NUM_STYLE[kind] ?? NUM_STYLE.hit, mul = w0 * sizeMul;
  const pop = NUM_POP[kind] ?? NUM_POP.hit;
  // 天花板与定尺都必须按**弹出曲线的峰值缩放**算：sprite 的 center 是 (0.5,0)、pivot 是 feet，
  // 所以 scale 从 1 冲到 1.5（crit 1.72）时是**绕底边**放大 —— 墨迹顶多抬了 (峰值-1)×墨迹高。
  // R3 第一版漏了这一项，实测把 crit 的顶边推到 v=0.052，采样器当场抓到 346 帧越线。
  const peakK = Math.max(1, ...pop.keys);
  const inkH = numInkH(ctx, pos.x, pos.z, pos.y, peakK, numTargetH(text, mul)); // 未缩放的墨迹高（米）
  const inkTopH = inkH * peakK;                                                  // 峰值那一帧墨迹顶离底边的高度
  const w = (inkH / NUM_INK) * numViewW(text);                                   // 世界米 -> viewBox 单位 -> 米
  R.nums = (R.nums ?? []).filter((n) => n.until > R.t);
  // 满员回收最老的一个再出新的（老代码走没人接的 damageNumber 通道，超员时反馈直接消失）
  if (R.nums.length >= (T.maxSvgNums ?? 8) && kind !== "rally") {
    const old = R.nums.find((n) => n.id);
    if (old) {
      R.nums.splice(R.nums.indexOf(old), 1);
      const oh = obj(ctx, old.id);
      if (oh) { animate(ctx, oh, { scale: 0.01 }, { duration: 0.07, easing: "easeOutQuad" }); at(R, 0.08, () => ctx.destroy(old.id)); }
    }
  }
  // 数字塔：同目标重复命中时，旧数字被新数字顶着往上爬（对标品 '-4938' 式塔）。
  // R3：每一级都被 numCeil() 夹住，而且**级距自适应**——余量够就按 0.52m 顶，不够就按 (余量/3) 压缩，
  // 压到 0.12m 以下就不给了（改成左右错开）。原来是无条件 +0.52m 且没有上限，
  // 连撞 8 级就爬到 y≈4.6m，最后一排（z=-5.5）在那个高度的屏幕 v 是 -0.017 —— 整条字被视口上沿切掉
  // （lead 20:55，burst/hit-66 的 -14235）。
  // R4 实测修正（R3 的「已解决」是**错的**，见 docs/logs/P4-r4.md §4.2）：
  //   R3 的 R3/tower/tower.json 自己就记着 ceilingCheck.violations=**6**、minTopV=**0.0588** < 0.06。
  //   根因两条，都是「钳制算在动画之前、动画本身又改变了钳制的前提」：
  //     ① `easeOutBack` 的过冲峰值是 1.10（tween.js c1=1.70158 ⇒ 10%）。目标点确实在天花板下，
  //        但 tween 冲过去的中间帧**真的越过**天花板 —— 对 0.12m 的级距就是多冲 0.012m。
  //     ② 上爬时同时 `feetPosition.z - 0.22`（往相机方向**远离**），同一个 y 在更远的 z 上
  //        投影得更靠上（v 更小）。而 lim 是在**旧 z** 上算的，挪完之后天花板其实降了。
  //   修法：lim 改在**挪完之后**的 z 上算，并且给级距预留 10% 的过冲余量。
  const BACK_OVER = 0.1;                                  // easeOutBack 过冲峰值 = 1 + 0.1
  let tier = 0;
  for (const s of R.nums) {
    if (s.key !== key || !s.id) continue;
    const sh = obj(ctx, s.id);
    if (!sh) continue;
    tier++;
    const zNext = sh.feetPosition.z - 0.22;                 // 上爬时的落点深度
    const lim = numCeil(ctx, sh.feetPosition.x, zNext, s.inkTopH);  // 必须在**落点**的 z 上钳
    const step = Math.min(0.52, Math.max(0.12, (lim - sh.feetPosition.y) / 3));
    const up = sh.feetPosition.y + step * (1 + BACK_OVER) <= lim + 1e-6;
    const nx = up ? sh.feetPosition.x : Math.max(s.x0 - 1.3, Math.min(s.x0 + 1.3, sh.feetPosition.x + (tier % 2 ? 0.62 : -0.62)));
    animate(ctx, sh, { "feetPosition.y": sh.feetPosition.y + (up ? step : 0), "feetPosition.x": nx, "feetPosition.z": up ? zNext : sh.feetPosition.z }, { duration: 0.15, easing: "easeOutBack" });
  }
  const life = pop.life, delay = pop.delay ?? 0;
  // 出生点与上飘量**都**夹在天花板下：出生点高了就把字按到天花板，飘不上去就少飘，
  // 一点余量都没有（贴顶）时 rise 翻向 —— 往下飘把读数留在怪物头顶附近，
  // 留住数字优先于「往上飘」的惯例。
  const ceil = numCeil(ctx, pos.x, pos.z, inkTopH);
  const y0 = Math.min(pos.y, ceil);
  const room = ceil - y0;
  const rise = room <= 0.02 ? -pop.rise * 0.75 : Math.min(pop.rise, room);
  // R3：出场缩放 = 曲线首帧（R2 写死 0.35，而 tween 在顿帧里不走 → 撞击那一帧只有 0.35 倍的小字）
  // 「num」标签是 R3 取证用的：docs/shots/p4-r3/_tower.mjs 靠它逐帧量每个跳字的**顶边屏幕 v**，
//   用数字而不是肉眼看「有没有出屏」。HUD 文件不归本轮，写不了专门的调试出口。
const id = ctx.spawn({ audience: "local", tags: ["bs", "num"], lifetime: life + delay, castShadow: false, feetPosition: { x: pos.x, y: y0, z: pos.z }, scale: pop.keys[0], vector: numSvg(text, fill, w) });
  R.nums.push({ key, id, until: R.t + (life + delay) * 0.55, x0: pos.x, inkTopH });
  const h = obj(ctx, id);
  if (h) {
    animate(ctx, h, { scale: pop.keys }, { duration: life, easing: pop.ease, delay });
    animate(ctx, h, { "feetPosition.y": y0 + rise }, { duration: life, easing: "easeOutCubic", delay });
    if (kind === "crit") out(ctx, "flash", { target: id, color: "#ffffff", duration: 0.1 }); // 暴击数字出膛白闪
  }
  if (kind === "crit") { // 暴击大字：底下垫一层更大的白色残影，0.3s 内收缩消失，重影感
    const gid = ctx.spawn({ audience: "local", tags: ["bs"], lifetime: life * 0.33 + delay, castShadow: false, feetPosition: { x: pos.x, y: y0, z: pos.z - 0.02 }, scale: pop.keys[0] * 1.05, vector: numSvg(text, "#ffffff", w * 1.16) });
    const gh = obj(ctx, gid);
    if (gh) {
      animate(ctx, gh, { scale: [pop.keys[0] * 1.05, 1.9, 0.5] }, { duration: life * 0.33, easing: "easeOutQuad", delay });
      animate(ctx, gh, { "feetPosition.y": y0 + 0.45 }, { duration: life * 0.33, easing: "easeOutQuad", delay });
    }
  }
}

function R_(ctx) { return RUNS.get(ctx.self.id); }
function obj(ctx, id) { return id ? ctx.getObject(id) : null; }
// every act is this player's alone: all runs share one board position, so nobody else sees or hears it
function out(ctx, name, payload) { ctx.emit(name, payload, { audience: { player: ctx.self.id } }); }
function sound(ctx, name, pos, pitch = 1, volume = 1) { out(ctx, "playSound", { clip: SFX(name), position: pos, pitch, volume }); }
function rnd(ctx, a, b) { return a + ctx.random() * (b - a); }

// ---------- run lifecycle ----------
function clearLocal(ctx) {
  for (const row of ctx.query({ tags: ["bs"], radius: 200, center: { x: 0, y: 0, z: 0 } })) { const o = ctx.getObject(row.id); if (o && !o.parent) ctx.destroy(row.id); } // roots only: a label dies with its monster
}
function newRun(ctx) {
  clearLocal(ctx);
  const S = ctx.self.state;
  S.unlocked = Math.max(1, S.unlocked ?? 1); S.stars ??= {}; S.bestScore ??= {};
  S.devOpen = !!(ctx.self.isEditor && ctx.world.mode === "dev") || !!S.devOpen; // build room + builder, or the local devOpen switch (?dev=1 / localStorage / the 0 key). Kept, not re-derived: the local host is never isEditor+dev, and re-deriving snapped a picked level back (design.md 2026-09-29). Without it players still unlock in order
  S.level = Math.max(1, Math.min(S.devOpen ? NLV : Math.max(S.unlocked, S.devForceLevel ?? 0), NLV, S.level ?? S.unlocked)); // devOpen: the level picked stays picked (it used to snap back to the highest unlocked)
  const R = { L: lvRow(S.level), t: 0, q: [], blocks: [], balls: [], dots: [], aim: null, heroX: 0, nextX: null, fired: 0, home: 0, n: 0, lastHitSfx: 0, rockets: 0, dragFrom: null, dragTo: null };
  // the hero is a painted chibi machine-gunner on a card that always faces the camera: from the steep board camera a 3D body read as a helmet, this reads as a person
  R.face = 1;
  R.hero = ctx.spawn({ audience: "local", tags: ["bs"], castShadow: false, feetPosition: { x: 0, y: 0, z: HERO_Z }, rotation: { pitch: -HERO_LEAN }, sprite: { texture: HERO_ART, size: [HERO_SIZE, HERO_SIZE], billboard: "none", cutout: true } });
  // the gun is its own card on his back's plane, just behind him: it turns in that plane to the aim, so the barrel on screen IS the shot line
  R.gun = ctx.spawn({ audience: "local", tags: ["bs"], parent: R.hero, castShadow: false, pivot: "center", feetPosition: gunLocal(0), rotation: { roll: 0 }, sprite: { texture: GUN_ART, size: [GUN_W, GUN_L], billboard: "none", cutout: true } });
  // N_DASH white dashes laid along the preview path (all the way to the first contact plus the bounce leg), then a hollow ring where it first touches
for (let i = 0; i < N_DASH; i++) R.dots.push(ctx.spawn({ audience: "local", tags: AIM_TAGS, visible: false, castShadow: false, feetPosition: { x: 0, y: B.ballY, z: 0 }, pivot: "center", primitive: { kind: "box", width: 0.14, height: 0.03, depth: 0.35 }, material: { color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1.5, opacity: 1 },
  children: [{ tags: AIM_TAGS, castShadow: false, feetPosition: { x: 0, y: -0.03, z: 0 }, primitive: { kind: "box", width: 0.175, height: 0.01, depth: 0.37 }, material: { color: "#0b1633", opacity: 0.24, transparent: true, depthWrite: false } }] })); // 描边/落影（R3 瘦身）。注意：R4 之前这条**地板暗带**还在，但它已经不是 P1-R3 以为的「描边子物体」了 —— 差分法证明描边藏掉之后它原样还在，根因是 VSM 把 receiveShadow 的 mesh 也当投影体（见 AIM_TAGS）。
R.dots.push(ctx.spawn({ audience: "local", tags: AIM_TAGS, visible: false, castShadow: false, feetPosition: { x: 0, y: B.ballY - 0.05, z: 0 }, pivot: "center", rotation: { pitch: 90 }, primitive: { kind: "torus", radius: RING_R, tube: 0.1, radialSegments: 8, tubularSegments: 28 }, material: { color: "#0b1633", opacity: 0.42, transparent: true, depthWrite: false } })); // the ring's dark under-stroke (跟着当前那一套环走)
  // ---- 锁定态视觉：命中怪 = 暖色环 + 四角括号；被墙挡 = 冷灰环；打空 = 暗青环 ----
  // 渲染层只在建对象时读一次 material.color（world.js contentFor），所以「换色」只能靠
  // 预建三套环、按接触结果切 visible —— 不能靠运行期改 color。
  for (const V of RING_VARIANTS) R.dots.push(ctx.spawn({ audience: "local", tags: AIM_TAGS, visible: false, castShadow: false, feetPosition: { x: 0, y: B.ballY, z: 0 }, pivot: "center", rotation: { pitch: 90 }, primitive: { kind: "torus", radius: RING_R, tube: V.tube, radialSegments: 8, tubularSegments: 28 }, material: V.mat }));
  // R4：环心的实心核（三态各一个）。扁锥侧躺 = 一个直径 RING_CORE_R*2 的盘，屏��约 12px。
  for (const V of RING_VARIANTS) R.dots.push(ctx.spawn({ audience: "local", tags: AIM_TAGS, visible: false, castShadow: false, feetPosition: { x: 0, y: B.ballY, z: 0 }, pivot: "center", rotation: { pitch: 90 }, primitive: { kind: "cone", radius: RING_CORE_R, height: 0.06, radialSegments: 14 }, material: { color: V.mat.color, emissive: V.mat.emissive, emissiveIntensity: (V.mat.emissiveIntensity ?? 1) * 0.8, opacity: 1 } }));
  for (let i = 0; i < 4; i++) R.dots.push(ctx.spawn({ audience: "local", tags: AIM_TAGS, visible: false, castShadow: false, feetPosition: { x: 0, y: B.ballY, z: 0 }, pivot: "center", primitive: { kind: "box", width: 0.06, height: 0.03, depth: 0.12 }, material: { color: "#ffd34d", emissive: "#ffd34d", emissiveIntensity: 1.6, opacity: 1 } })); // 四角括号（只跟着暖色环出现）
  // R4 · 靶子2：落点前的实心引导段。长度 0.66m > 间距 0.5m，相邻两格自然接上 -> 连续实心带。
  // 颜色与线芯完全一致（白），因为它表达的是「同一条线，越靠近落点越实」，不是第四种结果语义。
  for (let i = 0; i < N_LEAD; i++) R.dots.push(ctx.spawn({ audience: "local", tags: AIM_TAGS, visible: false, castShadow: false, feetPosition: { x: 0, y: B.ballY, z: 0 }, pivot: "center", primitive: { kind: "box", width: 0.14, height: 0.03, depth: DASH_GAP + 0.16 }, material: { color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1.5, opacity: 1 } }));
  // R4 · 靶子4：擦身而过 —— 冷青色。画在**线上**（不是画在怪身上）：画在怪旁边会被怪的身子整个挡住
  // （见 GRAZE_HALF 注释里那个坑）。冷青与三态（暖金=会打中 / 冷灰=被墙挡 / 暗青=打空）都不撞，
  // 也与「金色=金币」的语汇无关 —— 它说的是「这一发差一点点就蹭到了」。
  // 自发光强度是被逼上去的：车道尽头是**深青色卷帘门**（RGB 52,77,99 ~ 94,117,141，本身就偏蓝），
  // 第一版按线芯的强度（1.6）画，实测落在 (75,108,142) —— 比门亮一点，但**色相和门几乎一样**，
  // 在深色底上看不出来。推到 2.6 之后实测 (150,225,255)，在浅地砖和深卷帘门上都是全场最亮的一档。
  for (let i = 0; i < N_GRAZE; i++) R.dots.push(ctx.spawn({ audience: "local", tags: AIM_TAGS, visible: false, castShadow: false, feetPosition: { x: 0, y: B.ballY, z: 0 }, pivot: "center", primitive: { kind: "box", width: 0.14, height: 0.03, depth: DASH_GAP + 0.16 }, material: { color: "#a6f4ff", emissive: "#39d6ff", emissiveIntensity: 2.6, opacity: 1 } }));
  // ---- 拖动起点可视化：手指按下的那个点 + 一根拉到当前手指的细绳（球面高度上） ----
  R.dots.push(ctx.spawn({ audience: "local", tags: AIM_TAGS, visible: false, castShadow: false, feetPosition: { x: 0, y: B.ballY, z: 0 }, pivot: "center", primitive: { kind: "box", width: 0.07, height: 0.02, depth: 0.3 }, material: { color: CORD_COL, emissive: CORD_EM, emissiveIntensity: 0.8, opacity: 0.75, transparent: true, depthWrite: false } }));
  R.dots.push(ctx.spawn({ audience: "local", tags: AIM_TAGS, visible: false, castShadow: false, feetPosition: { x: 0, y: B.ballY, z: 0 }, pivot: "center", rotation: { pitch: 90 }, primitive: { kind: "torus", radius: 0.13, tube: 0.035, radialSegments: 8, tubularSegments: 20 }, material: { color: CORD_COL, emissive: CORD_EM, emissiveIntensity: 1.2, opacity: 0.9, transparent: true, depthWrite: false } }));
  Object.assign(S, {
    phase: "aim", round: 1, coins: S.coins ?? 0, hp: T.heroHp, maxHp: T.heroHp, balls: T.startBalls, ballsLeft: T.startBalls,
    combo: 0, comboAt: 0, bestCombo: 0, speed: S.speed || 1, paused: false, skills: {}, cards: null, rerolls: 0,
    revived: false, strongPct: 0, overAt: 0, overAge: 0, bonusCards: 0, cardsBonus: false, heroId: R.hero, kills: 0, hurtAt: 0, healAt: 0, pickedAt: 0, lastPick: null, startedAt: ctx.now(),
    waves: WAVES, levelName: lvRow(S.level).name, dmg: 0, revives: 0, result: null, menu: null, boss: null, bossAt: 0, bossKills: 0,
  });
  ctx.self.vignette = 0;
  RUNS.set(ctx.self.id, R);
  spawnRow(ctx, R, 0, 1);
  spawnRow(ctx, R, 1, 1, true);
  return R;
}

// ---------- monsters ----------
function baseHp(round, L) { return (L.hp0 + (round - 1) * L.hpStep) * Math.pow(L.grow, Math.max(0, round - 10)); } // per level (levels.yml): linear, then a gentle compound from wave 10
// 超级怪: the only monsters that fire orbs; their share of each new row's cells climbs with the round
function st(R, k, v = 1) { if (R.stat) R.stat[k] = (R.stat[k] ?? 0) + v; }
function superChance(round, L) { return Math.min(T.superChanceMax, (T.superChance + T.superChanceStep * (round - L.superFrom)) * L.superMul); }
function spawnRow(ctx, R, row, round, sparse = false, taken = null) {
  const L = R.L, max = Math.max(L.rowMin, Math.min(L.rowMax, 7 - (T.rowGaps ?? 2), 3 + Math.floor(round / 3)));
  let n = Math.floor(rnd(ctx, L.rowMin, max + 1)); if (sparse) n = Math.max(1, n - 1);
  // one open lane runs down the pack (drifting a column now and then), so a ball aimed up it reaches the back and rattles
  if (R.lane == null) R.lane = Math.floor(rnd(ctx, 1, 6));
  else if (ctx.random() < (T.laneDrift ?? 0.3)) R.lane = Math.max(0, Math.min(6, R.lane + (ctx.random() < 0.5 ? -1 : 1)));
  taken = new Set(taken ?? []);
  if (!sparse && row === 0 && round % T.bossEvery === 0 && R.bossWave !== round && !R.blocks.some((o) => o.boss && !o.dead)) { // one at a time // BOSS: a 2x2 block on the back rows, its left column c
    const fits = [0, 1, 2, 3, 4, 5].filter((c) => !taken.has(c) && !taken.has(c + 1) && c !== R.lane && c + 1 !== R.lane);
    const c = fits.length ? fits[Math.floor(ctx.random() * fits.length)] : null;
    if (c != null) { R.bossWave = round; spawnBoss(ctx, R, c, round); taken.add(c); taken.add(c + 1); n = Math.max(1, n - 2); }
  }
  const cols = [0, 1, 2, 3, 4, 5, 6].filter((c) => !taken.has(c) && c !== R.lane).sort(() => ctx.random() - 0.5).slice(0, n);
  // one special cell a row at most: a 补血怪 or a 问号怪, never two of a kind on the board
  let special = null;
  const has = (k) => R.blocks.some((b) => !b.dead && b.kind === k);
  const bossUp = R.blocks.some((b) => b.boss && !b.dead);
  if (!sparse && cols.length) {
    if (round >= T.mysteryFrom && !has("mystery") && round - (R.lastMystery ?? -99) >= Math.max(2, Math.round(T.mysteryGap / (L.myst ?? 1))) && ctx.random() < T.mysteryChance * (L.myst ?? 1)) { special = "mystery"; R.lastMystery = round; }
    else if (round >= T.healMonsterFrom && R.blocks.filter((b) => !b.dead && b.kind === "heal").length < (bossUp ? T.bossHealMax : 1) && ctx.random() < Math.min(0.9, T.healMonsterChance * (L.heal ?? 1) * (bossUp ? T.bossHealMult : 1))) special = "heal"; // a boss on the board: more 补血怪, two may stand (buji 2026-09-30) // levels.yml heal/myst: more 补血怪 and 问号怪 is how a hard level gets kinder
  }
  cols.forEach((c, i) => spawnOne(ctx, R, c, row, round, special && i === 0 ? special : round >= L.superFrom && ctx.random() < superChance(round, L) ? "super" : ctx.random() < L.blue ? "blue" : "green"));
}
function spawnOne(ctx, R, c, row, round, kind) {
  const L = R.L;
  {
    const blue = kind === "blue" || kind === "super";
    const hpMult = kind === "super" ? T.superHpMult : kind === "blue" ? T.blueHpMult : kind === "heal" ? T.healMonsterHpMult : 1;
    const hp = kind === "mystery" ? T.mysteryHp : Math.max(10, Math.round(baseHp(round, L) * hpMult / 10) * 10 - (blue ? 16 : 20));
    const x = colX(c), z = rowZ(row);
    const id = ctx.spawn({ audience: "local", tags: ["bs"], feetPosition: { x, y: 0, z: z - 1 }, scale: 0.2, primitive: { kind: "scripted", script: "scripts/gen/monster.js", params: { kind } } });
    const label = ctx.spawn({ audience: "local", tags: ["bs"], parent: id, feetPosition: { x: 0, y: 0.12, z: 0.55 }, state: { t: kind === "mystery" ? "?" : hpText(hp) }, vector: labelSvg(kind, 1, round) });
    const h = obj(ctx, id);
    if (h) { animate(ctx, h, { "feetPosition.z": z, scale: 1 }, { duration: 0.35, easing: "easeOutBack" }); }
    if (h && kind === "mystery") out(ctx, "highlightSet", { target: id, color: "#ffd23f", style: "pulse" });
    R.blocks.push({ id, label, col: c, row, x, z, hp, max: hp, blue, kind, burn: 0, super: kind === "super", lvl: round });
    if (h && kind === "super") out(ctx, "highlightSet", { target: id, color: "#c04bff", style: "outline" });
  }
}
// ---------- BOSS ----------
const cellsOf = (b) => { const w = b.w ?? 1, o = []; for (let dc = 0; dc < w; dc++) for (let dr = 0; dr < w; dr++) o.push((b.col + dc) + ":" + (b.row - dr)); return o; }; // b.row is its bottom row
const zOf = (b) => rowZ(b.row) - ((b.w ?? 1) - 1) * 0.5;
const BOSS_ARRIVE = `fx
pop smoke burst=40 on=disc(1.1) life=.8..1.4 v=up(.6..1.4)+sdir()*(1..2) size=.4..0.7 acc=buoy(.4)+drag(1.4) col=<.35,.1,.15> a=0>.5:.4>.7:.2>0 sz=$size*(.6>2) rot=spin(.3) r=sprite(smoke-puff,alpha)
pop sparks burst=30 on=disc(1) life=.5..0.9 v=up(2..4)+sdir()*(1..2) size=.05..0.09 acc=grav()*.8+drag(.6) col=hdr(4,1,.3)>hdr(1.5,.3,.1) a=1>.6:1>0 r=sprite(ember,add,velocity,.02)`;
const BOSS_SHIELD = `fx
pop ring burst=26 on=disc(.6) life=.6..0.9 v=up(1..1.8) size=.1..0.18 acc=drag(1) col=hdr(.8,1.6,3) a=1>.6:.8>0 sz=$size*(1>.3) r=sprite(soft-disc,add)`;
const MOVES = ["summon", "orbs", "shield"], MOVE_NAME = (mv) => tr(`pop.${mv}`); // resolved at call time: a mid-run language switch shows on the next boss move
function spawnBoss(ctx, R, c, round) {
  const S = ctx.self.state, hp = Math.round(baseHp(round, R.L) * T.bossHpMult / 100) * 100;
  const b = { col: c, row: 0, w: 2, hs: T.bossHalf, boss: true, kind: "boss", hp, max: hp, blue: true, burn: 0, lvl: round, move: 0, born: round };
  b.x = colX(c) + 0.5; b.z = zOf(b);
  b.id = ctx.spawn({ audience: "local", tags: ["bs"], feetPosition: { x: b.x, y: 0, z: b.z - 1.5 }, scale: 0.4, primitive: { kind: "scripted", script: "scripts/gen/monster.js", params: { kind: "boss" } } });
  b.label = ctx.spawn({ audience: "local", tags: ["bs"], parent: b.id, feetPosition: { x: 0, y: 0.1, z: 0.52 }, scale: 0.72, state: { t: hpText(hp) }, vector: labelSvg("boss", 1, 0) });
  const h = obj(ctx, b.id); if (h) animate(ctx, h, { "feetPosition.z": b.z, scale: T.bossScale }, { duration: 0.7, easing: "easeOutBack", delay: 0.2 });
  out(ctx, "highlightSet", { target: b.id, color: "#ff3b3b", style: "outline" });
  R.blocks.push(b);
  S.boss = { hp, max: hp }; S.bossAt = ctx.now();
  at(R, 0.3, () => { out(ctx, "fx", { position: { x: b.x, y: 0.2, z: b.z }, script: BOSS_ARRIVE }); out(ctx, "screenShake", { intensity: 0.5, duration: 0.5 }); out(ctx, "shockwave", { position: { x: b.x, y: 0.2, z: b.z }, speed: 8, thickness: 0.8, intensity: 0.5 }); });
  sound(ctx, "boss-monster-roar-arrival", { x: b.x, y: 1, z: b.z }, 1, 1);
}
function bossMove(ctx, R, b) {
  const S = ctx.self.state, mv = MOVES[b.move++ % MOVES.length];
  popNumber(ctx, R, { x: b.x, y: 2.6, z: b.z }, MOVE_NAME[mv], "rally", "bossmove", 1.1);
  out(ctx, "squash", { target: b.id, axis: "y", intensity: 0.3, duration: 0.3 });
  sound(ctx, "boss-monster-roar-short", { x: b.x, y: 1, z: b.z }, rnd(ctx, 0.95, 1.08), 0.8);
  if (mv === "summon") {
    const held = new Set(R.blocks.flatMap(cellsOf)), spots = [];
    for (const [dc, dr] of [[0, 1], [1, 1], [-1, 0], [2, 0], [-1, 1], [2, 1], [-1, -1], [2, -1]]) { const c = b.col + dc, r = b.row + dr; if (c >= 0 && c < B.cols && r >= 0 && r < B.rows - 1 && !held.has(c + ":" + r)) spots.push([c, r]); }
    spots.slice(0, T.bossSummon).forEach(([c, r], i) => at(R, 0.15 + i * 0.12, () => { if (b.dead) return; spawnOne(ctx, R, c, r, S.round, "green"); out(ctx, "fx", { position: { x: colX(c), y: 0.3, z: rowZ(r) }, script: BOSS_ARRIVE }); }));
  } else if (mv === "orbs") {
    for (let i = 0; i < T.bossOrbs; i++) at(R, 0.2 + i * 0.14, () => {
      if (b.dead) return;
      const from = { x: b.x + (i - 1) * 0.6, y: 0.9, z: b.z }, to = { x: R.heroX, y: 0.8, z: B.heroZ };
      const orb = ctx.spawn({ audience: "local", tags: ["bs"], lifetime: 0.7, castShadow: false, interpolation: null, feetPosition: from, pivot: "center", primitive: { kind: "sphere", radius: 0.3, widthSegments: 10, heightSegments: 8 }, material: { color: "#ff3030", emissive: "oklch(0.62 0.26 25)", emissiveIntensity: 3.5 } });
      const oh = obj(ctx, orb); if (oh) animate(ctx, oh, { feetPosition: to }, { duration: 0.45, easing: "easeInQuad" });
      sound(ctx, "ball-launch-pop", from, 0.55, 0.5);
      at(R, 0.45, () => hurt(ctx, R, Math.round(S.maxHp * T.robotShot * R.L.orb)));
    });
  } else {
    const near = R.blocks.filter((o) => o !== b && !o.dead && o.kind !== "mystery" && Math.hypot(o.x - b.x, o.z - b.z) < 2.2);
    const list = near.length ? near : [b], k = near.length ? T.bossShield : T.bossShield / 2;
    list.forEach((o, i) => at(R, 0.1 + i * 0.06, () => {
      if (o.dead) return; const add = Math.round(o.max * k); o.max += add; o.hp += add; o.barStep = -1; setHp(ctx, o);
      out(ctx, "fx", { position: { x: o.x, y: 0.3, z: o.z }, script: BOSS_SHIELD }); out(ctx, "flash", { target: o.id, color: "#6fb8ff", duration: 0.2 });
      popNumber(ctx, R, { x: o.x, y: 1.3, z: o.z + 0.2 }, `+${hpText(add)}`, "freeze", "sh" + o.id, 0.9);
    }));
    sound(ctx, "magic-shield-up-shimmer", { x: b.x, y: 1, z: b.z }, 1, 0.7);
  }
}
function bossDown(ctx, R, b) {
  const S = ctx.self.state; S.boss = null; S.bossKills = (S.bossKills ?? 0) + 1;
  S.bonusCards = (S.bonusCards ?? 0) + 1; // a guaranteed skill pick when the volley lands
  const pos = { x: b.x, y: 0.6, z: b.z };
  out(ctx, "slowMo", { scale: 0.35, duration: 0.7 }); out(ctx, "screenFlash", { color: "#ffd23f", duration: 0.35, intensity: 0.4 });
  out(ctx, "shockwave", { position: pos, speed: 10, thickness: 1, intensity: 0.8 }); out(ctx, "screenShake", { intensity: 0.6, duration: 0.5 });
  out(ctx, "fx", { position: pos, script: BOOM }); out(ctx, "fx", { position: pos, script: CARD_BURST });
  popNumber(ctx, R, { x: b.x, y: 2.4, z: b.z }, tr("pop.boss"), "rally", null, 1.5);
  sound(ctx, "boss-defeated-explosion-fanfare", pos, 1, 1);
  for (let i = 0; i < 6; i++) at(R, 0.25 + i * 0.22, () => { const p = { x: rnd(ctx, -3, 3), y: rnd(ctx, 2.8, 4.4), z: rnd(ctx, -6, 1) }; out(ctx, "fx", { position: p, script: FIREWORK, params: fwHue([30, 85, 145, 220, 300, 55][i]) }); sound(ctx, "firework-pop-crackle", p, rnd(ctx, 0.85, 1.2), 0.5); });
}
function setHp(ctx, b) {
  if (b.kind === "mystery") return;
  const l = obj(ctx, b.label); if (!l) return;
  l.state.t = hpText(b.hp);
  if (b.boss) ctx.self.state.boss = { hp: Math.max(0, Math.ceil(b.hp)), max: b.max };
  const step = Math.max(0, Math.ceil((b.hp / b.max) * 20));
  if (step !== (b.barStep ?? 20)) { b.barStep = step; { const Rc = R_(ctx); if (Rc?.stat) { Rc.stat.bars = (Rc.stat.bars ?? 0) + 1; Rc.stat.minBar = Math.min(Rc.stat.minBar ?? 20, step); } } l.vector = labelSvg(b.kind, step / 20, b.lvl); }
}

function damage(ctx, R, b, amount, opts = {}) {
  if (b.dead) return;
  const S = ctx.self.state;
  S.dmg = (S.dmg ?? 0) + Math.max(0, Math.min(amount, b.hp)); b.hp -= amount; setHp(ctx, b);
  const pos = { x: b.x, y: 0.9, z: b.z };
  // R3：跳字抬到 0.98 —— 字号 3.0→4.6 之后字身落在 1.25~2.4m，正好架在怪物头顶（~1.2m）之上，
  // 不再糊在怪脸和血条上；rise 收到 0.5 保证后排怪的字不被视口顶边切掉。
  // 击杀走的是同一条路径（damage 弹完字才 kill），所以击杀也一定有数字。
  popNumber(ctx, R, { x: pos.x + rnd(ctx, -0.25, 0.25), y: 0.98, z: pos.z + 0.2 }, `-${Math.round(amount)}`, opts.kind ?? (opts.crit ? "crit" : "hit"), b.id);
  const h = obj(ctx, b.id);
  if (h) { out(ctx, "squash", { target: b.id, axis: "y", intensity: opts.crit ? 0.35 : 0.22, duration: 0.14 }); out(ctx, "flash", { target: b.id, color: "#ffffff", duration: 0.05 }); }
  // P4 命中反馈分级（只给球的直接命中；burn/poison/blast 这类 DoT 结算不顿帧，免得回合末卡顿）
  // R2：暴击顿得更狠 + 双环冲击波更亮 + 全屏微闪提亮；普通命中震感也上调一档
  // R3：白闪剪影 0.07→0.05（≈3 帧），对齐 critic 的「1~2 帧纯白剪影 + 一帧残影」；再短就读不出「被打到」。
  if (opts.kind == null) {
    if (opts.crit) {
      out(ctx, "hitstop", { duration: 0.062 });                       // 暴击顿得更狠（连撞由 ctx 递减）
      out(ctx, "screenShake", { intensity: 0.22, duration: 0.22 });
      out(ctx, "screenFlash", { color: "#fff6da", duration: 0.1, intensity: 0.16 });
    } else {
      out(ctx, "hitstop", { duration: 0.018 });                       // 普通命中微顿帧，连撞由 ctx 递减
      out(ctx, "screenShake", { intensity: 0.06, duration: 0.12 });
    }
  }
  if (b.hp <= 0) kill(ctx, R, b);
}
function kill(ctx, R, b) {
  const S = ctx.self.state;
  b.dead = true;
  R.blocks = R.blocks.filter((x) => x !== b);
  const pos = { x: b.x, y: 0.4, z: b.z };
  // P4 击杀反馈分级：顿帧 + 震屏；0.55s 内连杀到第 3 个给 0.16s 微慢动作（进出曲线在 ctx.timeScale）
  out(ctx, "hitstop", { duration: b.boss ? 0.1 : 0.042 });
  out(ctx, "screenShake", { intensity: b.boss ? 0.5 : b.super ? 0.2 : 0.12, duration: b.boss ? 0.5 : 0.2 });
  const gap = R.t - (R.lastKillT ?? -9);
  R.killChain = gap < 0.55 ? (R.killChain ?? 0) + 1 : 0;
  R.lastKillT = R.t;
  if (!b.boss && R.killChain >= 2 && R.t - (R.lastKillSlow ?? -9) > 1.2) {
    R.lastKillSlow = R.t;
    out(ctx, "slowMo", { scale: 0.55, duration: 0.16 });
    out(ctx, "screenFlash", { color: "#ffd23f", duration: 0.14, intensity: 0.12 });
  }
  out(ctx, "fx", { position: pos, script: b.kind === "heal" ? POP_HEAL : b.kind === "mystery" ? POP_GOLD : b.blue ? POP_BLUE : POP_GREEN });
  if (b.kind === "heal") heal(ctx, R, S.maxHp * T.healOnKill);
  if (b.kind === "mystery") { // one extra skill pick, offered the moment the volley is over
    S.bonusCards = (S.bonusCards ?? 0) + 1;
    out(ctx, "fx", { position: { x: b.x, y: 0.6, z: b.z }, script: CARD_BURST });
    out(ctx, "shockwave", { position: pos, speed: 9, thickness: 0.6, intensity: 0.4 });
    popNumber(ctx, R, { x: b.x, y: 1.5, z: b.z }, tr("pop.bonus"), "rocket");
    sound(ctx, "mystery-box-powerup-sparkle", pos, 1, 0.9);
  }
  out(ctx, "shockwave", { position: pos, speed: 7, thickness: 0.4, intensity: b.super ? 0.45 : 0.3 }); // 爆浆冲击波比原0.25更明显
  sound(ctx, "monster-squish-pop", pos, rnd(ctx, 0.9, 1.15));
  if (b.boss) bossDown(ctx, R, b);
  const coins = b.boss ? T.coinBoss : b.kind === "heal" ? T.coinHeal : b.kind === "mystery" ? 0 : b.super ? T.coinSuper : b.blue ? T.coinBlue : T.coinGreen;
  S.coins = (S.coins ?? 0) + coins; S.kills = (S.kills ?? 0) + 1;
  // R2：金币延后 2-3 帧再抛（at 排程在顿帧解冻后才到期）+ 枚数 9→6——撞击先当主角，金币只是余韵
  if (coins) at(R, 0.05, () => {
    out(ctx, "fx", { position: pos, script: POP_COIN });
    out(ctx, "uiEvent", { name: "coins", payload: { x: b.x, z: b.z, n: Math.min(6, 2 + Math.floor(coins / 3)) } });
  });
  // ---- P4-R4 靶子③：身体级死亡提示（critic：「被击杀的敌人完全不在画面内，无身体级死亡提示」）----
  // R2/R3 这里是 `scale 1.3 撑一下 → 0.06s 后直接 destroy`：怪物**站着放大然后凭空消失**，
  // 画面上找不到「它死了」的实体证据（这正是 A/B 两图都被扣的那一条）。
  // 现在是一记三拍：① 1 帧纯白剪影（0.034s ≈ 2 帧）② 侧倾 + 缩小 + 抬升的溶解（0.17s）
  //   ③ POP_* 里的 `shards` 9-13 片带棱角、带重力、落地弹一下的碎片（见 fx 常量区）。
  // 「向上溶解」在当前渲染管线里只能用 **feetPosition.y 抬升 + scale 收缩**近似：
  // world.js 每帧只写 position/rotation/scale/visible/flash，**不读逐物体 opacity**，
  // 而 world.js 本轮一行都不动（已被 P11-R1 改过 renderer.setSize），所以做不到真正的 alpha 溶解。
  const h = obj(ctx, b.id);
  if (h) {
    const roll = (b.x > 0 ? 1 : -1) * rnd(ctx, 16, 30);   // 倒向倒得更远的那一侧，别左右乱摇
    const y0 = h.feetPosition?.y ?? 0;
    out(ctx, "flash", { target: b.id, color: "#ffffff", duration: 0.034 });
    animate(ctx, h, { scale: [1.12, 0.9, 0.04], "rotation.roll": [0, roll], "feetPosition.y": [y0, y0 + 0.34] },
      { duration: 0.17, easing: "easeInQuad" });
    at(R, 0.17, () => ctx.destroy(b.id));
  }
  else ctx.destroy(b.id);
  if (R.t - (R.lastCoinSfx ?? -1) > 0.08) { R.lastCoinSfx = R.t; sound(ctx, "coin-collect-jingle", pos, rnd(ctx, 0.95, 1.15), 0.45); }
  const lvl = S.skills?.rocket ?? 0;
  if (lvl > 0 && R.blocks.length) fireRocket(ctx, R, pos, lvl);
}
function fireRocket(ctx, R, from, lvl) {
  const target = R.blocks[Math.floor(ctx.random() * R.blocks.length)];
  const sp = ctx.self.state.speed || 1, dur = 0.4;
  const id = ctx.spawn({ audience: "local", tags: ["bs"], feetPosition: { x: from.x, y: 0.6, z: from.z }, pivot: "center", lifetime: 2, primitive: { kind: "capsule", radius: 0.09, halfHeight: 0.14 }, material: { color: "oklch(0.7 0.2 40)", emissive: "oklch(0.75 0.2 45)", emissiveIntensity: 2 }, fx: { script: ROCKET_TRAIL } });
  sound(ctx, "rocket-launch-whoosh", from, rnd(ctx, 0.95, 1.1), 0.7);
  const h = obj(ctx, id);
  if (h) animate(ctx, h, { "feetPosition.x": target.x, "feetPosition.z": target.z, "feetPosition.y": [0.6, 2.2, 0.6] }, { duration: dur / sp, easing: "easeInQuad" });
  at(R, dur, () => {
    ctx.destroy(id);
    if (target.dead) return;
    out(ctx, "fx", { position: { x: target.x, y: 0.5, z: target.z }, script: BOOM });
    out(ctx, "screenShake", { intensity: 0.12, duration: 0.15 });
    sound(ctx, "small-explosion-boom", target, rnd(ctx, 0.95, 1.1));
    damage(ctx, R, target, dmgNow(ctx) * (T.rocketMult + T.rocketMultStep * (lvl - 1)), { kind: "rocket" });
  });
}

// ---------- numbers ----------
function dmgNow(ctx) {
  const S = ctx.self.state;
  return T.baseDamage * (1 + T.damagePerRound * (S.round - 1)) * (1 + 0.25 * (S.skills?.power ?? 0));
}
function at(R, delay, fn, fx) { R.q.push({ at: R.t + delay, fn, fx: !!fx }); }

// ---------- aim ----------
const HERO_ART = A("/cdn/value.0cb315f9ebacf5cbec3cddaaefa7608182b680fce150b0340fcd9c5d6b76b5e8.png"), HERO_SIZE = 3.0; // 1.45x after the blind review (he read too small); chibi gunner from behind, facing the board
const GUN_ART = A("/cdn/value.e612f29bc6f7a7612bb957e1c5e024f530815cce6c3c0900a19f74fe6d2a7959.png"), GUN_L = 2.7, GUN_W = 2.4; // thicker than the art's aspect so the barrel reads as a machine gun, not a rod; painted barrel-up; tip at the card's top
const HANDS_Y = 1.45, HANDS_X = 0.4, GUN_BACK = 0.42; // where his hands hold it on his card (m up the card), and how far the stock sits behind the hands
const SLING_GAIN = 3; // touch: screen pull x3 = the aim offset
const TAN_CAM = Math.tan(70 * Math.PI / 180); // the board camera looks down 70°
// 枪口离支点（双手）多远 GUN_TIP，以及枪卡中心离支点多远 GUN_C = GUN_TIP - GUN_L/2（卡高 GUN_L，顶端即枪口）。
// **画出来的卡顶端、弹道起点、枪管轴线上的尖端必须是同一个点。**
// R2 之前这里写的是 `{ x: HANDS_X + sin(a)*c, y: HANDS_Y + cos(a)*c - GUN_L/2 }`：
// 那个 `- GUN_L/2` 只减了 y、**没有跟着枪管转**。a=0 时它恰好等于「沿枪管后退半个卡长」（看不出来），
// 一旦转向就错：实测偏 8° 时卡顶端比枪管轴线上的尖端低 0.6m、偏 17° 时低 1.0m ——
// 于是「线尾跟着枪管轴线、枪口却落在别处」。整段偏移都改成沿枪管方向。
const GUN_TIP = GUN_L - GUN_BACK, GUN_C = GUN_TIP - GUN_L / 2;
// **画出来的**枪管尖比卡顶低 GUN_ART_TOP：卡是 1152px 高的图，第 15 行才有像素（art 宽 576、高 1152，
// 顶端整行是空的），换算成米是 0.0352m。锚点必须打在**画出来的尖**上，不是卡片的数学顶边 ——
// R2 把锚点钉在卡顶，逻辑上「线尾 = 枪口」精确成立，屏幕上却永远差那么两三像素。
// （docs/shots/p1-r3/_tools/gunart.mjs 量 art，_tools/pixline.mjs 量屏幕像素。）
const GUN_ART_TOP = 0.0352, MUZZLE_TIP = GUN_TIP - GUN_ART_TOP;
function gunLocal(a) { return { x: HANDS_X + Math.sin(a) * GUN_C, y: HANDS_Y + Math.cos(a) * GUN_C, z: 0.03 }; } // pivot centre: feetPosition is the card's centre here
function gunTip(R, ang, len = MUZZLE_TIP) { // the barrel tip in the world: along his card (leaned back HERO_LEAN) from the hands, turned to the aim
  const a = ang ?? R.gunA ?? 0, ly = HANDS_Y + Math.cos(a) * len, lx = HANDS_X + Math.sin(a) * len, lr = HERO_LEAN * Math.PI / 180;
  return { x: R.heroX + lx, y: ly * Math.cos(lr), z: HERO_Z - ly * Math.sin(lr) };
}
const HERO_LEAN = 40; // a fixed card leaned back 40°: never rolls at the board edges (a full billboard did), and stays above the wall tops (1.2 m) wherever it overlaps them
const HERO_Z = B.heroZ + 0.75; // the card stands 0.75 m nearer the camera than the gameplay line, so its leaned-back head clears the wall tips (z ≈ 5.1)
const MUZZLE_FLASH = `fx
pop flash burst=1 life=.07 size=.9 col=hdr(5,3.6,1.4) a=1>0 sz=$size*(.7>1.2) r=sprite(soft-disc,add)
pop star burst=1 life=.06 size=.6 rot=0..6.28 col=hdr(6,4.5,2) a=1>0 sz=$size r=sprite(shard,add)
pop sparks burst=5..8 life=.12..0.22 v=<%dx|0,0,%dz|-1>*(4..7)+sdir()*1.5 size=.03..0.05 col=hdr(5,2.6,.8) a=1>0 sz=$size r=sprite(ember,add,velocity,.03)
pop smoke burst=2 life=.35..0.55 v=<%dx|0,.4,%dz|-1>*.6+up(.3) size=.2..0.3 acc=buoy(.4)+drag(2) col=<.8,.8,.78> a=0>.35:.3>0 sz=$size*(.6>1.6) r=sprite(smoke-puff,alpha)
pop glow burst=1 life=.08 r=light(<1,.75,.4>,6,3)`;
const N_DASH = 44, DASH_GAP = 0.5, DASH_HALF = 0.175; // 44 x 0.5 m = 22 m: the longest traced path (19 m of wall rattles and first contact) + the 2.2 m bounce leg. DASH_HALF = half of a 0.35 m dash: the chain starts half a dash past the muzzle so the dash's trailing edge lands on the anchor
// ---- P1-R4：引导物一律不参与阴影 ----
// tag "norsv"（world.js contentFor 认它）：场景用的是 VSMShadowMap，three.js 在 VSM 下会把
// **receiveShadow 的 mesh 也当投影体**渲染，而 geom.js 的 primitiveMesh 对每个 primitive 硬写
// receiveShadow = true —— 于是「castShadow: false」根本不作数，每一格虚线（悬在 y=0.35）都在地板上落一个
// 朝太阳反方向的软影。屏幕上就是一条与虚线**等长、同节奏、左偏约 11px** 的深灰虚线：
// Δx = -13/24 x 0.35 = -0.19m ≈ -11.5px，与太阳 (13,24,-7) 逐位吻合。
// 那条幽灵线是 P1-R3 盲评判我方落败的 single biggest gap（参考 7.0 : 我方 5.5）。
// 引导物是「UI」不是「场景里的实体」，本来就不该在地板上投影，也不该被阴影压暗。
const AIM_TAGS = ["bs", "norsv"];
// 准星环：半径 0.22m（外径 0.5m，2208 画幅约 25px），环心那圈空白透出怪的脸。
// 环**画在怪身上而不是接触面上**：接触面（怪的近侧面）在屏幕上的投影正好落在血条数字条中间，
// 任何画在那里的标记都会盖住数字，而「缩径」和「上移」都救不了 —— 环带只要穿过那条横条就必然遮住它，
// 与半径无关。往里挪半个身位（怪的中心比接触面远 0.54m）就整个让开了。
// 球真正停下的位置由虚线末端标出，它落在这圈里。
const RING_R = 0.22, RING_LIFT = 0;
// **三种终止态**（R3）：critic 说「打在敌人身上 / 打在墙 / 打空」三种终止在画面上长得一样，玩家
// 分不出这一发有没有用。原来只有「锁到怪(暖金) / 其余(冷灰)」两态，墙和空地共用一个颜色。
//   0 暖金 = 锁到怪（会打中）；1 冷灰 = 被墙挡（打在侧墙/后墙上）；2 更暗的青灰 = 打空（路径跑完什么都没碰到）
// 渲染层只在建对象时读一次 material.color（world.js contentFor），所以换色只能预建、按结果切 visible。
// **R4：三套全部改成不透明**（原来 0.92 / 0.85）。critic 量我方末端标记是「半透明空心环、卷帘门的
// 斜向警示条纹透得过来」，落点的「确定感」比参考品的不透明实心白盘弱一档。环本身很薄（管径 ~3px），
// 半透明时几乎读不出来 —— 先把环做成实的，再补一个实心核（见 RING_CORE_R）。
const RING_VARIANTS = [
  { tube: 0.028, mat: { color: "#ffd34d", emissive: "#ffd34d", emissiveIntensity: 2.2, opacity: 1 } },   // 锁到怪
  { tube: 0.024, mat: { color: "#aab6bf", emissive: "#aab6bf", emissiveIntensity: 1.5, opacity: 1 } },   // 被墙挡
  { tube: 0.024, mat: { color: "#6d8b97", emissive: "#6d8b97", emissiveIntensity: 1.2, opacity: 1 } },   // 打空
];
// **R4：环心的实心核**（三态各一个，跟环同色）。
// 为什么不退回参考品那种「不透明实心大圆盘」：P1-r1 盲评里**空心环是我方的胜因** —— 空心让玩家透过环
// 看见「环套住的是谁的脸」，参考品的实心盘把脸整个盖掉了。所以这里只补**中心一小块**（外径 0.20m ≈ 12px）
// 让落点有一处「必须是实的、读得出」的实心高光，环的**外圈仍然是空的**、套头照旧透得出怪。
const RING_CORE_R = 0.1;
// **R4：落点前的实心引导段**。critic 量参考品「y≈284 以上（离落点约 150px 内）线芯变成连续实心白带」，
// 并把它算进「一眼可信」的三条理由 —— 「越靠近落点越确定」被编码进了线本身。
// 2208 画幅 1m ≈ 60.7px -> 2.6m ≈ 158px。
const LEAD_M = 2.6, N_LEAD = 8;
// **R4：擦身而过**的判据 —— 弹道折线到每只怪（按碰撞半宽 + 球半径外扩）的**最小间隙**。
// critic 的第四靶子：线从最前那只僵尸右侧 5px 擦过，全程零反馈，玩家分不出「差 5px」和「差 200px」。
// 2208 画幅 0.6m ≈ 36px；「5px 擦过」≈ 0.08m、「200px 擦过」≈ 3.3m，一内一外，判据不敏感。
// 反馈画在**线上**（把最近点那一段虚线换成冷青色），不是画在怪身上 ——
// 踩过的坑：R4 第一版画了一对括号摆在怪旁边，结果**整对被怪的身子挡住**（渲染层 visible=true，
// 屏幕上什么都看不见，docs/shots/p1-r4/crop-graze-zoom.png）。画在线上永远不会被怪挡住，
// 而且玩家的眼睛本来就在这条线上。GRAZE_HALF 0.9m -> 1.8m 长的冷青段，2208 画幅约 110px。
const GRAZE_M = 0.6, GRAZE_HALF = 0.9, N_GRAZE = 8;
// R.dots 的下标（R4 重排：一律顺延/追加，不复用旧下标，免得和既有分支串台）：
//   [0..43] 虚线  [44] 环的暗色描边  [45][46][47] 三态环  [48][49][50] 三态环的实心核
//   [51..54] 四角括号（命中）  [55..62] 实心引导段  [63..70] 擦身 tint 段
//   [71] 拖动细绳  [72] 拖动起点小环
const I_RING_SH = N_DASH, I_WARM = N_DASH + 1, I_COOL = N_DASH + 2, I_VOID = N_DASH + 3;
const I_CORE = N_DASH + 4, I_BRACKET = N_DASH + 7, I_LEAD = N_DASH + 11;
const I_GRAZE = I_LEAD + N_LEAD, I_CORD = I_GRAZE + N_GRAZE, I_KNOB = I_CORD + 1;
// 四角括号：离环心 LOCK_R。0.42m 时括号中心在环心上方 16px、下缘 13px，仍在血条数字（环心上方 32px）之下。
const LOCK_R = 0.42;
// **R4：拖动起点的冷色**。原来拖动小环是「淡金晕环 + 暖金自发光」，而本 UI 里**金色 = 金币**
// （敌人血牌上的金币图标就是金的）—— critic 直接把中段那枚金环白点读成了「掉落物」。
// 换成冷青白（#4fc9ff 系），与三态语汇（暖金=会打中 / 冷灰=被墙挡 / 暗青=打空）都不撞：
// 它是**操作手柄**，既不是结果，也不是奖励。
const CORD_COL = "#bfeaff", CORD_EM = "#4fc9ff";
function muzzle(R) { // where the barrel tip reads on screen, dropped along the camera's line to the ball plane: the ball leaves exactly from the tip
  // 锚点是**画出来的**枪管尖（MUZZLE_TIP），不是卡片的数学顶边（见 GUN_ART_TOP 的注释）。
  const t = gunTip(R, R.aimA ?? R.gunA ?? 0); if (R.asp) { const sc = project(t, R.asp), g = unproject(sc.u, sc.v, R.asp); t.x = g.x; t.y = B.ballY; t.z = g.z; } // the real camera ray through the tip, not a 70° guess
  return { x: Math.max(B.left + R_BALL + 0.02, Math.min(B.right - R_BALL - 0.02, t.x)), z: R.asp ? t.z : t.z + (t.y - B.ballY) / TAN_CAM }; // at the board's edge the swung barrel can reach past the wall: the ball still leaves inside it
}
function handsW(R) { const lr = HERO_LEAN * Math.PI / 180; return { x: R.heroX + HANDS_X, y: HANDS_Y * Math.cos(lr), z: HERO_Z - HANDS_Y * Math.sin(lr) }; } // his hands, the gun's pivot, in the world
function scrAng(a, b, asp) { const P = project(a, asp), Q = project(b, asp); return Math.atan2((Q.u - P.u) * asp, P.v - Q.v); } // on-screen angle from a to b, clockwise from straight up
// the card roll that lays the drawn barrel along the shot line AS THE CAMERA SEES IT: solved through the real projection,
// so a tall phone and a wide screen both line up (the old sin 70° guess was off up to 12° on the leaned card)
function gunAngle(R, d) {
  if (!R?.asp) return Math.atan2(d.x, -d.z * Math.sin(70 * Math.PI / 180));
  const pv = pivot(R), want = scrAng({ x: pv.x, y: B.ballY, z: pv.z }, { x: pv.x + d.x * 3, y: B.ballY, z: pv.z + d.z * 3 }, R.asp), h = handsW(R);
  let lo = -1.65, hi = 1.65;
  for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (scrAng(h, gunTip(R, m), R.asp) < want) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// **唯一的角度源**（R3 的第 2 条靶子）：枪卡的 roll 和虚线的起点都由这一个 a 求出来，缓存在 R.aimA。
// 原来 showAim 一次要解三遍同一个 a（turnGun / launchFrom / aimSolve 各一遍 22 步二分 × 2 次 project），
// 三遍之间 heroX、缓动中的 R.aimS 都可能已经变了 —— 数学上不可能不同轴，但**实际上会**。
// 现在：一帧解一次，枪怎么摆、线就从哪起，两者是同一个数。
function aimAngle(R, d) {
  // 缓存键带上 heroX 与 asp：这两个变了，同一个方向的 a 也会变（枪卡跟着英雄走、投影跟着画幅走），
  // 只按方向判等会把上一帧的 a 用到新的一帧上 —— 那正是「线和枪数学上同源、屏幕上却差十几像素」的来源。
  if (R.aimD && R.aimD.x === d.x && R.aimD.z === d.z && R.aimHx === R.heroX && R.aimAsp === R.asp) return R.aimA;
  R.aimA = gunAngle(R, d); R.aimD = { x: d.x, z: d.z }; R.aimHx = R.heroX; R.aimAsp = R.asp; return R.aimA;
}
// the gun swings about his hands, and a 2.3 m barrel's tip sweeps more than a metre sideways: aimed from the tip, a monster
// right in front of him had no line that agreed with the gun (the tip jumped past it). So the shot line runs from the hands
// (the gun's pivot, dropped to the ball plane) through the finger's point: the barrel always lies on it, and the ball leaves
// where the tip meets that line, never past the monster it was aimed at
function pivot(R) {
  const t = handsW(R);
  if (R.asp) { const sc = project(t, R.asp), g = unproject(sc.u, sc.v, R.asp); return { x: g.x, z: g.z }; }
  return { x: t.x, z: t.z + (t.y - B.ballY) / TAN_CAM };
}
function launchFrom(R, d, reach = 99) { // where the ball leaves: the painted muzzle, unless the aimed point is nearer than that
  const pv = pivot(R), m = muzzle(R);
  // 球从**画出来的枪口**出膛。原来是把枪口沿瞄准方向投影回直线上取点：枪口在屏幕上是落在
  // 「双手→瞄点」那条线上的，但它在球面高度上的落点并不在**世界**那条直线上（卡面后仰 40°、
  // 相机俯视 70°），两者差一个横向量 —— 实测瞄准偏 12° 时线尾横向偏 14px、偏 17° 时偏 22px，
  // 也就是「线不是从枪管里出来的，是从枪管旁边出来的」。够远时直接用枪口本身，误差归零。
  // 只有「瞄点比枪口还近」（怪已经走到贴脸、瞄点落在枪口与双手之间）时才退回投影点 ——
  // 那时线从枪口下方起是**物理上正确的**：这一发本来就只飞那么短。
  const along = (m.x - pv.x) * d.x + (m.z - pv.z) * d.z;
  const t = Math.max(0, Math.min(along, reach - 0.45));
  if (t >= along - 1e-9) return { x: m.x, z: m.z };
  return { x: Math.max(B.left + R_BALL + 0.02, Math.min(B.right - R_BALL - 0.02, pv.x + d.x * t)), z: pv.z + d.z * t };
}
function aimSolve(R, p) {
  const pv = pivot(R), dir = aimDir(R, p, pv); if (!dir) return null;
  const reach = Math.hypot(p.x - pv.x, p.z - pv.z);
  // 先把唯一那个 a 解出来（缓存进 R.aimA），再由它求枪口 —— 否则 launchFrom 读到的还是上一帧的 a
  const ang = aimAngle(R, dir);
  return { dir, reach, ang, from: launchFrom(R, dir, reach) };
}
function aimDir(R, p, from) {
  const m = from ?? muzzle(R); let dx = p.x - m.x, dz = p.z - m.z;
  let l = Math.hypot(dx, dz);
  if (l < 0.5 || dz > 0.6) return null; // on the hero or pointing back down: no shot; a sideways drag clamps to the shallowest shot below
 dx /= l; dz /= l;
  const minZ = Math.sin(9 * Math.PI / 180); // at least 9 degrees above horizontal
  if (-dz < minZ) { dz = -minZ; dx = Math.sign(dx) * Math.cos(9 * Math.PI / 180); }
  return { x: dx, z: dz };
}
// what the finger points at, as the ball can reach it: the pointer ray walked from a monster's top down to the floor;
// when it passes through a monster, the ball (flying low, 0.35 m) meets that monster on its near face, so the aim point
// is where the pointer ray crosses that face's contact line: same screen column as the click, and the preview ring,
// the spark and the damage all land there. A ray that meets no monster lands on the ball plane.
function pickAim(R, a) {
  // 指针射线是一条直线，与 y 平面求交的结果对 y 是仿射的：只解投影两次，中间按比例插值，
  // 省掉原来每指针事件 41 次 unproject（每次都要重算相机基）。步长与原来一致（0.8 -> 0，0.02）。
  const q0 = unproject(a.u, a.v, a.a, 0), q8 = unproject(a.u, a.v, a.a, 0.8);
  const ix = (q8.x - q0.x) / 0.8, iz = (q8.z - q0.z) / 0.8;
  for (let y = 0.8; y >= -1e-9; y -= 0.02) {
    const qx = q0.x + ix * y, qz = q0.z + iz * y;
    for (const b of R.blocks) {
      if (b.dead) continue;
      // 用碰撞半宽（boss 是 T.bossHalf=0.92 两格宽），不是写死的 B.half：否则 boss 左右各 0.44m
      // 认不出来，射线穿过去把瞄点落在 boss 背后，指着 boss 打却从边上擦过去
      const hs = b.hs ?? B.half;
      if (Math.abs(qx - b.x) > hs + 0.06 || Math.abs(qz - b.z) > hs + 0.06) continue;
      const zf = b.z + hs + R_BALL * 0.6, t = (zf - q0.z) / ((q8.z - q0.z) || 1e-6);
      const x = Math.max(b.x - hs, Math.min(b.x + hs, q0.x + t * (q8.x - q0.x)));
      return { x, y: B.ballY, z: zf };
    }
  }
  return { x: q0.x + ix * B.ballY, y: B.ballY, z: q0.z + iz * B.ballY };
}
// march a ray through walls and monsters, exactly as stepBalls flies it: wall rattles keep going, the first monster or
// back-wall contact is the target, then one short reflected leg after it (walls near the gun no longer cut the line short)
const STEP = 0.05; // metres per physics step, shared by the preview and the flight
function tracePath(R, dir, maxLen = 19, from) {
  const pts = []; let p = { ...(from ?? launchFrom(R, dir, R.aimReach)) }, v = { ...dir }, len = 0, step = STEP, target = false, after = 0, kind = null, mon = null;
  const minVz = Math.sin(7 * Math.PI / 180);
  pts.push({ ...p });
  while (len < maxLen) {
    p.x += v.x * step; p.z += v.z * step; len += step;
    let hit = null;
    if (p.x < B.left + R_BALL) { p.x = B.left + R_BALL; v.x = Math.abs(v.x); hit = "wall"; kind = "side"; }
    if (p.x > B.right - R_BALL) { p.x = B.right - R_BALL; v.x = -Math.abs(v.x); hit = "wall"; kind = "side"; }
    if (p.z < B.top + R_BALL) { p.z = B.top + R_BALL; v.z = Math.abs(v.z); hit = "hit"; kind = "wall"; }
    for (const b of R.blocks) { if (b.dead) continue; const n = collide(p, b); if (n && v.x * n.x + v.z * n.z < 0) { const d = v.x * n.x + v.z * n.z; v.x -= 2 * d * n.x; v.z -= 2 * d * n.z; p.x = n.cx + n.x * (R_BALL + 0.001); p.z = n.cz + n.z * (R_BALL + 0.001); hit = "hit"; kind = b.boss ? "boss" : "mon"; mon = { x: b.x, z: b.z }; break; } }
    if (Math.abs(v.z) < minVz) { v.z = (v.z >= 0 ? 1 : -1) * minVz; v.x = (Math.sign(v.x) || 1) * Math.sqrt(1 - minVz * minVz); }
    if (hit) { pts.push({ ...p, bounce: true, target: hit === "hit" && !target, kind, mon }); if (target) break; if (hit === "hit") { target = true; maxLen = len + 2.2; } }
    if (v.z > 0 && p.z > B.returnZ) break; // a path heading home ends at the line
  }
  pts.push({ ...p });
  return pts;
}
// 圈画在弹道的哪一点上：第一个「停下来的」接触（怪 / 后墙），没有就退到第一个任意反弹，
// 再没有就是路径末端。showAim 画圈和 fire() 的 dev 遥测必须用同一个函数，
// 否则量到的「预览终点」和玩家看到的圈对不上号（这正是 R1 之前 pred/real 下标对不上的原因）。
function aimEnd(pts) { return pts.find((p) => p.target) ?? pts.find((p) => p.bounce) ?? pts[pts.length - 1]; }
// R4 · 靶子4：弹道折线到每只怪的**最小间隙**（世界米，怪的盒子按碰撞半宽 + 球半径外扩）。
// 「打中/没打中」tracePath 已经答了，但玩家答不了另一个问题：「这一发差多少？」
// critic 的原话：线从最前那只僵尸右侧约 5px 擦过，线的颜色、宽度、末端标记全程零变化，
// 「玩家无法区分『差 5px 擦过』和『差 200px 擦过』」。所以这里量的不是布尔量而是**距离**。
// 成本：pts 最多 ~385 个采样点 × 板上 ~12 只怪 = ~4600 次点到盒距离，纯算术，瞄准态每帧跑得起。
function grazeProbe(R, pts) {
  let best = null;
  for (const b of R.blocks) {
    if (b.dead) continue;
    const hs = (b.hs ?? B.half) + R_BALL;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      // 点到 AABB 的距离：两个方向各夹一次，落在盒内就是 0
      const dx = Math.max(b.x - hs - p.x, 0, p.x - (b.x + hs));
      const dz = Math.max(b.z - hs - p.z, 0, p.z - (b.z + hs));
      const d = Math.hypot(dx, dz);
      if (!best || d < best.d) best = { b, d, i, x: p.x, z: p.z };
    }
  }
  return best;
}
function showAim(ctx, R) {
  const S = ctx.self.state;
  if (!R.aim || S.phase !== "aim") { R.aimS = null; for (const id of R.dots) { const d = obj(ctx, id); if (d && d.visible) d.visible = false; } return; }
  // the drawn aim eases toward the finger (~40 ms), so the 30 ms pointer steps glide instead of ticking
  const k = R.aimS ? Math.min(1, (R.t - (R.aimT ?? R.t)) / 0.04 + 0.35) : 1;
  R.aimS = R.aimS ? { x: R.aimS.x + (R.aim.x - R.aimS.x) * k, z: R.aimS.z + (R.aim.z - R.aimS.z) * k } : { ...R.aim };
  { const l = Math.hypot(R.aimS.x, R.aimS.z) || 1; R.aimS.x /= l; R.aimS.z /= l; } R.aimT = R.t;
  turnGun(ctx, R, R.aimS);
  const pts = tracePath(R, R.aimS); R.aimShown = { x: +R.aimS.x.toFixed(3), z: +R.aimS.z.toFixed(3), mx: +pts[0].x.toFixed(2), mz: +pts[0].z.toFixed(2) };
  // lay dots along the polyline, marching forward over time
  const spacing = DASH_GAP, off = (R.t * 1.6) % spacing;
  // 第一格的**尾端**钉在枪口锚点上，而不是它的中心。原来钉中心，于是有半格（0.175m ≈ 10px）伸到
  // 枪口后面、被枪卡整个盖住，露出来的白只剩一条被卡顶斜切过的边 —— 枪管偏 16° 时那条边的最低点
  // 横向偏出枪口 5px，看起来就是「线从枪口旁边出来」。整串虚线顺线平移半格，节奏一点不变。
  let seg = 0, acc = -off, di = 0; const total = [];
  for (let i = 1; i < pts.length; i++) total.push(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  let dist = spacing - off + DASH_HALF;
  let walked = 0;
  const placed = []; // R4：实心引导段要按「弧长位置」挑格子，所以每格记下自己的弧长
  for (let i = 1; i < pts.length && di < N_DASH; i++) {
    const L = total[i - 1];
    while (dist <= walked + L && di < N_DASH) {
      const at = di === 0 ? DASH_HALF : dist;
      const f = (at - walked) / L, x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, z = pts[i - 1].z + (pts[i].z - pts[i - 1].z) * f;
      const yaw = Math.atan2(-(pts[i].x - pts[i - 1].x), -(pts[i].z - pts[i - 1].z)) * 180 / Math.PI;
      const d = obj(ctx, R.dots[di]);
      if (d) { d.feetPosition = { x, y: B.ballY, z }; d.rotation = { yaw }; if (!d.visible) d.visible = true; }
      placed.push({ di, x, z, yaw, s: at });
      di++; dist += spacing;
    }
    walked += L;
  }
  for (; di < N_DASH; di++) { const d = obj(ctx, R.dots[di]); if (d && d.visible) d.visible = false; }
  const endP = aimEnd(pts);
  // R4 · 靶子2 + 靶子4：一次分配，两种「换皮」。原来那两段各走一遍、各自把虚线藏掉，
  // 两段重叠时会把同一格虚线藏两次还多画一节出来。现在先按优先级把每格定成一种皮，再统一画。
  //   kind 0 = 原虚线；1 = 落点前 LEAD_M 内的**实心引导段**（同色同宽，只是不断开）；
  //   kind 2 = 离某只怪最近处 ±GRAZE_HALF 的**冷青 tint 段**（靶子4 的「擦身而过」）。
  // 两条判据都用**弧长**：sEnd 是落点在折线上的位置（只有 s <= sEnd 才算「接近落点」，
  // 否则反弹腿上的格子也会被算成临近落点）；sGraze 是最近点自己的弧长位置。
  const endIdx = pts.indexOf(endP);
  let sEnd = 0; for (let i = 1; i <= endIdx; i++) sEnd += total[i - 1];
  // 命中那只怪本身不算「擦过」（否则命中时会在自己身上再标一段），所以按 (x,z) 排除 endP.mon。
  const near = grazeProbe(R, pts);
  const graze = !!(near && near.d < GRAZE_M && !(endP.mon && near.b.x === endP.mon.x && near.b.z === endP.mon.z));
  let sGraze = null;
  if (graze) { sGraze = 0; for (let i = 1; i <= near.i; i++) sGraze += total[i - 1]; }
  R.aimGraze = graze ? { d: +near.d.toFixed(3), s: +sGraze.toFixed(2), x: +near.x.toFixed(2), z: +near.z.toFixed(2) } : null;
  const kind = new Uint8Array(N_DASH);
  let li = 0, gi = 0;
  for (const p of placed) {
    if (p.s <= sEnd + 1e-6 && sEnd - p.s <= LEAD_M && li < N_LEAD) { kind[p.di] = 1; li++; continue; }
    if (sGraze != null && Math.abs(p.s - sGraze) <= GRAZE_HALF && gi < N_GRAZE) { kind[p.di] = 2; gi++; }
  }
  for (let k = li; k < N_LEAD; k++) { const s = obj(ctx, R.dots[I_LEAD + k]); if (s && s.visible) s.visible = false; }
  for (let k = gi; k < N_GRAZE; k++) { const s = obj(ctx, R.dots[I_GRAZE + k]); if (s && s.visible) s.visible = false; }
  let lj = 0, gj = 0;
  for (const p of placed) {
    if (!kind[p.di]) continue;
    const id = kind[p.di] === 1 ? I_LEAD + lj++ : I_GRAZE + gj++;
    const s = obj(ctx, R.dots[id]); if (!s) break;
    s.feetPosition = { x: p.x, y: B.ballY, z: p.z }; s.rotation = { yaw: p.yaw }; if (!s.visible) s.visible = true;
    const d = obj(ctx, R.dots[p.di]); if (d && d.visible) d.visible = false; // 让位给换皮段
  }
  // 三种终止态（见 RING_VARIANTS）：锁到怪（暖金 + 四角括号）/ 被墙挡（冷灰）/ 打空（暗青，最细最暗）。
  // 原来只有两态，「打在墙上」和「什么都没打到」是同一个颜色 —— critic 说的「三种终止长得一样」。
  // 环心挪到怪的中心（endP.mon）：接触面那个点在屏幕上被血条数字盖着，画什么都会遮挡（见 RING_R 注释）。
  const lock = endP.kind === "mon" || endP.kind === "boss";
  const hitWall = !lock && !!endP.bounce; // 撞到了东西（侧墙/后墙），这一发有明确落点但打不中
  const ring = obj(ctx, R.dots[lock ? I_WARM : (hitWall ? I_COOL : I_VOID)]);
  for (const i of [I_WARM, I_COOL, I_VOID]) { const o = obj(ctx, R.dots[i]); if (o && o !== ring && o.visible) o.visible = false; }
  const cx = endP.mon ? endP.mon.x : endP.x, cz = (endP.mon ? endP.mon.z : endP.z) + RING_LIFT, pulse = 1 + 0.1 * Math.sin(R.t * 9);
  if (ring) { ring.feetPosition = { x: cx, y: B.ballY, z: cz }; ring.scale = pulse; if (!ring.visible) ring.visible = true; }
  // R4 · 靶子2：环心的实心核，跟环同色同态。空心环保留（那是 P1-r1 的胜因），只把中心补实。
  const core = obj(ctx, R.dots[I_CORE + (lock ? 0 : hitWall ? 1 : 2)]);
  for (let k = 0; k < 3; k++) { const o = obj(ctx, R.dots[I_CORE + k]); if (o && o !== core && o.visible) o.visible = false; }
  if (core) { core.feetPosition = { x: cx, y: B.ballY, z: cz }; if (!core.visible) core.visible = true; }
  const rs = obj(ctx, R.dots[I_RING_SH]); if (rs) { rs.feetPosition = { x: cx, y: B.ballY - 0.05, z: cz + 0.03 }; rs.scale = pulse; if (!rs.visible) rs.visible = true; }
  for (let i = 0; i < 4; i++) {
    const b = obj(ctx, R.dots[I_BRACKET + i]);
    if (!b) continue;
    if (!lock) { if (b.visible) b.visible = false; continue; }
    const th = (45 + 90 * i) * Math.PI / 180, x = cx + Math.cos(th) * LOCK_R, z = cz + Math.sin(th) * LOCK_R;
    b.feetPosition = { x, y: B.ballY, z };
    b.rotation = { yaw: Math.atan2(Math.sin(th), -Math.cos(th)) * 180 / Math.PI };  // 括号沿切向摆
    b.scale = pulse; if (!b.visible) b.visible = true;
  }
  // 拖动起点：手指按下的位置一个小环，一根细绳拉到当前手指 —— 「我拉了多远」和「会打中哪」同时可见
  const cord = obj(ctx, R.dots[I_CORD]), knob = obj(ctx, R.dots[I_KNOB]);
  const from = R.dragFrom, to = R.dragTo;
  if (!from || !to || !R.asp) { if (cord?.visible) cord.visible = false; if (knob?.visible) knob.visible = false; }
  else {
    const a0 = unproject(from.u, from.v, R.asp, B.ballY), a1 = unproject(to.u, to.v, R.asp, B.ballY);
    const dx = a1.x - a0.x, dz = a1.z - a0.z, len = Math.hypot(dx, dz);
    if (knob) { knob.feetPosition = { x: a0.x, y: B.ballY, z: a0.z }; knob.scale = 1 + 0.12 * Math.sin(R.t * 7); if (!knob.visible) knob.visible = true; }
    if (cord) {
      if (len < 0.12) { if (cord.visible) cord.visible = false; }
      else {
        cord.feetPosition = { x: (a0.x + a1.x) / 2, y: B.ballY, z: (a0.z + a1.z) / 2 };
        cord.rotation = { yaw: Math.atan2(-dx, -dz) * 180 / Math.PI }; cord.scale = { x: 1, y: 1, z: len / 0.3 };
        if (!cord.visible) cord.visible = true;
      }
    }
  }
}

function turnGun(ctx, R, d, exact) { // the barrel swings to the aim: screen angle from straight up the board, clockwise positive
  // 死区挪到求解之前：gunAngle 每帧一次 22 步二分、每步两次 project（每次重算相机基），
  // 0.23° 以内的枪口抖动不值得付这个钱。判据用方向差而不是解出来的 a——
  // a 对方位角的斜率在 0.6~1.0 之间（见 docs/logs/P1-r1.md 的扫表），0.0035 的方向差
  // 换算成 a 一定小于原来 0.004 rad 的死区，所以只会比原来更跟手，不会更顿。
  // 死区命中时**不动 R.aimA**：枪没摆，预览的起点就不该动 —— 线和枪因此永远是同一个 a。
  if (!exact && R.gunD && Math.hypot(R.gunD.x - d.x, R.gunD.z - d.z) < 0.0035) return;
  const a = aimAngle(R, d);
  R.gunD = { x: d.x, z: d.z };
  if (a === R.gunA) return;
  R.gunA = a; const g = obj(ctx, R.gun); if (g) { g.feetPosition = gunLocal(a); g.rotation = { roll: -a * 180 / Math.PI }; }
}
// ---------- physics ----------
function collide(p, b) {
  const hs = b.hs ?? B.half; // a boss is two cells wide and deep: the preview and the flight both read this
  const cx = Math.max(b.x - hs, Math.min(p.x, b.x + hs)), cz = Math.max(b.z - hs, Math.min(p.z, b.z + hs));
  const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
  if (d2 >= R_BALL * R_BALL) return null;
  if (d2 > 1e-8) { const d = Math.sqrt(d2); return { x: dx / d, z: dz / d, cx, cz }; }
  // centre inside the box: push out along the shallowest axis
  const px = hs - Math.abs(p.x - b.x), pz = hs - Math.abs(p.z - b.z);
  return px < pz ? { x: Math.sign(p.x - b.x) || 1, z: 0, cx: b.x + Math.sign(p.x - b.x) * hs, cz: p.z } : { x: 0, z: Math.sign(p.z - b.z) || 1, cx: p.x, cz: b.z + Math.sign(p.z - b.z) * hs };
}
// special rounds: each owned type rolls in turn, the first that lands colours the ball
const BALL_LOOK = { pierce: ["#ff6a4d", "oklch(0.68 0.24 30)"], freeze: ["#bff0ff", "oklch(0.85 0.12 220)"], blast: ["#ffb347", "oklch(0.78 0.18 60)"], chain: ["#fff27a", "oklch(0.92 0.17 100)"], poison: ["#a8ff5a", "oklch(0.8 0.22 135)"] };
const lv = (S, k) => S.skills?.[k] ?? 0;
function ballKind(ctx, S) {
  // one roll across every owned kind: each gets its card's stated chance (the old in-order rolls starved whichever came later); past 100% combined they share it pro rata
  const ks = [], cs = [];
  for (const k of ["pierce", "freeze", "blast", "chain", "poison"]) { const l = lv(S, k); if (l) { ks.push(k); cs.push(T[k + "Chance"] + T[k + "ChanceStep"] * (l - 1)); } }
  const sum = cs.reduce((a, c) => a + c, 0); if (!sum) return null;
  let r = ctx.random() * Math.max(1, sum);
  for (let i = 0; i < ks.length; i++) { if ((r -= cs[i]) < 0) return ks[i]; }
  return null;
}
function launch(ctx, R) {
  const S = ctx.self.state, m = R.fireFrom ?? muzzle(R);
  const yaw = Math.atan2(-R.fireDir.x, -R.fireDir.z) * 180 / Math.PI;
  const kind = ballKind(ctx, S), pierce = kind === "pierce", look = BALL_LOOK[kind];
  const streak = { feetPosition: { x: 0, y: 0, z: 0.65 }, pivot: "center", rotation: { pitch: 90 }, castShadow: false, primitive: { kind: "cone", radius: R_BALL * 0.95, height: 1.3, radialSegments: 12 }, material: { color: pierce ? "#ff5a3c" : "#ffffff", emissive: pierce ? "#ff3a1c" : "#ffffff", emissiveIntensity: 2.2, opacity: 0.95, transparent: true, depthWrite: false } };
  const id = pierce
    // 穿甲弹: a red steel spike, point first, so the player knows which balls will punch through the moment they leave the barrel
    ? ctx.spawn({ audience: "local", tags: ["bs"], feetPosition: { x: m.x, y: B.ballY, z: m.z }, rotation: { yaw }, pivot: "center", interpolation: null, castShadow: false, primitive: { kind: "sphere", radius: R_BALL * 0.5, widthSegments: 8, heightSegments: 6 }, material: { color: look[0], emissive: look[1], emissiveIntensity: 3 }, fx: { script: TRAIL },
        children: [
          { feetPosition: { x: 0, y: 0, z: 0 }, pivot: "center", rotation: { pitch: 90 }, castShadow: false, primitive: { kind: "capsule", radius: R_BALL * 0.8, halfHeight: 0.2, radialSegments: 10 }, material: { color: look[0], emissive: look[1], emissiveIntensity: 3 } },
          { feetPosition: { x: 0, y: 0, z: -0.42 }, pivot: "center", rotation: { pitch: -90 }, castShadow: false, primitive: { kind: "cone", radius: R_BALL * 0.8, height: 0.34, radialSegments: 10 }, material: { color: "#fff0e0", emissive: "#ffb08a", emissiveIntensity: 3 } },
          streak] })
    : ctx.spawn({ audience: "local", tags: ["bs"], feetPosition: { x: m.x, y: B.ballY, z: m.z }, rotation: { yaw }, pivot: "center", interpolation: null, castShadow: false, primitive: { kind: "sphere", radius: look ? R_BALL * 1.2 : R_BALL, widthSegments: 12, heightSegments: 8 }, material: look ? { color: look[0], emissive: look[1], emissiveIntensity: 3 } : { color: "#fffbe8", emissive: "oklch(0.97 0.06 100)", emissiveIntensity: 2.6 }, fx: { script: TRAIL }, children: [streak] });
  R.balls.push({ id, x: m.x, z: m.z, vx: R.fireDir.x * T.ballSpeed, vz: R.fireDir.z * T.ballSpeed, state: "fly", inside: new Set(), pierce, kind, first: R.fired === 0, pvx: R.fireDir.x, pvz: R.fireDir.z });
  if (R.fired === 0 && R.stat) R.stat.real = [{ x: +m.x.toFixed(2), z: +m.z.toFixed(2) }];
  R.fired++; S.ballsLeft = R.n - R.fired;
  sound(ctx, "ball-launch-pop", { x: m.x, y: 0.5, z: m.z }, rnd(ctx, 0.95, 1.1), 0.55);
  // every shot: a flash at the painted barrel tip, and the gunner kicks back a hand's width and settles
  out(ctx, "fx", { position: gunTip(R), script: MUZZLE_FLASH, params: { dx: R.fireDir.x, dz: R.fireDir.z } });
  const hh = obj(ctx, R.hero); if (hh) animate(ctx, hh, { "feetPosition.z": [HERO_Z + 0.14, HERO_Z], "feetPosition.x": [R.heroX - R.fireDir.x * 0.08, R.heroX] }, { duration: 0.09, easing: "easeOutQuad" });
  if (R.fired === 1) out(ctx, "squash", { target: R.hero, axis: "z", intensity: 0.15, duration: 0.1 });
}
function stepBalls(ctx, R, dt) {
  const S = ctx.self.state, pl = S.skills?.pierce ?? 0, pass = T.pierceThrough + T.pierceThroughStep * Math.max(0, pl - 1), minVz = T.ballSpeed * Math.sin(7 * Math.PI / 180);
  for (const ball of R.balls) {
    if (ball.state === "fly") {
      // fixed 5 cm steps, the leftover carried to the next frame: the ball samples the exact points tracePath samples, so the preview IS the flight
      ball.carry = (ball.carry ?? 0) + T.ballSpeed * dt; const h = STEP / T.ballSpeed;
      for (; ball.carry >= STEP && ball.state === "fly"; ball.carry -= STEP) {
        ball.x += ball.vx * h; ball.z += ball.vz * h;
        if (ball.x < B.left + R_BALL) { ball.x = B.left + R_BALL; ball.vx = Math.abs(ball.vx); wallHit(ctx, R, ball, { x: 1, y: 0, z: 0 }); st(R, "wall"); }
        if (ball.x > B.right - R_BALL) { ball.x = B.right - R_BALL; ball.vx = -Math.abs(ball.vx); wallHit(ctx, R, ball, { x: -1, y: 0, z: 0 }); st(R, "wall"); }
        if (ball.z < B.top + R_BALL) { ball.z = B.top + R_BALL; ball.vz = Math.abs(ball.vz); wallHit(ctx, R, ball, { x: 0, y: 0, z: 1 }); st(R, "top"); ball.rally = (ball.rally ?? 0) + 1; if (ball.rally % (T.rallyEvery ?? 10) === 0) rallyPop(ctx, R, ball); }
        for (const b of R.blocks) {
          if (b.dead) continue;
          const n = collide(ball, b);
          if (!n) { ball.inside.delete(b.id); continue; }
          if (ball.inside.has(b.id)) continue; // already punching through this one
          if (ball.pierce && ctx.random() < pass) { // each monster it meets is its own roll: one, two, or a whole column
            ball.inside.add(b.id); onHit(ctx, R, b, ball, n); ball.pierced = (ball.pierced ?? 0) + 1; st(R, "pierce");
            if (ball.pierced >= 2) popNumber(ctx, R, { x: b.x, y: 1.5, z: b.z }, tr("pop.pierce", { n: ball.pierced }), "crit");
            out(ctx, "fx", { position: { x: n.cx, y: B.ballY, z: n.cz }, script: PIERCE_FX });
            if (R.t - (R.lastPierceSfx ?? -1) > 0.05) { R.lastPierceSfx = R.t; sound(ctx, "armor-pierce-zing", { x: n.cx, y: B.ballY, z: n.cz }, rnd(ctx, 0.95, 1.15), 0.5); }
          } else if (ball.pierce && ball.inside.size) { // still inside the monster it just pierced: no room to bounce, so it strikes and comes home
            onHit(ctx, R, b, ball, n); recall(ctx, R, ball, n); st(R, "recall"); break;
          } else if (ball.vx * n.x + ball.vz * n.z < 0) {
            const d = ball.vx * n.x + ball.vz * n.z; ball.vx -= 2 * d * n.x; ball.vz -= 2 * d * n.z;
            ball.x = n.cx + n.x * (R_BALL + 0.001); ball.z = n.cz + n.z * (R_BALL + 0.001);
            onHit(ctx, R, b, ball, n); st(R, "bounce"); break; // one reflection per substep: a corner between two monsters no longer double-flips
          }
        }
        if (ball.first && R.stat?.real && R.stat.real.length < 4 && (Math.sign(ball.vx) !== Math.sign(ball.pvx ?? ball.vx) || Math.sign(ball.vz) !== Math.sign(ball.pvz ?? ball.vz))) R.stat.real.push({ x: +ball.x.toFixed(2), z: +ball.z.toFixed(2) });
        ball.pvx = ball.vx; ball.pvz = ball.vz;
        if (ball.state !== "fly") break;
        if (Math.abs(ball.vz) < minVz) { ball.vz = (ball.vz >= 0 ? 1 : -1) * minVz; const sx = Math.sign(ball.vx) || 1; ball.vx = sx * Math.sqrt(T.ballSpeed * T.ballSpeed - minVz * minVz); }
        if (ball.vz > 0 && ball.z > B.returnZ) {
          ball.state = "roll"; ball.z = B.returnZ + 0.05;
          if (R.nextX === null) { R.nextX = Math.max(B.left + 0.4, Math.min(B.right - 0.4, ball.x)); sound(ctx, "ball-return-clack", { x: ball.x, y: 0.4, z: ball.z }, 1, 0.45); }
        }
      }
    } else if (ball.state === "back") { // recalled: flies straight home over the monsters, then rolls to the hero like the rest
      const gx = R.nextX ?? R.heroX, dx = gx - ball.x, dz = B.returnZ + 0.05 - ball.z, l = Math.hypot(dx, dz), st = T.ballSpeed * 1.3 * dt;
      if (l <= st) { ball.x = gx; ball.z = B.returnZ + 0.05; ball.state = "roll"; }
      else { ball.x += dx / l * st; ball.z += dz / l * st; }
    } else if (ball.state === "roll") {
      const gx = R.nextX ?? R.heroX, dx = gx - ball.x, stepX = 14 * dt;
      if (Math.abs(dx) <= stepX) { ball.state = "home"; R.home++; ctx.destroy(ball.id); continue; }
      ball.x += Math.sign(dx) * stepX; ball.z += (B.heroZ - 0.3 - ball.z) * Math.min(1, dt * 10);
    }
    if (ball.state !== "home") {
      const h = obj(ctx, ball.id);
      if (h) {
        h.feetPosition = { x: ball.x, y: B.ballY, z: ball.z };
        const yaw = ball.state === "back" ? Math.atan2(-((R.nextX ?? R.heroX) - ball.x), -(B.returnZ - ball.z)) * 180 / Math.PI : ball.state === "roll" ? (R.nextX ?? R.heroX) < ball.x ? 90 : -90 : Math.atan2(-ball.vx, -ball.vz) * 180 / Math.PI;
        if (Math.abs((ball.yaw ?? 999) - yaw) > 0.5) { ball.yaw = yaw; h.rotation = { yaw }; }
      }
    }
  }
  R.balls = R.balls.filter((b) => b.state !== "home");
}
// a ball rattling behind the pack: every rallyEvery contacts a gold 连弹×N climbs off it, the chime rising with the count
function rallyPop(ctx, R, ball) {
  const k = ball.rally / (T.rallyEvery ?? 10);
  popNumber(ctx, R, { x: Math.max(B.left + 1.2, Math.min(B.right - 1.2, ball.x)), y: 1.8, z: ball.z + 0.6 }, tr("pop.rally", { n: ball.rally }), "rally", null, Math.min(1.5, 1 + 0.1 * (k - 1)));
  sound(ctx, "combo-streak-chime", { x: ball.x, y: 1, z: ball.z }, Math.min(2, 1 + 0.12 * (k - 1)), 0.6);
  out(ctx, "flash", { target: ball.id, color: "#ffd23f", duration: 0.15 });
  if (k === 1) out(ctx, "screenShake", { intensity: 0.08, duration: 0.12 });
  st(R, "rallyPops");
}
function recall(ctx, R, ball, n) {
  ball.state = "back"; ball.inside.clear();
  out(ctx, "fx", { position: { x: n.cx, y: B.ballY, z: n.cz }, script: PIERCE_FX });
  const h = obj(ctx, ball.id); if (h) animate(ctx, h, { scale: [1, 0.6, 0.8] }, { duration: 0.2, easing: "easeOutQuad" });
}
function wallHit(ctx, R, ball, n) {
  const p = { x: ball.x - n.x * R_BALL, y: B.ballY, z: ball.z - n.z * R_BALL };
  if (R.t - (R.lastWallFx ?? -1) > 0.03) { R.lastWallFx = R.t; out(ctx, "fx", { position: p, script: WALL_TICK, params: { n } }); }
  if (R.t - (R.lastWallSfx ?? -1) > 0.06) { R.lastWallSfx = R.t; sound(ctx, "rubber-ball-tick-off-wall", p, rnd(ctx, 0.95, 1.2), 0.3); }
}
function onHit(ctx, R, b, ball, n) {
  const S = ctx.self.state;
  if (ball) { ball.rally = (ball.rally ?? 0) + 1; if (R.stat && ball.rally > (R.stat.maxRally ?? 0)) R.stat.maxRally = ball.rally; const every = T.rallyEvery ?? 10; if (ball.rally % every === 0) rallyPop(ctx, R, ball); }
  S.combo = (S.combo ?? 0) + 1; S.comboAt = ctx.now();
  if (S.combo > (S.bestCombo ?? 0)) S.bestCombo = S.combo;
  // P4-R7（lead 裁决）：3D 世界角标已删除，连击读数只剩 ui.js 的 DOM 版一处。
  // 之前这里是 comboBadge(ctx, R, S.combo) —— 与 DOM 版同屏两个读数、手机档直接叠在一起。
  if (!R.recordLive && S.combo > (R.recordFrom ?? 0) && S.combo >= T.comboRecordMin) { // the record falls mid-volley: say it now, pay it when the volley lands
    R.recordLive = true; popNumber(ctx, R, { x: R.heroX, y: 2.4, z: B.heroZ - 1.2 }, tr("pop.record"), "rally", null, 1.2);
    sound(ctx, "combo-record-fanfare", { x: R.heroX, y: 1, z: B.heroZ }, 1, 0.7);
  }
  const crit = ctx.random() < T.critChance + 0.12 * (S.skills?.crit ?? 0);
  const amt = dmgNow(ctx) * rnd(ctx, 0.92, 1.08) * (crit ? T.critMult : 1) * (1 + T.pierceRamp * (ball?.pierced ?? 0)); // 越穿越痛
  if ((S.skills?.burn ?? 0) > 0) { if (!b.burn) { const h = obj(ctx, b.id); if (h) h.fx = { script: BURN_IDLE }; } b.burn = S.skills.burn; }
  const cp = { x: n.cx, y: B.ballY, z: n.cz };
  out(ctx, "fx", { position: cp, script: crit ? SPARK_CRIT : SPARK, params: { n: { x: n.x, y: 0, z: n.z }, c: b.blue ? { x: 0.45, y: 0.65, z: 1 } : { x: 0.5, y: 0.92, z: 0.4 } } });
  // R3 靶子②：冲击核心下沉到**每一次**命中，位置用真实接触点（球心沿法线退一格），
  // 不再只给暴击/击杀发 —— 盲评「打点的几何形状是缺的，最缺、性价比最高的一项」。
  // intensity 分级：普通 0.26（1-2 帧纯白爆闪 + 细环）/ 暴击 0.62（白闪更大、双环全开）。
  out(ctx, "shockwave", { position: { x: cp.x, y: B.ballY, z: cp.z }, speed: 9, thickness: 0.5, intensity: crit ? 0.62 : 0.26 });
  if (R.t - R.lastHitSfx > 0.035) { R.lastHitSfx = R.t; sound(ctx, crit ? "crit-hit-smack" : "ball-hit-block-thwack", cp, Math.min(1.8, 0.9 + S.combo * 0.025), 0.6); }
  // 命中顿帧/震屏在 damage() 里按 普通/暴击 分级触发（这里不重复发）
  if (b.kind === "mystery") { damage(ctx, R, b, b.hp, { kind: "rocket" }); return; } // any touch bursts it
  if (b.kind === "heal") healHit(ctx, R, b);
  damage(ctx, R, b, amt, { crit });
  if (ball?.kind) special(ctx, R, b, ball, amt);
}
// 补血怪: each hit in one volley heals more than the last (1.2%, 1.8%, 2.4% ... of max HP, up to 6%), the number grows with it
function healHit(ctx, R, b) {
  const S = ctx.self.state;
  b.healN = b.healVolley === R.volley ? (b.healN ?? 0) + 1 : 1; b.healVolley = R.volley;
  const n = b.healN, amt = Math.round(S.maxHp * Math.min(T.healPerHitMax, T.healPerHit + T.healPerHitStep * (n - 1)));
  const room = Math.max(0, Math.round(S.maxHp * T.healPerVolley - (R.volleyHeal ?? 0)));
  const got = Math.min(Math.max(0, S.maxHp - S.hp - (R.healPending ?? 0)), amt, room);
  const size = Math.min(1.9, 0.9 + n * 0.12);
  out(ctx, "fx", { position: { x: b.x, y: 0.7, z: b.z }, script: HEAL_TICK });
  out(ctx, "flash", { target: b.id, color: "#7dffa0", duration: 0.1 });
  popNumber(ctx, R, { x: b.x + rnd(ctx, -0.2, 0.2), y: 1.25, z: b.z + 0.3 }, n > 1 ? `❤×${n}` : "❤", "heal", "healsrc" + b.id, Math.min(1.3, 0.7 + n * 0.08));
  if (got <= 0) { if (S.hp >= S.maxHp && R.t - (R.lastFullMsg ?? -9) > 0.8) { R.lastFullMsg = R.t; popNumber(ctx, R, { x: R.heroX, y: 1.9, z: B.heroZ }, tr("pop.full"), "heal", "heal", 0.9); } return; }
  R.stat?.heal.push([n, amt, got, b.hp]); R.volleyHeal = (R.volleyHeal ?? 0) + got; R.healPending = (R.healPending ?? 0) + got;
  // a green orb flies to the hero; the health lands when it arrives
  const orb = ctx.spawn({ audience: "local", tags: ["bs"], lifetime: 0.34, castShadow: false, feetPosition: { x: b.x, y: 0.7, z: b.z }, pivot: "center", scale: 0.6 + Math.min(n, 8) * 0.08,
    primitive: { kind: "sphere", radius: 0.16 }, material: { color: "#b8ffc9", emissive: "#3dff7a", emissiveIntensity: 4 }, fx: { script: HEAL_TRAIL } });
  const oh = obj(ctx, orb); if (oh) animate(ctx, oh, { "feetPosition.x": R.heroX, "feetPosition.z": B.heroZ, "feetPosition.y": 1.1 }, { duration: 0.28, easing: "easeInQuad" });
  at(R, 0.28, () => {
    R.healPending = Math.max(0, (R.healPending ?? 0) - got);
    S.hp = Math.min(S.maxHp, S.hp + got); S.healAt = ctx.now();
    popNumber(ctx, R, { x: R.heroX + rnd(ctx, -0.15, 0.15), y: 1.7, z: B.heroZ }, `+${got}`, "heal", "heal", size);
    out(ctx, "fx", { position: { x: R.heroX, y: 0.6, z: B.heroZ }, script: HEAL_LAND });
    out(ctx, "flash", { target: R.hero, color: "#5dff8a", duration: 0.12 });
    if (n >= 4) out(ctx, "screenFlash", { color: "#5dff8a", duration: 0.18, intensity: Math.min(0.25, 0.06 + n * 0.02) });
    if (R.t - (R.lastHealSfx ?? -1) > 0.07) { R.lastHealSfx = R.t; sound(ctx, "heal-sparkle-chime", { x: R.heroX, y: 1, z: B.heroZ }, Math.min(2, 1 + n * 0.08), 0.45); }
    ctx.self.vignette = S.hp < S.maxHp * 0.3 ? 0.28 : 0;
  });
}
// a jagged lightning bolt between two monsters: 4 kinked segments, a hot white core over a blue glow, gone in a blink
function bolt(ctx, a, b) {
  const pts = [{ x: a.x, z: a.z }], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
  for (let i = 1; i < 4; i++) { const t = i / 4, k = rnd(ctx, -0.35, 0.35); pts.push({ x: a.x + dx * t + nx * k, z: a.z + dz * t + nz * k }); }
  pts.push({ x: b.x, z: b.z });
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], len = Math.hypot(q.x - p.x, q.z - p.z), yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z)) * 180 / Math.PI, y = 0.75 + (i % 2) * 0.12;
    ctx.spawn({ audience: "local", tags: ["bs"], lifetime: 0.22, castShadow: false, feetPosition: { x: (p.x + q.x) / 2, y, z: (p.z + q.z) / 2 }, pivot: "center", rotation: { yaw }, primitive: { kind: "box", width: 0.09, height: 0.09, depth: len + 0.06 }, material: { color: "#ffffff", emissive: "#fffbe0", emissiveIntensity: 5 },
      children: [{ castShadow: false, primitive: { kind: "box", width: 0.34, height: 0.12, depth: len + 0.1 }, pivot: "center", material: { color: "#8fb4ff", emissive: "#6f9bff", emissiveIntensity: 3, opacity: 0.45, transparent: true, depthWrite: false } }] });
  }
}
function special(ctx, R, b, ball, amt) {
  const S = ctx.self.state, l = lv(S, ball.kind);
  if (ball.kind === "freeze" && !ball.used) { // the first monster it touches freezes solid
    ball.used = true; if (b.dead) return;
    const turns = T.freezeTurns + T.freezeTurnsStep * (l - 1);
    if (!b.frozen) b.ice = ctx.spawn({ audience: "local", tags: ["bs"], parent: b.id, feetPosition: { x: 0, y: -0.02, z: 0 }, castShadow: false, primitive: { kind: "box", width: 0.98, height: 1.05, depth: 0.98 }, material: { color: "oklch(0.88 0.08 220 / 0.45)", emissive: "oklch(0.8 0.1 220)", emissiveIntensity: 0.5, transparent: true, opacity: 0.45, roughness: 0.1, depthWrite: false } });
    b.frozen = Math.max(b.frozen ?? 0, turns);
    out(ctx, "fx", { position: { x: b.x, y: 0.5, z: b.z }, script: FREEZE_FX });
    popNumber(ctx, R, { x: b.x, y: 1.4, z: b.z }, tr("pop.frozen", { n: b.frozen }), "freeze");
    sound(ctx, "ice-freeze-crackle", b, rnd(ctx, 0.95, 1.1), 0.6);
  } else if (ball.kind === "blast") { // splash on the eight cells around the hit
    const d = amt * (T.blastFrac + T.blastFracStep * (l - 1));
    out(ctx, "fx", { position: { x: b.x, y: 0.4, z: b.z }, script: BLAST_FX });
    if (R.t - (R.lastBlastSfx ?? -1) > 0.08) { R.lastBlastSfx = R.t; sound(ctx, "small-explosion-boom", b, rnd(ctx, 1, 1.2), 0.5); }
    for (const o of [...R.blocks]) if (o !== b && !o.dead && Math.abs(o.x - b.x) <= 1.05 + ((o.w ?? 1) + (b.w ?? 1) - 2) * 0.5 && Math.abs(o.z - b.z) <= 1.05 + ((o.w ?? 1) + (b.w ?? 1) - 2) * 0.5) damage(ctx, R, o, d, { kind: "blast" });
  } else if (ball.kind === "chain") { // lightning jumps to the nearest monsters
    const n = T.chainJumps + (l - 1), d = amt * T.chainFrac;
    const near = R.blocks.filter((o) => o !== b && !o.dead).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z)).slice(0, n);
    let from = b;
    near.forEach((o, i) => at(R, 0.05 * (i + 1), () => {
      if (o.dead) return;
      const mx = (from.x + o.x) / 2, mz = (from.z + o.z) / 2, len = Math.hypot(o.x - from.x, o.z - from.z), yaw = Math.atan2(-(o.x - from.x), -(o.z - from.z)) * 180 / Math.PI;
      bolt(ctx, from, o);
      out(ctx, "fx", { position: { x: o.x, y: 0.6, z: o.z }, script: ZAP_FX });
      out(ctx, "flash", { target: o.id, color: "#fff27a", duration: 0.12 });
      out(ctx, "shake", { target: o.id, intensity: 0.08, duration: 0.18 });
      if (R.t - (R.lastZapSfx ?? -1) > 0.06) { R.lastZapSfx = R.t; sound(ctx, "electric-zap", o, rnd(ctx, 1, 1.3), 0.6); }
      damage(ctx, R, o, d, { kind: "zap" }); st(R, "zap"); st(R, "zapDmg", Math.round(d)); from = o;
    }));
    if (near.length) out(ctx, "fx", { position: { x: b.x, y: 0.6, z: b.z }, script: ZAP_FX });
  } else if (ball.kind === "poison" && !b.dead) { // stacking venom, ticks a share of max HP each round
    if (!b.poison) { const h = obj(ctx, b.id); if (h && !b.burn) h.fx = { script: POISON_IDLE }; }
    b.poison = Math.min(T.poisonMaxStacks, (b.poison ?? 0) + 1); b.poisonLv = l;
  }
}

// ---------- the turn ----------
function fire(ctx, R, dir) {
  const S = ctx.self.state;
  R.fireDir = dir; R.aim = null; R.n = S.balls; R.fired = 0; R.home = 0; R.nextX = null; R.nextFireAt = R.t;
  S.phase = "fire"; S.combo = 0; R.recordFrom = S.bestCombo ?? 0; R.recordLive = false; S.ballsLeft = R.n; R.volleyHeal = 0; R.volley = (R.volley ?? 0) + 1; R.stat = { balls: R.n, heal: [] };
  if (ctx.world.mode === "dev") { const tp = tracePath(R, R.aimS ?? dir); R.stat.pred = [tp[0], ...tp.filter((q) => q.bounce)].slice(0, 3).map((q) => ({ x: +q.x.toFixed(2), z: +q.z.toFixed(2) })); const e = aimEnd(tp); R.stat.end = { x: +e.x.toFixed(3), z: +e.z.toFixed(3) }; R.stat.shown = R.aimShown; R.stat.graze = R.aimGraze; R.stat.dir = { x: +dir.x.toFixed(3), z: +dir.z.toFixed(3) }; }
  showAim(ctx, R);
}
function endVolley(ctx, R) {
  const S = ctx.self.state;
  if (ctx.world.mode === "dev" && R.stat) S.dbg = { ...R.stat, round: S.round, supers: R.blocks.filter((b) => b.super && !b.dead).length, hp: S.hp };
  if (ctx.world.mode === "dev" && R.stat?.pred) { const ok = JSON.stringify(R.stat.pred) === JSON.stringify((R.stat.real ?? []).slice(0, R.stat.pred.length)); S.shots = [...(S.shots ?? []), { r: S.round, dir: R.stat.dir, pred: R.stat.pred, end: R.stat.end, real: R.stat.real, ok }].slice(-8); }
  S.phase = "step";
  if (R.recordLive) { // 连击破纪录: the higher the new record, the bigger the heal
    const n = S.bestCombo, frac = Math.min(T.comboRecordHealMax, T.comboRecordHealBase + T.comboRecordHealPer * n);
    const amt = Math.round(S.maxHp * frac), prev = R.recordFrom; R.recordLive = false;
    S.record = { n, prev, heal: Math.min(amt, S.maxHp - S.hp), at: ctx.now() }; heal(ctx, R, amt);
  }
  const hero = obj(ctx, R.hero);
  if (R.nextX !== null) { R.heroX = R.nextX; if (hero) animate(ctx, hero, { "feetPosition.x": R.heroX }, { duration: 0.25, easing: "easeOutQuad" }); }
  let d = 0.2;
  // burning monsters take their fire
  const burners = R.blocks.filter((b) => b.burn > 0);
  if (burners.length) {
    at(R, d, () => { for (const b of burners) { if (b.dead) continue; out(ctx, "fx", { position: { x: b.x, y: 0.3, z: b.z }, script: BURN_FX }); damage(ctx, R, b, dmgNow(ctx) * T.burnFrac * b.burn, { kind: "burn" }); } sound(ctx, "fire-whoosh", { x: 0, y: 0, z: 0 }, 1, 0.6); });
    d += 0.45;
  }
  const venom = R.blocks.filter((b) => b.poison > 0);
  if (venom.length) {
    at(R, d, () => { for (const b of venom) { if (b.dead) continue; out(ctx, "fx", { position: { x: b.x, y: 0.3, z: b.z }, script: POISON_FX }); damage(ctx, R, b, b.max * (T.poisonFrac + T.poisonFracStep * (b.poisonLv - 1)) * b.poison, { kind: "poison" }); } sound(ctx, "poison-bubble", { x: 0, y: 0, z: 0 }, 1, 0.5); });
    d += 0.45;
  }
  at(R, d, () => stepDown(ctx, R));
  at(R, d + 0.55, () => nextRound(ctx, R));
}
function stepDown(ctx, R) {
  const S = ctx.self.state;
  // bottom-up: a frozen monster holds its cell, and whatever walks into it waits behind
  const held = new Set();
  for (const b of [...R.blocks].sort((p, q) => q.row - p.row)) {
    const cols = Array.from({ length: b.w ?? 1 }, (_, i) => b.col + i);
    if (b.frozen > 0 || b.row >= B.rows - 1 || cols.some((c) => held.has(c + ":" + (b.row + 1)))) { for (const k of cellsOf(b)) held.add(k); continue; } // the bottom row is the end of the road: they park there
    b.row++; b.z = zOf(b); for (const k of cellsOf(b)) held.add(k);
    const h = obj(ctx, b.id); if (h) animate(ctx, h, { "feetPosition.z": b.z }, { duration: 0.3, easing: "easeOutBack" });
  }
  for (const b of R.blocks) if (b.frozen > 0 && --b.frozen === 0) { // thaw: the ice shatters
    if (b.ice) { ctx.destroy(b.ice); b.ice = null; }
    out(ctx, "fx", { position: { x: b.x, y: 0.5, z: b.z }, script: THAW_FX });
  }
  sound(ctx, "rows-step-thud", { x: 0, y: 0, z: 0 }, 1, 0.6);
  if (S.round + 1 <= WAVES) spawnRow(ctx, R, 0, S.round + 1, false, new Set(R.blocks.flatMap(cellsOf).filter((k) => k.endsWith(":0")).map((k) => +k.split(":")[0])));
  for (const b of R.blocks) if (b.boss && !b.dead && !(b.frozen > 0) && S.round > b.born) at(R, 0.5, () => { if (!b.dead) bossMove(ctx, R, b); }); // one move a round, starting the round after it lands
  // every 超级怪 on the board fires an orb at the hero (no count cap): a red ball flies down the board, then the hurt lands
  const shooters = R.blocks.filter((b) => b.super && !b.dead && !(b.frozen > 0) && b.row < B.rows);
  const gap = Math.min(0.12, 1.2 / Math.max(1, shooters.length));
  shooters.forEach((b, i) => at(R, 0.35 + i * gap, () => {
    if (b.dead) return;
    const from = { x: b.x, y: 0.6, z: b.z }, to = { x: R.heroX, y: 0.8, z: B.heroZ };
    const orb = ctx.spawn({ audience: "local", tags: ["bs"], lifetime: 0.6, castShadow: false, interpolation: null, feetPosition: from, pivot: "center", primitive: { kind: "sphere", radius: 0.2, widthSegments: 10, heightSegments: 8 }, material: { color: "#ff4040", emissive: "oklch(0.65 0.25 25)", emissiveIntensity: 3 } });
    const oh = obj(ctx, orb); if (oh) animate(ctx, oh, { feetPosition: to }, { duration: 0.4, easing: "easeInQuad" });
    sound(ctx, "ball-launch-pop", from, 0.7, 0.4);
    at(R, 0.4, () => hurt(ctx, R, Math.round(S.maxHp * T.robotShot * R.L.orb)));
  }));
  // monsters parked on the bottom row ram the hero once a round and back up into their cell; the higher their level, the harder
  const rammers = R.blocks.filter((b) => !b.dead && b.row >= B.rows - 1 && !(b.frozen > 0) && b.kind !== "heal" && b.kind !== "mystery");
  rammers.forEach((b, i) => at(R, 0.45 + i * 0.16, () => {
    if (b.dead) return;
    const h = obj(ctx, b.id);
    if (h) animate(ctx, h, { "feetPosition.z": [b.z, B.heroZ - 1.1, b.z] }, { duration: 0.38, easing: "easeInOutQuad" });
    at(R, 0.18, () => {
      if (b.dead) return;
      const lv = Math.max(1, b.lvl ?? S.round);
      const d = S.maxHp * T.ramDamage * (1 + T.ramPerLevel * (lv - 1)) * (b.boss ? T.ramBoss : b.super ? T.ramSuper : b.blue ? T.ramBlue : 1) * R.L.ram;
      out(ctx, "fx", { position: { x: (b.x + R.heroX) / 2, y: 0.5, z: B.heroZ - 0.8 }, script: BOOM });
      sound(ctx, "car-crash-bump", { x: b.x, y: 0.5, z: B.heroZ - 1 }, rnd(ctx, 0.9, 1.1), 0.7);
      out(ctx, "cameraPunch", { direction: { x: 0, y: 0, z: 1 }, intensity: 0.25 });
      if (R.hero) out(ctx, "squash", { target: R.hero, axis: "z", intensity: 0.25, duration: 0.18 });
      hurt(ctx, R, Math.round(d));
    });
  }));
}
function hurt(ctx, R, dmg) {
  const S = ctx.self.state;
  S.hp = Math.max(0, S.hp - dmg); S.hurtAt = ctx.now();
  const p = { x: R.heroX, y: 1.6, z: B.heroZ };
  popNumber(ctx, R, p, `-${dmg}`, "hurt");
  out(ctx, "flash", { target: R.hero, color: "#ff2020", duration: 0.2 });
  out(ctx, "fx", { position: { x: R.heroX, y: 0.8, z: B.heroZ }, script: HURT_FX });
  out(ctx, "squash", { target: R.hero, axis: "y", intensity: 0.3, duration: 0.2 });
  const hh = obj(ctx, R.hero); if (hh) animate(ctx, hh, { "feetPosition.z": [HERO_Z, HERO_Z + 0.3, HERO_Z] }, { duration: 0.28, easing: "easeOutQuad" });
  out(ctx, "screenShake", { intensity: 0.35, duration: 0.3 });
  out(ctx, "screenFlash", { color: "#ff0000", duration: 0.25, intensity: 0.25 });
  sound(ctx, "hero-hurt-oof", p, 1, 0.9);
  ctx.self.vignette = S.hp < S.maxHp * 0.3 ? 0.28 : 0;
}
function heal(ctx, R, amount) {
  const S = ctx.self.state;
  const got = Math.min(S.maxHp - S.hp, Math.round(amount));
  S.hp += got; S.healAt = ctx.now();
  out(ctx, "fx", { position: { x: R.heroX, y: 0.05, z: B.heroZ }, script: HEAL_FX });
  if (got > 0) popNumber(ctx, R, { x: R.heroX, y: 1.7, z: B.heroZ }, `+${got}`, "heal");
  sound(ctx, "heal-sparkle-chime", { x: R.heroX, y: 1, z: B.heroZ }, 1, 0.8);
  const pillar = ctx.spawn({ audience: "local", tags: ["bs"], lifetime: 1.2, feetPosition: { x: R.heroX, y: 0, z: B.heroZ }, primitive: { kind: "cylinder", radiusTop: 0.55, radiusBottom: 0.55, height: 4.5 }, material: { color: "oklch(0.9 0.2 145)", emissive: "oklch(0.85 0.22 145)", emissiveIntensity: 1.6, opacity: 0.45, transparent: true, depthWrite: false } });
  const disc = ctx.spawn({ audience: "local", tags: ["bs"], lifetime: 1.1, castShadow: false, feetPosition: { x: R.heroX, y: 0.04, z: B.heroZ }, pivot: "center", rotation: { pitch: 90 }, primitive: { kind: "torus", radius: 0.7, tube: 0.09, radialSegments: 8, tubularSegments: 32 }, material: { color: "oklch(0.88 0.22 145)", emissive: "oklch(0.85 0.24 145)", emissiveIntensity: 2, opacity: 0.85, transparent: true, depthWrite: false } });
  const dh = obj(ctx, disc); if (dh) animate(ctx, dh, { scale: [0.4, 1.25, 1.1] }, { duration: 1, easing: "easeOutQuad" });
  out(ctx, "squash", { target: R.hero, axis: "y", intensity: 0.18, duration: 0.25 });
  const ph = obj(ctx, pillar); if (ph) animate(ctx, ph, { scale: [0.3, 1.1, 0] }, { duration: 1.1, easing: "easeOutQuad" }); // scalar scale: the local tween writes obj[path], and "scale.x" on a numeric scale threw every frame after (design.md 2026-09-29 baseline sweep)
  ctx.self.vignette = S.hp < S.maxHp * 0.3 ? 0.28 : 0;
}
function nextRound(ctx, R) {
  const S = ctx.self.state;
  if (S.hp <= 0) { gameOver(ctx, R); return; }
  if (S.round >= WAVES && !R.blocks.some((b) => !b.dead)) { winLevel(ctx, R); return; } // wave 30 fought and the board is clear (buji 2026-09-29: clearing is required)
  S.round += 1;
  S.balls = T.startBalls + (S.round - 1) * T.ballsPerRound + 2 * (S.skills?.multi ?? 0);
  S.ballsLeft = S.balls;
  if ((S.skills?.strong ?? 0) > 0 && (S.strongPct ?? 0) < 50) { // 强壮: +1% max HP every round, 50% in all (buji 2026-09-30); counted on its own so 强身健体 can't block it (the old cap did, silently)
    const pct = Math.min(S.skills.strong, 50 - (S.strongPct ?? 0)); /* 1/2/3% a round by level */ const add = Math.round(S.maxHp * pct / 100); S.strongPct = (S.strongPct ?? 0) + pct; S.maxHp += add; S.hp += add;
    popNumber(ctx, R, { x: R.heroX, y: 2.1, z: B.heroZ }, tr("pop.strong", { n: add }), "heal", "strong", 0.85);
    out(ctx, "fx", { position: { x: R.heroX, y: 0.6, z: B.heroZ }, script: HEAL_LAND }); out(ctx, "flash", { target: R.hero, color: "#5dff8a", duration: 0.15 });
    sound(ctx, "heal-sparkle-chime", { x: R.heroX, y: 1, z: B.heroZ }, 1.25, 0.6);
  }
  if (S.round % T.healEvery === 0 && S.hp < S.maxHp) heal(ctx, R, S.maxHp * T.healFrac);
  R.cardQueue = ((S.round - 1) % T.cardEvery === 0 ? 1 : 0) + (S.bonusCards ?? 0); R.bonusLeft = S.bonusCards ?? 0; S.bonusCards = 0;
  if (R.cardQueue > 0) nextCard(ctx, R);
  else S.phase = "aim";
}
function rollCards(ctx) {
  const S = ctx.self.state;
  const pool = Object.keys(CARDS).filter((k) => (S.skills?.[k] ?? 0) < CARDS[k].max);
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(ctx.random() * pool.length), 1)[0]);
  return out;
}
function nextCard(ctx, R) { // the regular pick first, then one per ? monster burst
  const S = ctx.self.state; R.cardQueue--;
  S.cardsBonus = R.cardQueue < R.bonusLeft; if (S.cardsBonus) R.bonusLeft--;
  offerCards(ctx, R);
}
function offerCards(ctx, R) {
  const S = ctx.self.state;
  S.cards = rollCards(ctx); S.rerolls = T.freeRerolls; S.phase = "cards"; S.cardsAt = ctx.now();
  sound(ctx, "card-panel-whoosh", { x: 0, y: 0, z: 0 }, 1, 0.8);
}
function pickCard(ctx, R, i) {
  const S = ctx.self.state, id = S.cards?.[i];
  if (!id || S.phase !== "cards" || S.hp <= 0) return;
  const skills = { ...(S.skills ?? {}) }; skills[id] = (skills[id] ?? 0) + 1; S.skills = skills;
  if (id === "vigor") { const add = Math.round(T.heroHp * T.vigorFrac); /* flat, off the starting HP: 5 picks = 2.5x, never compounding */ S.maxHp += add; heal(ctx, R, add); }
  if (id === "heal") heal(ctx, R, S.maxHp * 0.4);
  if (id === "multi") { S.balls += 2; S.ballsLeft = S.balls; }
  S.cards = null; S.lastPick = id; S.pickedAt = ctx.now();
  if ((R.cardQueue ?? 0) > 0) nextCard(ctx, R); else S.phase = "aim";
  sound(ctx, "card-pick-powerup", { x: 0, y: 0, z: 0 }, 1, 0.9);
}
function gameOver(ctx, R) {
  const S = ctx.self.state;
  S.phase = "over"; S.overAt = ctx.now(); S.overAge = 0;
  S.best = Math.max(S.best ?? 0, S.round);
  finishRun(ctx, R, false);
  out(ctx, "slowMo", { scale: 0.4, duration: 0.6 });
  sound(ctx, "game-over-sting", { x: 0, y: 0, z: 0 }, 1, 1);
}
// ---------- levels, stars, score, board ----------
function runScore(S, cleared) {
  const hpPct = Math.round(100 * Math.max(0, S.hp) / (S.maxHp || 1));
  return Math.max(0, Math.round((S.dmg ?? 0) / 100 + (S.kills ?? 0) * 50 + (S.bestCombo ?? 0) * 100 + Math.min(S.round, WAVES) * 200 + (cleared ? 5000 + hpPct * 20 : 0) - (S.revives ?? 0) * 2000));
}
function starsFor(S) { const f = S.hp / (S.maxHp || 1); return f >= 0.8 && !(S.revives > 0) ? 3 : f >= 0.5 ? 2 : 1; }
function finishRun(ctx, R, cleared) {
  const S = ctx.self.state, lvl = S.level, score = runScore(S, cleared), stars = cleared ? starsFor(S) : 0;
  const prevBest = S.bestScore?.[lvl] ?? 0;
  S.bestScore = { ...(S.bestScore ?? {}), [lvl]: Math.max(prevBest, score) };
  if (cleared) { S.stars = { ...(S.stars ?? {}), [lvl]: Math.max(S.stars?.[lvl] ?? 0, stars) }; if (lvl < NLV) S.unlocked = Math.max(S.unlocked ?? 1, lvl + 1); }
  S.result = { cleared, score, stars, wave: Math.min(S.round, WAVES), best: score > prevBest, level: lvl, rank: null, at: ctx.now() };
  submitScore(ctx, lvl, score, stars, Math.min(S.round, WAVES));
}
async function submitScore(ctx, lvl, score, stars, wave) {
  const name = ctx.self.displayName ?? tr("player.name");
  try {
    await ctx.sql`INSERT INTO best (user_id, name, level, score, stars, wave, at) VALUES (@caller, ${name}, ${lvl}, ${score}, ${stars}, ${wave}, ${ctx.now()}) ON CONFLICT(user_id, level) DO UPDATE SET name = excluded.name, score = MAX(best.score, excluded.score), stars = MAX(best.stars, excluded.stars), wave = MAX(best.wave, excluded.wave), at = excluded.at`;
  } catch (e) { ctx.log("score submit failed", { e: String(e) }); }
  await loadBoard(ctx, "level", lvl);
}
async function loadBoard(ctx, tab, lvl) {
  const S = ctx.self.state;
  try {
    let top, rank = null;
    if (tab === "stars") {
      ({ rows: top } = await ctx.sql`SELECT name, SUM(stars) AS stars, SUM(score) AS score, COUNT(*) AS levels, MAX(user_id = @caller) AS me FROM best GROUP BY user_id ORDER BY stars DESC, score DESC LIMIT 10`);
    } else {
      ({ rows: top } = await ctx.sql`SELECT name, score, stars, wave, (user_id = @caller) AS me FROM best WHERE level = ${lvl} ORDER BY score DESC, at ASC LIMIT 10`);
      const r = await ctx.sql`SELECT COUNT(*) + 1 AS rank FROM best WHERE level = ${lvl} AND score > (SELECT score FROM best WHERE user_id = @caller AND level = ${lvl})`;
      const mine = await ctx.sql`SELECT score FROM best WHERE user_id = @caller AND level = ${lvl}`;
      if (mine.rows.length) rank = r.rows[0]?.rank ?? null;
    }
    S.board = { tab, level: lvl, top: top.map((x) => ({ name: x.name, score: x.score, stars: x.stars, wave: x.wave, levels: x.levels, me: !!x.me })), rank, at: ctx.now() };
    if (tab === "level" && S.result && S.result.level === lvl && rank) S.result = { ...S.result, rank };
  } catch (e) { ctx.log("board read failed", { e: String(e) }); S.board = { tab, level: lvl, top: [], rank: null, error: true, at: ctx.now() }; }
}
function winLevel(ctx, R) {
  const S = ctx.self.state;
  S.phase = "win"; S.overAt = ctx.now();
  finishRun(ctx, R, true);
  out(ctx, "fx", { position: { x: R.heroX, y: 0.8, z: B.heroZ - 2 }, script: CARD_BURST });
  out(ctx, "fx", { position: { x: 0, y: 0.8, z: -2 }, script: CARD_BURST });
  out(ctx, "shockwave", { position: { x: R.heroX, y: 0.3, z: B.heroZ }, speed: 10, thickness: 0.8, intensity: 0.5 });
  out(ctx, "slowMo", { scale: 0.5, duration: 0.5 });
  out(ctx, "milestone", { step: S.level, name: tr("milestone.clear", { n: S.level }) });
  sound(ctx, "level-clear-victory-fanfare", { x: 0, y: 1, z: 0 }, 1, 1);
  out(ctx, "screenFlash", { color: "#fff3b0", duration: 0.35, intensity: 0.35 });
  // 喜庆: a volley of fireworks over the board, one pop each, while the banner is up
  const hues = [25, 60, 145, 200, 300, 350];
  for (let i = 0; i < 9; i++) at(R, 0.25 + i * 0.28, () => {
    const p = { x: rnd(ctx, -3.2, 3.2), y: rnd(ctx, 2.6, 4.2), z: rnd(ctx, -6, 1) };
    out(ctx, "fx", { position: p, script: FIREWORK, params: fwHue(hues[i % hues.length]) });
    sound(ctx, "firework-pop-crackle", p, rnd(ctx, 0.85, 1.2), 0.55);
  }, true);
  if (starsFor(S) >= 3) { // 完美通关: a second, bigger golden volley once the first dies down
    for (let i = 0; i < 8; i++) at(R, 2.9 + i * 0.18, () => {
      const p = { x: rnd(ctx, -3.4, 3.4), y: rnd(ctx, 3, 4.8), z: rnd(ctx, -6.5, 0.5) };
      out(ctx, "fx", { position: p, script: FIREWORK, params: fwHue(i % 2 ? 85 : 55) });
      out(ctx, "fx", { position: p, script: FIREWORK, params: fwHue(hues[(i * 2) % hues.length]) });
      sound(ctx, "firework-pop-crackle", p, rnd(ctx, 0.75, 1.1), 0.6);
    }, true);
    at(R, 2.9, () => sound(ctx, "perfect-clear-cheer-fanfare", { x: 0, y: 1, z: 0 }, 1, 0.9), true);
  }
}
// a hue in degrees -> bright HDR rgb params for the firework (fx colours take numbers, not a param inside oklch)
function fwHue(h) { const f = (n) => { const k = (n + h / 30) % 12; return 0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return { r: +(f(0) * 2.4).toFixed(2), g: +(f(8) * 2.4).toFixed(2), b: +(f(4) * 2.4).toFixed(2) }; }
const FIREWORK = `fx
pop spark burst=70..90 life=.9..1.4 v=sphere()*(3.5..5) size=.05..0.09 acc=grav()*.35+drag(1.8) col=<%r|2.2,%g|1.6,%b|.4>><%r|2.2,%g|1.6,%b|.4>*.55 a=1>.7:1>0 sz=$size*(1>.4) r=sprite(ember,add,velocity,.03)
pop glitter on=@spark?.35 life=.4..0.8 v=up(.2) size=.03..0.05 col=<2.5,2.3,1.6> a=(1>0)*flick(14,.5) sz=$size r=sprite(soft-disc,add)
pop flash burst=1 life=.25 size=1.4 col=<%r|2.2,%g|1.6,%b|.4>*.8+<.6,.6,.6> a=1>0 sz=$size*(.6>1.3) r=sprite(soft-disc,add)
pop light burst=1 life=.5 r=light(<1,.85,.6>,(1>0)*40,10)`;
function startLevel(ctx, n) {
  const S = ctx.self.state;
  if (n < 1 || n > Math.min(NLV, S.devOpen ? NLV : Math.max(S.unlocked ?? 1, S.devForceLevel ?? 0))) return; // the creator in the build room may open any level to test it; devForceLevel is the debug hook's session-only ceiling (never persisted)
  S.level = n; S.board = null; RUNS.delete(ctx.self.id); newRun(ctx);
  sound(ctx, "card-pick-powerup", { x: 0, y: 0, z: 0 }, 1.1, 0.7);
}
function revive(ctx, R) {
  const S = ctx.self.state;
  if (S.phase !== "over" || S.revived || (S.overAge ?? 0) >= T.reviveWindow) return;
  S.revived = true; S.revives = (S.revives ?? 0) + 1; S.hp = S.maxHp; S.result = null; ctx.self.vignette = 0; S.paused = false; // a revive from under the pause overlay (the panel stacks above it) returns to a live run, so the overlay must go
  // clear the three rows closest to the hero
  for (const b of [...R.blocks]) if (b.row >= B.rows - 3) { out(ctx, "fx", { position: { x: b.x, y: 0.5, z: b.z }, script: BOOM }); b.dead = true; ctx.destroy(b.id); }
  R.blocks = R.blocks.filter((b) => !b.dead); if (!R.blocks.some((b) => b.boss)) S.boss = null;
  out(ctx, "shockwave", { position: { x: R.heroX, y: 0.3, z: B.heroZ }, speed: 10, thickness: 0.8, intensity: 0.5 });
  out(ctx, "fx", { position: { x: R.heroX, y: 0.6, z: B.heroZ }, script: REVIVE_FX });
  sound(ctx, "revive-power-surge-whoosh", { x: R.heroX, y: 1, z: B.heroZ }, 1, 0.9);
  heal(ctx, R, 0);
  S.phase = "aim"; S.overAt = 0;
}

// ---------- hooks ----------
export function onInput(ctx, input) {
  if (!ctx.self.isLocal) return;
  const R = R_(ctx); if (!R) return;
  const S = ctx.self.state;
  if (input.pressed.lang) { const d = input.actionData?.lang ?? {}; if (d.auto === "zh" || d.auto === "en") S.langAuto = d.auto; if (d.pick === "zh" || d.pick === "en") S.lang = d.pick; if (!d.pick) return; }
  if (input.pressed.progress) S.showProgress = !S.showProgress;
  if (input.pressed.devOpen) S.devOpen = !S.devOpen; // the local build's dev switch (key 0 in local/src/hud.js): while on, every level opens and any of them starts
  if (input.pressed.pause) S.paused = !S.paused;
  if (input.pressed.speed) S.speed = (S.speed || 1) === 1 ? 2 : 1;
  if (input.pressed.restart && (S.phase === "over" || S.phase === "win")) { startLevel(ctx, S.level); return; }
  if (input.pressed.next && S.phase === "win") { startLevel(ctx, Math.min(NLV, S.level + 1)); return; }
  if (input.pressed.level) { const n = input.actionData?.level?.n; if (n) { S.menu = null; startLevel(ctx, n); return; } }
  if (input.pressed.help) { S.menu = S.menu === "help" ? null : "help"; return; }
  if (input.pressed.menu) {
    const m = input.actionData?.menu?.m ?? null, tab = input.actionData?.menu?.tab ?? "level", lvl = input.actionData?.menu?.lvl ?? S.level;
    S.menu = m && !(S.menu === m && !input.actionData?.menu?.tab) ? m : null;
    if (S.menu === "board") loadBoard(ctx, tab, lvl);
  }
  if (input.pressed.revive) revive(ctx, R);
  if (input.pressed.pick) pickCard(ctx, R, input.actionData?.pick?.i ?? 0);
  if (input.pressed.reroll && S.phase === "cards" && S.hp > 0) {
    const paid = input.actionData?.reroll?.paid;
    if (!paid && S.rerolls > 0) { S.rerolls -= 1; S.cards = rollCards(ctx); S.cardsAt = ctx.now(); sound(ctx, "card-shuffle", { x: 0, y: 0, z: 0 }); }
    else if (paid && S.coins >= T.rerollCost) { S.coins -= T.rerollCost; S.cards = rollCards(ctx); S.cardsAt = ctx.now(); sound(ctx, "card-shuffle", { x: 0, y: 0, z: 0 }); }
  }
  if (input.pressed.aim && S.phase === "aim" && !S.paused && !S.menu && S.hp > 0) {
    let a = input.actionData?.aim; if (!a) return; if (a.a > 0.2) R.asp = a.a;
    // 拖动原点的可视化要记**手指真实位置**：弹弓分支下面 a.u/a.v 会被改写成镜像后的瞄点，
    // 记它就等于记「手往回拉了多远」的反面——所以这里先存一份原始的。
    const raw = { u: a.u, v: a.v };
    if (Array.isArray(a.s) && R.asp) { const h = project(handsW(R), R.asp); a = { ...a, u: h.u - a.s[0] * SLING_GAIN, v: h.v - a.s[1] * SLING_GAIN }; } // touch slingshot: the pull, flipped, from the gun's own pivot on screen, so the shot runs exactly opposite the finger
    const p = pickAim(R, a);
    const sol = aimSolve(R, p), dir = sol?.dir ?? null;
    if (dir) R.aimReach = sol.reach;
    if (a.p === "up") { R.dragFrom = null; R.dragTo = null; if (dir && R.aim) { R.aim = dir; R.aimS = { ...dir }; turnGun(ctx, R, dir, true); R.fireFrom = sol.from; fire(ctx, R, dir); } else { R.aim = null; R.gunD = null; showAim(ctx, R); } } // the release fires the solved line from the drawn tip
    // 解不出方向时不要把瞄准清成 null：枪口正前方 0.5m 是死区、dz>0.6 是身后楔形，
    // 拖动经过那里原来会让整条预览（含目标圈）闪断一下再在另一侧出现。按住时保持上一次
    // 有效瞄准，预览连续；松手落在无效区仍然是「取消」，与原来一致。
    else if (a.p === "down") { R.aim = dir; R.dragFrom = raw; R.dragTo = raw; if (dir) sound(ctx, "soft-ui-click-tick", { x: R.heroX, y: 1, z: B.heroZ }, 1.1, 0.35); }
    else if (dir || raw) { R.aim = dir ?? R.aim; R.dragTo = raw; }
  }
}
export function update(ctx, dt) {
  if (!ctx.self.isLocal) return;
  let R = R_(ctx);
  if (!R) R = newRun(ctx);
  const S = ctx.self.state;
  if (!S.paused && S.phase === "over") S.overAge = (S.overAge ?? 0) + dt; // revive window ticks on unpaused time, shared with the HUD countdown
  if (S.paused) return;
  const k = Math.min(dt, 0.05) * (S.speed || 1);
  R.t += k;
  // Once the run is decided the world is frozen: queued ram/orb/round callbacks
  // must not keep mutating the board under the result panel. Only entries marked
  // fx (the win fireworks) still run; every other pending event is dropped so a
  // revive does not fire a stale burst.
  const terminal = S.phase === "over" || S.phase === "win";
  if (R.q.length) {
    const due = R.q.filter((e) => e.at <= R.t);
    R.q = R.q.filter((e) => e.at > R.t && (!terminal || e.fx));
    for (const e of due) { if ((S.phase === "over" || S.phase === "win") && !e.fx) continue; e.fn(); }
  }
  // A scheduled ram/orb hit can zero hp after the round already advanced to a
  // player-facing phase. Settle it here — leaving it to nextRound let the
  // player pick cards and fire a full volley at 0 hp.
  if (S.hp <= 0 && (S.phase === "aim" || S.phase === "cards")) { gameOver(ctx, R); return; }
  if (S.phase === "aim") showAim(ctx, R);
  if (S.phase === "fire") {
    while (R.fired < R.n && R.t >= R.nextFireAt) { launch(ctx, R); R.nextFireAt += T.fireInterval; }
    stepBalls(ctx, R, k);
    if (R.fired >= R.n && R.balls.length === 0) endVolley(ctx, R);
  }
}
export function onDestroy(ctx) { RUNS.delete(ctx.self.id); }

