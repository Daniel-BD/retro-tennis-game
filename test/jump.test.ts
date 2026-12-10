import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { FAR, HALF, NEAR, TUNE } from '../src/config';
import { Player } from '../src/player';
import { animPose, jumpLift, JUMP_PX } from '../src/render';
import { ctrl, seed } from './helpers';

beforeEach(() => { vi.restoreAllMocks(); seed(5); });

const DT = 1 / 60;

/** The near player at the service line with a smash (A+B) charged, a high ball dropping right beside them. */
function smashSetup() {
  const g = new Game();
  g.msgs = [];
  g.phase = 'rally';
  const p = g.near;
  p.reset(0, HALF + 5, 'charging');
  p.shot = 'flat';
  Object.assign(g.ball, {
    x: 0.8, y: HALF + 5 - 0.3, z: 3.0, vx: 0, vy: 0.5, vz: -1, g: TUNE.gravity, held: false, visible: true,
    inPlay: true, lastHitter: FAR, isServe: false, spinActive: false, rolling: false,
  });
  g.bounces = 1;
  return g;
}

describe('jumps and landing glides (ticket 42)', () => {
  it('a smash leaps, steps through the jump frames, lands in a squat and glides on toward the net', () => {
    const g = smashSetup();
    const p = g.near;
    g.update(DT, ctrl());
    expect(p.state).toBe('swing');
    expect(p.swingKind).toBe('smash');
    expect(p.airT).toBeGreaterThanOrEqual(0);
    const poses: string[] = [];
    let peak = 0;
    const y0 = p.y;
    let f = 0; // frames of play, not counting the hitstop freeze after the hit
    for (let i = 0; i < 120 && p.state === 'swing'; i++) {
      if (g.hitstop === 0) f++;
      // Pushing sideways in the air does nothing: no steering until the feet are back down.
      g.update(DT, ctrl({ mx: 1 }));
      if (p.airT >= 0) expect(p.vx).toBe(0);
      peak = Math.max(peak, jumpLift(p));
      const pose = animPose(p, g);
      if (poses[poses.length - 1] !== pose) poses.push(pose);
    }
    expect(peak).toBe(JUMP_PX.smash);
    expect(poses.slice(0, 4)).toEqual(['jump0', 'jump1', 'jump2', 'land']);
    // Up for the air time, then the landing; the swing is over once the glide ends.
    expect(f / 60).toBeGreaterThan(TUNE.smashAirTime + TUNE.landTime - 0.05);
    expect(f / 60).toBeLessThan(TUNE.smashAirTime + TUNE.landTime + 0.05);
    expect(p.state).toBe('idle');
    expect(y0 - p.y).toBeGreaterThan(0.05); // slid on toward the net
    expect(y0 - p.y).toBeLessThan(0.4); // ... but only a little
  });

  it('the serve hops up to full stretch and lands a step into the court', () => {
    for (const side of [NEAR, FAR]) {
      const g = new Game({ humans: [true, true] });
      g.msgs = [];
      const sv = g.players[g.serverIdx];
      if (sv.side !== side) continue;
      const y0 = sv.y;
      g.update(DT, ctrl({ aPressed: true })); // toss
      expect(sv.state).toBe('serveToss');
      const poses = new Set<string>();
      let f = 0;
      while (sv.state === 'serveToss' && f++ < 200) {
        const top = g.ball.vz < 0 && g.ball.z < 3.4;
        g.update(DT, ctrl({ aPressed: top }));
        poses.add(animPose(sv, g));
      }
      expect(poses.has('toss0') && poses.has('toss1') && poses.has('toss2')).toBe(true);
      expect(sv.state).toBe('swing');
      expect(sv.airT).toBeGreaterThanOrEqual(0);
      expect(animPose(sv, g)).toBe('reach');
      let peak = 0;
      while (sv.state === 'swing' && f++ < 400) { g.update(DT, ctrl()); peak = Math.max(peak, jumpLift(sv)); }
      expect(peak).toBe(JUMP_PX.serve);
      expect((sv.y - y0) * sv.front).toBeGreaterThan(0.05); // into the court
    }
  });

  it('a new state cuts a jump short (hit by the ball, end of the point)', () => {
    const p = new Player(NEAR);
    p.setState('swing');
    p.jump(0.3);
    expect(p.jumping).toBe(true);
    p.setState('hit');
    expect(p.jumping).toBe(false);
    expect(p.airLift).toBe(0);
  });

  it('a running take-off carries its speed through the air and glides on with it', () => {
    const p = new Player(NEAR);
    p.reset(0, 20, 'swing');
    p.vx = 3;
    p.jump(0.3);
    let landed = false;
    for (let i = 0; i < 18; i++) landed ||= p.stepJump(DT, { x: 0, y: -1 }, -10, 10, 0, 30) === 'landed';
    expect(landed).toBe(true);
    expect(p.x).toBeCloseTo(0.9, 1); // 3 m/s for 0.3 s, no steering, no drag
    expect(p.vx).toBeCloseTo(3, 5);
    expect(p.vy).toBe(0); // already fast enough: no extra push toward the net
    p.stepJump(DT, { x: 0, y: -1 }, -10, 10, 0, 30);
    expect(p.vx).toBeLessThan(3); // braking gently while gliding
    expect(p.vx).toBeGreaterThan(2.8);
  });
});
