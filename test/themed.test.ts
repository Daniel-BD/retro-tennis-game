import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Ball } from '../src/ball';
import { Game } from '../src/game';
import { COURTS, courtById } from '../src/courts';
import { app } from '../src/app';
import { checkUnlocks } from '../src/unlocks';
import { DW, HALF } from '../src/config';
import { ctrl, run, seed } from './helpers';

beforeEach(() => {
  vi.restoreAllMocks();
  seed(3);
  app.save.records = {};
  app.save.unlocks = [];
  app.save.tour.best = 0;
});

describe('themed courts', () => {
  it('four themed courts, each locked behind an unlock id with its own gimmick', () => {
    const themed = COURTS.filter((c) => c.unlock);
    expect(themed.map((c) => c.gimmick).sort()).toEqual(['bumpers', 'ice', 'night', 'wind']);
  });

  it('wind pushes a ball in the air sideways', () => {
    const fly = (wind: number) => {
      const b = new Ball();
      Object.assign(b, { x: 0, y: 2, z: 1, vx: 0, vy: 15, vz: 4, g: 9.8, wind });
      for (let i = 0; i < 60; i++) b.step(1 / 60);
      return b.x;
    };
    expect(fly(2)).toBeGreaterThan(0.5);
    expect(fly(-2)).toBeLessThan(-0.5);
    expect(fly(0)).toBeCloseTo(0);
  });

  it('beach sets a new wind each point', () => {
    const g = new Game({ court: courtById('beach') });
    const winds = new Set<number>();
    for (let i = 0; i < 8; i++) { g.startPoint(); winds.add(g.ball.wind); }
    expect(winds.size).toBeGreaterThan(2);
  });

  it('ice lets players slide much further', () => {
    const slide = (id: string) => {
      const g = new Game({ court: courtById(id) });
      const p = g.near;
      p.vx = 7;
      const x0 = p.x;
      for (let i = 0; i < 90; i++) p.move(0, 0, 1, 1 / 60, -99, 99, -99, 99);
      return p.x - x0;
    };
    expect(slide('ice')).toBeGreaterThan(slide('hard') * 2);
  });

  it('bumpers knock a passing ball back toward the court', () => {
    const g = new Game({ court: courtById('warehouse') });
    expect(g.bumpers.length).toBe(4);
    const u = g.bumpers.find((k) => k.x > 0 && k.y < HALF)!;
    const b = g.ball;
    b.held = false; b.visible = true; b.inPlay = true;
    Object.assign(b, { x: u.x - 1.5, y: u.y, z: 0.6, vx: 12, vy: 0, vz: 0 });
    g.phase = 'rally';
    run(g, 20, () => ctrl());
    expect(b.vx).toBeLessThan(0);
    expect(b.x).toBeLessThan(DW + 1.4);
  });

  it('unlock rules grant courts from mini-game records and the tour', () => {
    expect(checkUnlocks()).toEqual([]);
    app.save.records['mg-star'] = 450;
    expect(checkUnlocks()).toEqual(['SUNNY BEACH COURT']);
    app.save.tour.best = 3;
    expect(checkUnlocks()).toContain('ROOFTOP NIGHT COURT');
    app.save.records['mg-rings'] = 2000;
    expect(checkUnlocks()).toContain('BUMPER DEPOT COURT');
    expect(checkUnlocks()).toEqual([]); // nothing twice
  });
});
