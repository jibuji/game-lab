# P10-R3 出图：全曲频谱 / 波形 / breakdown 放大 / drop 放大 / 高频顶端放大
# 用法: pwsh -File docs/shots/p10-r3/make-figs.ps1
# 产物: docs/shots/p10-r3/P10-r3-{spec,wave,barzoom-bd,barzoom-drop,topzoom}.png
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$wav = Join-Path $here "bgmOnly.wav"

function ff($argsArr) { & ffmpeg -hide_banner -loglevel error -y @argsArr; if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed: $($argsArr -join ' ')" } }

# 全曲频谱（对数频率轴 → 看 12k 以上是否有内容；gain 拉高让顶端细节可见）
ff @("-i", $wav, "-lavfi", "showspectrumpic=s=1400x520:legend=1:scale=log:color=intensity:gain=5:stop=22050", (Join-Path $here "P10-r3-spec.png"))
# 波形（分声道 L绿/R蓝）
ff @("-i", $wav, "-lavfi", "showwavespic=s=1400x460:split_channels=1:colors=0x22cc88|0x4488ff", (Join-Path $here "P10-r3-wave.png"))
# breakdown 小节放大（14-20s = bar 8-9 区域，看鼓抽空 + pad 拉起 + riser）
ff @("-ss", "14", "-t", "4", "-i", $wav, "-lavfi", "showspectrumpic=s=1400x520:legend=1:scale=lin:color=intensity:gain=4:stop=22050", (Join-Path $here "P10-r3-barzoom-bd.png"))
# drop 小节放大（16-20s = bar 9 落版）
ff @("-ss", "17.6", "-t", "2.4", "-i", $wav, "-lavfi", "showspectrumpic=s=1400x520:legend=1:scale=lin:color=intensity:gain=4:stop=22050", (Join-Path $here "P10-r3-barzoom-drop.png"))
# 顶端放大：8-22k（线性刻度 + 强 gain，专看 12-20k 空气层）
ff @("-i", $wav, "-lavfi", "showspectrumpic=s=1400x420:legend=1:scale=lin:color=intensity:gain=9:stop=22050", (Join-Path $here "P10-r3-topzoom.png"))
Get-ChildItem $here -Filter "P10-r3-*.png" | ForEach-Object { "{0,-28} {1,8} bytes" -f $_.Name, $_.Length }
