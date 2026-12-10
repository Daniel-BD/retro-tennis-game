// Ball kids and line judges (ticket 43): small outlined figures in the players' style, built at runtime from
// letter templates (like scripts/bake-sprites.ts does for the players) and cached per pose and palette.
// Frame choice is pure (kidPose / judgePose) so it can be tested without a canvas.
import { shadeOf } from './spritesheet';
import { JUDGE_CALL_T } from './config';

export type Eyes = 'open' | 'shut' | 'left' | 'right';
/** A figure pose: a named body pose plus where the eyes look (and a mouth for calls). */
export interface StaffPose { pose: string; eyes: Eyes; mouth?: boolean }

// ───────────────────────────── art ─────────────────────────────
// 7-wide head and torso. Eyes and mouth are put in by code. Letters: k outline, c cap, s skin, w shirt or
// blazer, d shirt front, p shorts or trousers, l legs, e shoes, o chair, b ball; upper case is the shaded tone.
const GW = 7;
const HEAD = ['.kkkkk.', 'kccccCk', 'kCCCCCk', 'ksssssk', '.kssSk.'];
const BODY = ['.kwdWk.', '.kwwWk.', '.kppPk.']; // d: the shirt front (a white collar on a blazer)
const HEAD_H = HEAD.length, BODY_H = BODY.length;
const EYE_ROW = 3, MOUTH_ROW = 4;
const EYES: Record<Eyes, number[]> = { open: [2, 4], left: [1, 3], right: [3, 5], shut: [] };

/** Frame size and the foot anchor (the row under the soles), as for the players. */
export const STAFF_W = 17, STAFF_H = 18, STAFF_AX = 8, STAFF_AY = 17;
const LEFT = STAFF_AX - (GW >> 1); // grid column 0
const ARM_L = 0, ARM_R = GW - 1;

type Pt = [number, number];
/** An arm as a polyline of [out, down] points from the shoulder, the last one the hand; `ball` puts the ball in it. */
interface Arm { pts: Pt[]; ball?: boolean }
interface Fig {
  legH: number; // leg rows showing: 2 standing, 1 knees bent or seated, 0 crouching
  up?: number; // lifted off the ground (a running bob)
  bend?: number; // head dropped toward the ground by this many rows (stooping)
  arms: [Arm, Arm]; // image left, image right
  lift?: [number, number]; // feet raised, image left and right
  chair?: boolean;
}

const down: Arm = { pts: [[0, 2]] };
const knee: Arm = { pts: [[0, 1], [0, 2]] };
const fwd: Arm = { pts: [[0, 1]] };
const back: Arm = { pts: [[1, 1], [1, 2]] };
const raised: Arm = { pts: [[1, -1], [1, -4]], ball: true };
const pointOut: Arm = { pts: [[1, 0], [4, 0]] };
const halfOut: Arm = { pts: [[1, 0], [2, -1]] };
const reachDown: Arm = { pts: [[1, 1], [1, 2]], ball: true };

const FIGS: Record<string, Fig> = {
  // Ball kids: crouched by the net post, running out, stooping for the ball, running back holding it up.
  wait: { legH: 0, arms: [knee, knee] },
  run0: { legH: 2, arms: [back, fwd], lift: [1, 0] },
  run1: { legH: 2, up: 1, arms: [down, down] },
  run2: { legH: 2, arms: [fwd, back], lift: [0, 1] },
  run3: { legH: 2, up: 1, arms: [down, down] },
  pick: { legH: 0, bend: 1, arms: [knee, reachDown] },
  carry0: { legH: 2, arms: [back, raised], lift: [1, 0] },
  carry1: { legH: 2, up: 1, arms: [down, raised] },
  carry2: { legH: 2, arms: [fwd, raised], lift: [0, 1] },
  carry3: { legH: 2, up: 1, arms: [down, raised] },
  // Line judges: seated, half up as they rise to call, then standing with the arm straight out at the line.
  sit: { legH: 1, chair: true, arms: [knee, knee] },
  riseL: { legH: 1, up: 1, chair: true, arms: [halfOut, down] },
  riseR: { legH: 1, up: 1, chair: true, arms: [down, halfOut] },
  callL: { legH: 2, chair: true, arms: [pointOut, down] },
  callR: { legH: 2, chair: true, arms: [down, pointOut] },
};
export const STAFF_POSES = Object.keys(FIGS);

