# 24 — Match presentation polish

Status: done
Depends on: 12

## Scope
- Score panel between points; "GAME", "SET", "MATCH POINT" banners.
- Animated crowd (bobbing pixels, cheer on winners), ball kids, line judge raising arm on "OUT".
- Bounce mark at the out spot.
- Instant replay / slow-motion on smashes and match point.
- Players walk back to position between points instead of teleporting.

## Implemented

- **Score panel** between points: names, finished sets, current games and the point score, with a dot marking the server. `Score.pointText` produces the point score.
- **Banners** before the serve: MATCH POINT, SET POINT or BREAK POINT. `Score.stakes` simulates the next point on a clone of the score. GAME / SET / GAME SET MATCH messages were already in place.
- **Crowd**: spectators drawn as live pixels in the stands behind the far baseline and in new sideline seats, which are visible during play. They bob idly and jump with arms up on winners, aces, long rallies and match end (`cheerT`).
- **Court staff**:
  - Two seated line judges. The nearest one raises an arm on OUT.
  - Two ball kids crouch by the net posts. The nearest one runs to a dead ball, picks it up and returns.
- **Out mark**: a blinking ring at the spot where an out ball landed.
- **Instant replay**: the game keeps the last ~4 s of play as snapshots. A smash winner gets a slow-motion replay at 0.4×, and the match-winning point gets one at 0.5×. Replays are letterboxed with a REPLAY label; A, B or START skips.
- **Walk back**: between points, players walk to their spots for the next serve. `Game.formation()` computes the next serve layout without changing anything, and the serve waits briefly until everyone has arrived.
- `test/presentation.test.ts` covers:
  - Score stakes and point text.
  - No teleport between points.
  - The ball kid fetching a dead ball.
  - Replays being recorded in an ACE vs ACE match, and snapshots restoring the live state.
