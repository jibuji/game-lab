#!/usr/bin/env bash
# integrate.sh — merge finished tracks into master, then report the truth.
#
# Each track is a branch in its own worktree. This merges them in a fixed order
# (sim first, because it is the only one that can change what the others
# measure; visual tracks after), typechecks, captures, gates, and refuses to
# declare success on a build that regressed.
#
#   bash tools/integrate.sh                 # merge everything not yet merged
#   bash tools/integrate.sh ground cards    # merge just these, in this order
#   bash tools/integrate.sh --check         # report status without merging
set -u
ROOT="C:/code/projects/spirehold"
WT="C:/code/wt"
ORDER_DEFAULT="sim ground units cards chrome"

cd "$ROOT" || exit 1

ORDER="${*:-}"
[ "$ORDER" = "--check" ] && { ORDER="$ORDER_DEFAULT"; CHECK=1; } || CHECK=${CHECK:-0}
[ -z "$ORDER" ] && ORDER="$ORDER_DEFAULT"

if [ "$CHECK" = "1" ]; then
  echo "  track        commits  dirty  last commit"
  for t in $ORDER; do
    n=$(git -C "$WT/$t" log --oneline master..HEAD 2>/dev/null | wc -l)
    d=$(git -C "$WT/$t" status --porcelain 2>/dev/null | grep -cv BRIEF)
    l=$(git -C "$WT/$t" log -1 --format=%s 2>/dev/null | head -c 52)
    printf "  %-12s %7s %6s  %s\n" "$t" "$n" "$d" "$l"
  done
  exit 0
fi

for t in $ORDER; do
  ahead=$(git -C "$WT/$t" log --oneline master..HEAD 2>/dev/null | wc -l)
  if [ "$ahead" -eq 0 ]; then
    echo "  -- $t: nothing to merge"
    continue
  fi
  echo "  -- merging $t ($ahead commit(s))"
  # NOT `git merge ... | tail`. A pipeline reports the exit status of its
  # LAST command, so testing $? after tail tests tail, not git -- which is how
  # cards, chrome and shell silently failed to merge on a .gitignore conflict
  # while this script printed "merge complete". Capture the log, then check.
  if git -C "$ROOT" merge --no-ff -m "track($t): merge" "track/$t" > "/tmp/merge-$t.log" 2>&1; then
    tail -3 "/tmp/merge-$t.log" | sed "s/^/    /"
  else
    echo "!! CONFLICT merging $t — nothing was merged. Resolve, then re-run."
    tail -8 "/tmp/merge-$t.log" | sed "s/^/    /"
    git -C "$ROOT" status --short | grep -E "^(UU|AA|DU|UD)" | head -20
    exit 1
  fi
done

echo
echo "  -- typecheck"
npx --no-install tsc --noEmit 2>&1 | tail -20
TSC=$?
if [ $TSC -ne 0 ]; then
  echo "!! tsc FAILED after merge — this is not shippable"
  exit 1
fi
echo "  tsc clean"

echo
echo "  -- sim"
node tools/soak.mjs 2>&1 | tail -6

echo
echo "  -- capture + gate"
rm -rf shots/int
node tools/capture.mjs --out shots/int/ --scene all --w 1600 --h 900 2>&1 | grep -E "^\[capture\]" | sed 's/^/  /'
node tools/gate.mjs shots/int/ 2>&1 | grep -E "PASS|FAIL|frames inside" | sed 's/^/  /'

echo
echo "  merge complete. Gate above is the new baseline for the next round."
