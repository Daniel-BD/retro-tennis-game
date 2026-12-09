import { describe, it, expect } from 'vitest';
import meta from '../src/assets/players.json';
import { HEAD_STYLES } from '../src/characters';

const POSES = [
  'idle', 'run0', 'run1', 'run2', 'run3', 'slide', 'crouch', 'lunge', 'jump', 'victory0', 'victory1', 'defeat', 'getup', 'hit', 'dive', 'down',
];
const FLAT = ['dive', 'down'];

describe('player sprite sheet (#34)', () => {
  it('uses the larger handheld-sized frame with the anchor at the bottom centre', () => {
    expect(meta.frameW).toBe(32); // wide enough for a body lying flat (#40)
    expect(meta.frameH).toBe(32);
    expect(meta.anchor).toEqual({ x: 16, y: 31 });
  });

  it('has every pose for every head style and facing, with the hands inside the frame', () => {
    for (const facing of ['back', 'front'])
      for (const style of HEAD_STYLES)
        for (const pose of POSES) {
          const f = (meta.frames as Record<string, (typeof meta.frames)['back/cap/idle']>)[`${facing}/${style}/${pose}`];
          expect(f, `${facing}/${style}/${pose}`).toBeDefined();
          for (const x of [f.fhX, f.bhX, f.handUp.x]) {
            expect(f.bodyX + x).toBeGreaterThanOrEqual(0);
            expect(f.bodyX + x).toBeLessThan(meta.frameW);
          }
          for (const y of [f.hand, f.shoulder, f.handUp.y]) {
            expect(f.bodyY + y).toBeGreaterThanOrEqual(0);
            expect(f.bodyY + y).toBeLessThan(meta.frameH);
          }
          // the hands are at the sides of the body, forehand and backhand on opposite sides
          if (FLAT.includes(pose)) continue; // a dive has one hand, out in front
          expect(Math.sign(f.fhX - (f.bodyW - 1) / 2)).toBe(-Math.sign(f.bhX - (f.bodyW - 1) / 2));
        }
  });

  it('has a big head: about half the standing height', () => {
    const f = meta.frames['back/cap/idle'];
    const height = meta.anchor.y - f.bodyY; // head top down to the soles
    expect(height).toBeGreaterThanOrEqual(21);
    expect(height).toBeLessThanOrEqual(24);
    expect(11 / height).toBeGreaterThan(0.45); // heads are 11 rows tall
  });
});
