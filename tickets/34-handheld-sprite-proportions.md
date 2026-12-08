# 34 — Player sprites in handheld proportions

Status: todo
Depends on: 16, 17

## Original
Compared at the same pixel scale:

| | Original | Ours now |
|---|---|---|
| Total height | ~22–24 px | ~19 px |
| Head | ~13–14 wide × ~10–11 tall, about 45% of the height | 12 × 7, about 37% |
| Body | short torso (~6 rows), stubby legs, big shoes | 7-row torso, 4-row legs |
| Outline and shading | thick black outline, 2–3 shades per colour area | outline, mostly flat colours |

Big round heads on a small body; the racket is about as big as the face (ticket 35).

## Scope
- Redraw the templates in `scripts/bake-sprites.ts` and regenerate `src/assets/players.png` / `players.json`:
  - Frame size 24 × 32 (from 16 × 24), with the foot anchor at the bottom centre.
  - Bigger heads for all four styles (cap, spiky, bun, band), both facings.
  - Shorter torso, stubby legs, bigger shoes, and all 12 poses redone.
  - Designs stay our own: same head styles and roster looks, new proportions only. Don't copy the original's characters.
- Shading: add darker shade tones for cap, hair, shirt and shorts. `frameCanvas` derives them by darkening each palette colour, so roster palettes need no new entries.
- Move the hand and shoulder offsets out of `render.ts`:
  - Today `racketPose` hard-codes `fhX` 11 / `bhX` 0, hand rows 9/10 and shoulders 7/8.
  - Move them into the sheet metadata, so the racket stays in the hand at the new size.
- Scale up the player shadow ellipse in `render.ts` to match the new sprite width.
- Check everything that draws player frames: the match, the character select screen (`charselect.ts`), victory/defeat poses and replays.
- Gameplay reach stays in metres and doesn't change.

## Acceptance
- Side by side with a reference screenshot, the head is about half the sprite's height, and the overall size looks the same.
- Every pose reads clearly at 1× scale, and the racket sits in the hand in every pose and swing.
