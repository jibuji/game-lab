#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
P10-R4 靶① 验收脚本：airBed 包络修好之后，8k 以上能量的**每循环极差** +
breakdown 段与 drop 段的高频保留量。

口径与 docs/critic-trials/P10-audio-critic.md 完全一致：
  - 2 阶 Butterworth 带通（sosfilt），频段 8-16k / 16-20.4k / 8-20.4k(合并)
  - 0.25 s 窗、0.25 s 跳的 RMS 包络
  - 「保留量」= 该段 HF 相对它前一小节（对照段）的变化 dB
    breakdown 段 = bar 7-8（t 14-18 s），对照 = bar 6（t 12-14 s）
    drop 段      = bar 9-12（t 18-26 s），对照 = bar 8（t 16-18 s）

用法: python hf-check.py <wav> [<wav2> ...]
"""
import json
import os
import sys
import traceback
import wave

import numpy as np
from scipy.signal import butter, sosfilt

BANDS = [("8-16k", 8000.0, 16000.0), ("16-20.4k", 16000.0, 20400.0),
         ("8k+", 8000.0, 20400.0), ("1-4k", 1000.0, 4000.0)]
W = 0.25
STEP = 0.25


def read_wav(path):
    with wave.open(path, "rb") as w:
        ch, sr, n = w.getnchannels(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    x = x.reshape(-1, ch)
    return (x[:, 0] + x[:, 1]) / 2.0, sr


def bp(x, sr, lo, hi, order=2):
    ny = sr / 2.0 * 0.98
    return sosfilt(butter(order, [lo, min(hi, ny)], btype="band", fs=sr, output="sos"), x)


def rdb(v):
    return 20.0 * np.log10(max(float(v), 1e-12))


def analyse(path, P=print):
    mid, sr = read_wav(path)
    w, h = int(W * sr), int(STEP * sr)
    P("")
    P("=== HF envelope :: %s ===" % os.path.basename(path))
    res = {}
    for nm, lo, hi in BANDS:
        y = bp(mid, sr, lo, hi)
        env = np.array([rdb(np.sqrt(np.mean(y[s:s + w] ** 2))) for s in range(0, len(y) - w + 1, h)])
        times = (np.arange(len(env)) + 1) * STEP
        # 每循环极差：全窗口极差（含 crash 这类设计内瞬时尖峰）+ 逐小节均值极差
        bars = [env[int(b * 2.0 / STEP):int((b + 1) * 2.0 / STEP)] for b in range(16)]
        bar_mean = np.array([b_.mean() for b_ in bars])
        rng_all = float(env.max() - env.min())
        rng_bar = float(bar_mean.max() - bar_mean.min())
        bd = float(np.mean(bar_mean[7:9]))                        # bar 7-8 breakdown
        pre = float(bar_mean[6])                                  # bar 6 对照
        dr = float(np.mean(bar_mean[9:13]))                       # bar 9-12 drop
        bdend = float(bar_mean[8])                                # riser 铺满的那一小节
        P("  %-10s first2s=%7.2f  last2s=%7.2f  drop=%+6.2f dB"
          % (nm, env[:8].mean(), env[-8:].mean(), env[-8:].mean() - env[:8].mean()))
        P("  %-10s window-range(all)=%6.2f dB ; per-bar-mean-range=%6.2f dB"
          % ("", rng_all, rng_bar))
        P("  %-10s bar6=%7.2f  bar7=%7.2f  bar8=%7.2f  bar9=%7.2f  bar12=%7.2f"
          % ("", bar_mean[6], bar_mean[7], bar_mean[8], bar_mean[9], bar_mean[12]))
        P("  %-10s breakdown(7-8) retention vs bar6 = %+6.2f dB   |   drop(9-12) vs bar8 = %+6.2f dB"
          % ("", bd - pre, dr - bdend))
        res[nm] = dict(first2s=round(float(env[:8].mean()), 2), last2s=round(float(env[-8:].mean()), 2),
                       drop_db=round(float(env[-8:].mean() - env[:8].mean()), 2),
                       window_range_db=round(rng_all, 2), per_bar_range_db=round(rng_bar, 2),
                       bar_mean=[round(float(v), 2) for v in bar_mean],
                       breakdown_retention_db=round(bd - pre, 2), drop_vs_bd_db=round(dr - bdend, 2))
    return res


def main():
    P = print
    if len(sys.argv) < 2:
        raise SystemExit("usage: python hf-check.py <wav> [more.wav]")
    out = {}
    for p in sys.argv[1:]:
        if not os.path.exists(p):
            P("SKIP missing:", p)
            continue
        out[os.path.basename(p)] = analyse(p, P)
    dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "hf-check.json")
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
