#!/usr/bin/env bash
# session-cleanup.sh — close what this fan-out session started, and nothing else.
#
# Six sub-agents were launched with --approve-all across nine git worktrees, each
# told to run `npm run dev`. That left behind a spread of vite servers, headless
# Chrome instances with their own debugging ports, and the acpx drivers
# themselves. Individually they look harmless; together they are a dozen Node
# processes and four browsers holding ports.
#
# The hard part is not killing them, it is killing ONLY them. This machine also
# runs tower-defense2, zombie-attack and bounce-hero dev servers from other
# sessions. Those are not ours and this script will not touch them, which is why
# every PID here is asserted against its command line before it dies: a PID
# recorded earlier in a session can be recycled by the OS by the time a script
# runs, and `taskkill /PID` does not care what the process is now.
set -u

killed=0
kept=0

kill_checked () {
  local pid="$1" pattern="$2" label="$3"
  [ -z "$pid" ] && return
  # Is it still the thing we think it is?
  local cl
  cl=$(powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter \"ProcessId=$pid\").CommandLine" 2>/dev/null | tr -d '\r')
  if [ -z "$cl" ]; then
    return
  fi
  case "$cl" in
    *"$pattern"*) ;;
    *) echo "  SKIP $label pid=$pid -- pid was recycled, now: $(echo "$cl" | head -c 60)"; kept=$((kept+1)); return ;;
  esac
  taskkill //PID "$pid" //T //F >/dev/null 2>&1 && { echo "  killed $label pid=$pid"; killed=$((killed+1)); } \
    || { echo "  could not kill $label pid=$pid"; kept=$((kept+1)); }
}

echo "  acpx drivers (the fan-out itself)"
for pid in $(powershell -NoProfile -Command "(Get-CimInstance Win32_Process | Where-Object {\$_.CommandLine -like '*acpx*dist/cli.js*'} | Select-Object -ExpandProperty ProcessId)" 2>/dev/null); do
  kill_checked "$pid" "acpx" "acpx"
done
for pid in $(powershell -NoProfile -Command "(Get-CimInstance Win32_Process | Where-Object {\$_.CommandLine -like '/c/nvm4w/nodejs/acpx*'} | Select-Object -ExpandProperty ProcessId)" 2>/dev/null); do
  kill_checked "$pid" "acpx" "acpx-sh"
done

echo "  vite servers started by the tracks and by this session"
# One per worktree, each bound to the port its brief assigned, plus the one this
# session started in the main tree (it landed on 5176 because 5173-5175 were
# already taken by other work).
kill_checked 14280 "vite" "vite spirehold :5176"
kill_checked 58980 "vite" "vite wt/ground :5212"
kill_checked 57304 "vite" "vite wt/units  :5215"
kill_checked 62108 "vite" "vite :5214 (chrome track)"
kill_checked 67768 "vite" "vite wt/post   :5218"
kill_checked 1640  "vite" "vite wt/shell  :5217"
kill_checked 78800 "vite" "vite :5213 (cards track)"

echo "  headless Chrome spawned by the capture harness"
for pid in $(powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { \$_.CommandLine -like '*headless*' -and (\$_.CommandLine -like '*code/wt*' -or \$_.CommandLine -like '*td-capture-profile*' -or \$_.CommandLine -like '*td-esc-probe*' -or \$_.CommandLine -like '*p9r6-chrome*' -or \$_.CommandLine -like '*.sheet-profile*') } | Select-Object -ExpandProperty ProcessId" 2>/dev/null); do
  kill_checked "$pid" "chrome" "chrome-headless"
done

echo
echo "  ports still held by vite:"
netstat -ano 2>/dev/null | grep LISTENING | grep -E ":(517[0-9]|518[0-9]|52[1-9][0-9]) " | head -10 || echo "    none"
echo
echo "  $killed killed, $kept left alone"
echo
echo "  NOT ours, deliberately untouched:"
echo "    tower-defense2 / treehouse dev servers (07:37-10:55)"
echo "    zombie-attack :5180 and bounce-hero :5174/:5188 (other sessions)"
echo "    spirehold :5173 (pid 38368, started 13:08 — predates this session)"
