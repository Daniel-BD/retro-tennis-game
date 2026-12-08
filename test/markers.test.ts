import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { BOUNCE_MARK_T, HIT_MARK_T, MARK_BLINK_T, diamond, markVisible } from '../src/markers';
import { FAR, L, SW } from '../src/config';
import { bot, seed } from './helpers';

beforeEach(() => vi.restoreAllMocks());

describe('hit and bounce markers (ticket 38)', () => {
  it('diamonds are hollow outlines of the given width', () => {
    for (const size of [5, 7]) {
      const px = diamond(size);
      const xs = px.map((p) => p.x), ys = px.map((p) => p.y);
      expect(Math.max(...xs) - Math.min(...xs) + 1).toBe(size);
      expect(Math.max(...ys) - Math.min(...ys) + 1).toBe(size);
      expect(px.some((p) => p.x === 0 && p.y === 0)).toBe(false); // hollow
      expect(px.length).toBe(2 * (size - 1)); // one pixel per edge step
    }
  });

  it('is solid, then blinks in its last frames, then is gone', () => {
    expect(markVisible({ x: 0, y: 0, z: 0, t: 0.15 })).toBe(true);
    const tail = [0.065, 0.05, 0.035, 0.02].map((t) => markVisible({ x: 0, y: 0, z: 0, t }));
    expect(tail).toContain(true);
    expect(tail).toContain(false);
    expect(markVisible({ x: 0, y: 0, z: 0, t: 0 })).toBe(false);
    expect(markVisible(null)).toBe(false);
    expect(MARK_BLINK_T).toBeLessThan(HIT_MARK_T);
  });

  it('every hit and bounce in a rally drops a short-lived marker', () => {
    seed(7);
    const g = new Game({ humans: [false, true] });
    const c = bot(g);
    let hits = 0, bounces = 0, lastHit = g.hitCount;
    let hitAge = 0, maxHitAge = 0, bounceAge = 0, maxBounceAge = 0;
    for (let f = 0; f < 60 * 40; f++) {
      g.update(1 / 60, c());
      if (g.hitCount !== lastHit) {
        lastHit = g.hitCount;
        hits++;
        expect(g.hitMark).not.toBeNull();
        expect(g.hitMark!.z).toBeGreaterThan(0); // at the racket, not on the ground
        expect(g.hitMark!.t).toBeCloseTo(HIT_MARK_T, 5);
      }
      if (g.bounceMark?.t === BOUNCE_MARK_T) bounces++;
      hitAge = g.hitMark ? hitAge + 1 : 0;
      bounceAge = g.bounceMark ? bounceAge + 1 : 0;
      maxHitAge = Math.max(maxHitAge, hitAge);
      maxBounceAge = Math.max(maxBounceAge, bounceAge);
    }
    expect(hits).toBeGreaterThan(5);
    expect(bounces).toBeGreaterThan(3);
    // Short-lived: a little over their lifetime counting hit-stop freeze frames, never lingering.
    expect(maxHitAge).toBeLessThan(60 * HIT_MARK_T + 25);
    expect(maxBounceAge).toBeLessThan(60 * BOUNCE_MARK_T + 25);
  });

  it('an in bounce gets a diamond; an out ball keeps its own ring instead', () => {
    const g = new Game({ humans: [false, true] });
    const b = g.ball;
    g.phase = 'rally';
    b.inPlay = true;
    b.isServe = false;
    b.lastHitter = FAR;
    g.bounces = 0;
    g.events = [{ type: 'bounce', x: 1, y: L - 3 }];
    g.handleEvents();
    expect(g.bounceMark).toMatchObject({ x: 1, y: L - 3, t: BOUNCE_MARK_T });
    expect(g.outMark).toBeNull();

    g.phase = 'rally';
    g.bounces = 0;
    g.events = [{ type: 'bounce', x: SW + 1.5, y: L - 3 }];
    g.handleEvents();
    expect(g.outMark).not.toBeNull();
    expect(g.bounceMark).toBeNull();
  });
});
