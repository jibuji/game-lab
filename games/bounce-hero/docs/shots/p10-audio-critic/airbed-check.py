#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
airBed 包络假设的定量验证（只读分析，不改任何源码）。

audio.js 的 airBed() 里：
    for (let b = 0; b < BARS; b++) {
      const v = Math.max(G.airBed * BAR_PLAN[b][8] * BGM_TRIM, 0.0002);
      if (b === 0) p.setValueAtTime(v, t);
      else p.linearRampToValueAtTime(v, t + b * 4 * STEP_T);   // <-- b*4*STEP_T
    }
    p.linearRampToValueAtTime(0.0001, t + dur);

STEPS_BAR = 16, STEP_T = 0.125 -> 一小节 = 2.0 s。
但包络步进用的是 b*4*STEP_T = b*0.5 s（小节长的 1/4），
于是 16 小节的曲线在 15*0.5 = 7.5 s 内跑完，随后从 v15 线性降到 0.0001，
这段「拖尾」横跨 7.5 s -> 32.0 s（24.5 s）。

本脚本：按该代码逐点复算增益包络，与实测 16-20.4 kHz 带通包络对比。
用法: python airbed-check.py <wav> <probe3.json>
"""
import json
import os
import sys
import traceback
import wave

import numpy as np

G_AIRBED = 0.0130
BGM_TRIM = 0.400
STEP_T = 0.125
BARS = 16
DUR = 32.0
FLOOR = 0.0002
END = 0.0001
AIRPLAN = [0.85, 0.88, 0.92, 0.96, 1.00, 1.00, 1.05, 1.55,
           1.80, 1.45, 1.05, 1.05, 1.05, 1.00, 1.00, 1.05]
# 修好后应该是的步进（16 步 = 2.0 s）
CORRECT = [b * 16 * STEP_T for b in range(BARS)]


def buggy_env():
    """返回 (时间点, 增益) 折线，完全按 audio.js 当前写法"""
    v = [max(G_AIRBED * AIRPLAN[b] * BGM_TRIM, FLOOR) for b in range(BARS)]
    ts = [0.0, 0.0] + [b * 4 * STEP_T for b in range(1, BARS)] + [DUR]
    gs = [END, v[0]] + v[1:] + [END]
    return np.array(ts), np.array(gs)


def correct_env():
    v = [max(G_AIRBED * AIRPLAN[b] * BGM_TRIM, FLOOR) for b in range(BARS)]
    ts = [0.0, 0.0] + CORRECT[1:] + [DUR]
    gs = [END, v[0]] + v[1:] + [END]
    return np.array(ts), np.array(gs)


def gain_at(ts, gs, t):
    return float(np.interp(t, ts, gs))


def main():
    wav, p3 = sys.argv[1], sys.argv[2]
    with wave.open(wav, "rb") as w:
        sr, n = w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    mid = x.reshape(-1, 2)[:, :2].mean(axis=1)
    with open(p3, encoding="utf-8") as f:
        env = np.array(json.load(f)["hf_env_16_20400"])
    times = (np.arange(len(env)) + 1) * 0.25          # 窗中心

    tb, gb = buggy_env()
    tc, gc = correct_env()
    pb = 20 * np.log10(np.maximum([gain_at(tb, gb, t) for t in times], 1e-12))
    pc = 20 * np.log10(np.maximum([gain_at(tc, gc, t) for t in times], 1e-12))

    P = print
    P("=== airBed 包络：代码复算 vs 实测 16-20.4kHz 包络 ===")
    P("  代码当前步进 b*4*STEP_T  -> 16 小节曲线在 %.1f s 跑完，随后 %.1f s 内降到 %.0e"
      % (15 * 4 * STEP_T, DUR - 15 * 4 * STEP_T, END))
    P("  若步进为 b*STEPS_BAR*STEP_T -> 曲线正好铺满 %.1f s" % DUR)
    P("")
    P("  t(s)   code_dB  measured_dB  resid   |  fixed_dB  resid_fixed")
    res_b, res_c = [], []
    for i in range(0, len(times), 4):
        r_b = env[i] - pb[i]
        r_c = env[i] - pc[i]
        res_b.append(r_b); res_c.append(r_c)
        P("  %5.2f %8.2f %11.2f %8.2f  |  %8.2f %10.2f"
          % (times[i], pb[i], env[i], r_b, pc[i], r_c))
    res_b = np.array(res_b); res_c = np.array(res_c)
    P("")
    P("  残差标准差：现状代码 %.2f dB ；改成 b*STEPS_BAR*STEP_T 后 %.2f dB （越小越贴合实测）"
      % (res_b.std(), res_c.std()))
    P("  残差均值  ：现状 %.2f dB ；修正后 %.2f dB" % (res_b.mean(), res_c.mean()))
    P("")
    P("  现状代码的增益衰减速率：%.3f dB/s（7.5 s -> 32 s 线性）"
      % ((20 * np.log10(gb[-1] / gb[-2])) / (DUR - 15 * 4 * STEP_T)))
    # 实测衰减速率（去掉 crash 影响的窗口：只看 19-30 s）
    sl = slice(int(19 / 0.25), int(30 / 0.25))
    y = env[sl]; x_ = times[sl]
    A = np.polyfit(x_, y, 1)
    P("  实测 16-20.4kHz 衰减速率（19-30 s，排除 crash）：%.3f dB/s" % A[0])
    P("  实测 16-20.4kHz 在 loop 末 2 s 相对 loop 首 2 s：%+.2f dB" % (env[-8:].mean() - env[:8].mean()))
    P("")
    P("  => 两者一致即证实：空气层是随时间线性掉下去的，不是设计上的编排曲线。")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
