// GENERATED FILE — mechanical port of skeleton Wa / pose sw / solver bU / humanoid Gh / anim helpers (bundle 45311-46229).
// Source: recon/original/bundle.pretty.js lines 45311-46229
// (regenerate with: node tools/gen-art.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { Color as Ut, Euler as sa, Matrix4 as Ke, Quaternion as Ri, Vector3 as dt } from "three";

export { ch };
export { Wa };
export { sw };
export { bU };
export { y1 };
export { Ua };
export { Da };
export { gU };
export { xU };
export { Tm };
export { u2 };
export { Fx };
export { Em };
export { _U };
export { Ct };
export { Xe };
export { Gn };
export { Kn };
export { wf };
export { Qo };
export { Di };
export { Am };
export { Gh };
export { he };
export { hi };
export { ma };
export { Fi };
export { ho };
export { Vh };
export { jl };
export { nf };
export { ge };
export { md };
export { A8 };
export { zs };
export { ta };
export { G1 };
export { P0 };
export { S0 };
export { Un };
export { Rm };
export { ow };
export { Mf };
export { Wh };
export { jh };
export { Yo };
export { sf };
export { yp };
export { Lh };
export { fh };
export { Ux };
export { Xi };
export { bt };
export { Qn };
export { pt };
export { K };
export { En };
export { wU };
export { lw };
export { cw };
export { vp };
export { p2 };

const ch = Math.PI / 180;
class Wa {
    names = [];
    parent = [];
    bind = [];
    local = [];
    chains = [];
    get count() {
        return this.names.length
    }
    add(t, e, s, i, a) {
        const o = this.names.length;
        return this.names.push(t), this.parent.push(e), this.bind.push(s, i, a), e >= 0 ? this.local.push(s - this.bind[e * 3], i - this.bind[e * 3 + 1], a - this.bind[e * 3 + 2]) : this.local.push(s, i, a), o
    }
    addChain(t, e, s) {
        const i = [];
        let a = e;
        return s.forEach((o, r) => {
            a = this.add(`${t}${r}`, a, o[0], o[1], o[2]), i.push(a)
        }), i
    }
    chain(t) {
        this.chains.push(t)
    }
    id(t) {
        const e = this.names.indexOf(t);
        if (e < 0) throw new Error(`rig: 没有关节 ${t}`);
        return e
    }
    bx(t) {
        return this.bind[t * 3]
    }
    by(t) {
        return this.bind[t * 3 + 1]
    }
    bz(t) {
        return this.bind[t * 3 + 2]
    }
}
const fp = [0, 0, 0, 1];

function y1(n, t, e, s, i) {
    const a = n * ch * .5,
        o = t * ch * .5,
        r = e * ch * .5,
        l = Math.cos(a),
        c = Math.cos(o),
        f = Math.cos(r),
        d = Math.sin(a),
        h = Math.sin(o),
        u = Math.sin(r);
    s[i] = d * c * f + l * h * u, s[i + 1] = l * h * f - d * c * u, s[i + 2] = l * c * u - d * h * f, s[i + 3] = l * c * f + d * h * u
}

function Ua(n, t, e, s, i, a) {
    const o = n[t],
        r = n[t + 1],
        l = n[t + 2],
        c = n[t + 3],
        f = e[s],
        d = e[s + 1],
        h = e[s + 2],
        u = e[s + 3];
    i[a] = o * u + c * f + r * h - l * d, i[a + 1] = r * u + c * d + l * f - o * h, i[a + 2] = l * u + c * h + o * d - r * f, i[a + 3] = c * u - o * f - r * d - l * h
}

function Da(n, t, e, s, i, a, o, r = 1) {
    const l = n[t] * r,
        c = n[t + 1] * r,
        f = n[t + 2] * r,
        d = n[t + 3],
        h = 2 * (c * i - f * s),
        u = 2 * (f * e - l * i),
        m = 2 * (l * s - c * e);
    a[o] = e + d * h + (c * m - f * u), a[o + 1] = s + d * u + (f * h - l * m), a[o + 2] = i + d * m + (l * u - c * h)
}

function gU(n, t, e, s, i, a, o, r, l, c, f) {
    const d = n + i + l;
    if (d > 0) {
        const h = .5 / Math.sqrt(d + 1);
        c[f + 3] = .25 / h, c[f] = (a - r) * h, c[f + 1] = (o - e) * h, c[f + 2] = (t - s) * h
    } else if (n > i && n > l) {
        const h = 2 * Math.sqrt(1 + n - i - l);
        c[f + 3] = (a - r) / h, c[f] = .25 * h, c[f + 1] = (s + t) / h, c[f + 2] = (o + e) / h
    } else if (i > l) {
        const h = 2 * Math.sqrt(1 + i - n - l);
        c[f + 3] = (o - e) / h, c[f] = (s + t) / h, c[f + 1] = .25 * h, c[f + 2] = (r + a) / h
    } else {
        const h = 2 * Math.sqrt(1 + l - n - i);
        c[f + 3] = (t - s) / h, c[f] = (o + e) / h, c[f + 1] = (r + a) / h, c[f + 2] = .25 * h
    }
}

