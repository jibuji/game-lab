# P10-R1 现状：32 个 SFX 响度/质感分析

分析时间：2026-09-30T09:47:27.899Z  |  源目录：C:/code/projects/empty/game-2/local/public/cdn/moodboard-toon-vibrant  |  解码：ffmpeg→f32le mono 22050Hz，Node 自算

| clip 名 | 时长 s | 峰值 dBFS | RMS dBFS | Crest dB | 谱质心 Hz | 起音 ms | 衰减 ms | KB |
|---|---|---|---|---|---|---|---|---|
| fire-whoosh | 1.38 | 0.5 | -10.6 | 11.1 | 1283 | 0 | 15 | 34 |
| ball-return-clack | 0.33 | 2.4 | -15.1 | 17.5 | 3471 | 0 | 0 | 9 |
| small-explosion-boom | 1.56 | -2.4 | -15.2 | 12.8 | 1226 | 0 | 16 | 38 |
| game-over-sting | 1.36 | -6.5 | -15.6 | 9.1 | 1366 | 0 | 3 | 22 |
| monster-squish-pop | 0.64 | -4.9 | -16 | 11 | 1935 | 0 | 9 | 16 |
| boss-monster-roar-short | 1.46 | -8.8 | -16.3 | 7.5 | 1393 | 0 | 2 | 35 |
| boss-monster-roar-arrival | 2.9 | -6.6 | -16.7 | 10.1 | 1506 | 0 | 1 | 69 |
| armor-pierce-zing | 1.43 | -0.4 | -17.1 | 16.7 | 4235 | 0 | 14 | 35 |
| ball-hit-block-thwack | 0.55 | 0.2 | -17.3 | 17.5 | 1382 | 0 | 2 | 14 |
| hero-hurt-oof | 1 | -3.6 | -17.8 | 14.2 | 2805 | 0 | 14 | 25 |
| poison-bubble | 0.78 | -0.7 | -17.9 | 17.2 | 1740 | 0 | 5 | 13 |
| car-crash-bump | 1.32 | 1.2 | -18 | 19.1 | 2358 | 0 | 4 | 32 |
| coin-collect-jingle | 1.15 | -2 | -18.1 | 16.1 | 4053 | 0 | 4 | 19 |
| card-shuffle | 1.08 | 1.5 | -18.4 | 19.9 | 4455 | 0 | 3 | 26 |
| rocket-launch-whoosh | 1.55 | -2.4 | -18.4 | 16.1 | 2498 | 0 | 5 | 38 |
| perfect-clear-cheer-fanfare | 3.43 | -7.9 | -18.7 | 10.8 | 2388 | 0 | 5 | 82 |
| rows-step-thud | 0.39 | 2.8 | -19 | 21.8 | 1096 | 0 | 5 | 11 |
| level-clear-victory-fanfare | 3.65 | -7.7 | -19.3 | 11.6 | 2773 | 0 | 2 | 87 |
| electric-zap | 2.8 | -3.9 | -19.7 | 15.8 | 5339 | 0 | 7 | 44 |
| combo-record-fanfare | 1.57 | -3.5 | -20 | 16.5 | 3526 | 0 | 2 | 38 |
| boss-defeated-explosion-fanfare | 2.09 | -8.1 | -20.7 | 12.6 | 3378 | 0 | 1 | 51 |
| magic-shield-up-shimmer | 1.83 | -5.1 | -21 | 15.9 | 2721 | 0 | 0 | 44 |
| firework-pop-crackle | 0.49 | -0.7 | -21.5 | 20.8 | 3751 | 0 | 4 | 13 |
| ball-launch-pop | 0.28 | -3.3 | -22.2 | 18.8 | 5507 | 0 | 1 | 8 |
| crit-hit-smack | 1 | -0.7 | -22.6 | 21.9 | 3435 | 0 | 5 | 25 |
| combo-streak-chime | 1.45 | -2.6 | -23.3 | 20.7 | 4543 | 0 | 0 | 35 |
| card-pick-powerup | 1.48 | -4.9 | -23.5 | 18.6 | 6034 | 0 | 1 | 36 |
| heal-sparkle-chime | 1.35 | -4 | -23.5 | 19.5 | 5752 | 0 | 2 | 33 |
| card-panel-whoosh | 1 | -7.3 | -23.7 | 16.4 | 5461 | 0 | 9 | 25 |
| revive-power-surge-whoosh | 2 | -8.2 | -25.2 | 17 | 4571 | 0 | 1 | 48 |
| mystery-box-powerup-sparkle | 1.28 | -8.1 | -25.4 | 17.4 | 6998 | 0 | 2 | 32 |
| rubber-ball-tick-off-wall | 0.34 | -9.5 | -27 | 17.5 | 1445 | 0 | 2 | 9 |
| ice-freeze-crackle | 1.11 | -7.1 | -27.7 | 20.6 | 7351 | 0 | 2 | 28 |
| soft-ui-click-tick | 0.19 | -13.1 | -36.8 | 23.7 | 3575 | 0 | 1 | 6 |

RMS 跨度：-36.8 ~ -10.6 dB（26.2 dB 级差）
