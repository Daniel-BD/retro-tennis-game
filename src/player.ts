import { TUNE, NEAR, Side } from './config';

export type PState = 'idle' | 'ready' | 'charging' | 'swing' | 'serveReady' | 'serveToss';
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
  serveWait = 0; // seconds left before the serve goes off (A+B grace)
  serveA = false;
  serveB = false;

  constructor(public side: Side) {}

  /** y direction toward the net / opponent. */
  get front() { return this.side === NEAR ? -1 : 1; }
  /** World x side of the forehand (right-handed). */
  get fhSign() { return this.side === NEAR ? 1 : -1; }
  /** 0..1 shot power. A readied (single press) shot only builds a little. */
  charge() {
    const c = Math.min(1, this.chargeT / TUNE.chargeTime);
    return this.state === 'ready' ? Math.min(TUNE.readyChargeCap, c) : c;
  }
  get preparing() { return this.state === 'ready' || this.state === 'charging'; }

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
    const max = TUNE.runSpeed * maxMul;
    const ax = axis(this.vx, mx * max, mx, dt);
    const ay = axis(this.vy, my * max, my, dt);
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

function axis(v: number, target: number, input: number, dt: number) {
  let rate: number;
  let braking = false;
  if (Math.abs(input) < 0.01) { rate = TUNE.friction; braking = Math.abs(v) > 0.5; }
  else if (v * target < 0) { rate = TUNE.reverseAccel; braking = true; }
  else if (Math.abs(v) > Math.abs(target)) { rate = TUNE.friction; braking = true; }
  else rate = TUNE.accel;
  const d = target - v;
  const step = rate * dt;
  return { v: Math.abs(d) <= step ? target : v + Math.sign(d) * step, braking };
}
