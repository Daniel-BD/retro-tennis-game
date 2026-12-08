import { describe, it, expect } from 'vitest';
import { BALL_MAX, BALL_MIN, ghostSize, streakStamps, trailDot } from '../src/ballsprite';

describe('ball ghost and power-shot streak (ticket 37)', () => {
  it('ghost is one size smaller than the ball, never below the smallest ball', () => {
    expect(ghostSize(5)).toBe(4);
    expect(ghostSize(BALL_MAX)).toBe(BALL_MAX - 1);
    expect(ghostSize(BALL_MIN)).toBe(BALL_MIN);
  });

  it('dotted trail dots grow with the ball', () => {
    expect(trailDot(3)).toBe(1);
    expect(trailDot(5)).toBe(2);
    expect(trailDot(7)).toBe(3);
  });

  it('streak is continuous, ball-wide at the head and 1 px at the tail', () => {
    const path = [{ x: 50, y: 50 }, { x: 46, y: 40 }, { x: 40, y: 30 }];
    for (const d of [3, 5, 7]) {
      const st = streakStamps(path, d);
      expect(st[0]).toMatchObject({ x: 50, y: 50, w: d });
      expect(st[st.length - 1]).toMatchObject({ x: 40, y: 30, w: 1 });
      for (let i = 1; i < st.length; i++) {
        // no gaps: each stamp touches the previous one
        expect(Math.max(Math.abs(st[i].x - st[i - 1].x), Math.abs(st[i].y - st[i - 1].y))).toBeLessThanOrEqual(1);
        expect(st[i].w).toBeLessThanOrEqual(st[i - 1].w); // tapers, never widens
      }
    }
  });

  it('draws nothing for a trail shorter than a pixel', () => {
    expect(streakStamps([{ x: 10, y: 10 }], 5)).toEqual([]);
    expect(streakStamps([{ x: 10, y: 10 }, { x: 10.3, y: 10.4 }], 5)).toEqual([]);
  });
});
