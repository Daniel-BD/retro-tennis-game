import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  newTour, statsOf, train, decay, passExam, failExam, EXAMS, RANKS, tourChar, examOpponent, xpForScore, statFromXp,
} from '../src/tour';
import { Game } from '../src/game';
import { NEAR } from '../src/config';
import { charById } from '../src/characters';
import { courtById } from '../src/courts';
import { migrate } from '../src/save';
import { ctrl, seed } from './helpers';

beforeEach(() => vi.restoreAllMocks());

describe('tour progression', () => {
  it('starts everyone at 2 and grows stats half a point per 10 XP, up to 5', () => {
    const t = newTour();
    expect(statsOf(t)).toEqual({ speed: 2, power: 2, spin: 2, control: 2 });
    expect(xpForScore(0)).toBe(1);
    expect(xpForScore(750)).toBe(7);
    expect(xpForScore(5000)).toBe(10);
    const r = train(t, 'power', 1000);
    expect(r).toEqual({ xp: 10, before: 2, after: 2.5 });
    for (let i = 0; i < 10; i++) train(t, 'power', 1000);
    expect(statsOf(t).power).toBe(5);
    expect(statFromXp(999)).toBe(5);
  });

  it('untrained stats slip after an exam; trained ones are safe once', () => {
    const t = newTour();
    t.xp = { speed: 10, power: 10, spin: 10, control: 0 };
    train(t, 'speed', 100);
    const slipped = decay(t);
    expect(slipped.sort()).toEqual(['power', 'spin']);
    expect(t.xp.speed).toBe(11);
    expect(t.xp.power).toBe(7);
    expect(t.xp.control).toBe(0); // nothing to lose
    expect(Object.values(t.trained).every((v) => !v)).toBe(true);
    expect(failExam(t)).toContain('speed'); // not trained since the last exam
  });

  it('exams rank you up, teach the lob then the drop, and unlock Nova and Zed', () => {
    const t = newTour();
    const got: string[][] = [];
    for (let i = 0; i < EXAMS.length; i++) {
      const r = passExam(t);
      expect(r.rank).toBe(RANKS[i + 1]);
      got.push([...r.lessons, ...r.unlocks]);
    }
    expect(got[0]).toEqual(['LOB']);
    expect(got[1]).toEqual(['DROP SHOT']);
    expect(got[4]).toContain('nova');
    expect(got[5]).toContain('zed');
    expect(t.done).toBe(true);
    expect(t.best).toBe(6);
  });

  it('exam data is consistent', () => {
    for (const e of EXAMS) {
      expect(charById(e.rival).id).toBe(e.rival);
      expect(courtById(e.court).id).toBe(e.court);
      if (e.partner) expect(e.rival2).toBeTruthy();
    }
    expect(EXAMS.some((e) => e.partner)).toBe(true); // a doubles exam
    const boss = EXAMS.find((e) => e.boss)!;
    expect(examOpponent(boss).stats.spin).toBe(5);
  });

  it('the tour player wears the chosen look with tour stats', () => {
    const t = newTour();
    t.char = 'mei';
    t.xp.speed = 20;
    const c = tourChar(t);
    expect(c.pal).toBe(charById('mei').pal);
    expect(c.stats.speed).toBe(3);
    expect(c.name).toBe('YOU');
  });

  it('old saves get a complete tour block', () => {
    const d = migrate({ v: 2, tour: { stage: 2, best: 2, char: 'rosa' } } as never);
    expect(d.tour.stage).toBe(2);
    expect(d.tour.xp.speed).toBe(0);
    expect(d.tour.trained.power).toBe(false);
    expect(d.tour.lob).toBe(false);
  });
});

describe('shot lessons', () => {
  it('a player who has not learned the lob cannot play one', () => {
    seed(1);
    const g = new Game();
    const p = g.players[NEAR];
    p.canLob = false;
    g.phase = 'rally';
    g.ball.inPlay = true;
    g.ball.held = false;
    g.ball.lastHitter = 0;
    p.setState('ready');
    p.shot = 'top';
    p.firstT = 0.5; // too late for "together"
    g.shotInput(p, ctrl({ bPressed: true }), 1 / 60);
    expect(p.shot).toBe('top');
    p.canLob = true;
    g.shotInput(p, ctrl({ bPressed: true }), 1 / 60);
    expect(p.shot).toBe('lob');
  });
});

describe('academy map', () => {
  it('is 20×20, closed by trees, and every walkable tile is reachable from the start', async () => {
    const { ACADEMY_MAP, solidAt, TILE } = await import('../src/tourscenes');
    expect(ACADEMY_MAP.length).toBe(20);
    for (const row of ACADEMY_MAP) expect(row.length).toBe(20);
    const seen = new Set<string>();
    const q: [number, number][] = [[10, 16]];
    while (q.length) {
      const [x, y] = q.pop()!;
      const k = `${x},${y}`;
      if (seen.has(k) || solidAt(x * TILE + 4, y * TILE + 4)) continue;
      seen.add(k);
      q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    let open = 0;
    ACADEMY_MAP.forEach((row, y) => [...row].forEach((ch, x) => { if (!solidAt(x * TILE + 4, y * TILE + 4)) { open++; expect(seen.has(`${x},${y}`), `${x},${y} ${ch}`).toBe(true); } }));
    expect(open).toBeGreaterThan(150);
    // NPC spots and the tiles in front of the door, sign and gate are walkable.
    for (const [x, y] of [[5, 4], [10, 5], [14, 9], [15, 14], [10, 18]]) expect(solidAt(x * TILE + 4, y * TILE + 4)).toBe(false);
  });
});
