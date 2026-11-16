// GENERATED FILE — mechanical port of portraits: preview poses cB + framing Ac/a4 + pose params fB + fallback D8/mB + live preview gB + card composer l4 + offscreen stage N8 + idle queue F8 + cache xB/j1 (bundle 58434-58887).
// Source: recon/original/bundle.pretty.js lines 58434-58887
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { HERO_IDS as kr, heroes as Se } from "../../data";
import { ACESFilmicToneMapping as sM, Color as Ut, DirectionalLight as DM, HemisphereLight as LM, Mesh as Sn, PCFSoftShadowMap as P1, PerspectiveCamera as Yi, SRGBColorSpace as ri, Scene as wM, SpotLight as PM, WebGLRenderer as cx } from "three";
import { pt } from "../../view/models/rig";
import { Qc } from "../../view/shaderKit";
import { Ls } from "../../view/models/builder";
import { Vx, of, qc } from "../../view/models/creatures";
import { sh, ux } from "../../view/unitgl";
import { Yt } from "../../view/palette";
import { z } from "./uiKit";

export { cB };
export { Ac };
export { a4 };
export { fB };
export { o4 };
export { r4 };
export { dB };
export { v3 };
export { hB };
export { uB };
export { I8 };
export { P8 };
export { pB };
export { D8 };
export { mB };
export { gB };
export { jd };
export { j1 };
export { l4 };
export { dh };
export { c4 };
export { k2 };
export { z8 };
export { N8 };
export { F8 };
export { xB };

const cB = {
        panyue: {
            cast_s1: ["dash", .7],
            cast_s2: ["cast_s2", 1.1],
            cast_ult: ["leap", 1]
        },
        chijin: {
            cast_s1: ["cast_s1", .9],
            cast_s2: ["dash", .55],
            cast_ult: ["spin", 1.7]
        },
        xingli: {
            cast_s1: ["cast_s1", .9],
            cast_s2: ["cast_s2", 1],
            cast_ult: ["cast_ult", 1.5]
        },
        fengling: {
            cast_s1: ["cast_s1", 1],
            cast_s2: ["dash", .5],
            cast_ult: ["cast_ult", 1.2]
        },
        yeque: {
            cast_s1: ["dash", .45],
            cast_s2: ["cast_s2", .8],
            cast_ult: ["cast_ult", 1]
        }
    },
    Ac = {
        side: .07,
        top: .06,
        bottom: .12
    },
    a4 = {
        top: 3.2,
        halfW: 1.2
    },
    fB = {
        panyue: {
            drop: .3,
            dist: 3.8,
            yaw: -14,
            x: .06,
            anim: "channel"
        },
        chijin: {
            drop: .26,
            dist: 3,
            yaw: -12,
            x: -.08
        },
        xingli: {
            drop: .26,
            dist: 2.75,
            yaw: -18,
            x: .04
        },
        fengling: {
            drop: .24,
            dist: 2.75,
            yaw: 26,
            x: .06,
            anim: "channel"
        },
        yeque: {
            drop: .24,
            dist: 2.7,
            yaw: -22,
            x: 0,
            anim: "attack",
            p: .17,
            variant: 0
        }
    },
    o4 = new Map,
    r4 = new Float32Array(512);

