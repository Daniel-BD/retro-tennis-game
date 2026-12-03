# 12 — Scene system, title, menus, pause, results

Status: done
Depends on: —

## Scope
- Simple scene stack (title → menu → match → results) replacing the single global game loop.
- Title screen with logo for our own game name (decide the final name).
- Menus in pixel font, d-pad + A/B navigation, keyboard and gamepad.
- Pause with Start (Enter/Esc): resume, restart, quit to menu.
- Results screen with match stats (winners, errors, aces, fastest serve).
- Move debug keys (H, R, T) behind a dev flag or into the pause menu.

## Implemented
- Name: **PIXEL ACE**. The repo stays `retro-tennis-game`.
- `src/ui.ts`: `Stack` scene stack (overlay scenes draw over the one below), `Menu` list widget (up/down select, left/right change, A confirm, disabled items skipped), panels, scrolling backdrop.
- `src/scenes.ts`:
  - Title, then the main menu. Modes register via `MODES` in `src/modes.ts`.
  - Quick match setup, then the match.
  - Pause (Start: resume, restart, settings, quit). In dev it also has hitbox and tuning toggles.
  - Results: winner, set scores, points, winners, errors, aces, double faults, top serve, longest rally.
- `src/input.ts`: `readInput()` returns both player controllers plus menu `nav` (key repeat on the keyboard, auto-repeat on the pad d-pad). Start is Enter/Esc or pad Start.
- Dev keys (T, H) only work in `npm run dev` or with `?dev` in the URL. M mute always works. R and L are replaced by pause → restart and the CPU option in match setup.
