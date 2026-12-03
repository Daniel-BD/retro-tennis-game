import { describe, it, expect } from 'vitest';
import { Score, FORMATS } from '../src/score';
import { FAR, NEAR } from '../src/config';

const fmt = (name: string) => FORMATS.find((f) => f.name === name)!;
const game = (s: Score, w: 0 | 1) => { for (let i = 0; i < 4; i++) s.point(w); };

describe('Score', () => {
  it('one game format ends after a single game', () => {
    const s = new Score(fmt('ONE GAME'), NEAR);
    game(s, FAR);
    expect(s.winner).toBe(FAR);
  });

  it('a set needs a two game lead, else a tie-break at 6-6', () => {
    const s = new Score(fmt('ONE SET'), NEAR);
    for (let i = 0; i < 5; i++) { game(s, NEAR); game(s, FAR); }
    expect(s.games).toEqual([5, 5]);
    game(s, NEAR);
    expect(s.winner).toBeNull();
    game(s, FAR);
    expect(s.tiebreak).toBe(true);
    expect(s.label(NEAR)).toBe('0-0');
  });

  it('tie-break: first to 7 by 2, server rotates 1 then every 2 points', () => {
    const s = new Score(fmt('ONE SET'), NEAR);
    for (let i = 0; i < 6; i++) { game(s, NEAR); game(s, FAR); }
    expect(s.tiebreak).toBe(true);
    const first = s.server;
    const servers = [first];
    for (let i = 0; i < 6; i++) { s.point(i % 2 === 0 ? NEAR : FAR); servers.push(s.server); }
    expect(servers).toEqual([first, 1 - first, 1 - first, first, first, 1 - first, 1 - first]);
    for (let i = 0; i < 3; i++) s.point(NEAR); // 6-3
    expect(s.winner).toBeNull();
    s.point(NEAR);
    expect(s.winner).toBe(NEAR);
    expect(s.history).toEqual([[6, 7]]);
  });

  it('best of 3 needs two sets', () => {
    const s = new Score(fmt('BEST OF 3'), NEAR);
    for (let i = 0; i < 6; i++) game(s, NEAR);
    expect(s.sets).toEqual([0, 1]);
    expect(s.winner).toBeNull();
    for (let i = 0; i < 6; i++) game(s, FAR);
    for (let i = 0; i < 6; i++) game(s, NEAR);
    expect(s.winner).toBe(NEAR);
  });

  it('short sets go to a tie-break at 4-4', () => {
    const s = new Score(fmt('SHORT SET'), FAR);
    for (let i = 0; i < 4; i++) { game(s, NEAR); game(s, FAR); }
    expect(s.tiebreak).toBe(true);
  });

  it('serve alternates every game and deuce side alternates every point', () => {
    const s = new Score(fmt('ONE SET'), NEAR);
    expect(s.deuceSide).toBe(true);
    s.point(FAR);
    expect(s.deuceSide).toBe(false);
    for (let i = 0; i < 3; i++) s.point(FAR);
    expect(s.server).toBe(FAR);
  });

  it('labels deuce and advantage from a side', () => {
    const s = new Score(fmt('ONE SET'), NEAR);
    for (let i = 0; i < 3; i++) { s.point(NEAR); s.point(FAR); }
    expect(s.label(NEAR)).toBe('DEUCE');
    s.point(FAR);
    expect(s.label(NEAR)).toBe('AD CPU');
    expect(s.label(FAR, 'CPU', 'YOU')).toBe('AD CPU');
  });
});
