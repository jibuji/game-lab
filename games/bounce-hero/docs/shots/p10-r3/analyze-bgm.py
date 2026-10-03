# P10-R3 BGM 客观分析（与 P10-R2 盲评同口径）
# 用法: python docs/shots/p10-r3/analyze-bgm.py <wav> [outMd]
# 指标: L/R corr / S-M 逐频段 / 频段 RMS / 逐秒跨度 / onset 自相关(BPM) / loop 接缝 /
#       2s 小节自相似 / 频谱重心 / 8 段频带时间线
# LUFS/LRA/true peak 由 ffmpeg ebur128 出（见 report.md），本脚本不重复实现 K 计权。
import sys, json, wave
import numpy as np
from scipy.signal import butter, sosfilt, get_window

def readwav(p):
    w = wave.open(p, "rb")
    sr = w.getframerate(); nch = w.getnchannels(); sw = w.getsampwidth(); n = w.getnframes()
    raw = w.readframes(n); w.close()
    assert sw == 2, "expect pcm_s16le"
    a = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    a = a.reshape(-1, nch)
    return sr, a[:, 0].copy(), a[:, 1].copy() if nch > 1 else a[:, 0].copy()

def band(x, sr, lo, hi, order=2):
    """2 阶 Butterworth 带通（= ffmpeg highpass+lowpass biquad 的同款 12dB/oct）"""
    lo = max(lo, 10.0); hi = min(hi, sr / 2 * 0.98)
    if hi <= lo: return np.zeros_like(x)
    sos = butter(order, [lo, hi], btype="band", fs=sr, output="sos")
    return sosfilt(sos, x)

def rms_db(x):
    r = np.sqrt(np.mean(x.astype(np.float64) ** 2) + 1e-30)
    return 20 * np.log10(r)

def pearson(a, b):
    a = a - a.mean(); b = b - b.mean()
    d = np.sqrt((a * a).sum() * (b * b).sum())
    return float((a * b).sum() / d) if d > 0 else 0.0

