// GENERATED FILE — mechanical port of procedural mesh builder Ls + face/hair/cloth helpers (bundle 46230-47267).
// Source: recon/original/bundle.pretty.js lines 46230-47267
// (regenerate with: node tools/gen-art.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { BufferAttribute as On, BufferGeometry as Bn, Float32BufferAttribute as Ae, Matrix4 as Ke, ShapeUtils as nx, Uint16BufferAttribute as hm, Uint32BufferAttribute as um, Vector2 as Ee } from "three";
import { Am, K, Lh, Qn, Xi, bt, cw, lw, pt, sf, vp, wU } from "./rig";

export { Ls };
export { Bl };
export { Zi };
export { Li };
export { Js };
export { MU };
export { qh };
export { Cm };
export { bp };
export { Xh };
export { Ox };
export { Wd };
export { af };
export { Bx };
export { R8 };
export { _p };
export { Ko };
export { ne };
export { kU };
export { fw };
export { wp };
export { Co };

class Ls {
    pos = [];
    nor = [];
    col = [];
    fx = [];
    skin = [];
    line = [];
    mat = [];
    idx = [];
    crease = 40;
    rough = 0;
    c = [1, 1, 1];
    c2 = null;
    gloss = 0;
    glow = 0;
    glow2 = -1;
    team = 0;
    ao = 1;
    ao2 = -1;
    lineW = 1;
    matX = 0;
    matY = 0;
    matZ = 0;
    matW = 0;
    by = null;
    grain = 0;
    boneId = 0;
    soft = null;
    m = new Ke;
    stack = [];
    prims = [];
    get vertexCount() {
        return this.pos.length / 3
    }
    get triangleCount() {
        return this.idx.length / 3
    }
    paint(t, e = {}) {
        this.c = Lh(t), this.c2 = e.c2 !== void 0 ? Lh(e.c2) : null, this.gloss = e.gloss ?? 0, this.glow = e.glow ?? 0, this.glow2 = e.glow2 ?? -1, this.team = e.team ?? 0, this.ao = e.ao ?? 1, this.ao2 = e.ao2 ?? -1, this.lineW = e.line ?? (this.glow > .5 ? 0 : 1);
        const s = e.mat ?? (this.gloss >= .75 ? this.glow > .05 ? K.crystal : K.metal : this.gloss >= .3 ? K.leather : K.cloth),
            i = e.pattern ?? 0;
        return this.matX = i / 8, this.matY = i > 0 ? Xi((e.patternScale ?? 4) / 32) : 0, this.matZ = i > 0 ? Xi(e.patternAmt ?? .5) : 0, this.matW = s / 8, this.by = e.by ?? null, this.grain = e.grain ?? 0, this
    }
    bone(t) {
        return this.boneId = t, this.soft = null, this
    }
    bind(t) {
        return this.soft = t, this
    }
    g(t, e) {
        return this.stack.push(this.m.clone()), this.m.multiply(t), e(), this.m.copy(this.stack.pop()), this
    }
    sym(t) {
        return t(1), this.g(new Ke().makeScale(-1, 1, 1), () => t(-1)), this
    }
    emit(t, e, s = null, i = this.crease) {
        const a = t.length / 3,
            o = this.idx.length,
            r = this.m.elements,
            l = this.m.determinant() < 0,
            c = new Float32Array(t.length);
        for (let M = 0; M < a; M++) {
            const S = t[M * 3],
                b = t[M * 3 + 1],
                w = t[M * 3 + 2];
            if (c[M * 3] = r[0] * S + r[4] * b + r[8] * w + r[12], c[M * 3 + 1] = r[1] * S + r[5] * b + r[9] * w + r[13], c[M * 3 + 2] = r[2] * S + r[6] * b + r[10] * w + r[14], this.rough > 0) {
                const T = Math.round(c[M * 3] * 400),
                    E = Math.round(c[M * 3 + 1] * 400),
                    A = Math.round(c[M * 3 + 2] * 400);
                c[M * 3] += (vp(T, E, A, 1) - .5) * 2 * this.rough, c[M * 3 + 1] += (vp(T, E, A, 2) - .5) * 2 * this.rough, c[M * 3 + 2] += (vp(T, E, A, 3) - .5) * 2 * this.rough
            }
        }
        const f = e.length / 3,
            d = new Int32Array(e.length),
            h = new Float32Array(e.length),
            u = new Float32Array(e.length),
            m = new Uint8Array(f);
        for (let M = 0; M < f; M++) {
            const S = e[M * 3],
                b = l ? e[M * 3 + 2] : e[M * 3 + 1],
                w = l ? e[M * 3 + 1] : e[M * 3 + 2];
            d[M * 3] = S, d[M * 3 + 1] = b, d[M * 3 + 2] = w;
            const T = c[b * 3] - c[S * 3],
                E = c[b * 3 + 1] - c[S * 3 + 1],
                A = c[b * 3 + 2] - c[S * 3 + 2],
                C = c[w * 3] - c[S * 3],
                R = c[w * 3 + 1] - c[S * 3 + 1],
                I = c[w * 3 + 2] - c[S * 3 + 2],
                P = E * I - A * R,
                F = A * C - T * I,
                L = T * R - E * C,
                B = Math.hypot(P, F, L);
            B < 1e-10 || (m[M] = 1, h[M * 3] = P, h[M * 3 + 1] = F, h[M * 3 + 2] = L, u[M * 3] = P / B, u[M * 3 + 1] = F / B, u[M * 3 + 2] = L / B)
        }
        const x = new Int32Array(a + 1);
        for (let M = 0; M < f; M++)
            if (m[M])
                for (let S = 0; S < 3; S++) x[d[M * 3 + S] + 1]++;
        for (let M = 0; M < a; M++) x[M + 1] += x[M];
        const p = x.slice(0, a),
            g = new Int32Array(x[a]);
        for (let M = 0; M < f; M++)
            if (m[M])
                for (let S = 0; S < 3; S++) g[p[d[M * 3 + S]]++] = M;
        const y = i >= 180 ? -2 : Math.cos(i * sf),
            v = new Array(a);
        let k = this.pos.length / 3;
        for (let M = 0; M < f; M++) {
            if (!m[M]) continue;
            const S = u[M * 3],
                b = u[M * 3 + 1],
                w = u[M * 3 + 2];
            for (let T = 0; T < 3; T++) {
                const E = d[M * 3 + T];
                let A = 0,
                    C = 0,
                    R = 0;
                for (let L = x[E]; L < x[E + 1]; L++) {
                    const B = g[L];
                    (B === M || S * u[B * 3] + b * u[B * 3 + 1] + w * u[B * 3 + 2] >= y) && (A += h[B * 3], C += h[B * 3 + 1], R += h[B * 3 + 2])
                }
                const I = Math.hypot(A, C, R) || 1;
                A /= I, C /= I, R /= I;
                let P = v[E];
                P || (P = v[E] = []);
                let F = -1;
                for (let L = 0; L < P.length; L += 4)
                    if (P[L] * A + P[L + 1] * C + P[L + 2] * R > .9995) {
                        F = P[L + 3];
                        break
                    } F < 0 && (F = k++, P.push(A, C, R, F), this.writeVertex(c[E * 3], c[E * 3 + 1], c[E * 3 + 2], A, C, R, s ? s[E] : 0)), this.idx.push(F)
            }
        }
        if (this.idx.length > o) {
            let M = 1 / 0,
                S = 1 / 0,
                b = 1 / 0,
                w = -1 / 0,
                T = -1 / 0,
                E = -1 / 0;
            for (let A = 0; A < a; A++) M = Math.min(M, c[A * 3]), w = Math.max(w, c[A * 3]), S = Math.min(S, c[A * 3 + 1]), T = Math.max(T, c[A * 3 + 1]), b = Math.min(b, c[A * 3 + 2]), E = Math.max(E, c[A * 3 + 2]);
            this.prims.push({
                start: o,
                count: this.idx.length - o,
                size: Math.max(w - M, T - S, E - b),
                outlined: this.lineW > 0
            })
        }
    }
    writeVertex(t, e, s, i, a, o, r) {
        this.pos.push(t, e, s), this.nor.push(i, a, o);
        const l = this.c,
            c = this.c2,
            f = this.by ? Xi(this.by(t, e, s, r, i, a, o)) : r;
        let d = 1;
        if (this.grain > 0 && (d = 1 + (vp(Math.round(t * 400), Math.round(e * 400), Math.round(s * 400), 7) - .5) * 2 * this.grain), c ? this.col.push((l[0] + (c[0] - l[0]) * f) * d, (l[1] + (c[1] - l[1]) * f) * d, (l[2] + (c[2] - l[2]) * f) * d) : this.col.push(l[0] * d, l[1] * d, l[2] * d), this.fx.push(this.gloss, this.glow2 >= 0 ? bt(this.glow, this.glow2, f) : this.glow, this.team, this.ao2 >= 0 ? bt(this.ao, this.ao2, f) : this.ao), this.line.push(this.lineW), this.mat.push(this.matX, this.matY, this.matZ, this.matW), this.soft) {
            const h = this.soft(t, e, s, f);
            this.skin.push(h[0], h[1], h[2])
        } else this.skin.push(this.boneId, this.boneId, 1)
    }
    skinRings(t, e, s, i, a, o, r, l, c = 0, f = 1) {
        const d = [],
            h = r ? s : s - 1;
        for (let u = 0; u < h; u++) {
            const m = u * i,
                x = (u + 1) % s * i;
            for (let p = 0; p < i; p++) {
                const g = (p + 1) % i;
                d.push(m + p, x + p, m + g, m + g, x + p, x + g)
            }
        }
        if (!r) {
            if (a) {
                const u = t.length / 3;
                let m = 0,
                    x = 0,
                    p = 0;
                for (let g = 0; g < i; g++) m += t[g * 3], x += t[g * 3 + 1], p += t[g * 3 + 2];
                t.push(m / i, x / i, p / i), e.push(c);
                for (let g = 0; g < i; g++) d.push(u, g, (g + 1) % i)
            }
            if (o) {
                const u = (s - 1) * i,
                    m = t.length / 3;
                let x = 0,
                    p = 0,
                    g = 0;
                for (let y = 0; y < i; y++) x += t[(u + y) * 3], p += t[(u + y) * 3 + 1], g += t[(u + y) * 3 + 2];
                t.push(x / i, p / i, g / i), e.push(f);
                for (let y = 0; y < i; y++) d.push(m, u + (y + 1) % i, u + y)
            }
        }
        this.emit(t, d, e, l)
    }
    lathe(t, e = {}) {
        const s = e.seg ?? 10,
            i = e.power ?? 2,
            a = (e.phase ?? 0) * sf,
            o = [],
            r = [],
            l = t.length;
        for (let c = 0; c < l; c++) {
            const f = t[c],
                d = f[1],
                h = f[2] ?? d,
                u = f[3] ?? 0,
                m = f[4] ?? 0;
            for (let x = 0; x < s; x++) {
                const p = a + x / s * Math.PI * 2,
                    g = e.shape ? e.shape(p, c) : 1;
                o.push(u + lw(p, i) * d * g, f[0], m + cw(p, i) * h * g), r.push(c / (l - 1))
            }
        }
        return this.skinRings(o, r, l, s, e.cap0 ?? !0, e.cap1 ?? !0, !1, e.crease), this
    }
    tube(t, e = {}) {
        const s = e.seg ?? 8,
            i = e.power ?? 2,
            a = (e.phase ?? 0) * sf,
            o = e.closed ?? !1,
            r = t.length,
            l = [],
            c = [],
            f = e.up ?? [1, 0, 0];
        let d = 0,
            h = 0,
            u = 0;
        for (let m = 0; m < r; m++) {
            const x = t[m],
                p = t[o ? (m + r - 1) % r : Math.max(0, m - 1)],
                g = t[o ? (m + 1) % r : Math.min(r - 1, m + 1)];
            let y = g[0] - p[0],
                v = g[1] - p[1],
                _ = g[2] - p[2];
            const k = Math.hypot(y, v, _) || 1;
            y /= k, v /= k, _ /= k;
            let M = f[0] * y + f[1] * v + f[2] * _,
                S = f[0] - y * M,
                b = f[1] - v * M,
                w = f[2] - _ * M,
                T = Math.hypot(S, b, w);
            T < .15 && (m > 0 ? (M = d * y + h * v + u * _, S = d - y * M, b = h - v * M, w = u - _ * M) : (S = -_ * y, b = -_ * v, w = 1 - _ * _), T = Math.hypot(S, b, w) || 1), S /= T, b /= T, w /= T, d = S, h = b, u = w;
            const E = b * _ - w * v,
                A = w * y - S * _,
                C = S * v - b * y,
                R = x[3],
                I = x[4] ?? R;
            for (let P = 0; P < s; P++) {
                const F = a + P / s * Math.PI * 2,
                    L = e.shape ? e.shape(F, m) : 1,
                    B = lw(F, i) * R * L,
                    G = cw(F, i) * I * L;
                l.push(x[0] + S * B + E * G, x[1] + b * B + A * G, x[2] + w * B + C * G), c.push(o ? m / r : m / (r - 1))
            }
        }
        return this.skinRings(l, c, r, s, e.cap0 ?? !0, e.cap1 ?? !0, o, e.crease), this
    }
    ball(t, e, s, i, a = i, o = i, r = 1, l) {
        const c = wU(r),
            f = [],
            d = [];
        for (let h = 0; h < c.v.length; h += 3) f.push(t + c.v[h] * i, e + c.v[h + 1] * a, s + c.v[h + 2] * o), d.push(c.v[h + 1] * .5 + .5);
        return this.emit(f, c.t, d, l ?? 180), this
    }
    box(t, e, s, i, a, o, r = 0, l) {
        const c = i / 2,
            f = a / 2,
            d = o / 2,
            h = Math.min(r, c * .98, f * .98, d * .98),
            u = [],
            m = [],
            x = [],
            p = [c, f, d],
            g = (_, k, M, S) => _ * 8 + (k > 0 ? 4 : 0) + (M > 0 ? 2 : 0) + (S > 0 ? 1 : 0);
        for (let _ = 0; _ < 3; _++) {
            const k = (_ + 1) % 3,
                M = (_ + 2) % 3;
            for (const S of [-1, 1])
                for (const b of [-1, 1])
                    for (const w of [-1, 1]) {
                        const T = [0, 0, 0];
                        T[_] = S * p[_], T[k] = b * (p[k] - h), T[M] = w * (p[M] - h), u.push(t + T[0], e + T[1], s + T[2]), m.push(f > 0 ? T[1] / (2 * f) + .5 : 0)
                    }
        }
        const y = [t, e, s],
            v = _ => {
                let k = 0,
                    M = 0,
                    S = 0;
                for (const B of _) k += u[B * 3] - y[0], M += u[B * 3 + 1] - y[1], S += u[B * 3 + 2] - y[2];
                const b = _[0],
                    w = _[1],
                    T = _[2],
                    E = u[w * 3] - u[b * 3],
                    A = u[w * 3 + 1] - u[b * 3 + 1],
                    C = u[w * 3 + 2] - u[b * 3 + 2],
                    R = u[T * 3] - u[b * 3],
                    I = u[T * 3 + 1] - u[b * 3 + 1],
                    P = u[T * 3 + 2] - u[b * 3 + 2],
                    L = (A * P - C * I) * k + (C * R - E * P) * M + (E * I - A * R) * S >= 0 ? _ : [..._].reverse();
                for (let B = 1; B < L.length - 1; B++) x.push(L[0], L[B], L[B + 1])
            };
        for (let _ = 0; _ < 3; _++)
            for (const k of [-1, 1]) v([g(_, k, -1, -1), g(_, k, 1, -1), g(_, k, 1, 1), g(_, k, -1, 1)]);
        if (h > 0) {
            for (let _ = 0; _ < 3; _++) {
                const k = (_ + 1) % 3,
                    M = (_ + 2) % 3;
                for (const S of [-1, 1])
                    for (const b of [-1, 1]) v([g(k, S, b, -1), g(k, S, b, 1), g(M, b, 1, S), g(M, b, -1, S)])
            }
            for (const _ of [-1, 1])
                for (const k of [-1, 1])
                    for (const M of [-1, 1]) v([g(0, _, k, M), g(1, k, M, _), g(2, M, _, k)])
        }
        return this.emit(u, x, m, l), this
    }
    crystal(t, e, s = 6, i = .35, a = .18, o = .85) {
        return this.lathe([
            [0, .001],
            [e * a, t],
            [e * (1 - i), t * o],
            [e, .001]
        ], {
            seg: s,
            cap0: !1,
            cap1: !1,
            crease: 0
        })
    }
    extrude(t, e, s = 0, i) {
        let a = t,
            o = 0;
        for (let k = 0, M = a.length - 1; k < a.length; M = k++) o += a[M][0] * a[k][1] - a[k][0] * a[M][1];
        o < 0 && (a = [...a].reverse());
        const r = a.length;
        let l = 1 / 0,
            c = -1 / 0;
        for (const k of a) l = Math.min(l, k[1]), c = Math.max(c, k[1]);
        const f = k => c > l ? (k - l) / (c - l) : 0,
            d = [];
        for (let k = 0; k < r; k++) {
            const M = a[(k + r - 1) % r],
                S = a[k],
                b = a[(k + 1) % r];
            let w = S[0] - M[0],
                T = S[1] - M[1],
                E = b[0] - S[0],
                A = b[1] - S[1];
            const C = Math.hypot(w, T) || 1,
                R = Math.hypot(E, A) || 1;
            w /= C, T /= C, E /= R, A /= R;
            let I = -T - A,
                P = w + E;
            const F = Math.hypot(I, P) || 1;
            I /= F, P /= F;
            const L = Math.max(.4, I * -T + P * w);
            d.push([S[0] + I * s / L, S[1] + P * s / L])
        }
        const h = [],
            u = [],
            m = [],
            x = e / 2,
            p = Math.min(s, x * .95),
            g = s > 0 ? [
                [d, -x],
                [a, -x + p],
                [a, x - p],
                [d, x]
            ] : [
                [a, -x],
                [a, x]
            ];
        for (const [k, M] of g)
            for (const S of k) h.push(S[0], S[1], M), u.push(f(S[1]));
        for (let k = 0; k < g.length - 1; k++)
            for (let M = 0; M < r; M++) {
                const S = (M + 1) % r,
                    b = k * r + M,
                    w = k * r + S,
                    T = (k + 1) * r + S,
                    E = (k + 1) * r + M;
                m.push(b, w, T, b, T, E)
            }
        const y = g[g.length - 1][0],
            v = nx.triangulateShape(y.map(k => new Ee(k[0], k[1])), []),
            _ = (g.length - 1) * r;
        for (const k of v) {
            const M = y[k[0]],
                S = y[k[1]],
                b = y[k[2]],
                w = (S[0] - M[0]) * (b[1] - M[1]) - (S[1] - M[1]) * (b[0] - M[0]) > 0,
                T = w ? k[1] : k[2],
                E = w ? k[2] : k[1];
            m.push(_ + k[0], _ + T, _ + E), m.push(k[0], E, T)
        }
        return this.emit(h, m, u, i), this
    }
    sheet(t, e, s, i = !0, a) {
        const o = [],
            r = [];
        for (let d = 0; d <= e; d++)
            for (let h = 0; h <= t; h++) {
                const u = s(h / t, d / e);
                o.push(u[0], u[1], u[2]), r.push(d / e)
            }
        const l = [],
            c = [],
            f = t + 1;
        for (let d = 0; d < e; d++)
            for (let h = 0; h < t; h++) {
                const u = d * f + h,
                    m = u + 1,
                    x = u + f,
                    p = x + 1;
                l.push(u, m, p, u, p, x), c.push(u, p, m, u, x, p)
            }
        return this.emit(o, l, r, a ?? 180), i && this.emit(o, c, r, a ?? 180), this
    }
    torus(t, e, s = e, i = 20, a = 6, o = {}) {
        const r = [];
        for (let l = 0; l < i; l++) {
            const c = l / i * Math.PI * 2;
            r.push([Math.cos(c) * t, o.y ?? 0, Math.sin(c) * t, s, e])
        }
        return this.tube(r, {
            seg: a,
            closed: !0,
            up: [0, 1, 0],
            power: o.power,
            phase: o.phase,
            crease: o.crease
        })
    }
    limb(t, e, s, i, a = {}) {
        const o = a.bulge ?? 0,
            r = [],
            l = o !== 0 ? 4 : 1,
            c = a.flat ?? 1;
        for (let f = 0; f <= l; f++) {
            const d = f / l,
                h = bt(s, i, d) * (1 + o * Math.sin(Math.PI * d));
            r.push([bt(t[0], e[0], d), bt(t[1], e[1], d), bt(t[2], e[2], d), h, h * c])
        }
        return this.tube(r, a)
    }
    bakeGrounding(t, e = .7, s = .86) {
        const i = this.pos.length / 3;
        for (let a = 0; a < i; a++) {
            if (this.fx[a * 4 + 1] > .05) continue;
            const o = this.nor[a * 3 + 1],
                r = this.pos[a * 3 + 1],
                l = bt(e, 1, Qn(-.95, .25, o));
            this.fx[a * 4 + 3] *= l;
            const c = bt(s, 1, Xi(r / (t * .45))) * bt(.9, 1, Qn(-.9, .1, o));
            this.col[a * 3] *= c, this.col[a * 3 + 1] *= c, this.col[a * 3 + 2] *= c
        }
    }
    build() {
        const t = new Bn;
        t.setAttribute("position", new Ae(this.pos, 3)), t.setAttribute("normal", new Ae(this.nor, 3)), t.setAttribute("color", new Ae(this.col, 3));
        const e = new Uint8Array(this.fx.length);
        for (let h = 0; h < e.length; h++) e[h] = Math.round(Xi(this.fx[h]) * 255);
        t.setAttribute("aFx", new On(e, 4, !0)), t.setAttribute("aSkin", new Ae(this.skin, 3));
        const s = new Uint8Array(this.mat.length);
        for (let h = 0; h < s.length; h++) s[h] = Math.round(Xi(this.mat[h]) * 255);
        t.setAttribute("aMat", new On(s, 4, !0));
        const i = this.pos.length / 3,
            a = new Map,
            o = new Array(i);
        for (let h = 0; h < i; h++) {
            const u = `${Math.round(this.pos[h*3]*1500)},${Math.round(this.pos[h*3+1]*1500)},${Math.round(this.pos[h*3+2]*1500)}`;
            o[h] = u;
            let m = a.get(u);
            m || (m = [0, 0, 0], a.set(u, m)), m[0] += this.nor[h * 3], m[1] += this.nor[h * 3 + 1], m[2] += this.nor[h * 3 + 2]
        }
        const r = new Int8Array(i * 4);
        for (let h = 0; h < i; h++) {
            const u = a.get(o[h]),
                m = Math.hypot(u[0], u[1], u[2]),
                x = m > .2 ? u[0] / m : this.nor[h * 3],
                p = m > .2 ? u[1] / m : this.nor[h * 3 + 1],
                g = m > .2 ? u[2] / m : this.nor[h * 3 + 2];
            r[h * 4] = Math.round(x * 127), r[h * 4 + 1] = Math.round(p * 127), r[h * 4 + 2] = Math.round(g * 127), r[h * 4 + 3] = Math.round(Xi(this.line[h]) * 127)
        }
        t.setAttribute("aOutline", new On(r, 4, !0));
        const l = this.prims.map((h, u) => ({
                p: h,
                i: u
            })).sort((h, u) => h.p.outlined === u.p.outlined ? u.p.size - h.p.size || h.i - u.i : h.p.outlined ? -1 : 1),
            c = new Array(this.idx.length),
            f = {
                sizes: [],
                ends: [],
                outlined: 0,
                total: this.idx.length
            };
        let d = 0;
        for (const {
                p: h
            }
            of l) {
            for (let u = 0; u < h.count; u++) c[d++] = this.idx[h.start + u];
            h.outlined && (f.sizes.push(h.size), f.ends.push(d), f.outlined = d)
        }
        return t.userData.lod = f, t.setIndex(i > 65535 ? new um(c, 1) : new hm(c, 1)), t.computeBoundingBox(), t.computeBoundingSphere(), t
    }
}

