#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
靶② 归因：把 bar 8 的 1s 自相关拆成「窗口右端瞬态」「小节内 H1/H2 不对称」「趋势项」三部分。
纯 Python，在已有 wav 上做，**不需要重渲**。

用法: python acf-why.py <lab.wav> [--b8=2]
"""
import sys
import wave

import numpy as np

NF4, HOP = 2048, 256
STEP_T = 0.125


def read_wav(path):
    with wave.open(path, "rb") as w:
        ch, sr, n = w.getnchannels(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    return x.reshape(-1, ch)[:, :2], sr


def flux_of(x, sr):
    w4 = np.hanning(NF4)
    idx = np.arange(NF4)[None, :] + HOP * np.arange((len(x) - NF4) // HOP + 1)[:, None]
    Mx = np.abs(np.fft.rfft(x[idx] * w4[None, :], axis=1))
    fl = np.maximum(0.0, np.diff(Mx, axis=0)).sum(axis=1)
    fl = fl - np.convolve(fl, np.ones(31) / 31, mode="same")
    fl[fl < 0] = 0.0
    return fl, sr / HOP


def acf_at(seg, fps, lag_s=1.0):
    sg = seg - seg.mean()
    n = len(sg)
    a = int(round(lag_s * fps))
    c = np.correlate(sg, sg, "full")[n - 1:]
    return float(c[a] / max(np.dot(sg, sg), 1e-20))


def show(nm, seg, fps):
    e = float((seg ** 2).sum())
    print("     %-38s ACF@1.0s = %+.4f   (窗口能量占比参照)" % (nm, acf_at(seg, fps)))


def main():
    path = sys.argv[1]
    b8 = 2
    for a in sys.argv:
        if a.startswith("--b8="):
            b8 = int(a.split("=")[1])
    x, sr = read_wav(path)
    mid = (x[:, 0] + x[:, 1]) / 2.0
    fl, fps = flux_of(mid, sr)
    s0, s1 = int(b8 * 2.0 * fps), int((b8 + 1) * 2.0 * fps)
    seg = fl[s0:s1].copy()
    n = len(seg)
    print("=== %s :: file bar %d ===" % (path, b8))
    print("  窗口 %d 帧 = %.3f s；flux 能量 %.4g；峰值 %.4g @ 帧 %d (t=%.3fs)"
          % (n, n / fps, (seg ** 2).sum(), seg.max(), int(seg.argmax()), seg.argmax() / fps))
    show("原样", seg, fps)
    # 1) 去掉窗口右端的 drop 瞬态（STFT 窗 46.4ms 的拖尾）
    for k in (4, 8, 10, 16, 24):
        y = seg.copy(); y[-k:] = 0.0
        show("去掉右端最后 %2d 帧(%.0fms)" % (k, k / fps * 1000), y, fps)
    # 2) 只看前 1.9s / 后 1.9s 的错位配对（模拟「窗口挪一点」）
    y = np.concatenate([seg[:-10], np.zeros(10)])
    show("整窗右移 10 帧（尾部补零）", y, fps)
    # 3) 去趋势（线性）
    t = np.arange(n)
    y = seg - np.polyval(np.polyfit(t, seg, 1), t)
    show("去线性趋势", y, fps)
    # 4) 半小节能量对比
    h = n // 2
    print("     H1(0-1s) flux 能量 = %.4g ；H2(1-2s) = %.4g ；H2/H1 = %.2f dB"
          % ((seg[:h] ** 2).sum(), (seg[h:] ** 2).sum(),
             10 * np.log10(max((seg[h:] ** 2).sum() / max((seg[:h] ** 2).sum(), 1e-30), 1e-30))))
    print("     各 8 分位置（step 0..16）的 flux 峰值 dB:")
    per = []
    for s in range(17):
        a0 = int((s * STEP_T - 0.0464) * fps)     # 事件时刻往前一个 STFT 窗
        a1 = a0 + int(0.125 * fps)
        if a0 < 0:
            a0 = 0
        if a1 > n:
            a1 = n
        per.append(seg[a0:a1].max() if a1 > a0 else 0.0)
    mx = max(per) or 1.0
    print("       " + " ".join("%6.1f" % (20 * np.log10(max(v / mx, 1e-6))) for v in per))
    # 5) 理想对照：把 H2 整段换成 H1 的复制，看 ACF 能到多少
    y = seg.copy(); y[h:] = seg[:h]
    show("理想对照：H2 用 H1 的复制覆盖", y, fps)
    # 6) 反过来：H1 用 H2 覆盖
    y = seg.copy(); y[:h] = seg[h:h + h]
    show("理想对照：H1 用 H2 的复制覆盖", y, fps)


if __name__ == "__main__":
    main()
