import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Ball, BallEvent } from '../src/ball';
import { Game } from '../src/game';
import { courtById } from '../src/courts';
import { ctrl, seed } from './helpers';

beforeEach(() => { vi.restoreAllMocks(); seed(11); });

function afterBounce(courtId: string) {
  const b = new Ball();
  b.surf = courtById(courtId).surface;
  Object.assign(b, { x: 0, y: 5, z: 1, vx: 0, vy: 15, vz: -2, g: 9.8 });
  for (let i = 0; i < 200; i++) {
    const ev: BallEvent[] = [];
    b.step(1 / 120, ev);
    if (ev.some((e) => e.type === 'bounce')) return { speed: b.vy, up: b.vz };
  }
  throw new Error('no bounce');
}

describe('court surfaces', () => {
  it('carpet is fastest, clay slowest; hard bounces highest, grass lowest', () => {
    const [hard, grass, clay, carpet] = ['hard', 'grass', 'clay', 'carpet'].map(afterBounce);
    expect(carpet.speed).toBeGreaterThan(grass.speed);
    expect(grass.speed).toBeGreaterThan(hard.speed);
    expect(hard.speed).toBeGreaterThan(clay.speed);
    expect(hard.up).toBeGreaterThan(clay.up);
    expect(clay.up).toBeGreaterThan(grass.up);
  });
  it('players slide further on clay', () => {
    const slide = (id: string) => {
      const g = new Game({ court: courtById(id) });
      const p = g.near;
      p.vx = 7;
      let x0 = p.x;
      for (let i = 0; i < 60; i++) p.move(0, 0, 1, 1 / 60, -99, 99, -99, 99);
      return p.x - x0;
    };
    expect(slide('clay')).toBeGreaterThan(slide('hard') * 1.3);
  });
  it('the court surface survives a ball reset between points', () => {
    const g = new Game({ court: courtById('clay') });
    g.ball.reset();
    expect(g.ball.surf.marks).toBe(true);
  });
});

describe('local two-player', () => {
  it('both sides are human and the far player follows the second controller', () => {
    const g = new Game({ humans: [true, true] });
    expect(g.brains.every((b) => b === null)).toBe(true);
    g.phase = 'rally';
    Object.assign(g.ball, { held: false, inPlay: true, lastHitter: 1, x: 0, y: 20, z: 1, vx: 0, vy: 0, vz: 3 });
    const x0 = g.far.x;
    for (let i = 0; i < 30; i++) g.update(1 / 60, ctrl(), ctrl({ mx: 1 }));
    expect(g.far.x).toBeGreaterThan(x0 + 1);
  });
});
