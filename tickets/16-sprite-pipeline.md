# 16 — Sprite sheet pipeline

Status: todo
Depends on: —

## Scope
- Move from hand-written pixel strings to PNG sprite sheets (Aseprite or similar) with a small JSON frame map.
- Palette swapping at load time (one sheet, many colourways), following GBC's 4-colour-per-sprite style.
- Animations: idle, run (4 frames), slide, charge, forehand, backhand, volley, smash, serve, lunge, victory, defeat.
- Keep the procedural racket or bake it into frames (decide).
