"""验证 20-120Hz 段 S/M 到底受不受 M/S 展宽控制：
把已渲染的 bgmOnly.wav 的 20-120Hz 段在时域做一次 w=0.45 的 M/S 收窄，
再看 S/M 掉多少。若掉 ~7dB 说明测量灵敏 → 引擎里的 W_LOW 没作用在该频段。
另：逐条关掉候选源在低频的贡献（用 0.1-3k 带通近似，定位 Side 的来源）。
"""
import sys, wave
import numpy as np
from scipy.signal import butter, sosfilt

def readwav(p):
    w = wave.open(p, "rb"); sr = w.getframerate(); nch = w.getnchannels(); n = w.getnframes()
    a = np.frombuffer(w.readframes(n), dtype="<i2").astype(np.float64) / 32768.0
    a = a.reshape(-1, nch)
    return sr, a[:, 0].copy(), a[:, 1].copy() if nch > 1 else a[:, 0].copy()

def band(x, sr, lo, hi, order=2):
    lo = max(lo, 10.0); hi = min(hi, sr / 2 * 0.98)
    if hi <= lo: return np.zeros_like(x)
    return sosfilt(butter(order, [lo, hi], btype="band", fs=sr, output="sos"), x)

sr, L, R = readwav("docs/shots/p10-r3/final-bgmOnly.wav")


def sm(a, b):
    M = (a + b) / 2
    S = (a - b) / 2
    return 10 * np.log10((np.mean(S ** 2) + 1e-30) / (np.mean(M ** 2) + 1e-30))


for lo, hi, name in [(20, 120, "20-120"), (60, 120, "60-120"), (300, 800, "300-800")]:
    Lb, Rb = band(L, sr, lo, hi), band(R, sr, lo, hi)
    base = sm(Lb, Rb)
    for w in (0.45, 0.25, 0.0):
        M, S = (Lb + Rb) / 2, (Lb - Rb) / 2
        oL, oR = M + w * S, M - w * S
        print("%-8s 原始 S/M %7.2f dB  →  w=%.2f 收窄后 %7.2f dB  (%+.2f dB)"
              % (name, base, w, sm(oL, oR), sm(oL, oR) - base))
    print()

# 候选源的低频贡献占比：按 STFT 逐段看 20-120Hz 能量在时间上的分布
sos = butter(2, [20, 120], btype="band", fs=sr, output="sos")
Lb, Rb = sosfilt(sos, L), sosfilt(sos, R)
E = Lb ** 2 + Rb ** 2
M, S = (Lb + Rb) / 2, (Lb - Rb) / 2
eM, eS = M ** 2, S ** 2
print("20-120Hz: Mid 能量 %.3e / Side 能量 %.3e  → S/M %.2f dB" % (eM.mean(), eS.mean(), sm(Lb, Rb)))
# 逐秒 Side/Mid，看 Side 集中在哪些小节
for b in range(16):
    a, c = int(b * 2 * sr), int((b + 1) * 2 * sr)
    print("  bar %2d  Mid %6.1f dB   Side %6.1f dB   S/M %6.1f dB"
          % (b, 10 * np.log10(eM[a:c].mean() + 1e-30), 10 * np.log10(eS[a:c].mean() + 1e-30),
             10 * np.log10((eS[a:c].mean() + 1e-30) / (eM[a:c].mean() + 1e-30))))