function Bl(n) {
    const t = n.J,
        e = n.d,
        s = [
            [e.pelvisY + .02, t.hips],
            [e.spineY + .04, t.spine],
            [e.chestY + .02, t.chest]
        ];
    return (i, a) => {
        if (a <= s[0][0]) return [t.hips, t.hips, 1];
        for (let o = 1; o < s.length; o++)
            if (a <= s[o][0]) {
                const r = (a - s[o - 1][0]) / (s[o][0] - s[o - 1][0]);
                return [s[o - 1][1], s[o][1], 1 - r]
            } return [t.chest, t.chest, 1]
    }
}

function Zi(n, t, e = -1) {
    const s = n.length;
    return (i, a, o) => {
        let r = 0,
            l = 0,
            c = 1 / 0;
        for (let f = 0; f < s; f++) {
            const d = t[f],
                h = t[f + 1],
                u = h[0] - d[0],
                m = h[1] - d[1],
                x = h[2] - d[2],
                p = u * u + m * m + x * x || 1e-6,
                g = ((i - d[0]) * u + (a - d[1]) * m + (o - d[2]) * x) / p,
                y = Xi(g),
                v = d[0] + u * y - i,
                _ = d[1] + m * y - a,
                k = d[2] + x * y - o,
                M = v * v + _ * _ + k * k + (g < 0 || g > 1 ? 1e-4 : 0);
            M < c && (c = M, r = f, l = y)
        }
        return l >= .5 ? r === s - 1 ? [n[r], n[r], 1] : [n[r], n[r + 1], 1 - (l - .5)] : r === 0 ? e < 0 ? [n[0], n[0], 1] : [n[0], e, .5 + l] : [n[r], n[r - 1], .5 + l]
    }
}

