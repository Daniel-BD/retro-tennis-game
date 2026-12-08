# 38 — Hit and bounce markers

Status: todo
Depends on: 36

## Original
- **Hit:** at the moment of contact, a hollow red-orange diamond ring appears at the contact point, with a small white sparkle, and stays for about 0.2 s while the ball flies off.
- **Bounce:** where the ball lands, a small hollow white diamond outline flashes briefly.

## Now
Only an out ball gets a marker (`outMark`, a blinking ring). Hits spawn particles.

## Scope
- **Hit marker:**
  - Record the contact point (world x, y, z) when a ball is struck, in `Game`'s hit code.
  - Draw a hollow diamond about 7 px across in red-orange, with a 1 px white sparkle, for about 0.2 s. It blinks in its last few frames.
  - It's cosmetic, so it doesn't need to be synced online.
- **Bounce marker:** a hollow white diamond about 5 px across at each in-play bounce, for about 0.3 s. Show only the latest one.
  - `outMark` keeps its own look (ring with a red centre), so an out still stands apart.
- Markers sit on the ground layer, under players and the ball, and follow the camera (ticket 33).

## Acceptance
- Every hit shows a brief ring at the racket, and every bounce a brief diamond.
- Neither lingers long enough to clutter a fast rally.
