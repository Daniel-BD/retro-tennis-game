import { TUNE, HALF, DW, NEAR, Side, netHeightAt, random } from './config';
import type { Surface } from './courts';

const NEUTRAL_SURFACE: Surface = { speed: 1, bounce: 1, slide: 1, marks: false };

export type ShotKind = 'top' | 'slice' | 'lob' | 'drop' | 'smash' | 'serve' | 'flat' | 'volley';
export interface BallEvent {
  type: 'bounce' | 'net' | 'cord';
  x: number;
  y: number;
}

export class Ball {
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0; vz = 0;
  g = 9.8;
  curve = 0; // lateral acceleration (slice bend)
  jerk = 0; // growth of the lateral acceleration per second: a late, hooking bend
  age = 0; // seconds since the last hit
  bounceKick = 0; // sideways m/s added on the first bounce: the spin grabs the court
  kind: ShotKind = 'flat';
  spinActive = false; // spin effects apply until the first bounce
  power = 0;
  lastHitter: Side = NEAR;
  inPlay = false;
  isServe = false;
  cord = false; // clipped the top of the net since the last hit
  held = false;
  visible = false;
  rolling = false;
  trail: { x: number; y: number; z: number }[] = [];
  trailMax = 0; // trail length for this shot (0 = uncoloured shot)
  spinMul = 1; // hitter's Spin stat: stronger kick / skid
  tricky = false; // hitter is a Tricky type: odd bounces
  surf: Surface = NEUTRAL_SURFACE; // court surface: bounce speed / height
  wind = 0; // sideways push in the air, m/s² (beach court)

  reset() {
    const surf = this.surf, wind = this.wind;
    Object.assign(this, new Ball());
    this.surf = surf;
    this.wind = wind;
    this.g = TUNE.gravity;
  }

  clone(): Ball {
    const b = new Ball();
    Object.assign(b, this);
    b.trail = [];
    return b;
  }

  step(dt: number, ev?: BallEvent[]) {
    if (this.held) return;
    const y0 = this.y;
    if (!this.rolling) this.vz -= this.g * dt;
    this.age += dt;
    this.vx += (this.curve + this.jerk * this.age) * dt;
    if (this.wind && !this.rolling && this.z > 0.02) this.vx += this.wind * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;

    // Net
    const nh = netHeightAt(this.x);
    if ((y0 - HALF) * (this.y - HALF) < 0 && this.z < nh && Math.abs(this.x) < DW + 0.4) {
      if (this.z > nh - 0.1) {
        // Clipped the tape: dribbles over, slowed and popped up.
        this.z = nh + 0.02;
        this.vy *= 0.45;
        this.vx *= 0.6;
        this.vz = Math.abs(this.vz) * 0.3 + 1.2;
        this.cord = true;
        ev?.push({ type: 'cord', x: this.x, y: this.y });
      } else {
        this.y = HALF + Math.sign(y0 - HALF) * 0.06;
        this.vy = -this.vy * 0.12;
        this.vx *= 0.3;
        this.vz = Math.min(this.vz * 0.3, 1);
        ev?.push({ type: 'net', x: this.x, y: this.y });
      }
    }

    // Bounce
    if (!this.rolling && this.z <= 0 && this.vz < 0) {
      this.z = 0;
      let rest = 0.72, keep = 0.86;
      if (this.spinActive) {
        switch (this.kind) {
          case 'top': rest = TUNE.topBounceRest; keep = TUNE.topBounceKeep; break;
          case 'slice': rest = TUNE.sliceBounceRest; keep = TUNE.sliceBounceKeep; break;
          case 'lob': rest = 0.65; keep = 0.75; break;
          case 'drop': rest = 0.42; keep = 0.4; break;
          case 'smash': rest = 0.85; keep = 0.92; break;
          case 'serve': rest = 0.75; keep = 0.88; break;
          case 'flat': rest = TUNE.flatBounceRest; keep = TUNE.flatBounceKeep; break;
          case 'volley': rest = 0.66; keep = 0.8; break;
        }
      }
      if (this.spinActive) {
        // Spin stat exaggerates the difference from a neutral bounce.
        rest = 0.72 + (rest - 0.72) * this.spinMul;
        keep = 0.86 + (keep - 0.86) * this.spinMul;
        if (this.tricky) this.vx += (random() - 0.5) * 3;
        this.vx += this.bounceKick;
      }
      this.vz = -this.vz * rest * this.surf.bounce;
      this.vx *= keep * this.surf.speed;
      this.vy *= keep * this.surf.speed;
      this.spinActive = false;
      this.g = TUNE.gravity;
      this.curve = 0;
      this.jerk = 0;
      this.bounceKick = 0;
      ev?.push({ type: 'bounce', x: this.x, y: this.y });
      if (this.vz < 0.9) {
        this.vz = 0;
        this.rolling = true;
      }
    }
    if (this.rolling) {
      const f = Math.max(0, 1 - 1.5 * dt);
      this.vx *= f;
      this.vy *= f;
    }

    if (this.spinActive && this.trailMax > 0) {
      this.trail.push({ x: this.x, y: this.y, z: this.z });
      while (this.trail.length > this.trailMax) this.trail.shift();
    } else if (this.trail.length) this.trail.shift();
  }
}

/**
 * Aim the ball at (xt, yt) with a given horizontal speed, lowering speed until it clears the net.
 * The ball's `curve` is the average sideways acceleration; with `hook` it starts at zero and grows
 * through the flight, so the ball flies nearly straight and then bends hard late.
 */
export function solveShot(b: Ball, xt: number, yt: number, speed: number, margin = 0.25, hook = false) {
  let s = speed;
  for (let i = 0; i < 24; i++) {
    const dx = xt - b.x, dy = yt - b.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const T = d / s;
    const vz = (0.5 * b.g * T * T - b.z) / T;
    const vy = dy / T;
    let ok = true;
    if (Math.abs(vy) > 0.01) {
      const tn = (HALF - b.y) / vy;
      if (tn > 0 && tn < T) {
        const zn = b.z + vz * tn - 0.5 * b.g * tn * tn;
        if (zn < netHeightAt(b.x + (dx * tn) / T) + margin) ok = false;
      }
    }
    if (ok || i === 23) {
      b.age = 0;
      if (hook) {
        b.jerk = (2 * b.curve) / T;
        b.curve = 0;
        b.vx = (dx - (b.jerk * T * T * T) / 6) / T;
      } else b.vx = (dx - 0.5 * b.curve * T * T) / T;
      b.vy = vy;
      b.vz = vz;
      return;
    }
    s *= 0.93;
  }
}

/** Aim at (xt, yt) with a given apex height (lobs). */
export function solveApex(b: Ball, xt: number, yt: number, apex: number) {
  const h = Math.max(apex, b.z + 0.5);
  const vz = Math.sqrt(2 * b.g * (h - b.z));
  const T = (vz + Math.sqrt(vz * vz + 2 * b.g * b.z)) / b.g;
  b.vx = (xt - b.x) / T;
  b.vy = (yt - b.y) / T;
  b.vz = vz;
}
