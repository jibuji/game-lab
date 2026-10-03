#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
P10-R4 靶③：单声道折回损失（mono foldback loss）的**恒等分解 + 节点归因**。

口径与 docs/critic-trials/P10-audio-critic.md §5 完全一致（2 阶 Butterworth 带通，
S = (L−R)/2、M = (L+R)/2，逐频带 RMS）。

分解（对同一对带通后的 L_b / R_b，这是**恒等式**，不是模型）：
    |M|² + |S|² = (|L|² + |R|²)/2
    设 k = |S| / |M|（S/M 线性比）、r = |R_loud| / |L_loud|（较响声道归一）
        mono_loss_dB = 10·log10( (1 + r²) / (2(1 + k²)) )
      = [ 10·log10(1/(1+k²)) ]  +  [ 10·log10((1+r²)/2) ]
        └─ 去相关项（宽度本身）      └─ 左右不平衡项（声像偏置）
所以「折回损失」= **声像偏置的锅 + 立体声宽度的锅**，可以逐项归因。

节点归因用 diag-nodes.mjs 产出的隔离 wav：
  E1 = 把成品 L/R 原样过一遍 masterGain(0.9) → DynamicsCompressor → WaveShaper(2x)
  E2 = 把成品 M 过一遍低频 Haas 总线（L=x / R=LP300(x−τ)+HP300(x)）单独作用
  E3 = 把成品 M 过一遍逐击交替 pan 单独作用

用法: python mono-fold.py <before.wav> [<r4.wav>]
"""
import json
import os
import sys
import traceback
import wave

import numpy as np
from scipy.signal import butter, sosfilt

BANDS = [(20, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000),
         (2000, 4000), (4000, 8000), (8000, 16000), (16000, 20500), (0, 0)]
NAMES = ["sub", "low", "lomid", "midlow", "mid", "midhi", "pres", "air8", "air16", "FULL"]


def read_wav(path):
    with wave.open(path, "rb") as w:
        ch, sr, n = w.getnchannels(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    if ch == 1:
        x = np.stack([x, x], axis=1)
    else:
        x = x.reshape(-1, ch)
    return x[:, 0], x[:, 1], sr


def bp(x, sr, lo, hi, order=2):
    ny = sr / 2.0 * 0.98
    lo, hi = max(lo, 10.0), min(hi, ny)
    if hi <= lo:
        return np.zeros_like(x)
    return sosfilt(butter(order, [lo, hi], btype="band", fs=sr, output="sos"), x)


def rdb(x):
    return 20.0 * np.log10(max(float(np.sqrt(np.mean(np.square(x)))), 1e-12))


def analyse(path, P=print):
    L, R, sr = read_wav(path)
    M = (L + R) / 2.0
    P("")
    P("=== %s ===" % os.path.basename(path))
    P("  band        L(dB)     R(dB)   ILD(L-R)   S/M(dB)  mono_vs_loud   decorterm  imbalterm")
    rows = []
    for (lo, hi), nm in zip(BANDS, NAMES):
        if (lo, hi) == (0, 0):
            lb, rb, mb = L, R, M
        else:
            lb, rb = bp(L, sr, lo, hi), bp(R, sr, lo, hi)
            mb = (lb + rb) / 2.0
        eL = np.mean(lb ** 2); eR = np.mean(rb ** 2); eM = np.mean(mb ** 2)
        eS = np.mean(((lb - rb) / 2.0) ** 2)
        lL, lR = 10 * np.log10(eL + 1e-20), 10 * np.log10(eR + 1e-20)
        ild = lL - lR
        sm_db = 10 * np.log10((eS + 1e-20) / (eM + 1e-20))
        loud = max(lL, lR)
        mono = 10 * np.log10(eM + 1e-20)
        loss = mono - loud
        k2 = (eS + 1e-20) / (eM + 1e-20)                      # (S/M)^2
        r2 = np.exp(-abs(ild) * np.log(10) / 10.0)            # (min/max)^2
        decor = 10 * np.log10(1.0 / (1.0 + k2))               # 去相关项（宽度）
        imbal = 10 * np.log10((1.0 + r2) / 2.0)               # 不平衡项（声像偏置）
        rows.append(dict(band=nm, L=round(lL, 2), R=round(lR, 2), ild=round(ild, 2),
                         sm=round(sm_db, 2), loss=round(loss, 2),
                         decor=round(decor, 2), imbal=round(imbal, 2),
                         check=round(loss - (decor + imbal), 3)))
        P("  %-6s %8.2f %9.2f %9.2f %10.2f %13.2f %10.2f %10.2f"
          % (nm, lL, lR, ild, sm_db, loss, decor, imbal))
    P("  (resid = loss - (decorterm + imbalterm); must be ~0, identity self-check)")
    for r_ in rows:
        P("    %-6s resid=%+.3f dB" % (r_["band"], r_["check"]))
    return rows


def main():
    P = print
    if len(sys.argv) < 2:
        raise SystemExit("usage: python mono-fold.py <wav> [more.wav]")
    out = {}
    for p in sys.argv[1:]:
        if not os.path.exists(p):
            P("SKIP missing:", p)
            continue
        out[os.path.basename(p)] = analyse(p, P)
    dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mono-fold.json")
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    P("")
    P("wrote", dst)


if __name__ == "__main__":
    try:
        main()
        sys.exit(0)
    except SystemExit:
        raise
    except Exception:
        traceback.print_exc()
        sys.exit(1)
