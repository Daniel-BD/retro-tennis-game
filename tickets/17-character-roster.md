# 17 — Character roster and select screen

Status: done
Depends on: 15, 16, 12

## Scope
- 6–8 original characters (our own names/designs), at least one per archetype.
- Character select screen showing stats bars and a portrait.
- Left-handed option for any character (mirror forehand side; original allowed this).
- Per-character victory/defeat animations and a short sound.

## Implemented
- **Roster** (all original): ROSA (all-around), KAITO and FINN (speed), BRUNO and OLGA (power), MEI and NOVA (technique), ZED (tricky). NOVA and ZED are locked until unlocked through the tour (ticket 27).
- **`CharSelectScene`:** a 4×2 grid of 2× portraits with name, archetype and colour-coded stat bars. Locked characters show as silhouettes. After choosing, pick a hand (LEFT/RIGHT). Supports 2 players choosing in turn.
- **Left-handed:** mirrors `fhSign` (forehand side in gameplay and the AI) and mirrors sprite and racket.
- **Victory/defeat:** at the end of a match the winner jumps with the racket raised (2-frame loop) and the loser slumps. Each character has its own victory jingle.
