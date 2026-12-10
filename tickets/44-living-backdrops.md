# 44 — Living backdrops and bumpers

Status: done
Depends on: 26, 43

## Ask
Carry on the animation pass (tickets 42, 43) with what was still static: the backdrops behind the themed courts and the Bumper Depot bumpers.

## Before
- **Backdrops:** one image per court, baked once. Trees, sea, city, snow and warehouse never moved. City windows were fixed dots.
- **Bumpers:** an orange block that turned white while `flash` ran.
- **Crowd courts:** already live (ticket 43).

## Implemented
- **`src/scenery.ts`:** pure helpers that place everything as a function of `game.time` (`sway`, `leaf`, `whitecap`, `drift`, `windowLit`, `forklift`, `flake`, `blink`, `bumperLook`). No state, so replays and online peers show the same scenery, and nothing touches the simulation's random numbers.
- **Renderer:** `drawStands` now bakes only what never moves. A layout per backdrop (`scenery()`, cached) is shared with the live layer `drawScenery`.
  - It runs once over the court image ('back').
  - It runs again after the night overlay ('glow'), so city lights shine through the dark.
- **Green Lawn:**
  - The upper crowns sway a pixel in a breeze whose gusts roll along the row.
  - Each tree has a shaded side so neighbours read apart.
  - A hedge line and trunks sit along the bottom, and now and then a leaf blows down.
- **Sunny Beach:**
  - Whitecaps swell and break, drifting with the point's wind.
  - The sun glitters on the water.
  - A sailboat is pushed along by the wind, and a gull flaps the other way.
- **Rooftop Night:**
  - There are stars.
  - Each window goes on and off now and then, about half lit at any time.
  - Red warning lights blink on masts on the tallest towers, and a plane crosses high up.
  - All of these are drawn above the night overlay.
- **Frozen Lake:**
  - Snow lies on the pine branches and snow falls in the backdrop.
  - A light snowfall (28 flakes) drifts across the whole view, under the HUD.
- **Bumper Depot:**
  - Shelving stands behind the crate stacks, and warning beacons blink on top of some stacks.
  - A forklift drives along the bottom of the backdrop: out with a crate, back empty, stopping at each end with the forks raised.
- **Bumpers:** redrawn as pinball bumpers with a cap, body and metal rim.
  - While idle, four rim lights chase round.
  - On a hit they flash white and the cap sinks a pixel.
  - A yellow ring spreads across the floor and thins out.
  - The flash time is `BUMP_FLASH` in `config.ts`, shared by game and renderer.
- **Crowd:** while it cheers, a camera flash pops here and there.

## Tests
- `test/scenery.test.ts`:
  - `hash` is repeatable and spread evenly.
  - `wrap` and `blink` duty.
  - Crowns lean at most a pixel, both ways.
  - Leaves stay in the strip and fall only part of the time.
  - Whitecaps swell and break and follow the wind.
  - `drift` enters and leaves beyond both edges.
  - About half the windows are lit, and they switch.
  - The forklift stays in the strip, turns round, stops, and goes out loaded and back empty.
  - Snowflakes stay in their area and keep falling.
  - Bumper lights chase while idle; a hit flashes, presses and spreads a growing ring.
- Checked visually in the running game on every court with Playwright: backdrop strips over time, the bumper hit sequence zoomed in, and full-screen rallies.
