# p24-refresh.ps1 — refresh the frozen snapshot and RESTART its vite. Vite's dev transform cache survives a
# file being overwritten underneath it on Windows (chokidar does not always see a robocopy write), so a run
# after a plain copy can silently measure the PREVIOUS build. A restart is the only thing that makes the
# snapshot trustworthy, and the run's own config stamp is the check that it worked.
param([switch]$NoCopy, [int]$Port = 5200)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$snap = Join-Path $root ".build-tmp\p24snap"
if (-not $NoCopy) {
  $a = @($root, $snap, "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/XD",
    "node_modules", ".git", ".shots", "dist", ".build-tmp", ".vite", "assets", "tools")
  & robocopy @a | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy failed with $LASTEXITCODE" }
}
$nm = Join-Path $snap "node_modules"
if (-not (Test-Path $nm)) { New-Item -ItemType Junction -Path $nm -Target (Join-Path $root "node_modules") | Out-Null }
Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 800
Start-Process -FilePath node -ArgumentList "node_modules/vite/bin/vite.js", "--port", "$Port", "--strictPort" -WorkingDirectory $snap -WindowStyle Hidden
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 500
  try { if ((Invoke-WebRequest -Uri "http://localhost:$Port/" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { break } } catch {}
}
$y = (Invoke-WebRequest -Uri "http://localhost:$Port/scripts/lib/data/bots.yml" -UseBasicParsing -TimeoutSec 10).Content
$v = if ($y -match 'aheadSlow:\s*([0-9.]+)') { $Matches[1] } else { "?" }
"snapshot vite on :$Port   served aheadSlow=$v"
