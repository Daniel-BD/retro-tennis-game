# Tickets

One markdown file per ticket, numbered in the suggested build order. Each ticket starts with a small header:

```
Status: todo | doing | done | blocked
Depends on: (ticket numbers)
```

Update `Status` when work starts and when it's done, and reference the ticket number in the commit message (e.g. `#01 A+B flat shot`).
"Original" sections describe how Mario Tennis (GBC) did it, as reference for feel. Everything we make (characters, courts, names, art, music) must be our own designs.

## Index

| # | Ticket | Status |
|---|---|---|
| 01 | [A+B flat shot and smash](01-ab-flat-shot-and-smash.md) | done |
| 02 | [Double-tap charging and cancel](02-double-tap-charge-and-cancel.md) | done |
| 03 | [Volleys at the net](03-volleys.md) | done |
| 04 | [Trajectory colours for every shot](04-trajectory-colors.md) | done |
| 05 | [Stretch shots and sweet spot](05-stretch-and-sweet-spot.md) | done |
| 06 | [Shot angle by timing, spin curve, incoming spin](06-angle-and-spin.md) | done |
| 07 | [Serve variety, aim, speed readout, lets](07-serve-variety.md) | done |
| 08 | [Automated tests for physics and rules](08-rules-tests.md) | done |
| 09 | [Deploy to GitHub Pages](09-deploy-github-pages.md) | done |
| 10 | [Real rally AI](10-rally-ai.md) | done |
| 11 | [AI difficulty levels](11-ai-difficulty.md) | done |
| 12 | [Scene system, title, menus, pause, results](12-scenes-and-menus.md) | done |
| 13 | [Match format: sets, tie-breaks, side changes](13-match-format.md) | done |
| 14 | [Save data and settings](14-save-and-settings.md) | done |
| 15 | [Stats and archetypes](15-stats-and-archetypes.md) | done |
| 16 | [Sprite sheet pipeline](16-sprite-pipeline.md) | done |
| 17 | [Character roster and select screen](17-character-roster.md) | done |
| 18 | [Court surfaces](18-court-surfaces.md) | done |
| 19 | [Exhibition mode](19-exhibition-mode.md) | done |
| 20 | [Local two-player](20-local-2p.md) | removed |
| 21 | [Doubles](21-doubles.md) | done |
| 22 | [Training mode (ball machine)](22-training-mode.md) | removed |
| 23 | [Chiptune music and more sound](23-music-and-sfx.md) | done |
| 24 | [Match presentation polish](24-match-presentation.md) | done |
| 25 | [Mini-games](25-mini-games.md) | removed |
| 26 | [Themed courts](26-themed-courts.md) | done |
| 27 | [Tour (story) mode](27-tour-mode.md) | removed |
| 28 | [Touch controls](28-touch-controls.md) | done |
| 29 | [Online multiplayer](29-online-multiplayer.md) | done |
| 30 | [Charge blink](30-charge-blink.md) | done |
| 31 | [Flat net](31-flat-net.md) | done |
| 32 | [Wider court](32-wider-court.md) | done |
| 33 | [Zoomed camera that pans both ways](33-zoomed-camera.md) | done |
| 34 | [Player sprites in handheld proportions](34-handheld-sprite-proportions.md) | done |
| 35 | [Bigger rackets](35-bigger-rackets.md) | done |
| 36 | [Ball size by distance to the camera](36-ball-size-by-distance.md) | done |
| 37 | [Ball ghost image and power-shot streak](37-ball-ghost-and-power-streak.md) | done |
| 38 | [Hit and bounce markers](38-hit-and-bounce-markers.md) | done |
| 39 | ["NICE!" by the hitter, and a serve marker](39-nice-popup-and-serve-marker.md) | done |
| 40 | [Dive for out-of-reach balls](40-dive.md) | done |
| 41 | [Getting hit by the ball](41-body-hit.md) | done |
| 42 | [Player animation pass: more frames, jumps with a landing glide](42-player-animation-pass.md) | done |
| 43 | [Ball kids, line judges, crowd and ball animation](43-court-life-animation.md) | done |
| 44 | [Living backdrops and bumpers](44-living-backdrops.md) | done |
| 45 | [Eight-way facing, a real backhand and the dive glide](45-eight-way-facing.md) | done |
| 46 | [Profile strokes and smash](46-profile-strokes-and-smash.md) | done |

## Research sources
- https://www.mariowiki.com/Mario_Tennis_(Game_Boy_Color) (controls, shot types, courts, modes, from the manual)
- https://strategywiki.org/wiki/Mario_Tennis_(Game_Boy_Color)/Controls
- https://mario.fandom.com/wiki/Mario_Tennis_(Game_Boy_Color)
- https://gamefaqs.gamespot.com/gbc/375072-mario-tennis/faqs/9404 (spin curve behaviour)
