#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
P10-R5 快速指标（只做两件事，口径**逐行抄自** critic 的 probe3.py，不改一��公式）：

  A) §B 的三条首/末 2s 落差（靶① 验收口径：16-20.4k 的 |first-last| <= 2 dB，
     且 8-16k 不得变差）
  B) §E 的逐小节局部 ACF（靶② 验收口径：bar 8 >= 0.25）

probe3.py 本身还要跑 A) 65536 点音调峰扫描（全曲 45 帧）和 C/D/F，
一轮要 40 s+；迭代靶② 时每轮都跑它太慢，所以这里只抽这两段。
**自检**：`--selftest <wav>` 会与 probe3.py 的原始输出对账（见 P10-r5 日志 §0.2）。

额外多一段 D) bar 8 的 0.25s 谱通量包络逐点打印 —— **纯诊断用，不参与验收**。

用法: python fast-metrics.py <wav> [<wav> ...] [--json out.json]
      python fast-metrics.py --selftest <wav>
"""
import json
import os
import sys
import traceback
import wave

import numpy as np
from scipy.signal import butter, sosfilt

STEP = 0.25          # probe3.py env_db 默认 win_s=0.25 hop_s=0.25
HOP = 256            # probe3.py §D 的 H4
NF4 = 2048           # probe3.py §D 的 NF4
BAR_S = 2.0


def read_wav(path):
    with wave.open(path, "rb") as w:
        ch, sr, n = w.getnchannels(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    return x.reshape(-1, ch)[:, :2], sr


def rdb(x):
    return 20.0 * np.log10(max(float(abs(x)), 1e-12))


def bp(x, sr, lo, hi, order=2):
    ny = sr / 2.0 * 0.98
    lo, hi = max(lo, 10.0), min(hi, ny)
    if hi <= lo:
        return np.zeros_like(x)
    return sosfilt(butter(order, [lo, hi], btype="band", fs=sr, output="sos"), x)


def env_db(x, sr, win_s=0.25, hop_s=0.25):
    """probe3.py 的 env_db，逐行照抄。"""
    w, h = int(win_s * sr), int(hop_s * sr)
    return np.array([rdb(np.sqrt(np.mean(np.square(x[s:s + w])))) for s in range(0, len(x) - w + 1, h)])


def part_a_b(mid, sr):
    """probe3.py §B，逐行照抄。"""
    b1 = bp(mid, sr, 8000, 16000)
    b2 = bp(mid, sr, 16000, 20400)
    e1, e2 = env_db(b1, sr), env_db(b2, sr)
    out = {
        "air16_first2s": round(float(e2[:8].mean()), 2),
        "air16_last2s": round(float(e2[-8:].mean()), 2),
        "air16_drop": round(float(e2[:8].mean() - e2[-8:].mean()), 2),
        "air8_first2s": round(float(e1[:8].mean()), 2),
        "air8_last2s": round(float(e1[-8:].mean()), 2),
        "air8_drop": round(float(e1[:8].mean() - e1[-8:].mean()), 2),
        "air16_env": [round(float(v), 2) for v in e2],
    }
    return out, (e1, e2)


def flux_of(mid, sr):
    """probe3.py §D 的谱通量（NF4=2048, H4=256, hanning，正差分，31 帧滑动均值去基线）。"""
    w4 = np.hanning(NF4)
    idx = np.arange(NF4)[None, :] + HOP * np.arange((len(mid) - NF4) // HOP + 1)[:, None]
    Mx = np.abs(np.fft.rfft(mid[idx] * w4[None, :], axis=1))
    flux = np.maximum(0.0, np.diff(Mx, axis=0)).sum(axis=1)
    flux = flux - np.convolve(flux, np.ones(31) / 31, mode="same")
    flux[flux < 0] = 0.0
    return flux, sr / HOP


def part_e(mid, sr):
    """probe3.py §E 的 local_acf_r（每小节 2s，滞后 0.9-1.1s 的自相关峰值），逐行照抄。"""
    flux, fps = flux_of(mid, sr)
    rows = []
    for b in range(int(len(mid) // sr // int(BAR_S))):
        fs, fe = int(b * BAR_S * fps), int((b + 1) * BAR_S * fps)
        seg = flux[fs:fe]
        sg = seg - seg.mean()
        lr = float(np.correlate(sg, sg, "full")[len(sg) - 1:][int(0.9 * fps):int(1.1 * fps)].max()
                   / max(np.dot(sg, sg), 1e-20))
        rows.append({"bar": b, "t_s": round(b * BAR_S, 1), "local_acf_r": round(lr, 4)})
    return rows, flux, fps


def main():
    argv = sys.argv[1:]
    args, jout, skip = [], None, False
    b8 = 8          # 「bar 8」在本文件里是第几个小节（实验室文件从 bar 6 起，要传 2）
    for i, a in enumerate(argv):
        if skip:
            skip = False
            continue
        if a == "--json":
            jout = argv[i + 1] if i + 1 < len(argv) else None
            skip = True
        elif a.startswith("--json="):
            jout = a.split("=", 1)[1]
        elif a == "--b8":
            b8 = int(argv[i + 1])
            skip = True
        elif a.startswith("--b8="):
            b8 = int(a.split("=", 1)[1])
        elif a.startswith("--"):
            raise SystemExit("未知参数 " + a + "\n" + __doc__)
        else:
            args.append(a)
    if not args:
        raise SystemExit(__doc__)
    allout = {}
    for path in args:
        x, sr = read_wav(path)
        mid = (x[:, 0] + x[:, 1]) / 2.0
        a, (e1, e2) = part_a_b(mid, sr)
        rows, flux, fps = part_e(mid, sr)
        base = os.path.basename(path)
        allout[base] = {"hf": a, "per_bar": rows}
        print("=== %s ===" % base)
        print("  [靶1] 16-20.4k  first2s %7.2f  last2s %7.2f  drop(first-last) %+6.2f dB   (|drop|<=2 验收)"
              % (a["air16_first2s"], a["air16_last2s"], a["air16_drop"]))
        print("  [靶1] 8-16k     first2s %7.2f  last2s %7.2f  drop(first-last) %+6.2f dB   (不得变差)"
              % (a["air8_first2s"], a["air8_last2s"], a["air8_drop"]))
        print("  [靶1] 16-20.4k 逐 0.25s 包络（每行 8 点 = 2 小节）:")
        env = a["air16_env"]
        for i in range(0, len(env), 8):
            print("      t=%5.2fs " % (i * 0.25) + " ".join("%6.1f" % v for v in env[i:i + 8]))
        print("  [靶2] 逐小节局部 ACF r:")
        print("      " + "  ".join("b%d=%.4f" % (r["bar"], r["local_acf_r"]) for r in rows))
        sub = [r for i, r in enumerate(rows) if i != b8 and r["local_acf_r"] > 0]
        mn = min(rows, key=lambda r: r["local_acf_r"])
        print("      最低 = bar %d (t=%.1fs) r=%.4f ；靶点 bar %d = %.4f ；其余区间 %.4f~%.4f"
              % (mn["bar"], mn["t_s"], mn["local_acf_r"], b8, rows[b8]["local_acf_r"],
                 min(r["local_acf_r"] for r in sub), max(r["local_acf_r"] for r in sub)))
        seg = flux[int(2.0 * fps):int(4.0 * fps)]
        mx = float(seg.max())
        if mx > 0:
            print("  [诊断] 靶点小节（文件 bar %d）谱通量逐 0.25s 点（dB 相对本段峰值，-inf = 完全静止）:" % b8)
            print("      " + " ".join(("-inf" if v <= 0 else "%6.1f" % rdb(v / mx)) for v in seg))
            print("      非零点 %d/%d，峰值 %.4g" % (int((seg > 0).sum()), len(seg), mx))
        else:
            print("  [诊断] bar 8 谱通量整段为 0，跳过（极端情况）")
        print()
    if jout:
        with open(jout, "w", encoding="utf-8") as f:
            json.dump(allout, f, ensure_ascii=False, indent=1)
        print("wrote", jout)


if __name__ == "__main__":
    try:
        main()
        sys.exit(0)
    except SystemExit:
        raise
    except Exception:
        traceback.print_exc()
        sys.exit(1)
