# 25 — Mini-games

Status: done
Depends on: 12, 22

## Original (for reference)
Smash falling stars; hit target areas; hit numbered wall panels; bounce on a wall of panels; rally while hitting targets above the net; a one-vs-two challenge.

## Scope
Original variants of our own, e.g.:
- Star smash: smash a series of high balls onto ★ marks, combo multiplier.
- Target practice: hit zones that light up on the court.
- Wall panels: hit numbered panels on a practice wall.
- Above-the-net targets during a rally, doubling score per hit.
- One vs. two challenge.
Unlocked through play (ticket 14 save data).

## Implemented

A MINI-GAMES entry in the main menu lists each game with its best score. Locked games show as ??? with a hint for how to open them. All four score games are built on the training ball machine: `Training` gained `nextFeed()` and draw/HUD hooks, and the games live in `src/minigames.ts`.

| Game | Rules | Unlock |
|---|---|---|
| STAR SMASH | 15 lobs. Smash each one onto the ★; stars in a row multiply (100, 200, 300…). A smash that misses the star scores 30. | Open |
| TARGET RUSH | 60 s. One lit zone on the court; hitting it scores 100 × streak (max ×5) and moves it. In but not on the zone scores 10. | Open |
| PANEL WALL | A practice wall replaces the far court, with nine numbered panels. Hit them 1 → 9 in order within 90 s (top row needs height). Clearing all nine adds a time bonus. | 600 in Star Smash or 800 in Target Rush |
| SKY RINGS | 60 s. A ring floats over the net. Send the ball through it and land it in; each ring in a row doubles (100, 200, 400…). | Clear the Panel Wall |
| 1 VS 2 | A short-set match alone against two CPUs, who cover the doubles court. Wins are counted. | Beat a PRO or ACE CPU in an exhibition singles match |

- Records are stored in `save.records` (`mg-<id>`) and unlocks in `save.unlocks`. A results screen shows the score, best, NEW RECORD and anything newly unlocked, with RETRY.
- `Game` supports `count: 3` (one vs two), and `formation()` handles a team of one.
- `test/minigames.test.ts` covers:
  - Smashable machine lobs and star combo scoring.
  - Target zone scoring and moving.
  - The time limit, records and unlocks.
  - Wall rebound and panel order.
  - Ring doubling.
  - CPU-only 1 vs 2 points.
