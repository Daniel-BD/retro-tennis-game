import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { Score, FORMATS } from '../src/score';
import { FAR, NEAR, L, DW } from '../src/config';
import { ctrl, run, seed } from './helpers';
import { AI, LEVELS } from '../src/ai';

beforeEach(() => vi.restoreAllMocks());

describe('score stakes', () => {
  it('knows match, set and break points', () => {
    const s = new Score(FORMATS[0], NEAR); // one game
    s.pts = [0, 3];
    expect(s.stakes(NEAR)).toBe('match');
    expect(s.stakes(FAR)).toBe(null);
    const t = new Score(FORMATS[2], NEAR);
    t.games = [2, 5];
    t.pts = [0, 3];
    expect(t.stakes(NEAR)).toBe('match'); // one set: the set is the match
    const b = new Score(FORMATS[3], NEAR);
    b.pts = [3, 1];
    expect(b.stakes(FAR)).toBe('game');
    b.games = [5, 3];
    expect(b.stakes(FAR)).toBe('set');
    // stakes() never changes the real score
    expect(b.pts).toEqual([3, 1]);
  });

  it('formats point scores for the panel', () => {
    const s = new Score(FORMATS[2], NEAR);
    s.pts = [3, 4];
    expect(s.pointText(NEAR)).toBe('AD');
    expect(s.pointText(FAR)).toBe('');
    s.pts = [2, 1];
    expect(s.pointText(FAR)).toBe('30');
    expect(s.pointText(NEAR)).toBe('15');
  });
});

describe('between points', () => {
  it('players walk back to position instead of teleporting', () => {
    const g = new Game();
    g.phase = 'rally';
    g.near.x = 4;
    g.near.y = HALFNEAR;
    g.pointTo(NEAR, '');
    const start = { x: g.near.x, y: g.near.y };
    let maxStep = 0;
    let px = g.near.x, py = g.near.y;
    let served = false;
    for (let f = 0; f < 60 * 6 && !served; f++) {
      g.update(1 / 60, ctrl());
      maxStep = Math.max(maxStep, Math.hypot(g.near.x - px, g.near.y - py));
      px = g.near.x; py = g.near.y;
      served = (g.phase as string) === 'serve';
    }
    expect(served).toBe(true);
    expect(Math.hypot(g.near.x - start.x, g.near.y - start.y)).toBeGreaterThan(3);
    expect(maxStep).toBeLessThan(0.6); // no big jump on the way back
  });

  it('a ball kid fetches the dead ball', () => {
    const g = new Game();
    g.phase = 'rally';
    g.ball.inPlay = true;
    g.ball.held = false;
    g.ball.visible = true;
    g.ball.x = DW + 1;
    g.ball.y = L / 2 + 3;
    g.ball.z = 0;
    g.ball.vx = g.ball.vy = g.ball.vz = 0;
    g.pointTo(NEAR, '');
    run(g, 60);
    expect(g.kids.some((k) => k.run)).toBe(true);
    run(g, 30);
    expect(g.ball.visible).toBe(false);
  });

  it('records play for a replay after a smash winner', () => {
    seed(9);
    const g = new Game({ humans: [false, false] });
    g.brains = [new AI(FAR, LEVELS[3]), new AI(NEAR, LEVELS[3])];
    let replays = 0;
    for (let f = 0; f < 60 * 600 && g.phase !== 'over'; f++) {
      g.update(1 / 60, ctrl());
      if (g.replayReady) { expect(g.snaps.length).toBeGreaterThan(30); replays++; g.replayReady = null; }
    }
    expect(replays).toBeGreaterThan(0);
    // Applying a snapshot and then the live state back restores the positions.
    const live = g.snapshot();
    g.applySnap({ ...live, players: live.players.map((p) => ({ ...p, x: 99 })) });
    expect(g.near.x).toBe(99);
    g.applySnap(live);
    expect(g.near.x).not.toBe(99);
  });

  it('the match point replay replays the rally, not the end-of-match poses', () => {
    seed(4);
    const g = new Game({ humans: [false, false], format: FORMATS[0] });
    g.brains = [new AI(FAR, LEVELS[3]), new AI(NEAR, LEVELS[3])];
    for (let f = 0; f < 60 * 600 && !(g.phase === 'over' && g.deadAge > 1); f++) g.update(1 / 60, ctrl());
    expect(g.replayReady).toBe('match');
    const live = g.snapshot();
    const frames = g.snaps.slice(-210);
    // Most replayed frames are live play, so players run and swing instead of standing in victory/defeat poses.
    expect(frames.filter((s) => s.phase === 'rally').length).toBeGreaterThan(frames.length / 2);
    g.applySnap(frames[0]);
    expect(g.phase).not.toBe('over');
    g.applySnap(live);
    expect(g.phase).toBe('over');
  });
});

const HALFNEAR = L - 8;