function xU(n, t, e, s, i, a, o, r) {
    const l = n * s + t * i + e * a;
    if (l < -.9999) {
        let m = -e,
            x = 0,
            p = n;
        Math.abs(n) < .1 && Math.abs(e) < .1 && (m = 0, x = e, p = -t);
        const g = Math.hypot(m, x, p) || 1;
        o[r] = m / g, o[r + 1] = x / g, o[r + 2] = p / g, o[r + 3] = 0;
        return
    }
    const c = t * a - e * i,
        f = e * s - n * a,
        d = n * i - t * s,
        h = 1 + l,
        u = Math.hypot(c, f, d, h) || 1;
    o[r] = c / u, o[r + 1] = f / u, o[r + 2] = d / u, o[r + 3] = h / u
}
class sw {
    constructor(t) {
        this.n = t, this.q = new Float32Array(t * 4), this.t = new Float32Array(t * 3), this.s = new Float32Array(t), this.reset()
    }
    n;
    q;
    t;
    s;
    reset() {
        this.q.fill(0), this.t.fill(0), this.s.fill(1);
        for (let t = 0; t < this.n; t++) this.q[t * 4 + 3] = 1;
        return this
    }
    rot(t, e, s = 0, i = 0) {
        return y1(e, s, i, this.q, t * 4), this
    }
    add(t, e, s = 0, i = 0) {
        return y1(e, s, i, fp, 0), Ua(this.q, t * 4, fp, 0, this.q, t * 4), this
    }
    pre(t, e, s = 0, i = 0) {
        return y1(e, s, i, fp, 0), Ua(fp, 0, this.q, t * 4, this.q, t * 4), this
    }
    pos(t, e, s, i) {
        return this.t[t * 3] = e, this.t[t * 3 + 1] = s, this.t[t * 3 + 2] = i, this
    }
    move(t, e, s, i) {
        return this.t[t * 3] += e, this.t[t * 3 + 1] += s, this.t[t * 3 + 2] += i, this
    }
    scale(t, e) {
        return this.s[t] = e, this
    }
    copy(t) {
        return this.q.set(t.q), this.t.set(t.t), this.s.set(t.s), this
    }
    blendFrom(t, e) {
        const s = t.q,
            i = this.q,
            a = 1 - e;
        for (let o = 0; o < this.n * 4; o += 4) {
            const l = s[o] * i[o] + s[o + 1] * i[o + 1] + s[o + 2] * i[o + 2] + s[o + 3] * i[o + 3] < 0 ? -a : a,
                c = s[o] * l + i[o] * e,
                f = s[o + 1] * l + i[o + 1] * e,
                d = s[o + 2] * l + i[o + 2] * e,
                h = s[o + 3] * l + i[o + 3] * e,
                u = Math.hypot(c, f, d, h) || 1;
            i[o] = c / u, i[o + 1] = f / u, i[o + 2] = d / u, i[o + 3] = h / u
        }
        for (let o = 0; o < this.n * 3; o++) this.t[o] = t.t[o] * a + this.t[o] * e;
        for (let o = 0; o < this.n; o++) this.s[o] = t.s[o] * a + this.s[o] * e;
        return this
    }
}
const Aa = [0, 0, 0],
    dp = [0, 0, 0],
    no = [0, 0, 0, 1],
    _l = [0, 0, 0, 1],
    iw = [0, 0, 0, 1],
    yU = .82,
    vU = -.57;
