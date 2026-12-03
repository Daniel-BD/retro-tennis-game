# 10 — Real rally AI

Status: todo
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
