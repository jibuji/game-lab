import * as THREE from "three";

// ============================================================================
// fx.js —— fx DSL 粒子执行器（P4 R1 重写）
//
// 目标：把 game.js 顶部那套 fx DSL 文本**忠实**执行出来。对标品与我们共用同一份
// DSL 内容，可感知差距全在执行质量上，所以这里的职责是把 DSL 语义逐项落地：
//   · col=<a,b,c>><a,b,c> / hdr(...)   生命期颜色渐变，HDR 值保留（加法发光过曝）
//   · a=1>0 / a=0>.2:.9>0              分段 alpha 曲线（冒烟起、爆闪落）
//   · sz=$size*(1>.2) / (.3>1)         分段尺寸曲线（火焰收、冲击波涨）
//   · v=sdir()*R+up(R)+<vec>*R         速度表达式：随机球向 / 上升 / 法线偏置
//   · acc=grav()*k+drag(k)+buoy(k)+curl(k)  重力/阻力/浮力/扰动
//   · floor=bounce(k)                  y=0 地板弹跳（碎块落地弹两下）
//   · spin=.. / rot=$age*$spin / rot=spin(k) 自转
//   · grow=.05                        出生 pop-in：按**绝对秒数**长出来（R3 新增，给金币爆团用）
//   · on=disc(r)                       圆盘内随机出生点
//   · r=sprite(kind,add|alpha,velocity,w)   6 种精灵 + 加法/普通混合 + 拖尾拉伸
//   · rate=?mobile:a|b 与 burst         连发与爆发，移动端自动降载
//   · r=light(...)                      用大号发光精灵近似点光
//
// 渲染：一张图集 + 两个 THREE.Points（additive / alpha 各一，单 draw call），
// 逐粒子属性：位置、颜色、alpha、尺寸、旋转、图集格、速度拉伸。MAX 粒子封顶，
// 超了丢最老的，手机端上限更低 —— 连撞爆浆时也不掉帧。
// ============================================================================

const MAX_ADD = 620, MAX_ALPHA = 420;          // 两套混合各自封顶（手机端再打折）
const MOBILE = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
const GRAV = -12.5;                             // grav() 的基准重力（比 9.8 略狠，碎块落地更脆）

// R4：图集从 8 格扩到 16 格。tile 0-7 一格都不动（老特效不受影响），
// 新增 tile 8 = heat-core —— **平顶圆盘**：alpha 在半径 42% 以内恒为 1，之后才快速落。
// 为什么非要新贴图：接触点底下是**全白剪影**（damage()/kill() 的一帧白闪），普通混合是
//   out = src·a + dst·(1-a)，而 dst=(1,1,1)。soft-disc 的 alpha 在半径 35% 就掉到 0.55，
//   于是在 20px 读数窗口里 alpha 只有 0.6-0.8，白底从 (1-a) 那一条漏回来，
//   实测把 <1,.5,.06> 的琥珀稀释成 sat 0.19 的**发绿**的浅色（漏进来的白把 G、B 抬得比 R 多）。
// 加色更是数学上不可能（dst=(1,1,1) 时只会继续变白）。
//
// R5：tile 8 重画成**四段热核**（critic 实测「零暖芯、S=0.000」），tile 9 新增 scorch。
//   tile 8 heat-core 的 rgb 不再是纯白，而是把暖色阶**烘进贴图**：
//     0~18% #FFF9DC 过曝白  → 18~34% #FFF3C4 淡金  → 34~55% #FFD24A 琥珀
//     → 55~70% #FFB733 橙  → 70~85% #FF8A2B 橙红  → 85~100% #FFFFFF α0.55 收边
//   alpha 在半径 46% 以内恒为 1（平顶，保证在「全白剪影」这种最坏底色上仍能把底换成饱和暖色），
//   之后 0.6→0.5、0.78→0.12、1→0。
//   顶点色相应改成近白（<1,.98,.92>），否则贴图里的色相会被再乘一遍。
//
//   tile 9 scorch —— **软边暗池**。R5 的核心发现：地板 V≈0.92 而白核 V 封顶 1.0，
//   所以 ΔV 的**数学上限只有 0.08**，「把白核调得更亮」这条路根本走不通。
//   唯一能把明度层级拉开的是**把脚下压暗**：scorch 是 alpha 混合的深色软圆
//   （中心 α0.92 → 边缘 0），铺在接触点的地面上，脚下 V 从 0.92 掉到 ~0.5，
//   白核与脚下的 ΔV 于是有 0.4+。这一层同时给环做「环内侧暗描边」的底。
const TILE = 64, NTILES = 16;
const TILE_OF = { "soft-disc": 0, ember: 1, "flame-wisp": 2, "smoke-puff": 3, shard: 4, chip: 5, star: 6, ring: 7, "heat-core": 8, scorch: 9 };

// ============================================================================
// P4-R7 · 逐 pop 隔离渲染（**取证开关，默认关**）
//
// 要回答的问题（R6 §2.6 记的欠账）：R6 在桌面峰值帧量到 **`fire`（火花层）14 颗只可辨 4 颗、
// `trail` 6 颗一颗不可辨**，但**分不清**是「配色/尺寸读不出来」还是「被冲击核/暗池/其它粒子埋了」——
// 像素口径把暗池边缘、环缘、血条标签碎片和真粒子数在一起，归因不了。
//
// 做法：把**每一层单独画一遍**（只开一层，其余全不画），再和「全开」比：
//   · 只开 L 时这层仍不可辨 ⇒ **它自己就画不出来**（配色/尺寸问题，与别人无关）
//   · 只开 L 时可辨、全开时不可辨 ⇒ **被埋**（被哪一层埋，逐层排除）
//   · 两者都比可辨但计数对不上 ⇒ 口径的粘连/漏计问题
//
// 三条硬纪律：
//   1. **默认关**：`iso === null` 时 `stepSys` 的写缓冲下标与改前**逐位相同**（见下面 w 变量），
//      `step()` 里所有 visible 赋值都多一个 `isoOk(...) &&`，null 时恒 true。默认路径零变化。
//   2. 不画的那层**必须真的不占绘制槽**（紧凑重排 + drawRange 收紧），
//      否则会画出上一帧残留的顶点 —— 那叫「关不掉」，不叫隔离。
//   3. 隔离**只作用于 fx.js 自己画的东西**。怪物的全白剪影是 `flash` 事件、不是粒子，
//      街景/怪物遮挡是 depthTest，两者都不在开关范围内（取证时要单独掐，见工具的 NOFLASH）。
// ============================================================================
const SHOCK_LAYERS = ["shock:scorch", "shock:shade", "shock:mesh", "shock:echo", "shock:inner", "shock:star", "shock:corona"];
/** iso 过滤器：null = 全画（默认）；{in:Set} = 白名单；{out:Set} = 黑名单。 */
let isoSpec = null;
const isoAllows = (name) => isoSpec === null || (isoSpec.in ? isoSpec.in.has(name) : !isoSpec.out.has(name));
/**
 * 解析 `?fxiso=` 查询参数（也接受 `__fx.iso.set(...)` 直接给数组）。
 *   缺省 / off / all      → 关闭（**与改前逐像素一致**）
 *   none                  → 一层都不画
 *   a,b,c                 → 白名单：只画 a / b / c
 *   -a,-b                 → 黑名单：全画，除 a 与 b
 *   a,-b                  → 混合：以 a 为底再扣掉 b
 */
function parseIsoSpec(str) {
  if (str == null) return null;
  const toks = String(str).split(",").map((t) => t.trim()).filter(Boolean);
  if (!toks.length) return null;
  if (toks.length === 1 && (toks[0] === "off" || toks[0] === "all" || toks[0] === "*")) return null;
  if (toks.length === 1 && toks[0] === "none") return { in: new Set() };
  const inc = toks.filter((t) => t[0] !== "-");
  const exc = toks.filter((t) => t[0] === "-").map((t) => t.slice(1));
  if (inc.length) return { in: new Set(inc.filter((n) => !exc.includes(n))) };
  return { out: new Set(exc) };
}
const isoFromQuery = () => (typeof location === "object" && location.search ? parseIsoSpec(new URLSearchParams(location.search).get("fxiso")) : null);
const isoDescribe = (s) => (s === null ? null : s.in ? { in: [...s.in] } : { out: [...s.out] });

