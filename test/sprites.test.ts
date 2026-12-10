import { describe, it, expect } from 'vitest';
import meta from '../src/assets/players.json';
import { HEAD_STYLES } from '../src/characters';

const POSES = [
  'idle0', 'idle1', 'run0', 'run1', 'run2', 'run3', 'run4', 'run5', 'slide', 'crouch', 'lungeF', 'lungeB',
  'fore0', 'fore1', 'back0', 'back1', 'jump0', 'jump1', 'jump2', 'land', 'serve0', 'toss0', 'toss1', 'toss2', 'reach',
  'victory0', 'victory1', 'victory2', 'defeat0', 'defeat1', 'getup0', 'getup1', 'hit', 'dive', 'down',
];
const FLAT = ['dive', 'down'];
type Frame = (typeof meta.frames)['back/cap/idle0'] & { flat?: boolean };
const frames = meta.frames as Record<string, Frame>;
const frame = (facing: string, style: string, pose: string) => frames[`${facing}/${style}/${pose}`];

describe('player sprite sheet (#34, #42)', () => {
  it('uses the larger handheld-sized frame with the anchor at the bottom centre', () => {
    expect(meta.frameW).toBe(32); // wide enough for a body lying flat (#40)
    expect(meta.frameH).toBe(32);
    expect(meta.anchor).toEqual({ x: 16, y: 31 });
  });

  it('has every pose for every head style and facing, with the hands inside the frame', () => {
    for (const facing of ['back', 'front'])
      for (const style of HEAD_STYLES)
        for (const pose of POSES) {
          const f = frame(facing, style, pose);
          expect(f, `${facing}/${style}/${pose}`).toBeDefined();
          for (const h of [f.fh, f.bh, f.up]) {
            expect(f.bodyX + h.x).toBeGreaterThanOrEqual(0);
            expect(f.bodyX + h.x).toBeLessThan(meta.frameW);
            expect(f.bodyY + h.y).toBeGreaterThanOrEqual(0);
            expect(f.bodyY + h.y).toBeLessThan(meta.frameH);
          }
          // the frame mirrors around its middle for left-handers, so the body grid must be centred
          if (!FLAT.includes(pose)) expect(f.bodyX * 2 + f.bodyW).toBe(meta.frameW);
        }
  });

  it('puts the racket hand on the racket side: right from behind, left facing us', () => {
    for (const style of HEAD_STYLES)
      for (const pose of ['idle0', 'idle1', 'crouch', 'serve0', 'fore0', 'jump0']) {
        const mid = (frame('back', style, pose).bodyW - 1) / 2;
        expect(frame('back', style, pose).fh.x, pose).toBeGreaterThan(mid);
        expect(frame('back', style, pose).bh.x, pose).toBeLessThan(mid);
        expect(frame('front', style, pose).fh.x, pose).toBeLessThan(mid);
        expect(frame('front', style, pose).bh.x, pose).toBeGreaterThan(mid);
      }
  });

  it('raises the hands where the pose raises them', () => {
    for (const facing of ['back', 'front']) {
      const f = (p: string) => frame(facing, 'cap', p);
      // overheads and celebrations: the racket hand is above the shoulders, and `up` is that hand
      for (const p of ['jump0', 'reach', 'toss1', 'toss2', 'victory0', 'victory2', 'hit']) {
        expect(f(p).fh.y, p).toBeLessThan(f(p).shoulder);
        expect(f(p).up, p).toEqual(f(p).fh);
      }
      // the toss arm goes up with the ball; holding it, the hand is at the chest
      expect(f('toss1').bh.y).toBeLessThan(f('toss0').bh.y);
      expect(f('toss0').bh.y).toBeLessThan(f('serve0').bh.y + 1);
      // running, the arms swing against each other
      expect(f('run1').fh.y).not.toBe(f('run1').bh.y);
      expect(Math.sign(f('run1').fh.y - f('run1').bh.y)).toBe(-Math.sign(f('run4').fh.y - f('run4').bh.y));
    }
  });

  it('crouches and stretches: lower in the landing squat, higher on a victory hop', () => {
    const top = (p: string) => frame('back', 'cap', p).bodyY;
    expect(top('land')).toBeGreaterThan(top('idle0'));
    expect(top('idle1')).toBeGreaterThan(top('idle0')); // the bounce on the toes
    expect(top('victory2')).toBeLessThan(top('victory1'));
    expect(top('victory1')).toBeLessThan(top('victory0'));
    expect(top('defeat1')).toBeGreaterThan(top('defeat0')); // the head sinks
  });

  it('has a big head: about half the standing height', () => {
    const f = frame('back', 'cap', 'idle0');
    const height = meta.anchor.y - f.bodyY; // head top down to the soles
    expect(height).toBeGreaterThanOrEqual(21);
    expect(height).toBeLessThanOrEqual(24);
    expect(11 / height).toBeGreaterThan(0.45); // heads are 11 rows tall
  });
});
