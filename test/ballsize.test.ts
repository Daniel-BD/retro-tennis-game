import { describe, it, expect } from 'vitest';
import { L } from '../src/config';
import {
  BALL_MAX, BALL_MIN, SEAM_MIN, SEAM_PHASES, ballDiameter, ballRows, shadowRows, shadowWidth, squashRows, stepSize,
} from '../src/ballsprite';

const size = (y: number, z: number) => stepSize(ballDiameter(y, z), 0);

describe('ball size by distance to the camera (ticket 36)', () => {
  it('is 3 px on the ground at the far baseline, 5 px at the near baseline', () => {
    expect(size(0, 0)).toBe(3);
    expect(size(L, 0)).toBe(5);
  });

  it('grows with height, up to 7 px for a high lob on our side', () => {
    expect(size(L * 0.75, 1)).toBeLessThan(size(L * 0.75, 5));
    expect(size(L * 0.75, 6)).toBe(BALL_MAX);
    expect(size(L, 20)).toBe(BALL_MAX);
    expect(size(-3, 0)).toBe(BALL_MIN); // behind the far baseline
  });

  it('grows monotonically toward the camera', () => {
    let prev = 0;
    for (let y = 0; y <= L; y += 0.5) {
      const s = size(y, 0);
      expect(s).toBeGreaterThanOrEqual(prev);
      prev = s;
    }
  });

  it('steps one pixel at a time, without flicker at a size boundary', () => {
    let s = stepSize(4.4, 0);
    expect(s).toBe(4);
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) { s = stepSize(4.5 + (i % 2 ? 0.08 : -0.08), s); seen.add(s); }
    expect([...seen]).toEqual([4]); // jitter around 4.5 keeps the size
    expect(stepSize(4.7, 4)).toBe(5);
    expect(stepSize(4.4, 5)).toBe(5);
    expect(stepSize(4.3, 5)).toBe(4);
  });

  it('pre-draws a round sprite with highlight and shade for each size', () => {
    for (let d = BALL_MIN; d <= BALL_MAX; d++) {
      const rows = ballRows(d);
      expect(rows.length).toBe(d);
      for (const r of rows) expect(r.length).toBe(d);
      const all = rows.join('');
      expect(all).toContain('h');
      expect(all).toContain('l');
      // symmetric outline: round, not a square, from 4 px up
      if (d >= 4) expect(rows[0][0]).toBe('.');
      const mask = rows.map((r) => [...r].map((c) => (c === '.' ? 0 : 1)).join(''));
      expect(mask).toEqual(mask.map((r) => [...r].reverse().join('')));
      expect(mask).toEqual([...mask].reverse());
    }
  });

  it('shadow is a 2-4 px dot, smaller while the ball is high', () => {
    expect(stepSize(shadowWidth(0, 0), 0, 2, 4)).toBe(2);
    expect(stepSize(shadowWidth(L, 0), 0, 2, 4)).toBe(4);
    expect(stepSize(shadowWidth(L, 4), 0, 2, 4)).toBe(3);
    for (let w = 2; w <= 4; w++) expect(shadowRows(w)[0].length).toBe(w);
  });
});

describe('ball seam and bounce squash (ticket 43)', () => {
  const count = (rows: string[], ch: string) => rows.join('').split(ch).length - 1;

  it('shows a seam from 5 px up that turns through its phases; smaller balls and no phase stay plain', () => {
    for (const d of [3, 4]) for (let p = 0; p < SEAM_PHASES; p++) expect(count(ballRows(d, p), 's')).toBe(0);
    for (let d = SEAM_MIN; d <= BALL_MAX; d++) {
      expect(count(ballRows(d), 's')).toBe(0);
      const looks = new Set<string>();
      for (let p = 0; p < SEAM_PHASES; p++) {
        const rows = ballRows(d, p);
        expect(count(rows, 's'), `d=${d} phase=${p}`).toBeGreaterThan(0);
        // same silhouette, highlight and rim: only body pixels become seam
        expect(rows.map((r) => r.replace(/s/g, 'b'))).toEqual(ballRows(d));
        looks.add(rows.join('/'));
      }
      expect(looks.size, `d=${d}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('squashes wider and lower on a bounce', () => {
    for (let d = BALL_MIN; d <= BALL_MAX; d++) {
      const sq = squashRows(d);
      const w = Math.max(...sq.map((r) => r.replace(/^\.+|\.+$/g, '').length));
      expect(w).toBeGreaterThan(d);
      expect(sq.length).toBeLessThan(d);
      expect(count(sq, 'h')).toBeGreaterThan(0);
    }
  });
});