function dB(n, t, e) {
    const s = n.rig.count,
        i = s * 8 <= r4.length ? r4 : new Float32Array(s * 8);
    t.skeleton.pack(i, 0);
    const a = n.geometry.attributes.position,
        o = n.geometry.attributes.aSkin,
        r = a.array,
        l = o.array,
        c = [0, 0, 0],
        f = [0, 0, 0],
        d = (h, u, m, x, p) => {
            const g = h * 8,
                y = i[g + 4],
                v = i[g + 5],
                _ = i[g + 6],
                k = i[g + 7],
                M = v * x - _ * m + k * u,
                S = _ * u - y * x + k * m,
                b = y * m - v * u + k * x,
                w = i[g + 3];
            p[0] = i[g] + w * (u + 2 * (v * b - _ * S)), p[1] = i[g + 1] + w * (m + 2 * (_ * M - y * b)), p[2] = i[g + 2] + w * (x + 2 * (y * S - v * M))
        };
    for (let h = 0; h < a.count; h += 3) {
        const u = r[h * 3],
            m = r[h * 3 + 1],
            x = r[h * 3 + 2];
        d(l[h * 3], u, m, x, f);
        const p = l[h * 3 + 2];
        p < .999 && (d(l[h * 3 + 1], u, m, x, c), f[0] = c[0] + (f[0] - c[0]) * p, f[1] = c[1] + (f[1] - c[1]) * p, f[2] = c[2] + (f[2] - c[2]) * p), f[0] < e.minX && (e.minX = f[0]), f[0] > e.maxX && (e.maxX = f[0]), f[1] < e.minY && (e.minY = f[1]), f[1] > e.maxY && (e.maxY = f[1]), f[2] > e.maxZ && (e.maxZ = f[2])
    }
}
const v3 = {
        panyue: [-.44, .44],
        chijin: [-.38, .44],
        xingli: [.25, .8],
        fengling: [.25, .8],
        yeque: [.25, .8]
    },
    hB = 48;

function uB(n, t) {
    const e = o4.get(n);
    if (e) return e;
    const s = {
            minX: 1 / 0,
            maxX: -1 / 0,
            minY: 0,
            maxY: -1 / 0,
            maxZ: -1 / 0
        },
        i = {
            minX: 1 / 0,
            maxX: -1 / 0,
            minY: 0,
            maxY: -1 / 0,
            maxZ: -1 / 0
        },
        a = new of(t, .37),
        o = a.input;
    o.windup = .35;
    const r = (h, u, m, x, p) => {
            o.anim = h, o.p = u, o.t = h === "idle" ? 1.3 : u * .8, o.time = 1.3, o.variant = m, a.snap(), a.update(0, 0, 0, 0, 0, x, 1), a.settle(), dB(t, a, p)
        },
        [l, c] = v3[n];
    for (let h = 0; h <= 8; h++) r("idle", 0, 0, l + c * Math.sin((h / 8 * 2 - 1) * Math.PI * .5), s);
    for (const h of [0, 1])
        for (const u of [.2, .35, .5])
            for (const m of [l - c, l, l + c]) r("attack", u, h, m, i);
    const f = (s.maxX - s.minX) * .25,
        d = {
            minX: Math.min(s.minX, Math.max(i.minX, s.minX - f)),
            maxX: Math.max(s.maxX, Math.min(i.maxX, s.maxX + f)),
            minY: 0,
            maxY: Math.max(s.maxY, Math.min(i.maxY, s.maxY * 1.12)),
            maxZ: s.maxZ
        };
    return o4.set(n, d), d
}

function I8(n) {
    const t = new wM,
        e = new Yi(28, 1, .3, 80),
        s = new DM(Yt.env.sun, 2.9);
    if (s.position.set(-3.2, 6.5, 5.5), n) {
        s.castShadow = !0, s.shadow.mapSize.set(1024, 1024);
        const a = s.shadow.camera;
        a.left = a.bottom = -4.5, a.right = a.top = 4.5, a.near = 1, a.far = 24, s.shadow.bias = -6e-4, s.shadow.normalBias = .04
    }
    t.add(s, s.target), t.add(new LM(14674175, 7170176, 1.9));
    const i = new PM(16777215, 26, 14, 1.4);
    return i.position.set(2.6, 3.4, -3.4), t.add(i), {
        scene: t,
        camera: e,
        key: s,
        rim: i
    }
}

function P8(n) {
    n.outputColorSpace = ri, n.toneMapping = sM, n.toneMappingExposure = 1.2, n.setClearColor(0, 0)
}

