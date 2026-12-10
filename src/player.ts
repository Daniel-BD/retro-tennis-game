import { TUNE, NEAR, Side } from './config';
import { CharDef, Mods, NEUTRAL, ROSTER, modsOf } from './characters';

export type PState = 'idle' | 'ready' | 'charging' | 'swing' | 'serveReady' | 'serveToss' | 'dive' | 'down' | 'hit';
export type Shot = 'top' | 'slice' | 'lob' | 'drop' | 'flat';

export class Player {
  x = 0; y = 0;
  vx = 0; vy = 0;
  state: PState = 'idle';
  stateT = 0;
  /** The state before this one (ticket 45: a stroke's finish shows on for a moment after the swing). */
  prev: PState = 'idle';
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
  // Jump (smash, serve): seconds since take-off while airborne (-1 on the ground), how long the flight lasts,
  // then seconds since touch-down while the landing glides on (-1 otherwise).
  airT = -1; airDur = 0; landT = -1;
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

  /** Airborne or still gliding out of a landing: the feet don't answer the controls. */
  get jumping() { return this.airT >= 0 || this.landT >= 0; }
  /** 0..1 height of the jump arc right now (0 on the ground). */
  get airLift() { return this.airT >= 0 ? Math.sin(Math.PI * Math.min(1, this.airT / this.airDur)) : 0; }

  reset(x: number, y: number, state: PState) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.state = state; this.stateT = 0; this.chargeT = 0;
    this.airT = this.landT = -1;
  }

  /** Any new state ends a jump, except a swing that starts one (`jump` is called after it). */
  setState(s: PState) {
    this.prev = this.state;
    this.state = s;
    this.stateT = 0;
    this.airT = this.landT = -1;
  }

  /** Leave the ground for `dur` seconds, carrying the current velocity. */
  jump(dur: number) {
    this.airT = 0;
    this.airDur = dur;
    this.landT = -1;
    this.sliding = false;
  }

  /**
   * One step of a jump: drift with the take-off velocity, and on touch-down glide on at no less than
   * `glideSpeed` (along the drift, or `dir` when standing still), braking gently. Returns 'landed' on the
   * step the feet touch the court, 'done' when the glide is over.
   */
  stepJump(dt: number, dir: { x: number; y: number }, minX: number, maxX: number, minY: number, maxY: number) {
    let ev: 'landed' | 'done' | null = null;
    if (this.airT >= 0) {
      this.airT += dt;
      if (this.airT >= this.airDur) {
        this.airT = -1;
        this.landT = 0;
        const v = Math.hypot(this.vx, this.vy);
        if (v < TUNE.glideSpeed) {
          const [ux, uy] = v > 0.3 ? [this.vx / v, this.vy / v] : [dir.x, dir.y];
          this.vx = ux * TUNE.glideSpeed;
          this.vy = uy * TUNE.glideSpeed;
        }
        ev = 'landed';
      }
    } else if (this.landT >= 0) {
      this.landT += dt;
      const v = Math.hypot(this.vx, this.vy);
      const k = v > 0 ? Math.max(0, v - TUNE.glideFriction * dt) / v : 0;
      this.vx *= k;
      this.vy *= k;
      this.sliding = v > 0.5;
      if (this.landT >= TUNE.landTime) { this.landT = -1; ev = 'done'; }
    }
    const x = this.x + this.vx * dt, y = this.y + this.vy * dt;
    this.x = Math.min(maxX, Math.max(minX, x));
    this.y = Math.min(maxY, Math.max(minY, y));
    if (this.x !== x) this.vx = 0;
    if (this.y !== y) this.vy = 0;
    return ev;
  }

  /** Momentum-based movement: accelerate toward input, slide to a stop on release. */
  move(mx: number, my: number, maxMul: number, dt: number, minX: number, maxX: number, minY: number, maxY: number) {
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const max = TUNE.runSpeed * maxMul * this.mod.speed;
    const before = Math.hypot(this.vx, this.vy);
    const ax = axis(this.vx, mx * max, mx, dt, this.mod.speed, this.slideMul);
    const ay = axis(this.vy, my * max, my, dt, this.mod.speed, this.slideMul);
    this.vx = ax.v;
    this.vy = ay.v;
    const speed = Math.hypot(this.vx, this.vy);
    // Sliding: braking hard enough that the body actually slows (steering one way while still running
    // flat out the other isn't a slide).
    this.sliding = speed > 2.2 && (ax.braking || ay.braking) && speed < before - TUNE.friction * dt * 0.5;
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
