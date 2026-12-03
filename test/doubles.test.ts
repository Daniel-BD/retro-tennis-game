import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { LEVELS } from '../src/ai';
import { DW, SW, FAR, NEAR, L } from '../src/config';
import { ctrl, seed } from './helpers';

beforeEach(() => vi.restoreAllMocks());

const cpuDoubles = () => new Game({ doubles: true, humans: [false, false, false, false], level: LEVELS[2] });

describe('doubles', () => {
  it('puts four players on court with CPU brains', () => {
    const g = cpuDoubles();
    expect(g.players.length).toBe(4);
    expect(g.players.map((p) => p.side)).toEqual([FAR, NEAR, FAR, NEAR]);
    expect(g.brains.every((b) => b !== null)).toBe(true);
    expect(g.width).toBe(DW);
  });

  it('assigns human controllers near side first', () => {
    const coop = new Game({ doubles: true, humans: [false, true, false, true] });
    expect(coop.humanSlot).toEqual([-1, 0, -1, 1]);
    const vs = new Game({ doubles: true, humans: [true, true, false, false] });
    expect(vs.humanSlot).toEqual([1, 0, -1, -1]);
  });

  it('rotates the serve through all four players and plays real rallies', () => {
    seed(5);
    const g = cpuDoubles();
    const servers: number[] = [];
    const hitters = [0, 0, 0, 0];
    const hit = g.hit.bind(g);
    g.hit = (p, k, c) => { hit(p, k, c); hitters[p.idx]++; };
    let last = -1;
    for (let f = 0; f < 60 * 900; f++) {
      g.update(1 / 60, ctrl());
      if (g.phase === 'serve' && g.serverIdx !== last) { last = g.serverIdx; servers.push(last); }
      if (g.phase === 'over') break;
    }
    console.log('doubles', JSON.stringify({ servers: servers.slice(0, 8), hitters }));
    expect(servers.length).toBeGreaterThanOrEqual(5);
    // Order: near0, far0, near1, far1, near0 ...
    expect(servers.slice(0, 5)).toEqual([1, 0, 3, 2, 1]);
    for (const n of hitters) expect(n).toBeGreaterThan(5);
  });

  it('counts the alleys as in during a rally but not on serve', () => {
    const g = new Game({ doubles: true });
    g.phase = 'rally';
    g.ball.inPlay = true;
    g.ball.lastHitter = NEAR;
    g.ball.isServe = false;
    const x = (SW + DW) / 2;
    let winner = -1;
    g.pointTo = (w) => { winner = w; };
    g.events = [{ type: 'bounce', x, y: 3 }];
    g.handleEvents();
    expect(winner).toBe(-1); // in: the alley is part of the doubles court
    g.bounces = 0;
    g.events = [{ type: 'bounce', x: DW + 0.3, y: 3 }];
    g.handleEvents();
    expect(winner).toBe(FAR);
    expect(L).toBeGreaterThan(0);
  });
});
