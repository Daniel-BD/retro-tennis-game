import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { TUNE } from '../src/config';
import { animFrame, FINISH_T } from '../src/render';
import { seed } from './helpers';

beforeEach(() => { vi.restoreAllMocks(); seed(3); });

/** A game in play with the near (or far) player standing still mid-court and the ball out of the way. */
function setup(who: 'near' | 'far' = 'near') {
  const g = new Game();
  g.phase = 'rally';
  const p = who === 'near' ? g.near : g.far;
  p.reset(0, who === 'near' ? 20 : 3, 'idle');
  g.ball.visible = true;
  g.ball.z = 1;
  return { g, p };
}
/** Run the player at (vx, vy) m/s for `t` seconds of game time and return the frame shown. */
function runAt(g: Game, p: Game['near'], vx: number, vy: number, t = 0.3) {
  let f = animFrame(p, g);
  for (let s = 0; s < t; s += 1 / 60) {
    p.vx = vx; p.vy = vy; p.animDist += Math.hypot(vx, vy) / 60;
    g.time += 1 / 60;
    f = animFrame(p, g);
  }
  return f;
}

describe('facing eight ways (ticket 45)', () => {
  it('a player running freely turns toward where they run', () => {
    const cases: [number, number, string, boolean][] = [
      [6, 0, 'side', false], [-6, 0, 'side', true],
      [5, -5, 'back3', false], [-5, -5, 'back3', true],
      [0, -6, 'back', false],
      [5, 5, 'front3', false], [-5, 5, 'front3', true],
      [0, 6, 'front', false],
    ];
    for (const [vx, vy, view, mirror] of cases) {
      const { g, p } = setup();
      const f = runAt(g, p, vx, vy);
      expect(f.view, `${vx},${vy}`).toBe(view);
      expect(f.mirror, `${vx},${vy}`).toBe(mirror);
      expect(f.pose).toMatch(/^run[0-5]$/);
    }
  });

  it('the far player too: running toward the net it faces us, away from it shows its back', () => {
    const { g, p } = setup('far');
    expect(runAt(g, p, 0, 6).view).toBe('front');
    const b = setup('far');
    expect(runAt(b.g, b.p, 0, -6).view).toBe('back');
    const c = setup('far');
    expect(runAt(c.g, c.p, 6, 0).view).toBe('side');
  });

  it('standing still, every player squares up to the net', () => {
    const { g, p } = setup();
    runAt(g, p, 6, 0);
    expect(runAt(g, p, 0, 0, 0.05).view).toBe('back');
    const far = setup('far');
    expect(runAt(far.g, far.p, 0, 0, 0.05).view).toBe('front');
  });

  it('a slow step back is a backpedal, still facing the net', () => {
    const { g, p } = setup();
    expect(runAt(g, p, 0, 2).view).toBe('back');
  });

  it('a quick wiggle does not flip the body round', () => {
    const { g, p } = setup();
    runAt(g, p, 6, 0); // running right, in profile
    // two frames of a run up the court, then right again
    expect(runAt(g, p, 0, -6, 2 / 60).view).toBe('side');
    expect(runAt(g, p, 6, 0, 2 / 60).view).toBe('side');
    // a real change of direction does turn
    expect(runAt(g, p, 0, -6, 0.3).view).toBe('back');
  });

  it('a readied player stays squared up to the net, racket taken back on the ball side', () => {
    const { g, p } = setup();
    p.setState('ready');
    g.ball.x = p.x + 2; // forehand side of a right-handed near player
    expect(animFrame(p, g)).toMatchObject({ view: 'back', pose: 'foreW' });
    g.ball.x = p.x - 2;
    expect(animFrame(p, g).pose).toBe('backW');
    expect(runAt(g, p, 0, -6).view).toBe('back'); // running up the court with the racket ready
  });

  it('a readied player running sideways turns side-on with the racket already back (ticket 46)', () => {
    const { g, p } = setup();
    p.setState('ready');
    expect(runAt(g, p, 6, 0)).toMatchObject({ view: 'side', mirror: false });
    expect(animFrame(p, g).pose).toMatch(/^wrun[0-5]$/);
    const l = setup();
    l.p.setState('charging');
    expect(runAt(l.g, l.p, -6, 0)).toMatchObject({ view: 'side', mirror: true });
  });

  it('a stroke started on the run sideways is played in profile, start to finish (ticket 46)', () => {
    for (const [vx, kind] of [[6, 'fore'], [-6, 'back']] as const) {
      const { g, p } = setup();
      p.setState('ready');
      runAt(g, p, vx, 0);
      p.setState('swing');
      p.swingKind = kind;
      const seen: string[] = [];
      const t0 = g.time;
      for (let t = 0; t < TUNE.swingTime; t += 1 / 120) {
        p.stateT = t;
        g.time = t0 + t; // the swing and the game clock run together
        p.vx = vx * (1 - t / TUNE.swingTime); // slowing down through the swing doesn't turn the body
        const f = animFrame(p, g);
        expect(f.view).toBe('side');
        expect(f.mirror).toBe(vx < 0);
        if (seen[seen.length - 1] !== f.pose) seen.push(f.pose);
      }
      expect(seen).toEqual([`${kind}0`, `${kind}1`, `${kind}2`]);
      p.setState('idle');
      p.vx = 0;
      p.stateT = FINISH_T / 2;
      expect(animFrame(p, g)).toMatchObject({ view: 'side', pose: `${kind}2` });
    }
  });

  it('a stroke from standing still faces the net as before', () => {
    const { g, p } = setup();
    p.setState('swing');
    p.swingKind = 'back';
    expect(animFrame(p, g)).toMatchObject({ view: 'back', pose: 'back0' });
  });

  it('a smash jumped on the run sideways is in profile too; a serve never is (ticket 46)', () => {
    const { g, p } = setup();
    p.setState('charging');
    runAt(g, p, -6, 0);
    p.setState('swing');
    p.swingKind = 'smash';
    p.jump(TUNE.smashAirTime);
    const seen: string[] = [];
    while (p.airT >= 0 && p.airT < p.airDur) {
      const f = animFrame(p, g);
      expect(f).toMatchObject({ view: 'side', mirror: true });
      if (seen[seen.length - 1] !== f.pose) seen.push(f.pose);
      p.airT += 1 / 60; p.stateT += 1 / 60; g.time += 1 / 60;
    }
    expect(seen).toEqual(['jump0', 'jump1', 'jump2']);
    p.airT = -1; p.landT = 0;
    expect(animFrame(p, g)).toMatchObject({ view: 'side', pose: 'land' });

    const s = setup();
    s.p.setState('ready');
    runAt(s.g, s.p, 6, 0);
    s.p.setState('swing');
    s.p.swingKind = 'serve';
    s.p.jump(TUNE.serveAirTime);
    expect(animFrame(s.p, s.g)).toMatchObject({ view: 'back', pose: 'reach' });
  });

  it('a groundstroke steps through contact, follow-through and finish, which holds a moment after', () => {
    for (const kind of ['fore', 'back'] as const) {
      const { g, p } = setup();
      p.setState('swing');
      p.swingKind = kind;
      const seen: string[] = [];
      for (let t = 0; t < TUNE.swingTime; t += 1 / 120) {
        p.stateT = t;
        const pose = animFrame(p, g).pose;
        if (seen[seen.length - 1] !== pose) seen.push(pose);
      }
      expect(seen).toEqual([`${kind}0`, `${kind}1`, `${kind}2`]);
      p.setState('idle');
      p.stateT = FINISH_T / 2;
      expect(animFrame(p, g).pose).toBe(`${kind}2`);
      p.stateT = FINISH_T + 0.01;
      expect(animFrame(p, g).pose).not.toBe(`${kind}2`);
    }
  });

  it('a dive is drawn in profile toward the dive: launch, flat out, the belly glide, then up', () => {
    for (const dir of [1, -1]) {
      const { g, p } = setup();
      p.setState('dive');
      p.diveDir = dir;
      const seen: string[] = [];
      const note = () => {
        const f = animFrame(p, g);
        expect(f.view).toBe('side');
        expect(f.mirror).toBe(dir < 0);
        if (seen[seen.length - 1] !== f.pose) seen.push(f.pose);
      };
      for (let t = 0; t < TUNE.diveTime; t += 1 / 60) { p.stateT = t; note(); }
      p.setState('down');
      for (let t = 0; t < TUNE.downTime + TUNE.getupTime; t += 1 / 60) { p.stateT = t; note(); }
      expect(seen).toEqual(['diveA', 'diveB', 'belly', 'kneel', 'rise']);
    }
  });
});
