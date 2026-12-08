import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Ball, BallEvent, solveShot, solveApex } from '../src/ball';
import { Game } from '../src/game';
import { HALF, L, DW, FAR, NEAR, NET_H } from '../src/config';
import { ctrl, run, seed } from './helpers';

function fly(b: Ball) {
  let net = false;
  let maxAtNet = -1;
  for (let i = 0; i < 600; i++) {
    const ev: BallEvent[] = [];
    const y0 = b.y;
    b.step(1 / 120, ev);
    if ((y0 - HALF) * (b.y - HALF) <= 0) maxAtNet = b.z;
    if (ev.some((e) => e.type === 'net')) net = true;
    const bo = ev.find((e) => e.type === 'bounce');
    if (bo) return { ...bo, net, maxAtNet };
  }
  throw new Error('never landed');
}

beforeEach(() => { vi.restoreAllMocks(); seed(7); });

describe('solveShot', () => {
  const cases = [
    { from: [1, L - 0.5, 0.9], to: [-2.5, 3], speed: 20, g: 9.8 * 1.75 },
    { from: [-3, L + 1, 0.5], to: [3, 1.5], speed: 27, g: 9.8 * 1.75 },
    { from: [0, 2, 1.2], to: [1, L - 2], speed: 15, g: 9.8 * 0.75 },
    { from: [2, L - 1, 0.7], to: [0, 2], speed: 33, g: 9.8 * 1.45 },
  ];
  for (const c of cases) {
    it(`lands near target and clears the net (${c.speed} m/s)`, () => {
      const b = new Ball();
      Object.assign(b, { x: c.from[0], y: c.from[1], z: c.from[2], g: c.g });
      solveShot(b, c.to[0], c.to[1], c.speed);
      const r = fly(b);
      expect(r.net).toBe(false);
      expect(Math.hypot(r.x - c.to[0], r.y - c.to[1])).toBeLessThan(0.35);
      expect(r.maxAtNet).toBeGreaterThan(NET_H);
    });
  }

  it('curve is compensated: slice still lands on target', () => {
    const b = new Ball();
    Object.assign(b, { x: 1, y: L - 1, z: 1, g: 9.8 * 0.75, curve: -3 });
    solveShot(b, 3, 3, 16);
    const r = fly(b);
    expect(Math.hypot(r.x - 3, r.y - 3)).toBeLessThan(0.35);
  });

  it('solveApex lob reaches the target', () => {
    const b = new Ball();
    Object.assign(b, { x: 0, y: L - 1, z: 1, g: 9.8 });
    solveApex(b, 2, 2, 7.5);
    const r = fly(b);
    expect(Math.hypot(r.x - 2, r.y - 2)).toBeLessThan(0.35);
  });
});

describe('flat net', () => {
  /** Send a ball across the net at x and height z; report net and tape-clip events. */
  function cross(x: number, z: number) {
    const b = new Ball();
    Object.assign(b, { x, y: HALF + 0.5, z, vx: 0, vy: -10, vz: 0, g: 9.8 });
    const types: string[] = [];
    for (let i = 0; i < 12; i++) {
      const ev: BallEvent[] = [];
      b.step(1 / 120, ev);
      types.push(...ev.map((e) => e.type));
    }
    return types;
  }

  it('a ball near a post at 1.0 m clears the net', () => {
    expect(cross(DW - 0.1, 1.0)).toEqual([]);
  });

  it('the net is the same height in the middle and at the post', () => {
    expect(cross(0, NET_H - 0.2)).toContain('net');
    expect(cross(DW - 0.1, NET_H - 0.2)).toContain('net');
    expect(cross(0, NET_H + 0.05)).toEqual([]);
    expect(cross(DW - 0.1, NET_H + 0.05)).toEqual([]);
  });
});

describe('smash star', () => {
  it('a lob from the far side predicts a star on the near side', () => {
    const g = new Game();
    g.phase = 'rally';
    const b = g.ball;
    b.held = false; b.inPlay = true;
    Object.assign(b, { x: 0.4, y: 1.3, z: 1 });
    g.far.x = 0; g.far.y = 1;
    g.far.setState('ready');
    g.hit(g.far, 'lob', ctrl());
    expect(g.smashMark).not.toBeNull();
    expect(g.smashMark!.y).toBeGreaterThan(HALF);
  });
});

describe('shot input grammar', () => {
  /** Far player hits a topspin at the near player standing at the contact spot; returns the near shot kind. */
  function receive(presses: Record<number, Partial<ReturnType<typeof ctrl>>>) {
    const g = new Game();
    g.phase = 'rally';
    const b = g.ball;
    b.held = false; b.inPlay = true;
    Object.assign(b, { x: 0.4, y: 1.3, z: 1 });
    g.far.x = 0; g.far.y = 1;
    g.hit(g.far, 'top', ctrl());
    g.hitstop = 0;
    g.far.setState('idle');
    const sim = b.clone();
    let bounces = 0;
    for (let i = 0; i < 400; i++) {
      const ev: BallEvent[] = [];
      sim.step(1 / 60, ev);
      bounces += ev.filter((e) => e.type === 'bounce').length;
      if (bounces === 1 && sim.z > 0.5 && sim.z < 1.3) break;
    }
    g.near.reset(sim.x - 0.8, sim.y + 0.2, 'idle');
    let charge = 0;
    for (let f = 0; f < 300 && b.lastHitter !== NEAR; f++) {
      charge = Math.max(charge, g.near.charge());
      g.update(1 / 60, ctrl(presses[f] ?? {}));
    }
    expect(b.lastHitter).toBe(NEAR);
    return { kind: b.kind, charge };
  }

  it('A alone readies an uncharged topspin; A,A charges', () => {
    expect(receive({ 5: { aPressed: true } })).toMatchObject({ kind: 'top' });
    expect(receive({ 5: { aPressed: true } }).charge).toBeLessThanOrEqual(0.25);
    expect(receive({ 5: { aPressed: true }, 9: { aPressed: true } }).charge).toBe(1);
  });
  it('A+B is flat, A..B lob, B..A drop', () => {
    expect(receive({ 5: { aPressed: true, bPressed: true } }).kind).toBe('flat');
    expect(receive({ 5: { aPressed: true }, 7: { bPressed: true } }).kind).toBe('flat');
    expect(receive({ 5: { aPressed: true }, 15: { bPressed: true } }).kind).toBe('lob');
    expect(receive({ 5: { bPressed: true }, 15: { aPressed: true } }).kind).toBe('drop');
  });
  it('cancel drops the charge', () => {
    const g = new Game();
    g.phase = 'rally';
    Object.assign(g.ball, { held: false, inPlay: true, lastHitter: FAR, x: 0, y: 3, z: 1, vx: 0, vy: 1, vz: 2 });
    g.near.state = 'idle';
    g.update(1 / 60, ctrl({ aPressed: true }));
    expect(g.near.state).toBe('ready');
    g.update(1 / 60, ctrl({ cancel: true }));
    expect(g.near.state).toBe('idle');
  });
});
