#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
靶② 变体的**代价表**：bar 6/7/8/9 的整体 RMS 与 20-120Hz（底鼓承载段）能量，
用来回答「把 bar 8 后半小节的心跳加重，会不会把 breakdown→drop 的落差吃掉」。

用法: python bar-cost.py <lab.wav> [<lab.wav> ...]
"""
import sys
import wave

import numpy as np
from scipy.signal import butter, sosfilt


def read_wav(path):
    with wave.open(path, "rb") as w:
        ch, sr, n = w.getnchannels(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    return x.reshape(-1, ch)[:, :2], sr


def rdb(v):
    return 20 * np.log10(max(float(abs(v)), 1e-12))


def main():
    rows = []
    for p in sys.argv[1:]:
        x, sr = read_wav(p)
        mid = (x[:, 0] + x[:, 1]) / 2.0
        sos = butter(2, [20, 120], btype="band", fs=sr, output="sos")
        sub = sosfilt(sos, mid)
        r = []
        for b in range(4):
            s, e = int(b * 2.0 * sr), int((b + 1) * 2.0 * sr)
            r.append((rdb(np.sqrt(np.mean(mid[s:e] ** 2))), rdb(np.sqrt(np.mean(sub[s:e] ** 2))),
                      rdb(np.sqrt(np.mean(mid[s:e] ** 2) * 0 + np.max(np.abs(mid[s:e]))))))
        rows.append((p.split("\\")[-1].replace("-lab.wav", ""), r))
    print("%-12s | %-22s | %-22s | %s" % ("variant", "RMS dBFS  b6/b7/b8/b9", "sub20-120 b6/b7/b8/b9", "b8→b9 RMS 落差 / sub 落差"))
    for nm, r in rows:
        print("%-12s | %7.2f %7.2f %7.2f %7.2f | %7.2f %7.2f %7.2f %7.2f | %+6.2f dB / %+6.2f dB"
              % (nm, r[0][0], r[1][0], r[2][0], r[3][0], r[0][1], r[1][1], r[2][1], r[3][1],
                 r[3][0] - r[2][0], r[3][1] - r[2][1]))
    print()
    print("%-12s | peak dBFS b7 / b8 / b9" % "variant")
    for nm, r in rows:
        print("%-12s | %7.2f %7.2f %7.2f" % (nm, r[1][2], r[2][2], r[3][2]))


if __name__ == "__main__":
    main()