function Li(n, t) {
    const e = n.length - 1,
        s = Xi(t) * e,
        i = Math.min(e - 1, Math.floor(s)),
        a = s - i;
    return [bt(n[i][0], n[i + 1][0], a), bt(n[i][1], n[i + 1][1], a), bt(n[i][2], n[i + 1][2], a)]
}

function Js(n, t, e) {
    const s = e.axis ?? [1, 0, 0],
        i = e.bow ?? [0, 0, 0],
        a = t[t.length - 1],
        o = t[t.length - 2];
    let r = a[0] - o[0],
        l = a[1] - o[1],
        c = a[2] - o[2];
    const f = Math.hypot(r, l, c) || 1;
    r /= f, l /= f, c /= f;
    const d = e.tailLen ?? .12;
    n.sheet(e.nu ?? 4, e.nv ?? 8, (h, u) => {
        const m = Li(t, u),
            x = (h - .5) * 2,
            p = e.width(u),
            g = 1 - x * x,
            y = (e.wave ?? 0) * Math.sin(u * 9 + x * 1.7);
        let v = 0;
        if (u > .8 && e.tail && e.tail !== "flat") {
            const _ = (u - .8) / .2;
            v = e.tail === "swallow" ? -_ * (1 - Math.abs(x)) * d : -_ * Math.abs(x) * d
        }
        return [m[0] + s[0] * x * p + i[0] * (g + y) + r * v, m[1] + s[1] * x * p + i[1] * (g + y) + l * v, m[2] + s[2] * x * p + i[2] * (g + y) + c * v]
    })
}
const MU = [
    [-.25, .035, .035, .075],
    [-.215, .1, .095, .052],
    [-.15, .168, .162, .026],
    [-.06, .214, .208, .008],
    [.03, .236, .232, 0],
    [.12, .23, .234, -.008],
    [.19, .192, .202, -.014],
    [.235, .12, .13, -.018],
    [.256, .02, .02, -.02]
];

