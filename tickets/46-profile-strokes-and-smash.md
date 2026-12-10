# 46 — Profile strokes and smash

Status: done
Depends on: 45

## Ask
Add side views for the strokes and the smash too, so a player who runs sideways into a shot stays turned in profile, as in the reference clip.

## Before
- Side, back-¾ and front-¾ views had only standing, running and dive frames.
- Every swing and every smash squared the player up to the net (back or front view), even mid-run.
- A readied player running sideways still faced the net.

## Implemented
- **Sheet** (`scripts/bake-sprites.ts`), new side-view frames for every head style:
  - `foreW`, `fore0`, `fore1`, `fore2`: one-handed forehand wind-up, contact, follow-through and finish. The raised finish holds the hand beside the head, never across the face.
  - `backW`, `back0`, `back1`, `back2`: two-handed backhand. The far arm follows the racket.
  - `jump0`, `jump1`, `jump2`, `land`: the smash in profile: racket cocked behind the back, reach up, swing down, land.
  - `wrun0`–`wrun5`: the six run steps with the racket taken back (the wind-up held while running).
  - Each frame bakes its racket angle (`SIDE_RA`).
- **Choosing profile** (`render.ts`, `swingSide`, render-only):
  - A swing or smash is drawn in profile when the player was running sideways (east or west sector) as it started. It is decided once per swing, so the view never flips mid-stroke.
  - Strokes from standing, from a backpedal or toward the net stay square to the net. The serve is never in profile.
  - A readied or charging player running sideways shows `wrun`, mirrored to the run direction.
  - The finish holds for `FINISH_T` after the swing in the same view as the swing.
  - In side view the racket is drawn behind the body while it points back over the shoulder.

## Tests
- `test/facing.test.ts`:
  - Readied and running sideways shows `wrun`, mirrored when running left; running up the court shows the back view.
  - A profile stroke steps contact → follow-through → finish, and the finish holds in profile.
  - A stroke from standing faces the net.
  - A profile smash steps `jump0` → `jump1` → `jump2`, then lands in profile.
  - A serve is never in profile.
- `test/sprites.test.ts`: the profile stroke and smash frames exist for every style, with hands inside the frame and baked racket angles on the right side.
- Checked in the running game with Playwright: forced profile smashes and strokes for both players, both mirrorings, and filmed CPU rallies on the hard court.

## Notes
- The CPU rarely swings while running sideways (2 of 54 swings in a filmed rally), so profile swings show mostly for human players who run onto the ball.
