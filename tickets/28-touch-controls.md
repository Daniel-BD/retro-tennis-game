# 28 — Touch controls

Status: done
Depends on: 12

## Scope
- On-screen d-pad and A/B (and A+B) buttons for phones/tablets, shown only on touch devices.
- Portrait layout: screen on top, controls below, like a handheld.

## Implemented

- `src/touch.ts` builds on-screen controls:
  - An 8-way d-pad you can slide your thumb across, with a dead zone.
  - Round A and B buttons, plus an A+B pill that presses both in the same frame (flat / smash).
  - CANCEL and START.
  - Multi-touch (one pointer per control), a short vibration on press where supported, and no scrolling, zooming or long-press menu.
- They write into `touchPad` (in `src/input.ts`), which `readInput` treats like a gamepad for player 1, with standard button indices. It works for both menus (with auto-repeat) and play.
- Quick taps are latched until the next input read, so a tap shorter than one frame still counts.
- Shown only on coarse-pointer / touch devices. `?touch` forces the controls on and `?touch=0` forces them off.
- Layout:
  - **Portrait** (handheld): the screen on top scales to fill the width at any scale; controls sit below and the keyboard legend is hidden.
  - **Landscape**: d-pad left of the screen, face buttons right, CANCEL / START in the bottom corners. Safe-area insets are respected.
- `test/touch.test.ts` covers d-pad sectors, edges vs. held buttons, A+B in one frame, latched quick taps, and touch staying on P1 in 2P matches. Checked in the browser at 375×812 and 812×375: START and the d-pad drive the menus.
