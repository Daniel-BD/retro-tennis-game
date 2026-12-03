# 02 — Double-tap charging and cancel

Status: todo
Depends on: 01

## Original
Pressing the same button twice (A→A topspin, B→B slice) gives the **charged** version; the player moves more slowly while charged. **Select** cancels a charge. (One fan guide describes holding the button instead; the manual-based wiki says double-tap.)

## Goal
Match the original's charge input while keeping the "press early = more power" timing feel.

## Scope
- First press = shot selected ("ready" state, normal-ish movement, quick swing on contact).
- Second press of the same button = charging starts; charge grows until contact, movement slowed (existing `chargeMoveMul`).
- Cancel key (keyboard: C or Shift; gamepad: Select/Back) returns to idle and restores full movement.
- Decide and document: does a single press still give some power if pressed very early? (Suggest: small bonus, max charge only via double-tap.)
- Keep A→B / B→A combos and A+B from ticket 01 working; define a precise input grammar and write it down in this ticket when implemented.
- Option in tuning panel to switch charge mode (double-tap vs. press-early) to compare feel.

## Acceptance
- A→A charges with the ring; A alone gives an uncharged topspin.
- Cancel key stops charging and the player can sprint again.
- Combos still work and don't trigger accidentally.
