import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { DW, JUDGE_CALL_T, KID_PICK_T, L, NEAR } from '../src/config';
import {
  STAFF_AY, STAFF_H, STAFF_POSES, STAFF_W, judgePose, kidPose, lookAt, spectator, staffRows,
} from '../src/staff';
import { run, seed } from './helpers';

beforeEach(() => { vi.restoreAllMocks(); seed(7); });

/** Rows of the topmost and bottommost drawn pixel. */
const extent = (rows: string[]) => {
  const ys = rows.flatMap((r, y) => (/[^.]/.test(r) ? [y] : []));
  return { top: ys[0], bottom: ys[ys.length - 1] };
};
const find = (rows: string[], ch: string) => rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === ch ? [{ x, y }] : [])));

describe('ball kids and line judges (ticket 43)', () => {
  it('every pose is a full-size, outlined figure standing on the anchor row', () => {
    for (const pose of STAFF_POSES) {
      const rows = staffRows({ pose, eyes: 'open' });
      expect(rows.length).toBe(STAFF_H);
      for (const r of rows) expect(r.length).toBe(STAFF_W);
      // the outline under the soles, or a row up on the bob of a running step
      expect(extent(rows).bottom, pose).toBe(STAFF_AY - (/^(run|carry)[13]$/.test(pose) ? 2 : 1));
      expect(find(rows, 'k').length, pose).toBeGreaterThan(20);
    }
  });

  it('the eyes look where they are told, shut for a blink, and a call opens the mouth', () => {
    const eyes = (e: 'open' | 'left' | 'right' | 'shut') => {
      const rows = staffRows({ pose: 'wait', eyes: e });
      const shut = staffRows({ pose: 'wait', eyes: 'shut' });
      return rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === 'k' && shut[y][x] !== 'k' ? [x] : [])));
    };
    expect(eyes('shut')).toEqual([]);
    expect(eyes('open')).toHaveLength(2);
    expect(Math.min(...eyes('left'))).toBeLessThan(Math.min(...eyes('open')));
    expect(Math.min(...eyes('right'))).toBeGreaterThan(Math.min(...eyes('open')));
    const quiet = staffRows({ pose: 'callL', eyes: 'left' }), loud = staffRows({ pose: 'callL', eyes: 'left', mouth: true });
    expect(find(loud, 'k').length).toBe(find(quiet, 'k').length + 1);
  });

  it('a kid holds the ball up high running back, and down by the feet when picking it up', () => {
    const top = extent(staffRows({ pose: 'carry0', eyes: 'open' })).top;
    const ballUp = find(staffRows({ pose: 'carry0', eyes: 'open' }), 'b')[0];
    expect(ballUp.y).toBeLessThan(top + 4); // above the head
    const ballDown = find(staffRows({ pose: 'pick', eyes: 'open' }), 'b')[0];
    expect(ballDown.y).toBeGreaterThan(STAFF_AY - 6);
    expect(find(staffRows({ pose: 'run0', eyes: 'open' }), 'b')).toEqual([]);
    // waiting crouched: shorter than standing
    expect(extent(staffRows({ pose: 'wait', eyes: 'open' })).top).toBeGreaterThan(extent(staffRows({ pose: 'run0', eyes: 'open' })).top);
  });

  it('a judge stands up out of the chair with the arm out toward the court, then sits back down', () => {
    const at = (left: number) => judgePose(left, -1, 0, null, 0);
    expect(judgePose(0, -1, 0.5, null, 0).pose).toBe('sit');
    expect(at(JUDGE_CALL_T - 0.02).pose).toBe('riseL');
    expect(at(JUDGE_CALL_T / 2)).toEqual({ pose: 'callL', eyes: 'left', mouth: true });
    expect(judgePose(JUDGE_CALL_T / 2, 1, 0, null, 0).pose).toBe('callR');
    expect(at(0.05).pose).toBe('riseL');
    // the arm points the right way: the hand is far out on that side
    const xs = (pose: string) => find(staffRows({ pose, eyes: 'open' }), 's').map((p) => p.x);
    expect(Math.min(...xs('callL'))).toBeLessThan(Math.min(...xs('sit')) - 2);
    expect(Math.max(...xs('callR'))).toBeGreaterThan(Math.max(...xs('sit')) + 2);
  });

  it('kids wait and watch, run, stoop and carry', () => {
    const k = { run: false, pick: 0, carry: false };
    expect(kidPose(k, 1, -20, 0)).toEqual({ pose: 'wait', eyes: 'left' });
    expect(kidPose({ ...k, run: true }, 0, null, 0).pose).toMatch(/^run[0-3]$/);
    expect(kidPose({ ...k, run: true, pick: 0.1, carry: true }, 0, null, 0).pose).toBe('pick');
    expect(kidPose({ ...k, run: true, carry: true }, 0, null, 0).pose).toMatch(/^carry[0-3]$/);
    // four different steps over a third of a second
    expect(new Set([0, 1, 2, 3].map((i) => kidPose({ ...k, run: true }, i / 12 + 0.01, null, 0).pose)).size).toBe(4);
  });

  it('eyes follow the ball, and people blink now and then, not all at once', () => {
    expect(lookAt(null, 1, 0)).toBe('open');
    expect(lookAt(3, 1, 0)).toBe('open');
    expect(lookAt(-30, 1, 0)).toBe('left');
    expect(lookAt(30, 1, 0)).toBe('right');
    const blinks = (ph: number) => Array.from({ length: 600 }, (_, i) => lookAt(30, i / 60, ph) === 'shut');
    expect(blinks(0).filter(Boolean).length).toBeGreaterThan(0);
    expect(blinks(0)).not.toEqual(blinks(1.7));
  });

  it('the crowd turns to the ball, and jumps with arms up and claps while cheering', () => {
    expect(spectator(1, 1, false, -40).look).toBe(-1);
    expect(spectator(1, 1, false, 40).look).toBe(1);
    expect(spectator(1, 1, false, null).look).toBe(0);
    // heads turn at slightly different distances, so the turn ripples along a row
    expect(spectator(1, 0, false, 6).look).not.toBe(spectator(1, 5, false, 6).look);
    const cheer = Array.from({ length: 60 }, (_, i) => spectator(i / 60, 2, true, null));
    expect(cheer.some((s) => s.up === 2 && s.arms === 'up')).toBe(true);
    expect(cheer.some((s) => s.up === 0 && s.arms === 'clap')).toBe(true);
    expect(Array.from({ length: 60 }, (_, i) => spectator(i / 60, 2, false, null)).every((s) => s.arms === null)).toBe(true);
  });

  it('kids are not teleported home when the next point starts: they finish the errand', () => {
    const g = new Game();
    g.phase = 'rally';
    Object.assign(g.ball, { inPlay: true, held: false, visible: true, x: DW + 1, y: L + 1.5, z: 0, vx: 0, vy: 0, vz: 0 });
    g.pointTo(NEAR, '');
    let picked = -1;
    for (let f = 0; f < 600 && picked < 0; f++) {
      g.update(1 / 60, { mx: 0, my: 0, aPressed: false, bPressed: false } as never);
      picked = g.kids.findIndex((k) => k.pick > 0);
    }
    expect(picked).toBeGreaterThanOrEqual(0);
    const k = g.kids[picked];
    expect(k.carry).toBe(true);
    expect(g.ball.visible).toBe(false);
    run(g, Math.ceil(KID_PICK_T * 60) + 2);
    expect(k.pick).toBe(0);
    // Off home with the ball, into the next serve if need be: never a jump back to the post.
    let maxStep = 0, last = { x: k.x, y: k.y };
    for (let f = 0; f < 600 && k.run; f++) {
      g.update(1 / 60, { mx: 0, my: 0, aPressed: false, bPressed: false } as never);
      maxStep = Math.max(maxStep, Math.hypot(k.x - last.x, k.y - last.y));
      last = { x: k.x, y: k.y };
    }
    expect(k.run).toBe(false);
    expect(k.carry).toBe(false);
    expect(Math.hypot(k.x - k.hx, k.y - k.hy)).toBeLessThan(0.3);
    expect(maxStep).toBeLessThan(0.1);
  });
});
