#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
probe3 —— probe2 的第 6/7/8/9 节（低内存版）+ 高频塌陷的机理取证。
  A) 高分辨率逐帧音调峰（真实电平，Q 标注为「受 1.49s 观测窗限制的下限」）
  B) 8-16k / 16-20.4k 干净带通包络 + 首 2s vs 末 2s 平均谱（定位衰减形状）
  C) Nyquist 侧斜率（sizzle / 混叠检查）
  D) 修正后的节拍漂移（复互相关相位，只在 ±15ms 内搜索，无八度混淆）
  E) 逐小节 percussive onset 密度 + 逐小节局部 ACF（段落掉拍）
  F) L/R 相关 vs 响度（最响处是否反而变单）
用法: python probe3.py <wav> [--out j.json]
"""
import argparse
import json
import os
import sys
import traceback
import wave

import numpy as np
from scipy.signal import butter, sosfilt, windows

# numpy 2.x 移除了 np.blackmanharris，改用 scipy 的 windows
blackmanharris_w = windows.blackmanharris


def read_wav(path):
    with wave.open(path, "rb") as w:
        ch, sr, n = w.getnchannels(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    return x.reshape(-1, ch)[:, :2], sr


def db(v):
    return 20.0 * np.log10(max(float(abs(v)), 1e-12))


def rdb(x):
    return db(np.sqrt(np.mean(np.square(x))))


def bp(x, sr, lo, hi, order=2):
    ny = sr / 2.0 * 0.98
    lo, hi = max(lo, 10.0), min(hi, ny)
    if hi <= lo:
        return np.zeros_like(x)
    return sosfilt(butter(order, [lo, hi], btype="band", fs=sr, output="sos"), x)


def env_db(x, sr, win_s=0.25, hop_s=0.25):
    w, h = int(win_s * sr), int(hop_s * sr)
    return np.array([rdb(x[s:s + w]) for s in range(0, len(x) - w + 1, h)])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("wav")
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    x, sr = read_wav(a.wav)
    L, R = x[:, 0], x[:, 1]
    mid = (L + R) / 2.0
    n = len(L)
    out = {"file": os.path.basename(a.wav), "sr": sr}
    P = print

    # ---------- A) 高分辨率逐帧音调峰 ----------
    P("\n=== A) TONAL PEAKS (frame-by-frame, 1.486 s window, 0.673 Hz bins) ===")
    NF = 1 << 16
    win = blackmanharris_w(NF)
    cg = np.mean(win) * NF
    hop = NF // 2
    nfrm = (len(mid) - NF) // hop + 1
    df = sr / NF
    found = {}
    for k in range(nfrm):
        seg = mid[k * hop:k * hop + NF]
        A = np.abs(np.fft.rfft(seg * win)) * 2.0 / cg
        f = np.fft.rfftfreq(NF, 1.0 / sr)
        for lo, hi in ((1000, 21000),):
            sel = (f >= lo) & (f < hi)
            fa, aa = f[sel], A[sel]
            loc = np.where((aa[1:-1] > aa[:-2]) & (aa[1:-1] >= aa[2:]))[0] + 1
            for i in loc:
                bg = np.median(aa[max(0, i - 600):i])
                if bg <= 0:
                    continue
                exc = db(aa[i]) - db(bg)
                if exc < 10.0:
                    continue
                la, lb, lc = np.log(aa[i - 1] + 1e-20), np.log(aa[i] + 1e-20), np.log(aa[i + 1] + 1e-20)
                den = (la - 2 * lb + lc)
                dd = float(np.clip(0.5 * (la - lc) / den if den != 0 else 0.0, -0.5, 0.5))
                fpk = float(fa[i] + dd * df)
                key = round(fpk / 5.0) * 5.0            # 5 Hz 分箱归并同一根音
                prev = found.get(key)
                rec = {"f_hz": round(fpk, 1), "amp_dbfs": round(db(aa[i]), 2),
                       "excess_db": round(exc, 2), "t_s": round(k * hop / sr, 3),
                       "hits": 1}
                if prev is None or rec["amp_dbfs"] > prev["amp_dbfs"]:
                    rec["hits"] = (prev or {}).get("hits", 0) + 1
                    found[key] = rec
                else:
                    prev["hits"] = prev.get("hits", 1) + 1
    tones = sorted(found.values(), key=lambda t: -t["amp_dbfs"])
    P("  distinct tonal peaks (>=10 dB above local floor, 1-21 kHz), loudest first:")
    P("  %-12s %-11s %-9s %-8s %s" % ("f(Hz)", "amp dBFS", "excess dB", "frames", "t(s)"))
    for t in tones[:25]:
        P("  %-12.1f %-11.1f %-9.1f %-8d %.2f" % (t["f_hz"], t["amp_dbfs"], t["excess_db"], t["hits"], t["t_s"]))
    hf = [t for t in tones if t["f_hz"] >= 8000]
    P("  tonal peaks >= 8 kHz: %d ; loudest %.1f Hz @ %.1f dBFS ; any >= -40 dBFS? %s"
      % (len(hf), hf[0]["f_hz"], hf[0]["amp_dbfs"] if hf else float("nan"),
         "YES" if hf and hf[0]["amp_dbfs"] >= -40 else "no"))
    if hf:
        for t in hf[:12]:
            P("    HF tone %9.1f Hz  %6.1f dBFS  excess %5.1f dB  @t=%.2f" %
              (t["f_hz"], t["amp_dbfs"], t["excess_db"], t["t_s"]))
    out["tonal_peaks"] = tones[:60]
    # 高频子集单独存：tones[:60] 全被 1-2 kHz 的 lead 方波谐波占满，
    # 8 kHz 以上的音调峰（airBell 分音）必须单独留档才能复核「有空气没有毛刺」。
    hf_all = sorted([t for t in tones if t["f_hz"] >= 8000], key=lambda t: -t["amp_dbfs"])
    out["tonal_peaks_hf_8k_plus"] = hf_all[:60]
    out["hf_tone_count"] = len(hf_all)
    out["hf_tone_loudest"] = hf_all[0] if hf_all else None

    # ---------- B) 高频衰减机理 ----------
    P("\n=== B) HF DECAY: clean band envelopes (0.25 s) ===")
    b1 = bp(mid, sr, 8000, 16000)
    b2 = bp(mid, sr, 16000, 20400)
    bm = bp(mid, sr, 1000, 4000)
    e1, e2, em = env_db(b1, sr), env_db(b2, sr), env_db(bm, sr)
    P("  16-20.4k - 1-4k  (HF tilt over time), dB:")
    P("   " + " ".join("%5.1f" % v for v in (e2 - em)))
    P("  air16 absolute: %s ... %s" % (" ".join("%5.1f" % v for v in e2[:16]), " ".join("%5.1f" % v for v in e2[-16:])))
    P("  air8  absolute first16: %s" % " ".join("%5.1f" % v for v in e1[:16]))
    P("  air8  absolute last16 : %s" % " ".join("%5.1f" % v for v in e1[-16:]))
    P("  16-20.4k first 2 s mean = %.2f dB ; last 2 s mean = %.2f dB ; drop = %.2f dB"
      % (e2[:8].mean(), e2[-8:].mean(), e2[:8].mean() - e2[-8:].mean()))
    P("  8-16k    first 2 s mean = %.2f dB ; last 2 s mean = %.2f dB ; drop = %.2f dB"
      % (e1[:8].mean(), e1[-8:].mean(), e1[:8].mean() - e1[-8:].mean()))
    P("  1-4k     first 2 s mean = %.2f dB ; last 2 s mean = %.2f dB ; drop = %.2f dB"
      % (em[:8].mean(), em[-8:].mean(), em[:8].mean() - em[-8:].mean()))
    P("  HF tilt (16-20.4k minus 1-4k): first 2s = %.2f dB ; last 2s = %.2f dB  (=> %+.2f dB)"
      % ((e2 - em)[:8].mean(), (e2 - em)[-8:].mean(), (e2 - em)[-8:].mean() - (e2 - em)[:8].mean()))
    P("  air16 max=%.1f@%.2fs  min=%.1f@%.2fs  total swing=%.1f dB"
      % (e2.max(), 0.25 * int(e2.argmax()), e2.min(), 0.25 * int(e2.argmin()), e2.max() - e2.min()))
    out["hf_env_16_20400"] = [round(float(v), 2) for v in e2]
    out["hf_env_8_16k"] = [round(float(v), 2) for v in e1]
    out["hf_tilt_first2s"] = round(float((e2 - em)[:8].mean()), 2)
    out["hf_tilt_last2s"] = round(float((e2 - em)[-8:].mean()), 2)
    out["air16_first2s"] = round(float(e2[:8].mean()), 2)
    out["air16_last2s"] = round(float(e2[-8:].mean()), 2)

    P("\n  average spectrum shape: first 2 s minus last 2 s (per band, dB)")
    NF2 = 1 << 15
    def avg_spec(seg):
        return np.abs(np.fft.rfft(seg * np.hanning(len(seg)))) ** 2
    S1 = avg_spec(mid[:2 * sr]); S2 = avg_spec(mid[-2 * sr:])
    # 注意：rfftfreq(n) 的 n 是「信号长度」，输出 n//2+1 个 bin
    f2 = np.fft.rfftfreq(2 * sr, 1.0 / sr)
    for lo, hi in ((20, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000),
                   (4000, 8000), (8000, 12000), (12000, 16000), (16000, 20000), (20000, 22050)):
        s_ = (f2 >= lo) & (f2 < hi)
        d_ = 10 * np.log10(max(float(S1[s_].mean()), 1e-20)) - 10 * np.log10(max(float(S2[s_].mean()), 1e-20))
        P("    %6d-%6d : %+7.2f dB" % (lo, hi, d_))

    # ---------- C) Nyquist 侧 ----------
    P("\n=== C) TOP-END SLOPE (sizzle / aliasing) ===")
    NF3, HP = 1 << 14, 1 << 12
    w3 = np.hanning(NF3)
    idx = np.arange(NF3)[None, :] + HP * np.arange((len(mid) - NF3) // HP + 1)[:, None]
    avgp = np.mean(np.abs(np.fft.rfft(mid[idx] * w3[None, :], axis=1)) ** 2, axis=0)
    f3 = np.fft.rfftfreq(NF3, 1.0 / sr)
    vals = {}
    for lo, hi in ((16000, 18000), (18000, 19000), (19000, 20000), (20000, 20500),
                   (20500, 21000), (21000, 21500), (21500, 22049)):
        s_ = (f3 >= lo) & (f3 < hi)
        vals["%d-%d" % (lo, hi)] = round(10 * np.log10(max(float(avgp[s_].mean()), 1e-20)), 2)
        P("  %6d-%6d Hz : %7.2f dB" % (lo, hi, vals["%d-%d" % (lo, hi)]))
    rise = vals["21500-22049"] - vals["18000-19000"]
    P("  21.5-22.05k minus 18-19k = %+.2f dB  (%s)"
      % (rise, "RISING toward Nyquist -> sizzle/aliasing risk" if rise > 1.5 else "falling -> OK, no sizzle"))
    out["top_slope"] = vals
    out["top_rise_db"] = round(float(rise), 2)

    # ---------- D) 漂移 ----------
    P("\n=== D) TEMPO PERIOD + GRID DRIFT (per-window ACF, parabolic refinement) ===")
    NF4, H4 = 2048, 256
    w4 = np.hanning(NF4)
    idx = np.arange(NF4)[None, :] + H4 * np.arange((len(mid) - NF4) // H4 + 1)[:, None]
    Mx = np.abs(np.fft.rfft(mid[idx] * w4[None, :], axis=1))
    flux = np.maximum(0.0, np.diff(Mx, axis=0)).sum(axis=1)
    flux = flux - np.convolve(flux, np.ones(31) / 31, mode="same")
    flux[flux < 0] = 0.0
    fps = sr / H4
    dt = 1.0 / fps

    def acf(x, maxlag):
        n = len(x)
        f = np.fft.rfft(x - x.mean(), 2 * n)
        a = np.fft.irfft(f * np.conj(f), 2 * n)[:maxlag]
        return a / max(a[0], 1e-20)

    def refine(a, j):
        if 0 < j < len(a) - 1:
            p0, p1, p2 = a[j - 1], a[j], a[j + 1]
            den = (p0 - 2 * p1 + p2)
            sub = 0.5 * (p0 - p2) / den if den != 0 else 0.0
            return (j + float(np.clip(sub, -1, 1))) * dt, float(a[j])
        return j * dt, float(a[j])

    # (1) 全曲 ACF 主峰
    maxlag = int(round(2.0 / dt))
    A = acf(flux, maxlag)
    lo = int(round(0.08 / dt))
    loc = [(i, A[i]) for i in range(lo, maxlag - 1) if A[i] > A[i - 1] and A[i] >= A[i + 1]]
    loc.sort(key=lambda z: -z[1])
    P("  global ACF peaks (top 6):")
    gl = []
    for i, v in loc[:6]:
        lag, _ = refine(A, i)
        P("    lag=%9.4f ms  r=%.4f   (=%.4f bar, %.2f BPM if quarter)" % (lag * 1000, v, lag / 2.0, 60.0 / lag))
        gl.append({"lag_ms": round(lag * 1000, 3), "r": round(float(v), 4),
                   "bars": round(lag / 2.0, 5), "bpm_if_quarter": round(60.0 / lag, 2)})
    out["global_acf_peaks"] = gl
    half_bar_ms = gl[0]["lag_ms"]
    P("  fundamental: %.4f ms (ideal 1000.000) -> deviation %+.4f ms ; quarter = %.4f ms -> %.3f BPM"
      % (half_bar_ms, half_bar_ms - 1000.0, half_bar_ms / 2, 120000.0 / half_bar_ms))

    # (2) 逐 2s 窗：只在 0.97-1.03 s 内找峰（无八度混淆）+ 抛物线细化
    W = int(2.0 * fps)
    offs = []
    for st in range(0, len(flux) - W, int(1.0 * fps)):
        seg = flux[st:st + W]
        aa = acf(seg, int(1.10 / dt))
        j0, j1 = int(0.97 * fps), int(1.03 * fps)
        j = j0 + int(np.argmax(aa[j0:j1]))
        lag, r = refine(aa, j)
        offs.append({"t_s": round(st * dt, 2), "period_ms": round(lag * 1000, 3),
                     "dev_ms": round((lag - 1.0) * 1000, 3), "acf_r": round(r, 4)})
    P("  per-2s-window local period:")
    for o in offs:
        P("    t=%5.2fs  period=%9.4f ms (dev %+7.4f ms)  acf_r=%.4f"
          % (o["t_s"], o["period_ms"], o["dev_ms"], o["acf_r"]))
    dv = np.array([o["dev_ms"] for o in offs])
    P("  DRIFT vs ideal 1000 ms: mean %+.4f ms | std %.4f ms | max|dev| %.4f ms | p2p %.4f ms"
      % (dv.mean(), dv.std(), np.abs(dv).max(), dv.max() - dv.min()))
    P("  local acf_r: min %.4f  mean %.4f  max %.4f  (r 低 = 该处拍点不明显 / 段落掉拍)"
      % (min(o["acf_r"] for o in offs), float(np.mean([o["acf_r"] for o in offs])), max(o["acf_r"] for o in offs)))
    out["drift"] = {"windows": offs, "mean_ms": round(float(dv.mean()), 4),
                    "std_ms": round(float(dv.std()), 4), "max_abs_ms": round(float(np.abs(dv).max()), 4),
                    "peak_to_peak_ms": round(float(dv.max() - dv.min()), 4)}

    # ---------- E) 逐小节 ----------
    P("\n=== E) PER-BAR ONSET DENSITY & LOCAL TEMPO LOCK ===")
    P("  bar  t_s  onsets  grid_dev_ms(mean/max)  localACF_r@0.9-1.1s  sub_dB")
    bsub = env_db(bp(mid, sr, 20, 120), sr, 2.0, 2.0)
    rows = []
    for b in range(len(bsub)):
        s, e = int(b * 2.0 * sr), int((b + 1) * 2.0 * sr)
        fs, fe = s // H4, e // H4
        seg = flux[fs:fe]
        thr = np.percentile(seg, 50)
        pk = [i for i in range(1, len(seg) - 1) if seg[i] > thr and seg[i] >= seg[i - 1] and seg[i] > seg[i + 1]]
        ts = np.array([b * 2.0 + (fs + i) / fps for i in pk])
        if len(ts):
            dev = np.abs(((ts / 0.125 + 0.5) % 1.0) - 0.5) * 125.0
            dmn, dmx = float(dev.mean()), float(dev.max())
        else:
            dmn = dmx = -1.0
        sg = seg - seg.mean()
        lr = float(np.correlate(sg, sg, "full")[len(sg) - 1:][int(0.9 * fps):int(1.1 * fps)].max() / max(np.dot(sg, sg), 1e-20))
        rows.append({"bar": b, "t_s": b * 2.0, "onsets": len(ts),
                     "dev_mean_ms": round(dmn, 2), "dev_max_ms": round(dmx, 2),
                     "local_acf_r": round(lr, 4), "sub_db": round(float(bsub[b]), 2)})
        P("  %3d %5.1f %7d %14.2f %17.2f %23.4f %8.2f"
          % (b, b * 2.0, len(ts), dmn, dmx, lr, bsub[b]))
    out["per_bar"] = rows

    # ---------- F) corr vs 响度 ----------
    P("\n=== F) L/R CORRELATION vs LOUDNESS (does the mix collapse in mono at peaks?) ===")
    w = int(0.25 * sr)
    rowsf = []
    for s0 in range(0, len(L) - w + 1, w):
        aa = L[s0:s0 + w] - L[s0:s0 + w].mean()
        bb = R[s0:s0 + w] - R[s0:s0 + w].mean()
        c = float(np.dot(aa, bb) / max(np.sqrt(np.dot(aa, aa) * np.dot(bb, bb)), 1e-15))
        rowsf.append({"t_s": round(s0 / sr, 2), "corr": round(c, 4), "rms_db": round(rdb((aa + bb) / 2), 2)})
    cs = np.array([q["corr"] for q in rowsf]); rs = np.array([q["rms_db"] for q in rowsf])
    order = np.argsort(rs)
    k = max(1, len(rs) // 4)
    lo = order[:k]; hi = order[-k:]
    P("  loudest 25%% of 0.25s windows: mean corr = %.4f  (rms %.1f dB)"
      % (cs[hi].mean(), rs[hi].mean()))
    P("  quietest 25%%: mean corr = %.4f  (rms %.1f dB)" % (cs[lo].mean(), rs[lo].mean()))
    P("  corr(rms) Pearson over windows = %.4f  (negative => louder = narrower/more mono)"
      % float(np.corrcoef(cs, rs)[0, 1]))
    P("  windows with corr > 0.85: %d of %d (%.1f%%)"
      % (int(np.sum(cs > 0.85)), len(cs), 100 * np.mean(cs > 0.85)))
    P("  their times: %s" % [q["t_s"] for q in rowsf if q["corr"] > 0.85])
    out["corr_vs_loud"] = {"loud_quarter_mean_corr": round(float(cs[hi].mean()), 4),
                           "quiet_quarter_mean_corr": round(float(cs[lo].mean()), 4),
                           "corr_vs_rms_pearson": round(float(np.corrcoef(cs, rs)[0, 1]), 4),
                           "n_windows_gt_0p85": int(np.sum(cs > 0.85)),
                           "times_gt_0p85": [q["t_s"] for q in rowsf if q["corr"] > 0.85]}

    if a.out:
        with open(a.out, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, indent=1)
        P("\nwrote %s" % a.out)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
