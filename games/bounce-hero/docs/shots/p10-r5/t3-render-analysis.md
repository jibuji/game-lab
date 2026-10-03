# P10-R5 离线渲染取证（OfflineAudioContext，真实 audio.js 混音路径，tag=t3）

渲染时间：2026-10-01T04:33:59.174Z  |  44.1kHz 立体声 16-bit WAV

- `local/src/audio.js` SHA256 = `5786e600c2ee95cbec255f9fdb80ae8b28bf5017c2d7e36115027e4901b9edaf`
- 场景：["loop"]（repeat=1）

| 场景 | 时长 s | 峰值 dBFS | L 峰值 | R 峰值 | RMS dBFS | Crest dB | L/R corr | L-R 差能量 dB | 削波样本 |
|---|---|---|---|---|---|---|---|---|---|
| bgmOnly | 32 | -1.46 | -1.46 | -1.65 | -19.85 | 18.38 | 0.3594 | -18.8 | 0 |

## loop 接缝证据（fold 后 wav）

- 接缝处样本跳变 max(L,R) |x[0]-x[N-1]| = **0.0013**，全文件平均相邻样本差 0.0111，比值 **0.12×**
- 首 1s × 尾 1s 波形相关：L **-0.007** / R **-0.078**
- L/R 峰值 -1.46 / -1.65 dBFS、L/R corr **0.3594**
- 渲染耗时 420951ms，fold 52ms
