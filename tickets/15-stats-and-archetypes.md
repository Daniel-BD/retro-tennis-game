# 15 — Stats and archetypes

Status: done
Depends on: 06

## Original
Four stats: Speed, Power, Spin, Control. Character types: All-Around, Power, Speed, Technique, Tricky.

## Scope
- Per-character stats map onto tuning values:
  - Speed → run speed, acceleration, slide distance
  - Power → shot speed ranges, smash speed, serve speed
  - Spin → topspin dip/kick and slice curve/skid strength
  - Control → aim precision, sweet-spot size, error margin
- Archetype presets; Tricky = extra curve/odd bounces.
- Debug: switch character stats live from the tuning panel.

## Implemented
- `src/characters.ts`: stats 1–5 map to ×0.85–1.15 (`statMul`). A player's `mod` is set by `Player.setChar()`.
  - **Speed:** top speed, acceleration and reverse acceleration. Braking friction is ×(2−speed), so fast characters slide further.
  - **Power:** groundstroke, volley, smash and serve speeds.
  - **Spin:** topspin dip (gravity), curve strength, and how much the first bounce kicks (topspin) or skids (slice).
  - **Control:** all aim scatter ×(2−control), and the sweet spot widens by (control−1) m inside and ×1.5 outside.
  - **Tricky:** curve ×1.3, plus a random sideways kick on the first bounce.
- Dev tuning panel (T): pick a character per side and drag its four stats live in the running match.
- Tests in `test/stats.test.ts`.
