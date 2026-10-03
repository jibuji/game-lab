#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
P10 音频 critic —— 主测量脚本（只做信号分析，不做任何听感判断）

用法:
    python docs/shots/p10-audio-critic/critic-analyze.py [--wav <path> ...] [--out <json>]

口径全部自写（numpy/scipy），不复用 docs/shots/p10-r3/analyze-bgm.py，
以便独立复核前任声称的数字。任何异常 -> 打印 traceback 并以非零 exitCode 退出。
"""

import argparse
import json
import os
import sys
import traceback
import wave

import numpy as np

try:
    from scipy import signal as sps
except Exception:  # scipy 只是可选加速，缺了也能跑
    sps = None

DEFAULT_WAV = os.path.join("docs", "shots", "p10-r3", "bgmOnly.wav")

# 频带（Hz）——用于 S/M、RMS、逐小节能量表
BANDS = [
    ("sub",     20, 120),
    ("low",    120, 250),
    ("lomid",  250, 500),
    ("midlow", 500, 1000),
    ("mid",   1000, 2000),
    ("midhi",  2000, 4000),
    ("pres",   4000, 8000),
    ("air8",   8000, 16000),
    ("air16", 16000, 22050),
]

SR_NOM = 44100


# --------------------------------------------------------------------------
# IO
# --------------------------------------------------------------------------
def read_wav(path):
    with wave.open(path, "rb") as w:
        ch = w.getnchannels()
        sw = w.getsampwidth()
        sr = w.getframerate()
        n = w.getnframes()
        raw = w.readframes(n)
    if sw == 2:
        x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    elif sw == 4:
        x = np.frombuffer(raw, dtype="<i4").astype(np.float64) / 2147483648.0
    elif sw == 1:
        x = (np.frombuffer(raw, dtype=np.uint8).astype(np.float64) - 128.0) / 128.0
    else:
        raise ValueError("unsupported sample width %d bytes" % sw)
    x = x.reshape(-1, ch)
    return x, sr, ch, sw * 8


def db(v):
    v = np.asarray(v, dtype=np.float64)
    return 20.0 * np.log10(np.maximum(np.abs(v), 1e-12))


def rms_db(x):
    return float(20.0 * np.log10(max(float(np.sqrt(np.mean(np.square(x)))), 1e-12)))


# --------------------------------------------------------------------------
# STFT 工具
# --------------------------------------------------------------------------
def stft_mag(x, sr, nfft=8192, hop=None):
    """返回单通道幅度谱 (frames, bins) + freq 轴。用自写分帧 + hann，避免依赖 scipy。"""
    if hop is None:
        hop = nfft // 4
    win = np.hanning(nfft)
    if x.ndim == 1:
        x = x[:, None]
    nf = 1 + (x.shape[0] - nfft) // hop
    if nf < 1:
        x = np.concatenate([x, np.zeros((nfft - x.shape[0] + 1, x.shape[1]))], axis=0)
        nf = 1
    idx = np.arange(nfft)[None, :] + hop * np.arange(nf)[:, None]
    frames = x[idx, :] * win[None, :, None]
    F = np.fft.rfft(frames, axis=1)          # (nf, bins, ch)
    mag = np.abs(F)
    freq = np.fft.rfftfreq(nfft, 1.0 / sr)
    return mag, freq, hop


def band_rms_from_mag(mag, freq, lo, hi):
    sel = (freq >= lo) & (freq < hi)
    if not np.any(sel):
        return 1e-12
    # 只用幅度谱的话 RMS 精度有限；这里返回的是幅度谱平方和（解析上等比于该频带总能量）
    return float(np.sqrt(np.mean(np.sum(mag[:, sel, :] ** 2, axis=1))))


def band_energy_db(mag, freq, lo, hi, channel=None):
    sel = (freq >= lo) & (freq < hi)
    m = mag[:, sel, :] if channel is None else mag[:, sel, channel][:, None]
    e = float(np.mean(np.sum(m ** 2, axis=(1, 2))))
    return 20.0 * np.log10(max(e, 1e-20))


# --------------------------------------------------------------------------
# 1. 循环接缝
# --------------------------------------------------------------------------
def loop_seam(L, R, sr, tail_ms=50.0):
    n = L.shape[0]
    res = {}
    for name, ch in (("L", L), ("R", R), ("M", (L + R) / 2.0)):
        d = np.diff(ch)                       # 相邻样本差
        seam = abs(ch[0] - ch[-1])            # 回卷瞬间的样本差
        res[name] = {
            "seam_sample_diff": float(seam),
            "mean_abs_adj_diff": float(np.mean(np.abs(d))),
            "median_abs_adj_diff": float(np.median(np.abs(d))),
            "p999_abs_adj_diff": float(np.percentile(np.abs(d), 99.9)),
            "seam_over_mean": float(seam / max(np.mean(np.abs(d)), 1e-15)),
            "seam_over_median": float(seam / max(np.median(np.abs(d)), 1e-15)),
            "seam_over_p999": float(seam / max(np.percentile(np.abs(d), 99.9), 1e-15)),
        }
    # 接缝附近（前后各 20ms）的相邻差均值，看接缝是不是局部最大
    w = int(0.020 * sr)
    dM = np.abs(np.diff((L + R) / 2.0))
    local = float(np.mean(np.concatenate([dM[:w], dM[-w:]])))
    res["seam_local_20ms_mean_abs_diff"] = local
    res["seam_over_local"] = float(res["M"]["seam_sample_diff"] / max(local, 1e-15))

    # 阶跃本身（未归一）：M 通道首尾样本的瞬时跃变
    res["seam_step_M"] = float(abs(((L + R) / 2.0)[0] - ((L + R) / 2.0)[-1]))

    # 首尾 1s 相关（各自先去均值去直流）
    k = int(1.0 * sr)
    def zc(v):
        v = v - np.mean(v)
        d = np.linalg.norm(v)
        return v / (d if d > 0 else 1.0)
    head = zc((L + R) / 2.0)[:k]
    tail = zc((L + R) / 2.0)[-k:]
    res["head1s_tail1s_corr_M"] = float(np.dot(head, tail))
    res["head1s_tail1s_corr_LR"] = float(np.dot(zc(L)[:k], zc(R)[:k]))

    # 接缝处电平连续性：末 50ms RMS vs 首 50ms RMS
    t = int(tail_ms * 1e-3 * sr)
    res["tail50ms_rms_db"] = rms_db((L[-t:] + R[-t:]) / 2.0)
    res["head50ms_rms_db"] = rms_db((L[:t] + R[:t]) / 2.0)
    res["seam_level_jump_db"] = res["head50ms_rms_db"] - res["tail50ms_rms_db"]
    return res


def clipping_and_clicks(L, R, sr):
    n = L.shape[0]
    res = {}
    both = np.concatenate([L, R])
    for thr in (1.0, 0.999, 0.99):
        cnt = int(np.sum(np.abs(both) >= thr))
        res["samples_ge_%.3f" % thr] = cnt
    res["full_scale_samples"] = int(np.sum(np.abs(both) >= (32767.0 / 32768.0)))
    # 最长连续满幅游程
    m = np.abs(both) >= 0.999
    best = cur = 0
    for v in m:
        cur = cur + 1 if v else 0
        best = max(best, cur)
    res["longest_full_scale_run"] = int(best)
    res["dc_offset_L"] = float(np.mean(L))
    res["dc_offset_R"] = float(np.mean(R))

    # 全曲「咔哒/爆音」粗筛：相邻样本跳变超过局部 8-sigma 的孤立点
    d = np.abs(np.diff((L + R) / 2.0))
    k = 64
    mad = np.median(np.abs(d - np.median(d))) + 1e-12
    sigma = 1.4826 * mad
    thr = max(np.median(d) + 12 * sigma, 0.02)
    idx = np.where(d > thr)[0]
    # 只保留孤立跳变（前后各 3 个样本都低于阈值的 1/3）
    hits = []
    for i in idx:
        lo = max(0, i - 3); hi = min(len(d), i + 4)
        nb = np.delete(d[lo:hi], i - lo)
        if np.all(nb < thr / 3):
            hits.append(float(i / sr))
    res["click_threshold"] = float(thr)
    res["click_count"] = len(hits)
    res["click_times_s"] = [round(t, 4) for t in hits[:40]]
    # 接缝前后 30ms 内是否有点
    res["click_near_seam"] = int(sum(1 for t in hits if t < 0.03 or t > (n / sr - 0.03)))
    return res


# --------------------------------------------------------------------------
# 2. 节奏网格
# --------------------------------------------------------------------------
def onset_envelope(mag, hop, sr):
    """谱通量（半波整流）→ 每 hop 的幅度"""
    diff = np.diff(mag[:, :, 0], axis=0, prepend=mag[:1, :, 0])
    flux = np.sum(np.maximum(diff, 0.0), axis=1)
    return flux


def rhythm(mag, hop, sr):
    L = len(mag)
    flux = onset_envelope(mag, hop, sr)
    # 轻度平滑（hop=64ms? 我们用 nfft=2048/hop=512 -> 11.6ms）
    k = max(1, int(round(0.010 * sr / hop)))
    env = np.convolve(flux, np.ones(k) / k, mode="same")
    env = env - np.mean(env)
    res = {}

    def acf(x, maxlag):
        n = len(x)
        f = np.fft.rfft(x, 2 * n)
        a = np.fft.irfft(f * np.conj(f), 2 * n)[:maxlag]
        return a / max(a[0], 1e-12)

    dt = hop / sr
    maxlag = int(round(2.0 / dt))
    a = acf(env, maxlag)
    res["acf"] = {"dt": dt, "peaks": [], "raw": None}
    lo = int(round(0.08 / dt))            # 8 跳/秒 以内不找
    peaks, i = [], lo
    while i < maxlag - 1:
        if a[i] > a[i - 1] and a[i] >= a[i + 1] and a[i] > 0.05:
            peaks.append((int(i), float(a[i])))
        i += 1
    peaks.sort(key=lambda p: -p[1])
    res["acf"]["peaks"] = [{"lag_samples": p[0], "lag_s": round(p[0] * dt, 5),
                             "r": round(p[1], 4)} for p in peaks[:12]]
    if peaks:
        p0 = peaks[0]
        res["acf"]["top_r"] = round(p0[1], 4)
        res["acf"]["top_lag_s"] = round(p0[0] * dt, 5)
        # 归一化到「小节」（2.0s = 16 步 @120BPM）与「拍」
        res["acf"]["top_lag_over_bar"] = round(p0[0] * dt / 2.0, 4)
        res["acf"]["bpm_if_lag_is_quarter"] = round(60.0 / (p0[0] * dt), 2)
        res["acf"]["bpm_if_lag_is_half_bar"] = round(60.0 / (p0[0] * dt / 2.0), 2)

    # 全曲漂移：逐 4s 窗各自求自相关峰（窗口内 lag 上限 1.5s）
    win = int(round(4.0 * sr / hop))
    hopw = int(round(1.0 * sr / hop))
    drifts = []
    for st in range(0, len(env) - win + 1, hopw):
        seg = env[st:st + win]
        if len(seg) < 10:
            continue
        seg = seg - seg.mean()
        ml = int(round(1.5 / dt))
        aa = acf(seg, ml)
        lo2 = int(round(0.15 / dt))
        j = lo2 + int(np.argmax(aa[lo2:]))
        drifts.append({"t_s": round(st * dt, 2), "lag_s": round(j * dt, 5),
                       "r": round(float(aa[j]), 4)})
    if drifts:
        lags = np.array([d["lag_s"] for d in drifts])
        res["drift_windows"] = drifts
        res["drift_lag_ms_spread"] = round(float((lags.max() - lags.min()) * 1000), 3)
        res["drift_lag_ms_std"] = round(float(lags.std() * 1000), 3)
        # 相对理想 1.0s（半小节）的最大绝对偏差
        res["drift_vs_ideal_1s_ms_max"] = round(float(np.abs(lags - 1.0).max() * 1000), 3)
        res["drift_r_min"] = round(min(d["r"] for d in drifts), 4)
        res["drift_r_max"] = round(max(d["r"] for d in drifts), 4)

    # onset 峰检出 + 网格偏差（对 0.125s 的 16 分网格）
    from_ = env
    th = np.mean(from_) + 2.2 * np.std(from_)
    pk, _ = _local_max(from_, int(round(0.06 / dt)))
    onsets = [int(p) * hop / sr for p in pk if from_[p] > th]
    res["onset_count"] = len(onsets)
    devs = []
    if onsets:
        step = 0.125
        for t in onsets:
            devs.append((t / step) - np.round(t / step))
        devs = np.array(devs)
        res["onset_grid_dev_ms_mean"] = round(float(np.abs(devs).mean() * 0.125 * 1000), 2)
        res["onset_grid_dev_ms_max"] = round(float(np.abs(devs).max() * 0.125 * 1000), 2)
        res["onset_grid_dev_ms_rms"] = round(float(np.sqrt((devs ** 2).mean()) * 0.125 * 1000), 2)
        res["onsets_s"] = [round(t, 4) for t in onsets]
    return res


def _local_max(x, minsep):
    pk, _ = [], []
    i = 1
    n = len(x)
    while i < n - 1:
        if x[i] > x[i - 1] and x[i] >= x[i + 1]:
            pk.append(i)
            i += minsep
        else:
            i += 1
    return pk, _


# --------------------------------------------------------------------------
# 3/4. 动态
# --------------------------------------------------------------------------
def dynamics(L, R, sr):
    n = L.shape[0]
    res = {}
    mid = (L + R) / 2.0
    res["peak_L_db"] = round(float(db(np.max(np.abs(L)))), 3)
    res["peak_R_db"] = round(float(db(np.max(np.abs(R)))), 3)
    res["peak_M_db"] = round(float(db(np.max(np.abs(mid)))), 3)
    res["peak_sample_L"] = int(np.argmax(np.abs(L)))
    res["peak_time_s"] = round(float(np.argmax(np.abs(L)) / sr), 4)
    res["rms_L_db"] = round(rms_db(L), 3)
    res["rms_R_db"] = round(rms_db(R), 3)
    res["rms_M_db"] = round(rms_db(mid), 3)
    res["crest_db"] = round(res["peak_M_db"] - res["rms_M_db"], 3)
    res["rms_of_diff_M_db"] = round(rms_db(np.diff(mid)), 3)

    # 逐秒 RMS（100ms hop 更细；这里同时给 1s 与 100ms）
    def win_rms(x, win_s, hop_s):
        w = int(win_s * sr); hp = int(hop_s * sr)
        if len(x) < w:
            return np.array([rms_db(x)])
        out = []
        for s in range(0, len(x) - w + 1, hp):
            out.append(rms_db(x[s:s + w]))
        return np.array(out)

    s1 = win_rms(mid, 1.0, 1.0)
    res["per1s_rms_db"] = [round(float(v), 2) for v in s1]
    res["per1s_spread_db"] = round(float(s1.max() - s1.min()), 3)
    res["per1s_p95_p10_db"] = round(float(np.percentile(s1, 95) - np.percentile(s1, 10)), 3)

    s100 = win_rms(mid, 0.1, 0.05)
    res["per100ms_spread_db"] = round(float(s100.max() - s100.min()), 3)
    res["per100ms_times_s"] = [round(i * 0.05 + 0.05, 3) for i in range(len(s100))]
    res["per100ms_rms_db"] = [round(float(v), 2) for v in s100]

    # 1s 窗上做 LRA（EBU R128/tech 3342 的 3s 近似）：这里给 1s 窗 RMS 的
    # 10–95 百分位（相对 integrated），以及对数正态等效 LRA
    rel = s1 - rms_db(mid)
    lra_range = float(np.percentile(rel, 95) - np.percentile(rel, 10))
    res["lra_approx_1s_p10_p95"] = round(lra_range, 3)
    res["lra_approx_1s_p10_p95_fullrange"] = round(float(rel.max() - rel.min()), 3)
    return res


def bar_table(L, R, sr, mag, freq, hop, bar_s=2.0, step_s=0.125):
    """逐小节 / 逐 2s 的电平 + 频带能量。32s / 2s = 16 小节。"""
    mid = (L + R) / 2.0
    nb = int(round(mid.shape[0] / (bar_s * sr)))
    rows = []
    for b in range(nb):
        s = int(b * bar_s * sr); e = int((b + 1) * bar_s * sr)
        seg = mid[s:e]
        row = {"bar": b, "t_s": round(b * bar_s, 3),
               "rms_db": round(rms_db(seg), 3),
               "peak_db": round(float(db(np.max(np.abs(seg)))), 3)}
        # 该小节的 STFT 帧
        f0 = int(round(s / hop)); f1 = int(round(e / hop))
        f1 = min(f1, mag.shape[0])
        for name, lo, hi in BANDS:
            row["b_" + name] = round(band_energy_db(mag[f0:f1], freq, lo, hi), 2)
        rows.append(row)
    return rows


def selfsim(L, R, sr, win_s=2.0, hop_s=0.25):
    """两种自相似口径：
    A) 与 docs/shots/p10-r3/analyze-bgm.py 同口径：逐 2s 小节的 8 段频带能量向量(dB) 的 Pearson
       相关矩阵，off-diag 均值 —— 用来跟前任声称的 0.951 直接对账。
    B) 自写：逐 0.25s 的 log-RMS 包络自相关矩阵 —— 对「电平走向」的段落差异更敏感。
    """
    nb = int(len(L) / (win_s * sr))
    edges = [20, 120, 350, 1000, 2500, 5000, 9000, 14000, 22050]
    feats = np.zeros((nb, len(edges) - 1))
    for bi in range(nb):
        a, b = int(bi * win_s * sr), int((bi + 1) * win_s * sr)
        segL = np.abs(np.fft.rfft(L[a:b] * np.hanning(b - a)))
        segR = np.abs(np.fft.rfft(R[a:b] * np.hanning(b - a)))
        P = segL ** 2 + segR ** 2
        fb = np.fft.rfftfreq(b - a, 1.0 / sr)
        for k2 in range(len(edges) - 1):
            feats[bi, k2] = P[(fb >= edges[k2]) & (fb < edges[k2 + 1])].sum()
    feats = 10 * np.log10(feats + 1e-12)

    def pear(a, b):
        a = a - a.mean(); b = b - b.mean()
        d = np.sqrt((a * a).sum() * (b * b).sum())
        return float((a * b).sum() / d) if d > 0 else 0.0

    C = np.array([[pear(feats[i], feats[j]) for j in range(nb)] for i in range(nb)])
    iu = np.triu_indices(nb, 1)
    off = C[iu]

    # B) 逐 2s 的 log-RMS 包络形状自相似（16 小节 × 8 个 0.25s 点）
    mid = (L + R) / 2.0
    w = int(win_s * sr); h = int(hop_s * sr)
    env = np.array([rms_db(mid[s:s + w]) for s in range(0, len(mid) - w + 1, h)])
    per = max(1, int(round(win_s / hop_s)))          # 每个 2s 窗 = 8 个包络点
    nseg = len(env) // per
    seg = env[:nseg * per].reshape(nseg, per)
    C2 = np.array([[pear(seg[i], seg[j]) for j in range(nseg)] for i in range(nseg)])
    iu2 = np.triu_indices(nseg, 1)
    off2 = C2[iu2]
    # B2) 每个小节的电平轮廓相对全曲平均轮廓的偏离（dB RMS）——「段落起伏」的直白度量
    dev = seg - seg.mean(axis=1, keepdims=True)
    dev_db = np.sqrt(np.mean(dev ** 2, axis=1))

    return {
        "A_barsim_2s_8band": {
            "n_bars": nb,
            "offdiag_mean": round(float(off.mean()), 4),
            "offdiag_p95": round(float(np.percentile(off, 95)), 4),
            "last_vs_first": round(float(C[-1, 0]), 4),
            "min_pair": round(float(off.min()), 4),
            "matrix": np.round(C, 3).tolist(),
            "feat_db": np.round(feats, 2).tolist(),
        },
        "B_envelope_2s_hop250ms": {
            "n_segments": nseg,
            "samples_per_segment": per,
            "offdiag_mean": round(float(off2.mean()), 4),
            "offdiag_p95": round(float(np.percentile(off2, 95)), 4),
            "last_vs_first": round(float(C2[0, -1]), 4),
            "adjacent_mean": round(float(np.mean([C2[i, i + 1] for i in range(nseg - 1)])), 4),
            "matrix": np.round(C2, 3).tolist(),
            "per_bar_deviation_from_mean_profile_db_rms": [round(float(v), 2) for v in dev_db],
            "per_bar_profile_db": np.round(seg, 2).tolist(),
        },
        "env": [round(float(v), 2) for v in env],
        "env_times_s": [round(i * hop_s + win_s / 2, 3) for i in range(len(env))],
    }


# --------------------------------------------------------------------------
# 5. 立体声
# --------------------------------------------------------------------------
def stereo(L, R, sr, freq_window=16384):
    res = {}
    zL = L - L.mean(); zR = R - R.mean()
    res["global_corr"] = round(float(np.dot(zL, zR) /
                                     max(np.sqrt(np.dot(zL, zL) * np.dot(zR, zR)), 1e-15)), 4)
    res["L_minus_R_rms_db"] = round(rms_db(L - R), 3)
    res["L_plus_R_rms_db"] = round(rms_db(L + R), 3)
    # 时域 Side/Mid 能量比（S=(L-R)/2, M=(L+R)/2）
    res["side_mid_time_db"] = round(rms_db((L - R) / 2.0) - rms_db((L + R) / 2.0), 3)

    # 逐 0.25s 窗的相关曲线
    w = int(0.25 * sr); h = w
    curve = []
    for s in range(0, len(L) - w + 1, h):
        a = L[s:s + w] - L[s:s + w].mean()
        b = R[s:s + w] - R[s:s + w].mean()
        c = np.dot(a, b) / max(np.sqrt(np.dot(a, a) * np.dot(b, b)), 1e-15)
        curve.append({"t_s": round(s / sr, 3), "corr": round(float(c), 4)})
    cs = np.array([c["corr"] for c in curve])
    res["corr_curve_250ms"] = curve
    res["corr_curve_stats"] = {
        "min": round(float(cs.min()), 4), "max": round(float(cs.max()), 4),
        "mean": round(float(cs.mean()), 4), "std": round(float(cs.std()), 4),
        "p10": round(float(np.percentile(cs, 10)), 4),
        "p90": round(float(np.percentile(cs, 90)), 4),
        "frac_windows_gt_0.9": round(float(np.mean(cs > 0.9)), 4),
        "frac_windows_lt_0.0": round(float(np.mean(cs < 0.0)), 4),
    }

    # 频带 S/M（复谱域：M=(L+R)/2, S=(L-R)/2）
    nfft = freq_window
    win = np.hanning(nfft)
    nf = 1 + (len(L) - nfft) // nfft
    idx = np.arange(nfft)[None, :] + nfft * np.arange(nf)[:, None]
    F = np.fft.rfft(L[idx] * win[None, :], axis=1)
    G = np.fft.rfft(R[idx] * win[None, :], axis=1)
    M = (F + G) / 2.0
    S = (F - G) / 2.0
    f = np.fft.rfftfreq(nfft, 1.0 / sr)
    sm = {}
    for name, lo, hi in BANDS:
        sel = (f >= lo) & (f < hi)
        if not np.any(sel):
            continue
        em = float(np.sum(np.abs(M[:, sel]) ** 2))
        es = float(np.sum(np.abs(S[:, sel]) ** 2))
        sm[name] = {
            "band": "%d-%d" % (lo, hi),
            "SM_complex_db": round(10 * np.log10(max(es, 1e-20) / max(em, 1e-20)), 2),
            "mid_db": round(10 * np.log10(max(em, 1e-20)), 2),
            "side_db": round(10 * np.log10(max(es, 1e-20)), 2),
        }
    res["SM_by_band"] = sm
    res["SM_nfft"] = nfft
    return res


# --------------------------------------------------------------------------
# 6. 高频
# --------------------------------------------------------------------------
def highfreq(L, R, sr):
    res = {}
    mid = (L + R) / 2.0
    nfft = 16384
    hop = 4096
    win = np.hanning(nfft)
    nf = 1 + (len(mid) - nfft) // hop
    idx = np.arange(nfft)[None, :] + hop * np.arange(nf)[:, None]
    X = np.fft.rfft(mid[idx] * win[None, :], axis=1)
    M = np.abs(X)
    f = np.fft.rfftfreq(nfft, 1.0 / sr)

    for name, lo, hi in BANDS:
        sel = (f >= lo) & (f < hi)
        res["band_%s_%d_%d_db" % (name, lo, hi)] = round(
            10 * np.log10(max(float(np.mean(np.sum(M[:, sel] ** 2, axis=1))), 1e-20)), 2)

    # 谱斜率：8-16k 与 16-22k 差
    res["air8_minus_air16_db"] = round(res["band_air8_8000_16000_db"] - res["band_air16_16000_22050_db"], 2)
    # 相对低频峰
    pk = float(np.max(np.abs(L)))
    for name in ("band_air8_8000_16000_db", "band_air16_16000_22050_db"):
        res[name + "_rel_peak_db"] = round(res[name] - 20 * np.log10(max(pk, 1e-12)), 2)
    res["peak_fs_db"] = round(20 * np.log10(max(pk, 1e-12)), 3)

    # 谱平坦度（噪声 vs 音调）：dB 域能量/几何均值
    for lo, hi, tag in ((2000, 8000, "2k_8k"), (8000, 16000, "8k_16k"), (16000, 21000, "16k_21k")):
        sel = (f >= lo) & (f < hi)
        p = np.mean(M[:, sel] ** 2, axis=0)
        p = np.maximum(p, 1e-20)
        res["flatness_" + tag] = round(float(np.exp(np.mean(np.log(p))) / np.mean(p)), 4)

    # 窄带峰：平均幅度谱上找局部峰，用抛物线插值定频，用 HWHM 拟合估带宽 -> Q
    avg = np.mean(M, axis=0)
    sel = (f >= 4000) & (f <= 20000)
    ff = f[sel]; aa = avg[sel]
    peaks = []
    for i in range(2, len(aa) - 2):
        if aa[i] > aa[i - 1] and aa[i] >= aa[i + 1]:
            a, b, c = np.log(aa[i - 1] + 1e-12), np.log(aa[i] + 1e-12), np.log(aa[i + 1] + 1e-12)
            d = 0.5 * (a - c) / (a - 2 * b + c) if (a - 2 * b + c) != 0 else 0.0
            d = float(np.clip(d, -0.5, 0.5))
            df = f[1] - f[0]
            fpk = ff[i] + d * df
            # 局部背景（左右各 40 bin 的中位数）与 prominence
            lo_bg = float(np.median(aa[max(0, i - 40):i]))
            hi_bg = float(np.median(aa[i + 1:min(len(aa), i + 41)]))
            bg = min(lo_bg, hi_bg)
            prom_db = 20 * np.log10(max(aa[i], 1e-12) / max(bg, 1e-12))
            # HWHM：向两侧下降 3dB 的距离，取平均
            half = aa[i] / np.sqrt(2.0)
            j = i
            while j > 0 and aa[j] > half:
                j -= 1
            left = ff[i] - ff[j]
            j = i
            while j < len(aa) - 1 and aa[j] > half:
                j += 1
            right = ff[j] - ff[i]
            bw = max((left + right), df)
            Q = fpk / bw if bw > 0 else 0.0
            peaks.append({"f_hz": round(fpk, 1), "Q": round(float(Q), 1),
                          "prominence_db": round(prom_db, 2),
                          "amp_db": round(20 * np.log10(max(aa[i], 1e-12)), 2)})
    peaks.sort(key=lambda p: -p["prominence_db"])
    res["narrowband_peaks_top_by_prominence"] = peaks[:12]
    steep = sorted(peaks, key=lambda p: -p["Q"])[:8]
    res["highest_Q_peaks"] = steep
    res["peak_count_gt_Q100"] = int(sum(1 for p in peaks if p["Q"] > 100))
    res["peak_count_gt_Q300"] = int(sum(1 for p in peaks if p["Q"] > 300))
    res["peak_count_prom_gt_6dB"] = int(sum(1 for p in peaks if p["prominence_db"] > 6))
    return res


# --------------------------------------------------------------------------
# main
# --------------------------------------------------------------------------
def analyze(path):
    x, sr, ch, bits = read_wav(path)
    if ch < 2:
        raise ValueError("need stereo, got %d ch" % ch)
    L = x[:, 0].astype(np.float64)
    R = x[:, 1].astype(np.float64)
    n = L.shape[0]
    out = {
        "file": os.path.basename(path),
        "path": path.replace("\\", "/"),
        "sample_rate": sr, "channels": ch, "bit_depth": bits,
        "frames": int(n), "duration_s": round(n / sr, 6),
    }
    mag, freq, hop = stft_mag(x[:, :2], sr, nfft=2048, hop=512)   # 11.6ms / 46.9Hz
    out["stft"] = {"nfft": 2048, "hop": hop, "frame_ms": round(hop / sr * 1000, 2)}

    out["clipping"] = clipping_and_clicks(L, R, sr)
    out["seam"] = loop_seam(L, R, sr)
    out["rhythm"] = rhythm(mag, hop, sr)
    out["dynamics"] = dynamics(L, R, sr)
    out["bars"] = bar_table(L, R, sr, mag, freq, hop)
    out["bands"] = {name: round(band_energy_db(mag, freq, lo, hi), 2) for name, lo, hi in BANDS}
    out["selfsim"] = selfsim(L, R, sr)
    out["stereo"] = stereo(L, R, sr)
    out["highfreq"] = highfreq(L, R, sr)
    # 谱重心
    m0 = np.mean(mag[:, :, 0], axis=0)
    fr = freq
    cen = float(np.sum(fr * m0) / max(np.sum(m0), 1e-20))
    out["spectral_centroid_hz"] = round(cen, 1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wav", action="append", default=None)
    ap.add_argument("--out", default=None)
    args = ap.parse_args()
    wavs = args.wav or [DEFAULT_WAV]
    results = []
    for w in wavs:
        if not os.path.isfile(w):
            raise FileNotFoundError(w)
        results.append(analyze(w))
    payload = {"tool": "critic-analyze.py", "numpy": np.__version__,
               "scipy": getattr(__import__("scipy"), "__version__", None),
               "results": results}
    txt = json.dumps(payload, ensure_ascii=False, indent=1)
    if args.out:
        os.makedirs(os.path.dirname(args.out), exist_ok=True)
        with open(args.out, "w", encoding="utf-8") as f:
            f.write(txt)
        print("wrote %s (%d bytes)" % (args.out, len(txt)))
    else:
        print(txt)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
