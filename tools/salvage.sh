#!/usr/bin/env bash
# salvage.sh — commit whatever is on disk before relaunching a track.
#
# Six agents share this machine and acpx has a hard wall-clock ceiling. When one
# hits it the process dies mid-edit and everything it learned is still sitting
# uncommitted in the worktree. A salvage commit turns that from lost work into
# a branch state a continuation prompt can pick up.
#
#   bash tools/salvage.sh            # all tracks with uncommitted work
#   bash tools/salvage.sh cards      # one track
set -u
ROOT="C:/code/projects/spirehold"
WT="C:/code/wt"
TRACKS="${*:-ground units cards chrome map shell}"

# Scratch the agents generate while probing. Never worth a commit and large
# enough to make a merge miserable.
SCRATCH='.scratch/
.vite-cache/
tools/.probe-*/
tools/.capprof*/
tools/.dbgprofile/
tools/.prof*/
tools/.tmpchrome/
out/
tools/.meter-profile/
*.log
*.err
*.out
.tsc.err
.tsc.out'

for t in $TRACKS; do
  [ -d "$WT/$t" ] || continue
  n=$(git -C "$WT/$t" status --porcelain | grep -cv 'BRIEF\.md')
  [ "$n" -eq 0 ] && { echo "  $t: clean"; continue; }

  printf '%s\n' "$SCRATCH" > "$WT/$t/.gitignore.salvage"
  cat "$WT/$t/.gitignore" >> "$WT/$t/.gitignore.salvage" 2>/dev/null
  mv "$WT/$t/.gitignore.salvage" "$WT/$t/.gitignore"

  ( cd "$WT/$t" && git add -A >/dev/null 2>&1 \
    && git commit -q -m "salvage($t): state at the acpx timeout boundary

acpx has a hard wall-clock ceiling and this session hit it mid-task. This is
whatever was on disk, committed so a continuation prompt can resume from it
rather than from nothing." >/dev/null 2>&1 )
  c=$(git -C "$WT/$t" log --oneline master..HEAD | wc -l)
  echo "  $t: salvaged ($c commit(s) ahead of master)"
done
