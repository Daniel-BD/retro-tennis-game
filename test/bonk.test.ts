import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { FAR, NEAR, HALF, L, TUNE, Side } from '../src/config';
import { Ball } from '../src/ball';
import { Player } from '../src/player';
import { ctrl, seed } from './helpers';

beforeEach(() => { vi.restoreAllMocks(); seed(5); });

/** A rally in progress between two human players (no CPU dodging). */
function rally(doubles = false) {
  const g = new Game({ doubles, humans: doubles ? [true, true, true, true] : [true, true] });
  g.msgs = [];
  g.phase = 'rally';
  g.bounces = 0;
  return g;
}

/** Send the ball from `from` toward the player, `along` meters/second in y, at chest height. */
function shoot(g: Game, hitter: Side, o: Partial<Ball>) {
  Object.assign(g.ball, {
    z: 1.1, vx: 0, vz: 0.5, g: TUNE.gravity, held: false, visible: true, inPlay: true,
    lastHitter: hitter, isServe: false, spinActive: false, rolling: false, ...o,
  });
}

function play(g: Game, frames = 60) {
  const seen = new Set<string>();
  for (let f = 0; f < frames; f++) {
    g.update(1 / 60, ctrl(), ctrl());
    for (const p of g.players) seen.add(`${p.idx}:${p.state}`);
  }
  return seen;
}

const wasHit = (seen: Set<string>, p: Player) => seen.has(`${p.idx}:hit`);

describe('getting hit by the ball (ticket 41)', () => {
  it('a ball hitting a non-swinging receiver before the bounce is the hitter\'s point, even if it was going out', () => {
    const g = rally();
    const p = g.near;
    p.reset(0.1, L + 1, 'idle'); // behind the baseline: the ball would have landed long
    shoot(g, FAR, { x: 0, y: L - 4, vy: 22, vz: 1 });
    // Without the body in the way it lands out.
    const sim = g.ball.clone();
    while (sim.z > 0 || sim.vz > 0) sim.step(1 / 60);
    expect(sim.y).toBeGreaterThan(L);

    const seen = play(g, 40);
    expect(wasHit(seen, p)).toBe(true);
    expect(g.stats[FAR].points).toBe(1);
    expect(g.stats[FAR].winners).toBe(1);
    expect(g.stats[NEAR].errors).toBe(0);
    expect(g.score.pts).toEqual([1, 0]);
  });

  it('the same after the bounce', () => {
    const g = rally();
    const p = g.near;
    p.reset(0, 20, 'idle');
    shoot(g, FAR, { x: 0.2, y: 16, vy: 14, z: 0.9, vz: 1.5 });
    g.bounces = 1;
    const seen = play(g, 40);
    expect(wasHit(seen, p)).toBe(true);
    expect(g.stats[FAR].points).toBe(1);
  });

  it('a serve hitting the receiver before the bounce is the server\'s point', () => {
    const g = rally();
    const r = g.far;
    r.reset(-1.5, HALF - 3, 'idle'); // standing inside the service box
    shoot(g, NEAR, { x: -1.5, y: L, z: 2.4, vy: -30, vz: -1.5, isServe: true, kind: 'serve' });
    const seen = play(g, 40);
    expect(wasHit(seen, r)).toBe(true);
    expect(g.stats[NEAR].points).toBe(1);
    expect(g.faults).toBe(0);
  });

  it('a readied player with the ball in reach returns it instead of being hit', () => {
    const g = rally();
    const p = g.near;
    p.reset(0, 20, 'ready');
    p.shot = 'top';
    shoot(g, FAR, { x: 0.1, y: 14, vy: 18, z: 1, vz: 1.2 });
    g.bounces = 1;
    const seen = play(g, 30);
    expect(wasHit(seen, p)).toBe(false);
    expect(g.ball.lastHitter).toBe(NEAR);
  });

  it('in doubles, a hit on the receiving team\'s net player is the hitter\'s point', () => {
    const g = rally(true);
    const [a, b] = g.team(FAR);
    a.reset(1.5, HALF - 2.5, 'idle'); // at the net
    b.reset(-2, 1, 'idle');
    shoot(g, NEAR, { x: 1.5, y: HALF + 4, vy: -20, z: 1.3, vz: 0.8 });
    const seen = play(g, 40);
    expect(wasHit(seen, a)).toBe(true);
    expect(g.stats[NEAR].points).toBe(1);
  });

  it('never hits the player who just struck it, or their partner', () => {
    const g = rally(true);
    const [a, b] = g.team(NEAR);
    a.reset(0, HALF + 8, 'idle');
    b.reset(0.1, HALF + 3, 'idle'); // partner at the net, right in the line of the shot
    for (const p of g.team(FAR)) p.reset(p.slot ? -3 : 3, 0, 'idle');
    shoot(g, NEAR, { x: 0, y: HALF + 8, vy: -20, z: 1.2, vz: 2.5 });
    const seen = play(g, 20);
    expect(wasHit(seen, a)).toBe(false);
    expect(wasHit(seen, b)).toBe(false);
    expect(g.phase).toBe('rally');
  });

  it('knocks the player back along the ball\'s path; the ball dies at their feet; they come round after a moment', () => {
    const g = rally();
    const p = g.near;
    p.reset(0, 20, 'idle');
    shoot(g, FAR, { x: 0, y: 14, vy: 20, z: 1.1, vz: 1 });
    let f = 0;
    while (p.state !== 'hit' && f++ < 40) g.update(1 / 60, ctrl(), ctrl());
    expect(p.state).toBe('hit');
    const y0 = p.y;
    expect(g.ball.dead).toBe(true);
    for (let i = 0; i < 40; i++) g.update(1 / 60, ctrl(), ctrl());
    const back = p.y - y0;
    expect(back).toBeGreaterThanOrEqual(TUNE.bonkPushMin - 0.05);
    expect(back).toBeLessThanOrEqual(TUNE.bonkPushMax + 0.05);
    expect(Math.abs(p.x)).toBeLessThan(0.05);
    // The ball stays low and close.
    expect(Math.hypot(g.ball.x - p.x, g.ball.y - p.y)).toBeLessThan(2);
    expect(g.ball.z).toBeLessThan(0.6);
    // Dazed, then free to walk back to position.
    for (let i = 0; i < 60; i++) g.update(1 / 60, ctrl(), ctrl());
    expect(p.state).not.toBe('hit');
  });
});