const parsedFx = new Map();
export function parseFx(script) {
  const key = String(script || "");
  let rows = parsedFx.get(key);
  if (!rows) { rows = key.split("\n").map(parseLine).filter(Boolean); parsedFx.set(key, rows); }
  return rows;
}
const fxOf = parseFx;

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function range(token, dflt = [0.2, 0.2]) {
  if (!token) return dflt;
  const m = String(token).match(/(-?[\d.]+)\.\.(-?[\d.]+)/);
  if (m) return [+m[1], +m[2]];
  const n = parseFloat(token);
  return Number.isFinite(n) ? [n, n] : dflt;
}
// a=1>0 / a=0>.2:.9>0 / sz=(1>.2) —— 取出全部数字，按生命期均分做分段线性曲线
function curve(str) {
  const nums = (String(str).match(/-?[\d.]+/g) || []).map(Number).filter(Number.isFinite);
  return nums.length ? nums : null;
}
function sampleCurve(keys, u) {
  if (!keys || keys.length === 1) return keys ? keys[0] : 1;
  const x = clamp(u, 0, 1) * (keys.length - 1);
  const i = Math.min(keys.length - 2, Math.floor(x));
  return keys[i] + (keys[i + 1] - keys[i]) * (x - i);
}

// grow=.05 —— 出生时按**绝对秒数**长出来（pop-in）。
// 为什么不能在 DSL 里写 sz=$size*(0>1) 达到同样效果：sz 的关键帧是按**整段寿命均分**采样的，
//   一枚寿命 0.6-0.9s 的金币没法在自己的曲线上表达「只占前 3 帧」—— 那要 20+ 个关键帧。
// grow 与寿命无关，所以任何寿命的粒子都能精确地 3 帧长出来（60fps 下 .05s ≈ 3 帧）。
function popIn(age, g) { return age >= g ? 1 : Math.max(0, age / g) ** 0.55; }

// ---- col= / <vec>：hdr(r,g,b) 或 <r,g,c>，可以带 %param 占位；'>' 两端是起止色 ----
// 两种占位写法：<%n|0,0,1>（整个向量参数，| 后是三分量兜底）与 <%dx|0,0,%dz|-1>（逐槽位取标量参数）
function parseColorToken(tok) {
  let t = tok.trim().replace(/^\(+/, "").replace(/\)+$/, "");
  const inner = t.startsWith("hdr(") ? t.slice(4, t.lastIndexOf(")")) : t.replace(/^</, "").replace(/>$/, "");
  const parts = inner.split(",").map((s) => s.trim());
  let r = 1, g = 0.95, b = 0.7, param = null, fb = null, mode = null;
  const pct = parts.filter((p) => p.startsWith("%"));
  if (pct.length >= 2) {
    // 逐槽位：每格是 %name|兜底值 或纯数字（<%dx|0,0,%dz|-1>）
    mode = "slot";
    fb = parts.map((p) => { const m = p.match(/^%(\w+)\|(.+)$/); return m ? { name: m[1], fb: +m[2] } : { name: null, fb: Number(p) }; });
  } else if (pct.length === 1) {
    // 整向量参数：%n|0,0,1 / %c|.5,.9,.4（| 后整体是三分量兜底）
    const m = inner.match(/^%(\w+)\|(.+)$/);
    param = m ? m[1].trim() : parts[0].slice(1).split("|")[0].trim();
    mode = "vecparam";
    fb = (m ? m[2] : "").split(",").map(Number);
    r = fb[0] ?? r; g = fb[1] ?? g; b = fb[2] ?? b;
  } else {
    r = Number.isFinite(+parts[0]) ? +parts[0] : 1;
    g = Number.isFinite(+parts[1]) ? +parts[1] : 0.95;
    b = Number.isFinite(+parts[2]) ? +parts[2] : 0.7;
  }
  return { r, g, b, param, fb, mode };
}
function colorAt(token, params, out) {
  const t = token;
  if (t.mode === "slot") { // 槽位式：<%dx|0,0,%dz|-1>
    for (let i = 0; i < 3; i++) {
      const s = t.fb[i], v = s.name != null && params?.[s.name] != null ? +params[s.name] : s.fb;
      if (i === 0) out.r = v; else if (i === 1) out.g = v; else out.b = v;
    }
    return out;
  }
  if (t.mode === "vecparam" && params?.[t.param] != null) {
    const p = params[t.param];
    out.r = p.x ?? p[0] ?? t.fb[0]; out.g = p.y ?? p[1] ?? t.fb[1]; out.b = p.z ?? p[2] ?? t.fb[2];
    return out;
  }
  out.r = t.r; out.g = t.g; out.b = t.b; return out;
}
function parseCol(line) {
  const m = line.match(/col=([^\s]+)/);
  if (!m) return [{ r: 1, g: 0.95, b: 0.7, param: null, fb: null }, null];
  const segs = m[1].split(">").map((s) => s.trim()).filter(Boolean).map(parseColorToken);
  return [segs[0], segs[1] ?? null];
}

// ---- v= 速度表达式：sdir()*R | up(R) | <vec>*R，'+' 连接 ----
function parseVel(line) {
  const m = line.match(/v=([^\s]+)/);
  if (!m) return [{ kind: "sdir", mag: [0, 0], vec: null }]; // 没写 v= 的 ring/flash/trail 原地绽放
  const terms = [];
  for (const raw of m[1].split("+")) {
    const t = raw.trim();
    let kind = "sdir", mag = [1, 1], vec = null;
    if (t.startsWith("sdir()")) { kind = "sdir"; mag = range(t.slice(6).replace(/^\*/, ""), [1, 1]); }
    else if (t.startsWith("up(")) { kind = "up"; mag = range(t.slice(3, t.indexOf(")")), [1, 1]); }
    else if (t.startsWith("down(")) { kind = "down"; mag = range(t.slice(5, t.indexOf(")")), [1, 1]); }
    else if (t.startsWith("<")) {
      const close = t.indexOf(">");
      kind = "vec";
      vec = parseColorToken("<" + t.slice(1, close) + ">"); // 复用槽位/%解析
      mag = range(t.slice(close + 1).replace(/^\*/, ""), [1, 1]);
    }
    terms.push({ kind, mag, vec });
  }
  return terms;
}
const _v = { x: 0, y: 0, z: 0 };
function velAt(terms, params, out) {
  out.x = out.y = out.z = 0;
  for (const t of terms) {
    const k = rnd(t.mag[0], t.mag[1]);
    if (t.kind === "sdir") { // 球向随机方向
      const z = Math.random() * 2 - 1, ph = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      out.x += r * Math.cos(ph) * k; out.y += z * k; out.z += r * Math.sin(ph) * k;
    } else if (t.kind === "up") out.y += k;
    else if (t.kind === "down") out.y -= k;
    else {
      let vx, vy, vz;
      if (t.vec.mode === "vecparam") {
        const p = params?.[t.vec.param];
        if (p != null) { vx = p.x ?? p[0] ?? 0; vy = p.y ?? p[1] ?? 0; vz = p.z ?? p[2] ?? 0; }
        else { vx = t.vec.fb?.[0] ?? 0; vy = t.vec.fb?.[1] ?? 0; vz = t.vec.fb?.[2] ?? 0; }
      } else {
        const c = colorAt(t.vec, params, _v); vx = c.r; vy = c.g; vz = c.b;
      }
      out.x += vx * k; out.y += vy * k; out.z += vz * k;
    }
  }
  return out;
}

// ---- acc=：grav([*k]) / drag(k) / buoy(k) / curl(k) ----
function parseAcc(line) {
  const acc = { grav: 0, drag: 0, buoy: 0, curl: 0 };
  const m = line.match(/acc=([^\s]+)/);
  const src = m ? m[1] : "";
  for (const t of src.split("+")) {
    const g = t.match(/grav\(\)(?:\*([\d.]+))?/); if (g) acc.grav = GRAV * (g[1] != null ? +g[1] : 1);
    const d = t.match(/drag\(([\d.]+)\)/); if (d) acc.drag = +d[1];
    const b = t.match(/buoy\(([\d.]+)\)/); if (b) acc.buoy = +b[1];
    const c = t.match(/curl\(([\d.]+)\)/); if (c) acc.curl = +c[1];
  }
  if (!m) acc.drag = 1.2; // 没写 acc= 的老脚本默认轻阻力，避免粒子匀速穿屏
  return acc;
}

