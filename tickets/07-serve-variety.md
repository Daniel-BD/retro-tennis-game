# 07 — Serve variety, aim, speed readout, lets

Status: done
Depends on: 01, 02

## Scope
- Serve types: A = topspin serve (kicks high), B = slice serve (curves wide, stays low), A+B = flat serve (fastest, lowest margin).
- Aim: hold d-pad during the toss to choose wide / body / T.
- Toss timing stays (hit at the top = power). Consider a visible timing cue.
- Show serve speed in km/h after each serve (small HUD text).
- Let: serve clips the net and lands in the box → "LET", replay the serve without a fault.
- Ace / service winner popup.

## Acceptance
- Three distinguishable serves; aiming works; lets are called correctly.

## Implemented
- Toss with any button. The hit button picks the serve: A topspin (heavier gravity, kicks), B slice (curves toward the wide side), A+B flat (fastest, aims closer to the line, scatters). There is a 2-frame grace window so A+B pressed a hair apart still counts.
- D-pad during the toss: toward the sideline = wide, toward the center = T, none = body.
- Timing cue: the ball glints when it is at the perfect height. The serve speed shows top-right in game km/h (3D speed × 3.6 × 1.6).
- Net cord: a ball crossing within 10 cm of the tape dribbles over. A serve that cords and lands in the box is called "LET" and replayed without a fault.
- An untouched serve that bounces twice is "ACE!". The player's own rally winners say "WINNER!".
- Placeholder AI serves all three types with a random aim.
