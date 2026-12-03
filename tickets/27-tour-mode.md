# 27 — Tour (story) mode

Status: done
Depends on: 15, 17, 19, 21, 22, 25

## Original (for reference)
RPG-style story at a tennis academy: ranks Junior → Senior → Varsity → travelling team → island tournament, then a final boss match. Training exercises with coaches raise stats; neglected stats decay. Singles or doubles, switchable. Lob and drop shots are learned during the story.

## Scope (our own version)
- Small top-down overworld (academy) with NPCs, dialogue, coaches.
- Rank ladder of matches and tournaments; rival characters.
- Training exercises (reuse mini-game/training tech) that give XP to Speed/Power/Spin/Control.
- Shot unlocks (lob/drop) as story rewards.
- Save progress (ticket 14).
This is the largest ticket; split it into sub-tickets before starting.

## Implemented

Split into sub-tickets [27a](27a-tour-progression.md) (progression and save), [27b](27b-tour-academy.md) (academy overworld and dialogue), [27c](27c-tour-drills.md) (drills and XP), [27d](27d-tour-matches.md) (exams, lessons, boss) and [27e](27e-tour-tests.md) (tests).

- **TOUR** is the first entry in the main menu. First visit: choose a look (any unlocked character and hand). Everyone starts with 2 in every stat.
- **Seaside Academy** is a one-screen top-down map:
  - Walk with the d-pad, A talks to whoever has a ! over them, START/B offers to leave. Progress is saved continuously.
  - **Coach Ada** offers four drills, one per stat: SPEED = Panel Wall, POWER = Star Smash, SPIN = Sky Rings, CONTROL = Target Rush.
  - **Registrar Mo** books the next rank exam, or a friendly match (singles or doubles, no progress).
  - **Kaito** gives tips that change with your rank. The **notice board** shows rank, stats, known shots and the next exam.
- **Growth and decay**:
  - Drill XP = score / 100 (1..10). Each 10 XP adds +0.5 to the stat, up to 5.
  - After every exam, pass or fail, any stat not trained since the last exam loses 3 XP.
- **Rank ladder**:

  | Exam | Opponent | Format and court |
  |---|---|---|
  | JUNIOR | Kaito | one game, hard |
  | SENIOR | Olga | short set, clay |
  | VARSITY | Bruno + Finn, with partner Mei | doubles, grass |
  | TRAVEL TEAM | Bruno | PRO, carpet |
  | ISLAND CUP | Nova | beach, with wind |
  | FINAL | the boss Zed (boosted stats, ACE) | one set, rooftop night |

- **Shot lessons**: the lob is learned by passing JUNIOR and the drop shot by passing SENIOR. Until then those inputs do nothing in tour matches (`Player.canLob` / `canDrop`).
- **Unlocks**: winning the Island Cup unlocks Nova and the final unlocks Zed for exhibition. Reaching stage 3 opens the Rooftop court. Tour matches may use courts that are still locked elsewhere.
- `test/tour.test.ts` covers XP and stat curves, decay, exam rewards in order, exam data, the tour character, save migration, locked lob input and academy map reachability. Also played through in the browser: pick a look, intro, drill → XP, exam → rank-up and lesson.
