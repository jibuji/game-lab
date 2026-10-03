#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
P10 critic 第二轮探针（只做信号分析）：
  1) 逐频带 L/R 电平（ILD 不对称）          2) 单声道折回兼容性
  3) 高频逐 0.25s 时间线（查 16-22k 塌陷）  4) 接缝邻域 10ms 分辨率
  5) 咔哒候选点波形取证                      6) 全长 FFT 音调峰（真实电平/Q）
  7) 修正后的节拍漂移（复互相关相位）        8) 逐小节 percussive onset 密度 / ACF r
  9) Nyquist 侧斜率（sizzle 检查）
用法: python probe2.py <wav> [--out j.json]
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
        ch, sw, sr, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    return x.reshape(-1, ch)[:, :2], sr


def db(v):
    return 20.0 * np.log10(max(float(abs(v)), 1e-12))


def rdb(x):
    return db(np.sqrt(np.mean(np.square(x))))


def bandpass(x, sr, lo, hi, order=2):
    """2 阶 Butterworth 带通（scipy sosfilt）—— 与 docs/shots/p10-r3/analyze-bgm.py 同口径"""
    from scipy.signal import butter, sosfilt
    ny = sr / 2.0 * 0.98
    lo = max(lo, 10.0)
    hi = min(hi, ny)
    if hi <= lo:
        return np.zeros_like(x)
    sos = butter(order, [lo, hi], btype="band", fs=sr, output="sos")
    return sosfilt(sos, x)


def _unused_biquad_placeholder():
    pass