function qh(n, t, e, s = 1, i = .25, a = 1) {
    const o = t.d.headY + i * s,
        r = MU.map(f => {
            const d = Xi(-f[0] / .17),
                h = 1 + (a - 1) * d * d * (3 - 2 * d);
            return [f[0], f[1] * h, f[2] * (1 + (h - 1) * .6), f[3]]
        });
    n.bone(t.J.head).paint(e, {
        ao: .82,
        ao2: 1,
        glow: .07,
        mat: K.skin
    }), n.lathe(r.map(f => [o + f[0] * s, f[1] * s, f[2] * s, 0, f[3] * s]), {
        seg: 14,
        crease: 180
    });
    const l = f => {
        const d = f / s;
        if (d <= r[0][0]) return [r[0][1] * s, r[0][2] * s, r[0][3] * s];
        for (let u = 1; u < r.length; u++)
            if (d <= r[u][0]) {
                const m = (d - r[u - 1][0]) / (r[u][0] - r[u - 1][0]);
                return [bt(r[u - 1][1], r[u][1], m) * s, bt(r[u - 1][2], r[u][2], m) * s, bt(r[u - 1][3], r[u][3], m) * s]
            } const h = r[r.length - 1];
        return [h[1] * s, h[2] * s, h[3] * s]
    };
    return {
        cy: o,
        s,
        ring: l,
        surf: (f, d) => {
            const h = l(d - o);
            return h[2] + h[1] * Math.sqrt(Math.max(0, 1 - (f / h[0]) ** 2))
        }
    }
}

