// Ball size by distance to the camera (ticket 36). Render-only: physics and hit detection never read this.
// The camera sits high above the near baseline, so the ball is drawn bigger the nearer and the higher it is,
// in whole-pixel sizes, each a pre-drawn round sprite.
import { L } from './config';

export const BALL_MIN = 3;
export const BALL_MAX = 7;
/** Extra pixels of diameter per meter of height. */
const Z_GROW = 0.4;
/** How far past the halfway point between two sizes the ball must go before it switches (stops flicker). */
const HYST = 0.15;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Continuous diameter: 3 px on the ground at the far baseline, 5 px at the near baseline, plus height. */
export function ballDiameter(y: number, z: number) {
  return BALL_MIN + 2 * clamp(y / L, 0, 1) + Z_GROW * Math.max(0, z);
}

/**
 * Whole-pixel size for a continuous value, with hysteresis: it keeps `prev` until the value is clearly
 * nearer another size, so a ball hovering at a boundary doesn't flicker between two sizes.
 */
export function stepSize(c: number, prev: number, lo = BALL_MIN, hi = BALL_MAX) {
  const target = clamp(Math.round(c), lo, hi);
  if (!prev || target === prev) return target;
  if (Math.abs(c - prev) < 0.5 + HYST) return prev;
  return target;
}

/** Shadow width: 2 px far away, 4 px near, a pixel less while the ball is high. */
export function shadowWidth(y: number, z: number) {
  return 2 + 2 * clamp(y / L, 0, 1) - clamp(z / 4, 0, 1);
}

/** Shadow shape for a width: a flat dot, with a narrower second row once it is 3 or more wide. */
export function shadowRows(w: number): string[] {
  const top = '#'.repeat(w);
  return w >= 3 ? [top, '.' + '#'.repeat(w - 2) + '.'] : [top];
}

/**
 * Ball sprite of diameter d as rows of letters: 'b' ball, 'h' highlight (upper left), 'l' shade (lower-right
 * rim), '.' empty.
 */
export function ballRows(d: number): string[] {
  const r = d / 2;
  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < d && y < d && (x + 0.5 - r) ** 2 + (y + 0.5 - r) ** 2 <= r * r + 0.3;
  const spot = r * 0.55, spotR = d >= 6 ? 0.9 : 0.6;
  const rows: string[] = [];
  for (let y = 0; y < d; y++) {
    let row = '';
    for (let x = 0; x < d; x++) {
      if (!inside(x, y)) { row += '.'; continue; }
      const nx = (x + 0.5 - r) / r, ny = (y + 0.5 - r) / r;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      if (Math.hypot(x + 0.5 - spot, y + 0.5 - spot) <= spotR) row += 'h';
      else if (edge && nx + ny > 0.2) row += 'l';
      else row += 'b';
    }
    rows.push(row);
  }
  return rows;
}
