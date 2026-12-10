import { describe, expect, it } from 'vitest';
import { blink, bumperLook, drift, flake, forklift, hash, leaf, sway, whitecap, windowLit, wrap } from '../src/scenery';
import { BUMP_FLASH } from '../src/config';

const times = Array.from({ length: 600 }, (_, i) => i * 0.05);

describe('scenery helpers (ticket 44)', () => {
  it('hash is repeatable and spread over [0, 1)', () => {
    expect(hash(3, 4)).toBe(hash(3, 4));
    const v = Array.from({ length: 2000 }, (_, i) => hash(i, 7));
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...v)).toBeLessThan(1);
    const mean = v.reduce((a, b) => a + b) / v.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });

  it('wrap and blink', () => {
    expect(wrap(-1, 10)).toBe(9);
    expect(wrap(23, 10)).toBe(3);
    const on = times.filter((t) => blink(t, 1, 0.25)).length / times.length;
    expect(on).toBeCloseTo(0.25, 1);
  });

  it('tree crowns lean at most a pixel, and do lean sometimes', () => {
    const s = times.flatMap((t) => [0, 40, 130].map((x) => sway(t, x)));
    expect(s.every((v) => Math.abs(v) <= 1)).toBe(true);
    expect(s).toContain(1);
    expect(s).toContain(-1);
    expect(s.filter((v) => v === 0).length).toBeGreaterThan(s.length / 3);
  });

  it('leaves fall inside the strip, and only part of the time', () => {
    const ls = times.map((t) => leaf(2, t, 288, 9));
    const falling = ls.filter((l) => l);
    expect(falling.length).toBeGreaterThan(0);
    expect(falling.length).toBeLessThan(ls.length);
    for (const l of falling) {
      expect(l!.x).toBeGreaterThanOrEqual(0);
      expect(l!.x).toBeLessThan(288);
      expect(l!.y).toBeGreaterThanOrEqual(1);
      expect(l!.y).toBeLessThanOrEqual(9);
    }
  });

  it('whitecaps swell and break, and drift with the wind', () => {
    const lens = times.map((t) => whitecap(5, t, 0, 288).len);
    expect(Math.min(...lens)).toBe(0);
    expect(Math.max(...lens)).toBeGreaterThan(1);
    expect(Math.max(...lens)).toBeLessThanOrEqual(4);
    // Over one second a right wind carries a cap further right than a left wind (no wrap at this spot).
    const moved = (wind: number) => wrap(whitecap(5, 1, wind, 288).x - whitecap(5, 0, wind, 288).x + 144, 288) - 144;
    expect(moved(2)).toBeGreaterThan(moved(-2));
    expect(moved(2)).toBeGreaterThan(0);
    expect(moved(-2)).toBeLessThan(0);
  });

  it('drift enters and leaves beyond both edges', () => {
    const xs = times.map((t) => drift(t, 10, 100, 8));
    expect(Math.min(...xs)).toBeLessThan(0);
    expect(Math.max(...xs)).toBeGreaterThan(100);
  });

  it('city windows: about half lit, and they switch over time', () => {
    const lit = Array.from({ length: 400 }, (_, i) => windowLit(i, 3)).filter(Boolean).length;
    expect(lit).toBeGreaterThan(140);
    expect(lit).toBeLessThan(260);
    const changed = Array.from({ length: 50 }, (_, i) => times.some((t) => windowLit(i, t) !== windowLit(i, 0)));
    expect(changed.filter(Boolean).length).toBeGreaterThan(25);
  });

  it('the forklift stays in the strip, turns round, and stops to load', () => {
    const fs = Array.from({ length: 1200 }, (_, i) => forklift(i * 0.1, 288));
    for (const f of fs) {
      expect(f.x).toBeGreaterThanOrEqual(2);
      expect(f.x + 8).toBeLessThan(288);
    }
    expect(fs.some((f) => f.dir > 0)).toBe(true);
    expect(fs.some((f) => f.dir < 0)).toBe(true);
    expect(fs.some((f) => !f.moving)).toBe(true);
    // Out with a crate, back empty.
    expect(fs.filter((f) => f.moving && f.dir > 0).every((f) => f.loaded)).toBe(true);
    expect(fs.filter((f) => f.moving && f.dir < 0).every((f) => !f.loaded)).toBe(true);
  });

  it('snowflakes stay inside their area and keep falling', () => {
    for (const t of times) {
      const s = flake(3, t, 160, 160);
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThan(160);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThan(160);
    }
    expect(flake(3, 1, 160, 160).y).not.toBe(flake(3, 0, 160, 160).y);
  });

  it('bumper: chasing lights while idle, then flash, press and a spreading ring after a hit', () => {
    const idle = times.map((t) => bumperLook(t, 0));
    expect(new Set(idle.map((k) => k.light))).toEqual(new Set([0, 1, 2, 3]));
    expect(idle.every((k) => !k.lit && k.press === 0 && k.ring === 0)).toBe(true);
    const hit = bumperLook(0, BUMP_FLASH);
    expect(hit.lit).toBe(true);
    expect(hit.press).toBe(1);
    const rings = [0.9, 0.6, 0.3, 0.05].map((f) => bumperLook(0, f * BUMP_FLASH).ring);
    for (let i = 1; i < rings.length; i++) expect(rings[i]).toBeGreaterThanOrEqual(rings[i - 1]);
    expect(rings[0]).toBeGreaterThan(0);
    expect(bumperLook(0, 0.05 * BUMP_FLASH).press).toBe(0);
  });
});
