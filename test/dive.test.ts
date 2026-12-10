import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { FAR, NEAR, TUNE } from '../src/config';
import { Ctrl } from '../src/ctrl';
import { ctrl, seed } from './helpers';

beforeEach(() => { vi.restoreAllMocks(); seed(3); });

/**
 * The near player stands at the baseline with a topspin readied; a ball comes at them from the far side and
 * passes `gap` meters to their right.
 */
function setup(gap: number, dist = 5) {
  const g = new Game();
  g.msgs = [];
  g.phase = 'rally';
  const p = g.near;
  p.reset(0, 21.5, 'ready');
  p.shot = 'top';
  const b = g.ball;
  Object.assign(b, {
    x: gap, y: 21.5 - dist, z: 1, vx: 0, vy: 15, vz: 1.7, g: TUNE.gravity, held: false, visible: true, inPlay: true,
    lastHitter: FAR, isServe: false, spinActive: false, rolling: false,
  });
  g.bounces = 1;
  return g;
}

/** Run until the ball is returned or well past; returns the states the near player went through. */
function play(g: Game, c: (f: number) => Ctrl, frames = 60) {
  const states = new Set<string>();
  for (let f = 0; f < frames; f++) {
    g.update(1 / 60, c(f));
    states.add(g.near.state);
  }
  return states;
}

describe('dive for out-of-reach balls (ticket 40)', () => {
  it('a ball just past normal reach is not returned standing still', () => {
    const g = setup(TUNE.reach + 0.3);
    const states = play(g, () => ctrl());
    expect(g.ball.lastHitter).toBe(FAR);
    expect(states.has('dive')).toBe(false);
  });

  it('a ball in dive range is returned when readied and pushing toward it; the player ends up down', () => {
    const g = setup(TUNE.reach + 1.2);
    const x0 = g.near.x;
    let downAt = -1;
    for (let f = 0; f < 40; f++) {
      g.update(1 / 60, ctrl({ mx: 1 }));
      if (g.near.state === 'down' && downAt < 0) downAt = f;
    }
    expect(g.ball.lastHitter).toBe(NEAR);
    expect(g.ball.kind).toBe('lob'); // a weak floater
    expect(downAt).toBeGreaterThan(0);
    expect(g.near.x - x0).toBeGreaterThan(TUNE.diveReach * 0.9); // the body flew sideways
  });

  it('a ball beyond dive range is not dived for', () => {
    // Already inside the dive window and charging (slow feet), so the player can't run much closer first.
    const g = setup(TUNE.reach + TUNE.diveReach + 0.5, 3.4);
    g.near.setState('charging');
    const states = play(g, () => ctrl({ mx: 1 }));
    expect(states.has('dive')).toBe(false);
    expect(g.ball.lastHitter).toBe(FAR);
  });

  it('a downed player can not move or hit until they are up', () => {
    const g = setup(TUNE.reach + 1.2);
    let f = 0;
    while (g.near.state !== 'down' && f++ < 60) g.update(1 / 60, ctrl({ mx: 1 }));
    expect(g.near.state).toBe('down');
    // The landing glides on first (ticket 45); after that the body stays put.
    while (g.near.stateT < TUNE.diveSlideTime) g.update(1 / 60, ctrl({ mx: -1 }));
    const x = g.near.x, y = g.near.y;
    // A new ball right at them while they lie there.
    Object.assign(g.ball, { x: x + 0.8, y: y - 3, z: 1, vx: 0, vy: 15, vz: 1.7, lastHitter: FAR, inPlay: true });
    g.phase = 'rally';
    const downFrames = Math.floor((TUNE.downTime + TUNE.getupTime - TUNE.diveSlideTime) * 60) - 2;
    for (let i = 0; i < downFrames; i++) {
      g.update(1 / 60, ctrl({ mx: -1, my: 1, aPressed: i % 2 === 0, bPressed: i % 3 === 0 }));
      expect(g.near.state).toBe('down');
    }
    expect(g.near.x).toBe(x);
    expect(g.near.y).toBe(y);
    expect(g.ball.lastHitter).toBe(FAR);
    for (let i = 0; i < 10; i++) g.update(1 / 60, ctrl({ mx: -1 }));
    expect(g.near.state).not.toBe('down');
    expect(g.near.x).toBeLessThan(x); // up and running again
  });

  it('the landing glides on along the court, slowing to a stop, in the dive direction (ticket 45)', () => {
    const g = setup(TUNE.reach + 1.2);
    let f = 0;
    while (g.near.state !== 'down' && f++ < 60) g.update(1 / 60, ctrl({ mx: 1 }));
    const x0 = g.near.x;
    const xs: number[] = [];
    while (g.near.state === 'down' && g.near.stateT < TUNE.diveSlideTime + 0.1) { g.update(1 / 60, ctrl({ mx: -1 })); xs.push(g.near.x); }
    const glide = xs[xs.length - 1] - x0;
    expect(glide).toBeGreaterThan(TUNE.diveSlide * 0.85);
    expect(glide).toBeLessThanOrEqual(TUNE.diveSlide + 1e-6);
    // fastest at touch-down, then slowing: each step no longer than the one before, and it stops
    const steps = xs.map((x, i) => x - (i ? xs[i - 1] : x0));
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThanOrEqual(steps[i - 1] + 1e-9);
    expect(steps[steps.length - 1]).toBe(0);
  });

  it('with no direction pushed toward the ball there is no dive', () => {
    for (const mx of [0, -1, 0.3]) {
      const g = setup(TUNE.reach + 1.2);
      const states = play(g, () => ctrl({ mx }));
      expect(states.has('dive'), `mx ${mx}`).toBe(false);
      expect(g.ball.lastHitter).toBe(FAR);
    }
  });

  it('only with a shot readied or charging', () => {
    const g = setup(TUNE.reach + 1.2);
    g.near.setState('idle');
    const states = play(g, () => ctrl({ mx: 1 }));
    expect(states.has('dive')).toBe(false);
  });

  it('a strong CPU dives too', () => {
    // Two top-level CPUs rally; their wide balls now and then call for a dive. Dives are rare (about one
    // per two-minute match), so play a few matches.
    let dives = 0;
    for (const s of [1, 2, 3, 4, 5, 6, 7, 8]) {
      seed(s);
      const g = new Game({ humans: [false, false] });
      let prev = '';
      for (let f = 0; f < 60 * 120; f++) {
        g.update(1 / 60, ctrl());
        for (const p of g.players) {
          if (p.state === 'dive' && prev !== `${p.idx}dive`) dives++;
        }
        prev = g.players.map((p) => (p.state === 'dive' ? `${p.idx}dive` : '')).join('');
      }
    }
    expect(dives).toBeGreaterThan(0);
  });
});