function pB(n, t) {
    const e = new Ls;
    e.crease = 30, e.paint(1317946, {
        c2: 2898544
    }), e.lathe([
        [-.36, t * .84],
        [-.16, t * 1],
        [-.08, t * 1],
        [-.06, t * .95],
        [0, t * .93]
    ], {
        seg: 24
    }), e.paint(14198856, {
        gloss: 1
    }), e.lathe([
        [-.125, t * 1.015],
        [-.085, t * 1.015],
        [-.08, t * .97]
    ], {
        seg: 24,
        cap0: !1,
        cap1: !1
    }), e.g(pt(0, .002, 0), () => e.torus(t * .66, .018, .01, 32, 4, {
        crease: 30
    }));
    const s = [n.r, n.g, n.b];
    e.paint(s, {
        glow: .5
    }), e.g(pt(0, .004, 0), () => e.torus(t * .8, .03, .01, 40, 4, {
        crease: 30
    }));
    const i = [];
    for (let a = 0; a < 16; a++) {
        const o = a / 16 * Math.PI * 2,
            r = (a % 2 === 0 ? .56 : .3) * t;
        i.push([Math.cos(o) * r, Math.sin(o) * r])
    }
    return e.paint([s[0] * .5, s[1] * .5, s[2] * .5], {
        glow: .12
    }), e.g(pt(0, .004, 0, -90, 0, 0), () => e.extrude(i, .006, 0)), e.build()
}

function D8(n, t, e, s, i) {
    const a = Se[s];
    if (i) {
        const l = n.createLinearGradient(0, 0, 0, e);
        l.addColorStop(0, a.palette.secondary), l.addColorStop(1, "#0b1020"), n.fillStyle = l, n.fillRect(0, 0, t, e)
    } else n.clearRect(0, 0, t, e);
    const o = t / 2,
        r = Math.min(t, e);
    n.fillStyle = a.palette.primary, n.beginPath(), n.ellipse(o, e * (i ? .98 : .9), r * .36, r * .34, 0, Math.PI, 0), n.fill(), n.fillStyle = a.palette.accent, n.beginPath(), n.arc(o, e * (i ? .46 : .42), r * .17, 0, Math.PI * 2), n.fill(), n.fillStyle = a.palette.glow, n.font = `bold ${Math.round(r*.2)}px "PingFang SC","Microsoft YaHei",sans-serif`, n.textAlign = "center", n.textBaseline = "middle", n.fillText(a.name.slice(0, 1), o, e * (i ? .47 : .43))
}

function mB(n, t) {
    let e = t;
    const s = () => {
        const i = Math.max(1, n.clientWidth || n.width),
            a = Math.max(1, n.clientHeight || n.height);
        n.width !== i && (n.width = i), n.height !== a && (n.height = a);
        const o = n.getContext("2d");
        o && D8(o, i, a, e, !1)
    };
    return s(), {
        setHero(i) {
            e = i, s()
        },
        play() {},
        resize: s,
        dispose() {}
    }
}

