# 19 — Exhibition mode

Status: done
Depends on: 11, 12, 13, 17, 18

## Original
Pick both characters, the court, computer difficulty, and singles or doubles.

## Scope
- Menu flow: players → characters → court → difficulty → match length → play.
- Singles first; doubles option enabled once ticket 21 lands.

## Implemented
- `ExhibitionScene` replaces quick match on the main menu. Options: mode (1P vs CPU, 2P vs), your character, opponent (RANDOM or a chosen one, plus hand), court (with a preview and surface summary), CPU level (disabled in 2P), match format, then PLAY.
- All choices are saved (`save.exh`, `lastChar`, `cpuLevel`, `lastFormat`).
- The doubles mode is added to this menu by ticket 21.
