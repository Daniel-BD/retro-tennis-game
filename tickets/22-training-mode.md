# 22 — Training mode (ball machine)

Status: done
Depends on: 12

## Scope
- Ball machine on the far side feeding chosen shots (topspin, slice, lob, short, wide) at chosen speed and rate.
- Target zones on the court with hit counter.
- Doubles as the main feel-tuning tool alongside the tuning panel.

## Implemented
- Main menu → TRAINING: your exhibition character and court, a ball machine in place of the far player (`src/training.ts`).
- **Feeds:** TOPSPIN, SLICE, FLAT, LOB, SHORT, WIDE, MIX. Speed SLOW/MEDIUM/FAST (machine charge), rate 2.4 / 1.8 / 1.3 s. All of these change live in the pause menu.
- The machine shoots through the normal `Game.hit()`, so its balls have real spin, trails and the smash star on lobs.
- **Targets:** two deep corners and a drop zone near the net. They flash and say "TARGET!" when hit. The HUD shows balls fed, returns in, and target hits.
- No scoring: training replaces the point rules. Misses, nets and outs just end the ball and the next feed comes.
- Together with the dev tuning panel (`?dev`), this is the feel-tuning sandbox. Tests in `test/training.test.ts`.