function gB(n, t) {
    let e;
    try {
        e = new cx({
            canvas: n,
            antialias: !0,
            alpha: !0,
            premultipliedAlpha: !0,
            powerPreference: "high-performance"
        })
    } catch {
        return mB(n, t)
    }
    P8(e), e.shadowMap.enabled = !0, e.shadowMap.type = P1;
    const s = I8(!0),
        i = Qc({
            vertexColors: !0,
            steps: 2,
            rim: .2,
            specular: .7,
            gloss: 40,
            fog: !1
        });
    let a = null,
        o, r, l = null;
    const c = sh();
    c.team.set(Yt.blue.main);
    let f = t,
        d = "idle",
        h = 0,
        u = 0,
        m = 0,
        x = 0,
        p = .3,
        g = !1,
        y = 0,
        v = performance.now();
    const _ = b => {
            f = b, o = qc(Vx(b)), r = new of(o, .37), l && (l.removeFrom(s.scene), l.dispose()), l = new ux(o.geometry, o.rig.count, 1, {
                outline: 1.6
            }, `preview:${b}`), l.addTo(s.scene);
            const w = new Ut(Se[b].palette.glow);
            s.rim.color.copy(w).lerp(new Ut(1, 1, 1), .35), a && (s.scene.remove(a), a.geometry.dispose()), a = new Sn(pB(w, b === "panyue" ? 1.5 : 1.12), i), a.receiveShadow = !0, s.scene.add(a), d = "idle", h = 0, r.snap(), k()
        },
        k = () => {
            const b = e.domElement.width / Math.max(1, e.domElement.height),
                w = uB(f, o),
                T = s.camera,
                E = Math.tan(T.fov * Math.PI / 360),
                A = E * b,
                C = (w.minX + w.maxX) / 2,
                R = (w.maxX - w.minX) / 2,
                I = -.36,
                F = w.maxY - I,
                L = Math.max(0, w.maxZ),
                B = Math.max(1, n.clientHeight || e.domElement.height / e.getPixelRatio()),
                G = Math.min(.24, Math.max(Ac.top, hB / B + .015)),
                q = R / (A * (1 - 2 * Ac.side)) + L * .6,
                et = F / (2 * E * (1 - G - Ac.bottom)) + L * .5,
                ct = Math.max(a4.halfW / (A * (1 - 2 * Ac.side)), (a4.top - I) / (2 * E * (1 - G - Ac.bottom))),
                rt = Math.max(q, et, ct),
                mt = I + E * rt * (1 - 2 * Ac.bottom);
            T.aspect = b, T.position.set(C, mt + rt * .12, rt), T.lookAt(C, mt, 0), T.updateProjectionMatrix()
        },
        M = () => {
            if (g) return;
            const b = Math.max(1, n.clientWidth || n.width),
                w = Math.max(1, n.clientHeight || n.height),
                T = Math.min(2, window.devicePixelRatio || 1);
            e.setPixelRatio(T), e.setSize(b, w, !1), k()
        },
        S = b => {
            if (g) return;
            y = requestAnimationFrame(S);
            const w = Math.min(.1, Math.max(0, (b - v) / 1e3));
            if (v = b, !n.isConnected || document.hidden || !l) return;
            x += w, p = v3[f][0] + Math.sin(x * .5) * v3[f][1];
            const T = r.input;
            d !== "idle" && (h += w, h >= u && (d = "idle", h = 0)), T.anim = d, T.time = x, T.t = d === "idle" ? x : h, T.p = d === "idle" ? 0 : Math.min(1, h / u), T.variant = m, T.windup = .35, T.stride = 0, T.speed = 0;
            const E = d === "leap" ? 4 * 1.5 * T.p * (1 - T.p) : 0;
            r.update(m * 10 + (d === "idle" ? 0 : 1), w, 0, E, 0, p, 1), c.glow = r.output.glow, l.begin(), l.push(r.skeleton, c), l.end(), e.render(s.scene, s.camera)
        };
    return _(t), M(), y = requestAnimationFrame(S), {
        setHero(b) {
            g || b === f || _(b)
        },
        play(b) {
            if (g) return;
            const w = cB[f][b] ?? [b, .9];
            d = w[0], u = w[1], h = 0, b === "attack" && m++
        },
        resize: M,
        dispose() {
            g || (g = !0, cancelAnimationFrame(y), l?.dispose(), a?.geometry.dispose(), i.dispose(), s.key.shadow.map?.dispose(), e.dispose(), e.forceContextLoss())
        }
    }
}
const jd = 192,
    j1 = new Map;

