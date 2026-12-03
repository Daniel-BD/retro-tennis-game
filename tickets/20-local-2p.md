# 20 — Local two-player

Status: done
Depends on: 12

## Scope
- Two humans on one machine: split keyboard (WASD + F/G vs arrows + ,/. for example) and/or two gamepads.
- Far-side player controls: decide whether up/down are inverted for the far player.
- Replaces the original's link-cable play.

## Implemented
- Exhibition mode "2P VS": P1 plays the near side, P2 the far side. The results screen says "P1 WINS" or "P2 WINS".
- **Split keyboard:** P1 uses WASD + G (A) / F (B) / Q (cancel) / Esc or Tab (start). P2 uses the arrows + . (A) / , (B) / - or / (cancel) / Enter (start). Both are remappable under Settings → Controls.
- **Gamepads:** in a 2P match the first pad is P1 and the second is P2. In 1P every pad controls you.
- The stack switches to split bindings automatically while a 2P match or its pause menu is on top, and back to the solo set in menus.
- **Decision:** the far player's controls are screen-relative, not inverted. Up moves up the screen for both players and aiming follows the screen too, which is what single-screen 2P games usually do.
