# 14 — Save data and settings

Status: done
Depends on: 12

## Scope
- localStorage save with a version number and migration.
- Settings: key remapping, gamepad mapping, music/SFX volume, screen scale (auto / integer), optional GBC colour filter, charge mode (from ticket 02).
- Store unlocks and tour progress (tickets 25–27).

## Implemented
- `src/save.ts`: `SaveData` v2 in localStorage key `pixel-ace-save`, with `migrate()` (v1 loose keys and old single binding → v2 solo/p1/p2 bindings). Defaults fill new fields. Tested in `test/save.test.ts`.
- Settings menu: SFX and music volume (separate gain buses), screen scale (auto or 1–6×), LCD grid filter, charge mode (double tap / press early), pad layout (Nintendo or Xbox face buttons), and per-player key remapping (1 player, 2P P1, 2P P2) with reset.
- The save also holds the CPU level, last format, unlocks, tour progress and records, used by tickets 19–27.
