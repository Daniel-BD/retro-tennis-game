# 05 — Stretch shots and sweet spot

Status: done
Depends on: —

## Goal
Positioning should matter. Right now any ball inside the reach box gets a full-strength shot.

## Scope
- Contact quality from lateral distance: sweet spot around 0.6–1.0 m from the body on the forehand/backhand side.
- Too close (cramped) or at the edge of reach (stretched): reduced speed, more random aim, floatier arc; stretched shots get a lunge pose.
- Optional small reach extension for a last-ditch "stretch" with a very weak return.
- Popup "NICE!" on full charge + sweet spot contact; extra hitstop/sparks.
- Debug overlay (H) shows sweet spot area.

## Acceptance
- Good footwork visibly gives better shots; reaching gives defensive floaters the opponent can attack.

## Implemented
- `Game.contactQuality(d)`: 1 between `sweetMin` and `sweetMax` (0.6–1.0 m sideways), 0.55 when the ball is jammed into the body, falling to 0.4 at the edge of reach.
- A lunge within `stretchExtra` beyond reach scores 0.2 and becomes a weak, defensive floater lob. (To be replaced by the dive, ticket 40.)
- Quality scales speed (×0.55–1), adds aim scatter (up to ±1.6 m) and floats the arc below 0.5. Ball power (trail, hitstop) is charge × quality.
- Lunge pose: wider stance, racket further out. Full charge plus sweet spot gives "NICE!", +2 hitstop and white sparks.
- Debug (H) draws the sweet spots as green lines.
