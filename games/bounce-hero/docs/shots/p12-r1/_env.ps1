# Environment snapshot for the mobile-perf baseline. READ-ONLY: it never kills anything.
#   pwsh -File _env.ps1 <outfile.json> [sampleSeconds]
param(
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$SampleSeconds = 3
)
$ErrorActionPreference = 'SilentlyContinue'

$os = Get-CimInstance Win32_OperatingSystem
$cpuInfo = Get-CimInstance Win32_Processor | Select-Object -First 1

function Get-ProcStat {
  param([int]$Ms)
  $t0 = Get-Date
  $a = @{}
  Get-Process | ForEach-Object { $a[$_.Id] = $_.CPU }
  Start-Sleep -Milliseconds $Ms
  $t1 = Get-Date
  $rows = @()
  Get-Process | ForEach-Object {
    $prev = $a[$_.Id]
    $delta = if ($null -ne $prev -and $null -ne $_.CPU) { [math]::Round($_.CPU - $prev, 3) } else { $null }
    $rows += [pscustomobject]@{
      id = $_.Id; name = $_.Name; cpuDeltaS = $delta
      cpuTotalS = $(if ($null -ne $_.CPU) { [math]::Round($_.CPU, 1) } else { $null })
      wsMB = [math]::Round($_.WS / 1MB, 1)
      path = $_.Path
    }
  }
  $elapsed = ($t1 - $t0).TotalSeconds
  $cores = $cpuInfo.NumberOfLogicalProcessors
  $busy = $rows | Where-Object { $null -ne $_.cpuDeltaS } | Measure-Object cpuDeltaS -Sum
  $busyPct = if ($elapsed -gt 0) { [math]::Round(100 * $busy.Sum / ($elapsed * $cores), 1) } else { $null }
  [pscustomobject]@{ elapsedS = [math]::Round($elapsed, 2); systemCpuBusyPct = $busyPct; procs = $rows }
}

$s = Get-ProcStat -Ms ($SampleSeconds * 1000)
$rows = $s.procs
$group = $rows | Group-Object name | ForEach-Object {
  [pscustomobject]@{
    name = $_.Name
    count = $_.Count
    cpuTotalS = [math]::Round((($_.Group | Where-Object { $null -ne $_.cpuTotalS } | Measure-Object cpuTotalS -Sum).Sum), 1)
    cpuDeltaS = [math]::Round((($_.Group | Where-Object { $null -ne $_.cpuDeltaS } | Measure-Object cpuDeltaS -Sum).Sum), 2)
    wsMB = [math]::Round((($_.Group | Measure-Object wsMB -Sum).Sum), 0)
  }
} | Sort-Object -Property count -Descending

$busyTop = $rows | Where-Object { $null -ne $_.cpuDeltaS -and $_.cpuDeltaS -gt 0.05 } |
  Sort-Object cpuDeltaS -Descending | Select-Object -First 15

$snap = [ordered]@{
  takenAt = (Get-Date).ToString('o')
  note = 'READ-ONLY snapshot. This machine is shared: the user Chrome + many node processes are always present.'
  machine = $env:COMPUTERNAME
  os = $os.Caption
  osBuild = $os.BuildNumber
  cpu = $cpuInfo.Name
  logicalCores = $cpuInfo.NumberOfLogicalProcessors
  cpuMaxClockMHz = $cpuInfo.MaxClockSpeed
  totalMemGB = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)
  freeMemGB = [math]::Round($os.FreePhysicalMemory / 1MB, 2)
  systemCpuBusyPctOverWindow = $s.systemCpuBusyPct
  sampleWindowS = $s.elapsedS
  totalProcessCount = $rows.Count
  processGroups = @($group)
  topCpuConsumers = @($busyTop)
  chrome = @($rows | Where-Object name -eq 'chrome' | Sort-Object id | Select-Object id, cpuTotalS, cpuDeltaS, wsMB)
  node = @($rows | Where-Object name -eq 'node' | Sort-Object id | Select-Object id, cpuTotalS, cpuDeltaS, wsMB)
}
$snap | ConvertTo-Json -Depth 6 | Set-Content -Path $Out -Encoding utf8
"env -> $Out  (procs=$($rows.Count)  sysCpuBusy=$($s.systemCpuBusyPct)%  chrome=$(($group | Where-Object name -eq 'chrome').count)  node=$(($group | Where-Object name -eq 'node').count)  freeMemGB=$($snap.freeMemGB))"
