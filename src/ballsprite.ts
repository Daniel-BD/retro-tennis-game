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

/** Dot size of the dotted trail (shots below streak power), scaled to the ball. */
export const trailDot = (d: number) => (d >= 6 ? 3 : d >= 4 ? 2 : 1);

/** Ghost image size: one size smaller than the ball, but never below the smallest ball. */
export const ghostSize = (d: number) => Math.max(BALL_MIN, d - 1);

/**
 * Power-shot streak (ticket 37): stamps along a screen-space path, head first. The path is walked in
 * half-pixel steps; each stamp is a round dot whose width goes from the ball size `d` at the head down to
 * 1 px at the tail. Consecutive stamps that land on the same pixel with the same width are dropped.
 */
export function streakStamps(path: { x: number; y: number }[], d: number): { x: number; y: number; w: number }[] {
  if (path.length < 2) return [];
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const l = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    seg.push(l);
    total += l;
  }
  if (total < 1) return [];
  const out: { x: number; y: number; w: number }[] = [];
  let walked = 0;
  for (let i = 0; i < seg.length; i++) {
    const a = path[i], b = path[i + 1], l = seg[i];
    const steps = Math.max(1, Math.ceil(l * 2));
    for (let s = 0; s <= steps; s++) {
      const u = s / steps, f = (walked + l * u) / total;
      const x = Math.round(a.x + (b.x - a.x) * u), y = Math.round(a.y + (b.y - a.y) * u);
      const w = Math.max(1, Math.round(d - (d - 1) * f));
      const last = out[out.length - 1];
      if (last && last.x === x && last.y === y && last.w === w) continue;
      out.push({ x, y, w });
    }
    walked += l;
  }
  return out;
}

/** Smallest ball that shows its seam; below this the seam would swallow the ball. */
export const SEAM_MIN = 5;
/** Seam positions in a turn of the ball. */
export const SEAM_PHASES = 4;

/**
 * Ball sprite of diameter d as rows of letters: 'b' ball, 'h' highlight (upper left), 'l' shade (lower-right
 * rim), 's' seam, '.' empty. `phase` (0..SEAM_PHASES-1) turns the seam with the ball's roll (ticket 43);
 * without it, or on a ball under SEAM_MIN, there is no seam.
 */
export function ballRows(d: number, phase = -1): string[] {
  return ovalRows(d, d, phase);
}

/** A ball squashed flat on the bounce (ticket 43): wider and lower than a ball of diameter d, no seam. */
export function squashRows(d: number): string[] {
  return ovalRows(d + 2, Math.max(2, d - 2));
}

/** A shaded oval w × h, the shared shape of the round and the squashed ball. */
function ovalRows(w: number, h: number, phase = -1): string[] {
  const rx = w / 2, ry = h / 2;
  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && ((x + 0.5 - rx) / rx) ** 2 + ((y + 0.5 - ry) / ry) ** 2 <= 1 + 0.3 / (rx * ry);
  const spotR = Math.min(w, h) >= 6 ? 0.9 : 0.6;
  // The seam: an arc of a circle centred off the ball, swinging round it a quarter turn per phase.
  const seam = phase >= 0 && w === h && w >= SEAM_MIN;
  const a = (phase / SEAM_PHASES) * Math.PI * 2 + Math.PI / 4;
  const sx = rx + Math.cos(a) * rx * 1.25, sy = ry + Math.sin(a) * ry * 1.25, sr = rx * 1.05;
  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) { row += '.'; continue; }
      const nx = (x + 0.5 - rx) / rx, ny = (y + 0.5 - ry) / ry;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      if (Math.hypot(x + 0.5 - rx * 0.55, y + 0.5 - ry * 0.55) <= spotR) row += 'h';
      else if (edge && nx + ny > 0.2) row += 'l';
      else if (seam && !edge && Math.abs(Math.hypot(x + 0.5 - sx, y + 0.5 - sy) - sr) < 0.55) row += 's';
      else row += 'b';
    }
    rows.push(row);
  }
  return rows;
}
