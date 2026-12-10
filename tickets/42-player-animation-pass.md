# 42 — Player animation pass

Status: done
Depends on: 34, 40, 41

## Ask
Improve the player sprite animations. Jumps and throws (the smash jump, the serve toss) need more steps, and the player should glide a little on landing.

## Before
- 16 poses per head style and facing. Most actions had a single frame.
- The smash was one baked `jump` frame, shown for 0.2 s.
- The serve had no pose of its own: the player stood in `idle` while tossing.
- The run cycle was 4 frames that differed by one pixel of foot lift. The arms never moved.
- Strokes showed `crouch` for 0.08 s, then idle.

## Implemented
- **Posable arms and legs** (`scripts/bake-sprites.ts`):
  - Arms are polylines from the shoulder, so a pose can raise, swing, cock or fling them.
  - Each pose names its racket arm and leg (`rk`) and the other arm and leg (`off`). The script maps them to image sides per facing, so one description serves the back and the front view.
  - Legs can lift, step out, show the sole of a kicked-up shoe (from behind) or point the toes in the air.
  - The torso can shift and the head can lean.
  - The legs get a shade tone (new key `L`, derived like the other shades).
  - Front faces get expressions: open mouth (victory, hit) and half-shut eyes (defeat).
- **35 poses** per head style and facing (sheet 1120 × 256):
  - `idle0/1`: a light bounce on the toes during play.
  - `run0–5`: six steps with kicked-up heels and arms swinging against the legs, one step per 0.3 m.
  - `slide`: braking with the free arm out for balance.
  - `crouch`, plus `lungeF` and `lungeB` for stretches to the forehand or backhand side.
  - `fore0/1` and `back0/1`: contact, then a follow-through with the body turned.
  - `jump0/1/2` and `land`: rising with the racket arm high and the other arm pointing at the ball, knees tucked at the top, legs reaching down, a deep landing squat.
  - `serve0`, `toss0/1/2` and `reach`: ball held up, toss rising, trophy pose with the racket cocked, knees bending under the falling ball, full stretch at contact.
  - `victory0–2`: hopping with both arms up.
  - `defeat0/1`: a sigh, the head sinking.
  - `getup0/1`: one knee, then pushing up off the knees.
  - `hit`, `dive` and `down`: the dive's legs kick higher.
- **Hands are where the arms are drawn.** Each frame stores `fh` (racket hand), `bh` (other hand), `up` (raised racket hand) and `shoulder`.
  - These replace `hand`, `fhX`, `bhX` and `handUp`.
  - The racket follows the drawn hand through runs, strokes, the toss and jumps.
  - The near player's overhead now starts pointing up at contact instead of hanging down.
- **Jumps** (`Player.jump` / `stepJump`, `TUNE.smashAirTime`, `serveAirTime`, `landTime`, `glideSpeed`, `glideFriction`):
  - A smash leaps for 0.3 s, up to 8 px. The serve hops for 0.2 s, up to 3 px.
  - In the air there is no steering: the take-off velocity carries on. The sprite and racket rise off the shadow, and the shadow tightens.
  - On touch-down there is a soft scuff and dust puffs on both sides.
  - For 0.12 s the player squats and glides on at no less than 1.6 m/s, braking gently (7 m/s²), with a dust trail. A smash glides along its drift, or toward the net when standing still; a serve glides a step into the court.
  - The swing state lasts until the glide ends. A smash recovers in about 0.42 s instead of 0.24 s; a serve in 0.32 s.
- **Frame choice** (`render.ts` `animPose`):
  - The jump frames follow the time in the air.
  - The toss frames follow the toss: `toss1` while the ball rises, `toss2` while it falls.
  - The stroke frames follow the time into the swing. The getup takes two steps; victory cycles 0-1-2-1 at 8 fps; defeat sighs at 1.5 fps.
  - Doubles partners bounce out of step.

## Tests
- `test/sprites.test.ts`:
  - Every pose exists for every style and facing.
  - The hands are inside the frame and on the racket side for each facing.
  - Raised poses report the raised hand.
  - The run swings its arms, and squats and hops change the height.
- `test/jump.test.ts`:
  - A smash steps through `jump0 → jump1 → jump2 → land`, peaks at 8 px, ignores steering in the air, and glides 0.05–0.4 m toward the net.
  - The serve passes through all toss frames, hops 3 px and lands inside the court, for both ends.
  - A new state cuts a jump short.
  - A running take-off carries its speed through the air and brakes gently.
- `test/dive.test.ts`: the "strong CPU dives" check now plays 8 seeded matches instead of 3. Dives are about one per match, so 3 matches could come up empty after any change to the rallies. Over 36 seeds the counts before and after this change were the same (36 vs 35).
