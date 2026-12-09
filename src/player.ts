import { TUNE, NEAR, Side } from './config';
import { CharDef, Mods, NEUTRAL, ROSTER, modsOf } from './characters';

export type PState = 'idle' | 'ready' | 'charging' | 'swing' | 'serveReady' | 'serveToss' | 'dive' | 'down' | 'hit';
export type Shot = 'top' | 'slice' | 'lob' | 'drop' | 'flat';

export class Player {
  x = 0; y = 0;
  vx = 0; vy = 0;
  state: PState = 'idle';
  stateT = 0;
  chargeT = 0;
  shot: Shot = 'top';
  swingKind: 'fore' | 'back' | 'smash' | 'serve' | 'volley' = 'fore';
  animDist = 0;
  sliding = false;
  bufA = 0; // input buffers (seconds left)
  bufB = 0;
  firstT = 0; // seconds since the first shot button press (A+B "together" window)
  lunge = false; // last hit was a stretch: draw a lunge
  diveDir = 1; // world x direction of the current or last dive (ticket 40)
  diveHit = false; // the ball was returned during this dive
  kbx = 0; kby = 0; // knockback after being hit by the ball (ticket 41): total push in meters
  serveWait = 0; // seconds left before the serve goes off (A+B grace)
  serveA = false;
  serveB = false;

  char: CharDef = ROSTER[0];
  mod: Mods = NEUTRAL;
  lefty = false;
  slideMul = 1; // court surface: braking friction multiplier
  idx = 0; // index in Game.players
  canDrop = true;
  slot = 0; // 0 or 1 within the team (doubles)

  constructor(public side: Side) {}

  setChar(c: CharDef, lefty = false) {
    this.char = c;
    this.mod = modsOf(c);
    this.lefty = lefty;
  }

  /** y direction toward the net / opponent. */
  get front() { return this.side === NEAR ? -1 : 1; }
  /** World x side of the forehand (mirrored for left-handers). */
  /** Which half (x sign) this player covers in doubles; slot 0 takes the deuce court. */
  get halfSign() { return (this.side === NEAR ? 1 : -1) * (this.slot ? -1 : 1); }
  get fhSign() { return (this.side === NEAR ? 1 : -1) * (this.lefty ? -1 : 1); }
  /** 0..1 shot power. A readied (single press) shot only builds a little. */
  charge() {
    const c = Math.min(1, this.chargeT / TUNE.chargeTime);
    return this.state === 'ready' ? Math.min(TUNE.readyChargeCap, c) : c;
  }
  get preparing() { return this.state === 'ready' || this.state === 'charging'; }
  /** Diving or lying on the court: no running and no shots (ticket 40). */
  get grounded() { return this.state === 'dive' || this.state === 'down'; }

  reset(x: number, y: number, state: PState) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.state = state; this.stateT = 0; this.chargeT = 0;
  }

  setState(s: PState) {
    this.state = s;
    this.stateT = 0;
  }

  /** Momentum-based movement: accelerate toward input, slide to a stop on release. */
  move(mx: number, my: number, maxMul: number, dt: number, minX: number, maxX: number, minY: number, maxY: number) {
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const max = TUNE.runSpeed * maxMul * this.mod.speed;
    const ax = axis(this.vx, mx * max, mx, dt, this.mod.speed, this.slideMul);
    const ay = axis(this.vy, my * max, my, dt, this.mod.speed, this.slideMul);
    this.vx = ax.v;
    this.vy = ay.v;
    const speed = Math.hypot(this.vx, this.vy);
    this.sliding = speed > 2.2 && (ax.braking || ay.braking);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.x < minX) { this.x = minX; this.vx = 0; }
    if (this.x > maxX) { this.x = maxX; this.vx = 0; }
    if (this.y < minY) { this.y = minY; this.vy = 0; }
    if (this.y > maxY) { this.y = maxY; this.vy = 0; }
    this.animDist += speed * dt;
  }
}

/** `sp` = Speed stat multiplier: quicker acceleration, but a longer slide on the brakes. */
function axis(v: number, target: number, input: number, dt: number, sp = 1, slide = 1) {
  let rate: number;
  let braking = false;
  const fr = TUNE.friction * (2 - sp) * slide;
  if (Math.abs(input) < 0.01) { rate = fr; braking = Math.abs(v) > 0.5; }
  else if (v * target < 0) { rate = TUNE.reverseAccel * sp; braking = true; }
  else if (Math.abs(v) > Math.abs(target)) { rate = fr; braking = true; }
  else rate = TUNE.accel * sp;
  const d = target - v;
  const step = rate * dt;
  return { v: Math.abs(d) <= step ? target : v + Math.sign(d) * step, braking };
}
