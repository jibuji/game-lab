#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
零宽咔哒 / 爆音 / 掉点扫描（最终版）。

区分「乐音瞬态」和「数字咔哒」的关键是**回落到基线的速度**：
  - 瞬态（crash/snare/impact/kick）：起音虽快，但 i+1..i+3 仍在高位，之后才衰减
  - 咔哒/爆音：i 是个孤立尖峰，|i-4..i-1| 和 |i+1..i+4| 都回到基线

判据（逐通道）：
  hi   = |x[i]|
  pre  = max(|x[i-1]|, |x[i-2]|)
  post = max(|x[i+1]|, |x[i+2]|)
  pre2 = max(|x[i-4]|, |x[i-5]|, |x[i-6]|)
  post2= max(|x[i+4]|, |x[i+5]|, |x[i+6]|)
  尖峰： hi >= RATIO*pre  且 hi >= RATIO*post  且 post2 <= hi/RATIO 且 pre2 <= hi/RATIO
  掉点： pre >= RATIO*hi 且 post >= RATIO*hi 且 pre2 >= RATIO*hi 且 post2 >= RATIO*hi
  并要求 hi 与基线都高于电平门限（避免把静音/量化零当事件）
默认 RATIO = 8 (≈18 dB)。

用法: python glitch-scan.py <wav> [更多 wav ...] [--ratio 8] [--gate -90]
"""
import sys
import traceback
import wave

import numpy as np


def read(path):
    with wave.open(path, "rb") as w:
        ch, n, sr = w.getnchannels(), w.getnframes(), w.getframerate()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    return x.reshape(-1, ch)[:, :2], sr


def dbf(v):
    return 20.0 * np.log10(max(float(abs(v)), 1e-12))


def scan(path, ratio=8.0, gate_db=-90.0):
    x, sr = read(path)
    L, R = x[:, 0], x[:, 1]
    mid = (L + R) / 2.0
    n = len(mid)
    GATE = 10 ** (gate_db / 20.0)
    name = path.replace("\\", "/").split("/")[-1]
    both = np.concatenate([L, R])
    print("\n### %s  (%.2f s, %d frames, %d Hz)" % (name, n / sr, n, sr))
    print("  clipping: samples >= 0.999 FS = %d ; >= 1.000 FS = %d ; consecutive-run max = %d"
          % (int(np.sum(np.abs(both) >= 0.999)), int(np.sum(np.abs(both) >= 1.0)),
             _maxrun(np.abs(both) >= 0.999)))
    print("  DC offset  L=%+.6f  R=%+.6f  (%.1f dB below RMS)"
          % (L.mean(), R.mean(), dbf(L.std())))
    spikes, drops = [], []
    for tag, s in (("L", L), ("R", R), ("M", mid)):
        a = np.abs(s)
        pre = np.maximum(np.roll(a, 1), np.roll(a, 2))
        post = np.maximum(np.roll(a, -1), np.roll(a, -2))
        pre2 = np.maximum.reduce([np.roll(a, k) for k in (4, 5, 6)])
        post2 = np.maximum.reduce([np.roll(a, -k) for k in (4, 5, 6)])
        hi = a
        ok = (hi > GATE) & (pre > GATE) & (post > GATE) & (pre2 > GATE) & (post2 > GATE)
        m_spike = ok & (hi >= ratio * pre) & (hi >= ratio * post) & \
                  (post2 <= hi / ratio) & (pre2 <= hi / ratio)
        m_drop = ok & (pre >= ratio * hi) & (post >= ratio * hi) & \
                 (pre2 >= ratio * hi) & (post2 >= ratio * hi)
        for i in np.where(m_spike)[0]:
            spikes.append((dbf(hi[i]), tag, i / sr, dbf(pre[i]), dbf(post[i])))
        for i in np.where(m_drop)[0]:
            drops.append((dbf(hi[i]), tag, i / sr, dbf(pre[i]), dbf(post[i])))
    spikes.sort(key=lambda h: -h[0])
    drops.sort(key=lambda h: h[0])
    print("  zero-width SPIKES (isolated, return to baseline within 4 samples): %d" % len(spikes))
    for h in spikes[:8]:
        print("    %-1s t=%8.4f s  sample=%7.2f dBFS  prev2max=%7.2f  next2max=%7.2f dBFS"
              % (h[1], h[2], h[0], h[3], h[4]))
    print("  zero-width DROPOUTS (sample isolated low between loud neighbours): %d" % len(drops))
    for h in drops[:8]:
        print("    %-1s t=%8.4f s  sample=%7.2f dBFS  prev2max=%7.2f  next2max=%7.2f dBFS"
              % (h[1], h[2], h[0], h[3], h[4]))
    seam = [h for h in (spikes + drops) if h[2] < 0.05 or h[2] > (n / sr - 0.05)]
    print("  ...of which within 50 ms of the loop seam: %d" % len(seam))
    return spikes, drops


def _maxrun(mask):
    best = cur = 0
    for v in mask:
        cur = cur + 1 if v else 0
        if cur > best:
            best = cur
    return int(best)


if __name__ == "__main__":
    try:
        args = sys.argv[1:]
        if not args:
            raise SystemExit("usage: glitch-scan.py <wav> [...] [--ratio R] [--gate dB]")
        ratio, gate, wavs = 8.0, -90.0, []
        i = 0
        while i < len(args):
            if args[i] == "--ratio":
                ratio = float(args[i + 1]); i += 2
            elif args[i] == "--gate":
                gate = float(args[i + 1]); i += 2
            else:
                wavs.append(args[i]); i += 1
        if not wavs:
            raise SystemExit("no wav given")
        for w in wavs:
            scan(w, ratio, gate)
    except SystemExit as e:
        print(e)
        sys.exit(2)
    except Exception:
        traceback.print_exc()
        sys.exit(1)
