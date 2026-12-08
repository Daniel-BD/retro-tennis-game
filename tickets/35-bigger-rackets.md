# 35 — Bigger rackets

Status: done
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

## Implemented
- `drawRacket` (`src/render.ts`) draws from one `RACKET` table: a 4 px grip, then a head centred 8 px from the hand with radii 3.6 × 2.8, so it is about 7 × 6 px, as wide as the face.
  - The head has a one-pixel dark frame: any head pixel next to a non-head pixel, so the rim stays even at every angle.
  - Inside are checkerboard strings in two tones (`P.strings`, `P.stringsDark`).
  - Rotation and the `racketBehind` layering are unchanged. The victory racket uses the same drawing.
- Pose retune, so the bigger racket stays visible next to the big heads:
  - Ready for a high ball: the racket is cocked in the raised hand (`handUp`), beside the head.
  - Overheads (serve, smash) start from the raised hand and come down to the shoulder. The far player's overhead now sweeps outward and down, instead of across, where it was hidden behind the head.
  - Near player's follow-through: the hand crosses to just outside the other arm (was 2 px from the middle). The racket now wraps past the opposite shoulder instead of vanishing behind the head.
- Checked with a contact sheet of every pose (near/far, right/left-handed) rendered through the real `render`, and in a live rally.
