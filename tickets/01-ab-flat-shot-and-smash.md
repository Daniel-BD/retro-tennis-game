# 01 — A+B flat shot and smash

Status: todo
Depends on: —

## Original
Pressing A and B together just before contact hits a **smash** if the ball is high enough, otherwise a **flat shot**: the fastest shot, straight line, pink trajectory. A star marker shows smash chances; smashing on the star earned extra ("Mega") points.

## Goal
Add the third shot family and make the smash a deliberate input instead of automatic.

## Scope
- Detect A+B "together" (both pressed within ~3 frames of each other). Must not be confused with the A→B lob / B→A drop combos, which are sequential.
- **Flat shot:** fastest groundstroke, low flat arc, normal gravity, little bounce change, minimal spin. Higher error margin (easier to hit out/net) than topspin.
- **Smash:** only via A+B when the ball is in the high zone (currently z > 2.3). A+B on a low ball = flat shot.
- Change current behaviour: charging A or B and meeting a high ball should no longer auto-smash; it plays a high topspin/slice instead (decide: maybe a weak "high volley").
- Star bonus: smash hit while standing on/near the ★ gets extra speed and a "MEGA SMASH!" popup.
- Tuning values for flat speed min/max and smash star bonus.

## Acceptance
- A+B on a normal-height ball produces a visibly faster, flatter shot with pink trail.
- A+B on a lob produces a smash; A alone on a lob does not.
- A→B still gives lob, B→A still gives drop.

## Code notes
`game.ts` `updatePlayer` (input → shot), `checkHit` (smash zone), `hit` (shot params), `ball.ts` bounce table, `config.ts` TUNE.
