# 31 — Flat net

Status: done
Depends on: 08

## Original
The net's top band is a straight horizontal line from post to post.

## Now
`netHeightAt` (`src/config.ts`) makes the net 0.914 m in the middle and 1.07 m at the posts, so the drawn tape dips toward the centre.

## Scope
- The net is `NET_H` (0.914 m) across its whole width, in physics and drawing.
  - `netHeightAt` returns `NET_H` everywhere (or is replaced by `NET_H` at its call sites: `ball.ts` net collision, `ball.ts` net-clearance check, `buildNet` in `render.ts`).
  - `NET_POST_H` becomes purely visual: posts end level with the tape or one pixel above it.
- `buildNet` draws the tape as one straight row and a mesh of constant height.
- Online play needs nothing extra: both peers run the same code.

## Tests
- The existing physics test that uses `netHeightAt(0)` keeps passing.
- New: a ball crossing near a post at 1.0 m clears the net. It used to clip the higher tape.

## Acceptance
- The net tape is a single straight row of pixels.
- A ball that visibly clears the tape never hits the net, and one that visibly hits it never passes.

## Implemented
- `netHeightAt` and `NET_POST_H` are removed. Net collision and `solveShot`'s clearance check use `NET_H` everywhere.
- `buildNet` draws the tape as one straight row with a constant-height mesh. The posts end one pixel above the tape.
- Tests: a ball near the post at 1.0 m clears the net, and a ball just under/over `NET_H` hits/clears the same in the middle and by the post.
