import { describe, it, expect } from 'vitest';
import meta from '../src/assets/players.json';
import { HEAD_STYLES } from '../src/characters';

const POSES = [
  'idle0', 'idle1', 'run0', 'run1', 'run2', 'run3', 'run4', 'run5', 'slide', 'crouch', 'lungeF', 'lungeB',
  'foreW', 'fore0', 'fore1', 'fore2', 'backW', 'back0', 'back1', 'back2',
  'jump0', 'jump1', 'jump2', 'land', 'serve0', 'toss0', 'toss1', 'toss2', 'reach',
  'victory0', 'victory1', 'victory2', 'defeat0', 'defeat1', 'hit',
];
const RUN = ['idle0', 'idle1', 'run0', 'run1', 'run2', 'run3', 'run4', 'run5'];
/** The turned views (ticket 45) and their poses. */
const TURNED: Record<string, string[]> = {
  back3: RUN, front3: RUN,
  side: [
    ...RUN, 'kneel', 'rise', 'diveA', 'diveB', 'belly', ...RUN.slice(2).map((r) => `w${r}`),
    'foreW', 'fore0', 'fore1', 'fore2', 'backW', 'back0', 'back1', 'back2', 'jump0', 'jump1', 'jump2', 'land',
  ],
};
const FLAT = ['diveA', 'diveB', 'belly'];
type Frame = (typeof meta.frames)['back/cap/idle0'] & { flat?: boolean };
const frames = meta.frames as Record<string, Frame>;
const frame = (facing: string, style: string, pose: string) => frames[`${facing}/${style}/${pose}`];

describe('player sprite sheet (#34, #42, #45)', () => {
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

  it('has the turned views for every head style, hands inside the frame and a racket angle baked in', () => {
    for (const [view, poses] of Object.entries(TURNED))
      for (const style of HEAD_STYLES)
        for (const pose of poses) {
          const f = frame(view, style, pose) as Frame & { ra?: number };
          expect(f, `${view}/${style}/${pose}`).toBeDefined();
          expect(f.ra, `${view}/${style}/${pose}`).toBeTypeOf('number');
          expect(f.bodyX + f.fh.x).toBeGreaterThanOrEqual(0);
          expect(f.bodyX + f.fh.x).toBeLessThan(meta.frameW);
          expect(f.bodyY + f.fh.y).toBeGreaterThanOrEqual(0);
          expect(f.bodyY + f.fh.y).toBeLessThan(meta.frameH);
          expect(!!f.flat, pose).toBe(FLAT.includes(pose));
        }
  });

  it('profile: the racket is held out in front, and the dive lies low and long', () => {
    const f = (p: string) => frame('side', 'cap', p) as Frame & { ra?: number };
    for (const p of RUN) {
      expect(f(p).fh.x, p).toBeGreaterThan(f(p).bodyW / 2); // the hand is ahead of the body
      expect(f(p).ra).toBeGreaterThan(45);
      expect(f(p).ra).toBeLessThan(135);
    }
    // the dive: airborne frames sit higher than the belly-landing, and the hand reaches the front of the frame
    expect(f('belly').bodyY).toBeGreaterThan(f('diveB').bodyY);
    expect(f('diveB').bodyY).toBeGreaterThanOrEqual(f('diveA').bodyY);
    expect(f('belly').bodyX + f('belly').fh.x).toBeGreaterThanOrEqual(meta.frameW - 2);
    // getting up: kneeling is lower than rising, which is lower than standing
    expect(f('kneel').bodyY).toBeGreaterThan(f('rise').bodyY);
    expect(f('rise').bodyY).toBeGreaterThan(f('idle0').bodyY);
  });

  it('profile strokes and smash (ticket 46): the racket comes from behind, raised hands clear of the head', () => {
    for (const style of HEAD_STYLES) {
      const f = (p: string) => frame('side', style, p) as Frame & { ra: number };
      for (const k of ['fore', 'back']) {
        expect(f(`${k}W`).fh.x, k).toBeLessThan(f('idle0').fh.x); // wound back
        expect(f(`${k}W`).ra, k).toBeLessThan(-90); // racket pointing behind
        expect(f(`${k}0`).ra, k).toBeGreaterThan(45); // out in front at contact
        expect(f(`${k}1`).fh.y, k).toBeLessThan(f(`${k}0`).fh.y); // rising through the follow-through
      }
      expect(f('backW').bh.x).toBeLessThan(f('idle0').bh.x); // two hands: the far hand goes back with the racket
      // the smash: cocked behind the head, straight up at the top, swung down in front
      expect(f('jump0').fh.x).toBeLessThan(2);
      expect(Math.abs(f('jump1').ra)).toBeLessThan(20);
      expect(f('jump2').ra).toBeGreaterThan(120);
      // Raised hands sit beside the head (in front of the face or behind it), not over it.
      for (const p of ['fore2', 'back2', 'jump0', 'jump1']) {
        const h = f(p).fh;
        expect(h.y, p).toBeLessThan(f(p).shoulder);
        expect(h.x < 2 || h.x > 11, `${style} ${p} x=${h.x}`).toBe(true);
      }
    }
  });

  it('strokes: wind-up behind, contact out to the side, follow-through across, finish over the far shoulder', () => {
    for (const style of HEAD_STYLES) {
      const f = (p: string) => frame('back', style, p) as Frame & { ra: number };
      const mid = (f('idle0').bodyW - 1) / 2;
      // Seen from behind, a right-hander's forehand starts on the right and ends on the left; backhand mirrors.
      expect(f('foreW').fh.x).toBeGreaterThan(mid);
      expect(f('fore0').fh.x).toBeGreaterThan(mid);
      expect(f('fore1').fh.x).toBeLessThan(mid);
      expect(f('fore2').fh.x).toBeLessThan(mid);
      expect(f('backW').fh.x).toBeLessThan(mid);
      expect(f('back0').fh.x).toBeLessThan(mid);
      expect(f('back1').fh.x).toBeGreaterThan(mid);
      expect(f('back2').fh.x).toBeGreaterThan(mid);
      // the racket: wound back toward the camera, flat out at contact, up past the body on the follow-through
      expect(f('foreW').ra).toBeGreaterThan(90);
      expect(f('fore0').ra).toBe(90);
      expect(f('fore1').ra).toBeLessThan(0);
      expect(f('backW').ra).toBeLessThan(-90);
      expect(f('back0').ra).toBe(-90);
      expect(f('back1').ra).toBeGreaterThan(0);
      // the contact reaches further out than the wind-up; finishes end up high
      expect(Math.abs(f('back0').fh.x - mid)).toBeGreaterThan(Math.abs(f('backW').fh.x - mid));
      expect(f('fore2').fh.y).toBeLessThan(f('fore0').fh.y);
      expect(f('back2').fh.y).toBeLessThan(f('back0').fh.y);
      // facing us, everything turns half round
      for (const p of ['foreW', 'fore0', 'fore1', 'fore2', 'backW', 'back0', 'back1', 'back2'])
        expect(((frame('front', style, p) as Frame & { ra: number }).ra - f(p).ra + 360) % 360, p).toBe(180);
    }
  });

  it('puts the racket hand on the racket side: right from behind, left facing us', () => {
    for (const style of HEAD_STYLES)
      for (const pose of ['idle0', 'idle1', 'crouch', 'serve0', 'foreW', 'fore0', 'jump0']) {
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
