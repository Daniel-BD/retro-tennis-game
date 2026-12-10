# 45 — Eight-way facing, a real backhand and the dive glide

Status: done
Depends on: 40, 42

## Ask
Match the movement animation of a reference clip (a Game Boy Color–era tennis game): players face eight directions, a well-animated backhand, and a dive ("throw") that glides along the ground on landing.

What the reference does (studied frame by frame from the clip):
- **Running:** the player turns toward where they run. Profile running sideways with the racket held out in front; three-quarter views on diagonals; facing the camera when running back to the baseline; back to the net when standing.
- **Strokes:** the racket is taken back before the ball arrives. Each stroke pose holds for a few frames: wind-up, contact, follow-through.
- **The dive:** in profile, launched low, then stretched flat with the heels up while the shadow stays on the ground. It lands on the belly and slides on for several frames, then sits up on the knees and stands.

## Before
- Only two views: the near player always showed their back and the far player always faced us.
- Strokes had two frames (contact, follow-through), and the backhand held the racket in the other hand.
- The dive was one flat frame with the head seen from behind. It stopped dead on landing, lay there, then got up on one knee.

## Implemented
- **Sheet** (`scripts/bake-sprites.ts`): five drawn views. Mirroring side, back3 and front3 gives eight directions.
  - `back` and `front`: as before, plus the new stroke frames.
  - `side`: hand-drawn profile heads for all four head styles (hair behind, one eye, a nose), a narrower torso, and limbs drawn front-to-back. The far arm and leg are shaded and behind the torso; the near arm holds the racket out in front.
    - A 6-step run with the far arm pumping, idle, `kneel` and `rise`.
    - Three dive frames: `diveA` (launch), `diveB` (flat, heels up) and `belly` (landed). The body is stretched out behind an upright head, as in the reference.
  - `back3` and `front3`: three-quarter heads derived from the back and front heads (the cheek shows past the hair, or the face slides over). Both shoes point the turned way. Idle and the 6-step run.
  - Every turned frame bakes its racket angle (`ra`).
- **Strokes**, four steps each in back and front views:
  - `foreW`/`backW`: wind-up, shown while a shot is readied or charging, on the side the ball is coming to.
  - `fore0`/`back0`: contact.
  - `fore1`/`back1`: follow-through across the body.
  - `fore2`/`back2`: finish over the far shoulder. It holds for `FINISH_T` (0.12 s) after the swing unless the player runs off.
  - The backhand is two-handed: the racket arm reaches across the body, hidden behind the torso when seen from the back. The racket angle is baked per frame, so the racket steps through each stroke's angles.
- **Facing** (`render.ts`, `animFrame`/`runSector`, render-only):
  - A player running freely faces their direction on the court, in 8 sectors (screen depth is foreshortened, so screen velocity would make every run look sideways).
  - A new direction has to last 0.08 s and be 30° off before the body turns, so quick wiggles don't flip it.
  - Running away from the net slower than 3.2 m/s is a backpedal and keeps facing the net.
  - Standing, readied, charging or swinging, a player squares up to the net. Dives are drawn in profile toward the dive.
- **Dive glide** (`game.ts`):
  - The flight now keeps speed to the end: a dive covers 1.4× its average speed at take-off and 0.6× at landing.
  - The landing then glides `diveSlide` (0.6 m) over `diveSlideTime` (0.28 s), slowing to a stop with dust off the chest.
  - Frames: `diveA` → `diveB` → `belly` (through the glide and a moment after) → `kneel` → `rise` → up.
  - The time down and getting up is unchanged.
- **Sliding:** `sliding` now means the body really slows down. The CPU braking one axis while still running the other used to show the slide pose almost all the time.

## Tests
- `test/facing.test.ts`:
  - All eight directions for the near player; the far player toward and away from the net and sideways.
  - Squaring up when standing; the backpedal; a two-frame wiggle doesn't turn the body but a real change does.
  - A readied player shows the wind-up on the ball's side.
  - Each groundstroke steps contact → follow-through → finish, and the finish holds after the swing.
  - The dive sequence in profile, mirrored by the dive direction.
- `test/sprites.test.ts`:
  - The turned views exist for every style, with hands inside the frame and a baked racket angle.
  - In profile the racket is out in front, and the dive frames lie lower than standing.
  - Stroke frames put the racket hand and angle on the right sides; facing us, every stroke angle is turned 180°.
- `test/dive.test.ts`:
  - The landing glides 85–100 % of `diveSlide` in the dive direction, never speeding up, and stops.
  - The "can't move while down" test now starts after the glide.
- Checked in the running game with Playwright:
  - Both players running in all 8 directions.
  - Every stroke and dive step for both players.
  - Filmed CPU rallies on three courts, and a real dive.
