# P9-r8 sweep. One background serial run: four passes, because the brief asks for three viewports plus the
# --scrim-off regression, and running them concurrently on one CDP port is how two runs end up photographing
# each other's tab (R4's "wrong tab" trap). Every exit code is recorded, not just the last one.
$ErrorActionPreference = "Continue"
$cap = "docs/shots/p9-r8/_vp-capture.mjs"
$out = "docs/shots/p9-r8/sweep-exit-codes.txt"
"" | Set-Content $out

function Run($label, $argv) {
  Write-Output "=== $label ==="
  $t0 = Get-Date
  & node $cap @argv 2>&1 | Tee-Object -Variable lines | Out-Null
  $code = $LASTEXITCODE
  $mins = [math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
  "$label exit=$code (${mins}m)" | Add-Content $out
  $lines | Where-Object { $_ -match "^\[vp\] (GATE|LANE|LEAK|done|fatal|ERROR)" } | ForEach-Object { Write-Output ("    " + $_) }
  Write-Output "    -> $label exit=$code after ${mins}m"
  return $code
}

$c1 = Run "after-2208"  @("--w","2208","--h","968","--tag","after-2208","--phase","after","--scenes","start,aim,boss,lv3,lv8,lv15")
$c2 = Run "after-2241"  @("--w","2241","--h","1115","--tag","after-2241","--phase","after","--scenes","start,aim,boss")
$c3 = Run "after-phone" @("--w","390","--h","844","--tag","after-phone","--phase","after","--scenes","start,aim,boss")
$c4 = Run "scrimoff-2208"  @("--w","2208","--h","968","--tag","scrimoff-2208","--phase","after","--scenes","start,aim,boss,lv3,lv8,lv15","--scrim-off")
$c5 = Run "scrimoff-2241"  @("--w","2241","--h","1115","--tag","scrimoff-2241","--phase","after","--scenes","start,aim,boss","--scrim-off")
$c6 = Run "scrimoff-phone" @("--w","390","--h","844","--tag","scrimoff-phone","--phase","after","--scenes","start,aim,boss","--scrim-off")

Write-Output ""
Write-Output "=== summary ==="
Get-Content $out
Write-Output ("acceptance (the three after- runs) failing: " + (($c1 + $c2 + $c3) -gt 0))
# --scrim-off is EXPECTED to fail some R6/R7 lines: that run exists to measure what the backdrop is
# carrying, so its exit code is a measurement, not a verdict, and it is reported as such in the log.
Write-Output ("--scrim-off regression runs: recorded, not judged (see docs/logs/P9-r8.md)")
