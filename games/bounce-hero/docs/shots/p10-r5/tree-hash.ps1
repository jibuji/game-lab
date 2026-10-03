# P10-R5 源码树 hash：对本轮**写入面**里的**源码与证据**逐个取 SHA256，
# 再对这份清单本身取 SHA256 —— 报告结尾的 `SOURCE-TREE-SHA256` 就是它。
#
# 覆盖：
#   local/src/audio.js
#   docs/shots/p10-r5/**
# 刻意**不含** docs/logs/P10-r5.md —— 否则「把 hash 写进日志」这一步会改变日志自己的 hash，
# 形成自指。日志的 hash 在 tree-hash.txt 的清单里查不到，需要时单独 `Get-FileHash` 即可。
#
# 用法: pwsh -File docs\shots\p10-r5\tree-hash.ps1
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..\..")
$files = @()
$files += Join-Path $root "local\src\audio.js"
$files += Get-ChildItem -Path (Join-Path $root "docs\shots\p10-r5") -Recurse -File |
          Where-Object { $_.Name -ne "tree-hash.txt" -and $_.Name -ne "tree-hash.ps1" } |
          ForEach-Object { $_.FullName }
$files = $files | Sort-Object -Unique
$lines = foreach ($f in $files) {
  $rel = $f.Substring($root.Path.Length + 1).Replace("\", "/")
  "{0}  {1}" -f (Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLower(), $rel
}
$manifest = ($lines -join "`n") + "`n"
$bytes = [System.Text.Encoding]::UTF8.GetBytes($manifest)
$sha = [System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes)
$tree = -join ($sha | ForEach-Object { $_.ToString("x2") })
$out = @(
  "P10-R5 源码树 hash",
  "生成时间: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')",
  "仓库根:   $($root.Path)",
  "文件数:   $($files.Count)",
  "",
  "SOURCE-TREE-SHA256 = $tree",
  "",
  "--- 清单 ---",
  $manifest
) -join "`n"
Set-Content -LiteralPath (Join-Path $PSScriptRoot "tree-hash.txt") -Value $out -Encoding UTF8
Write-Output "SOURCE-TREE-SHA256 = $tree  ($($files.Count) files)"
Write-Output "wrote $(Join-Path $PSScriptRoot 'tree-hash.txt')"
