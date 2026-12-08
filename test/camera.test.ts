import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { captureState, restoreState } from '../src/net';
import { VIEW, WORLD_W, WORLD_H, DW, NEAR } from '../src/config';
import { px } from '../src/projection';
import { bot, ctrl, run, seed } from './helpers';

beforeEach(() => { vi.restoreAllMocks(); seed(3); });

/** Screen x of a player's feet. */
const screenX = (g: Game, i: number) => px(g.players[i].x, g.players[i].y) - g.camX;

describe('sideways camera', () => {
  it('keeps the human player fully on screen through long rallies', () => {
    const g = new Game();
    const c = bot(g);
    let min = VIEW, max = 0, minCam = WORLD_W, maxCam = 0;
    for (let f = 0; f < 60 * 120; f++) {
      g.update(1 / 60, c());
      const x = screenX(g, NEAR);
      min = Math.min(min, x); max = Math.max(max, x);
      minCam = Math.min(minCam, g.camX); maxCam = Math.max(maxCam, g.camX);
      expect(g.camX).toBeGreaterThanOrEqual(0);
      expect(g.camX).toBeLessThanOrEqual(WORLD_W - VIEW);
      expect(g.camY).toBeGreaterThanOrEqual(0);
      expect(g.camY).toBeLessThanOrEqual(WORLD_H - VIEW);
    }
    expect(min).toBeGreaterThanOrEqual(8);
    expect(max).toBeLessThanOrEqual(VIEW - 8);
    expect(maxCam - minCam).toBeGreaterThan(10); // it really pans
  });

  it('follows the player out wide, past the doubles sideline', () => {
    const g = new Game();
    const centre = (WORLD_W - VIEW) / 2;
    const p = g.near;
    run(g, 10);
    g.phase = 'rally';
    g.ball.visible = false;
    p.x = DW + 3;
    run(g, 120, () => ctrl({ mx: 1 }));
    expect(g.camX).toBeGreaterThan(centre + 30);
    expect(screenX(g, NEAR)).toBeLessThanOrEqual(VIEW - 8);
  });

  it('is part of replays and online state', () => {
    const g = new Game();
    g.camX = 37;
    const snap = g.snapshot();
    g.camX = 0;
    g.applySnap(snap);
    expect(g.camX).toBe(37);
    const s = captureState(g);
    g.camX = 5;
    restoreState(g, s);
    expect(g.camX).toBe(37);
  });
});