function Cm(n, t, e, s) {
    const i = e.s,
        a = (s.thick ?? .022) * i;
    n.bone(t.J.head).paint(s.c, {
        c2: s.c2,
        gloss: s.gloss ?? .25,
        ao: .85,
        ao2: 1,
        mat: K.fur
    });
    const o = [-.2, -.13, -.06, 0, .06, .12, .17, .215, .245, .262],
        r = o.map(l => {
            const c = e.ring(l * i),
                f = l > .25 ? .2 : 1;
            return [e.cy + l * i + (l > .2 ? a * .6 : 0), c[0] + a * f, c[1] + a * f, 0, c[2] - a * .2]
        });
    n.lathe(r, {
        seg: 14,
        crease: 180,
        cap0: !1,
        shape: (l, c) => {
            let f = Math.abs(l - Math.PI / 2);
            return f > Math.PI && (f = Math.PI * 2 - f), o[c] >= s.line(f) ? 1 : .8
        }
    })
}

function bp(n, t, e, s, i, a, o, r) {
    const l = [t, e, s + o],
        c = [];
    for (let f = 0; f < r; f++) {
        const d = f / r * Math.PI * 2;
        l.push(t + Math.cos(d) * i, e + Math.sin(d) * a, s), c.push(0, 1 + f, 1 + (f + 1) % r)
    }
    n.emit(l, c, null, 180)
}