class bU {
    constructor(t, e = 0) {
        this.rig = t;
        const s = t.count;
        this.wp = new Float32Array(s * 3), this.wq = new Float32Array(s * 4), this.ws = new Float32Array(s), this.chains = t.chains.map(i => ({
            p: new Float32Array(i.joints.length * 3),
            prev: new Float32Array(i.joints.length * 3),
            ready: !1
        })), this.phase = e * 6.283
    }
    rig;
    wp;
    wq;
    ws;
    chains;
    lastX = 0;
    lastY = 0;
    lastZ = 0;
    phase;
    solve(t, e, s, i, a, o) {
        const r = this.rig,
            l = r.count,
            c = this.wp,
            f = this.wq,
            d = this.ws,
            h = r.local,
            u = r.parent,
            m = Math.sin(a * .5),
            x = Math.cos(a * .5);
        for (let p = 0; p < l; p++) {
            const g = u[p],
                y = h[p * 3] + t.t[p * 3],
                v = h[p * 3 + 1] + t.t[p * 3 + 1],
                _ = h[p * 3 + 2] + t.t[p * 3 + 2];
            if (g < 0) no[0] = 0, no[1] = m, no[2] = 0, no[3] = x, Da(no, 0, y * o, v * o, _ * o, c, p * 3), c[p * 3] += e, c[p * 3 + 1] += s, c[p * 3 + 2] += i, Ua(no, 0, t.q, p * 4, f, p * 4), d[p] = o * t.s[p];
            else {
                const k = d[g];
                Da(f, g * 4, y * k, v * k, _ * k, c, p * 3), c[p * 3] += c[g * 3], c[p * 3 + 1] += c[g * 3 + 1], c[p * 3 + 2] += c[g * 3 + 2], Ua(f, g * 4, t.q, p * 4, f, p * 4), d[p] = k * t.s[p]
            }
        }
    }
    resetChains() {
        for (const t of this.chains) t.ready = !1
    }
    simulate(t, e, s) {
        const i = this.rig;
        if (i.chains.length === 0) return;
        const a = this.wp,
            o = this.wq,
            r = this.ws,
            l = a[0] - this.lastX,
            c = a[1] - this.lastY,
            f = a[2] - this.lastZ,
            d = l * l + c * c + f * f > 4;
        this.lastX = a[0], this.lastY = a[1], this.lastZ = a[2];
        const h = Math.min(e, 1 / 24);
        for (let u = 0; u < i.chains.length; u++) {
            const m = i.chains[u],
                x = this.chains[u],
                p = m.joints.length;
            if (d && x.ready)
                for (let M = 0; M < p; M++) x.p[M * 3] += l, x.p[M * 3 + 1] += c, x.p[M * 3 + 2] += f, x.prev[M * 3] += l, x.prev[M * 3 + 1] += c, x.prev[M * 3 + 2] += f;
            const g = Math.pow(m.drag, h * 60),
                y = 1 - Math.exp(-m.stiffness * h),
                v = Math.cos(m.maxAngle * ch),
                _ = Math.sin(m.maxAngle * ch),
                k = (m.wind ?? 0) * (.55 + .45 * Math.sin(s * 2.3 + this.phase + u * 1.7)) + (m.wind ?? 0) * .25 * Math.sin(s * 7.1 + this.phase * 2 + u);
            for (let M = 0; M < p; M++) {
                const S = m.joints[M],
                    b = i.parent[S],
                    w = r[S];
                M > 0 && (a[S * 3] = x.p[(M - 1) * 3], a[S * 3 + 1] = x.p[(M - 1) * 3 + 1], a[S * 3 + 2] = x.p[(M - 1) * 3 + 2]), Ua(o, b * 4, t.q, S * 4, no, 0);
                let T, E, A;
                if (M < p - 1) {
                    const $ = m.joints[M + 1];
                    T = i.local[$ * 3] + t.t[$ * 3], E = i.local[$ * 3 + 1] + t.t[$ * 3 + 1], A = i.local[$ * 3 + 2] + t.t[$ * 3 + 2]
                } else T = m.tip[0], E = m.tip[1], A = m.tip[2];
                const C = Math.hypot(T, E, A) || 1e-4;
                Da(no, 0, T / C, E / C, A / C, Aa, 0);
                const R = Aa[0],
                    I = Aa[1],
                    P = Aa[2],
                    F = C * w,
                    L = a[S * 3],
                    B = a[S * 3 + 1],
                    G = a[S * 3 + 2],
                    q = L + R * F,
                    et = B + I * F,
                    ct = G + P * F,
                    rt = M * 3;
                let mt, nt, H;
                if (!x.ready) mt = q, nt = et, H = ct, x.prev[rt] = mt, x.prev[rt + 1] = nt, x.prev[rt + 2] = H;
                else if (mt = x.p[rt], nt = x.p[rt + 1], H = x.p[rt + 2], h > 0) {
                    const $ = (mt - x.prev[rt]) * g,
                        ut = (nt - x.prev[rt + 1]) * g,
                        N = (H - x.prev[rt + 2]) * g;
                    x.prev[rt] = mt, x.prev[rt + 1] = nt, x.prev[rt + 2] = H;
                    const J = h * h;
                    mt += $ + yU * k * J, nt += ut - m.gravity * J, H += N + vU * k * J, mt += (q - mt) * y, nt += (et - nt) * y, H += (ct - H) * y
                }
                let st = mt - L,
                    tt = nt - B,
                    it = H - G,
                    D = Math.hypot(st, tt, it);
                D < 1e-5 && (st = R, tt = I, it = P, D = 1), st /= D, tt /= D, it /= D;
                const Q = st * R + tt * I + it * P;
                if (Q < v) {
                    let $ = st - R * Q,
                        ut = tt - I * Q,
                        N = it - P * Q;
                    const J = Math.hypot($, ut, N) || 1;
                    $ /= J, ut /= J, N /= J, st = R * v + $ * _, tt = I * v + ut * _, it = P * v + N * _
                }
                if (mt = L + st * F, nt = B + tt * F, H = G + it * F, m.colliders) {
                    let $ = !1;
                    for (const ut of m.colliders) {
                        const N = r[ut.joint];
                        Da(o, ut.joint * 4, ut.x * N, ut.y * N, ut.z * N, dp, 0);
                        const J = a[ut.joint * 3] + dp[0],
                            Z = a[ut.joint * 3 + 1] + dp[1],
                            ot = a[ut.joint * 3 + 2] + dp[2],
                            j = ut.r * N,
                            at = mt - J,
                            Rt = nt - Z,
                            kt = H - ot,
                            V = Math.hypot(at, Rt, kt);
                        V < j && V > 1e-5 && (mt = J + at / V * j, nt = Z + Rt / V * j, H = ot + kt / V * j, $ = !0)
                    }
                    $ && (st = mt - L, tt = nt - B, it = H - G, D = Math.hypot(st, tt, it) || 1, st /= D, tt /= D, it /= D, mt = L + st * F, nt = B + tt * F, H = G + it * F)
                }
                x.p[rt] = mt, x.p[rt + 1] = nt, x.p[rt + 2] = H, xU(R, I, P, st, tt, it, _l, 0), Ua(_l, 0, no, 0, o, S * 4)
            }
            x.ready = !0
        }
    }
    settle(t, e, s = 40) {
        for (let i = 0; i < s; i++) this.simulate(t, 1 / 30, e)
    }
    pack(t, e) {
        const s = this.rig,
            i = s.count,
            a = this.wp,
            o = this.wq,
            r = this.ws,
            l = s.bind;
        for (let c = 0; c < i; c++) {
            const f = r[c];
            Da(o, c * 4, l[c * 3] * f, l[c * 3 + 1] * f, l[c * 3 + 2] * f, Aa, 0);
            const d = e + c * 8;
            t[d] = a[c * 3] - Aa[0], t[d + 1] = a[c * 3 + 1] - Aa[1], t[d + 2] = a[c * 3 + 2] - Aa[2], t[d + 3] = f, t[d + 4] = o[c * 4], t[d + 5] = o[c * 4 + 1], t[d + 6] = o[c * 4 + 2], t[d + 7] = o[c * 4 + 3]
        }
    }
    point(t, e, s, i, a) {
        const o = this.ws[t];
        Da(this.wq, t * 4, e * o, s * o, i * o, Aa, 0), a.x = this.wp[t * 3] + Aa[0], a.y = this.wp[t * 3 + 1] + Aa[1], a.z = this.wp[t * 3 + 2] + Aa[2]
    }
}
const hp = [0, 0, 0],
    Za = [0, 0, 0, 1],
    up = [];

