# 39 — "NICE!" by the hitter, and a serve marker

Status: done
Depends on: 24

## Original
- **"NICE!"** appears next to the player who made the good shot, over a small orange starburst, and stays there briefly. It is not in the centre of the screen.
- **Serve marker:** before a serve, "1ST" or "2ND" with a small down arrow sits above the server's head.

## Now
"NICE!" and "PERFECT!" are centred banners (`msg`, drawn by `drawMsgs`). "2ND" is a fixed HUD label at the top of the screen.

## Scope
- Messages can optionally anchor to a world position.
  - "NICE!" and "PERFECT!" anchor beside the hitter's head, over a pixel starburst, and follow the camera.
  - Kept on screen near the edges.
  - "SMASH!", score and game banners stay centred.
- Serve marker: "1ST"/"2ND" plus a pixel down arrow above the server's head during `serveReady` and `serveToss`, following the camera. This replaces the fixed HUD "2ND" label.
  - Draw the arrow with pixels if the font has no glyph for it.
  - In doubles, it marks only the server.

## Acceptance
- A sweet-spot hit shows "NICE!" with a starburst next to the hitter.
- At every serve you can see who serves and whether it's the first or second serve, without looking at the HUD.
