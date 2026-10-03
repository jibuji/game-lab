# P9-r7 evidence sweep. Four runs, sequential, on one self-owned Chrome (CDP 9452).
#   1. noadapt-2208   the CONTROLLED "before" of target 1: same build, same frame, same probe, the only
#                     variable being that --ring is pinned to the light candidate. This is what a revert
#                     of ui.js would NOT give you (the world moves between two runs), so it is the pair
#                     the footer numbers are quoted from.
#   2. after-2208     six scenes, three different levels in the backdrop.
#   3. after-2241     three scenes.
#   4. after-phone    three scenes.
# Each run exits non-zero on a gate failure; this script keeps going and reports every code at the end,
# so one bad scene does not hide the other three runs.
$ErrorActionPreference = "Continue"
$cap = "docs/shots/p9-r7/_vp-capture.mjs"
$runs = @(
  @{ tag = "noadapt-2208"; w = 2208; h = 968;  extra = "--adapt-off" },
  @{ tag = "after-2208";  w = 2208; h = 968;  extra = "--detail" },
  @{ tag = "after-2241";  w = 2241; h = 1115; extra = "--detail" },
  @{ tag = "after-phone"; w = 390;  h = 844;  extra = "--detail" }
)
$scenes = @{ 2208 = "start,aim,boss,lv3,lv8,lv15"; 2241 = "start,aim,boss"; 390 = "start,aim,boss" }
$codes = @()
foreach ($r in $runs) {
  Write-Host "=== $($r.tag) ==="
  & node $cap --w $r.w --h $r.h --tag $r.tag --phase after --scenes $scenes[$r.w] $r.extra 2>&1 | ForEach-Object { Write-Host $_ }
  $codes += "$($r.tag)=$LASTEXITCODE"
  Write-Host "--- $($r.tag) exit=$LASTEXITCODE ---"
}
Write-Host ("EXIT CODES: " + ($codes -join "  "))
