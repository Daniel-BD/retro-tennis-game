# 35 — Bigger rackets

Status: todo
Depends on: 34

## Original
The racket head is about 7 × 8 px, as big as the player's face. It has a black frame and checkerboard strings (alternating light and dark pixels). It stays clearly visible through the whole swing arc.

## Now
`drawRacket` (`src/render.ts`) draws an ellipse of about 5 × 4 px with plain light strings, on a 3 px handle.

## Scope
- In `drawRacket`:
  - Head ellipse radii about 3.6 × 2.8 (from 2.7 × 2.0), with the centre about 8 px from the hand (from 6.2). Handle about 4 px.
  - Strings in a checkerboard of two tones inside a dark frame.
  - Keep the smooth rotation and the `racketBehind` layering rules.
- Retune the pose hand offsets and angles after ticket 34, so the bigger racket doesn't cover the face in ready poses.
- Victory pose racket uses the same drawing.

## Acceptance
- The racket head reads as roughly face-sized next to the new sprites, for both near and far players.
- No swing frame shows a detached or clipped racket.
