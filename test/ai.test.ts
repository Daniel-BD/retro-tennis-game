import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { AI, LEVELS } from '../src/ai';
import { FAR, NEAR } from '../src/config';
import { ctrl, seed } from './helpers';

/** AI vs AI for `seconds` of game time; returns match stats. */
export function duel(far: number, near: number, seconds: number, s = 3) {
  seed(s);
  const g = new Game();
  g.brains = [new AI(FAR, LEVELS[far]), new AI(NEAR, LEVELS[near])];
  const kinds: Record<string, number> = {};
  const ends: Record<string, number> = {};
  let hits = 0, points = 0, rally = 0, rallies: number[] = [];
  const hit = g.hit.bind(g);
  g.hit = (p, k, c) => { hit(p, k, c); kinds[g.ball.kind] = (kinds[g.ball.kind] ?? 0) + 1; hits++; rally++; };
  const pointTo = g.pointTo.bind(g);
  g.pointTo = (w, t) => {
    if (g.phase !== 'dead') { points++; ends[t || 'other'] = (ends[t || 'other'] ?? 0) + 1; rallies.push(rally); rally = 0; }
    pointTo(w, t);
  };
  const fault = g.fault.bind(g);
  g.fault = () => { ends.fault = (ends.fault ?? 0) + 1; fault(); };
  const won = [0, 0];
  const pt = g.pointTo;
  g.pointTo = (w, t) => { if (g.phase !== 'dead') won[w]++; pt(w, t); };
  for (let f = 0; f < seconds * 60; f++) g.update(1 / 60, ctrl());
  const avgRally = rallies.reduce((a, b) => a + b, 0) / Math.max(1, rallies.length);
  return { kinds, ends, hits, points, won, avgRally, games: g.games };
}

beforeEach(() => vi.restoreAllMocks());

describe('AI', () => {
  it('rallies with varied shots (PRO vs PRO)', () => {
    const r = duel(2, 2, 600);
    console.log('PRO v PRO', JSON.stringify(r));
    expect(r.points).toBeGreaterThan(20);
    expect(r.avgRally).toBeGreaterThan(2.5);
    expect(Object.keys(r.kinds).length).toBeGreaterThanOrEqual(6);
  });
  it('higher levels beat lower levels', () => {
    const r = duel(0, 3, 600);
    console.log('ROOKIE(far) v ACE(near)', JSON.stringify(r));
    expect(r.won[NEAR]).toBeGreaterThan(r.won[FAR] * 1.5);
    const r2 = duel(1, 2, 600, 9);
    console.log('AMATEUR(far) v PRO(near)', JSON.stringify(r2));
    expect(r2.won[NEAR]).toBeGreaterThan(r2.won[FAR]);
  });
  it('ROOKIE vs ROOKIE still plays points', () => {
    const r = duel(0, 0, 300);
    console.log('ROOKIE v ROOKIE', JSON.stringify(r));
    expect(r.points).toBeGreaterThan(10);
  });
});
