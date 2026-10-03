# p24-snap.ps1 — freeze the game into its own vite dev server so a measurement cannot be restarted by
# another agent's save. Copies the tree (minus node_modules/.git/.shots) into .build-tmp/p24snap, links
# node_modules, and copies vite.config.js so the snapshot runs the real transforms (builtin/* aliases,
# the YAML plugin) on a port of its own.
param([switch]$NoCopy, [int]$Port = 5200)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$snap = Join-Path $root ".build-tmp\p24snap"
if (-not $NoCopy) {
  if (Test-Path $snap) { Remove-Item $snap -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $snap | Out-Null
  $a = @($root, $snap, "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/XD",
    "node_modules", ".git", ".shots", "dist", ".build-tmp", ".vite", "assets", "tools")
  & robocopy @a | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy failed with $LASTEXITCODE" }
}
$nm = Join-Path $snap "node_modules"
if (-not (Test-Path $nm)) { New-Item -ItemType Junction -Path $nm -Target (Join-Path $root "node_modules") | Out-Null }
$served = "http://localhost:$Port/"
"SNAPSHOT=$snap`nURL=$served"
