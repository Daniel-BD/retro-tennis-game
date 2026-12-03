# 26 — Themed courts

Status: done
Depends on: 18

## Scope
- Unlockable, original-design courts with their own speed/bounce mix and backdrop (e.g. rooftop, beach, jungle-ish, warehouse-ish) — our own art and names.
- Unlock conditions tied to mini-games / tour progress.

## Implemented

Four original themed courts, each with its own surface, backdrop and rule twist:

| Court | Surface | Gimmick | Unlock |
|---|---|---|---|
| SUNNY BEACH | sand: slow, low bounce, leaves marks | **Wind**: a new breeze each point pushes balls in the air sideways. The HUD shows `WIND >>`, and the AI's prediction includes it. | 400 in Star Smash or 500 in Target Rush |
| ROOFTOP NIGHT | fast hard court, city skyline | **Night**: dark court with two floodlight pools; players and the ball carry their own light | Win a 1 VS 2 match or reach tour stage 3 |
| FROZEN LAKE | ice: fast skid, low bounce | **Ice**: players slide about 3× further; sparkles on each bounce | Clear the Panel Wall |
| BUMPER DEPOT | springy wood, warehouse crates | **Bumpers**: four bumpers beside the court knock passing balls back, 15 % faster | 1500 in Sky Rings |

- `src/unlocks.ts` holds the unlock rules for courts and the Panel Wall. `checkUnlocks()` runs after mini-games and on every results screen, and new unlocks are announced.
- In Exhibition, locked courts are listed as ??? with their hint, and PLAY is disabled on them. Training and mini-games fall back to the default court if a locked one is selected.
- `test/themed.test.ts` covers wind drift, new wind each point, ice slides, bumper deflection and the unlock rules.
