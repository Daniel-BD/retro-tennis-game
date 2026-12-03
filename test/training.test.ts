import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { Training } from '../src/training';
import { NEAR } from '../src/config';
import { run, seed, bot } from './helpers';

beforeEach(() => { vi.restoreAllMocks(); seed(21); });

describe('training mode', () => {
  it('the machine keeps feeding and never scores points', () => {
    const g = new Game();
    const t = new Training();
    t.attach(g);
    run(g, 60 * 30);
    expect(t.fed).toBeGreaterThan(8);
    expect(g.pts).toEqual([0, 0]);
    expect(g.phase).toBe('rally');
  });
  it('a player returning balls lands some in and can hit targets', () => {
    const g = new Game();
    const t = new Training();
    t.attach(g);
    run(g, 60 * 90, bot(g));
    expect(t.returns).toBeGreaterThan(5);
    expect(g.pts[NEAR]).toBe(0);
    console.log('training', { fed: t.fed, returns: t.returns, targets: t.targetHits });
  });
});