function Tm(n, t, e, s, i) {
    up.length = 0;
    for (let l = e; l > 0; l = n.parent[l]) up.push(l);
    let a = 0,
        o = 0,
        r = 0;
    Za[0] = 0, Za[1] = 0, Za[2] = 0, Za[3] = 1;
    for (let l = up.length - 1; l >= 0; l--) {
        const c = up[l];
        Da(Za, 0, n.local[c * 3] + t.t[c * 3], n.local[c * 3 + 1] + t.t[c * 3 + 1], n.local[c * 3 + 2] + t.t[c * 3 + 2], hp, 0), a += hp[0], o += hp[1], r += hp[2], Ua(Za, 0, t.q, c * 4, Za, 0)
    }
    s[0] = a, s[1] = o, s[2] = r, i[0] = Za[0], i[1] = Za[1], i[2] = Za[2], i[3] = Za[3]
}
const pp = [0, 0, 0],
    pd = [0, 0, 0, 1],
    si = [0, 0, 0],
    Qa = [0, 0, 0],
    ii = [0, 0, 0, 1],
    mp = [0, 0, 0, 1],
    s0 = [0, 0, 0, 1],
    vc = [0, 0, 0],
    fr = [0, 0, 0];

function u2(n, t, e, s, i, a, o) {
    const r = i * e - a * t,
        l = a * n - s * e,
        c = s * t - i * n;
    gU(n, t, e, r, l, c, s, i, a, o, 0)
}

function Fx(n, t, e, s, i, a, o, r, l, c, f, d = 1, h) {
    const u = n.parent[e];
    Tm(n, t, u, pp, pd), Da(pd, 0, n.local[e * 3] + t.t[e * 3], n.local[e * 3 + 1] + t.t[e * 3 + 1], n.local[e * 3 + 2] + t.t[e * 3 + 2], si, 0);
    const m = pp[0] + si[0],
        x = pp[1] + si[1],
        p = pp[2] + si[2];
    Da(pd, 0, a - m, o - x, r - p, si, 0, -1), Da(pd, 0, l, c, f, Qa, 0, -1);
    const g = n.local[s * 3],
        y = n.local[s * 3 + 1],
        v = n.local[s * 3 + 2],
        _ = n.local[i * 3],
        k = n.local[i * 3 + 1],
        M = n.local[i * 3 + 2],
        S = Math.hypot(g, y, v),
        b = Math.hypot(_, k, M);
    let w = Math.hypot(si[0], si[1], si[2]);
    w < 1e-5 && (si[1] = -1, w = 1e-5);
    const T = si[0] / w,
        E = si[1] / w,
        A = si[2] / w;
    w = Math.min(Math.max(w, Math.abs(S - b) + .001), S + b - .001);
    const C = Math.min(1, Math.max(-1, (S * S + w * w - b * b) / (2 * S * w))),
        R = Math.sqrt(1 - C * C);
    let I = Qa[0] * T + Qa[1] * E + Qa[2] * A,
        P = Qa[0] - T * I,
        F = Qa[1] - E * I,
        L = Qa[2] - A * I,
        B = Math.hypot(P, F, L);
    B < 1e-4 && (I = A, P = -T * I, F = -E * I, L = 1 - A * I, B = Math.hypot(P, F, L) || 1), P /= B, F /= B, L /= B, fr[0] = E * L - A * F, fr[1] = A * P - T * L, fr[2] = T * F - E * P;
    const G = T * C + P * R,
        q = E * C + F * R,
        et = A * C + L * R;
    vc[0] = (T * w - G * S) / b, vc[1] = (E * w - q * S) / b, vc[2] = (A * w - et * S) / b;
    const ct = (rt, mt, nt, H) => {
        const st = Math.hypot(rt, mt, nt) || 1,
            tt = rt / st,
            it = mt / st,
            D = nt / st;
        let Q = it * d,
            $ = -tt * d,
            ut = 0;
        const N = Math.hypot(Q, $, ut);
        N < 1e-4 ? (Q = 1, $ = 0, ut = 0) : (Q /= N, $ /= N, ut /= N), u2(tt, it, D, Q, $, ut, H)
    };
    ct(g, y, v, ii), u2(G, q, et, fr[0], fr[1], fr[2], mp), ii[0] = -ii[0], ii[1] = -ii[1], ii[2] = -ii[2], Ua(mp, 0, ii, 0, s0, 0), t.q[e * 4] = s0[0], t.q[e * 4 + 1] = s0[1], t.q[e * 4 + 2] = s0[2], t.q[e * 4 + 3] = s0[3], Da(s0, 0, vc[0], vc[1], vc[2], si, 0, -1), Da(s0, 0, fr[0], fr[1], fr[2], Qa, 0, -1), ct(_, k, M, ii), u2(si[0], si[1], si[2], Qa[0], Qa[1], Qa[2], mp), ii[0] = -ii[0], ii[1] = -ii[1], ii[2] = -ii[2], Ua(mp, 0, ii, 0, t.q, s * 4), h && (Ua(pd, 0, s0, 0, iw, 0), Ua(iw, 0, t.q, s * 4, h, 0))
}

