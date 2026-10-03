#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
P10-R4b 补充分析（不改任何既有口径，只加「换窗口对」和「两份渲染求差」两项）：

A) airBed 包络残差归因
   复用 hf-check.py 完全相同的滤波与分窗（2 阶 Butterworth 16-20.4k + 0.25s/0.25s RMS），
   只是把「首 2s vs 末 2s」换成若干组窗口对，用来回答：
   改完之后剩下的那几 dB 落差，是「24.5s 的 bug 残留」还是「最后一小节的收尾斜坡」。

B) r4a(02:54 渲染) vs r4b(本轮渲染) 差分
   回答：audio.js 03:04:46 那次编辑到底改没改可听的东西。

用法: python hf-attrib.py <wav_a> [<wav_b>]
"""
import os
import sys
import traceback
import wave

import numpy as np
from scipy.signal import butter, sosfilt

STEP = 0.25
W = 0.25


def read_stereo(path):
    with wave.open(path, "rb") as w:
        ch, sr, n = w.getnchannels(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    return x.reshape(-1, ch), sr


def rdb(v):
    return 20.0 * np.log10(max(float(v), 1e-12))


def band_env(mid, sr, lo, hi):
    sos = butter(2, [lo, min(hi, sr / 2.0 * 0.98)], btype="band", fs=sr, output="sos")
    y = sosfilt(sos, mid)
    w, h = int(W * sr), int(STEP * sr)
    env = np.array([rdb(np.sqrt(np.mean(y[s:s + w] ** 2))) for s in range(0, len(y) - w + 1, h)])
    return env, (np.arange(len(env)) + 1) * STEP


def winmean(env, t0, t1):
    sel = (env[0] if False else None)
    return env


def part_a(path):
    x, sr = read_stereo(path)
    mid = (x[:, 0] + x[:, 1]) / 2.0
    env, times = band_env(mid, sr, 16000.0, 20400.0)
    print("=== A) 16-20.4k 包络的窗口对分解 :: %s ===" % os.path.basename(path))
    def m(t0, t1):
        s = env[(times > t0) & (times <= t1)]
        return float(s.mean())
    pairs = [("首 2s", 0.0, 2.0), ("末 2s", 30.0, 32.0),
             ("0-28s（不含收尾斜坡）", 0.0, 28.0), ("28-30s（最后一小节起点）", 28.0, 30.0),
             ("30-32s（收尾斜坡）", 30.0, 32.0),
             ("2-30s（去掉首尾各 2s）", 2.0, 30.0)]
    for nm, a, b in pairs:
        print("   %-26s mean = %7.2f dB" % (nm, m(a, b)))
    print("   首2s - 末2s                    = %+6.2f dB   <- critic 的验收口径" % (m(0, 2) - m(30, 32)))
    print("   0-28s - 28-30s                = %+6.2f dB   <- 去掉收尾斜坡后的落差" % (m(0, 28) - m(28, 30)))
    print("   2s-30s 极差                   = %6.2f dB" % (m(2, 30) - m(2, 30)))
    body = env[(times > 2.0) & (times <= 30.0)]
    print("   2-30s 内 max-min              = %6.2f dB" % float(body.max() - body.min()))
    print()


def part_b(pa, pb):
    print("=== B) 两份渲染逐样本求差 ===")
    a, sr1 = read_stereo(pa)
    b, sr2 = read_stereo(pb)
    n = min(len(a), len(b))
    print("   frames: %d vs %d   sr: %d vs %d" % (len(a), len(b), sr1, sr2))
    d = a[:n] - b[:n]
    ad = np.abs(d)
    nz = np.where(ad.max(axis=1) > 0)[0]
    print("   不同样本数 = %d / %d (%.3f%%)   max|dL| = %.6g (%.1f dBFS)"
          % (len(nz), n, 100.0 * len(nz) / n, ad.max(), 20 * np.log10(max(ad.max(), 1e-12))))
    if len(nz):
        print("   第一个不同的样本: t = %.4f s" % (nz[0] / sr1))
        print("   最后一个不同的样本: t = %.4f s" % (nz[-1] / sr1))
    for nm, ch in (("L", 0), ("R", 1)):
        ra = rdb(np.sqrt(np.mean(a[:n, ch] ** 2)))
        rb = rdb(np.sqrt(np.mean(b[:n, ch] ** 2)))
        print("   %s RMS: %s=%.2f dB  %s=%.2f dB  Δ=%+.2f dB" % (nm, os.path.basename(pa), ra, os.path.basename(pb), rb, rb - ra))
    print("   相关: corr(a,b) L=%.6f  R=%.6f"
          % (np.corrcoef(a[:n, 0], b[:n, 0])[0, 1], np.corrcoef(a[:n, 1], b[:n, 1])[0, 1]))


def main():
    if len(sys.argv) < 2:
        raise SystemExit("usage: python hf-attrib.py <wav_a> [<wav_b>]")
    part_a(sys.argv[1])
    if len(sys.argv) > 2 and os.path.isfile(sys.argv[2]):
        part_b(sys.argv[1], sys.argv[2])


if __name__ == "__main__":
    try:
        main()
        sys.exit(0)
    except SystemExit:
        raise
    except Exception:
        traceback.print_exc()
        sys.exit(1)