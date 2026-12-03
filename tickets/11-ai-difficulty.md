# 11 — AI difficulty levels

Status: done
Depends on: 10

## Original
Exhibition mode lets you choose the computer's difficulty.

## Scope
- 3–4 levels via parameters: reaction delay, movement speed factor, read accuracy, charge usage, error rate, aggression.
- Selectable in menus (ticket 12); temporary dev toggle until then.

## Implemented
- `LEVELS` in `src/ai.ts`: ROOKIE, AMATEUR, PRO, ACE. Each sets reaction, speed, read error, charge use, late presses, aggression, net rush, smash use, flat use and serve error.
- The dev toggle **L** cycles the level, saved in localStorage. Default is AMATEUR. The menus in ticket 12 will replace it.