function l4(n, t) {
    const e = Se[n],
        s = document.createElement("canvas");
    s.width = s.height = jd;
    const i = s.getContext("2d");
    if (!i) return "";
    if (!t) return D8(i, jd, jd, n, !0), s.toDataURL("image/png");
    const a = jd,
        o = new Ut(e.palette.primary).lerp(new Ut(659494), .72),
        r = new Ut(e.palette.primary).lerp(new Ut(1055292), .35),
        l = i.createLinearGradient(0, 0, 0, a);
    l.addColorStop(0, `#${r.getHexString()}`), l.addColorStop(1, `#${o.getHexString()}`), i.fillStyle = l, i.fillRect(0, 0, a, a);
    const c = new Ut(e.palette.glow),
        f = i.createRadialGradient(a * .5, a * .42, a * .05, a * .5, a * .46, a * .62);
    f.addColorStop(0, `rgba(${Math.round(c.r*255)},${Math.round(c.g*255)},${Math.round(c.b*255)},0.55)`), f.addColorStop(1, "rgba(0,0,0,0)"), i.fillStyle = f, i.fillRect(0, 0, a, a), i.strokeStyle = "rgba(255,255,255,0.08)", i.lineWidth = 1;
    for (let h = 0; h < 5; h++) i.beginPath(), i.moveTo(-20 + h * 52, a), i.lineTo(60 + h * 52, 0), i.stroke();
    i.imageSmoothingQuality = "high", i.drawImage(t, 0, 0, a, a);
    const d = i.createLinearGradient(0, a * .7, 0, a);
    return d.addColorStop(0, "rgba(6,10,26,0)"), d.addColorStop(1, "rgba(6,10,26,0.5)"), i.fillStyle = d, i.fillRect(0, 0, a, a), s.toDataURL("image/png")
}
let dh = null,
    c4 = !1,
    k2 = !1;

function z8() {
    const n = dh;
    dh = null, n && (n.renderer.dispose(), n.renderer.forceContextLoss())
}

function N8(n) {
    let t = "";
    if (!c4) try {
        if (!dh) {
            const r = Math.round(jd * 1.5),
                l = document.createElement("canvas");
            l.width = l.height = r;
            const c = new cx({
                canvas: l,
                antialias: !0,
                alpha: !0,
                premultipliedAlpha: !0,
                preserveDrawingBuffer: !0
            });
            P8(c), c.setPixelRatio(1), c.setSize(r, r, !1), dh = {
                renderer: c,
                stage: I8(!1)
            }
        }
        const {
            renderer: e,
            stage: s
        } = dh, i = qc(Vx(n)), a = new of(i, .37), o = new ux(i.geometry, i.rig.count, 1, {
            outline: 1.7
        }, `portrait:${n}`);
        o.setShadows(!1), o.addTo(s.scene);
        try {
            const r = new Ut(Se[n].palette.glow);
            s.rim.color.copy(r).lerp(new Ut(1, 1, 1), .3);
            const l = fB[n],
                c = a.input;
            c.anim = l.anim ?? "idle", c.time = 1.3, c.p = l.p ?? 0, c.t = c.anim === "idle" || c.anim === "channel" ? 1.3 : c.p * .8, c.windup = .35, c.variant = l.variant ?? 0, a.update(0, 0, 0, 0, 0, l.yaw * Math.PI / 180, 1), a.settle();
            const f = sh();
            f.team.set(Yt.blue.main), f.glow = a.output.glow, o.begin(), o.push(a.skeleton, f), o.end();
            const d = {
                x: 0,
                y: 0,
                z: 0
            };
            a.attach("head", d) || (d.y = i.height * i.scale * .86);
            const h = s.camera,
                u = d.y - l.drop;
            h.aspect = 1, h.fov = 24, h.position.set(d.x + l.x, u + .1, d.z + l.dist), h.lookAt(d.x + l.x, u, d.z), h.updateProjectionMatrix(), e.clear(), e.render(s.scene, h), t = l4(n, e.domElement)
        } finally {
            o.removeFrom(s.scene), o.dispose()
        }
    } catch {
        c4 = !0, z8()
    }
    return t || (t = l4(n, null)), j1.set(n, t), t
}

function F8() {
    if (k2) return;
    if (kr.find(e => !j1.has(e)) === void 0) {
        z8();
        return
    }
    k2 = !0;
    const t = () => {
        k2 = !1;
        const e = kr.find(s => !j1.has(s));
        e !== void 0 && N8(e), F8()
    };
    typeof window.requestIdleCallback == "function" ? window.requestIdleCallback(t, {
        timeout: 400
    }) : window.setTimeout(t, 60)
}

function xB(n) {
    const t = j1.get(n);
    if (t !== void 0) return t;
    const e = N8(n);
    return F8(), e
}
