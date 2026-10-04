# Project agent memory

game-lab: this file is the always-loaded memory for agents working in this repo.
It is kept short on purpose - every line here is paid on every session.

## Learnings

- One Git tree, four games, all developed in place under `games/` — no submodules, no nested `.git`, no `git subtree` sync. `cd games/<name> && git commit` commits this repo's master. Never `git init` inside a game dir: that recreates the gitlink problem zombie-attack had until `b047bf7` (2026-10-04).
- `C:/code/projects/{spirehold,tank-rally,zombie-attack}` are frozen legacy copies (`ARCHIVED.md`, excluded via `.git/info/exclude`); their histories live in `archive/*` branches here and as bare clones in `C:/code/projects/backup/`. Don't commit to them.
- Blob-level equality is the cheap proof when moving code between repos: `git ls-tree -r HEAD games/<n>` vs the source repo's `git ls-tree -r <ref>`, strip the prefix, `sort`, `diff`. Tree hash `182ba55` for `games/zombie-attack` is what showed the submodule→folder switch changed bookkeeping only.

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
