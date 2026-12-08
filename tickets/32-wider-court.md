# 32 — Wider court

Status: todo
Depends on: 18

## Original
The court is drawn much wider for its length than ours, with gentler perspective. The near baseline is wider than the screen, so its sidelines run off both edges.

Measured from recordings, in screen pixels of a 160 px wide screen:

| | Original | Ours now |
|---|---|---|
| Doubles width at the net | ~155 px | ~104 px |
| Doubles width at the far baseline | ~135 px | ~81 px |
| Doubles width at the near baseline | ~175 px (off screen) | ~127 px |
| Far baseline to net, on screen | ~52–56 px | 64 px |
| Width at net ÷ half-court height | ~3.0 | ~1.6 |
| Far baseline width ÷ width at net | ~0.87 | ~0.78 |

## Scope
- Change only how the court is drawn: the constants in `src/projection.ts` (`PXM`, `FAR_S`, `TOP_Y`/`BOT_Y` → `PYM`, and `ZPX` if heights look wrong). The court stays 23.77 × 10.97 m, so physics, AI, reach and hit detection don't change.
- Aim for the original's numbers above: about 175 / 155 / 135 px wide at near baseline / net / far baseline, and a court about 110–115 px long on screen. Tune by eye against the reference screenshots.
- The world image becomes wider than the screen. Add `WORLD_W` next to `WORLD_H` and put `CX` at its centre. `buildCourt`, `buildNet`, the stands, the sideline seats in `drawCrowd` and the night overlay all draw across the full width.
- Until ticket 33 lands, centre the view horizontally (fixed offset), so the near sidelines are cut off. Ideally land 32 and 33 together.
- Check every user of `CX`, `px` and `py`: `render.ts`, the particle spawns in `game.ts`, the line judges' and ball kids' spots, and the court preview in the offline menu.

## Notes
- Sideways running covers about 1.5× more screen pixels per metre. Check that movement doesn't feel twitchy; `runSpeed` stays in m/s.
- Player sprites keep their pixel size here. They change in ticket 34.

## Acceptance
- A side-by-side screenshot against the reference shows the same court proportions.
- All tests pass with no physics or AI changes.
