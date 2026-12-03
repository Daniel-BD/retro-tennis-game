# 03 — Volleys at the net

Status: done
Depends on: 01

## Original
Pressing A or B near the net hits a **volley** that returns the ball immediately.

## Scope
- When the player is within ~4 m of the net and the ball hasn't bounced, the shot becomes a volley.
- Volley: very short swing animation (punch), no backswing, fast but low-margin, flatter trajectory, less charge effect.
- Volley zone can be slightly larger (reflex reach) but power is capped.
- A drop volley (B→A at the net) should die quickly.
- Sound/visual distinct from groundstrokes.

## Acceptance
- Rushing the net and pressing A/B produces punchy volleys that feel quicker than baseline shots.
- Lobs over a net-rushing player are a valid counter.

## Implemented
- Volley = topspin, slice or flat hit before the bounce within `volleyZone` (4.5 m) of the net. Lobs stay lobs, A+B on a high ball still smashes.
- Speed `volleySpeedMin/Max` with charge counting only 0.3–0.8, gravity ×1.15, small aim scatter, short freeze, its own sound.
- Reach is ×`volleyReachMul` in the zone. The swing is a short punch that recovers about twice as fast.
- Drop volley (B→A at the net) lands about 1.4 m past the net at 80 % drop speed.