/** Pixels of a line, both ends included. */
function line(x0: number, y0: number, x1: number, y1: number) {
  const out: Pt[] = [];
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push([x0, y0]);
    if (x0 === x1 && y0 === y1) return out;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

/** A figure as rows of palette letters ('.' empty), STAFF_W × STAFF_H. */
export function staffRows(p: StaffPose): string[] {
  const fig = FIGS[p.pose];
  if (!fig) throw new Error(`unknown staff pose ${p.pose}`);
  const px = Array.from({ length: STAFF_H }, () => Array<string>(STAFF_W).fill('.'));
  const inside = (x: number, y: number) => x >= 0 && x < STAFF_W && y >= 0 && y < STAFF_H;
  const set = (x: number, y: number, ch: string) => { if (inside(x, y)) px[y][x] = ch; };
  const outlined: Pt[] = [];
  const limb = (x: number, y: number, ch: string) => { set(x, y, ch); outlined.push([x, y]); };

  const up = fig.up ?? 0, bend = fig.bend ?? 0;
  const shoeRow = STAFF_AY - 2; // the outline row under the soles is STAFF_AY - 1
  const bodyTop = shoeRow - fig.legH - BODY_H - up;
  const top = bodyTop - HEAD_H + bend;
  const legTop = bodyTop + BODY_H;

  if (fig.chair) {
    // A plain chair seen from the front: the seat under the hips (where a seated body sits), two legs.
    const seat = shoeRow - 1 - BODY_H + 2;
    for (let x = -1; x <= GW; x++) limb(LEFT + x, seat, x === GW ? 'O' : 'o');
    for (let y = seat + 1; y <= shoeRow; y++) { limb(LEFT - 1, y, 'o'); limb(LEFT + GW, y, 'O'); }
  }
  const blit = (rows: string[], y0: number) =>
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') set(LEFT + x, y0 + y, ch); }));
  blit(BODY, bodyTop);
  const head = HEAD.map((r) => [...r]);
  for (const x of EYES[p.eyes]) head[EYE_ROW][x] = 'k';
  if (p.mouth) head[MOUTH_ROW][3] = 'k';
  blit(head.map((r) => r.join('')), top);

  // legs (one pixel each) and shoes pointing outward
  for (const [i, x] of [[0, LEFT + 2], [1, LEFT + 4]] as const) {
    const st = shoeRow - (fig.lift?.[i] ?? 0) - up;
    for (let y = legTop; y < st; y++) limb(x, y, 'l');
    limb(x, st, 'e');
    limb(i === 0 ? x - 1 : x + 1, st, 'E');
  }
  // arms over everything; a ball in the hand sits just past it
  fig.arms.forEach((arm, i) => {
    const out = i === 0 ? -1 : 1;
    const sx = LEFT + (i === 0 ? ARM_L : ARM_R), sy = bodyTop;
    limb(sx, sy, 'w');
    let [cx, cy]: Pt = [0, 0];
    for (const [ox, oy] of arm.pts) {
      for (const [lx, ly] of line(cx, cy, ox, oy)) if (lx || ly) limb(sx + lx * out, sy + ly, 's');
      [cx, cy] = [ox, oy];
    }
    if (arm.ball) {
      const bx = sx + cx * out, by = sy + cy + (cy < 0 ? -1 : 1);
      limb(bx, by, 'b');
      limb(bx + out, by, 'B');
    }
  });
  for (const [x, y] of outlined)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(x + dx, y + dy) && px[y + dy][x + dx] === '.') px[y + dy][x + dx] = 'k';
  return px.map((r) => r.join(''));
}

// ───────────────────────────── palettes ─────────────────────────────

export type StaffPal = Record<string, string>;
const OUTLINE = '#181820', BALL = '#e8f040', CHAIR = '#8a6038';
/** Ball kids wear one uniform; the line judges a navy blazer, white cap and grey trousers. */
export const KID_PALS: StaffPal[] = [
  { c: '#3868c8', s: '#f0b890', w: '#4878d0', d: '#4878d0', p: '#f8f8f8', l: '#f0b890', e: '#f8f8f8' },
  { c: '#3868c8', s: '#b87848', w: '#4878d0', d: '#4878d0', p: '#f8f8f8', l: '#b87848', e: '#f8f8f8' },
];
export const JUDGE_PALS: StaffPal[] = [
  { c: '#f8f8f8', s: '#f0c8a0', w: '#283048', d: '#f8f8f8', p: '#c8c8d0', l: '#c8c8d0', e: '#202028' },
  { c: '#f8f8f8', s: '#8a5430', w: '#283048', d: '#f8f8f8', p: '#c8c8d0', l: '#c8c8d0', e: '#202028' },
];
function colour(pal: StaffPal, ch: string) {
  if (ch === 'k') return OUTLINE;
  if (ch === 'b') return BALL;
  if (ch === 'B') return shadeOf(BALL);
  if (ch === 'o') return CHAIR;
  if (ch === 'O') return shadeOf(CHAIR);
  return pal[ch] ?? shadeOf(pal[ch.toLowerCase()]);
}