function Xh(n, t, e, s) {
    const i = e.s,
        a = e.cy - .025 * i,
        o = .098 * i * (s.spread ?? 1),
        r = (s.eyeW ?? .05) * i,
        l = (s.eyeH ?? .045) * i,
        c = e.ring(a - e.cy),
        f = c[1] * Math.sqrt(Math.max(0, 1 - (o / c[0]) ** 2)),
        d = Math.atan2(o / (c[0] * c[0]), f / (c[1] * c[1])) * 180 / Math.PI,
        h = s.irisSize ?? .68;
    n.bone(t.J.head), n.sym(() => {
        n.g(pt(o, a, c[2] + f - .004 * i, 0, d * .8, s.slant ?? 4), () => {
            const p = (s.lash ?? .014) * i;
            if (s.lite) {
                n.paint(16512236, {
                    line: 0
                }), bp(n, 0, 0, .002 * i, r, l, .011 * i, 12), n.paint(s.iris, {
                    glow: s.irisGlow ?? .2,
                    line: 0
                }), bp(n, -r * .1, -l * .04, .0115 * i, r * h, l * Math.min(.9, h * 1.32), .004 * i, 10), n.paint(1314066, {
                    line: 0
                }), bp(n, -r * .1, -l * .08, .0145 * i, r * h * .47, l * Math.min(.48, h * .7), .003 * i, 8), n.paint(16777215, {
                    glow: .5,
                    line: 0
                }), bp(n, r * .16, l * .36, .0165 * i, r * .24, l * .24, .002 * i, 6), n.paint(s.brow, {
                    line: 0
                }), n.box(0, l * .9, .01 * i, r * 2.25, p, .016 * i), n.g(pt(r * 1.05, l * .75, .008 * i, 0, 0, 38), () => n.box(0, 0, 0, r * .5, p * .9, .014 * i));
                return
            }
            n.paint(16512236, {
                line: 0
            }), n.ball(0, 0, 0, r, l, .012 * i, 1), n.paint(s.iris, {
                glow: s.irisGlow ?? .2,
                line: 0
            }), n.ball(-r * .1, -l * .04, .006 * i, r * h, l * Math.min(.9, h * 1.32), .009 * i, 1), n.paint(1314066, {
                line: 0
            }), n.ball(-r * .1, -l * .08, .01 * i, r * h * .47, l * Math.min(.48, h * .7), .007 * i, 1), n.paint(16777215, {
                glow: .5,
                line: 0
            }), n.ball(r * .16, l * .36, .014 * i, r * .24, l * .24, .004 * i, 0), n.paint(s.brow, {
                line: 0
            }), n.box(0, l * .9, .008 * i, r * 2.25, p, .016 * i, p * .3), n.g(pt(r * 1.05, l * .75, .006 * i, 0, 0, 38), () => n.box(0, 0, 0, r * .5, p * .9, .014 * i, p * .3))
        });
        const m = a + l + .04 * i,
            x = (s.browH ?? .018) * i;
        n.paint(s.brow, {
            line: 0
        }), n.g(pt(o + .006 * i, m, e.surf(o, m) + .003 * i, -14, d * .7, s.browTilt ?? 10), () => n.box(0, 0, 0, r * 2.3 * (s.browLen ?? 1), x, .016 * i, Math.min(.006 * i, x * .4)))
    });
    const u = e.cy - .145 * i;
    if (s.lip !== void 0)
        if (s.smile === void 0 && s.open === void 0) n.paint(s.lip, {
            line: 0
        }), n.g(pt(0, u, e.surf(0, u) + .001, -8, 0, 0), () => n.box(0, 0, 0, .06 * i * (s.mouthW ?? 1), .012 * i, .012 * i, .004 * i));
        else {
            const m = .03 * i * (s.mouthW ?? 1),
                x = s.smile ?? 0,
                p = Xi(s.open ?? 0),
                g = k => u + x * .02 * i * (k / m) ** 2 + p * .006 * i,
                y = k => p * .034 * i * (1 - (k / m) ** 2),
                v = .0075 * i;
            p > .02 && (n.paint(4856858, {
                line: 0
            }), n.sheet(6, 2, (k, M) => {
                const S = (k - .5) * 2 * m * .96,
                    b = bt(g(S) - y(S), g(S), M);
                return [S, b, e.surf(S, b) + .0025 * i]
            }, !1), n.paint(16183266, {
                line: 0
            }), n.sheet(6, 1, (k, M) => {
                const S = (k - .5) * 2 * m * .86,
                    b = bt(g(S) - y(S) * .5, g(S), M);
                return [S, b, e.surf(S, b) + .004 * i]
            }, !1)), n.paint(s.lip, {
                line: 0
            });
            const _ = (k, M) => {
                const S = [];
                for (let b = 0; b <= 6; b++) {
                    const w = (b / 6 - .5) * 2 * m,
                        T = k(w),
                        E = 1 - .55 * Math.abs(b / 3 - 1) ** 2;
                    S.push([w, T, e.surf(w, T) + .003 * i, M * E, .006 * i])
                }
                return S
            };
            n.tube(_(g, v), {
                seg: 4,
                up: [0, 1, 0]
            }), p > .02 && n.tube(_(k => g(k) - y(k) - v * .4, v * .85), {
                seg: 4,
                up: [0, 1, 0]
            })
        } if (s.skin !== void 0) {
        const m = s.nose ?? 0;
        if (m > 0) {
            const x = e.cy - .092 * i,
                p = e.surf(0, x);
            n.paint(s.skin, {
                ao: 1,
                ao2: .72,
                glow: .07,
                line: 0,
                mat: K.skin
            }), n.tube([
                [0, x - .012 * i * m, p - .004 * i, .03 * i * m, .012 * i * m],
                [0, x + .004 * i, p + .022 * i * m, .024 * i * m, .02 * i * m],
                [0, x + .05 * i, e.surf(0, x + .05 * i) + .004 * i, .014 * i * m, .012 * i],
                [0, x + .085 * i, e.surf(0, x + .085 * i) - .004 * i, .01 * i * m, .006 * i]
            ], {
                seg: 5,
                up: [1, 0, 0],
                crease: 180
            })
        }
        if (s.ears) {
            const x = e.ring(-.04 * i);
            n.paint(s.skin, {
                ao: .8,
                glow: .07,
                mat: K.skin
            }), n.sym(() => n.g(pt(x[0] * .99, e.cy - .04 * i, x[2] - .015 * i, 0, -18, 0), () => n.ball(0, 0, 0, .022 * i, .05 * i, .034 * i, 0, 180)))
        }
    }
}

