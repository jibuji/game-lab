# P10-R5 离线渲染取证（OfflineAudioContext，真实 audio.js 混音路径，tag=base）

渲染时间：2026-10-01T04:14:11.355Z  |  44.1kHz 立体声 16-bit WAV

- `local/src/audio.js` SHA256 = `f75225ce68386b09539686e4990b7a8b3f88f56a62392a159e572ae6a62ae23b`
- 场景：["loop"]（repeat=1）

| 场景 | 时长 s | 峰值 dBFS | L 峰值 | R 峰值 | RMS dBFS | Crest dB | L/R corr | L-R 差能量 dB | 削波样本 |
|---|---|---|---|---|---|---|---|---|---|
| bgmOnly | 32 | -1.45 | -1.45 | -1.67 | -19.84 | 18.39 | 0.3585 | -18.8 | 0 |

## loop 接缝证据（fold 后 wav）

- 接缝处样本跳变 max(L,R) |x[0]-x[N-1]| = **0.0012**，全文件平均相邻样本差 0.0111，比值 **0.11×**
- 首 1s × 尾 1s 波形相关：L **-0.007** / R **-0.079**
- L/R 峰值 -1.45 / -1.67 dBFS、L/R corr **0.3585**
- 渲染耗时 558851ms，fold 26ms