def stft(x, nfft, hop):
    win = get_window("hann", nfft, fftbins=True)
    n = 1 + max(0, (len(x) - nfft) // hop)
    idx = np.arange(nfft)[None, :] + hop * np.arange(n)[:, None]
    fr = x[idx] * win[None, :]
    return np.fft.rfft(fr, axis=1), fr

def sm_db(L, R, sr, lo, hi, nfft=8192, hop=1024, mag=False):
    """M=(L+R)/2, S=(L-R)/2 的频段能量比（dB）；S/M -> -inf 即双单声道
    mag=True: 在幅度谱域做同样的加减（更严：只看两声道「响度差」不看相位）"""
    f = np.fft.rfftfreq(nfft, 1 / sr)
    m = (f >= lo) & (f < hi)
    if not m.any(): return float("nan")
    XL, _ = stft(L, nfft, hop); XR, _ = stft(R, nfft, hop)
    A = np.abs(XL) if mag else XL
    B = np.abs(XR) if mag else XR
    M = (A + B) / 2; S = (A - B) / 2
    eM = float((np.abs(M[:, m]) ** 2).sum()); eS = float((np.abs(S[:, m]) ** 2).sum())
    return 10 * np.log10((eS + 1e-30) / (eM + 1e-30))

def main():
    path = sys.argv[1]
    outmd = sys.argv[2] if len(sys.argv) > 2 else None
    sr, L, R = readwav(path)
    n = len(L)
    dur = n / sr
    res = {"file": path.replace("\\", "/"), "durS": round(dur, 3), "sr": sr}

    # ---- 基本 ----
    pk = max(np.abs(L).max(), np.abs(R).max())
    res["peakDb"] = round(20 * np.log10(pk + 1e-30), 2)
    res["rmsDb"] = round(rms_db(np.concatenate([L, R])), 2)
    res["crestDb"] = round(20 * np.log10(pk) - res["rmsDb"], 2)
    res["lrCorr"] = round(pearson(L, R), 4)
    d = L - R
    res["lrDiffDb"] = round(20 * np.log10(np.sqrt(np.mean(d ** 2)) + 1e-30), 2)
    res["maxDiffL"] = int(np.abs(d).max() * 32768)

    # ---- 频段 RMS（ffmpeg 同款 2 阶带通） ----
    bands = [(20, 120), (60, 250), (250, 1000), (1000, 4000), (4000, 8000), (8000, 16000), (16000, 22000)]
    res["bandRms"] = {f"{lo}-{hi}": round(rms_db(np.concatenate([band(L, sr, lo, hi), band(R, sr, lo, hi)])), 2)
                      for lo, hi in bands}

    # ---- S/M 逐频段（复谱域 + 幅度谱域） ----
    SMB = [(20, 120), (300, 800), (1000, 4000), (14000, 20000)]
    res["smDb"] = {f"{lo}-{hi}": round(sm_db(L, R, sr, lo, hi), 2) for lo, hi in SMB}
    res["smMagDb"] = {f"{lo}-{hi}": round(sm_db(L, R, sr, lo, hi, mag=True), 2) for lo, hi in SMB}

    # ---- 逐秒 RMS 跨度 ----
    sec = np.array([rms_db(L[i * sr:(i + 1) * sr]) for i in range(int(dur))])
    res["perSecSpanDb"] = round(float(sec.max() - sec.min()), 2)
    res["perSecDb"] = [round(float(v), 1) for v in sec]

    # ---- onset + 自相关（连续谱通量包络） ----
    NFFT, HOP = 2048, 256
    XL, _ = stft(L, NFFT, HOP); XR, _ = stft(R, NFFT, HOP)
    X = (np.abs(XL) + np.abs(XR)) / 2
    flux = np.maximum(0, np.diff(X, axis=0)).sum(axis=1)
    k = 16
    base = np.array([np.median(flux[max(0, i - k):i + k + 1]) for i in range(len(flux))])
    env = flux - base
    env[env < 0] = 0
    env -= env.mean()
    fps = sr / HOP
    ac = np.correlate(env, env, "full")[len(env) - 1:]
    ac /= (ac[0] + 1e-30)
    lo_l, hi_l = int(0.45 * fps), int(1.3 * fps)     # 只在「拍/半拍」区间找峰，避免锁到 8 分
    seg = ac[lo_l:hi_l]
    best = lo_l + int(np.argmax(seg))
    res["onsetAcfPeakR"] = round(float(ac[best]), 4)
    res["onsetAcfPeakLagMs"] = round(best / fps * 1000, 1)
    res["bpm"] = round(60 / (best / fps), 2)
    res["acfR_at_beat_1000ms"] = round(float(ac[int(1.0 * fps)]), 4)
    res["acfR_at_half_500ms"] = round(float(ac[int(0.5 * fps)]), 4)
    res["acfR_at_quarter_250ms"] = round(float(ac[int(0.25 * fps)]), 4)
    # 峰检出 onset（网格对齐用）
    thr = np.percentile(flux, 92)
    pk_i = [i for i in range(1, len(flux) - 1)
            if flux[i] > thr and flux[i] >= flux[i - 1] and flux[i] > flux[i + 1]]
    ot = np.array(pk_i) / fps
    res["onsetCount"] = len(ot)
    res["firstOnsetS"] = round(float(ot[0]), 2) if len(ot) else None
    grid = 0.125
    res["onsetOffGridMs"] = round(float(np.abs(((ot / grid + 0.5) % 1) - 0.5).mean() * grid * 1000), 2) if len(ot) else None

    # ---- 频谱重心（功率加权） ----
    f = np.fft.rfftfreq(NFFT, 1 / sr)
    P = (np.abs(XL) ** 2 + np.abs(XR) ** 2).mean(axis=0)
    res["centroidHz"] = int(round(float((f * P).sum() / P.sum())))

    # ---- loop 接缝 ----
    seam = max(abs(L[0] - L[-1]), abs(R[0] - R[-1]))
    dd = np.mean(np.abs(np.diff(L))) + np.mean(np.abs(np.diff(R)))
    res["seamJump"] = float(f"{seam:.3e}")
    res["meanSampleDelta"] = float(f"{dd / 2:.3e}")
    res["seamVsMean"] = round(float(seam / (dd / 2)), 2)
    res["corrFirstLast1s"] = round(pearson(L[:sr], L[-sr:]), 3)

    # ---- 2s 小节 × 8 频带 能量向量自相似 ----
    NB = 8
    edges = [20, 120, 350, 1000, 2500, 5000, 9000, 14000, 22000]
    bar = 2.0
    nb = int(dur / bar)
    feats = np.zeros((nb, NB))
    for bi in range(nb):
        a, b = int(bi * bar * sr), int((bi + 1) * bar * sr)
        segL = np.abs(np.fft.rfft(L[a:b] * get_window("hann", b - a, fftbins=True)))
        segR = np.abs(np.fft.rfft(R[a:b] * get_window("hann", b - a, fftbins=True)))
        P = segL ** 2 + segR ** 2
        fb = np.fft.rfftfreq(b - a, 1 / sr)
        for k2 in range(NB):
            feats[bi, k2] = P[(fb >= edges[k2]) & (fb < edges[k2 + 1])].sum()
    feats = 10 * np.log10(feats + 1e-12)
    cs = [[pearson(feats[i], feats[j]) for j in range(nb)] for i in range(nb)]
    off = [cs[i][j] for i in range(nb) for j in range(nb) if i != j]
    res["barSelfSimOff"] = round(float(np.mean(off)), 3)
    res["barSelfSimLastFirst"] = round(cs[-1][0], 3)

    # ---- 8 段频带 1s 窗能量时间线（在线率用） ----
    NFFT2, HOP2 = 4096, 1024
    XL2, _ = stft(L, NFFT2, HOP2); XR2, _ = stft(R, NFFT2, HOP2)
    f2 = np.fft.rfftfreq(NFFT2, 1 / sr)
    tl = np.zeros((NB, 32))
    for k2 in range(NB):
        m = (f2 >= edges[k2]) & (f2 < edges[k2 + 1])
        e = (np.abs(XL2[:, m]) ** 2 + np.abs(XR2[:, m]) ** 2).sum(axis=1)
        for s in range(32):
            a = int(s * sr / HOP2); b2 = int((s + 1) * sr / HOP2)
            tl[k2, s] = 10 * np.log10(e[a:b2].mean() + 1e-30)
    res["bandTimelineDb"] = {f"{edges[k2]}-{edges[k2+1]}": [round(float(v), 1) for v in tl[k2]] for k2 in range(NB)}
    res["bandOnlinePct"] = {f"{edges[k2]}-{edges[k2+1]}": round(float((tl[k2] > tl[k2].max() - 30).mean() * 100)) for k2 in range(NB)}

    print(json.dumps(res, ensure_ascii=False, indent=1))
    if outmd:
        with open(outmd, "w", encoding="utf-8") as f:
            f.write(json.dumps(res, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    main()
