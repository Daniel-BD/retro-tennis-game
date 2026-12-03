# 23 — Chiptune music and more sound

Status: done
Depends on: 12

## Scope
- Original chiptune tracks: title, menu, match, victory, defeat (WebAudio sequencer with square/triangle/noise channels, GBC-style).
- More SFX: distinct hit sounds per shot type, crowd cheer/groan, umpire calls (beeps or simple synthesized "voice"), net cord.
- Volume settings (ticket 14).

## Implemented

- `src/music.ts` is a step sequencer with two pulse channels (real 12.5/25/50 % duty waves), a triangle bass and a noise/kick drum channel. Notes are scheduled ahead on the audio clock.
- Five original tracks, written as note strings: title (bouncy C major), menu (relaxed F major), match (light A minor groove), and one-shot victory and defeat jingles.
- Each scene declares its track. The stack switches with a short fade, and menus default to 'menu'. Match music ducks during rallies so the ball sounds lead.
- New SFX:
  - A distinct hit sound per shot type (topspin, slice, flat, lob, drop, plus the existing volley and smash).
  - Crowd cheers that scale with rally length and aces, and a groan when a long rally ends on an error.
  - Synthesized umpire calls: "OUT", "FAULT", "LET", "GAME" and "DEUCE". The voice is a buzz through vowel formant filters.
- Everything plays through the sfx/music volume buses from ticket 14.
- `test/music.test.ts` checks note-to-pitch conversion and that every track's channels line up and contain valid tokens.
