# 06 — Shot angle by timing, spin curve, incoming spin

Status: done
Depends on: 05

## Original
D-pad sets direction. A GameFAQs guide notes slice curves the ball inward and topspin outward, with curve strength from the Spin stat.

## Scope
- Early contact (ball further in front) pulls the shot cross-court; late contact pushes it down the line. D-pad still dominates; timing adds a small offset.
- Spin curve in flight: slice bends inward, topspin outward (strength from a tuning value, later from the Spin stat in ticket 15). Replace the current ad-hoc slice curve.
- Incoming spin affects the return: low slice is harder to hit hard (speed penalty), heavy topspin kicks high (harder to control).
- Visual: curve should be readable on the 160 px screen.

## Acceptance
- Two shots with the same d-pad input land in noticeably different places depending on contact timing.
- Slice and topspin bend in opposite directions.

## Implemented
- Timing = ball depth relative to the body at contact. Early pulls cross-court and late pushes down the line, by up to `timingAngle` (1.6 m), always kept inside the lines.
- Curve: topspin bends toward the sideline (`topCurve`), slice toward the middle (`sliceCurve`), both scaled by charge. `solveShot` compensates, so the landing point still matches the aim.
- Incoming spin: a low slice (contact < 0.6 m) costs 15 % speed. A heavy kicking topspin (power > 0.5, contact > 1.3 m) adds ±0.7 m of aim scatter.
- Measured: the same input lands at x = -1.35 (early), 0.21 (on time) and 1.81 (late).
