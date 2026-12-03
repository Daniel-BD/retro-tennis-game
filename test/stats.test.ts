import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { ROSTER, charById, modsOf, statMul } from '../src/characters';
import { Player } from '../src/player';
import { NEAR, FAR } from '../src/config';
import { ctrl, seed } from './helpers';

beforeEach(() => { vi.restoreAllMocks(); seed(5); });

/** Near player hits a ball at a fixed spot; returns flat ground speed. */
function shotSpeed(charId: string) {
  const g = new Game({ chars: [ROSTER[0], charById(charId)] });
  g.phase = 'rally';
  const b = g.ball;
  b.held = false; b.inPlay = true; b.lastHitter = FAR; g.bounces = 1;
  g.near.reset(1, 21.5, 'charging');
  g.near.chargeT = 1;
  Object.assign(b, { x: 1.8, y: 21.38, z: 1.2 });
  g.hit(g.near, 'top', ctrl());
  return Math.hypot(b.vx, b.vy);
}

describe('character stats', () => {
  it('stat multipliers run 0.85..1.15 around a neutral 3', () => {
    expect(statMul(1)).toBeCloseTo(0.85);
    expect(statMul(3)).toBeCloseTo(1);
    expect(statMul(5)).toBeCloseTo(1.15);
  });
  it('a Speed character runs faster', () => {
    const top = (id: string) => {
      const p = new Player(NEAR);
      p.setChar(charById(id));
      for (let i = 0; i < 120; i++) p.move(1, 0, 1, 1 / 60, -99, 99, -99, 99);
      return p.vx;
    };
    expect(top('kaito')).toBeGreaterThan(top('bruno') * 1.2);
  });
  it('a Power character hits harder', () => {
    expect(shotSpeed('bruno')).toBeGreaterThan(shotSpeed('kaito'));
  });
  it('Control widens the sweet spot', () => {
    const g = new Game();
    expect(g.contactQuality(0.45, 1.5, modsOf(charById('mei')).control)).toBeGreaterThan(g.contactQuality(0.45, 1.5, 1));
  });
  it('left-handers have the forehand on the other side', () => {
    const p = new Player(NEAR);
    const fh = p.fhSign;
    p.setChar(ROSTER[0], true);
    expect(p.fhSign).toBe(-fh);
  });
});
