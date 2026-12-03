# 04 — Trajectory colours for every shot

Status: done
Depends on: 01

## Original
Topspin trail is orange, slice blue, flat and smash pink; lob, drop and volley have no colour.

## Scope
- Show a trail for every coloured shot, not only charged ones. Length/brightness scales with charge.
- Colours: topspin orange, slice blue, flat/smash pink, none for lob/drop/volley.
- Charged shots: longer, thicker trail; full charge adds sparkle.
- Trail ends at first bounce (as now) or fades shortly after.

## Acceptance
- At a glance you can tell which shot is coming by its trail colour.

## Implemented
- `TRAIL_COLORS` in game.ts: topspin orange, slice blue, flat and smash pink, perfect serve white. Lob, drop and volley have no trail.
- Trail length is 2 + 6 × charge (smash 7, mega smash 10). It is thicker at ≥ 0.6 charge, sparkles at full charge, and shrinks away after the first bounce.
