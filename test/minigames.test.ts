import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { StarSmash, TargetRush, PanelWall, SkyRings } from '../src/minigames';
import { HALF, SW, NEAR, FAR, L } from '../src/config';
import { app } from '../src/app';
import { ctrl, run, seed } from './helpers';

beforeEach(() => {
  vi.restoreAllMocks();
  app.save.records = {};
  app.save.unlocks = [];
});

/** Put the ball in flight as the player's return. */
function myBall(g: Game, kind: string) {
  const b = g.ball;
  b.inPlay = true;
  b.held = false;
  b.visible = true;
  b.lastHitter = NEAR;
  b.kind = kind as never;
}

describe('mini-games', () => {
  it('star smash: the machine feeds smashable lobs', () => {
    seed(2);
    const g = new Game();
    const mg = new StarSmash();
    mg.attach(g);
    let smashable = 0;
    for (let f = 0; f < 60 * 12; f++) {
      g.update(1 / 60, ctrl());
      const b = g.ball;
      if (b.inPlay && b.lastHitter === FAR && b.y > HALF + 1 && b.vz < 0 && b.z > 2.4 && b.z < 3.5) smashable++;
    }
    console.log('star feeds', mg.fed, 'smashable frames', smashable);
    expect(mg.fed).toBeGreaterThanOrEqual(2);
    expect(smashable).toBeGreaterThan(mg.fed * 3); // several frames of smash window per ball
  });

  it('star smash: combo scoring and the ball count', () => {
    const g = new Game();
    const mg = new StarSmash();
    mg.attach(g);
    mg.balls = 2;
    mg.star = { x: 1, y: 4 };
    myBall(g, 'smash');
    mg.events(g, [{ type: 'bounce', x: 1.3, y: 4.2 }]);
    expect(mg.score).toBe(100);
    myBall(g, 'smash');
    mg.star = { x: -2, y: 6 };
    mg.events(g, [{ type: 'bounce', x: -2, y: 6 }]);
    expect(mg.score).toBe(300); // 100 + 200
    expect(mg.over).toBe(true);
    expect(app.save.records['mg-star']).toBe(300);
  });

  it('target rush: hitting the lit zone scores and moves it', () => {
    const g = new Game();
    const mg = new TargetRush();
    mg.attach(g);
    const t = mg.targets[0];
    myBall(g, 'top');
    mg.events(g, [{ type: 'bounce', x: (t.x0 + t.x1) / 2, y: (t.y0 + t.y1) / 2 }]);
    expect(mg.score).toBe(100);
    expect(mg.targets[0]).not.toBe(t);
    myBall(g, 'top');
    mg.events(g, [{ type: 'bounce', x: 0, y: L - 1 }]); // landed on your own side
    expect(mg.combo).toBe(0);
  });

  it('target rush ends when time runs out and unlocks the wall on a big score', () => {
    const g = new Game();
    const mg = new TargetRush();
    mg.attach(g);
    mg.score = 900;
    mg.timeLeft = 0.05;
    run(g, 10);
    expect(mg.over).toBe(true);
    expect(g.phase).toBe('over');
    expect(app.save.unlocks).toContain('mg-wall');
    expect(mg.earned).toContain('PANEL WALL');
  });

  it('panel wall: the ball rebounds and the right panel counts', () => {
    const g = new Game();
    const mg = new PanelWall();
    mg.attach(g);
    myBall(g, 'top');
    const b = g.ball;
    // Panel 1 is top-left: x near -SW, z between 3 and 4.5.
    b.x = -SW + 0.5; b.y = 0.2; b.z = 3.8; b.vx = 0; b.vy = -18; b.vz = 0;
    run(g, 6);
    expect(mg.nextPanel).toBe(2);
    expect(b.vy).toBeGreaterThan(0);
    expect(b.lastHitter).toBe(FAR);
    // A wrong panel doesn't count.
    myBall(g, 'top');
    b.x = SW - 0.5; b.y = 0.2; b.z = 0.5; b.vy = -18; b.vz = 0;
    run(g, 6);
    expect(mg.nextPanel).toBe(2);
  });

  it('sky rings: through the ring and in doubles each time', () => {
    const g = new Game();
    const mg = new SkyRings();
    mg.attach(g);
    mg.ring = { x: 0.5, z: 2 };
    for (const expected of [100, 300, 700]) {
      myBall(g, 'top');
      const b = g.ball;
      b.x = 0.5; b.y = HALF + 0.3; b.z = 2; b.vx = 0; b.vy = -15; b.vz = 0;
      mg.ring = { x: 0.5, z: 2 };
      run(g, 3);
      expect(mg.thru).toBe(true);
      mg.events(g, [{ type: 'bounce', x: 0, y: 4 }]);
      expect(mg.score).toBe(expected);
    }
  });

  it('one vs two: three players, the lone player covers the whole side', () => {
    seed(4);
    const g = new Game({ count: 3, doubles: true, humans: [false, false, false] });
    expect(g.players.length).toBe(3);
    expect(g.team(NEAR).length).toBe(1);
    expect(g.team(FAR).length).toBe(2);
    let points = 0;
    const pt = g.pointTo.bind(g);
    g.pointTo = (w, t, r) => { if (g.phase !== 'dead' && g.phase !== 'over') points++; pt(w, t, r); };
    run(g, 60 * 120);
    expect(points).toBeGreaterThan(4);
  });
});
