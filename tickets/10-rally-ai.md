# 10 — Real rally AI

Status: done
Depends on: 01, 02, 03, 05

## Goal
Replace the placeholder rally partner with an opponent that plays tennis.

## Scope
- Uses the same input interface as the human (virtual controller), so it obeys the same rules and timing.
- Positioning: recover to a sensible spot after each shot (centre-ish, behind baseline; at the net after approach shots).
- Shot selection by situation: attack short balls, lob a net-rusher, drop-shot a deep player, smash high balls, defensive slice when stretched.
- Comes to the net sometimes and volleys.
- Charges, uses combos and A+B, smashes on the star.
- Makes mistakes: imperfect reads, late presses, occasional out/net balls.
- Debug overlay for AI intent (target spot, chosen shot).

## Acceptance
- Rallies feel like playing a person: varied shots, punishes weak balls, can be beaten by good play.

## Implemented (`src/ai.ts`)
- `AI.think(game, dt)` returns a `Ctrl` each frame, exactly like a human pad. `Game.brains[side]` holds an AI or `null` (human), so AI vs AI works too, which the tests use.
- **Reading:** after a reaction delay it simulates the ball forward. It picks a smash point (high and falling), a volley point (before the bounce near the net, when forward or rushing the net), or the first reachable groundstroke point that is falling through about 1.3 m. Read error shrinks as the ball gets closer.
- **Positioning:** body beside the ball at the sweet spot, with forehand or backhand locked per shot. Between shots it recovers behind the baseline center, or to about 3 m from the net in net mode.
- **Shot choice:**
  - smash a high ball with A+B
  - volley, or drop-volley a deep opponent
  - defensive slice or lob when stretched
  - lob or pass a net-rusher, aiming away from them
  - drop-shot a deep opponent from a short ball
  - attack short balls with flat or charged topspin, sometimes following it in
  - otherwise rally with topspin, slice or the occasional flat
- **Inputs:** the ready press comes 0.45–0.8 s before contact. The charge press waits until it is in position. Lob and drop are sequential presses 0.12 s apart, flat and smash are A+B together, and the d-pad aims during the last 0.12 s.
- **Mistakes:** read error, slower movement, late presses (rushed, sloppy), and risky flats.
- **Serving:** type by situation (a safer second serve), random aim, toss-timing error.
- **Debug (H):** level letter, NET, the chosen shot, contact point (magenta) and body target (cyan).
- `test/ai.test.ts`: PRO vs PRO averages about 8-shot rallies using all shot types. ACE beats ROOKIE about 52–11 points, and PRO beats AMATEUR.
