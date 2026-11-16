// GENERATED FILE — mechanical port of unit-views module lB + decal/shield batchers GO/jO (bundle 57599-58433).
// Source: recon/original/bundle.pretty.js lines 57599-58433
// (regenerate with: node tools/gen-art.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { Color as Ut, CustomBlending as Fh, DynamicDrawUsage as Pi, Float32BufferAttribute as Ae, Group as Ji, IcosahedronGeometry as sx, InstancedBufferAttribute as Qs, InstancedBufferGeometry as Cf, Mesh as Sn, OneFactor as Cr, OneMinusSrcAlphaFactor as mo, ShaderMaterial as An, UniformsLib, UniformsUtils, Vector3 as dt } from "three";
import { aa, zf } from "./shaderKit";
import { Yt, as, fs } from "./palette";
import { heroes as Se } from "../data";
import { p2 } from "./models/rig";
import { DO, FO, Md, NO, Qw, UO, Vx, Zw, of, qc, zO } from "./models/creatures";
import { sh, ux } from "./unitgl";
import { xo } from "./fx/fxkit";

export { lB };
export { GO };
export { jO };
export { oB };
export { eB };
export { f0 };
export { qO };
export { Np };
export { XO };

const t4 = 0,
    e4 = 1,
    OO = 2,
    BO = 3,
    HO = `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aPosR;
attribute vec4 aCol;
attribute vec4 aStyle;
varying vec2 vUv;
varying vec4 vCol;
varying vec4 vStyle;
void main() {
  vUv = position.xz;
  vCol = aCol;
  vStyle = aStyle;
  vec4 mvPosition = viewMatrix * vec4(aPosR.xyz + position * aPosR.w * 1.5, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`,
    $O = `
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
varying vec2 vUv;
varying vec4 vCol;
varying vec4 vStyle;
void main() {
  // 四边形比标称半径大 1.5 倍，留给外发光
  vec2 p = vUv * 1.5;
  float r = length(p);
  float style = vStyle.x;
  float aa = fwidth(r) * 1.2 + 1e-4;
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  vec3 glow = vec3(0.0);
  if (style < 0.5) {
    // 接触阴影：vStyle.z > 1 时是沿 vStyle.y 方向拉长的椭圆(长轴 = 标称半径，短轴 = 半径 / z)
    float cs0 = cos(vStyle.y);
    float sn0 = sin(vStyle.y);
    vec2 e = vec2(p.x * cs0 + p.y * sn0, (-p.x * sn0 + p.y * cs0) * max(1.0, vStyle.z));
    r = length(e);
    float a = 1.0 - smoothstep(0.15, 1.05, r);
    alpha = a * a * vCol.a;
    col = vCol.rgb;
  } else {
    float cs = cos(vStyle.y);
    float sn = sin(vStyle.y);
    // q.x 指向单位朝向
    vec2 q = vec2(p.x * cs + p.y * sn, -p.x * sn + p.y * cs);
    float ring = 0.0;
    float fill = 0.0;
    if (style < 1.5) {
      ring = 1.0 - smoothstep(0.05, 0.05 + aa, abs(r - 0.92));
      fill = smoothstep(0.5, 0.92, r) * step(r, 0.92) * 0.18;
    } else {
      float w = style < 2.5 ? 0.055 : 0.07;
      ring = 1.0 - smoothstep(w, w + aa, abs(r - 0.93));
      // 朝向缺口 + 箭头
      float ang = atan(q.y, q.x);
      float gap = smoothstep(0.2, 0.26, abs(ang));
      ring *= gap;
      vec2 t = q - vec2(1.0, 0.0);
      float tri = max(abs(t.y) * 1.25 + t.x * 0.9 - 0.2, -t.x - 0.16);
      float arrow = 1.0 - smoothstep(0.0, aa * 1.5, tri);
      ring = max(ring, arrow);
      fill = smoothstep(0.45, 0.93, r) * step(r, 0.93) * 0.16;
      if (style > 2.5) {
        // 玩家：内圈一环缓慢转动的刻度
        float a2 = atan(p.y, p.x) + uTime * 0.6;
        float dash = smoothstep(0.25, 0.35, abs(fract(a2 / 6.2831853 * 12.0) - 0.5));
        float inner = (1.0 - smoothstep(0.022, 0.022 + aa, abs(r - 0.76))) * dash;
        ring = max(ring, inner * 0.85);
        fill *= 1.35;
      }
    }
    float halo = exp(-pow(max(r - 0.93, 0.0) * 7.0, 2.0)) * step(0.93, r) * 0.35;
    float a = saturate(ring + fill) * vCol.a;
    alpha = a;
    col = vCol.rgb * (0.85 + 0.6 * ring);
    glow = vCol.rgb * (ring * 0.55 + halo) * vCol.a;
  }
  if (alpha + glow.r + glow.g + glow.b < 0.004) discard;
  gl_FragColor = vec4(col * alpha + glow, alpha);
  ${aa}
}
`;
class GO {
    mesh;
    geo;
    posR;
    col;
    style;
    capacity;
    count = 0;
    material;
    constructor(t = 160) {
        this.capacity = t, this.geo = new Cf, this.geo.setAttribute("position", new Ae([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)), this.geo.setIndex([0, 2, 1, 0, 3, 2]), this.posR = new Qs(new Float32Array(t * 4), 4), this.col = new Qs(new Float32Array(t * 4), 4), this.style = new Qs(new Float32Array(t * 4), 4);
        for (const e of [this.posR, this.col, this.style]) e.setUsage(Pi);
        this.geo.setAttribute("aPosR", this.posR), this.geo.setAttribute("aCol", this.col), this.geo.setAttribute("aStyle", this.style), this.material = new An({
            uniforms: {
                ...UniformsUtils.clone(UniformsLib.fog),
                uTime: fs.uTime
            },
            vertexShader: HO,
            fragmentShader: $O,
            transparent: !0,
            depthWrite: !1,
            fog: !0,
            blending: Fh,
            blendSrc: Cr,
            blendDst: mo,
            blendSrcAlpha: Cr,
            blendDstAlpha: mo,
            polygonOffset: !0,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2
        }), this.mesh = new Sn(this.geo, this.material), this.mesh.name = "unit-rings", this.mesh.frustumCulled = !1, this.mesh.matrixAutoUpdate = !1, this.mesh.renderOrder = 4, this.mesh.visible = !1
    }
    begin() {
        this.count = 0
    }
    push(t, e, s, i, a, o, r, l = 0, c = 1) {
        if (this.count >= this.capacity) return;
        const f = this.count++,
            d = this.posR.array;
        d[f * 4] = t, d[f * 4 + 1] = e, d[f * 4 + 2] = s, d[f * 4 + 3] = i;
        const h = this.col.array;
        h[f * 4] = a.r, h[f * 4 + 1] = a.g, h[f * 4 + 2] = a.b, h[f * 4 + 3] = o;
        const u = this.style.array;
        u[f * 4] = r, u[f * 4 + 1] = l, u[f * 4 + 2] = c
    }
    end() {
        this.geo.instanceCount = this.count, this.mesh.visible = this.count > 0, this.count !== 0 && (this.posR.needsUpdate = !0, this.col.needsUpdate = !0, this.style.needsUpdate = !0)
    }
    dispose() {
        this.geo.dispose(), this.material.dispose()
    }
}
const zp = 32,
    VO = `
#include <common>
attribute vec4 aPosR;
attribute vec4 aDim;
attribute vec3 aCol;
varying vec2 vCell;
varying vec3 vN;
varying vec3 vW;
varying vec3 vCol;
varying vec3 vT;
void main() {
  // position.x = 绕一圈的 0..1，position.y = 自下而上的 0..1
  float a = position.x * 6.2831853;
  float t = position.y;
  float crack = aDim.w;
  // 略微收顶；解除时整圈外扩
  float R = aPosR.w * (1.0 - 0.12 * t * t) * (1.0 + 0.22 * crack);
  vec3 n = vec3(cos(a), 0.0, sin(a));
  vec3 w = vec3(aPosR.x, aPosR.y + t * aDim.x, aPosR.z) + n * R;
  // 六边格坐标：周向 aDim.y 格，纵向按格宽换算(格子保持正六边形)
  float cellW = 6.2831853 * aPosR.w / aDim.y;
  vCell = vec2(position.x * aDim.y, t * aDim.x / cellW);
  vN = n;
  vW = w;
  vCol = aCol;
  vT = vec3(t, aDim.z, crack);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`,
    WO = `
#include <common>
${zf}
uniform float uTime;
varying vec2 vCell;
varying vec3 vN;
varying vec3 vW;
varying vec3 vCol;
varying vec3 vT;
void main() {
  // 到最近格心的六边形距离 d：格心 0，格边 0.5
  const vec2 s = vec2(1.0, 1.7320508);
  vec2 p = vCell;
  vec4 hc = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hc.xy * s, p - (hc.zw + 0.5) * s);
  vec2 q = abs(dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw);
  float d = max(dot(q, s * 0.5), q.x);
  float t = vT.x;
  float crack = vT.z;
  // 格线：离格边 1.3 个像素以内(总宽两三个像素)；解除时线向格心收拢变粗
  float aa = fwidth(d) + 1e-4;
  float edge = 0.5 - d;
  float lw = aa * 1.0 + crack * 0.3;
  float line = 1.0 - smoothstep(lw, lw + aa, edge);
  // 填充：薄玻璃，靠近格边略浓
  float fill = 0.5 + 0.5 * smoothstep(0.1, 0.5, d);
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.6);
  // 扫光：自下而上，两秒一次
  float sweep = fract(uTime * 0.5);
  float band = exp(-pow((t - sweep) * 5.0, 2.0)) * smoothstep(0.0, 0.1, sweep) * (1.0 - smoothstep(0.85, 1.0, sweep));
  // 上下两端渐隐
  float fade = smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.84, 1.0, t)) * vT.y * (1.0 - crack);
  float glow = (line * (0.3 + 0.8 * band + 0.4 * fres + 1.6 * crack) + fill * (0.035 + 0.16 * band + 0.1 * fres)) * fade;
  float alpha = (line * 0.3 + fill * 0.1) * fade;
  if (glow + alpha < 0.004) discard;
  // 填充的本色(预乘) + 叠加的发光
  gl_FragColor = vec4(vCol * alpha * 0.45 + kitAdditive(vCol * glow), alpha);
  ${aa}
}
`;
class jO {
    mesh;
    geo;
    posR;
    dim;
    col;
    capacity;
    count = 0;
    material;
    constructor(t = 16) {
        this.capacity = t;
        const e = new Cf,
            s = [],
            i = [];
        for (let a = 0; a <= zp; a++) s.push(a / zp, 0, 0, a / zp, 1, 0);
        for (let a = 0; a < zp; a++) {
            const o = a * 2;
            i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
        }
        e.setAttribute("position", new Ae(s, 3)), e.setIndex(i), this.posR = new Qs(new Float32Array(t * 4), 4), this.dim = new Qs(new Float32Array(t * 4), 4), this.col = new Qs(new Float32Array(t * 3), 3);
        for (const a of [this.posR, this.dim, this.col]) a.setUsage(Pi);
        e.setAttribute("aPosR", this.posR), e.setAttribute("aDim", this.dim), e.setAttribute("aCol", this.col), e.instanceCount = 0, this.geo = e, this.material = new An({
            uniforms: {
                uTime: fs.uTime
            },
            vertexShader: VO,
            fragmentShader: WO,
            transparent: !0,
            depthWrite: !1,
            blending: Fh,
            blendSrc: Cr,
            blendDst: mo,
            blendSrcAlpha: Cr,
            blendDstAlpha: mo
        }), this.mesh = new Sn(e, this.material), this.mesh.name = "unit-shields", this.mesh.frustumCulled = !1, this.mesh.matrixAutoUpdate = !1, this.mesh.renderOrder = 5, this.mesh.visible = !1
    }
    begin() {
        this.count = 0
    }
    push(t, e, s, i, a, o, r, l, c) {
        if (this.count >= this.capacity) return;
        const f = this.count++,
            d = this.posR.array;
        d[f * 4] = t, d[f * 4 + 1] = e, d[f * 4 + 2] = s, d[f * 4 + 3] = i;
        const h = this.dim.array;
        h[f * 4] = a, h[f * 4 + 1] = o, h[f * 4 + 2] = l, h[f * 4 + 3] = c;
        const u = this.col.array;
        u[f * 3] = r.r, u[f * 3 + 1] = r.g, u[f * 3 + 2] = r.b
    }
    end() {
        this.geo.instanceCount = this.count, this.mesh.visible = this.count > 0, this.count !== 0 && (this.posR.needsUpdate = !0, this.dim.needsUpdate = !0, this.col.needsUpdate = !0)
    }
    dispose() {
        this.geo.dispose(), this.material.dispose()
    }
}
const f0 = {
        hero: !1,
        minion: !1,
        monster: !1,
        tower: !0,
        core: !0
    },
    qO = {
        hero: 1.32,
        minion: 1.28,
        monster: 1.17,
        tower: 1,
        core: 1
    },
    Np = [3.05, 3.55],
    XO = {
        panyue: 1.07,
        chijin: .97
    },
    n4 = 20,
    s4 = .16,
    YO = .25,
    KO = .85,
    ZO = .1,
    QO = .04,
    JO = new Ut(1, 1, 1),
    tB = .45,
    eB = {
        high: {
            shadow: .14,
            xray: .2
        },
        medium: {
            shadow: .25,
            xray: .25
        },
        low: {
            shadow: .25,
            xray: .25
        }
    };

function nB(n) {
    switch (n.kind) {
        case "hero":
            return Vx(n.heroId);
        case "minion":
            return DO(n.minionType);
        case "tower":
            return zO(n.tier, n.team);
        case "core":
            return NO(n.team);
        case "monster":
            return UO(n.monsterType)
    }
}

function sB(n) {
    switch (n.kind) {
        case "hero":
            return Md(n.radius, 2.2);
        case "minion":
            return Md(n.radius, n.minionType === "super" ? 2 : 1.2);
        case "tower":
            return Md(n.radius, 8);
        case "core":
            return Md(n.radius, 6);
        case "monster":
            return Md(n.radius, 1 + n.radius * 1.4)
    }
}

function iB(n) {
    if (n.kind === "core") return 1 / 0;
    if (n.kind === "hero") return 0;
    if (n.def.deathDur !== void 0) return n.def.deathDur;
    switch (n.kind) {
        case "minion":
            return 1.2;
        case "monster":
            return n.radius >= 1.8 ? 2.8 : 1.5;
        default:
            return 2.4
    }
}

function aB(n) {
    return n.outline !== void 0 ? n.outline : n.key.startsWith("minion:") ? 1.2 : 1.5
}

function oB(n) {
    return n.startsWith("hero:") ? 2 : n === "minion:melee" ? 24 : n.startsWith("minion:") ? 12 : n.startsWith("tower:") ? 3 : n.startsWith("monster:glimwing") || n.startsWith("monster:mossback") ? 4 : 2
}
const kd = new dt,
    Sd = new dt,
    Td = {
        x: 0,
        y: 0,
        z: 0
    },
    Ed = {
        x: 0,
        y: 0,
        visible: !1
    },
    i4 = {
        x: 0,
        y: 0,
        visible: !1
    },
    rB = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
    ];