function Em(n, t, e, s, i, a) {
    y1(s, i, a, no, 0), _l[0] = -e[0], _l[1] = -e[1], _l[2] = -e[2], _l[3] = e[3], Ua(_l, 0, no, 0, n.q, t * 4)
}
const _U = n => n < 0 ? 0 : n > 1 ? 1 : n,
    Ct = (n, t, e) => _U((n - t) / (e - t)),
    Xe = (n, t, e) => {
        const s = Math.abs(n - t) / e;
        return s >= 1 ? 0 : 1 - s * s * (3 - 2 * s)
    },
    Gn = n => n * n * (3 - 2 * n),
    Kn = n => 1 - (1 - n) * (1 - n),
    wf = n => n * n;

function Qo(n, t) {
    const e = Math.min(.6, Math.max(.15, t));
    return n < e ? n / e * .35 : .35 + (n - e) / (1 - e) * .65
}

function Di(n, t, e = .6, s) {
    const i = t.length,
        a = t.map(l => [n.bx(l), n.by(l), n.bz(l)]);
    s && a.push(s);
    const o = a.length - 2,
        r = Math.max(.001, e * .5);
    return (l, c, f) => {
        if (o < 0) return [t[0], t[0], 1];
        let d = 0,
            h = 0,
            u = 1 / 0;
        for (let p = 0; p <= o; p++) {
            const g = a[p],
                y = a[p + 1],
                v = y[0] - g[0],
                _ = y[1] - g[1],
                k = y[2] - g[2],
                M = v * v + _ * _ + k * k || 1e-9,
                S = ((l - g[0]) * v + (c - g[1]) * _ + (f - g[2]) * k) / M,
                b = S < 0 ? 0 : S > 1 ? 1 : S,
                w = g[0] + v * b - l,
                T = g[1] + _ * b - c,
                E = g[2] + k * b - f,
                A = w * w + T * T + E * E;
            A < u && (u = A, d = p, h = p === o ? Math.max(0, S) : b)
        }
        const m = d,
            x = h;
        if (x > 1 - r && m + 1 < i) {
            const p = (x - 1) / r;
            return p >= 0 ? [t[m + 1], t[m], Math.min(1, .5 + .5 * p)] : [t[m], t[m + 1], .5 - .5 * p]
        }
        return x < r && m > 0 ? [t[m], t[m - 1], .5 + .5 * x / r] : [t[m], t[m], 1]
    }
}
const Am = {
    ankleY: .09,
    kneeY: .45,
    hipY: .82,
    hipX: .125,
    pelvisY: .86,
    spineY: 1,
    chestY: 1.17,
    neckY: 1.42,
    headY: 1.47,
    clavX: .09,
    shoulderX: .3,
    shoulderY: 1.37,
    elbowY: 1.09,
    wristY: .83,
    handY: .75
};

function Gh(n) {
    const t = new Wa,
        e = t.add("root", -1, 0, 0, 0),
        s = t.add("hips", e, 0, n.pelvisY, 0),
        i = t.add("spine", s, 0, n.spineY, 0),
        a = t.add("chest", i, 0, n.chestY, 0),
        o = t.add("neck", a, 0, n.neckY, 0),
        r = t.add("head", o, 0, n.headY, 0),
        l = (T, E) => {
            const A = t.add(`clav${E}`, a, T * n.clavX, n.shoulderY - .02, 0),
                C = t.add(`arm${E}`, A, T * n.shoulderX, n.shoulderY, 0),
                R = t.add(`fore${E}`, C, T * n.shoulderX, n.elbowY, 0),
                I = t.add(`hand${E}`, R, T * n.shoulderX, n.wristY, 0),
                P = t.add(`prop${E}`, I, T * n.shoulderX, n.handY, 0);
            return [A, C, R, I, P]
        },
        [c, f, d, h, u] = l(1, "L"),
        [m, x, p, g, y] = l(-1, "R"),
        v = (T, E) => {
            const A = t.add(`thigh${E}`, s, T * n.hipX, n.hipY, 0),
                C = t.add(`shin${E}`, A, T * n.hipX, n.kneeY, 0),
                R = t.add(`foot${E}`, C, T * n.hipX, n.ankleY, 0);
            return [A, C, R]
        },
        [_, k, M] = v(1, "L"),
        [S, b, w] = v(-1, "R");
    return {
        rig: t,
        d: n,
        J: {
            root: e,
            hips: s,
            spine: i,
            chest: a,
            neck: o,
            head: r,
            clavL: c,
            armL: f,
            foreL: d,
            handL: h,
            propL: u,
            clavR: m,
            armR: x,
            foreR: p,
            handR: g,
            propR: y,
            thighL: _,
            shinL: k,
            footL: M,
            thighR: S,
            shinR: b,
            footR: w
        }
    }
}
const he = {
        lin: n => n,
        in: n => n * n,
        out: n => 1 - (1 - n) * (1 - n),
        io: n => n * n * (3 - 2 * n),
        in3: n => n * n * n
    },
    hi = n => n < 0 ? 0 : n > 1 ? 1 : n,
    ma = (n, t, e) => hi((n - t) / (e - t)),
    Fi = (n, t, e) => n + (t - n) * e,
    ho = (n, t, e) => {
        const s = hi(1 - Math.abs(n - t) / e);
        return s * s * (3 - 2 * s)
    };

