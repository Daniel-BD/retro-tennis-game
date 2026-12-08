# 30 — Charge blink

Status: todo
Depends on: 02

## Original
While a player readies or charges a shot, their whole sprite flashes: every few frames it is drawn in a washed-out, near-white palette instead of its normal colours. Nothing is drawn on the ground around them.

## Scope
- Remove the charge aura in `drawAura` (`src/render.ts`): the orbiting ring of dots, the four still dots for a readied shot and the full-charge sparkles above the head.
- Add a "flash" variant to `frameCanvas` (`src/spritesheet.ts`). Every palette colour is pushed most of the way to white, and the outline stays dark so the shape still reads. Cache it like the other variants.
- `drawPlayer` alternates normal and flash frames. The blink speed shows the state:
  - Readied, single press (`ready`): slow blink, about 4 Hz.
  - Charging: about 8 Hz.
  - Full charge: fast, about 15 Hz.
- The racket is not flashed.
- Applies to every player: you, CPU and online peers. It only reads `p.state` and `p.charge()`, so it is render-only.
- The full-charge sound stays.

## Notes
- The ring's colour showed which shot was picked before the hit. That goes away; the trail colours (ticket 04) still show it once the ball is struck. Agreed: plain white flash, no shot tint.

## Acceptance
- No ring, dots or sparkles at the player's feet when preparing a shot.
- From the blink speed alone you can tell readied, charging and fully charged apart, for both players.
