# 16 — Sprite sheet pipeline

Status: done
Depends on: —

## Scope
- Move from hand-written pixel strings to PNG sprite sheets (Aseprite or similar) with a small JSON frame map.
- Palette swapping at load time (one sheet, many colourways), following GBC's 4-colour-per-sprite style.
- Animations: idle, run (4 frames), slide, charge, forehand, backhand, volley, smash, serve, lunge, victory, defeat.
- Keep the procedural racket or bake it into frames (decide).

## Implemented
- `npm run sprites` (`scripts/bake-sprites.ts`, plain Node with no dependencies) bakes `src/assets/players.png` (192×192) and `players.json`.
  - Frames are 16×24 with a foot anchor at (8, 23).
  - Rows: 2 facings × 4 head styles (cap, spiky, bun, band). Columns: idle, run0–3, slide, crouch, lunge, jump, victory0–1, defeat.
  - The JSON maps frame names to positions, body offset, hand and shoulder rows, plus animations and key colours.
- **Palette swapping:** the PNG uses fixed key colours, one per role (outline, cap, hair, skin, shirt, stripe, shorts, shoes, legs). `src/spritesheet.ts` loads it once and recolours each frame per character, cached. Mirrored copies are used for left-handers.
- **From now on the PNG is the source of truth:** edit it in Aseprite, keeping the key colours. The bake script is only needed to regenerate the starting art.
- **Decision:** the racket stays procedural. It rotates smoothly through every swing, which would need many extra frames if baked.
