# 33 — Zoomed camera that pans both ways

Status: todo
Depends on: 32

## Original
The camera follows the ball both up and down and left and right. On the near half the sidelines run off the screen edges; in one shot you see the left net post, a moment later the right one. The far player is sometimes partly off the top. In doubles, some players are off screen at times.

## Now
The whole court fits on screen. The camera only scrolls vertically, by about 26 px (`updateCamera` in `src/game.ts`).

## Scope
- This replaces the current view. There is no setting for it.
- Add `camX` next to `camY` on `Game`:
  - Include it in the online snapshot field list (`src/net.ts`) and in the replay snapshots (`game.ts`).
  - Target: the ball's screen x, pulled toward the local human player's x, so your own player never leaves the screen. Clamp it to the world image.
  - Ease toward the target like `camY` does with `TUNE.camFollow`. Add a separate `camFollowX` if sideways motion needs to be calmer.
- Vertical follow: keep the current rules (your feet stay on screen, the ball leads) and retune them for the new court size from ticket 32.
- Offset all world drawing in `render.ts` by `-camX`: court image, crowd, net, marks, shadows, players, ball, particles, night overlay holes and debug overlay. The HUD stays fixed.
  - Particles are stored in world-pixel coordinates (spawned from `px`/`py` in `game.ts`), so they need the offset too.
- Doubles: no zoom-out. Players off screen are fine, as in the original.
- The canvas stays 160 × 160, so the touch layout is unaffected.

## Acceptance
- The local player is always fully on screen.
- In normal rallies the ball is on screen. A very high lob may briefly leave the top.
- Panning is smooth, with no jitter at the clamps or during hitstop and screen shake.
- Replays and online play show the same framing as live play.
