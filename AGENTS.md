# Project agent memory

game-lab: this file is the always-loaded memory for agents working in this repo.
It is kept short on purpose - every line here is paid on every session.

## Learnings

- `game-lab` is a single Git tree: all four games are ordinary folders under `games/`, zero submodules and zero nested `.git` (zombie-attack was a submodule until `b047bf7`, 2026-10-04). Develop `games/zombie-attack` in place; `C:/code/projects/zombie-attack` is a stale 22-commit legacy copy with no remote.
- `git rev-parse HEAD:games/zombie-attack` = `182ba55`; that tree hash is the proof the submodule-to-folder switch changed bookkeeping only, not a byte of code.

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