BANDS = [("sub", 20, 120), ("low", 120, 250), ("lomid", 250, 500), ("midlow", 500, 1000),
         ("mid", 1000, 2000), ("midhi", 2000, 4000), ("pres", 4000, 8000),
         ("air8", 8000, 16000), ("air16", 16000, 22050),
         ("top", 20000, 22050)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("wav")
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    x, sr = read_wav(a.wav)
    L, R = x[:, 0], x[:, 1]
    mid = (L + R) / 2.0
    n = len(L)
    out = {"file": os.path.basename(a.wav), "sr": sr, "dur": n / sr}
    P = print

    # ---------- 1) 逐频带 L/R 电平 ----------
    P("\n=== 1) PER-BAND L vs R LEVEL (ILD) ===")
    P("  band          L_dB    R_dB   L-R_dB    S/M_dB")
    band_ild = []
    for name, lo, hi in BANDS:
        bl = bandpass(L, sr, lo, hi)
        br = bandpass(R, sr, lo, hi)
        m = (bl + br) / 2.0
        s = (bl - br) / 2.0
        ild = rdb(bl) - rdb(br)
        smv = rdb(s) - rdb(m)
        band_ild.append({"band": name, "range": "%d-%d" % (lo, hi),
                         "L_db": round(rdb(bl), 2), "R_db": round(rdb(br), 2),
                         "ILD_db": round(ild, 2), "SM_db": round(smv, 2)})
        P("  %-6s %-9s %6.2f %7.2f %8.2f %9.2f" % (name, "%d-%d" % (lo, hi),
                                                    rdb(bl), rdb(br), ild, smv))
    out["band_ild"] = band_ild
    P("  overall: L=%.2f dB  R=%.2f dB  ILD=%+.2f dB" % (rdb(L), rdb(R), rdb(L) - rdb(R)))
    out["overall_ild_db"] = round(rdb(L) - rdb(R), 3)

    # ---------- 2) 单声道折回 ----------
    P("\n=== 2) MONO FOLD-DOWN COMPATIBILITY ===")
    mono = (L + R) / 2.0
    ref = max(rdb(L), rdb(R))
    P("  L=%.2f  R=%.2f  M=%.2f  ->  mono loss vs louder ch = %.2f dB"
      % (rdb(L), rdb(R), rdb(mono), ref - rdb(mono)))
    P("  peak: L=%.2f R=%.2f M=%.2f -> mono peak vs louder ch = %+.2f dB"
      % (db(np.max(np.abs(L))), db(np.max(np.abs(R))), db(np.max(np.abs(mono))),
         db(np.max(np.abs(mono))) - max(db(np.max(np.abs(L))), db(np.max(np.abs(R))))))
    mono_loss_bands = []
    for name, lo, hi in BANDS[:7]:
        bl, br = bandpass(L, sr, lo, hi), bandpass(R, sr, lo, hi)
        m = (bl + br) / 2.0
        loss = max(rdb(bl), rdb(br)) - rdb(m)
        mono_loss_bands.append({"band": name, "loss_db": round(loss, 2)})
        P("    %-6s mono loss = %+.2f dB" % (name, loss))
    out["mono_fold_loss_db"] = round(ref - rdb(mono), 3)
    out["mono_loss_by_band"] = mono_loss_bands

    # ---------- 3) 高频时间线 ----------
    P("\n=== 3) HF / FULL-BAND TIMELINE (0.25 s windows, dB re FS^2*binless) ===")
    nfft, hop = 8192, 11025  # 0.25 s hop, 186 ms window
    win = np.hanning(nfft)
    res = {}
    for tag, sig in (("M", mid), ("L", L), ("R", R)):
        idx = np.arange(nfft)[None, :] + hop * np.arange((len(sig) - nfft) // hop + 1)[:, None]
        X = np.abs(np.fft.rfft(sig[idx] * win[None, :], axis=1))
        f = np.fft.rfftfreq(nfft, 1.0 / sr)
        e = {nm: 10 * np.log10(np.maximum(np.sum(X[:, (f >= lo) & (f < hi)] ** 2, axis=1), 1e-20))
             for nm, lo, hi in BANDS}
        res[tag] = e
        e["total"] = 10 * np.log10(np.maximum(np.sum(X ** 2, axis=1), 1e-20))
    out["timeline_0p25s"] = {t: {k: [round(float(v), 2) for v in vv] for k, vv in d.items()} for t, d in res.items()}
    times = [round(i * 0.25, 2) for i in range(len(res["M"]["air16"]))]
    P("  t(s):    " + " ".join("%5.2f" % t for t in times))
    for nm in ("total", "sub", "air8", "air16", "top"):
        P("  M-%-6s " % nm + " ".join("%5.1f" % v for v in res["M"][nm]))
    P("  air16 L : " + " ".join("%5.1f" % v for v in res["L"]["air16"]))
    P("  air16 R : " + " ".join("%5.1f" % v for v in res["R"]["air16"]))
    P("  L-R (dB): " + " ".join("%5.1f" % v for v in (np.array(res["L"]["air16"]) - np.array(res["R"]["air16"]))))
    a16 = np.array(res["M"]["air16"])
    P("  air16: max=%.1f dB @ t=%.2f ; min=%.1f dB @ t=%.2f ; peak-to-trough = %.1f dB"
      % (a16.max(), times[int(a16.argmax())], a16.min(), times[int(a16.argmin())], a16.max() - a16.min()))

    # ---------- 4) 接缝邻域 ----------
    P("\n=== 4) SEAM NEIGHBOURHOOD (10 ms RMS of mid) ===")
    w = int(0.010 * sr)
    for s in range(-30, 10):
        i = (n + s * w) % n
        seg = np.concatenate([mid[i - w:i]]) if i >= w else mid[:w]
        P("  %+5d ms : %7.2f dB" % (s * 10, rdb(seg)))

    # ---------- 5) 咔哒候选点波形 ----------
    P("\n=== 5) CLICK CANDIDATE WAVEFORMS (mid, samples around t) ===")
    d = np.abs(np.diff(mid))
    mad = np.median(np.abs(d - np.median(d))) + 1e-12
    thr = max(np.median(d) + 12 * 1.4826 * mad, 0.02)
    idxs = np.where(d > thr)[0]
    iso = []
    for i in idxs:
        lo, hi = max(0, i - 3), min(len(d), i + 4)
        nb = np.delete(d[lo:hi], i - lo)
        if np.all(nb < thr / 3):
            iso.append(i)
    P("  threshold=%.4f  isolated candidates=%d" % (thr, len(iso)))
    for i in iso[:8]:
        t = i / sr
        seg = mid[i - 5:i + 6]
        P("  t=%.4f (%8d) window dBFS: %s" % (t, i, " ".join("%7.1f" % db(v) for v in seg)))
        # 上升沿是否在 1 个样本内完成（= 数字咔哒）还是多样本斜坡（= 正常瞬态）
        rise = np.argmax(np.abs(seg) > max(np.max(np.abs(seg)) * 0.1, 1e-4))
        P("        max|x|=%.5f (%.1f dBFS)  |rise to 10%%| = %d samples"
          % (np.max(np.abs(seg)), db(np.max(np.abs(seg))), rise))
    out["click_iso_count"] = len(iso)
    out["click_iso_times"] = [round(i / sr, 5) for i in iso]

    # ---------- 6) 全长 FFT 音调峰 ----------
    P("\n=== 6) FULL-LENGTH FFT TONAL PEAKS (real level, window-corrected) ===")
    # 补零到 2x 即可（bin ≈ 0.021 Hz）。补 4x 会让 rfft 分配 ~130 MB，
    # 在多 agent 并行的机器上容易被 OOM 杀掉，而且对结论毫无增益：
    # 可测 Q 的上限由 32 s 观测窗决定，补零不会提高它。
    pad = 1 << int(np.ceil(np.log2(len(mid))))
    w2 = blackmanharris_w(len(mid))
    X = np.fft.rfft(mid * w2, n=pad)
    f = np.fft.rfftfreq(pad, 1.0 / sr)
    cg = np.mean(w2) * len(mid)     # coherent gain * N
    A = np.abs(X) * 2.0 / cg       # 正弦幅度
    tones = []
    for lo, hi, tag in ((20, 500, "sub/bass"), (500, 4000, "mid"), (4000, 9000, "pres/lead-harm"),
                        (9000, 15500, "air-below-bell"), (15500, 20500, "top")):
        sel = (f >= lo) & (f < hi)
        ff, aa = f[sel], A[sel]
        loc = np.where((aa[1:-1] > aa[:-2]) & (aa[1:-1] >= aa[2:]))[0] + 1
        for i in loc:
            bg = np.median(aa[max(0, i - 400):i])
            if bg <= 0:
                continue
            exc = db(aa[i]) - db(bg)
            if exc < 8.0:
                continue
            # 抛物线插值定频
            la, lb, lc = np.log(aa[i - 1] + 1e-20), np.log(aa[i] + 1e-20), np.log(aa[i + 1] + 1e-20)
            dd = 0.5 * (la - lc) / (la - 2 * lb + lc) if (la - 2 * lb + lc) != 0 else 0.0
            dd = float(np.clip(dd, -0.5, 0.5))
            fpk = float(f[sel][i] + dd * (f[1] - f[0]))
            df = f[1] - f[0]
            # HWHM（受 32s 观测窗限制：HWHM >= 1 bin）
            half = aa[i] / np.sqrt(2.0)
            j = i
            while j > 0 and aa[j] > half:
                j -= 1
            hw = max(float(ff[i] - ff[j]), df)
            tones.append({"f_hz": round(fpk, 2), "amp_dbfs": round(db(aa[i]), 2),
                          "excess_over_bg_db": round(exc, 2),
                          "Q_min": round(fpk / hw, 1),
                          "band": tag})
    tones.sort(key=lambda t: -t["excess_over_bg_db"])
    out["tonal_peaks"] = tones[:40]
    P("  tonal peaks with >8 dB excess over local background (top 20 by excess):")
    P("  %-4s %11s %10s %9s %8s" % ("f(Hz)", "amp dBFS", "excess dB", "Q>=min", "band"))
    for t in tones[:20]:
        P("  %-4s %11.1f %10.2f %9.1f %8s" % ("%.1f" % t["f_hz"], t["amp_dbfs"],
                                                t["excess_over_bg_db"], t["Q_min"], t["band"]))
    P("  NOTE: min measurable Q is limited by the 32 s observation window (HWHM >= 1 bin = %.3f Hz)" % (sr / pad))
    hf_tones = [t for t in tones if t["f_hz"] >= 8000]
    P("  tonal peaks >= 8 kHz: %d ; loudest = %.1f Hz @ %.1f dBFS" %
      (len(hf_tones), hf_tones[0]["f_hz"], hf_tones[0]["amp_dbfs"]) if hf_tones else "  no tonal peaks >= 8 kHz")


    P("\n=== 7/8/9) SUPERSEDED BY probe3.py ===")
    P("  节拍漂移 / 逐小节 onset 与局部 ACF / Nyquist 侧斜率 已在 probe3.py 中用")
    P("  「窄带搜索 + 抛物线细化」重做（这里的第一版有八度跳变与八度混淆的 bug，已弃用）。")
    P("  probe3.py 还额外给出高分辨率逐帧音调峰，严格优于本脚本原第 6 节的全长 FFT。")
    out["note_sections_7_8_9"] = "superseded by probe3.py"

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
