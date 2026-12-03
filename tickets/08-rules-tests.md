# 08 — Automated tests for physics and rules

Status: todo
Depends on: —

## Goal
Lock down behaviour before the AI and modes build on top of it.

## Scope
- Add Vitest. Run the simulation headless (game logic must not touch the DOM/audio; inject or stub audio).
- Tests: scoring (deuce/advantage/game), service box checks, faults/double faults, out/net/double-bounce rules, server rotation, `solveShot` lands within tolerance of the target and clears the net, smash star prediction.
- A deterministic "bot rally" test (like the one used during the MVP) that plays N points without errors.
- `npm test` script; later run in CI (ticket 09).

## Acceptance
- `npm test` passes and covers all point-ending rules.
