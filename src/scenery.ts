// Living backdrops (ticket 44): where things in the scenery are at time t. Render-only and pure: every helper
// is a function of the game clock, so a replay or an online peer shows the same scenery without any state.
import { BUMP_FLASH } from './config';

/** A repeatable pseudo-random number in [0, 1) for a pair of integers. */
export function hash(a: number, b = 0) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Wrap x into [0, w). */
export const wrap = (x: number, w: number) => ((x % w) + w) % w;

/** On for `duty` of every period of 1/hz seconds, shifted by `ph` (0..1). */
export const blink = (t: number, hz: number, duty = 0.5, ph = 0) => wrap(t * hz + ph, 1) < duty;

/** Sideways lean of a tree crown at column x: -1, 0 or +1 px, a slow breeze with gusts that roll along the row. */
export function sway(t: number, x: number) {
  const v = Math.sin(t * 1.6 - x * 0.09) * 0.55 + Math.sin(t * 0.47 + x * 0.031) * 0.5;
  return v > 0.62 ? 1 : v < -0.62 ? -1 : 0;
}

/** A leaf blown off the trees, one per `i`: null while there's none, else its position in the strip. */
export function leaf(i: number, t: number, w: number, h: number): { x: number; y: number } | null {
  const period = 5 + hash(i, 1) * 4, k = Math.floor((t + hash(i, 2) * period) / period);
  const u = (t + hash(i, 2) * period) / period - k; // 0..1 through this leaf's cycle
  const dur = 0.45; // falls for this share of the cycle
  if (u > dur) return null;
  const f = u / dur, x0 = hash(i, k) * w;
  return { x: Math.round(wrap(x0 + f * 14 + Math.sin(f * 9 + i) * 2, w)), y: Math.round(1 + f * (h - 1)) };
}

/**
 * A whitecap on the sea: it drifts with the wind (wind > 0 blows to the right), swells from one pixel to `len`
 * and breaks again. Returns its left x and current length (0: flat).
 */
export function whitecap(i: number, t: number, wind: number, w: number) {
  const period = 2.2 + hash(i, 3) * 1.6, ph = hash(i, 4);
  const u = wrap(t / period + ph, 1), k = Math.floor(t / period + ph);
  const len = Math.round(Math.sin(u * Math.PI) * (2 + hash(i, k) * 2));
  const x = wrap(hash(i, 5) * w + t * (0.8 + wind * 1.5), w);
  return { x: Math.round(x), len };
}

/** Something drifting across a strip of width `w`, entering and leaving `span` px beyond the edges. */
export const drift = (t: number, speed: number, w: number, span: number, ph = 0) =>
  Math.round(wrap(ph + t * speed, w + 2 * span) - span);

/**
 * A city window `i`: about half are lit, and each one now and then switches (somebody comes home or goes to
 * bed), so the skyline is never quite the same.
 */
export function windowLit(i: number, t: number) {
  const period = 6 + hash(i, 6) * 14, k = Math.floor(t / period + hash(i, 7));
  return hash(i, k + 1000) < 0.5;
}

/** A forklift going back and forth along the bottom of the strip, stopping at each end to load or unload. */
export function forklift(t: number, w: number) {
  const len = w - 16, speed = 9, pause = 1.6, leg = len / speed + pause, k = Math.floor(t / leg), u = t - k * leg;
  const dir = k % 2 === 0 ? 1 : -1, moving = u < len / speed;
  const d = moving ? u * speed : len;
  const x = Math.round(dir > 0 ? 2 + d : 2 + len - d);
  // It carries a crate out and comes back empty; the forks lift while loading.
  return { x, dir, moving, loaded: k % 2 === 0 ? moving : !moving, wheel: Math.floor(d / 2) % 2 };
}

/** Snowflake `i` falling through a w × h area, swaying as it goes. */
export function flake(i: number, t: number, w: number, h: number, speed = 6) {
  const v = speed * (0.6 + hash(i, 8) * 0.8);
  const y = wrap(hash(i, 9) * h + t * v, h);
  const x = wrap(hash(i, 10) * w + Math.sin(t * 1.3 + i * 2.1) * 2.5 + t * 1.2, w);
  return { x: Math.floor(x), y: Math.floor(y) };
}

/**
 * A pinball bumper (ticket 44): which of its rim lights is lit while idle, the ring that spreads after a hit,
 * and how far the cap is pressed in. `flash` is the game's countdown from BUMP_FLASH after a hit.
 */
export function bumperLook(t: number, flash: number, ph = 0) {
  const hit = flash > 0 ? 1 - flash / BUMP_FLASH : -1; // 0..1 through the hit, -1 when idle
  return {
    light: Math.floor(t * 6 + ph * 4) % 4, // one of four rim lights chasing round
    lit: hit >= 0 && hit < 0.6 && Math.floor(hit * 10) % 2 === 0, // flashing white
    press: hit >= 0 && hit < 0.3 ? 1 : 0,
    ring: hit >= 0 ? Math.round(5 + hit * 7) : 0, // ring half-width in px
  };
}