function Vh(n, t) {
    const e = Math.min(.6, Math.max(.15, t));
    return n < e ? n / e * .35 : .35 + (n - e) / (1 - e) * .65
}

function jl(n) {
    const t = n.d;
    return {
        e: new Float32Array(n.rig.count * 3),
        hips: new Float32Array(3),
        footL: new Float32Array([t.hipX + .04, t.ankleY, 0, 0, 0]),
        footR: new Float32Array([-t.hipX - .04, t.ankleY, 0, 0, 0]),
        root: new Float32Array(3)
    }
}

function nf(n, t) {
    return n.e.set(t.e), n.hips.set(t.hips), n.footL.set(t.footL), n.footR.set(t.footR), n.root.set(t.root), n
}

function ge(n, t, e) {
    const s = jl(n);
    t && nf(s, t);
    for (const i in e) {
        const a = e[i];
        if (i === "hipsPos") s.hips.set(a);
        else if (i === "rootPos") s.root.set(a);
        else if (i === "footL" || i === "footR") {
            const o = i === "footL" ? s.footL : s.footR;
            for (let r = 0; r < a.length; r++) o[r] = a[r]
        } else {
            const o = n.rig.id(i);
            s.e[o * 3] = a[0] ?? 0, s.e[o * 3 + 1] = a[1] ?? 0, s.e[o * 3 + 2] = a[2] ?? 0
        }
    }
    return s
}

function md(n, t, e, s) {
    for (let i = 0; i < n.length; i++) n[i] = t[i] + (e[i] - t[i]) * s
}

function A8(n, t, e, s) {
    return md(n.e, t.e, e.e, s), md(n.hips, t.hips, e.hips, s), md(n.footL, t.footL, e.footL, s), md(n.footR, t.footR, e.footR, s), md(n.root, t.root, e.root, s), n
}

function zs(n) {
    return n.map(([t, e, s]) => ({
        t,
        k: e,
        ease: s ?? he.io
    }))
}

function ta(n, t, e) {
    if (t <= n[0].t) return nf(e, n[0].k);
    for (let s = 1; s < n.length; s++) {
        const i = n[s];
        if (t <= i.t) {
            const a = n[s - 1];
            return A8(e, a.k, i.k, i.ease((t - a.t) / (i.t - a.t)))
        }
    }
    return nf(e, n[n.length - 1].k)
}
const aw = [0, 0, 0, 1],
    gp = [0, 0, 0],
    gd = [0, 0, 0, 1];

function G1(n, t, e, s, i, a, o = 0, r = 0) {
    const l = n.J,
        c = e > 0 ? l.thighL : l.thighR,
        f = e > 0 ? l.shinL : l.shinR,
        d = e > 0 ? l.footL : l.footR,
        h = r * Math.PI / 180;
    Fx(n.rig, t, c, f, d, s, i, a, Math.sin(h) + e * .12, .1, Math.cos(h), 1, aw), Em(t, d, aw, o, r, 0)
}

function P0(n, t, e, s, i, a, o, r = e * .6, l = -.6, c = -.5) {
    const f = n.J;
    Tm(n.rig, t, s, gp, gd);
    const d = gd[0],
        h = gd[1],
        u = gd[2],
        m = gd[3],
        x = 2 * (h * o - u * a),
        p = 2 * (u * i - d * o),
        g = 2 * (d * a - h * i),
        y = gp[0] + i + m * x + (h * g - u * p),
        v = gp[1] + a + m * p + (u * x - d * g),
        _ = gp[2] + o + m * g + (d * p - h * x);
    Fx(n.rig, t, e > 0 ? f.armL : f.armR, e > 0 ? f.foreL : f.foreR, e > 0 ? f.handL : f.handR, y, v, _, r, l, c, -1)
}

function S0(n, t, e, s, i) {
    const a = n[t] * e[s] + n[t + 1] * e[s + 1] + n[t + 2] * e[s + 2] + n[t + 3] * e[s + 3],
        o = (1 - i) * (a < 0 ? -1 : 1),
        r = e[s] * o + n[t] * i,
        l = e[s + 1] * o + n[t + 1] * i,
        c = e[s + 2] * o + n[t + 2] * i,
        f = e[s + 3] * o + n[t + 3] * i,
        d = Math.hypot(r, l, c, f) || 1;
    n[t] = r / d, n[t + 1] = l / d, n[t + 2] = c / d, n[t + 3] = f / d
}

