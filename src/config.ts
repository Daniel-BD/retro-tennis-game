// World units are meters. x = across the court (0 = center), y = depth
// (0 = far baseline, L = near baseline), z = height above ground.

export const VIEW = 160;
export const WORLD_W = 288; // width of the world image in pixels (wider than the screen)
export const WORLD_H = 190; // height of the scrollable world image in pixels

export const L = 23.77;
export const HALF = L / 2;
export const SW = 8.23 / 2; // singles half-width
export const DW = 10.97 / 2; // doubles half-width
export const NET_H = 0.914; // the tape is level from post to post
export const SERVICE = 6.4; // service line distance from the net
export const SERVE_APEX = 3.3;
/** Seconds a line judge holds an "out" call (the arm is up while `call` > 0). */
export const JUDGE_CALL_T = 1.4;
/** Seconds a ball kid stoops to pick up the ball before running back with it. */
export const KID_PICK_T = 0.25;
/** How long a bumper stays lit after the ball bounces off it (Bumper Depot court). */
export const BUMP_FLASH = 0.35;

export const FAR = 0 as const;
export const NEAR = 1 as const;
export type Side = 0 | 1;

/** Everything that affects game feel. Editable live in the tuning panel (T key). */
export const DEFAULT_TUNE = {
  runSpeed: 7.0, // m/s top speed
  accel: 42, // m/s² when pushing in the direction you're moving
  reverseAccel: 80, // m/s² when pushing against your momentum
  friction: 20, // m/s² when letting go: lower = longer slide
  chargeMoveMul: 0.22, // speed multiplier while charging a shot
  swingMoveMul: 0.4,
  swingTime: 0.24,
  chargeTime: 0.6, // seconds to reach a full charge
  doubleTapCharge: 1, // 1 = press once to ready, twice to charge. 0 = first press charges
  readyMoveMul: 0.8, // speed multiplier with a shot readied but not charging
  readyChargeCap: 0.25, // most power a readied (single press) shot can build
  reach: 1.5, // racket reach in meters
  diveReach: 1.8, // meters a dive carries the body sideways (ticket 40)
  diveTime: 0.25, // seconds in the air
  diveLead: 0.25, // a dive starts when the ball is at most this many seconds from the player's depth
  downTime: 0.6, // seconds lying on the court after a dive
  diveSlide: 0.6, // meters the body glides on along the court after a dive lands (ticket 45)
  diveSlideTime: 0.28, // seconds that glide lasts, slowing to a stop
  getupTime: 0.2, // seconds getting back up
  // Jumps (smash, serve): seconds in the air, then a landing squat that glides on a little
  smashAirTime: 0.3,
  serveAirTime: 0.2,
  landTime: 0.12,
  glideSpeed: 1.6, // m/s: the least speed a landing glides on with
  glideFriction: 7, // m/s² braking while gliding (running friction is much harder)
  // Getting hit by the ball (ticket 41): the body box, knockback and how long the player stays dazed
  bodyHalfW: 0.35, // meters sideways from the centre
  bodyHalfD: 0.3, // meters in depth
  bodyH: 1.7, // meters from the ground up
  bonkTime: 0.2, // seconds of knockback
  bonkPushMin: 0.5, // knockback distance for a slow ball ...
  bonkPushMax: 1.0, // ... and for a fast one
  dazeTime: 1.0, // seconds dazed with the "!" bubble before walking back
  sweetMin: 0.6, // sweet spot: sideways ball distance from the body (m)
  sweetMax: 1.0,
  timingAngle: 1.6, // meters of cross-court pull (early) / down-the-line push (late)
  gravity: 9.8,
  topSpeedMin: 15,
  topSpeedMax: 27,
  topGravMul: 1.75, // topspin dips harder
  topCurve: 1.5, // topspin bends outward
  topBounceRest: 0.82,
  topBounceKeep: 1.0, // speed kept on bounce: topspin kicks
  sliceSpeedMin: 12,
  sliceSpeedMax: 19,
  sliceGravMul: 0.75, // slice floats
  sliceCurve: 3, // slice bends inward
  sliceBounceRest: 0.42, // slice stays low
  sliceBounceKeep: 0.62,
  flatSpeedMin: 21,
  flatSpeedMax: 33,
  flatGravMul: 1.45, // a touch of drop so a fast flat ball can still clear the net and land in
  flatBounceRest: 0.68,
  flatBounceKeep: 0.95,
  flatErr: 0.7, // meters of random scatter: flat shots are risky
  volleyZone: 4.5, // meters from the net where a no-bounce hit becomes a volley
  volleyReachMul: 1.25,
  volleySpeedMin: 14,
  volleySpeedMax: 21,
  lobApex: 7.5,
  dropSpeed: 7,
  smashSpeed: 30,
  smashChargeBonus: 8,
  smashStarBonus: 8, // extra speed for smashing from the star
  starRadius: 1.6, // meters from the star that count as "on it"
  serveSpeedMin: 16,
  serveSpeedMax: 30,
  hitstopMax: 6, // frames of freeze on a full power hit
  aiSpeed: 6,
  camFollow: 5,
  camFollowX: 4, // sideways camera ease (per second)
};
export type Tune = typeof DEFAULT_TUNE;
/** Tuning keys shown as on/off checkboxes instead of sliders. */
export const TUNE_TOGGLES = new Set<keyof Tune>(['doubleTapCharge']);

const KEY = 'pixel-tennis-tune';
function loadTune(): Partial<Tune> {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}
export const TUNE: Tune = { ...DEFAULT_TUNE, ...loadTune() };
export const saveTune = () => globalThis.localStorage?.setItem(KEY, JSON.stringify(TUNE));
export function resetTune() {
  Object.assign(TUNE, DEFAULT_TUNE);
  globalThis.localStorage?.removeItem(KEY);
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Simulation randomness. Normally Math.random; online play (ticket 29) swaps in a seeded generator so
 *  both peers roll the same numbers. Rendering and audio keep using Math.random so they never consume it. */
export const rng = { next: (): number => Math.random(), state: 0, seeded: false };
export function seedRng(seed: number) {
  rng.state = seed >>> 0;
  rng.seeded = true;
  rng.next = () => {
    // mulberry32
    rng.state = (rng.state + 0x6d2b79f5) >>> 0;
    let t = rng.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function unseedRng() {
  rng.seeded = false;
  rng.next = () => Math.random();
}
export const random = () => rng.next();
export const rand = (a: number, b: number) => a + rng.next() * (b - a);
