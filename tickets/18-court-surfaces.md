# 18 — Court surfaces

Status: done
Depends on: —

## Original (ball speed / bounce)
Grass fast/weak, Hard normal/strong, Clay slow/weak, Carpet fastest/normal.

## Scope
- Surface parameters: speed retention on bounce, bounce height, slide distance for players (clay slides further).
- Distinct court colours/textures per surface; clay leaves ball marks.
- Selectable in exhibition (ticket 19).

## Implemented
- `src/courts.ts` `COURTS`. Each court has a `Surface` (`speed` kept on bounce, `bounce` height, player `slide` friction, clay `marks`) and a `CourtLook` (court colour and pattern, apron, surround, lines, backdrop).
  - **CITY HARD:** normal speed, high bounce (×1.08). Flat blue.
  - **GREEN LAWN:** fast (×1.06), low bounce (×0.84). Mowing stripes, tree line.
  - **RED CLAY:** slow (×0.86), low bounce (×0.88), players slide much further (friction ×0.6). Speckled, with ball marks that stay for the point.
  - **INDOOR CARPET:** fastest (×1.12), normal bounce. Dithered purple, dark hall.
- The ball keeps its surface through resets. Court images are built per court and cached.
- Tests in `test/courts.test.ts`.