function Ox(n, t, e, s) {
    const i = t.d,
        a = t.J,
        o = e * i.hipX;
    n.bone(e > 0 ? a.shinL : a.shinR), n.lathe([
        [i.ankleY - .03, s.rAnkle * 1.05, s.rAnkle * 1.12, o, 0],
        [i.ankleY + .07, s.rAnkle, s.rAnkle * 1.05, o, 0],
        [bt(i.ankleY, s.top, .62), bt(s.rAnkle, s.rTop, .7), bt(s.rAnkle, s.rTop, .7), o, 0],
        [s.top, s.rTop, s.rTop, o, 0],
        [s.top + .005, s.rTop * .8, s.rTop * .8, o, 0]
    ], {
        seg: s.seg ?? 8
    }), n.bone(e > 0 ? a.footL : a.footR);
    const r = s.rAnkle,
        l = s.toe ?? .02;
    n.tube([
        [o, .055, -r * 1.3, r * .8, .05],
        [o, .07, -r * .4, r * 1.08, .07],
        [o, .065, s.len * .45, r * 1.2, .065],
        [o, .055 + l * .4, s.len * .85, r * 1.05, .052],
        [o, .05 + l, s.len, r * .6, .034]
    ], {
        seg: 8,
        up: [1, 0, 0]
    })
}

function Wd(n, t, e, s, i, a, o = .014, r = .02, l = 10) {
    n.g(pt(t, e, s, 0, 0, 0, 1, 1, a / i), () => n.torus(i, o, r, l, 4, {
        crease: 30
    }))
}

function af(n, t, e, s, i, a = {}) {
    const o = a.n ?? 4,
        r = Math.hypot(e[0], e[1], e[2]) || 1,
        l = a.curl ?? [0, 0, 0],
        c = a.tip ?? .08,
        f = [];
    for (let d = 0; d <= o; d++) {
        const h = d / o,
            u = s * h,
            m = s * h * h,
            x = i * (d === 0 ? .72 : bt(1, c, Math.pow(h, 1.4)) * (1 + .18 * Math.sin(Math.PI * Math.min(1, h * 1.6))));
        f.push([t[0] + e[0] / r * u + l[0] * m, t[1] + e[1] / r * u + l[1] * m, t[2] + e[2] / r * u + l[2] * m, x, x * (a.flat ?? .8)])
    }
    n.tube(f, {
        seg: a.seg ?? 5,
        up: a.up ?? [1, 0, 0],
        crease: 180
    })
}

