import * as THREE from "three";
import { cameraPose } from "../../scripts/lib/board.js";
import { parseColor } from "./color.js";
import { primitiveMesh, scriptedGroup } from "./geom.js";
import { createFx } from "./fx.js";

const DEG = Math.PI / 180;
const loader = new THREE.TextureLoader();
const texCache = new Map();
// P1-R4：打上这个 tag 的物体既不投影也不接收阴影。瞄准引导物（虚线/准星/落点标记）用得上 ——
// 它们悬在球面上，是「UI」不是「场景里的实体」，让它们参与 VSM 会在地板上留下幽灵影。
const NO_RECEIVE_SHADOW_TAG = "norsv";

function texture(url) {
  if (!texCache.has(url)) {
    const t = loader.load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(url, t);
  }
  return texCache.get(url);
}

function svgTexture(svg, w, h) {
  const clean = svg
    .replace(/\swidth='[^']*'/, "")
    .replace(/\sbillboard='[^']*'/, "")
    .replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  const blob = new Blob([clean], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  img.onload = () => {
    const g = c.getContext("2d");
    g.clearRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    tex.needsUpdate = true;
    URL.revokeObjectURL(url);
  };
  img.src = url;
  return tex;
}

// ---- 描边卡通（P7-R2）：给几何加一层反向外壳描边，统一「贴纸粗描边」美术语言 ----
// 英雄/枪贴图自带粗黑描边（素材里画好的），此前环境是纯色平涂无描边，两种语言打架；
// 这里把棋盘街景和方块怪都套上同款深色描边，全场一个语言。纯平面（地面贴片）无剪影可描，跳过。
const OUTLINE_COLOR = new THREE.Color(0x21242e);
const OUTLINE_THICKNESS = 0.038;

function addOutline(mesh, thickness = OUTLINE_THICKNESS) {
  const geo = mesh.geometry;
  if (!geo?.attributes?.position || !geo.attributes.normal) return null;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (bb.max.y - bb.min.y < 0.02) return null; // 平面贴片：外壳从上面看不见，白费 draw call
  const ogeo = geo.clone();
  const pos = ogeo.attributes.position, nor = ogeo.attributes.normal;
  const map = new Map();
  const keyOf = (i) => `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = keyOf(i);
    let e = map.get(k);
    if (!e) { e = [0, 0, 0]; map.set(k, e); }
    e[0] += nor.getX(i); e[1] += nor.getY(i); e[2] += nor.getZ(i);
  }
  for (let i = 0; i < pos.count; i++) {
    const e = map.get(keyOf(i));
    const l = Math.hypot(e[0], e[1], e[2]) || 1;
    pos.setXYZ(i,
      pos.getX(i) + (e[0] / l) * thickness,
      pos.getY(i) + (e[1] / l) * thickness,
      pos.getZ(i) + (e[2] / l) * thickness);
  }
  const hull = new THREE.Mesh(ogeo, new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide, fog: true }));
  hull.castShadow = false;
  hull.receiveShadow = false;
  hull.userData.hull = true;
  mesh.add(hull);
  return hull;
}

function contentFor(obj) {
  if (obj.sprite) {
    const [w, h] = obj.sprite.size || [1, 1];
    const mat = new THREE.MeshBasicMaterial({
      map: texture(obj.sprite.texture),
      transparent: true,
      alphaTest: obj.sprite.cutout ? 0.35 : 0,
      depthWrite: !obj.sprite.cutout,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    if (obj.pivot !== "center") mesh.position.y = h / 2;
    mesh.castShadow = false;
    return mesh;
  }
  if (obj.vector) {
    const svg0 = obj.vector.replaceAll("font-family='display'", "font-family='Silkscreen, sans-serif'");
    const wm = svg0.match(/width='([\d.]+)m'/);
    const vb = svg0.match(/viewBox='([\d. -]+)'/);
    const width = wm ? +wm[1] : 1;
    const parts = (vb?.[1] || "0 0 100 40").trim().split(/\s+/).map(Number);
    const aspect = (parts[3] || 40) / (parts[2] || 100);
    const height = width * aspect;
    const drawn = svg0.replaceAll("{{ state.t }}", String(obj.state?.t ?? ""));
    const mat = new THREE.SpriteMaterial({ map: svgTexture(drawn, 512, Math.max(64, Math.round(512 * aspect))), transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(width, height, 1);
    sprite.center.set(0.5, 0);
    sprite.renderOrder = 5;
    sprite.userData.label = { raw: svg0, text: obj.state?.t, aspect, width, height };
    return sprite;
  }
  if (obj.primitive?.kind === "scripted") {
    const g = scriptedGroup(obj.primitive.script, obj.primitive.params);
    g.traverse((n) => { if (n.isMesh && !n.userData.hull) addOutline(n); });
    return g;
  }
  if (obj.primitive) {
    const mesh = primitiveMesh(obj.primitive, obj.material);
    if (obj.pivot !== "center" && mesh.userData.feetLift) mesh.position.y = mesh.userData.feetLift;
    mesh.castShadow = obj.castShadow !== false;
    // ---- P1-R4：让 receiveShadow 听调用方的，并给「不参与光照的引导物」一个显式出口 ----
    // three.js 的 WebGLShadowMap.renderObject 在 VSM 下把 **receiveShadow 的 mesh 也当投影体**渲染
    // （`(object.castShadow || (object.receiveShadow && type === VSMShadowMap))`，本文件下面就是
    // `renderer.shadowMap.type = VSMShadowMap`）。而 geom.js 的 primitiveMesh 对每个 primitive 硬写
    // `receiveShadow = true`，于是调用方写了 `castShadow: false` 也不作数 —— 每一格瞄准虚线（悬在 y=0.35）
    // 都会在地板上落一个朝太阳反方向的软影，屏幕上就是一条与虚线**等长、同节奏、左偏约 11px** 的深灰
    // 「幽灵线」：Δx = -13/24 x 0.35 = -0.19m ≈ -11.5px，与太阳 (13,24,-7) 逐位吻合。
    // 幽灵线是 P1-R3 盲评判我方落败的 single biggest gap（参考 7.0 : 我方 5.5）。
    //
    // 通道说明：`ctx.spawn` 只把白名单字段搬进 obj（castShadow 搬了，receiveShadow 没有），
    // 所以这里既读 `obj.receiveShadow`（将来 ctx.js 补上就自动生效）也认一个显式 tag
    // `norsv`（no receive shadow）——**不引入新的 spawn 字段，不改 ctx.js**。
    // 注意这动的是**全场 primitive 的阴影开关**，因此必须重跑 P11 的整帧逐字节护栏
    // （docs/shots/p1-r4/_ab/_visual-ab.mjs，?nomerge=1 vs 合批；P11 当时的口径 differingChannels 0.054%）。
    mesh.receiveShadow = obj.receiveShadow !== false && !(obj.tags || []).includes(NO_RECEIVE_SHADOW_TAG);
    return mesh;
  }
  return new THREE.Group();
}

function applyScale(obj, group) {
  const s = obj.scale ?? 1;
  const sq = obj._sq || { x: 1, y: 1, z: 1 };
  if (typeof s === "number") group.scale.set(s * sq.x, s * sq.y, s * sq.z);
  else group.scale.set((s.x ?? 1) * sq.x, (s.y ?? 1) * sq.y, (s.z ?? 1) * sq.z);
}

// ---- P11：静态合批 ----
// 只处理「静止 + 几何体形状单一（position/normal、非索引）+ 材质签名相同」的 mesh：把它们的世界变换烘进
// 顶点后拼成一份大几何体。动态物体（怪物/英雄/子弹）绝不进来 —— 它们每帧都在动。
//
// ---- P12：把 diffuse 颜色也合掉（?novcmerge=1 可关掉，AB 开关）----
// P11 的分桶键里**含颜色**，于是「颜色不同的两个 mesh」永远合不到一起。实测（docs/shots/p12-r1/）：
// 静态街景合批后仍剩 143 个 mesh / 143 个 draw call，**其中 122 个只是颜色不同**；
// 把颜色从桶键里拿掉、改为烘进顶点属性（vertexColors），同样的 mesh 只剩 **8 个桶**。
// 一只怪同理：11 个 draw call → 2 个。
//
// 为什么这在像素上是恒等的（不是「差不多」）：
//   · geom.js 的 parseColor 走 `new THREE.Color(r,g,b)`，ColorManagement 开着时这三个分量**就是线性工作空间
//     的值**，正是 uniform `material.color` 上传的那三个 float32。
//   · three.js 的 color_fragment 是 `diffuseColor.rgb *= vColor`，而 vColor 来自 `color` 顶点属性、**不做任何
//     色彩空间转换**。所以「白材质 × 顶点色 C」与「材质 color=C」是同一个乘法，结果逐位相同。
//   · 颜色必须逐位相同，所以用 Float32Array 存，**不用** 8bit 归一化（那会引入 ≤1/255 的量化误差）。
//   · 只对支持顶点色的材质族生效（standard/basic/lambert/phong）；其它材质族**保持 P11 原行为**
//     （颜色照旧进桶键），不猜。
// 不做的事：自发光/自发光强度/粗糙度/金属度/透明/侧别/阴影开关**仍然进桶键** —— 它们是 uniform，
// 顶点属性带不了，硬合就会改画面。
const P12_NOVC = typeof location === "object" && location.search
  ? new URLSearchParams(location.search).has("novcmerge") : false;

function vcolorCapable(m) {
  return !!(m && m.color && m.color.isColor && !m.isPointsMaterial &&
    (m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial));
}
function matSignature(m, dropColor) {
  if (!m) return "none";
  // dropColor 只在「颜色能烘进顶点」时为真；否则颜色照旧进键，行为与 P11 逐位相同。
  const c = (!dropColor && m.color) ? m.color.getHexString() : "-";
  const e = m.emissive ? m.emissive.getHexString() : "-";
  return [m.type, c, e, m.emissiveIntensity, m.roughness, m.metalness, m.flatShading, m.side,
    m.transparent, m.opacity, m.depthWrite, m.fog, m.map ? m.map.uuid : "-"].join("|");
}
function mergeableGeometry(geo) {
  if (!geo || geo.index) return false;                 // 索引几何体：顶点有共享，直接拼会炸
  const names = Object.keys(geo.attributes).sort().join(",");
  return names === "normal,position";                    // 形状不认识的（uv/颜色/贴图）一律不碰
}
export function mergeStatic(root) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  const buckets = new Map();
  const scan = (node) => {
    for (const child of [...node.children]) scan(child);
    if (!node.isMesh) return;
    const geo = node.geometry;
    if (!mergeableGeometry(geo) || !node.material || Array.isArray(node.material)) return; // 合不了就保持原样
    // P12：颜色能被烘进顶点时，桶键里不再带颜色 —— 这正是 143 → 8 的来源。
    const dropColor = !P12_NOVC && vcolorCapable(node.material);
    const key = matSignature(node.material, dropColor) + "#" + (node.castShadow ? 1 : 0) + (node.receiveShadow ? 1 : 0) + (node.userData.hull ? "h" : "m");
    if (!buckets.has(key)) buckets.set(key, { mat: node.material, dropColor, cast: node.castShadow, recv: node.receiveShadow, items: [] });
    buckets.get(key).items.push({ geo, node, color: node.material.color, m: inv.clone().multiply(node.matrixWorld) });
  };
  scan(root);
  const out = [];
  const removed = [];
  let dropped = 0, colorBaked = 0, singleItemBuckets = 0;
  for (const [, b] of buckets) {
    if (b.items.length < 2) { singleItemBuckets++; continue; } // 合不动就原样留着（不摘、不换材质）
    // 桶里颜色全一样时不需要顶点色：走回 P11 原路径（连材质对象都不换，像素与 P11 逐位相同）
    const firstHex = b.items[0].color ? b.items[0].color.getHexString() : "";
    let needsColor = false;
    if (b.dropColor) {
      for (const it of b.items) if ((it.color ? it.color.getHexString() : "") !== firstHex) { needsColor = true; break; }
    }
    let total = 0;
    for (const it of b.items) total += it.geo.attributes.position.count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
    const col = needsColor ? new Float32Array(total * 3) : null;
    let o = 0;
    const tmp = new THREE.Matrix4(), nm = new THREE.Matrix3();
    for (const it of b.items) {
      tmp.copy(it.m); nm.getNormalMatrix(tmp);
      const p = it.geo.attributes.position.array, nAttr = it.geo.attributes.normal.array;
      const cnt = it.geo.attributes.position.count;
      const cr = it.color ? it.color.r : 1, cg = it.color ? it.color.g : 1, cb = it.color ? it.color.b : 1;
      // 负行列式（镜像变换，例如右侧立柱 scale.x = -1）把三角形绕向翻了：烘进顶点后原本朝内的面变成朝外，
      // 而描边外壳是 BackSide 的 —— 不翻绕向它就会剔掉该留的面、整根柱子变成一块死黑（实测，见
      // docs/shots/p11-r1/visual-ab-*.png）。法线用 normal matrix 变换本来是对的，这里只补回绕向。
      const mirror = tmp.determinant() < 0;
      for (let i = 0; i < cnt; i += 3) {
        for (const [dst, src] of mirror ? [[0, 0], [1, 2], [2, 1]] : [[0, 0], [1, 1], [2, 2]]) {
          // 注意：读的是本 item 自己的顶点数组（索引 i+src），写的是整批的大数组（索引 o+i+dst）。
          // 早先写成 (o+i+src) 去读源数组，越界读出 undefined，算出来的坐标全是 NaN —— 那一批直接被
          // 视锥剔除掉，看上去就是「半个街景凭空消失」（docs/shots/p11-r1/visual-ab-*.png 抓到了它）。
          const k = (i + src) * 3, d = (o + i + dst) * 3;
          const x = p[k], y = p[k + 1], z = p[k + 2];
          pos[d] = tmp.elements[0] * x + tmp.elements[4] * y + tmp.elements[8] * z + tmp.elements[12];
          pos[d + 1] = tmp.elements[1] * x + tmp.elements[5] * y + tmp.elements[9] * z + tmp.elements[13];
          pos[d + 2] = tmp.elements[2] * x + tmp.elements[6] * y + tmp.elements[10] * z + tmp.elements[14];
          const nx = nAttr[k], ny = nAttr[k + 1], nz = nAttr[k + 2];
          let ax = nm.elements[0] * nx + nm.elements[3] * ny + nm.elements[6] * nz;
          let ay = nm.elements[1] * nx + nm.elements[4] * ny + nm.elements[7] * nz;
          let az = nm.elements[2] * nx + nm.elements[5] * ny + nm.elements[8] * nz;
          const l = Math.hypot(ax, ay, az) || 1;
          nor[d] = ax / l; nor[d + 1] = ay / l; nor[d + 2] = az / l;
          if (col) { col[d] = cr; col[d + 1] = cg; col[d + 2] = cb; }
        }
      }
      o += cnt;
    }
    // 保险丝：合并结果里出现任何非有限值就整批作废、原样保留（合批是性能优化，画面对不上宁可不合）
    let clean = true;
    for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) { clean = false; break; }
    if (clean) for (let i = 0; i < nor.length; i++) if (!Number.isFinite(nor[i])) { clean = false; break; }
    if (clean && col) for (let i = 0; i < col.length; i++) if (!Number.isFinite(col[i])) { clean = false; break; }
    if (!clean) { dropped++; continue; }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    merged.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    if (col) merged.setAttribute("color", new THREE.BufferAttribute(col, 3));
    merged.computeBoundingSphere(); // 视锥剔除要用它：数据里一旦有 NaN，包围球就是 NaN，整批会被静默剔掉
    // P12：走顶点色时**新建**一份材质而不是就地改 b.mat —— b.mat 可能是别处仍在用的对象，
    // 就地改会把它的颜色清成白。clone() 保留 flatShading/side/fog/透明/emissive 等全部 uniform 语义。
    const mat = col ? (() => { const m2 = b.mat.clone(); m2.color.setRGB(1, 1, 1); m2.vertexColors = true; return m2; })() : b.mat;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
    root.add(mesh);
    removed.push(...b.items.map((it) => it.node));
    if (col) colorBaked++;
    out.push({ items: b.items.length, tris: total / 3, colorBaked: !!col });
  }
  for (const n of removed) n.removeFromParent();
  return {
    mergedGroups: out.length,
    colorBakedGroups: colorBaked,
    singleItemBuckets,
    novc: P12_NOVC,
    meshesMergedAway: removed.length,
    droppedNonFinite: dropped,
    meshesLeft: countMeshes(root),
    triangles: Math.round(out.reduce((a, b) => a + b.tris, 0)),
  };
}
function countMeshes(root) { let n = 0; root.traverse((m) => { if (m.isMesh) n++; }); return n; }

// =====================================================================================
// P12-R2：瞄准引导物的 InstancedMesh 平行路径（?noaiminst=1 可关掉，AB 开关）
// =====================================================================================
// R1 之后的第一大项就是它。瞄准引导物 = 44 格白虚线 + **每格下面一条地板暗带**（虚线的子物体）
// + 8 段实心引导 + 8 段擦身冷青 + 4 个落点括号 + 准星环/环核/拖动绳/拖动环。
// 真人拖动瞄准那一帧实测 **41 个 draw call**（docs/shots/p12-r2/aimdump-pre.json），占主 pass 的 64%。
// R1 的 mergeStatic 套不上：这些物体**每帧都在动**。但它们**同几何同材质**，天生可实例化，
// 于是给 `views` 这套「一个 ctx 物体 ↔ 一个 THREE.Group」的映射旁边开一条平行路径。
//
// 虚线的形状/颜色/节奏一个都没碰：这一层只改「怎么提交」，不改「画什么」——
// 每一格的矩阵由 game.js 仍然在写的 feetPosition/rotation/scale 现算，位置、间距、节奏
// （`(R.t * 1.6) % DASH_GAP` 的滚动）全部原封不动。
//
// 三条必须成立的前提，代码里逐条做了检查，任何一条不成立就整组不合：
//  1. **同几何**：逐顶点比对 position/normal 数组，不靠「primitive 参数一样所以几何体一样」这种推断。
//  2. **同材质**：桶键里**带**颜色（实例共享一份材质，颜色必须完全一样；这里不能用 P12 那套顶点色）。
//  3. **提交顺序不变**（最容易踩的一条）：three.js 透明队列的 painterSortStable 依次比
//     groupOrder → renderOrder → **material.id** → z → id，**material.id 在 z 前面**。
//     把 44 条暗带压成 1 个 draw call 之后，它在队列里的位置必须是原来那一段的位置，所以整批复用
//     **组内 material.id 最小**的那份材质，并且校验 [minId, maxId] 之间所有同 renderOrder 的透明材质
//     都属于本组。校验只在建批那一刻做一次就够：three.js 的 materialId 是单调递增的计数器，
//     之后新建的材质 id 一定更大，插不进这个区间。
//     暗带之间互相重叠也没有关系：同色同 alpha 的两次 alpha 混合是可交换的，与顺序无关。
//     不透明的那部分（虚线本体/实心引导/括号）顺序天然无关 —— 它们写深度，输赢由 z 缓冲决定。
//
// 保险丝：
//  · 任何成员被 ctx.flashes / ctx.highlights 命中（tint() 会改材质，而材质是全组共享的）→
//    整条实例化路径**永久退回**逐物体渲染。被顶掉的普通 view.group 一直留着、只是 visible=false，
//    所以退回是零成本的、下一帧就恢复。tint() 只对怪/英雄/球发，瞄准引导物从不
//    （scripts/game.js 里 R.dots 没有任何 flash/highlight 发射点），这一支是纯保险丝。
//  · 组里不足 2 个成员时不合（没有收益，还要动材质 id 的排序位置）。
//  · newRun 会 clearLocal() 掉旧引导物再重建（id 全变），所以成员进出批都要能处理：
//    批里一个成员都不剩时把 InstancedMesh 从场景摘掉。
const P12_NOAIM = typeof location === "object" && location.search
  ? new URLSearchParams(location.search).has("noaiminst") : false;

// 与 render() 里逐物体那条路**同款**的局部矩阵：compose(position, quat(YXZ 欧拉), scale × _sq)。
// 位运算顺序照抄 applyScale + 逐物体那条 render 循环，所以两边算出来的 matrix 逐位相同。
const _lmE = new THREE.Euler(), _lmQ = new THREE.Quaternion();
const _lmP = new THREE.Vector3(), _lmS = new THREE.Vector3();
function localMatrixOf(obj, out) {
  const p = obj.feetPosition || { x: 0, y: 0, z: 0 };
  _lmP.set(p.x || 0, p.y || 0, p.z || 0);
  const r = obj.rotation || {};
  _lmE.set((r.pitch || 0) * DEG, (r.yaw || 0) * DEG, (r.roll || 0) * DEG, "YXZ");
  _lmQ.setFromEuler(_lmE);
  const s = obj.scale ?? 1, sq = obj._sq || { x: 1, y: 1, z: 1 };
  if (typeof s === "number") _lmS.set(s * sq.x, s * sq.y, s * sq.z);
  else _lmS.set((s.x ?? 1) * sq.x, (s.y ?? 1) * sq.y, (s.z ?? 1) * sq.z);
  return out.compose(_lmP, _lmQ, _lmS);
}
/** node 自己的局部矩阵（contentFor 里 pivot !== "center" 时会抬 feetLift，所以不能假设是单位阵） */
function nodeLocalOf(node, out) { node.updateMatrix(); return out.copy(node.matrix); }

function sameGeometry(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  const ap = a.attributes?.position, bp = b.attributes?.position;
  const an = a.attributes?.normal, bn = b.attributes?.normal;
  if (!ap || !bp || !an || !bn || ap.count !== bp.count || an.count !== bn.count) return false;
  if ((a.index?.count ?? -1) !== (b.index?.count ?? -1)) return false;
  for (let i = 0; i < ap.array.length; i++) if (ap.array[i] !== bp.array[i]) return false;
  for (let i = 0; i < an.array.length; i++) if (an.array[i] !== bn.array[i]) return false;
  return true;
}
/** 键里要用的稳定序列化：ctx.spawn 的字面量对象键序固定，但排序一次更稳 */
function stableSpec(v) {
  if (v === null || typeof v !== "object") return String(v);
  if (Array.isArray(v)) return "[" + v.map(stableSpec).join(",") + "]";
  return "{" + Object.keys(v).sort().map((k) => k + ":" + stableSpec(v[k])).join(",") + "}";
}


export function createView(el, ctx) {
  // 手机档：触屏设备（pointer: coarse）走更省的渲染设置；桌面端保持原样，不动 P7 已验收的布光/阴影观感。
  const coarse = () => matchMedia("(pointer: coarse)").matches;
  // 上限而不是固定值：桌面 DPR1 仍是 1（不白白渲染 4 倍像素），3x 屏封顶 2，触屏封顶 1.5。
  const pixelRatio = () => Math.min(devicePixelRatio || 1, coarse() ? 1.5 : 2);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap; // 柔和的软阴影（radius/blurSamples 生效）
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // 保饱和的中性映射：明快卡通不过曝、不发灰
  renderer.toneMappingExposure = 1.04;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe6f2);
  scene.fog = new THREE.Fog(0xcfe6f2, 32, 84);
  const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.1, 200);
  const fx = createFx(scene);

  // 阳光从右后上方打下来：影子短、浅、朝画面左下 —— 对齐对标品的高键布光
  const SHADOW_PX = coarse() ? 1024 : 2048;
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.2);
  sun.position.set(13, 24, -7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_PX, SHADOW_PX);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -14;
  sun.shadow.camera.right = sun.shadow.camera.top = 14;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  sun.shadow.blurSamples = 12;
  scene.add(sun, sun.target);
  // 天光（冷上暖下）+ 少量环境光把阴影托起来：阴影是浅灰蓝而不是黑
  scene.add(new THREE.HemisphereLight(0xeaf5fd, 0xbfcfd9, 1.12));
  scene.add(new THREE.AmbientLight(0xf2f8ff, 0.16));

  const scenery = new THREE.Group();
  scenery.add(scriptedGroup("scripts/gen/board.js"));
  const barrier = scriptedGroup("scripts/gen/barrier.js");
  barrier.position.set(0, 0, -1);
  scenery.add(barrier);
  const left = scriptedGroup("scripts/gen/pillar.js");
  left.position.set(-3.95, 0, -0.785);
  left.scale.set(1, 1, 1.092);
  const right = scriptedGroup("scripts/gen/pillar.js");
  right.position.set(3.95, 0, -0.785);
  right.scale.set(-1, 1, 1.092);
  scenery.add(left, right);
  scenery.traverse((n) => { if (n.isMesh && !n.userData.hull) addOutline(n); }); // P7-R2 描边卡通
  // ---- P11：静态街景合批（P11 手机适配与性能）----
  // 问题（实测，docs/shots/p11-r1/_probe-render.mjs）：手机上 390x844 的视口一帧要发 906 个 draw call，
  // 整棵静态街景（棋盘 + 护栏 + 两侧立柱 + P7 的描边外壳）就占 2 260 个 mesh / 2 260 份材质，
  // 而按材质签名分组后其实只有 158 种。draw call 是手机的命门（每次都要切状态），
  // 跟三角面数（1.7 万）没关系。
  // 做法：街景永远是静止的，所以把每个 mesh 的世界变换烘进顶点，再按材质签名合成一个大 mesh。
  // 只在「几何体恰好只有 position+normal 且非索引」时合并，否则原样保留 —— 不确定的形状一律不碰。
  const merged = new URLSearchParams(location.search).has("nomerge") ? { mergedGroups: 0, skipped: true } : mergeStatic(scenery);
  const noMerge = !!merged.skipped; // ?nomerge=1 是 P11 的 A/B 开关：街景和角色都不合批
  scene.add(scenery);

  const dynamic = new THREE.Group();
  scene.add(dynamic);
  const views = new Map();

  // ---- resize / 横竖屏（P11）----
  // 手机上会把布局视口改掉的事件，旧的 resize 处理器漏掉了两种：
  //   1) 旋转手机：iOS 上 orientationchange 与 resize 不同步，必须两个都听；而且旋转后第一帧的
  //      innerWidth/innerHeight 还是旧值，要延后再对一次尺寸。
  //   2) 跨 DPR 的设备（浏览器缩放 / 外接屏）：旧代码只在构造时取一次 devicePixelRatio，之后一直用旧值
  //      渲染，切到另一个 DPR 上就是糊的。
  // 刻意用 innerWidth/innerHeight（布局视口）而不是 visualViewport：HUD 投影（hud.js）、ui.js 的定位、
  // debug.js 的 worldToScreen 全都按布局视口算，画布换视觉视口会和 HUD 对不上（瞄准线会偏）。
  function syncSize(force = false) {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const pr = pixelRatio();
    const cv = renderer.domElement;
    if (!force && cv.width === Math.floor(w * pr) && cv.height === Math.floor(h * pr) && renderer.getPixelRatio() === pr) return false;
    renderer.setPixelRatio(pr);
    // updateStyle 必须留默认的 true：传 false 只改画布后备缓冲，canvas 的 CSS 尺寸就永远停在第一次
    // setSize 的那个值上 —— 旋转手机后画布会按旧尺寸拉伸（实测 844x390 视口下画布仍是 768x1024 的
    // CSS 盒子，见 docs/shots/p11-r1/layout-*.json 的 canvas.cssW/cssH）。
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    return true;
  }
  addEventListener("resize", () => syncSize());
  addEventListener("orientationchange", () => { syncSize(true); setTimeout(() => syncSize(true), 120); setTimeout(() => syncSize(true), 400); });
  // DPR 变了要重建后备缓冲（浏览器没有 dprchange 事件，只能轮询；1s 一次，命中即改）
  let lastDpr = devicePixelRatio || 1;
  setInterval(() => {
    const d = devicePixelRatio || 1;
    if (d !== lastDpr) { lastDpr = d; syncSize(true); }
  }, 1000);

  function refreshLabel(obj, node) {
    const info = node.userData.label;
    if (!info) return;
    const text = obj.state?.t;
    if (text === info.text) return;
    info.text = text;
    const drawn = info.raw.replaceAll("{{ state.t }}", String(text ?? ""));
    node.material.map = svgTexture(drawn, 512, Math.max(64, Math.round(512 * info.aspect)));
    node.material.needsUpdate = true;
  }

  function tint(root, color, intensity) {
    root.traverse((n) => {
      if (!n.isMesh || !n.material?.emissive) return;
      if (!n.userData.baseEm) n.userData.baseEm = { c: n.material.emissive.clone(), i: n.material.emissiveIntensity };
      if (!color) {
        n.material.emissive.copy(n.userData.baseEm.c);
        n.material.emissiveIntensity = n.userData.baseEm.i;
      } else {
        n.material.emissive.copy(color);
        n.material.emissiveIntensity = intensity;
      }
    });
  }

  // ---------------- P12-R2：瞄准引导物的 InstancedMesh 平行路径 ----------------
  // 说明见文件上方那段注释。`views` 映射原样保留（普通 view.group 一直在，只是 visible=false），
  // 所以这一层随时可以整组退回逐物体渲染。
  const batches = new Map();      // familyKey -> batch
  const batchOf = new Map();      // ctx 物体 id（根）-> batch
  const aimInfo = { on: !P12_NOAIM, groups: 0, members: 0, tainted: false, drawCalls: 0, instances: 0, rejected: 0 };

  /** 这个 ctx 物体能不能当「零件」：单个 mesh、无贴图精灵、打了 norsv（= 只有瞄准引导物打这个 tag）。
   *  `isRoot` 的那一份是**整族的锚**：根物体的位置每帧由游戏改、由 updateBatches 现算进实例矩阵，
   *  所以零件矩阵里只能留 node 自己的局部变换（contentFor 在 pivot !== "center" 时会抬 feetLift）。
   *  子零件（虚线下面那条地板暗带）则要连它自己的 group 变换一起带上。 */
  function partOf(id, isRoot) {
    const o = ctx.objects.get(id), v = views.get(id);
    if (!o || !v) return null;
    if (!o.primitive || o.sprite || o.vector) return null;
    if (!o.tags || !o.tags.includes(NO_RECEIVE_SHADOW_TAG)) return null;
    const n = v.node;
    if (!n.isMesh || n.children.length) return null;
    const m = n.material;
    if (!m || Array.isArray(m)) return null;
    const local = nodeLocalOf(n, new THREE.Matrix4());
    if (!isRoot) local.premultiply(localMatrixOf(o, new THREE.Matrix4()));
    return { o, node: n, mat: m, local, key: stableSpec([
      o.primitive, matSignature(m, false), n.renderOrder,
      n.castShadow ? 1 : 0, n.receiveShadow ? 1 : 0,
      Array.from(local.elements, (v2) => Math.round(v2 * 1e6)),
    ]) };
  }
  /** 透明的 part 压缩成 1 个 draw call 后，排序位置必须落在原来那一段里。
   *  判据：该 part 的 [minMatId, maxMatId] 之间、renderOrder 相同、且 transparent 的材质，
   *  必须全都属于本组。不透明的一律放行（写深度，与顺序无关）。 */
  function sortSlotSafe(batch) {
    const own = new Set(batch.members);
    const groups = new Set();
    for (const v of views.values()) groups.add(v.group);
    const inView = (n) => { for (let p = n; p; p = p.parent) if (groups.has(p)) return true; return false; };
    for (let k = 0; k < batch.parts.length; k++) {
      const mesh = batch.meshes[k];
      if (!mesh.material.transparent) continue;               // 不透明：写深度，输赢由 z 缓冲定，与顺序无关
      const ro = mesh.renderOrder;
      let min = Infinity, max = -Infinity;
      for (const id of batch.members) {
        const mid = batch.parts[k].memberMatIds.get(id);
        if (mid === undefined) return false;
        if (mid < min) min = mid;
        if (mid > max) max = mid;
      }
      let bad = false;
      const check = (n) => {
        if (bad) return;
        if (!(n.isMesh || n.isPoints || n.isSprite)) return;
        if (own.has(batch.owner.get(n))) return;                // 本组自己的零件
        const m = n.material;
        if (!m || Array.isArray(m) || !m.transparent) return;
        if (n.renderOrder !== ro) return;
        if (m.id > min && m.id < max) bad = true;
      };
      for (const [, v] of views) v.group.traverse(check);
      scene.traverse((n) => { if (!inView(n)) check(n); });
      if (bad) return false;
    }
    return true;
  }

  function dropBatch(batch) {
    for (const m of batch.meshes) {
      m.removeFromParent();
      m.geometry.dispose();
      m.dispose();
    }
    batches.delete(batch.key);
    for (const id of batch.members) batchOf.delete(id);
    batch.members.length = 0;
    syncAimInfo();
  }
  function syncAimInfo() {
    aimInfo.groups = batches.size;
    aimInfo.members = [...batches.values()].reduce((a, b) => a + b.members.length, 0);
  }

  /** 实例槽不够就整批重建（容量翻倍）。正常几乎不发生：newRun 一次造齐 44 格，容量从 8 起翻两次就够。 */
  function grow(batch, need) {
    let cap = batch.capacity;
    while (cap < need) cap *= 2;
    const next = batch.meshes.map((m) => {
      const mesh = new THREE.InstancedMesh(m.geometry, m.material, cap);
      mesh.name = m.name;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = m.castShadow;
      mesh.receiveShadow = m.receiveShadow;
      mesh.renderOrder = m.renderOrder;
      mesh.count = 0;
      m.removeFromParent();
      m.dispose();
      dynamic.add(mesh);
      return mesh;
    });
    batch.meshes = next;
    batch.capacity = cap;
  }

  /** 把一批同族的新成员并进某个 family 的批。**不足 2 个成员时不合**：
   *  合一个没有收益，却会把一份材质的排序位置从「它自己」变成「一整组」，白担风险。
   *  （第一版漏了这道门，于是三态准星环 / 环核 / 拖动绳 / 拖动环这些**全场只有一份**的族也被套上了
   *   实例化 —— 实测 groups=13、其中 8 个是单成员的。）
   *  组里的 InstancedMesh 一律挂在 dynamic 下、matrix 是单位阵，几何体是克隆出来的自有副本
   *  （成员被销毁时 views 那条路会 dispose 掉它自己那份，共享会连累整批），材质复用**组内
   *  material.id 最小**的那份 —— 那决定它在透明队列里的位置，见 sortSlotSafe。 */
  function joinBatch(key, group) {
    const first = group.members[0];
    let batch = batches.get(key);
    if (!batch && group.members.length < 2) return;
    if (!batch) {
      const parts = first.parts;
      const meshes = parts.map((rep) => {
        const mesh = new THREE.InstancedMesh(rep.node.geometry.clone(), rep.mat, 8);
        mesh.name = "aimBatch";
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;      // 整批只有一个包围球；逐个剔除省下的那点顶点不值那份风险
        mesh.castShadow = !!rep.node.castShadow;
        mesh.receiveShadow = !!rep.node.receiveShadow;
        mesh.renderOrder = rep.node.renderOrder;
        mesh.count = 0;
        dynamic.add(mesh);
        return mesh;
      });
      batch = { key, meshes, members: [], capacity: 8, parts: [], owner: new Map() };
      for (let k = 0; k < parts.length; k++) {
        batch.parts.push({ local: parts[k].local.clone(), geo: parts[k].node.geometry, memberMatIds: new Map() });
      }
      batches.set(key, batch);
    }
    for (const mem of group.members) {
      if (mem.parts.length !== batch.parts.length) { aimInfo.rejected++; dropBatch(batch); return; }
      // 逐段核验几何体真的逐位相同；任何一段对不上就整组不合（宁可多花 draw call 也不改画面）
      for (let k = 0; k < mem.parts.length; k++) {
        if (!sameGeometry(batch.parts[k].geo, mem.parts[k].node.geometry)) { aimInfo.rejected++; dropBatch(batch); return; }
      }
      if (batch.members.length >= batch.capacity) grow(batch, batch.members.length + 1);
      for (let k = 0; k < mem.parts.length; k++) {
        batch.parts[k].memberMatIds.set(mem.rootId, mem.parts[k].mat.id);
        batch.owner.set(mem.parts[k].node, mem.rootId);
      }
      batch.members.push(mem.rootId);
      batchOf.set(mem.rootId, batch);
    }
    if (batch.members.length >= 2 && !sortSlotSafe(batch)) { aimInfo.rejected++; dropBatch(batch); return; }
    syncAimInfo();
  }

  function unregister(id) {
    const b = batchOf.get(id);
    if (!b) return;
    batchOf.delete(id);
    const i = b.members.indexOf(id);
    if (i < 0) return;
    b.members.splice(i, 1);
    for (const p of b.parts) p.memberMatIds.delete(id);
    for (const n of [...b.owner.keys()]) if (b.owner.get(n) === id) b.owner.delete(n);
    if (b.members.length < 2) dropBatch(b); else syncAimInfo();
  }

  /** 保险丝：tint() 会改材质，而材质是全组共享的 —— 一旦有成员被 ctx.flashes / ctx.highlights 命中
   *  （今天不会：scripts/game.js 里 R.dots 没有任何 flash/highlight 发射点），整条实例化路径**永久退回**
   *  逐物体渲染。必须在 render() 的**最前面**查：逐物体那趟是靠 `batchOf.has(id)` 决定藏不藏普通
   *  view.group 的，保险丝若在它之后才拉闸，那一帧就是「批没了、group 还藏着」—— 引导物整整一帧消失
   *  （实测踩到：calls 掉到 27、5452 个像素不见）。拉在前面，同一帧就恢复。 */
  function checkTaintFuse() {
    if (aimInfo.tainted || P12_NOAIM || !batches.size) return;
    // 两个表都空的时候不可能命中，直接返回：否则每帧都要白扫 64 个成员的 id。
    if (!ctx.flashes.size && !ctx.highlights.size) return;
    for (const b of batches.values()) {
      for (const id of b.members) {
        if (!ctx.flashes.has(id) && !ctx.highlights.has(id)) continue;
        aimInfo.tainted = true;
        aimInfo.drawCalls = 0; aimInfo.instances = 0;
        ctx.log?.("P12-R2: an aim-guide object was tinted; instancing disabled for the rest of the session");
        for (const bb of batches.values()) for (const m of bb.meshes) m.visible = false;
        batches.clear(); batchOf.clear(); syncAimInfo();
        return;
      }
    }
  }

  const _bmM = new THREE.Matrix4(), _bmRoot = new THREE.Matrix4();
  function updateBatches() {
    if (P12_NOAIM || aimInfo.tainted || !batches.size) { aimInfo.drawCalls = 0; aimInfo.instances = 0; return; }
    let calls = 0, inst = 0;
    for (const b of batches.values()) {
      let n = 0;
      for (const id of b.members) {
        const o = ctx.objects.get(id);
        if (!o || o.visible === false) continue;
        localMatrixOf(o, _bmRoot);
        for (let k = 0; k < b.parts.length; k++) {
          _bmM.multiplyMatrices(_bmRoot, b.parts[k].local);
          b.meshes[k].setMatrixAt(n, _bmM);
        }
        n++;
      }
      for (let k = 0; k < b.parts.length; k++) {
        const m = b.meshes[k];
        m.count = n;
        // count=0 时 three.js 仍然会 info.update() 记一次 draw call（WebGLInfo 里 calls++ 无条件执行），
        // 所以整组空的时候必须 visible=false 让 projectObject 整个跳过。
        m.visible = n > 0;
        m.instanceMatrix.needsUpdate = true;
        if (n > 0) { calls++; inst += n; }
      }
    }
    aimInfo.drawCalls = calls; aimInfo.instances = inst;
  }

  return {
    // 调试/取证用（P11 的手机档 A/B 就是靠它在线切 renderer 质量档）：不改变任何游戏行为，
    // 只是把渲染层对象交出去，window.__bh.view.renderer 可以直接拿到。
    renderer, scene, camera, syncSize, pixelRatio, views, mergeInfo: merged, aimInfo,
    render(dt) {
      checkTaintFuse();   // 必须最先跑：逐物体那趟靠 batchOf 决定藏不藏普通 view.group（见函数注释）
      const seen = new Set();
      const fresh = [];
      for (const obj of ctx.objects.values()) {
        seen.add(obj.id);
        if (!views.has(obj.id)) {
          const group = new THREE.Group();
          const node = contentFor(obj);
          // P11：角色（怪物/英雄/方块）自身也是一个 Group，它内部的子 mesh 之间是刚性的（整体只做
          // position/rotation/scale），所以按物体自己的局部空间再合一次批。和街景一样只在构建时做一次，
          // 每帧的变换照旧作用在 group 上。合完一个怪物从几十个 draw call 降到几个。
          if (node.isObject3D && node.children.length > 1 && !noMerge) mergeStatic(node);
          group.add(node);
          views.set(obj.id, { group, node });
          fresh.push(obj.id);
        }
      }
      // P12-R2：登记新出现的引导物。放在「建 view」之后、「删死 view」之后 —— 一格的暗带是它自己那个
      // ctx 物体（父格先、子物体后），所以轮到父格登记时子物体的 view 已经有了；而排序位置校验要扫
      // 整个场景，得先把上一局 clearLocal 掉的死 view 清干净。
      for (const [id, view] of views) {
        if (seen.has(id)) continue;
        unregister(id);
        view.group.removeFromParent();
        view.group.traverse((n) => { n.geometry?.dispose?.(); if (n.material?.map?.userData?.svg) n.material.map.dispose(); });
        views.delete(id);
      }
      if (fresh.length && !P12_NOAIM && !aimInfo.tainted) {
        const kids = new Map();
        for (const o of ctx.objects.values()) if (o.parent) { const a = kids.get(o.parent) || []; a.push(o.id); kids.set(o.parent, a); }
        // 先按 family 把本帧新出现的引导物归堆，再整堆并批 —— 这样「这一族只有 1 个」是看得见的
        // （见 joinBatch 的门），而不是等到逐个登记时已经建了批。
        const pending = new Map();
        for (const id of fresh) {
          const o = ctx.objects.get(id);
          if (!o || o.parent || batchOf.has(id)) continue;   // 子零件由它的根带着一起登记
          const parts = [partOf(id, true), ...(kids.get(id) || []).map((cid) => partOf(cid, false))];
          if (parts.some((p) => !p)) continue;
          const key = parts.map((p) => p.key).join("~");
          const g = pending.get(key) || { members: [] };
          g.members.push({ rootId: id, parts });
          pending.set(key, g);
        }
        for (const [key, g] of pending) joinBatch(key, g);
      }
      for (const obj of ctx.objects.values()) {
        const view = views.get(obj.id);
        const parent = obj.parent ? views.get(obj.parent)?.group : dynamic;
        if (parent && view.group.parent !== parent) parent.add(view.group);
        const p = obj.feetPosition;
        view.group.position.set(p.x, p.y, p.z);
        const r = obj.rotation || {};
        view.group.rotation.order = "YXZ";
        view.group.rotation.set((r.pitch || 0) * DEG, (r.yaw || 0) * DEG, (r.roll || 0) * DEG);
        const sq = ctx.squashes.get(obj.id);
        obj._sq = { x: 1, y: 1, z: 1 };
        if (sq) {
          const u = sq.age / sq.life;
          const k = 1 - Math.sin(Math.min(1, u) * Math.PI) * sq.intensity;
          obj._sq[sq.axis] = k;
          if (sq.axis === "y") { obj._sq.x = 1 + (1 - k) * 0.45; obj._sq.z = obj._sq.x; }
        }
        applyScale(obj, view.group);
        // P12-R2：进了实例批的物体，它的普通 view.group 一律藏起来（像素由 InstancedMesh 出）。
        // group/变换照旧维护 —— 这样一旦保险丝触发（见 updateBatches），退回逐物体渲染是零成本的。
        view.group.visible = batchOf.has(obj.id) ? false : (obj.visible !== false);
        if (obj.sprite && view.node.isMesh) view.node.renderOrder = obj.parent ? 8 : 2;
        if (view.node.userData?.label || view.node.isSprite) refreshLabel(obj, view.node);
        const flash = ctx.flashes.get(obj.id);
        const hi = ctx.highlights.get(obj.id);
        if (flash && performance.now() < flash.until) tint(view.group, parseColor(flash.color).color, 2.2);
        else if (hi) tint(view.group, parseColor(hi.color).color, hi.style === "pulse" ? 0.6 + Math.sin(performance.now() / 160) * 0.45 : 0.85);
        else tint(view.group, null, 0);
        if (obj.fx?.script) {
          const wp = new THREE.Vector3();
          view.group.getWorldPosition(wp);
          fx.trail(wp, obj.fx.script, dt);
        }
      }
      for (const b of ctx.bursts) fx.burst(b.position || { x: 0, y: 0, z: 0 }, b.script, b.params);
      ctx.bursts.length = 0;
      for (const s of ctx.shockwaves) fx.shock(s.position || { x: 0, y: 0, z: 0 }, s.intensity);
      ctx.shockwaves.length = 0;
      // P4-R3：fx 吃「缩放后的 dt」——顿帧(18-62ms)与慢动作(0.55×)必须同时冻住粒子与冲击环，
      // 否则世界定格在爆点、粒子却照常飞完，「整帧定格」根本拿不到。main.js 传进来的 real 是未缩放的。
      fx.step(dt * ctx.timeScale());

      const aspect = innerWidth / Math.max(1, innerHeight);
      ctx.world.camera.aspect = aspect;
      const pose = cameraPose(aspect);
      camera.fov = pose.fov;
      camera.aspect = aspect;
      camera.position.set(pose.eye.x, pose.eye.y, pose.eye.z);
      camera.up.set(0, 1, 0);
      camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
      let amp = 0;
      for (const s of ctx.shakes) amp += s.amp * (1 - s.age / s.life);
      if (amp) {
        camera.position.x += (Math.random() - 0.5) * amp;
        camera.position.y += (Math.random() - 0.5) * amp * 0.6;
      }
      camera.updateProjectionMatrix();
      // P12-R2：实例矩阵必须在逐物体那趟**之后**写 —— obj._sq（挤压）就是那一趟算出来的
      updateBatches();
      renderer.render(scene, camera);

      const vg = document.getElementById("vignette");
      const v = ctx.self.vignette || 0;
      vg.style.background = v ? `radial-gradient(circle at center, transparent 40%, rgba(120,0,20,${Math.min(0.7, v)}) 100%)` : "none";
      const fl = document.getElementById("flash");
      if (ctx.screenFlash) {
        const u = 1 - ctx.screenFlash.age / ctx.screenFlash.life;
        fl.style.background = ctx.screenFlash.color;
        fl.style.opacity = String(Math.max(0, u) * ctx.screenFlash.intensity);
      } else fl.style.opacity = "0";
    },
  };
}
