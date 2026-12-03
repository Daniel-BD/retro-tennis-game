# 08 — Automated tests for physics and rules

Status: done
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

## Implemented
- `npm test` runs Vitest. `src/ctrl.ts` holds the DOM-free controller type, and `localStorage` access is guarded, so `Game` runs headless in Node.
- `test/helpers.ts`: a seeded `Math.random` (`seed(n)`), `run(game, frames, ctrlFn)`, and `bot(game)`, a scripted near-side player.
- `test/rules.test.ts`: game, deuce/advantage, no double scoring, out, on-the-line, own-side bounce, double bounce, net, service box and wrong box, long serve, double fault, let, side alternation, ace, and a 4-minute seeded bot match.
- `test/physics.test.ts`: `solveShot` accuracy and net clearance for every shot family, curve compensation, `solveApex`, the smash star prediction, and the shot input grammar (single press, double tap, A+B, A..B, B..A, cancel).
