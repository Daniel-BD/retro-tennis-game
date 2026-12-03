# 06 — Shot angle by timing, spin curve, incoming spin

Status: todo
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
