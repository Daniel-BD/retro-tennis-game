# 37 — Ball ghost image and power-shot streak

Status: todo
Depends on: 04, 36

## Original
- Every moving ball has a faint after-image one or two frames behind it, so even plain shots look fast.
- Powerful shots draw as one solid streak of colour stretching back along the path, like a comet. Examples: an orange streak on a hard groundstroke, a blue one on a fast serve.

## Now
Only coloured shots leave a trail (ticket 04), drawn as separate 1–2 px dots.

## Scope
- **Ghost:** draw the ball's previous one or two positions as a dimmed or translucent ball, one size smaller (sizes from ticket 36), on every shot including lob, drop and volley.
  - Keep this history render-only, out of `ball.trail`: `ball.trail` is simulation state that is copied into replay snapshots and sent online.
- **Streak:** for shots with `power ≥ 0.6` and smashes, draw the trail as one continuous thick line in the `TRAIL_COLORS` colour, from the ball back along the trail points. Its width matches the ball size and tapers to the tail.
  - Below 0.6, keep the dotted trail, scaled to the ball size.
- Keep the full-power sparkle.
- The trail still shrinks away after the first bounce, as now.

## Acceptance
- Plain shots show a ghost image. Power shots and smashes show a solid coloured streak, readable at 1× scale.
- Trail colours still tell the shot type apart.
