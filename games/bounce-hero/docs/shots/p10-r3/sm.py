"""量任意 wav 的低频 S/M（快测用）。用法: python docs/shots/p10-r3/sm.py <wav> [lo] [hi]"""
import sys, wave
import numpy as np
from scipy.signal import butter, sosfilt

p = sys.argv[1]
lo = float(sys.argv[2]) if len(sys.argv) > 2 else 20
hi = float(sys.argv[3]) if len(sys.argv) > 3 else 120
w = wave.open(p, "rb"); sr = w.getframerate(); nch = w.getnchannels(); n = w.getnframes()
a = np.frombuffer(w.readframes(n), dtype="<i2").astype(np.float64) / 32768.0
a = a.reshape(-1, nch)
L = a[:, 0]
R = a[:, 1] if nch > 1 else a[:, 0]
sos = butter(2, [lo, hi], btype="band", fs=sr, output="sos")
Lb, Rb = sosfilt(sos, L), sosfilt(sos, R)
M, S = (Lb + Rb) / 2, (Lb - Rb) / 2
eM, eS = np.mean(M ** 2), np.mean(S ** 2)
print("%s  band %g-%gHz  rms %.2f dB  S/M %.2f dB  corr %.4f"
      % (p.split("/")[-1], lo, hi, 10 * np.log10(eM + 1e-30), 10 * np.log10((eS + 1e-30) / (eM + 1e-30)),
         np.corrcoef(L, R)[0, 1]))
