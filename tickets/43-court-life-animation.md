# 43 — Ball kids, line judges, crowd and ball animation

Status: done
Depends on: 24, 36, 42

## Ask
Carry on from the player animation pass (ticket 42) with the other sprites on court.

## Before
- **Ball kids:** a 3-px stack of rectangles: crouching, or a 2-frame run. They never visibly held the ball. When the next point started they were teleported back to the net posts, usually before they had reached the ball.
- **Line judges:** a 3-px block on a chair. An "out" call was a diagonal line of pixels.
- **Crowd:** 2×2 colour squares bobbing, with two extra pixels when cheering.
- **Ball:** a round sprite with a highlight, unchanged whatever it did.

## Implemented
- **`src/staff.ts`:** small outlined figures in the players' style (about 12 px tall to the players' 22).
  - Built at runtime from a 7-wide head and torso template, with polyline arms, legs, eyes, mouth and an optional chair. Then palette-swapped and cached per pose.
  - Frame choice is pure (`kidPose`, `judgePose`, `lookAt`, `spectator`), so it is tested without a canvas.
- **Ball kids:**
  - They wait crouched, watching the ball and blinking now and then.
  - They run with swinging arms (4 steps) and stoop for `KID_PICK_T` (0.25 s) to pick the ball up. They run back holding it over their head.
  - A kid with the ball (`carry`) finishes the run home even after the next point has started. A kid still on the way out turns back empty-handed. Nobody is teleported any more.
  - Six kids: two by the net posts, plus four in the corners behind the baselines, so the nearest one usually gets to the ball before the next serve. Each has a little shadow.
- **Line judges:**
  - Seated on a chair, eyes following the ball.
  - An out call (`JUDGE_CALL_T`, now in `config.ts`): they half rise, then stand with the arm straight out toward the court and the mouth open. Then they sit back down.
  - Navy blazer with a white collar, white cap, grey trousers; two skin tones.
- **Crowd:**
  - Each spectator has hair, a face and a shirt. Back rows are drawn first, so each row's heads sit in front of the shirts behind.
  - Faces turn toward the ball: one face pixel shows and the other turns to hair. Each person turns at a slightly different distance, so the turn ripples along the rows.
  - Cheering, people jump with both arms up and clap in between.
- **Ball** (`ballsprite.ts`, render-only):
  - Balls from 5 px up show a seam. It turns a quarter-turn for every 2.5 px the ball travels on screen, in a felt tone darker than the ball, so it doesn't read as a flickering highlight.
  - For 0.05 s after a bounce the ball is drawn squashed (2 px wider, 2 px lower) on the same bottom row.
  - `ballRows` is now a round case of one shared oval builder. Without a phase it gives exactly the old sprite.

## Tests
- `test/staff.test.ts`:
  - Every pose is full size and outlined, and stands on the anchor row (a row up on a running bob).
  - The eyes look left and right and blink, and a call opens the mouth.
  - The carried ball is above the head; a picked-up ball is down by the feet.
  - The judge's call sequence points the right way.
  - `kidPose` branches; four distinct run steps.
  - Blinks are staggered between people.
  - Crowd heads turn and the turn ripples; cheering jumps with arms up and claps.
  - A kid picks up a dead ball and walks home with it into the next point, never jumping back.
- `test/ballsize.test.ts`:
  - The seam shows only from 5 px up and has at least 3 distinct looks.
  - The seam only recolours body pixels, never the silhouette, highlight or rim.
  - The squash is wider and lower than the ball.