function lB(n) {
    const t = new Ji;
    t.name = "unit-views", n.layers.units.add(t);
    const e = new Map,
        s = new Map,
        i = [],
        a = new Map,
        o = [],
        r = [],
        l = new GO(320),
        c = new jO(16),
        f = Math.hypot(as.x, as.z) || 1,
        d = -as.x / f,
        h = -as.z / f,
        u = Math.atan2(h, d);
    t.add(l.mesh), t.add(c.mesh);
    let m = n.settings.name,
        x = m !== "low",
        p = n.settings.shadows,
        g = 0,
        y = 0,
        v = -1;
    const _ = [0, 0];
    let k = !1,
        M = !1,
        S = !1;
    const b = sh(),
        w = new dt;
    let T = -1 / 0,
        E = 1 / 0,
        A = -1 / 0,
        C = 1 / 0;
    const R = {
        blue: new Ut(Yt.blue.main),
        red: new Ut(Yt.red.main),
        neutral: new Ut(Yt.neutral.main),
        player: new Ut(Yt.player.main),
        shadow: new Ut(659488),
        redIron: new Ut(.4, .2, .15),
        deadTint: new Ut(8949920),
        xSelf: new Ut(10354522),
        blessRing: new Ut(16764768),
        shield: [new Ut(5813503), new Ut(16738882)],
        xAlly: new Ut(5810943),
        xEnemy: new Ut(16734792),
        xNeutral: new Ut(15911008)
    };
    let I = n.frame.playerTeam;
    const P = D => D === 0 ? R.blue : D === 1 ? R.red : R.neutral,
        F = new Map,
        L = (D, Q) => {
            const $ = eB[m],
                ut = Math.max(.001, D.scale);
            Q.outline = p2(D.geometry, 0), Q.shadow = p2(D.geometry, $.shadow / ut), Q.xray = p2(D.geometry, $.xray / ut)
        },
        B = (D, Q) => {
            const $ = {
                outline: 1 / 0,
                shadow: 1 / 0,
                xray: 1 / 0
            };
            L(Q, $), F.set(D, {
                def: Q,
                range: $
            });
            const ut = (N, J, Z, ot) => {
                ot.setDrawRange(0, 1 / 0)
            };
            D.outline && (D.outline.onBeforeRender = (N, J, Z, ot) => {
                ot.setDrawRange(0, $.outline)
            }, D.outline.onAfterRender = ut), D.xray && (D.xray.onBeforeRender = (N, J, Z, ot) => {
                ot.setDrawRange(0, $.xray)
            }, D.xray.onAfterRender = ut), D.mesh.onBeforeShadow = (N, J, Z, ot, j) => {
                j.setDrawRange(0, $.shadow)
            }, D.mesh.onAfterShadow = (N, J, Z, ot, j) => {
                j.setDrawRange(0, 1 / 0)
            }
        },
        G = D => {
            let Q = a.get(D.key);
            if (!Q) {
                const $ = D.key.startsWith("hero:") || D.key.startsWith("minion:") || D.key.startsWith("monster:");
                Q = new ux(D.geometry, D.rig.count, oB(D.key), {
                    outline: aB(D),
                    xray: $
                }, D.key), Q.setShadows(p), Q.setOutlineVisible(x), B(Q, D), Q.addTo(t), a.set(D.key, Q), o.push(Q)
            }
            return Q
        },
        q = (D, Q) => {
            const $ = nB(D),
                ut = Zw($) ? qc($) : sB(D),
                N = D.id * .618034 % 1,
                J = sh();
            J.team.copy(P(D.team)), D.kind === "minion" && D.team === 1 && J.body.copy(R.redIron);
            let Z = qO[D.kind];
            if (D.kind === "hero") {
                const j = ut.height * ut.scale * Z;
                Z *= (j > Np[1] ? Np[1] / j : j < Np[0] ? Np[0] / j : 1) * (XO[D.heroId] ?? 1)
            }
            const ot = {
                id: D.id,
                kind: D.kind,
                team: D.team,
                def: ut,
                puppet: new of(ut, N),
                batch: G(ut),
                look: J,
                seen: !0,
                isPlayer: D.id === Q.playerId,
                alive: !0,
                x: D.pos.x,
                y: 0,
                z: D.pos.y,
                lift: 0,
                yaw: 0,
                hasYaw: !1,
                opacity: 0,
                targetOpacity: 1,
                flash: 0,
                flashBoost: 0,
                flashStart: -999,
                flashSeen: D.lastHitTime,
                sx: D.pos.x,
                sz: D.pos.y,
                stride: N,
                speed: 0,
                variant: 0,
                lastStart: D.animStart,
                lastAnim: D.anim,
                dying: -1,
                deathDur: 0,
                scale: Z,
                culled: !1,
                fresh: !0,
                pop: !k,
                radius: Math.max(D.radius, ut.radius * ut.scale * Z),
                height: ut.height * ut.scale * Z,
                hp: 1,
                ring: D.kind === "hero" ? D.id === Q.playerId ? BO : OO : D.kind === "minion" ? e4 : -1,
                tintAmount: 0,
                tintColor: new Ut(1, 1, 1),
                pulseColor: new Ut(1, 1, 1),
                pulseAmount: 0,
                pulseDur: 0,
                pulseLeft: 0,
                rimDur: 0,
                rimLeft: 0,
                spawnT: k && D.kind === "monster" && (ut.spawnDur ?? 0) > 0 && D.alive ? 0 : -1,
                hitT: 99,
                mode: 0,
                special: !1,
                shield: f0[D.kind] && D.invulnerable && D.alive ? 1 : 0,
                shieldBreak: -1,
                windup: D.kind === "hero" ? Se[D.heroId].basicAttack.windup : f0[D.kind] ? .3 : .35
            };
            return ot.deathDur = iB(ot), ot
        },
        et = (D, Q, $, ut) => {
            const N = FO($);
            if (!Zw(N)) return;
            const J = qc(N),
                Z = new of(J, ((D * 12.9898 + Q * 78.233) % 1 + 1) % 1),
                ot = sh();
            ot.team.copy(P($)), r.push({
                puppet: Z,
                batch: G(J),
                look: ot,
                x: D,
                z: Q,
                age: ut
            })
        },
        ct = D => {
            for (const Q of D.map.towers) {
                let $ = !1;
                for (const ut of D.units)
                    if (ut.kind === "tower" && Math.abs(ut.pos.x - Q.pos.x) < .5 && Math.abs(ut.pos.y - Q.pos.y) < .5) {
                        $ = !0;
                        break
                    } $ || et(Q.pos.x, Q.pos.y, Q.team, 10)
            }
        };
    ct(n.frame.state);
    const rt = () => {
            e.clear(), i.length = 0, r.length = 0, k = !1, M = !0
        },
        mt = () => {
            const D = n.camera;
            Sd.setFromMatrixPosition(D.matrixWorld);
            let Q = 1 / 0,
                $ = -1 / 0,
                ut = 1 / 0,
                N = -1 / 0;
            for (const [J, Z] of rB) {
                if (kd.set(J, Z, .5).unproject(D).sub(Sd), kd.y > -1e-4) {
                    T = A = -1 / 0, E = C = 1 / 0;
                    return
                }
                const ot = -Sd.y / kd.y,
                    j = Sd.x + kd.x * ot,
                    at = Sd.z + kd.z * ot;
                j < Q && (Q = j), j > $ && ($ = j), at < ut && (ut = at), at > N && (N = at)
            }
            T = Q, E = $, A = ut, C = N
        },
        nt = (D, Q, $, ut) => {
            const N = $ + 1.5;
            return D > T - N - ut * .9 && D < E + N && Q > A - N && Q < C + N + ut * 1.3
        },
        H = (D, Q, $) => {
            const ut = $.state,
                N = $.alpha;
            D.seen = !0, D.isPlayer = Q.id === ut.playerId;
            const J = Q.prevPos.x + (Q.pos.x - Q.prevPos.x) * N,
                Z = Q.prevPos.y + (Q.pos.y - Q.prevPos.y) * N,
                ot = D.alive;
            D.alive = Q.alive, D.x = J, D.z = Z, D.y = f0[Q.kind] ? 0 : n.terrain.heightAt(J, Z) * .6, D.hp = Q.stats.maxHp > 0 ? Q.hp / Q.stats.maxHp : 1, Q.alive && !ot && (D.fresh = !0, D.opacity = 0);
            const j = f0[Q.kind] ? 0 : Math.PI / 2 - Q.facing;
            if (!D.hasYaw || D.fresh) D.yaw = j, D.hasYaw = !0;
            else {
                let ft = j - D.yaw;
                ft -= Math.round(ft / (Math.PI * 2)) * Math.PI * 2;
                const _t = Q.kind === "hero" ? 18 : Q.kind === "minion" ? 12 : 9;
                D.yaw += ft * (1 - Math.exp(-_t * $.dt))
            }
            const Rt = Q.team === $.playerTeam || f0[Q.kind] || Q.kind === "monster" || Q.visible[$.playerTeam];
            let kt = Rt ? 1 : 0;
            if (Rt) {
                Q.bushId >= 0 && (kt = .62);
                for (let ft = 0; ft < Q.buffs.length; ft++)
                    if (Q.buffs[ft].id === "untargetable") {
                        kt = Math.min(kt, .42);
                        break
                    }
            }
            const V = ut.time - (1 - N) * xo;
            if (Q.kind === "hero" && !Q.alive) {
                const ft = V - Q.animStart;
                kt = Math.min(kt, ft < 2.2 ? 1 : 0)
            }
            D.targetOpacity = kt;
            const U = V - Q.lastHitTime;
            Q.lastHitTime !== D.flashSeen && (D.flashSeen = Q.lastHitTime, (Q.lastHitTime - D.flashStart >= YO || Q.lastHitTime < D.flashStart) && (D.flashStart = Q.lastHitTime));
            const ht = V - D.flashStart,
                lt = ht >= 0 && ht < s4 && Q.alive ? (1 - ht / s4) ** 2 : 0;
            D.flashBoost = lt * KO, D.flash = lt * (f0[Q.kind] || Q.kind === "monster" && Q.radius >= 1.2 ? QO : ZO);
            const O = D.puppet.input,
                Y = Q.anim === "attack" && (Q.animStart !== D.lastStart || D.lastAnim !== "attack");
            Y && (D.variant++, D.special = !1), D.lastStart = Q.animStart, D.lastAnim = Q.anim, O.anim = Q.anim;
            const gt = Math.max(0, V - Q.animStart);
            if (O.t = gt, O.p = Q.animDur > 0 ? Math.min(1, gt / Q.animDur) : 0, O.hp = D.hp, O.windup = D.windup, O.deathT = -1, O.variant = D.variant, O.team = D.team, O.mode = 0, D.hitT = U >= 0 ? U : 99, O.hitT = D.hitT, D.spawnT >= 0) {
                const ft = D.def.spawnDur ?? 0;
                (D.spawnT >= ft || U < D.spawnT || !Q.alive) && (D.spawnT = -1)
            }
            if (O.spawnT = D.spawnT, Q.kind === "monster" ? (Y && (D.special = D.variant % 3 === 0), D.special && Q.anim === "attack" && (O.mode |= 1), Q.targetId >= 0 && (O.mode |= 2)) : (Q.kind === "tower" || Q.kind === "core") && (Q.invulnerable && (O.mode |= 1), Q.targetId >= 0 && e.get(Q.targetId)?.kind === "hero" && (O.mode |= 2), Q.invulnerable && Q.alive ? (D.shield = Math.min(1, D.shield + $.dt * 2.5), D.shieldBreak = -1) : D.shield > 0 && (D.shieldBreak = Math.max(0, D.shieldBreak) + $.dt / tB, D.shieldBreak >= 1 && (D.shield = 0, D.shieldBreak = -1))), Q.kind === "hero") {
                for (let ft = 0; ft < Q.buffs.length; ft++) {
                    const _t = Q.buffs[ft];
                    Y && (_t.id === "panyue_passive" && _t.stacks >= 2 || _t.id === "fengling_crit" || _t.id === "chijin_ember") ? D.special = !0 : _t.id === "panyue_bulwark" && (O.mode |= 2)
                }
                D.special && Q.anim === "attack" && (O.mode |= 1)
            }
            D.mode = O.mode, Q.anim === "leap" ? D.lift = 4 * 3.4 * O.p * (1 - O.p) : Q.anim === "airborne" ? D.lift = 4 * Math.min(2.2, Math.max(.8, Q.animDur * 1.7)) * O.p * (1 - O.p) : D.lift = 0
        },
        st = D => {
            D.dying = 0, D.alive = !1, D.kind === "tower" && D.team !== 2 && et(D.x, D.z, D.team, 0)
        },
        tt = (D, Q) => {
            const $ = Q.dt,
                ut = D.targetOpacity - D.opacity;
            D.pop ? D.opacity = D.targetOpacity : D.opacity += ut * (1 - Math.exp(-(ut > 0 ? 9 : 6) * $)), D.pop = !1, Math.abs(D.targetOpacity - D.opacity) < .01 && (D.opacity = D.targetOpacity);
            const N = D.x - D.sx,
                J = D.z - D.sz,
                Z = Math.hypot(N, J);
            if (D.sx = D.x, D.sz = D.z, Z < 3 && $ > 0 && (D.stride = (D.stride + Z / (D.def.stride * D.scale)) % 1, D.speed += (Z / $ - D.speed) * Math.min(1, $ * 12)), D.spawnT >= 0 && (D.spawnT += $), D.opacity <= .01 || !nt(D.x, D.z, D.radius, D.height + D.lift)) {
                D.culled = !0, D.fresh = !1;
                return
            }
            const ot = D.puppet.input;
            ot.time = g, ot.stride = D.stride, ot.speed = D.speed, D.dying >= 0 && (ot.anim = "dead", ot.t = D.dying, ot.p = Number.isFinite(D.deathDur) ? Math.min(1, D.dying / D.deathDur) : Math.min(1, D.dying / 3), ot.deathT = D.dying, ot.hp = 0, ot.spawnT = -1, ot.hitT = 99), (D.culled || D.fresh) && D.puppet.snap(), D.culled = !1, D.fresh = !1, D.puppet.update(D.lastStart + D.mode * 1e-4 + (ot.spawnT >= 0 ? 5e-4 : 0), $, D.x, D.y + D.lift, D.z, D.yaw, D.scale);
            const j = D.look,
                at = D.puppet.output;
            j.opacity = D.opacity, j.flash = D.flash, j.glow = at.glow;
            const Rt = 1 + D.flashBoost;
            j.body.copy(D.kind === "minion" && D.team === 1 ? R.redIron : JO).multiplyScalar(Rt), j.team.copy(P(D.team)).multiplyScalar(Rt);
            let kt = D.tintAmount,
                V = D.tintColor;
            if (D.pulseLeft > 0) {
                D.pulseLeft -= $;
                const lt = D.pulseLeft > 0 ? D.pulseAmount * (D.pulseLeft / D.pulseDur) : 0;
                lt > kt && (kt = lt, V = D.pulseColor)
            }
            at.tint > kt ? (j.tint.setHex(at.tintColor), j.tintAmount = at.tint) : (j.tint.copy(V), j.tintAmount = kt);
            let U = 0;
            const ht = D.alive && D.dying < 0 && D.team !== 2 && (D.kind === "hero" || D.kind === "minion") ? _[D.team] : 0;
            if (ht > 0 && (U = ht < 5 ? .3 + .22 * Math.cos(g * 9) : .52, D.kind === "minion" && (j.glow *= 1.3)), D.rimLeft > 0 && (D.rimLeft -= $, D.rimLeft > 0 && (U = Math.max(U, Math.min(1, D.rimLeft / D.rimDur * 3)))), j.rim = U, j.xrayAmount = D.alive && D.dying < 0 && D.spawnT < 0 ? 1 : 0, j.xray.copy(D.isPlayer ? R.xSelf : D.team === 2 ? R.xNeutral : D.team === I ? R.xAlly : R.xEnemy), D.dying >= 0 && Number.isFinite(D.deathDur)) {
                const lt = D.deathDur - D.dying;
                lt < .4 && (j.opacity = Math.max(0, D.opacity * (lt / .4)))
            }
            if (D.batch.push(D.puppet.skeleton, j), y++, D.shield > 0 && D.team !== 2 && D.dying < 0) {
                const lt = Math.max(0, D.shieldBreak);
                D.kind === "core" ? c.push(D.x, .95, D.z, 3.05, 5.4, 16, R.shield[D.team], D.shield * D.opacity, lt) : c.push(D.x, .36, D.z, D.height > 9.2 ? 2.1 : 1.9, D.height - 3.3, 12, R.shield[D.team], D.shield * D.opacity, lt)
            }
            if (!f0[D.kind] && D.dying < 0) {
                const O = n.terrain.inWater(D.x, D.z) ? n.terrain.waterLevel + .03 : D.y / .6 + .05,
                    Y = D.opacity * (p ? 1 : 1.4),
                    gt = 1 / (1 + D.lift * .35),
                    ft = D.radius * .25 + D.lift * .5;
                if (l.push(D.x, O, D.z, D.radius * .62 * gt, R.shadow, .45 * Y * gt, t4), l.push(D.x + d * ft, O, D.z + h * ft, D.radius * 1.5 * gt, R.shadow, .3 * Y * gt, t4, u, 1.45), D.ring >= 0 && D.alive) {
                    const _t = D.isPlayer ? R.player : P(D.team);
                    l.push(D.x, O + .01, D.z, D.radius * (D.kind === "hero" ? 1.3 : 1.15), _t, (D.kind === "hero" ? .85 : .6) * Y, D.ring, Math.PI / 2 - D.yaw), ht > 0 && D.kind === "minion" && l.push(D.x, O + .012, D.z, D.radius * 1.34, R.blessRing, (ht < 5 ? .35 + .25 * Math.cos(g * 9) : .6) * Y, e4)
                }
            }
        },
        it = {
            name: "units",
            get instanceCount() {
                return y
            },
            update(D) {
                const Q = D.state;
                g += D.dt, I = D.playerTeam, _[0] = Q.teams[0].blessingLeft, _[1] = Q.teams[1].blessingLeft, Q.time < v - .5 && rt(), v = Q.time, M && (M = !1, ct(Q)), mt();
                for (let ut = 0; ut < i.length; ut++) i[ut].seen = !1;
                s.clear();
                const $ = Q.units;
                for (let ut = 0; ut < $.length; ut++) {
                    const N = $[ut];
                    s.set(N.id, N);
                    let J = e.get(N.id);
                    J ? J.dying >= 0 && (J.dying = -1, J.fresh = !0) : (J = q(N, Q), e.set(N.id, J), i.push(J)), H(J, N, D)
                }
                k = !0;
                for (let ut = 0; ut < o.length; ut++) o[ut].begin();
                l.begin(), c.begin(), y = 0;
                for (let ut = i.length - 1; ut >= 0; ut--) {
                    const N = i[ut];
                    if (!N.seen) {
                        if (N.dying < 0) {
                            if (N.kind === "hero" || N.deathDur <= 0) {
                                e.delete(N.id), i.splice(ut, 1);
                                continue
                            }
                            st(N)
                        }
                        if (N.dying += D.dt, N.flash = 0, N.flashBoost = 0, N.dying >= N.deathDur) {
                            e.delete(N.id), i.splice(ut, 1);
                            continue
                        }
                    }
                    tt(N, D)
                }
                for (let ut = 0; ut < r.length; ut++) {
                    const N = r[ut];
                    if (N.age += D.dt, !nt(N.x, N.z, 3, 3)) continue;
                    const J = N.puppet.input;
                    J.anim = "idle", J.time = g, J.t = N.age, J.p = Math.min(1, N.age / 1.2), N.puppet.update(0, D.dt, N.x, 0, N.z, 0, 1), N.look.glow = N.puppet.output.glow, N.batch.push(N.puppet.skeleton, N.look), y++
                }
                if (S) {
                    n.rig.getFocus(w);
                    for (const ut of Qw()) {
                        const N = qc(ut),
                            J = G(N);
                        if (J.count > 0) continue;
                        const Z = new of(N, 0);
                        Z.update(0, 0, w.x, 0, w.z, 0, 1), J.push(Z.skeleton, b)
                    }
                    c.push(w.x, .36, w.z, 1.9, 4, 12, R.shield[0], 1, 0)
                }
                for (let ut = 0; ut < o.length; ut++) o[ut].end();
                l.end(), c.end()
            },
            prewarm() {
                for (const D of Qw()) G(qc(D));
                return S = !0, () => {
                    S = !1
                }
            },
            setQuality(D) {
                m = D.name, x = D.name !== "low", p = D.shadows;
                for (const Q of o) {
                    Q.setShadows(p), Q.setOutlineVisible(x);
                    const $ = F.get(Q);
                    $ && L($.def, $.range)
                }
            },
            pickUnit(D, Q, $) {
                let ut = -1,
                    N = 1 / 0;
                for (let J = 0; J < i.length; J++) {
                    const Z = i[J];
                    if (!Z.seen || !Z.alive || Z.id === $.playerId || Z.opacity < .3 || Z.culled) continue;
                    const ot = Math.min(1.6, Z.height * .45);
                    if (n.worldToScreen(Z.x, Z.y + Z.lift + ot, Z.z, Ed), !Ed.visible) continue;
                    n.worldToScreen(Z.x + Z.radius + .3, Z.y + Z.lift + ot, Z.z, i4);
                    const j = Math.max(24, Math.abs(i4.x - Ed.x) * 1.2),
                        at = Math.max(j, j * Math.min(2.2, Z.height / (Z.radius * 2.6 + .4))),
                        Rt = Ed.x - D,
                        kt = Ed.y - Q,
                        V = Z.team !== I;
                    let U = (Rt / j) ** 2 + (kt / at) ** 2;
                    if (U > 1) {
                        if (!V) continue;
                        const lt = (Rt / (j + n4)) ** 2 + (kt / (at + n4)) ** 2;
                        if (lt > 1) continue;
                        U = 2 + lt
                    }
                    let ht = V ? Z.kind === "hero" ? .5 : .8 : 1.6;
                    V && f0[Z.kind] && s.get(Z.id)?.invulnerable && (ht = 1.5), U * ht < N && (N = U * ht, ut = Z.id)
                }
                return ut
            },
            getInfo(D, Q) {
                const $ = e.get(D);
                return $ ? (Q.id = D, Q.kind = $.kind, Q.x = $.x, Q.y = $.y + $.lift, Q.z = $.z, Q.height = $.height, Q.radius = $.radius, Q.opacity = $.opacity, Q.facing = Math.PI / 2 - $.yaw, Q.alive = $.dying < 0 && $.alive, Q.variant = $.variant, Q.spawning = $.spawnT >= 0 && $.dying < 0, !0) : !1
            },
            getAttach(D, Q, $) {
                const ut = e.get(D);
                return ut ? (!ut.culled && (ut.puppet.attach(Q, Td) || ut.puppet.attach("chest", Td)) ? $.set(Td.x, Td.y, Td.z) : $.set(ut.x, ut.y + ut.lift + ut.height * .6, ut.z), !0) : !1
            },
            setTint(D, Q, $) {
                const ut = e.get(D);
                ut && (ut.tintColor.set(Q), ut.tintAmount = $)
            },
            flashTint(D, Q, $, ut) {
                const N = e.get(D);
                !N || !(ut > 0) || (N.pulseColor.set(Q), N.pulseAmount = $, N.pulseDur = ut, N.pulseLeft = ut)
            },
            flashRim(D, Q) {
                const $ = e.get(D);
                !$ || !(Q > 0) || ($.rimDur = Q, $.rimLeft = Q)
            },
            reset() {
                rt(), v = -1
            },
            dispose() {
                n.layers.units.remove(t);
                for (const D of o) D.dispose();
                F.clear(), l.dispose(), c.dispose(), e.clear(), s.clear(), i.length = 0, r.length = 0, a.clear(), o.length = 0
            }
        };
    return n.setUnitQuery({
        getPosition(D, Q) {
            const $ = e.get(D);
            return $ ? (Q.set($.x, $.y + $.lift, $.z), !0) : !1
        },
        getHeight(D) {
            const Q = e.get(D);
            return Q ? Q.height : 2
        }
    }), it
}
