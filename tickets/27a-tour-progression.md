# 27a — Tour: progression data and save

Status: done
Parent: 27

- `src/tour.ts`: pure tour logic with no rendering.
  - Rank ladder (6 exams), rivals, formats, courts and CPU levels.
  - The tour player's stats (start at 2, grow with XP to 5).
  - Neglect decay after each exam.
  - Rewards: rank-ups, lob/drop lessons, character unlocks.
- Saved in `save.tour`. Older saves migrate by filling in defaults.
