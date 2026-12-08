# 32 — Wider court

Status: done
Depends on: 18

## Original
The court is drawn much wider for its length than ours, with gentler perspective. The near baseline is wider than the screen, so its sidelines run off both edges.

Measured on a native 160 × 144 frame of the original. The first estimates in this ticket came from a scaled video frame and overstated the widths; these replace them.

| | Original | Before | After |
|---|---|---|---|
| Doubles width at the near baseline | ~153 px | ~127 px | 154 px |
| Doubles width at the net | ~143 px | ~104 px | 142 px |
| Doubles width at the far baseline | ~130 px | ~81 px | 130 px |
| Far baseline to net | ~59 px | 64 px | 59 px |
| Net to near baseline | ~65 px | 64 px | 65 px |
| Net height | ~11 px | ~6 px | ~11 px |

## Scope
- Change only how the court is drawn: the constants in `src/projection.ts` (`PXM`, `FAR_S`, `TOP_Y`/`BOT_Y` → `PYM`, and `ZPX` if heights look wrong). The court stays 23.77 × 10.97 m, so physics, AI, reach and hit detection don't change.
- Aim for the original's numbers above. Tune by eye against the reference screenshots.
- The world image becomes wider than the screen. Add `WORLD_W` next to `WORLD_H` and put `CX` at its centre. `buildCourt`, `buildNet`, the stands, the sideline seats in `drawCrowd` and the night overlay all draw across the full width.
- Until ticket 33 lands, centre the view horizontally (fixed offset), so the near sidelines are cut off. Ideally land 32 and 33 together.
- Check every user of `CX`, `px` and `py`: `render.ts`, the particle spawns in `game.ts`, the line judges' and ball kids' spots, and the court preview in the offline menu.

## Notes
- Sideways running covers about 1.5× more screen pixels per metre. Check that movement doesn't feel twitchy; `runSpeed` stays in m/s.
- Player sprites keep their pixel size here. They change in ticket 34.

## Acceptance
- A side-by-side screenshot against the reference shows the same court proportions.
- All tests pass with no physics or AI changes.

## Implemented
- `src/projection.ts`: `PXM` 14, `FAR_S` 0.844, `ZPX` 12.5, far baseline at row 36 and near baseline at row 160. Rows per metre now follow the same scale as widths (`yToRow` is the integral of `sAt`, `rowToY` its inverse), so the near half is a bit longer than the far half, as in the original.
- `WORLD_W` = 288 and `WORLD_H` = 190 in `src/config.ts`; `CX` is the world image's centre. The court, stands, side seats, net and night overlay are drawn across the full width.
- `render()` draws the world with a sideways offset `CAM_X`, fixed on the centre until ticket 33 makes it follow play. The HUD is unaffected.
- The offline menu's court preview draws its own small court (`drawCourtPreview`). Shrinking the wider court image dropped most of its one-pixel lines.
- No physics or AI changes; all tests pass.
- Until ticket 33: players near or past the doubles sidelines can be partly off screen.