function Un(n, t, e, s) {
    const a = n.rig.count,
        o = e.e;
    for (let r = 0; r < a; r++) {
        const l = o[r * 3],
            c = o[r * 3 + 1],
            f = o[r * 3 + 2];
        (l !== 0 || c !== 0 || f !== 0) && t.rot(r, l, c, f)
    }
    t.pos(n.J.hips, e.hips[0], e.hips[1], e.hips[2]), t.pos(n.J.root, e.root[0], e.root[1], e.root[2]), s && s(), G1(n, t, 1, e.footL[0], e.footL[1], e.footL[2], e.footL[3], e.footL[4]), G1(n, t, -1, e.footR[0], e.footR[1], e.footR[2], e.footR[3], e.footR[4])
}
const Rm = {
        stride: 2.6,
        stance: .36,
        lift: .26,
        bob: .045,
        drop: .07,
        lean: 12,
        sway: .03,
        twist: 9,
        width: .13,
        arm: 38,
        elbow: 70
    },
    xp = Math.PI * 2;

function ow(n, t, e, s) {
    const i = t.stance,
        a = t.stride * i,
        o = a * .42,
        r = -a * .58;
    if (n < i) {
        const l = n / i;
        s[0] = Fi(o, r, l), s[1] = e + .03 * l * l, s[2] = Fi(-14, 26, l * l)
    } else {
        const l = (n - i) / (1 - i),
            c = l * l * (3 - 2 * l);
        s[0] = Fi(r, o, c), s[1] = e + t.lift * Math.sin(Math.PI * Math.pow(l, .8)) + t.lift * .55 * Math.sin(Math.PI * l) * (1 - l), s[2] = Fi(26, -14, c) + 34 * Math.sin(Math.PI * l) * (1 - l)
    }
}
const i0 = [0, 0, 0];

function Mf(n, t, e, s, i) {
    const a = n.J,
        o = n.d,
        r = s.stance,
        l = Math.cos(xp * e),
        c = e - r * .5,
        f = -s.bob * Math.cos(2 * xp * c);
    t.pos(a.hips, s.sway * Math.cos(xp * c), -s.drop + f, 0), t.rot(a.hips, s.lean * .45, -s.twist * l, -2.5 * Math.cos(xp * c)), t.rot(a.spine, s.lean * .35, s.twist * .9 * l, 0), t.rot(a.chest, s.lean * .2, s.twist * .9 * l, 0), t.rot(a.neck, -s.lean * .3, -s.twist * .4 * l, 0), t.rot(a.head, -s.lean * .3, -s.twist * .3 * l, 0), s.arm > 0 && (t.rot(a.armL, s.arm * l + 8, 0, 8), t.rot(a.foreL, -s.elbow + 18 * l, 0, 0), t.rot(a.armR, -s.arm * l + 8, 0, -8), t.rot(a.foreR, -s.elbow - 18 * l, 0, 0)), i && i(), ow(e % 1, s, o.ankleY, i0), G1(n, t, 1, s.width, i0[1], i0[0], i0[2], 0), ow((e + .5) % 1, s, o.ankleY, i0), G1(n, t, -1, -s.width, i0[1], i0[0], i0[2], 0)
}

function Wh(n, t, e = {}) {
    const s = n.d,
        i = s.hipY - s.ankleY,
        a = e.limp ?? {},
        o = ge(n, t, {
            hipsPos: [0, -.12 * i, 0],
            hips: [6, 0, 0],
            spine: [10, 0, 0],
            chest: [8, 0, 0],
            neck: [14, 0, 0],
            head: [18, 0, 0],
            armL: [6, 0, 14],
            foreL: [-14, 0, 0],
            armR: [6, 0, -14],
            foreR: [-14, 0, 0],
            ...a
        }),
        r = ge(n, null, {
            hips: [-24, 0, 0],
            spine: [-10, 0, 0],
            chest: [-12, 0, 0],
            head: [-16, 0, 0],
            footL: [s.hipX + .04, s.ankleY + .3 * i, .34 * i, 30, 10],
            footR: [-s.hipX - .04, s.ankleY + .16 * i, .16 * i, 40, -10],
            armL: [-30, 0, 70],
            foreL: [-30, 0, 0],
            armR: [-20, 0, -80],
            foreR: [-40, 0, 0],
            ...a
        }),
        l = ge(n, t, {
            hipsPos: [0, -.4 * i, -.12 * i],
            hips: [-20, 0, 0],
            spine: [-14, 0, 0],
            chest: [-12, 0, 0],
            head: [-24, 0, 0],
            armL: [-10, 0, 50],
            armR: [-10, 0, -50],
            ...a
        }),
        c = e.lieY ?? .17,
        f = ge(n, null, {
            hipsPos: [0, c - s.pelvisY, -.5 * i],
            hips: [-84, 0, 0],
            spine: [-4, 0, 0],
            chest: [-2, 6, 0],
            neck: [0, 10, 0],
            head: [0, 24, 0],
            footL: [s.hipX + .08, s.ankleY + .03, .55 * i, 50, 24],
            footR: [-s.hipX - .05, s.ankleY + .25 * i, .3 * i, 20, -20],
            armL: [-6, 0, 62],
            foreL: [-30, 0, 0],
            armR: [-4, 0, -74],
            foreR: [-14, 0, 0],
            ...a,
            ...e.lying ?? {}
        }),
        d = zs([
            [0, t],
            [.16, l, he.out],
            [.42, f, he.in],
            [1, f, he.lin]
        ]);
    return {
        stance: t,
        stun: o,
        air: r,
        dead: d,
        tmp: jl(n)
    }
}

