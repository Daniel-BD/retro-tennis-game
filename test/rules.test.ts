import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { FAR, NEAR, HALF, L, SW, SERVICE } from '../src/config';
import { ctrl, run, seed, bot } from './helpers';

const bounce = (g: Game, x: number, y: number) => {
  g.events.length = 0;
  g.events.push({ type: 'bounce', x, y });
  g.handleEvents();
};

/** Put the ball in play as a rally shot from `hitter`. */
function rally(g: Game, hitter: 0 | 1) {
  g.phase = 'rally';
  g.ball.inPlay = true;
  g.ball.isServe = false;
  g.ball.lastHitter = hitter;
  g.bounces = 0;
}

beforeEach(() => { vi.restoreAllMocks(); seed(1); });

describe('scoring', () => {
  it('four straight points win a game and pass the serve', () => {
    const g = new Game();
    const server = g.server;
    for (let i = 0; i < 4; i++) { g.phase = 'rally'; g.pointTo(NEAR, ''); }
    expect(g.games[NEAR]).toBe(1);
    expect(g.pts).toEqual([0, 0]);
    expect(g.server).toBe(1 - server);
  });

  it('deuce needs a two point lead', () => {
    const g = new Game();
    const win = (s: 0 | 1) => { g.phase = 'rally'; g.pointTo(s, ''); };
    for (let i = 0; i < 3; i++) { win(NEAR); win(FAR); }
    win(NEAR); // advantage
    expect(g.games[NEAR]).toBe(0);
    win(FAR); // deuce again
    win(FAR); // advantage far
    expect(g.games[FAR]).toBe(0);
    win(FAR);
    expect(g.games[FAR]).toBe(1);
  });

  it('a dead ball cannot score twice', () => {
    const g = new Game();
    g.phase = 'rally';
    g.pointTo(NEAR, '');
    g.pointTo(NEAR, '');
    expect(g.pts[NEAR]).toBe(1);
  });
});

describe('rally rules', () => {
  it('a ball landing out gives the point to the other player', () => {
    const g = new Game();
    rally(g, NEAR);
    bounce(g, SW + 0.3, 5);
    expect(g.pts[FAR]).toBe(1);
  });

  it('a ball on the line is in', () => {
    const g = new Game();
    rally(g, NEAR);
    bounce(g, SW, 0.02);
    expect(g.pts).toEqual([0, 0]);
    expect(g.bounces).toBe(1);
  });

  it('a ball bouncing on your own side loses the point', () => {
    const g = new Game();
    rally(g, NEAR);
    bounce(g, 0, L - 3);
    expect(g.pts[FAR]).toBe(1);
  });

  it('two bounces win the point for the hitter', () => {
    const g = new Game();
    rally(g, NEAR);
    bounce(g, 0, 4);
    bounce(g, 0, 2);
    expect(g.pts[NEAR]).toBe(1);
  });

  it('a ball into the net drops on the hitter side and loses', () => {
    const g = new Game();
    rally(g, NEAR);
    const b = g.ball;
    b.held = false;
    Object.assign(b, { x: 0, y: HALF + 3, z: 0.4, vx: 0, vy: -12, vz: 0, g: 9.8 });
    run(g, 90);
    expect(g.pts[FAR]).toBe(1);
  });
});

describe('serve rules', () => {
  const serveBounce = (g: Game, x: number, y: number) => {
    g.phase = 'rally';
    const b = g.ball;
    b.inPlay = true; b.isServe = true; b.cord = false; b.lastHitter = g.server;
    g.bounces = 0;
    bounce(g, x, y);
  };

  it('serve into the correct box is good, wrong box is a fault', () => {
    const g = new Game(); // near serves first from the deuce side (x > 0) into far box x < 0
    expect(g.server).toBe(NEAR);
    serveBounce(g, -1, HALF - SERVICE + 1);
    expect(g.faults).toBe(0);
    expect(g.bounces).toBe(1);
    const g2 = new Game();
    serveBounce(g2, 1, HALF - SERVICE + 1);
    expect(g2.faults).toBe(1);
  });

  it('serve past the service line is a fault, two faults lose the point', () => {
    const g = new Game();
    serveBounce(g, -1, HALF - SERVICE - 0.5);
    expect(g.faults).toBe(1);
    serveBounce(g, -1, HALF - SERVICE - 0.5);
    expect(g.pts[FAR]).toBe(1);
    expect(g.faults).toBe(0);
  });

  it('a net cord serve that lands in is a let, not a fault', () => {
    const g = new Game();
    g.phase = 'rally';
    const b = g.ball;
    b.inPlay = true; b.isServe = true; b.cord = true; b.lastHitter = NEAR;
    g.bounces = 0;
    bounce(g, -1, HALF - 2);
    expect(g.faults).toBe(0);
    expect(g.msgs.some((m) => m.text === 'LET')).toBe(true);
  });

  it('the serve alternates sides each point', () => {
    const g = new Game();
    const s0 = g.serveXSign;
    g.phase = 'rally';
    g.pointTo(NEAR, '');
    run(g, 120);
    expect(g.serveXSign).toBe(-s0);
  });

  it('an untouched serve is an ace', () => {
    const g = new Game();
    g.phase = 'rally';
    const b = g.ball;
    b.inPlay = true; b.isServe = true; b.lastHitter = NEAR;
    g.bounces = 0;
    bounce(g, -1, HALF - 3);
    bounce(g, -1, 2);
    expect(g.pts[NEAR]).toBe(1);
    expect(g.msgs.some((m) => m.text === 'ACE!')).toBe(true);
  });
});

describe('bot rally', () => {
  it('plays a long headless match without errors and keeps score sane', () => {
    seed(42);
    const g = new Game();
    const kinds = new Set<string>();
    const hit = g.hit.bind(g);
    g.hit = (p, k, c) => { hit(p, k, c); kinds.add(g.ball.kind); };
    run(g, 60 * 240, bot(g));
    const played = g.games[0] + g.games[1];
    expect(played).toBeGreaterThanOrEqual(2);
    expect(kinds.size).toBeGreaterThanOrEqual(4);
    expect(g.pts.every((p) => p >= 0 && p < 30)).toBe(true);
  });
});
