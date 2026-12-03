// World units are meters. x = across the court (0 = center), y = depth
// (0 = far baseline, L = near baseline), z = height above ground.

export const VIEW = 160;
export const WORLD_H = 186; // height of the scrollable world image in pixels

export const L = 23.77;
export const HALF = L / 2;
export const SW = 8.23 / 2; // singles half-width
export const DW = 10.97 / 2; // doubles half-width
export const NET_H = 0.914;
export const NET_POST_H = 1.07;
export const SERVICE = 6.4; // service line distance from the net
export const SERVE_APEX = 3.3;

export const FAR = 0 as const;
export const NEAR = 1 as const;
export type Side = 0 | 1;

/** Everything that affects game feel. Editable live in the tuning panel (` key). */
export const DEFAULT_TUNE = {
  runSpeed: 7.0, // m/s top speed
  accel: 42, // m/s² when pushing in the direction you're moving
  reverseAccel: 80, // m/s² when pushing against your momentum
  friction: 20, // m/s² when letting go: lower = longer slide
  chargeMoveMul: 0.22, // speed multiplier while charging a shot
  swingMoveMul: 0.4,
  swingTime: 0.24,
  chargeTime: 0.6, // seconds to reach a full charge
  reach: 1.5, // racket reach in meters
  gravity: 9.8,
  topSpeedMin: 15,
  topSpeedMax: 27,
  topGravMul: 1.75, // topspin dips harder
  topBounceRest: 0.82,
  topBounceKeep: 1.0, // speed kept on bounce: topspin kicks
  sliceSpeedMin: 12,
  sliceSpeedMax: 19,
  sliceGravMul: 0.75, // slice floats
  sliceCurve: 3,
  sliceBounceRest: 0.42, // slice stays low
  sliceBounceKeep: 0.62,
  lobApex: 7.5,
  dropSpeed: 7,
  smashSpeed: 30,
  smashChargeBonus: 8,
  serveSpeedMin: 16,
  serveSpeedMax: 30,
  hitstopMax: 6, // frames of freeze on a full power hit
  aiSpeed: 6,
  camFollow: 5,
};
export type Tune = typeof DEFAULT_TUNE;

const KEY = 'pixel-tennis-tune';
function loadTune(): Partial<Tune> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}
export const TUNE: Tune = { ...DEFAULT_TUNE, ...loadTune() };
export const saveTune = () => localStorage.setItem(KEY, JSON.stringify(TUNE));
export function resetTune() {
  Object.assign(TUNE, DEFAULT_TUNE);
  localStorage.removeItem(KEY);
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function netHeightAt(x: number) {
  const t = Math.min(1, Math.abs(x) / DW);
  return NET_H + (NET_POST_H - NET_H) * t * t;
}
