# P10-R5 离线渲染取证（OfflineAudioContext，真实 audio.js 混音路径，tag=mb）

渲染时间：2026-10-01T04:55:03.966Z  |  44.1kHz 立体声 16-bit WAV

- `local/src/audio.js` SHA256 = `339c7470dc5df5d28cd215d33cacb874835dd9135f484806b8e97d2b7ea6cb2d`
- 场景：["mixedBurst"]（repeat=4）

| 场景 | 时长 s | 峰值 dBFS | L 峰值 | R 峰值 | RMS dBFS | Crest dB | L/R corr | L-R 差能量 dB | 削波样本 |
|---|---|---|---|---|---|---|---|---|---|
| mixedBurst-r1 | 6 | -0.36 | -0.36 | -0.89 | -13.48 | 13.12 | 0.7534 | -16.6 | 0 |
| mixedBurst-r2 | 6 | -0.35 | -0.35 | -0.89 | -13.44 | 13.09 | 0.7541 | -16.5 | 0 |
| mixedBurst-r3 | 6 | -0.34 | -0.34 | -0.89 | -13.46 | 13.12 | 0.7516 | -16.5 | 0 |
| mixedBurst-r4 | 6 | -0.35 | -0.35 | -0.88 | -13.47 | 13.11 | 0.7535 | -16.5 | 0 |