function jh(n, t, e, s, i, a, o) {
    const r = n.J;
    switch (e) {
        case "stunned":
            return Un(n, t, o.stun, () => {
                const l = a * 5.2;
                t.add(r.hips, Math.sin(l) * 4, 0, Math.cos(l) * 5), t.add(r.chest, Math.cos(l) * 3, 0, Math.sin(l) * 3), t.add(r.head, Math.cos(l * 1.1) * 6, 0, Math.sin(l * 1.1) * 8)
            }), !0;
        case "airborne":
            return Un(n, t, o.air, () => {
                t.add(r.hips, -14 * Math.sin(i * Math.PI) + 10 * i, 0, 6 * Math.sin(i * 9))
            }), !0;
        case "dead":
            return ta(o.dead, hi(s / 1.5), o.tmp), Un(n, t, o.tmp), !0;
        default:
            return !1
    }
}

function Yo(n, t, e, s, i = 1) {
    const a = n.J,
        o = Math.sin(e * 2.1 + s * 6.28);
    return t.add(a.chest, o * 1.4 * i, 0, 0), t.add(a.spine, o * .6 * i, 0, 0), t.move(a.hips, 0, o * .006 * i, 0), t.add(a.head, -o * .8 * i, Math.sin(e * .7 + s * 9) * 3 * i, 0), t.add(a.armL, 0, 0, o * 1.2 * i), t.add(a.armR, 0, 0, -o * 1.2 * i), o
}
const sf = Math.PI / 180,
    yp = new Ut;

function Lh(n) {
    return Array.isArray(n) ? n : (yp.set(n), [yp.r, yp.g, yp.b])
}

function fh(n, t, e) {
    const s = Lh(n),
        i = Lh(t);
    return [s[0] + (i[0] - s[0]) * e, s[1] + (i[1] - s[1]) * e, s[2] + (i[2] - s[2]) * e]
}

function Ux(n, t) {
    const e = Lh(n);
    return [e[0] * t, e[1] * t, e[2] * t]
}
const Xi = n => n < 0 ? 0 : n > 1 ? 1 : n,
    bt = (n, t, e) => n + (t - n) * e,
    Qn = (n, t, e) => {
        const s = Xi((e - n) / (t - n));
        return s * s * (3 - 2 * s)
    };

function pt(n = 0, t = 0, e = 0, s = 0, i = 0, a = 0, o = 1, r = o, l = o) {
    const c = new Ke,
        f = new Ri().setFromEuler(new sa(s * sf, i * sf, a * sf, "YXZ"));
    return c.compose(new dt(n, t, e), f, new dt(o, r, l))
}
const K = {
        cloth: 0,
        skin: 1,
        leather: 2,
        metal: 3,
        crystal: 4,
        fur: 5,
        rock: 6
    },
    En = {
        scale: 1,
        strata: 2,
        fur: 3,
        weave: 4,
        bark: 5,
        lava: 6,
        vein: 7,
        meteor: 8
    },
    rw = new Map;

function wU(n) {
    let t = rw.get(n);
    if (t) return t;
    const e = (1 + Math.sqrt(5)) / 2,
        s = [-1, e, 0, 1, e, 0, -1, -e, 0, 1, -e, 0, 0, -1, e, 0, 1, e, 0, -1, -e, 0, 1, -e, e, 0, -1, e, 0, 1, -e, 0, -1, -e, 0, 1];
    for (let a = 0; a < s.length; a += 3) {
        const o = Math.hypot(s[a], s[a + 1], s[a + 2]);
        s[a] /= o, s[a + 1] /= o, s[a + 2] /= o
    }
    let i = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
    for (let a = 0; a < n; a++) {
        const o = new Map,
            r = (c, f) => {
                const d = c < f ? c * 65536 + f : f * 65536 + c;
                let h = o.get(d);
                if (h === void 0) {
                    const u = s[c * 3] + s[f * 3],
                        m = s[c * 3 + 1] + s[f * 3 + 1],
                        x = s[c * 3 + 2] + s[f * 3 + 2],
                        p = Math.hypot(u, m, x);
                    h = s.length / 3, s.push(u / p, m / p, x / p), o.set(d, h)
                }
                return h
            },
            l = [];
        for (let c = 0; c < i.length; c += 3) {
            const f = i[c],
                d = i[c + 1],
                h = i[c + 2],
                u = r(f, d),
                m = r(d, h),
                x = r(h, f);
            l.push(f, u, x, d, m, u, h, x, m, u, m, x)
        }
        i = l
    }
    return t = {
        v: s,
        t: i
    }, rw.set(n, t), t
}
const lw = (n, t) => {
        const e = Math.cos(n);
        return t === 2 ? e : Math.sign(e) * Math.pow(Math.abs(e), 2 / t)
    },
    cw = (n, t) => {
        const e = Math.sin(n);
        return t === 2 ? e : Math.sign(e) * Math.pow(Math.abs(e), 2 / t)
    };

function vp(n, t, e, s) {
    let i = Math.imul(n, 374761393) + Math.imul(t, 668265263) + Math.imul(e, 2147483647) + Math.imul(s, 1274126177) | 0;
    return i = Math.imul(i ^ i >>> 13, 1274126177), i ^= i >>> 16, (i >>> 0) / 4294967296
}

function p2(n, t) {
    const e = n.userData.lod;
    if (!e) return 1 / 0;
    if (t <= 0) return e.outlined;
    let s = 0,
        i = e.sizes.length;
    for (; s < i;) {
        const a = s + i >> 1;
        e.sizes[a] >= t ? s = a + 1 : i = a
    }
    return s > 0 ? e.ends[s - 1] : 0
}
