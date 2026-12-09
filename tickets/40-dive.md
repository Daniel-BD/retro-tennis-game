# 40 — Dive for out-of-reach balls

Status: done
Depends on: 05, 34

## Original
A player at the net throws themselves sideways at a ball they can't reach standing:
1. **Launch:** body flat in the air, racket stretched out. Their shadow stays on the ground below them.
2. **Contact in the air:** the ball is returned mid-dive, and the hit ring (ticket 38) shows at the racket.
3. **On the ground:** they land flat on the court and stay down for about half a second.
4. **Get up:** a short stand-up animation, then normal play.

The dive covers roughly 1.5–2 m sideways, well past normal reach. The cost is time on the ground, so a well-placed reply beats them.

## Now
Ticket 05 added a "last-ditch lunge": a ball up to `stretchExtra` (0.45 m) past normal reach is still hit, as a weak lob. The player doesn't move. This is our own invention, not from the original.

## Scope
- **Remove the lunge reach extension.**
  - Drop `stretchExtra` from `TUNE` and from the reach test in `checkHit`.
  - Drop the `q = 0.2` beyond-reach case in `contactQuality`.
  - Keep the `lunge` *pose* for hits at the edge of normal reach. It's just how a stretched swing looks.
- **Automatic trigger,** with no new button. A player dives when all of these hold:
  - A shot is readied or charging.
  - The ball is incoming and about to pass the player's depth, within about 0.25 s.
  - Its sideways gap is beyond normal reach but within `reach + diveReach`.
  - The player is pushing toward the ball's side. That way, letting a ball go past on purpose never triggers a dive.
  - The same rule applies to CPU players and to touch controls.
- **Dive flight:** a new player state, `dive`.
  - The body travels sideways toward the ball over about 0.25 s, covering about `diveReach` (≈ 1.8 m; tunable).
  - The hit check runs from the moving body during the flight.
  - A contact returns a weak, floaty lob: the existing `q ≤ 0.25 → lob` path, aimed loosely toward the middle.
- **Recovery:** a new state, `down`.
  - About 0.6 s lying on the court, then about 0.2 s getting up. No movement and no shot during either.
  - A dive that misses still goes down.
  - All three timings are tunable in `TUNE`.
- **Art:** new poses `dive` (horizontal, racket out), `down` (lying) and `getup`, for both facings and all head styles. Draw them alongside ticket 34's redraw.
- **Effects:** a whoosh on take-off, a thud and dust particles on landing. The shadow stays on the ground under the flying body.
- **AI:** the CPU dives under the same rule when it can't otherwise reach. Lower levels may skip it.
- **Online:** `dive` and `down` are simulation state, so they're synced like the other player states. Replays show them too.

## Tests
- A ball just past normal reach is not returned standing still.
- A ball within dive range is returned when the player is readied and pushing toward it, and the player ends up `down`.
- A downed player can't move or hit until they're up.
- With no direction pushed toward the ball, there's no dive.

## Acceptance
- Balls slightly or well out of reach can be saved with a dive, at the cost of lying on the court.
- A dive is never triggered by accident when letting a ball go.

## Implemented
- **Lunge reach removed:**
  - `stretchExtra` is gone from `TUNE` and from the reach test in `checkHit`.
  - `contactQuality` no longer has the 0.2 beyond-reach case; it bottoms out at 0.4 at the edge of reach.
  - The `lunge` pose stays for stretched hits within reach.
- **Trigger:** `Game.tryDive`, checked every tick while a shot is readied or charging. It needs all of these:
  - The ball is incoming and will reach the player's depth within `diveLead` (0.25 s).
  - It will not be above smash height by then.
  - Its predicted sideways gap is past reach but within `reach + diveReach`. The gap uses both the ball's and the player's current velocity.
  - The stick pushes at least half-way toward that side.
  - It reads only the controller, so it works the same for keyboard, touch and the CPU.
- **Flight:** new player state `dive`.
  - The body moves `diveReach` (1.8 m) sideways over `diveTime` (0.25 s), fastest at take-off.
  - The hit check runs from the moving body.
  - A contact is a weak lob (`q = 0.2`) aimed loosely at the middle, and the dive carries on.
- **Recovery:** new state `down`: `downTime` (0.6 s) lying, then `getupTime` (0.2 s) kneeling. No movement, shots or buffered presses during it. A missed dive goes down too.
- **Art:**
  - Sprite frames are now 32 px wide (anchor 16) so a body lying flat fits.
  - New frames `dive` and `down`, built by `buildFlat` in `scripts/bake-sprites.ts`:
    - The head stays upright at the leading end.
    - The torso template is turned a quarter, the legs trail, and the racket arm reaches out under the chin.
    - They are drawn diving to +x and mirrored for a dive to the left.
  - `getup` is a low kneel.
  - All poses exist for both facings and every head style.
  - Flat frames carry `flat: true` and one hand out in front.
  - `drawFlat` in `render.ts` lifts the body in a low arc during the flight. The shadow stays on the ground, and the racket points straight out.
- **Effects:** `sfx.dive` (whoosh) on take-off; `sfx.thud` and dust on landing.
- **AI:** dives come from the same rule.
  - Each level has a `dive` share: ROOKIE 0, AMATEUR 0.4, PRO 0.8, ACE 1.
  - For a ball it won't dive for, the CPU stops pushing in the last moment and lets it go.
  - The pick is deterministic per shot and doesn't use the random generator, so online and seeded games stay in step.
- **Online and replays:** `dive`/`down` are ordinary player states, as are the new `diveDir`/`diveHit` fields, so they sync and replay like the rest.
- Tests: `test/dive.test.ts`. `test/sprites.test.ts` now covers the new frames and the wider frame size.
