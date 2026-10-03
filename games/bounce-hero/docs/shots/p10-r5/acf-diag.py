#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
靶② 诊断：bar 8 的谱通量到底由什么构成？为什么 1s 滞后上的自相关只有 0.15？

口径与 critic 的 probe3.py §D/§E 完全一致（NF4=2048, H4=256, hanning, 正差分,
31 帧滑动均值去基线, clip 到 0），只是额外做了三件事：
  1) 把谱通量按**频段**拆开（低/中/高），看各频段对 bar 8 的 ACF 贡献；
  2) 打印 bar 8 内 flux 的 top-N 帧（时间 + 幅度），看「拍点」在 5.8ms 分辨率上长什么样；
  3) 打印 0.25s/0.5s/1.0s 三个滞后上的 ACF，判断是不是只有 1s 滞后这一格低。

用法: python acf-diag.py <lab.wav> [--b8=2]
"""
import sys
import wave

import numpy as np
from scipy.signal import butter, sosfilt

NF4, HOP = 2048, 256          # 与 probe3.py 相同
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
    f = np.fft.rfftfreq(NF4, 1.0 / sr)
    fl = np.maximum(0.0, np.diff(Mx, axis=0)).sum(axis=1)
    fl = fl - np.convolve(fl, np.ones(31) / 31, mode="same")
    fl[fl < 0] = 0.0
    return fl, f, Mx, fps_of(sr)


def fps_of(sr):
    return sr / HOP


def acf_at(seg, fps, lag_s):
    sg = seg - seg.mean()
    n = len(sg)
    a = int(round(lag_s * fps))
    c = np.correlate(sg, sg, "full")[n - 1:]
    return float(c[a] / max(np.dot(sg, sg), 1e-20))


def band_flux(seg_mid, sr, lo, hi):
    ny = sr / 2.0 * 0.98
    lo, hi = max(lo, 10.0), min(hi, ny)
    y = sosfilt(butter(2, [lo, hi], btype="band", fs=sr, output="sos"), seg_mid)
    w4 = np.hanning(NF4)
    idx = np.arange(NF4)[None, :] + HOP * np.arange((len(y) - NF4) // HOP + 1)[:, None]
    Mx = np.abs(np.fft.rfft(y[idx] * w4[None, :], axis=1))
    fl = np.maximum(0.0, np.diff(Mx, axis=0)).sum(axis=1)
    fl = fl - np.convolve(fl, np.ones(31) / 31, mode="same")
    fl[fl < 0] = 0.0
    return fl


def main():
    path = sys.argv[1]
    b8 = 2
    if "--b8=" in " ".join(sys.argv):
        b8 = int(sys.argv[[a.startswith("--b8=") for a in sys.argv].index(True)].split("=")[1])
    x, sr = read_wav(path)
    mid = (x[:, 0] + x[:, 1]) / 2.0
    fl, f, Mx, fps = flux_of(mid, sr)
    s0, s1 = int(b8 * 2.0 * fps), int((b8 + 1) * 2.0 * fps)
    seg = fl[s0:s1]
    print("=== %s :: bar(file) %d  (t=%.1f-%.1fs) ===" % (path, b8, b8 * 2.0, b8 * 2.0 + 2.0))
    print("  帧数 %d，帧间隔 %.2f ms；flux 非零帧 %d (%.0f%%)，峰值 %.4g"
          % (len(seg), 1000 / fps, int((seg > 0).sum()), 100.0 * (seg > 0).mean(), seg.max()))
    for lag in (0.25, 0.5, 0.75, 1.0, 1.25, 1.5):
        print("  ACF @ %.2fs = %+.4f" % (lag, acf_at(seg, fps, lag)))
    # top 帧
    order = np.argsort(-seg)[:24]
    order = np.sort(order)
    print("  top24 帧（t = 小节内秒, dB 相对峰值）:")
    for i in order:
        t = i / fps
        step = t / STEP_T
        v = 20 * np.log10(max(seg[i] / seg.max(), 1e-6))
        print("     t=%5.3fs  step=%5.2f  %7.1f dB" % (t, step, v))
    # 频段拆解
    print("  频段拆解（各自重算同口径的 flux，再算 ACF@1.0s）:")
    b0 = int(b8 * 2.0 * sr)
    b1 = int((b8 + 1) * 2.0 * sr)
    segmid = mid[b0:b1]
    tot = seg
    for nm, lo, hi in (("0-200", 20, 200), ("200-1k", 200, 1000), ("1-4k", 1000, 4000),
                       ("4-8k", 4000, 8000), ("8-16k", 8000, 16000), ("16-20.4k", 16000, 20400)):
        bf = band_flux(segmid, sr, lo, hi)
        # band_flux 少一帧（diff 少一个），补齐
        bf = np.concatenate([bf, [0.0]])
        c = float(np.corrcoef(bf, tot)[0, 1]) if bf.std() > 0 and tot.std() > 0 else 0.0
        print("     %-9s 占比(能量) %5.1f%%  与总 flux 的相关 %+.3f  ACF@1.0s %+.4f  ACF@0.5s %+.4f"
              % (nm, 100.0 * (bf ** 2).sum() / max((tot ** 2).sum(), 1e-30), c, acf_at(bf, fps, 1.0), acf_at(bf, fps, 0.5)))


if __name__ == "__main__":
    main()
