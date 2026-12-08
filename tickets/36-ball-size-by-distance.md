# 36 — Ball size by distance to the camera

Status: todo
Depends on: 32, 33

## Original
The ball is a round yellow sprite that gets bigger the closer it is to the camera. That happens both on the near half and when it's high in the air. It's small near the far baseline and noticeably larger on a high ball on our side. Its shadow is a solid dark dot, so you can always read the height.

## Now
The ball is always 3 × 3 px. Its shadow is a faint 3 × 1 smear.

## Scope
- Ball size comes from depth and height. The camera sits high above the near baseline, so nearer and higher both mean bigger. For example:
  - `size = base × sAt(y) × (1 + z × k)`
  - Mapped to discrete sizes 3, 4, 5, 6, 7 px.
- Rough targets: about 3 px on the ground at the far baseline, about 5 px on the ground at the near baseline, up to 7 px for a high lob on our side. That makes the ball bigger overall than now.
- Pre-draw one round sprite per size, with highlight and shade. No smooth scaling, which would blur.
- Shadow: a solid dark dot, 2–4 px wide by depth, slightly smaller while the ball is high.
- Things that follow the ball's size:
  - The serve-timing glint ring.
  - The night-court light hole around the ball.
  - Trail dot size (and the streak in ticket 37).
- Render-only: hit detection and physics don't change.

## Acceptance
- A rally from baseline to baseline shows the ball shrinking toward the far side and swelling on high balls.
- Size changes happen in clean 1 px steps, with no flicker between two sizes when the ball sits at a boundary.
