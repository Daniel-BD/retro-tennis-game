# 37 — Ball ghost image and power-shot streak

Status: done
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

## Implemented
- **Ghost:** `render.ts` keeps its own short history of the ball's distinct positions (`ghosts`), render-only and outside `ball.trail`.
  - Two translucent ball sprites, one size smaller (`ghostSize`), are drawn 3 and 6 ticks behind at 45 % and 25 % opacity, on every shot that doesn't streak.
  - One or two ticks back turned out to sit under the ball on most shots, so the ghosts go further back.
  - A position is only recorded when the ball moves. A high-refresh display or a hitstop freeze therefore doesn't shorten the after-image.
  - A jump of more than 3 m (new point, replay seek) clears the history.
  - The ghost is hidden during the serve toss, so the timing glint stays clean.
- **Streak:** shots with `power ≥ 0.6` and smashes draw one solid comet tail in the `TRAIL_COLORS` colour, from the ball back along the trail points.
  - `streakStamps` in `ballsprite.ts` walks the path in half-pixel steps, stamping round dots that taper from the ball size to 1 px at the tail.
  - After the bounce the head no longer joins the ball, so the tail shrinks away as the trail empties, as before.
- Below 0.6 the dotted trail stays, with dots scaled to the ball (`trailDot`: 1, 2 or 3 px).
- The full-power sparkle is unchanged.
- Tests: `test/ballstreak.test.ts`.
