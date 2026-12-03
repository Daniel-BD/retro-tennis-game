# 13 — Match format: sets, tie-breaks, side changes

Status: done
Depends on: 12

## Scope
- Options: 1 game, 1 set (first to 6, win by 2), best of 3 sets, optional short sets.
- Tie-break at 6–6 with its serve rotation.
- Side changes on odd games (swap who plays near/far, or keep the human at the bottom like most handheld tennis games and only swap logic; decide).
- Scoreboard shows sets/games/points.

## Implemented
- `src/score.ts` `Score`, pure and tested in `test/score.test.ts`. Formats: ONE GAME, SHORT SET (first to 4, tie-break at 4–4), ONE SET (first to 6), BEST OF 3.
- Tie-break to 7 by 2, with the server rotating after 1 point and then every 2. The deuce/ad side comes from the point total. After a tie-break, the player who received first in it serves first in the next set.
- **Side changes:** decided to keep the human at the bottom at all times, like most handheld tennis games. Ends are not swapped visually, so the near/far logic stays simple. Rotation only affects who serves.
- HUD: games per side, set pips under the names, the point call (blue in a tie-break). Messages for GAME, SET, TIE-BREAK and GAME SET MATCH.