function parseLine(line) {
  const name = line.match(/^pop\s+(\w+)/);
  if (!name) return null;
  const burst = line.match(/burst=([\d.]+(?:\.\.[\d.]+)?)/);
  const rateM = line.match(/rate=\?mobile:([\d.]+)\|([\d.]+)/) || line.match(/rate=([\d.]+)/);
  let perSec = 0;
  if (rateM) perSec = rateM[2] != null ? (MOBILE() ? +rateM[1] : +rateM[2]) : +rateM[1];
  const life = range((line.match(/life=([\d.]+(?:\.\.[\d.]+)?)/) || [])[1], [0.3, 0.3]);
  const size = range((line.match(/size=([\d.]+(?:\.\.[\d.]+)?)/) || [])[1], [0.15, 0.15]);
  const aKeys = curve((line.match(/a=([^\s]+)/) || [])[1]) ?? [1, 0];
  const szM = line.match(/sz=\$size\*(?:\()?([^\s)]+)/);
  const szKeys = szM ? curve(szM[1]) : null;
  const spin = range((line.match(/spin=([^\s]+)/) || [])[1], [0, 0]);
  let rotMode = "none", rotKeys = null;
  if (/rot=\$age\*\$spin/.test(line)) rotMode = "spin";
  else if (/rot=spin\(/.test(line)) { rotMode = "const"; rotKeys = range((line.match(/rot=spin\(([\d.]+(?:\.\.[\d.]+)?)\)/) || [])[1], [0, 0]); }
  else if (/rot=/.test(line)) { rotMode = "init"; rotKeys = range((line.match(/rot=(-?[\d.]+(?:\.\.[\d.]+)?)/) || [])[1], [0, 0]); }
  const floorM = line.match(/floor=bounce\(([\d.]+)\)/);
  const growM = line.match(/grow=([\d.]+)/);
  const discM = line.match(/on=disc\(([\d.]+)\)/);
  const spriteM = line.match(/r=sprite\(([\w-]+)\s*,\s*(add|alpha)(?:\s*,\s*velocity\s*,\s*([\d.]+))?\)/);
  const lightM = line.match(/r=light\((<[^>]+>|hdr\([^)]+\))/);
  const [c0, c1] = lightM ? (() => { const c = parseColorToken(lightM[1]); return [c, { ...c }]; })() : parseCol(line);
  return {
    // P4-R6：pop 的名字（`pop fire` 里的 fire）。此前解析了却丢掉，导致 dump() 只能按
    // 「贴图格 + 混合」分桶，分不出「哪一层画的」。R5 §4.2 记的欠账就是这一条：
    // 像素口径数出来的「可数块」没法和「实际有多少颗粒子」对齐，所以不敢报「N 块 → M 块」。
    name: name[1],
    burst: burst ? range(burst[1]) : null,
    perSec,
    life, size,
    vel: parseVel(line),
    acc: parseAcc(line),
    c0, c1,
    aKeys, szKeys,
    spin, rotMode, rotKeys,
    floor: floorM ? +floorM[1] : null,
    grow: growM ? +growM[1] : 0,
    disc: discM ? +discM[1] : 0,
    tex: spriteM ? (TILE_OF[spriteM[1]] ?? 0) : 0,
    add: spriteM ? spriteM[2] === "add" : true,
    stretch: spriteM && spriteM[3] != null ? clamp(+spriteM[3] * 7, 0.18, 1) : 1, // sprite(...,velocity,w)：越细越拉长
    isLight: !!lightM,
  };
}

// ---------------- 图集：6 种精灵画在一张 canvas 上 ----------------
function atlasTexture() {
  const c = document.createElement("canvas");
  c.width = TILE * NTILES; c.height = TILE;
  const g = c.getContext("2d");
  const cx = (i) => i * TILE + TILE / 2;
  // 0 soft-disc：柔光圆
  let grd = g.createRadialGradient(cx(0), 32, 2, cx(0), 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.35, "rgba(255,255,255,0.55)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, TILE, TILE);
  // 1 ember：白热核心 + 四芒星闪光
  grd = g.createRadialGradient(cx(1), 32, 1, cx(1), 32, 30);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.22, "rgba(255,255,255,0.85)"); grd.addColorStop(0.55, "rgba(255,255,255,0.18)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(TILE, 0, TILE, TILE);
  g.save(); g.translate(cx(1), 32); g.fillStyle = "rgba(255,255,255,0.9)";
  for (const a of [0, Math.PI / 2]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, -30); g.lineTo(3.2, 0); g.lineTo(0, 30); g.lineTo(-3.2, 0); g.closePath(); g.fill(); g.restore(); }
  g.restore();
  // 2 flame-wisp：向上收的火舌
  grd = g.createRadialGradient(cx(2), 40, 2, cx(2), 40, 26);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.5, "rgba(255,255,255,0.45)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.beginPath(); g.ellipse(cx(2), 40, 17, 24, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(255,255,255,0.75)"; g.beginPath(); g.ellipse(cx(2), 30, 8, 16, 0, 0, Math.PI * 2); g.fill();
  // 3 smoke-puff：三团圆叠出的软烟团
  for (const [ox, oy, r, a] of [[-11, 6, 17, 0.5], [11, 7, 16, 0.5], [0, -6, 19, 0.65], [0, 4, 24, 0.55]]) {
    grd = g.createRadialGradient(cx(3) + ox, 32 + oy, 1, cx(3) + ox, 32 + oy, r);
    grd.addColorStop(0, `rgba(255,255,255,${a})`); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.fillRect(TILE * 3, 0, TILE, TILE);
  }
  // 4 shard：锐利碎片（菱形）
  g.fillStyle = "rgba(255,255,255,0.95)"; g.beginPath(); g.moveTo(cx(4), 6); g.lineTo(cx(4) + 13, 32); g.lineTo(cx(4) - 2, 58); g.lineTo(cx(4) - 13, 30); g.closePath(); g.fill();
  g.fillStyle = "rgba(255,255,255,0.5)"; g.beginPath(); g.moveTo(cx(4), 6); g.lineTo(cx(4) + 13, 32); g.lineTo(cx(4) - 2, 58); g.closePath(); g.fill();
  // 5 chip：粗颗粒碎屑
  g.fillStyle = "rgba(255,255,255,0.95)"; g.beginPath();
  g.moveTo(cx(5) - 16, 18); g.lineTo(cx(5) + 10, 12); g.lineTo(cx(5) + 17, 38); g.lineTo(cx(5) - 6, 50); g.lineTo(cx(5) - 18, 34); g.closePath(); g.fill();
  // 6 star：白色爆闪星芒（4 长芒 + 4 斜短芒 + 白热核心）
  g.save(); g.translate(cx(6), 32);
  grd = g.createRadialGradient(0, 0, 1, 0, 0, 11);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.55, "rgba(255,255,255,0.85)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.beginPath(); g.arc(0, 0, 11, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(255,255,255,0.95)";
  for (const [a, len, hw] of [[0, 30, 3], [Math.PI / 2, 30, 3], [Math.PI, 30, 3], [Math.PI * 1.5, 30, 3], [Math.PI / 4, 18, 2.2], [Math.PI * 0.75, 18, 2.2], [Math.PI * 1.25, 18, 2.2], [Math.PI * 1.75, 18, 2.2]]) {
    g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, -hw); g.lineTo(len, 0); g.lineTo(0, hw); g.closePath(); g.fill(); g.restore();
  }
  g.restore();
  // 7 ring：细描边圆环（billboard 冲击环，柔边）。R3：环带从 40-60% 收到 45.5-54.5% —— 「细冲击环」
  //
  // ===== P4-R9：只收窄**软晕**，环带本身一个数字都没动 =====
  // 归因（B1，R7 §2.5 / R8 §1.2 已实测，不是本轮猜的）：在两个宽屏画幅的全开帧里，
  // `ring` 是唯一能靠留一法把 `fire` 的可辨率拉回 1.000 的层。几何上：环带半径 ≈36px、
  // 而 96ms 时火花质心离接触点 40px —— **环带正压在火花上**。
  // 真正埋人的不是那条 1.35 纹素的环带，而是**环带两侧各 6.825 纹素的斜坡**：
  // 本轮用黑源台架实测（docs/shots/p4-r9/ring/*，size=1.5 那一档，aOut=74px ⇒ 2.48px/纹素）：
  //   内侧斜坡 r=38→55px（17px，α 0→0.99）、环带 r=55~59px、外侧斜坡 r=59→77px（18px，α 0.99→0）。
  // 折回 SPARK 真实尺寸（96ms 时 aOut≈48px）就是**每侧 ≈10.9px 的软晕**，与 R8 记的「~12px」吻合。
  // 而火花质心 40px 正落在**外侧斜坡的中段**，那里的 α ≈ 0.70 —— 也就是说火花不是被「一点薄雾」
  // 盖住的，是被一片**近乎不透明的琥珀色**盖住的：换成替换式混合之后，局部背景被抬成同一片琥珀，
  // top-hat 局部对比被自己人抹掉（R8 §1.2 失败二的实测结论）。
  //
  // 改法（**只动贴图**）：环带的半径（0.455/0.545 ⇒ 纹素 21.825~23.175）与峰值 α（0.95）逐位保留，
  // 渐变的定义区间（15→30）也逐位保留；只**把两侧斜坡从 6.825 纹素截到 1.5 纹素**
  // （新增 0.355 与 0.645 两个 α=0 的色标，把斜坡掐断，后面全是 0）。
  // 为什么不调 SPARK 的 size/a/life/曲线、不动 shock()：这两条路 R8 都实测证伪了 ——
  //   ① 放大环（1.5→3.0）时贴图环带宽度是半径的固定比例 ⇒ 按比例同步加粗，手机档变成盖住接触点的白甜甜圈；
  //   ② 只调层序不动贴图 ⇒ 环的软晕仍把火花周围的底色抬成同色，桌面全开仍只有 0.538。
  // 代价（实测记录在 docs/logs/P4-r9.md）：环的总墨量从 167.3 降到 52.2（-69%），
  //   环带峰值亮度与半径不变，视觉上从「一圈带毛边的光环」变成「一条清晰的细环」。
  // 不引入同类问题的理由：全 fx 层**没有任何对象写深度**（Points 与 7 个 shock mesh 全是
  //   `depthWrite:false`），所以 fx 内部结构性地不存在 polygonOffset/z-fighting；
  //   收窄只是让更多片元落到 FRAG 的 `if (a < 0.02) discard` 之后，而 discard 不写深度。
  grd = g.createRadialGradient(cx(7), 32, 15, cx(7), 32, 30);
  grd.addColorStop(0,     "rgba(255,255,255,0)");      // 纹素 ≤15：全透明（未改）
  grd.addColorStop(0.355, "rgba(255,255,255,0)");      // P4-R9 新增：纹素 20.325 —— 内侧斜坡到此掐断
  grd.addColorStop(0.455, "rgba(255,255,255,0.95)");  // 纹素 21.825（未改）
  grd.addColorStop(0.545, "rgba(255,255,255,0.95)");  // 纹素 23.175（未改）
  grd.addColorStop(0.645, "rgba(255,255,255,0)");      // P4-R9 新增：纹素 24.675 —— 外侧斜坡到此掐断
  grd.addColorStop(1,     "rgba(255,255,255,0)");      // 纹素 30（未改）
  g.fillStyle = grd; g.beginPath(); g.arc(cx(7), 32, 30, 0, Math.PI * 2); g.fill();
  // 8 heat-core（R4 平顶盘 → **R5 四段热核**）：暖色阶烘进贴图，alpha 半径 46% 内恒 1。
  //   存在的理由与 R4 相同（普通混合是替换，能把「全白剪影」换成饱和暖色；加色做不到），
  //   R5 补的是 critic 实测的「真实峰值帧上零暖芯、S=0.000」：色相必须由贴图自己带，
  //   靠顶点色乘一个白贴图永远只会得到「更白」，不会得到「暖」。
  grd = g.createRadialGradient(cx(8), 32, 0.5, cx(8), 32, 31.5);
  grd.addColorStop(0.00, "rgba(255,249,220,1)");
  grd.addColorStop(0.18, "rgba(255,243,196,1)");
  grd.addColorStop(0.34, "rgba(255,210,74,1)");
  grd.addColorStop(0.55, "rgba(255,183,51,1)");
  grd.addColorStop(0.70, "rgba(255,138,43,1)");
  grd.addColorStop(0.85, "rgba(255,255,255,0.55)");
  grd.addColorStop(0.93, "rgba(255,220,150,0.22)");
  grd.addColorStop(1.00, "rgba(255,200,120,0)");
  g.fillStyle = grd; g.beginPath(); g.arc(cx(8), 32, 31.5, 0, Math.PI * 2); g.fill();
  // 9 scorch（R5 新增）：**甜甜圈**暗环 + 暗池。
  //   中心 22% 透明（让热核透出来）→ 34%~46% 不透明（紧贴热核的**暗描边**）→
  //   62%~80% 半透明（压暗地面的暗池）→ 100% 归零。
  //   实心盘会被坐在它上面的热核整个盖住（实测），明度层级拉不开；挖空中心才有「亮核 + 暗环」。
  grd = g.createRadialGradient(cx(9), 32, 0.5, cx(9), 32, 31.5);
  grd.addColorStop(0.00, "rgba(255,255,255,0)");
  grd.addColorStop(0.10, "rgba(255,255,255,0)");
  grd.addColorStop(0.20, "rgba(255,255,255,0.62)");
  grd.addColorStop(0.40, "rgba(255,255,255,0.95)");
  grd.addColorStop(0.62, "rgba(255,255,255,0.85)");
  grd.addColorStop(0.84, "rgba(255,255,255,0.32)");
  grd.addColorStop(1.00, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.beginPath(); g.arc(cx(9), 32, 31.5, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// shock 中心白色爆闪的独立高清星芒贴图（128px，billboard sprite 用）
function starTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  g.translate(64, 64);
  let grd = g.createRadialGradient(0, 0, 2, 0, 0, 22);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.55, "rgba(255,255,255,0.85)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(255,255,255,0.95)";
  for (const [a, len, hw] of [[0, 60, 5], [Math.PI / 2, 60, 5], [Math.PI, 60, 5], [Math.PI * 1.5, 60, 5], [Math.PI / 4, 34, 3.4], [Math.PI * 0.75, 34, 3.4], [Math.PI * 1.25, 34, 3.4], [Math.PI * 1.75, 34, 3.4]]) {
    g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, -hw); g.lineTo(len, 0); g.lineTo(0, hw); g.closePath(); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// R5：接触点脚下的**暗环 + 暗池**（平铺在地面上的贴片，投影上是透视压扁的椭圆）。
// 形状是**甜甜圈**而不是实心盘：中心 22% 透明（让热核透出来），22%~45% 是紧贴热核的那圈
// **暗描边**，45%~75% 是压暗地面的暗池，75%~100% 羽化归零。
// 为什么必须是甜甜圈：先做成实心盘时，热核（~56px）整个坐在暗盘上，暗池被盖得只剩边缘，
// 20px 核心窗与它周围 12~30px 的「脚下」量出来还是一片 V=1.0 的白（实测 a000 全白 70px）。
// 挖空中心之后，核心窗里是**白针尖+饱和琥珀**，紧贴它的一圈是暗的，脚下才是暗池 ——
// 明度层级这才拉得开（ΔV_core 的数学上限本来只有 0.08，见 TILE 注释）。
function scorchTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 1, 64, 64, 62);
  const STOPS = [[0.0, 0.0], [0.1, 0.0], [0.2, 0.62], [0.4, 0.95], [0.62, 0.85], [0.84, 0.32], [1.0, 0.0]];
  for (const [p, a] of STOPS) grd.addColorStop(p, "rgba(255,255,255," + a + ")");
  g.fillStyle = grd; g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const VERT = `
  attribute float aSize; attribute float aAlpha; attribute float aRot; attribute float aTile; attribute float aStretch;
  uniform float uPx;
  varying vec3 vColor; varying float vAlpha; varying float vRot; varying float vTile; varying float vStretch;
  void main() {
    vColor = color; vAlpha = aAlpha; vRot = aRot; vTile = aTile; vStretch = aStretch;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = max(1.5, aSize * uPx / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = `
  uniform sampler2D uTex;
  varying vec3 vColor; varying float vAlpha; varying float vRot; varying float vTile; varying float vStretch;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float c = cos(vRot), s = sin(vRot);
    uv = mat2(c, -s, s, c) * uv;
    uv.y *= vStretch;
    uv += 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
    vec4 t = texture2D(uTex, vec2((vTile + uv.x) / ${NTILES}.0, uv.y));
    float a = t.a * vAlpha;
    if (a < 0.02) discard;
    // R3 修正（粒子发灰发黑的真根因）：图集是 canvas 2D 画的，存的是**预乘 alpha** 的像素；
    //   而贴图被标成 SRGBColorSpace，采样时 GPU 会把 rgb 从 sRGB 转到线性、**alpha 不转**。
    //   于是 R2 那句 t.rgb / t.a 的「还原」是在拿线性值去除 sRGB 域的 alpha：a=0.5 时算出 0.43、
    //   a=0.1 时算出 0.1 —— 越靠边越被压向 0，整颗粒子塌成黑斑（实测 darkest=(18,0,6)）。
    //   正确做法就是别还原：预乘像素直接乘颜色、按 (ONE, 1-SRC_ALPHA) 混合（材质 premultipliedAlpha）。
    gl_FragColor = vec4(vColor * t.rgb, a);
  }`;

function makeSystem(tex, blending, maxN, order) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(maxN * 3), col = new Float32Array(maxN * 3);
  const size = new Float32Array(maxN), alpha = new Float32Array(maxN), rot = new Float32Array(maxN), tile = new Float32Array(maxN), stretch = new Float32Array(maxN);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute("aRot", new THREE.BufferAttribute(rot, 1));
  geo.setAttribute("aTile", new THREE.BufferAttribute(tile, 1));
  geo.setAttribute("aStretch", new THREE.BufferAttribute(stretch, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex }, uPx: { value: (typeof innerHeight === "number" ? innerHeight : 800) * 3 } },
    vertexShader: VERT, fragmentShader: FRAG,
    // 预乘 alpha 输出（FRAG 直接吐 vColor*t.rgb），所以混合方程要走 (ONE, 1-SRC_ALPHA)：
    //   NormalBlending + premultipliedAlpha → (ONE, 1-SRC_ALPHA)；AdditiveBlending + premultipliedAlpha → (ONE, ONE)。
    //   不开这个开关时 three.js 用 (SRC_ALPHA, …) 再乘一次 alpha，粒子在亮底上又暗一档。
    transparent: true, depthWrite: false, blending, vertexColors: true, premultipliedAlpha: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = order;
  return { geo, mat, points, pos, col, size, alpha, rot, tile, stretch, maxN, parts: [] };
}

export function createFx(scene) {
  const tex = atlasTexture();
  const starTex = starTexture();
  const scorchTex = scorchTexture();
  const mobile = MOBILE();
  const sysAdd = makeSystem(tex, THREE.AdditiveBlending, mobile ? 260 : MAX_ADD, 3);
  const sysAlpha = makeSystem(tex, THREE.NormalBlending, mobile ? 180 : MAX_ALPHA, 2);
  scene.add(sysAdd.points); scene.add(sysAlpha.points);
  const rings = [];
  // R3：外环保留较厚的金环（慢扩散、有体量），内环改成**细**环（0.955-1.0）并炸得更快 ——
  // 盲评要的「一圈快速扩张消散的细冲击环」原来被 0.9-1.0 那圈厚环顶掉了。
  const ringGeo = new THREE.RingGeometry(0.86, 1, 48);
  const innerGeo = new THREE.RingGeometry(0.955, 1, 64);
  // R5：暗描边环（critic：「环内侧加 #1B2A38 α0.35 宽 3px 暗描边，靠明暗对比读出而不是靠亮度」）。
  //   0.845~0.9 的窄带贴在亮环**内侧**，用**普通混合**的深蓝灰画 —— 加色永远只会更亮，做不出暗边。
  //   于是环在屏上读成「暗3px → 亮环 → 路面」的明暗翻转，而不是压在近白跑道上的一条均匀白带。
  const shadeGeo = new THREE.RingGeometry(0.845, 0.905, 64);
  const clock = { t: 0 };
  let lastDt = 0;

  function push(sys, p) {
    if (sys.parts.length >= sys.maxN) sys.parts.shift(); // 满了丢最老的，保帧率
    sys.parts.push(p);
  }

  function freeRing(r) {
    for (const m of [r.mesh, r.inner, r.star, r.corona, r.shade, r.scorch, r.echo]) { if (!m) continue; m.removeFromParent(); m.material.dispose(); } // star/scorch 贴图共享，只弃材质
  }

  function spawn(position, spec, params, count) {
    const n = count ?? (spec.burst ? Math.max(1, Math.round(rnd(spec.burst[0], spec.burst[1]))) : 1);
    const mob = mobile ? 0.6 : 1; // 手机端爆发量 6 折
    const total = spec.burst ? Math.max(1, Math.round(n * mob)) : n;
    for (let i = 0; i < total; i++) {
      const vel = velAt(spec.vel, params, { x: 0, y: 0, z: 0 });
      const dr = spec.disc ? Math.sqrt(Math.random()) * spec.disc : 0;
      const da = Math.random() * Math.PI * 2;
      const c0 = colorAt(spec.c0, params, { r: 0, g: 0, b: 0 });
      const c1 = spec.c1 ? colorAt(spec.c1, params, { r: 0, g: 0, b: 0 }) : c0;
      push(spec.add ? sysAdd : sysAlpha, {
        x: position.x + Math.cos(da) * dr, y: (position.y || 0) + Math.sin(da) * dr * 0.35, z: position.z + Math.sin(da) * dr,
        vx: vel.x, vy: vel.y, vz: vel.z,
        life: rnd(spec.life[0], spec.life[1]), age: 0,
        size: spec.isLight ? rnd(2.2, 3.2) : rnd(spec.size[0], spec.size[1]),
        r0: c0.r, g0: c0.g, b0: c0.b, r1: c1.r, g1: c1.g, b1: c1.b,
        aKeys: spec.aKeys, szKeys: spec.szKeys,
        grav: spec.acc.grav, drag: spec.acc.drag, buoy: spec.acc.buoy, curl: spec.acc.curl,
        floor: spec.floor, tex: spec.tex,
        pop: spec.name || "?",           // P4-R6：带着 pop 名走，dump() 才能按层报数
        grow: spec.grow,
        spin: spec.rotMode === "spin" ? rnd(spec.spin[0], spec.spin[1]) : spec.rotMode === "const" ? rnd(spec.rotKeys[0], spec.rotKeys[1]) : 0,
        rot: spec.rotMode === "init" ? rnd(spec.rotKeys[0], spec.rotKeys[1]) : Math.random() * Math.PI * 2,
        stretch: spec.stretch < 1 ? spec.stretch : 1,
      });
    }
  }

  function stepSys(sys, dt) {
    const P = sys.parts;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.age += dt;
      if (p.age >= p.life) { P.splice(i, 1); continue; }
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.vy += (p.grav + p.buoy) * dt;
      if (p.curl) { const s = p.curl * dt * 2.2; p.vx += (Math.random() - 0.5) * s; p.vy += (Math.random() - 0.5) * s; p.vz += (Math.random() - 0.5) * s; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor != null && p.y < 0 && p.vy < 0) { // 地板弹跳：落点微抬 0.02 免得闪面
        p.y = 0.02; p.vy = -p.vy * p.floor; p.vx *= 0.78; p.vz *= 0.78; p.spin *= 0.7;
        if (p.vy < 0.35) { p.vy = 0; p.floor = null; }
      }
      p.rot += p.spin * dt;
      if (p.stretch < 1) { // 拖尾拉伸：长轴对齐屏幕上的速度方向（俯视相机近似：屏幕右=+x，屏幕上=-z）
        const sx = p.vx, sy = -(p.vz * 0.95 + p.vy * 0.3);
        if (sx * sx + sy * sy > 0.01) p.rot = Math.PI / 2 - Math.atan2(sy, sx);
      }
    }
    const N = Math.min(P.length, sys.maxN);
    // P4-R7 隔离：w 是**紧凑写入下标**。isoSpec 为 null 时 `continue` 永不触发 ⇒ w===i
    // ⇒ 写下的每个数字与改前逐位相同（这条是本开关「默认路径零变化」的全部依据）。
    const iso = isoSpec;
    let w = 0;
    for (let i = 0; i < N; i++) {
      const p = P[i];
      if (iso !== null && !isoAllows(p.pop || "?")) continue;   // 隔离模式：这一层不画，也不占绘制槽
      const u = p.age / p.life;
      const sz = sampleCurve(p.szKeys, u), al = sampleCurve(p.aKeys, u);
      sys.pos[w * 3] = p.x; sys.pos[w * 3 + 1] = p.y; sys.pos[w * 3 + 2] = p.z;
      sys.col[w * 3] = p.r0 + (p.r1 - p.r0) * u; sys.col[w * 3 + 1] = p.g0 + (p.g1 - p.g0) * u; sys.col[w * 3 + 2] = p.b0 + (p.b1 - p.b0) * u;
      sys.size[w] = Math.max(0.015, p.size * (sz ?? 1) * (p.grow ? popIn(p.age, p.grow) : 1));
      sys.alpha[w] = clamp(al, 0, 1);
      sys.rot[w] = p.rot;
      sys.tile[w] = p.tex;
      sys.stretch[w] = p.stretch;
      w++;
    }
    sys.geo.setDrawRange(0, w);
    for (const k of ["position", "color", "aSize", "aAlpha", "aRot", "aTile", "aStretch"]) sys.geo.attributes[k].needsUpdate = true;
    if (typeof innerHeight === "number") sys.mat.uniforms.uPx.value = innerHeight * 3;
  }

  const api = {
    // 调试钩子（window.__bh 同款模式，测试基建用）：活体粒子数 / 冲击环数
    stats: () => ({ add: sysAdd.parts.length, alpha: sysAlpha.parts.length, rings: rings.length, drawAdd: sysAdd.geo.drawRange.count, drawAlpha: sysAlpha.geo.drawRange.count }),
    // ---- P4-R7：逐 pop 隔离渲染的开关面（默认关；`?fxiso=` 或这个 API 打开）----
    //   __fx.iso.get()                 → 当前过滤器（null = 全画）
    //   __fx.iso.set(["fire"])         → 只画 fire 这一层（紧凑重排 + drawRange 收紧）
    //   __fx.iso.set(["-trail","-glint"])→ 全画，但这两层不画（数组里带 `-` 前缀自动走黑名单）
    //   __fx.iso.set("-trail,-glint")  → 同上，字符串写法
    //   __fx.iso.set(null) / .off()    → 回到默认路径
    //   __fx.iso.layers()              → 当前能命名的层（活体 pop 名 + 7 个 shock:* 层）
    // 注意：**改完过滤器要 `__fx.step(0)` 一次**（或等一帧）缓冲才会重排。
    iso: {
      get: () => isoDescribe(isoSpec),
      set: (names) => {
        if (names == null) { isoSpec = null; return null; }
        const arr = (Array.isArray(names) ? names : String(names).split(",")).map((t) => String(t).trim()).filter(Boolean);
        if (!arr.length) { isoSpec = null; return null; }
        // 数组里出现 "-x" 就按黑名单解释，免得 set(["-trail"]) 被当成「只画一个叫 -trail 的层」（那会一层都不画）
        isoSpec = arr.some((n) => n.startsWith("-")) ? parseIsoSpec(arr.join(",")) : { in: new Set(arr) };
        return isoDescribe(isoSpec);
      },
      off: () => { isoSpec = null; return null; },
      /** 逐层排除（取证时最常用）：把 L 之外的全关掉。 */
      only: (name) => { isoSpec = { in: new Set([name]) }; return isoDescribe(isoSpec); },
      without: (...names) => { isoSpec = { out: new Set(names.flat()) }; return isoDescribe(isoSpec); },
      layers: () => {
        const s = new Set(SHOCK_LAYERS);
        for (const sys of [sysAdd, sysAlpha]) for (const p of sys.parts) s.add(p.pop || "?");
        return [...s].sort();
      },
      drawn: () => ({
        add: sysAdd.geo.drawRange.count, alpha: sysAlpha.geo.drawRange.count,
        liveAdd: sysAdd.parts.length, liveAlpha: sysAlpha.parts.length,
        rings: rings.length,
        ringVisible: rings.map((r) => ({ scorch: r.scorch.visible, shade: r.shade.visible, mesh: r.mesh.visible, echo: r.echo.visible, inner: r.inner.visible, star: r.star.visible, corona: r.corona.visible })),
      }),
      /**
       * **决定这一次渲染结果的 GPU 侧状态**的指纹（两个 Points 的 drawRange + 全部逐粒子属性，
       * 加上每枚冲击波 7 个 mesh 的 visible/scale/opacity）。只读。
       * 为什么要有它：像素差分会被 DOM HUD 污染（连击读数、金币计数器、toast 都在动 ——
       * R6 §1.3 实测 A/A 差 1.9~3.1 万像素），而指纹**与 HUD 无关**：
       * 「扫描前后指纹相同」= 渲染输入逐位相同，这是「默认路径零变化」这条硬要求的**无噪声**证据。
       */
      fingerprint: () => {
        const hsh = (x) => { x = (x ^ 61) ^ (x >>> 16); x = x + (x << 3); x = x ^ (x >>> 4); x = Math.imul(x, 0x27d4eb2d); x = x ^ (x >>> 15); return x >>> 0; };
        let a = 2166136261 >>> 0;
        const mix = (v) => { a = hsh((a ^ (Math.round(v * 1e5) | 0)) >>> 0); };
        for (const sys of [sysAdd, sysAlpha]) {
          const n = sys.geo.drawRange.count; mix(n);
          for (let i = 0; i < n; i++) {
            mix(sys.pos[i * 3]); mix(sys.pos[i * 3 + 1]); mix(sys.pos[i * 3 + 2]);
            mix(sys.col[i * 3]); mix(sys.col[i * 3 + 1]); mix(sys.col[i * 3 + 2]);
            mix(sys.size[i]); mix(sys.alpha[i]); mix(sys.rot[i]); mix(sys.tile[i]); mix(sys.stretch[i]);
          }
        }
        for (const r of rings) {
          mix(r.age); mix(r.power);
          for (const m of [r.scorch, r.shade, r.mesh, r.echo, r.inner, r.star, r.corona]) {
            if (!m) { mix(-1); continue; }
            mix(m.visible ? 1 : 0); mix(m.scale.x); mix(m.scale.y); mix(m.material.opacity);
          }
        }
        return a >>> 0;
      },
    },
    // R5 取证钩子：活体粒子按「贴图格 + 混合」分桶统计（含各自的世界尺寸）。
    // 为什么需要：峰值帧上肉眼看到一大团白，说不清是哪一层画的；
    // 这一条把「谁画的、多大、什么贴图、加色还是 alpha」直接列出来（docs/shots/p4-r5/peak/*/fxdump.json）。
    dump: () => {
      const bucket = (sys, kind) => {
        const b = {};
        for (const p of sys.parts) {
          const k = `${kind}#${p.tex}`;
          if (!b[k]) b[k] = { n: 0, sizeMin: 1e9, sizeMax: 0, ageMin: 1e9, ageMax: 0, col0: [+p.r0.toFixed(2), +p.g0.toFixed(2), +p.b0.toFixed(2)] };
          const e = b[k];
          e.n++; e.sizeMin = Math.min(e.sizeMin, p.size); e.sizeMax = Math.max(e.sizeMax, p.size);
          e.ageMin = Math.min(e.ageMin, p.age); e.ageMax = Math.max(e.ageMax, p.age);
        }
        for (const k of Object.keys(b)) { const e = b[k]; e.sizeMin = +e.sizeMin.toFixed(3); e.sizeMax = +e.sizeMax.toFixed(3); e.ageMin = +e.ageMin.toFixed(3); e.ageMax = +e.ageMax.toFixed(3); }
        return b;
      };
      // ---- P4-R6：按 **pop 名** 分桶（可数性口径的另一半）----
      // 为什么必须按 pop 名：按「贴图格 + 混合」分桶时，球的拖尾（soft-disc / alpha）和
      // 命中自己的 alpha 粒子混在同一格里，像素口径数出来的「可数块」没法归因到某一层。
      // 按 pop 名分桶之后，「屏上数出 k 块」与「盘上这一刻真的有 m 颗 fire」就是可以对照的两个数，
      // **两者的比值就是像素口径的偏差**（R5 §4.2 缺的正是这个对照）。
      const byPop = (sys) => {
        const b = {};
        for (const p of sys.parts) {
          const k = p.pop || "?";
          if (!b[k]) b[k] = { n: 0, sizeMin: 1e9, sizeMax: 0, ageMin: 1e9, ageMax: 0, tex: p.tex, add: sys === sysAdd, stretch: +p.stretch.toFixed(2) };
          const e = b[k];
          e.n++; e.sizeMin = Math.min(e.sizeMin, p.size); e.sizeMax = Math.max(e.sizeMax, p.size);
          e.ageMin = Math.min(e.ageMin, p.age); e.ageMax = Math.max(e.ageMax, p.age);
        }
        for (const k of Object.keys(b)) { const e = b[k]; e.sizeMin = +e.sizeMin.toFixed(3); e.sizeMax = +e.sizeMax.toFixed(3); e.ageMin = +e.ageMin.toFixed(3); e.ageMax = +e.ageMax.toFixed(3); }
        return b;
      };
      return {
        tiles: { 0: "soft-disc", 1: "ember", 2: "flame-wisp", 3: "smoke-puff", 4: "shard", 5: "chip", 6: "star", 7: "ring", 8: "heat-core", 9: "scorch" },
        add: bucket(sysAdd, "add"), alpha: bucket(sysAlpha, "alpha"),
        // P4-R6 新增：按 pop 名的活体清单（种子脚本里的 `pop <名字>` 就是键）
        pops: { ...byPop(sysAdd), ...byPop(sysAlpha) },
        popTotal: sysAdd.parts.length + sysAlpha.parts.length,
        // P4-R6 新增：**逐颗**活体粒子的世界坐标 / 尺寸 / 年龄 / 颜色。
        // 为什么需要：像素口径数出来的「可数块」只能给出一个数，没法回答
        // 「盘上真有 N 颗火花，其中几颗在屏上真的和周围背景分得开」。
        // 有了这份清单，取证侧可以把每颗粒子投影到屏幕、采样它位置的局部对比度，
        // 于是「数出来的块数」与「实际有几颗、其中几颗可辨」就是两个可以对照的数。
        particles: [
          ...sysAdd.parts.map((p) => ({ p, add: 1 })),
          ...sysAlpha.parts.map((p) => ({ p, add: 0 })),
        ].slice(0, 600).map(({ p, add }) => ({
          pop: p.pop || "?", x: +p.x.toFixed(4), y: +p.y.toFixed(4), z: +p.z.toFixed(4),
          size: +p.size.toFixed(4), age: +p.age.toFixed(4), life: +p.life.toFixed(4),
          u: +(p.age / p.life).toFixed(3), add, tex: p.tex, stretch: +p.stretch.toFixed(2),
        })),
        rings: rings.map((r) => ({ age: +r.age.toFixed(3), life: +r.life.toFixed(3), power: r.power, meshScale: +r.mesh.scale.x.toFixed(3), meshOpacity: +r.mesh.material.opacity.toFixed(3), innerScale: +r.inner.scale.x.toFixed(3), starScale: +r.star.scale.x.toFixed(3), coronaScale: +r.corona.scale.x.toFixed(3), scorchScale: +r.scorch.scale.x.toFixed(3), scorchOpacity: +r.scorch.material.opacity.toFixed(3), shadeScale: +r.shade.scale.x.toFixed(3), shadeOpacity: +r.shade.material.opacity.toFixed(3), echoScale: +r.echo.scale.x.toFixed(3) })),
      };
    },
    // R3 取证钩子：活体粒子的「年龄总和」+ **本帧 step 真正吃到的 dt**。
    // 靶子④的验收口径：顿帧帧上 lastDt 必须是 0（= fx.step(dt*ctx.timeScale()) 生效了），
    // 且 ageSum 一帧不变。world.js 改之前 lastDt 是未缩放的 real，顿帧期间照常 >0。
    probe: () => {
      let ageSum = 0, maxAge = 0, n = 0, ringAge = 0;
      for (const sys of [sysAdd, sysAlpha]) for (const p of sys.parts) { ageSum += p.age; if (p.age > maxAge) maxAge = p.age; n++; }
      for (const r of rings) ringAge += r.age;
      return { n, ageSum: +ageSum.toFixed(4), maxAge: +maxAge.toFixed(4), ringAge: +ringAge.toFixed(4), rings: rings.length, lastDt: +lastDt.toFixed(5) };
    },
    burst(position, script, params) {
      for (const pop of fxOf(script)) if (pop.burst) spawn(position, pop, params);
    },
    trail(position, script, dt, params) {
      for (const pop of fxOf(script)) {
        if (!pop.perSec) continue;
        const n = pop.perSec * dt * (mobile ? 0.6 : 1);
        const whole = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
        for (let i = 0; i < whole; i++) spawn(position, pop, params ?? null, 1);
      }
    },
    // 冲击波 R2：外环（金色慢扩散）+ 内环（纯白快速碎裂）+ 中心 1 帧白色爆闪星（billboard）
    // R3：① 内环改细环、寿命再压到 0.32 寿命内炸完 ② 白色爆闪改成「前 30% 满亮、之后骤落」的
    //      1-2 帧白闪（0.075s，60fps 下 4-5 帧，比 R2 的 0.1s 更像一记拍击）③ 同位置旧环就地退役，
    //      防连撞时同心环叠成「声呐纹」（R2 遗留风险，R3 让每次命中都发环之后更必须收）。
    // R4 靶子①（盲评：「全白单色无暖核，像矢量图元」）：中心不再是**一张白星**，而是三件套：
    //   core   —— 过曝白针尖，尺寸砍到 R3 的 0.5 倍（0.755m→0.41m，白芯直径 25px→13px）
    //   corona —— **加色琥珀日冕**，比 core 大 ~2.5 倍、活得久一倍。它只负责把边缘推亮，不定色
    //             （加色在近白底上永远只会更白，定色必须靠 game.js 里那层 alpha 混合的 `heat`）
    //   inner  —— 内环从纯白 0xffffff 改暖白 0xfff0cc
    // 顺序：加色日冕（renderOrder 4）叠在 alpha 热体（renderOrder 2）与加色粒子（3）之上，
    // 于是读出来是「白针尖 → 琥珀热体 → 暖橙日冕消散」的三段温度层次。
    //
    // ===== P4-R5：把明度层级拉开（critic 实测 白核 ΔV +0.075 / 环 ΔV +0.024~0.030）=====
    // 【物理前提，先说清楚，否则后面全是白忙】跑道地砖 V≈0.92，白核 V 封顶 1.0，
    //   所以「把白核调得更亮」这条路 ΔV 的**数学上限只有 0.08**。R4 之前三轮全在调这条死路。
    //   唯一能拉开的是**把脚下压暗**，也就是这一版新加的 scorch 暗池。
    // 改动清单：
    //   scorch —— 接触点脚下铺一张软边深色椭圆（普通混合 + 深蓝灰 #0d1a2b）。
    //             脚下 V 从 0.92 掉到 ~0.45，白核与脚下的 ΔV 才有 0.5 量级。
    //             它同时是「环内侧暗描边」的底 —— 环压在暗池上才读得出来。
    //   shade  —— 亮环**内侧**一圈 #1B2A38 α0.35 的窄带（普通混合）。critic 指定的暗描边。
    //   echo   —— 慢一拍、同心、更淡的第二圈：给环一个「拖尾残影」，并让环有前后速度差。
    //   速度衰减 —— 外环的扩散曲线从二次 ease-out 改成**三次**（起手快、尾巴长），
    //             环的瞬时速度 ds/dt ∝ (1-u)^2 才是真正在衰减，而不是匀速画一个白带。
    shock(position, intensity = 0.4) {
      const px = position.x, pz = position.z;
      for (let i = rings.length - 1; i >= 0; i--) {           // 同一处 0.18s 内再来一发：旧的直接退场
        const r = rings[i];
        if (r.age < 0.18 && (r.x - px) ** 2 + (r.z - pz) ** 2 < 1.1) { freeRing(r); rings.splice(i, 1); }
      }
      while (rings.length >= (mobile ? 8 : 16)) freeRing(rings.shift()); // 连撞洪峰：丢最老的冲击保帧率
      const py = (position.y || 0.2) + 0.05;
      const mkRing = (geo, color, op, blending) => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(position.x, py, position.z);
        scene.add(m);
        return m;
      };
      const mkStar = (color) => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.position.set(position.x, py + 0.3, position.z);
        sp.scale.setScalar(0.01);
        scene.add(sp);
        return sp;
      };
      // 暗池：平铺在 y=py 的地面上（rotation.x=-90° ⇒ 投影上被俯角压扁成椭圆，正好是「地面的坑」）
      const mkScorch = () => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: scorchTex, color: 0x0d1a2b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.NormalBlending }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(position.x, py - 0.04, position.z);
        m.scale.setScalar(0.01);
        m.renderOrder = 1.6;   // 压在 alpha 粒子(2)与加色粒子(3)之下、热体之下
        scene.add(m);
        return m;
      };
      const scorch = mkScorch();
      const shade = mkRing(shadeGeo, 0x1b2a38, 0.35, THREE.NormalBlending);   // 环内侧暗描边
      shade.renderOrder = 1.7;
      const mesh = mkRing(ringGeo, 0xffc257, 0.8, THREE.AdditiveBlending);   // R4：更暖的金环
      const echo = mkRing(innerGeo, 0xffe6ad, 0.34, THREE.AdditiveBlending);  // R5：慢一拍的残影圈
      const inner = mkRing(innerGeo, 0xfff0cc, 0.95, THREE.AdditiveBlending);
      const star = mkStar(0xffffff);                      // 白针尖
      const corona = mkStar(0xff8a1e);                    // R4 新增：琥珀日冕
      corona.renderOrder = 3.5;                           // 在加色粒子(3)之上、core(4)之下
      rings.push({ scorch, shade, echo, mesh, inner, star, corona, x: px, z: pz, age: 0, life: 0.34 + intensity * 0.18, power: intensity });
    },
    step(dt) {
      lastDt = dt; // R3 取证：记下这一帧 fx 真正吃到的缩放后 dt（顿帧时必须是 0）
      clock.t += dt;
      stepSys(sysAdd, dt);
      stepSys(sysAlpha, dt);
      // P4-R7 隔离：冲击波那 7 个 mesh 各算一层。isoAllows 为 null 时恒 true，
      // 于是下面每一处 `X && ok` 都退化成 `X` —— 默认路径的 visible 赋值逐位不变。
      const ok = isoAllows;
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.age += dt;
        const u = r.age / r.life;
        if (u >= 1) {
          freeRing(r);
          rings.splice(i, 1); continue;
        }
        // ---- R5 暗环 + 暗池：明度层级拉不开的唯一出路是**把脚下压暗** ----
        // 尺寸**头 0.07s 铺满**：暗池的职责是在第一帧就把脚下压下去；慢铺会输给怪物那 0.05s
        // 的全白剪影（怪物 0.84m ≈ 55px，铺满时暗池 ~4.2m，慢铺的第一帧只有 1.5m，
        // 正好整个躲在怪物剪影里，一像素都看不见 —— 这是本轮实测踩到的第一个坑）。
        // opacity **从第 0 帧就是满的**（第一版写成 pow(age/0.22, 0.45)，age=0 时 0^0.45=0 ⇒
        // 冻结在 age=0 的那一帧暗池是**全透明**的，量出来还是一片 V=1.0 的白）。
        const su = Math.min(1, r.age / 0.07);
        const se = 1 - (1 - su) * (1 - su) * (1 - su);
        const ss = (1.5 + se * (2.5 + r.power * 1.8)) * (0.9 + r.power * 0.25);
        r.scorch.scale.set(ss, ss, 1);
        r.scorch.material.opacity = 0.95 * Math.max(0, 1 - r.age / 0.26);
        r.scorch.visible = r.age < 0.26 && ok("shock:scorch");
        // ---- 外环：三次 ease-out（起手快、尾巴长）⇒ 瞬时速度 ∝ (1-u)^2 真正在衰减 ----
        const e = 1 - (1 - u) * (1 - u) * (1 - u);
        const s = 0.35 + e * (1.6 + r.power * 3.4);
        r.mesh.scale.set(s, s, s);
        r.mesh.material.opacity = Math.pow(1 - u, 1.6) * (0.5 + r.power * 0.55);
        r.mesh.visible = ok("shock:mesh");
        // ---- 暗描边：与外环同步、同尺寸，普通混合 ⇒ 环的内沿多一条 ~3px 的暗边 ----
        // critic 实测旧版环 ΔV 只有 +0.024~0.030：加色白环压在 V0.92 的跑道上，两边都白。
        r.shade.scale.set(s, s, s);
        r.shade.material.opacity = 0.35 * Math.pow(1 - u, 1.1);
        r.shade.visible = u < 1 && ok("shock:shade");
        // ---- 残影圈：慢 40% 起、只活 60% 寿命、同心更淡 ⇒ 环有前后速度差与拖尾 ----
        const eu = Math.max(0, (u - 0.06) / 0.62);
        if (eu <= 1) {
          const ee = 1 - (1 - eu) * (1 - eu) * (1 - eu);
          const es = 0.2 + ee * (0.95 + r.power * 1.9);
          r.echo.scale.set(es, es * 0.94, es);
          r.echo.material.opacity = 0.34 * Math.pow(1 - eu, 1.3);
          r.echo.visible = true;
        } else r.echo.visible = false;
        if (r.echo.visible) r.echo.visible = ok("shock:echo");
        const iu = Math.min(1, r.age / (r.life * 0.32));       // 内环（细）：1/3 寿命内炸完（快速碎裂感）
        const si = 0.14 + (1 - (1 - iu) * (1 - iu)) * (0.75 + r.power * 1.7);
        r.inner.scale.set(si, si * 0.92, si);                  // 轻微各向异性，碎裂不完美
        r.inner.material.opacity = Math.pow(1 - iu, 1.15) * 0.95;
        r.inner.visible = iu < 1 && ok("shock:inner");
        const fu = Math.min(1, r.age / 0.075);                  // 白色爆闪：0.075s（60fps ≈ 4-5 帧）
        // R4：白针尖砍到 R3 的 0.5 倍并随寿命**由白转暖白**（0xffffff→0xffeccd）——
        // 针尖越大，接触点越早被顶成一张白盘子，白盘子越大越吃对比（这正是 R3 盲评剩下的那条）。
        // R5：再砍 40%。热核（heat-core）必须**小而热**才有对比 —— 白盘一大，
        // 脚下那圈暗描边就被推到 30px 以外，20px 核心窗量到的 ΔV 又是 0（实测 ΔV_core=-0.06）。
        r.star.scale.setScalar(Math.max(0.01, (0.1 + fu * (0.14 + r.power * 0.24)) * (0.85 + r.power * 0.5)));
        r.star.material.color.setHex(fu < 0.35 ? 0xffffff : 0xffeccd);
        r.star.material.opacity = fu < 0.3 ? 1 : Math.max(0, 1 - (fu - 0.3) / 0.7) ** 1.4; // 前 30% 满亮，之后骤落 = 一记拍击
        r.star.visible = fu < 1 && ok("shock:star");
        // R4 琥珀日冕：加色、慢一倍、亮一倍。前 22% 满亮后 1.6 次幂衰落 —— 它是「热度」的可读来源，
        // 但因为是加色，底下的 alpha 热体（game.js 的 heat）才是真正把白底换成琥珀的那一层。
        // R5：日冕再收 —— 它是加色的，在暗池上仍然会把中心顶白，压住刚刚做出来的热核。
        const ou = Math.min(1, r.age / 0.16);
        r.corona.scale.setScalar(Math.max(0.01, (0.16 + ou * (0.3 + r.power * 0.8)) * (0.85 + r.power * 0.5)));
        r.corona.material.opacity = ou < 0.22 ? 0.7 : Math.max(0, 1 - (ou - 0.22) / 0.78) ** 1.6 * 0.7;
        r.corona.visible = ou < 1 && ok("shock:corona");
      }
    },
  };
  if (typeof window !== "undefined") window.__fx = api; // 调试钩子：取证脚本读活体粒子数用
  isoSpec = isoFromQuery();   // P4-R7：`?fxiso=fire,shard` / `?fxiso=-trail` / `?fxiso=none`（缺省 = 关）
  return api;
}




