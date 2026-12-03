import { describe, it, expect, afterEach } from 'vitest';
import { readInput, touchPad, input } from '../src/input';
import { dpadButtons } from '../src/touch';

afterEach(() => {
  touchPad.buttons.fill(false);
  touchPad.latch.fill(false);
  readInput(); // let the pad see every button released
  touchPad.active = false;
  input.twoPlayer = false;
});

describe('touch controls', () => {
  it('maps a thumb position on the d-pad to 8 directions with a dead zone', () => {
    expect(dpadButtons(0, 0, 60)).toEqual([]);
    expect(dpadButtons(5, 3, 60)).toEqual([]);
    expect(dpadButtons(50, 0, 60)).toEqual([15]); // right
    expect(dpadButtons(0, -50, 60)).toEqual([12]); // up
    expect(dpadButtons(-50, 0, 60)).toEqual([14]); // left
    expect(dpadButtons(0, 50, 60)).toEqual([13]); // down
    expect(dpadButtons(40, 40, 60).sort()).toEqual([13, 15]); // down-right
    expect(dpadButtons(-40, -40, 60).sort()).toEqual([12, 14]); // up-left
  });

  it('feeds player 1 like a gamepad: edges for A/B, held d-pad, start and cancel', () => {
    touchPad.active = true;
    touchPad.buttons[1] = true; // A
    touchPad.buttons[15] = true; // right
    let f = readInput();
    expect(f.p[0].aPressed).toBe(true);
    expect(f.p[0].aDown).toBe(true);
    expect(f.p[0].mx).toBe(1);
    expect(f.nav.a).toBe(true);
    expect(f.nav.right).toBe(true);
    f = readInput(); // still held: no new press
    expect(f.p[0].aPressed).toBe(false);
    expect(f.p[0].aDown).toBe(true);
    touchPad.buttons[1] = false;
    touchPad.buttons[0] = true; // B
    touchPad.buttons[8] = true; // cancel
    touchPad.buttons[9] = true; // start
    f = readInput();
    expect(f.p[0].bPressed).toBe(true);
    expect(f.p[0].cancel).toBe(true);
    expect(f.nav.start).toBe(true);
  });

  it('the A+B button presses both in the same frame (flat / smash)', () => {
    touchPad.active = true;
    touchPad.buttons[0] = touchPad.buttons[1] = true;
    const f = readInput();
    expect(f.p[0].aPressed && f.p[0].bPressed).toBe(true);
  });

  it('a tap shorter than a frame still counts once', () => {
    touchPad.active = true;
    touchPad.latch[9] = true; // pressed and released before the frame
    expect(readInput().nav.start).toBe(true);
    expect(readInput().nav.start).toBe(false);
  });

  it('stays on player 1 in a 2P match', () => {
    touchPad.active = true;
    input.twoPlayer = true;
    touchPad.buttons[1] = true;
    const f = readInput();
    expect(f.p[0].aPressed).toBe(true);
    expect(f.p[1].aPressed).toBe(false);
  });
});