function Bx(n, t, e, s) {
    const i = e.s,
        a = s.spread ?? 1.45,
        o = (s.thick ?? .03) * i,
        r = s.drop ?? .05,
        l = s.puff ?? .5;
    n.bone(t.J.head).paint(s.c, {
        c2: s.c2,
        gloss: s.gloss ?? .2,
        ao: .82,
        ao2: 1,
        mat: K.fur
    });
    const c = g => {
            const y = Math.abs(g);
            return y < .34 ? -.182 : y < .8 ? bt(-.182, -.085, (y - .34) / .46) : bt(-.085, .03, Xi((y - .8) / Math.max(.05, a - .8)))
        },
        f = g => bt(-.252 - r, -.13, Math.pow(Xi(Math.abs(g) / Math.max(.2, a)), 1.6)),
        d = (g, y, v) => {
            const _ = Math.max(y, -.2),
                k = e.ring(_ * i),
                M = Math.max(.25, 1 - (_ - y) * 3.2);
            return [(k[0] * M + v) * Math.sin(g), e.cy + y * i, k[2] + (k[1] * M + v) * Math.cos(g)]
        };
    a > 0 && n.sheet(10, 3, (g, y) => {
        const v = bt(-a, a, g),
            _ = bt(f(v), c(v), y),
            k = Math.sin(Math.PI * g);
        return d(v, _, o * (.12 + .88 * Math.sin(Math.PI * Math.min(1, (1 - y) * .85 + .12))) * (.35 + .65 * k))
    });
    const h = s.tufts ?? 5,
        u = (s.len ?? .2) * i,
        m = (s.tuftR ?? .045) * i,
        x = a > 0 ? a * .86 : .5;
    for (let g = 0; g < h; g++) {
        const y = h === 1 ? 0 : g / (h - 1) * 2 - 1,
            v = y * x,
            _ = 1 - Math.abs(y),
            k = bt(c(v), f(v), .62),
            M = d(v, k, o * .55),
            S = Math.sin(v),
            b = Math.cos(v),
            w = [S * (.35 + l * .8), -1, b * (.3 + l * .55) * (.5 + .5 * _)];
        af(n, M, w, u * (.78 + .22 * _), m * (.85 + .25 * _), {
            curl: [S * l * .5, l * .55, b * l * .4],
            n: 3,
            seg: s.tuftSeg ?? 5,
            up: [b, 0, -S],
            flat: .8,
            tip: .16
        })
    }
    const p = (s.mustache ?? 0) * i;
    if (p > 0) {
        const g = (s.mustacheR ?? .016) * i,
            y = (s.curl ?? .02) * i;
        n.sym(() => {
            const v = [];
            for (let _ = 0; _ <= 3; _++) {
                const k = _ / 3,
                    M = .012 * i + p * k,
                    S = e.cy - .122 * i - .03 * i * Math.sin(Math.PI * Math.min(1, k * 1.1)) * .8 + y * k * k * 1.6,
                    b = _ === 0 ? .7 : bt(1, .12, Math.pow(k, 1.5));
                v.push([M, S, e.surf(Math.min(M, e.ring(S - e.cy)[0] * .96), S) + g * .5 + .02 * i * k * k, g * b, g * .75 * b])
            }
            n.tube(v, {
                seg: 4,
                up: [0, 1, 0],
                crease: 180
            })
        })
    }
}

function R8(n, t, e) {
    const s = e.tufts ?? 8,
        i = e.amp ?? .22,
        a = e.closed ?? !1,
        o = s * 2,
        r = t.length,
        l = [],
        c = a ? o : o + 1;
    for (let h = 0; h < c; h++) {
        const u = a ? h / o * r : h / o * (r - 1),
            m = Math.floor(u) % r,
            x = a ? (m + 1) % r : Math.min(r - 1, m + 1),
            p = u - Math.floor(u),
            g = t[m],
            y = t[x],
            v = h % 2 === 0 ? 1 + i : 1 - i * .55,
            _ = bt(g[3], y[3], p),
            k = bt(g[4] ?? g[3], y[4] ?? y[3], p),
            M = a ? 1 : .55 + .45 * Math.sin(Math.PI * Math.min(1, Math.min(h, o - h) / 1.5) * .5);
        l.push([bt(g[0], y[0], p), bt(g[1], y[1], p), bt(g[2], y[2], p), _ * v * M, k * v * M])
    }
    const f = e.lobes ?? 5,
        d = e.lobeAmp ?? .1;
    n.paint(e.c, {
        c2: e.c2 ?? e.c,
        mat: K.fur,
        grain: e.grain ?? .05,
        team: e.team ?? 0,
        by: (h, u, m, x, p, g) => .5 - .62 * g
    }), n.tube(l, {
        seg: e.seg ?? 7,
        closed: a,
        up: e.up ?? [0, 1, 0],
        crease: 70,
        shape: (h, u) => 1 + d * Math.cos(f * h + u * 2.1)
    })
}

function _p(n, t, e, s, i, a = {
    c: 16777215
}) {
    const o = a.tufts ?? 9,
        r = [],
        l = o * 2;
    for (let c = 0; c < l; c++) {
        const f = c / l * Math.PI * 2;
        r.push([Math.cos(f) * t, a.y ?? 0, Math.sin(f) * e, i, s])
    }
    R8(n, r, {
        ...a,
        tufts: o,
        closed: !0,
        up: [0, 1, 0]
    })
}

function Ko(n, t, e, s = .07, i = !1) {
    const a = t.d,
        o = e * a.shoulderX,
        r = a.handY + .01;
    n.bone(e > 0 ? t.J.handL : t.J.handR), i ? (n.tube([
        [o, r + s * 1, 0, s * .3, s * .62],
        [o, r + s * .3, .004, s * .36, s * .86],
        [o, r - s * .5, .012, s * .32, s * .84],
        [o, r - s * 1.25, .04, s * .24, s * .7],
        [o, r - s * 1.8, .085, s * .14, s * .5]
    ], {
        seg: 6,
        up: [1, 0, 0],
        crease: 180
    }), n.g(pt(o, r - s * .2, s * .8, 40, 0, 0), () => n.ball(0, 0, 0, s * .24, s * .6, s * .26, 0, 180))) : (n.lathe([
        [r - s * 1.05, s * .5, s * .6, o, .012],
        [r - s * .72, s * .86, s * 1.02, o, .012],
        [r, s * .94, s * 1.12, o, .008],
        [r + s * .72, s * .8, s * .9, o, 0],
        [r + s * 1.02, s * .5, s * .56, o, 0]
    ], {
        seg: 7,
        power: 2.5,
        crease: 180
    }), n.g(pt(o - e * s * .2, r + s * .1, s * 1, 0, 0, e * 24), () => n.ball(0, 0, 0, s * .34, s * .6, s * .34, 0, 180)))
}
const ne = {
        red: 13384230,
        redDark: 9052184,
        redLight: 15294778,
        ironLight: 8156794,
        ironDark: 2893609,
        brass: 14852410,
        brassDark: 10118946,
        steel: 13159636,
        steelDark: 6777718,
        beard: 8007196,
        beardHi: 11094568,
        skin: 14260850,
        robe: 10119740,
        robeDark: 7096104,
        leather: 3877669,
        leatherDark: 2234646,
        shaft: 5909538,
        edge: 16756823
    },
    kU = {
        ...Am,
        hipX: .15,
        shoulderX: .34,
        clavX: .11
    },
    fw = 1.24,
    wp = Math.PI / 180,
    Co = {
        head: 1.34,
        butt: -.52
    };
