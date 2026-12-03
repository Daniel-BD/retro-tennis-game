# 02 — Double-tap charging and cancel

Status: done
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

## Implemented: input grammar
States: `idle → ready → charging → swing`. Inputs only count while the ball is coming toward you.

| Input | Result |
|---|---|
| A | ready topspin (4 still dots under the player, `readyMoveMul` speed) |
| B | ready slice |
| A+B (within 0.06 s) | ready flat; smash if the ball is high at contact |
| A, A / B, B / flat + A or B | start charging (spinning ring, `chargeMoveMul` speed) |
| A … B (after 0.06 s) | lob, keeps any charge |
| B … A (after 0.06 s) | drop shot, keeps any charge |
| C / Shift / pad Select | cancel back to idle |

- Single press power: a readied shot builds up to `readyChargeCap` (0.25) if pressed early. Full power needs the double tap. Switching from ready to charging never loses power.
- `doubleTapCharge` checkbox in the tuning panel: off = the first press charges immediately (the old press-early feel).