const cache = new Map<string, HTMLCanvasElement>();
/** A figure recoloured with a palette (cached). */
export function staffCanvas(p: StaffPose, pal: StaffPal) {
  const key = `${p.pose}|${p.eyes}|${p.mouth ? 1 : 0}|${Object.values(pal).join()}`;
  let cv = cache.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = STAFF_W;
  cv.height = STAFF_H;
  const g = cv.getContext('2d')!;
  staffRows(p).forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === '.') return;
    g.fillStyle = colour(pal, ch);
    g.fillRect(x, y, 1, 1);
  }));
  cache.set(key, cv);
  return cv;
}

// ───────────────────────────── animation ─────────────────────────────

/**
 * Eyes that follow the ball: `dx` is the ball's screen x minus the figure's (null with no ball in view).
 * Every few seconds a blink, staggered by `phase` so people don't blink together.
 */
export function lookAt(dx: number | null, t: number, phase: number): Eyes {
  if ((t + phase) % 3.2 < 0.12) return 'shut';
  if (dx === null || Math.abs(dx) < 6) return 'open';
  return dx < 0 ? 'left' : 'right';
}

export interface Kid { run: boolean; pick: number; carry: boolean }
/** A ball kid's frame: stooping for the ball, running (holding it up on the way back), or waiting. */
export function kidPose(k: Kid, t: number, dx: number | null, phase: number): StaffPose {
  if (k.pick > 0) return { pose: 'pick', eyes: 'open' };
  if (k.run) return { pose: `${k.carry ? 'carry' : 'run'}${Math.floor(t * 12) % 4}`, eyes: 'open' };
  return { pose: 'wait', eyes: lookAt(dx, t, phase) };
}

/**
 * A line judge's frame. An out call (`call` counting down from JUDGE_CALL_T) rises out of the chair, stands
 * with the arm straight out toward `side` (-1 left, +1 right) and the mouth open, then sits back down.
 */
export function judgePose(call: number, side: number, t: number, dx: number | null, phase: number): StaffPose {
  if (call > 0) {
    const s = side < 0 ? 'L' : 'R';
    const eyes: Eyes = side < 0 ? 'left' : 'right';
    if (JUDGE_CALL_T - call < 0.08 || call < 0.1) return { pose: `rise${s}`, eyes };
    return { pose: `call${s}`, eyes, mouth: true };
  }
  return { pose: 'sit', eyes: lookAt(dx, t, phase) };
}

// ───────────────────────────── crowd ─────────────────────────────

export const CROWD_SKIN = ['#f8c090', '#e0a070', '#b87848', '#8a5430'];
export const CROWD_HAIR = ['#382820', '#603018', '#181818', '#f8e078', '#b0b0b8', '#c85830'];

/** One spectator this frame: lift off the seat, which way the head turns (-1, 0, 1), and the arms. */
export interface Spectator { up: number; look: number; arms: 'up' | 'clap' | null }
/**
 * A spectator `dx` screen pixels from the ball (null: no ball) with a personal phase `ph` (0..2π). Heads follow
 * the ball, each turning at a slightly different distance so the turn ripples along the rows. Idle, someone
 * now and then fidgets up a pixel; cheering, everyone jumps with arms up, clapping in between.
 */
export function spectator(t: number, ph: number, cheer: boolean, dx: number | null): Spectator {
  const turnAt = 4 + ph * 1.5;
  const look = dx === null || Math.abs(dx) < turnAt ? 0 : Math.sign(dx);
  if (cheer) {
    const up = Math.sin(t * 14 + ph * 3) > 0 ? 2 : 0;
    return { up, look, arms: up ? 'up' : Math.sin(t * 24 + ph) > 0 ? 'clap' : null };
  }
  return { up: Math.sin(t * 2.2 + ph) > 0.9 ? 1 : 0, look, arms: null };
}
