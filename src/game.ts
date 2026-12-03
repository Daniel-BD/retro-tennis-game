import {
  TUNE, L, HALF, SW, DW, SERVICE, SERVE_APEX, NEAR, FAR, Side, VIEW, WORLD_H, clamp, lerp, rand,
} from './config';
import { Ball, BallEvent, ShotKind, solveShot, solveApex } from './ball';
import { Player, Shot } from './player';
import { Ctrl, emptyCtrl } from './input';
import { px, py } from './projection';
import { sfx } from './audio';

export interface Msg { text: string; t: number; dur: number; color: string }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; g: number }
interface Plan { x: number; y: number; t: number }

export const SHOT_COLORS: Record<string, string> = {
  top: '#f87838', slice: '#58b8f8', lob: '#c890f8', drop: '#88f088', smash: '#f8f848', serve: '#f8f8f8', flat: '#f870c8',
  volley: '#f8f8f8',
};
/** Trail colour per shot. Shots missing here (lob, drop, volley) leave no trail. */
export const TRAIL_COLORS: Record<string, string> = {
  top: '#f87838', slice: '#58b8f8', flat: '#f870c8', smash: '#f870c8', serve: '#f8f8f8',
};
/** Max seconds between A and B for them to count as pressed together. */
export const TOGETHER = 0.06;

export class Game {
  ball = new Ball();
  players: [Player, Player] = [new Player(FAR), new Player(NEAR)];
  pts = [0, 0];
  games = [0, 0];
  server: Side = NEAR;
  serveXSign = 1; // which side of the center mark the server stands on
  faults = 0;
  bounces = 0; // bounces since the last hit
  phase: 'serve' | 'rally' | 'dead' = 'serve';
  deadT = 0;
  next: (() => void) | null = null;
  hitstop = 0;
  shake = 0;
  flash = 0;
  msgs: Msg[] = [];
  parts: Particle[] = [];
  camY = 20;
  time = 0;
  frame = 0;
  smashMark: { x: number; y: number } | null = null;
  ai = {
    plan: null as Plan | null, replan: 0, pressed: false, lead: 0.3, aimX: 0, aimY: 0, serveT: 0, tossHitZ: 3,
    queue: [] as { t: number; a: boolean; b: boolean }[], // delayed button presses (combos, double taps)
  };
  debug = false;
  showServeHint = true;
  events: BallEvent[] = [];

  get near() { return this.players[NEAR]; }
  get far() { return this.players[FAR]; }

  constructor() {
    this.startPoint();
  }

  // ───────────────────────────── flow ─────────────────────────────

  startPoint() {
    const b = this.ball;
    this.phase = 'serve';
    this.smashMark = null;
    this.bounces = 0;
    const deuce = (this.pts[0] + this.pts[1]) % 2 === 0;
    const sv = this.players[this.server];
    const rc = this.players[1 - this.server];
    this.serveXSign = (this.server === NEAR ? 1 : -1) * (deuce ? 1 : -1);
    sv.reset(this.serveXSign * 0.9, this.server === NEAR ? L + 0.6 : -0.6, 'serveReady');
    rc.reset(-this.serveXSign * 2.6, this.server === NEAR ? -0.9 : L + 0.9, 'idle');
    b.reset();
    b.held = true;
    b.visible = true;
    this.holdBall(sv);
    this.ai.serveT = 0;
    this.ai.plan = null;
  }

  holdBall(p: Player) {
    const b = this.ball;
    b.x = p.x - p.fhSign * 0.35;
    b.y = p.y + p.front * 0.05;
    b.z = 1.0;
  }

  pointTo(w: Side, text: string) {
    if (this.phase === 'dead') return;
    this.phase = 'dead';
    this.ball.inPlay = false;
    this.faults = 0;
    this.smashMark = null;
    for (const p of this.players) if (p.preparing) p.setState('idle');
    const l = 1 - w;
    this.pts[w]++;
    let game = false;
    if (this.pts[w] >= 4 && this.pts[w] - this.pts[l] >= 2) {
      this.games[w]++;
      this.pts = [0, 0];
      this.server = (1 - this.server) as Side;
      game = true;
    }
    if (text) this.msg(text, text === 'OUT!' ? '#f86060' : '#f8f8f8');
    if (game) this.msg('GAME', '#f8d048');
    sfx.point(w === NEAR);
    this.deadT = game ? 2.2 : 1.5;
    this.next = () => this.startPoint();
  }

  fault() {
    this.faults++;
    this.ball.inPlay = false;
    if (this.faults >= 2) {
      this.pointTo((1 - this.server) as Side, 'DOUBLE FAULT');
      return;
    }
    this.msg('FAULT', '#f86060');
    sfx.fault();
    this.phase = 'dead';
    this.deadT = 1.0;
    this.next = () => this.startPoint();
  }

  msg(text: string, color = '#f8f8f8', dur = 1.1) {
    this.msgs.push({ text, t: 0, dur, color });
  }

  // ───────────────────────────── update ─────────────────────────────

  update(dt: number, human: Ctrl) {
    this.time += dt;
    this.frame++;
    this.updateFx(dt);
    if (this.hitstop > 0) {
      this.hitstop--;
      if (human.aPressed) this.near.bufA = 0.12;
      if (human.bPressed) this.near.bufB = 0.12;
      return;
    }

    if (this.phase === 'dead') {
      this.deadT -= dt;
      if (this.deadT <= 0 && this.next) {
        const n = this.next;
        this.next = null;
        n();
      }
    }

    const ctrls: [Ctrl, Ctrl] = [this.aiCtrl(dt), human];
    for (const p of this.players) this.updatePlayer(p, ctrls[p.side], dt);

    const b = this.ball;
    this.events.length = 0;
    b.step(dt, this.events);
    if (b.held) this.holdBall(this.players[this.server]);
    this.handleEvents();
    for (const p of this.players) this.checkHit(p, ctrls[p.side]);

    // Safety net: ball wandered off the world
    if (this.phase === 'rally' && (b.y < -12 || b.y > L + 12 || Math.abs(b.x) > 14)) {
      if (this.bounces === 0) this.pointTo((1 - b.lastHitter) as Side, 'OUT!');
      else this.pointTo(b.lastHitter, '');
    }

    this.updateCamera(dt);
  }

  incoming(p: Player) {
    const b = this.ball;
    return this.phase === 'rally' && b.inPlay && b.lastHitter !== p.side;
  }

  updatePlayer(p: Player, c: Ctrl, dt: number) {
    p.bufA = c.aPressed ? 0.12 : Math.max(0, p.bufA - dt);
    p.bufB = c.bPressed ? 0.12 : Math.max(0, p.bufB - dt);
    p.stateT += dt;
    let mx = c.mx, my = c.my, mul = 1;
    let minX = -DW - 3.2, maxX = DW + 3.2;
    let minY = p.side === NEAR ? HALF + 0.6 : -3;
    let maxY = p.side === NEAR ? L + 3.2 : HALF - 0.6;
    const b = this.ball;

    switch (p.state) {
      case 'serveReady':
        my = 0;
        mul = 0.45;
        if (this.serveXSign > 0) { minX = 0.3; maxX = SW - 0.3; } else { minX = -SW + 0.3; maxX = -0.3; }
        if (this.phase === 'serve' && (p.bufA > 0 || p.bufB > 0)) {
          this.toss(p, p.bufA > 0 ? 'top' : 'slice');
          p.bufA = p.bufB = 0;
        }
        break;
      case 'serveToss':
        mx = my = 0;
        if ((p.bufA > 0 || p.bufB > 0) && b.z > 1.5) {
          this.serveHit(p, c);
          p.bufA = p.bufB = 0;
        } else if (b.vz < 0 && b.z < 1.0) {
          p.setState('serveReady'); // missed the toss: catch it and try again
          b.held = true;
          b.vz = 0;
        }
        break;
      case 'ready':
      case 'charging':
        mul = p.state === 'ready' ? TUNE.readyMoveMul : TUNE.chargeMoveMul;
        this.shotInput(p, c, dt);
        break;
      case 'swing':
        mul = TUNE.swingMoveMul;
        if (p.stateT > TUNE.swingTime) p.setState('idle');
        break;
      case 'idle':
        if (this.incoming(p)) {
          if (p.bufA > 0 && p.bufB > 0) this.selectShot(p, 'flat');
          else if (p.bufA > 0) this.selectShot(p, 'top');
          else if (p.bufB > 0) this.selectShot(p, 'slice');
        }
        break;
    }

    p.move(mx, my, mul, dt, minX, maxX, minY, maxY);

    if (p.sliding && this.frame % 3 === 0) {
      this.spawn(px(p.x, p.y) + rand(-3, 3), py(p.y), rand(-8, 8), rand(-14, -4), 0.35, '#c8d8f0', 20);
    }
  }

  /**
   * Shot input grammar (see tickets/02):
   *   A / B        ready a topspin / slice (double-tap mode) or start charging it (press-early mode)
   *   A+B          pressed within TOGETHER of each other: flat shot, or smash on a high ball
   *   A,A / B,B    second press of the same button starts charging (double-tap mode)
   *   A..B / B..A  other button later: lob / drop shot (charge carries over)
   *   cancel       drop the shot and run free again
   */
  selectShot(p: Player, shot: Shot) {
    p.shot = shot;
    p.firstT = 0;
    p.chargeT = 0;
    p.bufA = p.bufB = 0;
    if (TUNE.doubleTapCharge >= 0.5) {
      p.setState('ready');
      if (p.side === NEAR) sfx.ready();
    } else this.startCharge(p);
  }

  startCharge(p: Player) {
    // Never lose what a readied shot already built up.
    p.chargeT = Math.min(p.chargeT, TUNE.readyChargeCap * TUNE.chargeTime);
    p.setState('charging');
    if (p.side === NEAR) sfx.chargeStart();
  }

  shotInput(p: Player, c: Ctrl, dt: number) {
    if (!this.incoming(p) || c.cancel) {
      p.setState('idle');
      p.chargeT = 0;
      return;
    }
    const before = p.charge();
    p.firstT += dt;
    p.chargeT += dt;
    const a = c.aPressed, b = c.bPressed;
    const combo = (s: Shot) => { p.shot = s; if (p.side === NEAR) sfx.combo(); };
    if (p.firstT <= TOGETHER && ((p.shot === 'top' && b) || (p.shot === 'slice' && a))) combo('flat');
    else if (p.shot === 'top' && b) combo('lob');
    else if (p.shot === 'slice' && a) combo('drop');
    else if (p.state === 'ready' && (a || b) && (p.shot === 'flat' || (p.shot === 'top') === a)) this.startCharge(p);
    if (p.side === NEAR && p.state === 'charging' && before < 1 && p.charge() >= 1) sfx.charged();
  }

  /** Player is close enough to the net that a no-bounce hit is a volley. */
  atNet(p: Player) {
    return this.bounces === 0 && Math.abs(p.y - HALF) < TUNE.volleyZone;
  }

  checkHit(p: Player, c: Ctrl) {
    const b = this.ball;
    if (!this.incoming(p) || !p.preparing) return;
    if (b.isServe && this.bounces === 0) return; // serve must bounce first
    const onSide = p.side === NEAR ? b.y > HALF : b.y < HALF;
    if (!onSide) return;
    const rel = (b.y - p.y) * p.front; // + = ball in front of the player
    const dx = b.x - p.x;
    const high = b.z > 2.3;
    const reach = TUNE.reach * (this.atNet(p) ? TUNE.volleyReachMul : 1);
    if (Math.abs(dx) <= reach && rel >= -0.55 && rel <= (high ? 1.1 : 0.8)) {
      // Only A+B smashes; a plain A or B on a high ball is played as a (weaker) high shot.
      if (high && b.z < 3.9) return this.hit(p, p.shot === 'flat' ? 'smash' : p.shot, c);
      if (!high && b.z > 0.02) return this.hit(p, p.shot, c);
    }
    if (rel < -0.6) {
      // Ball got past: swing at air.
      p.setState('swing');
      p.swingKind = dx * p.fhSign >= 0 ? 'fore' : 'back';
      p.chargeT = 0;
      if (p.side === NEAR) sfx.whiff();
    }
  }

  hit(p: Player, kind: ShotKind, c: Ctrl) {
    const b = this.ball;
    const ch = p.charge();
    const highBall = b.z > 2.3;
    if ((kind === 'top' || kind === 'slice' || kind === 'flat') && this.atNet(p)) kind = 'volley';
    const dropVolley = kind === 'drop' && this.atNet(p);
    const star = kind === 'smash' && p.side === NEAR && this.smashMark &&
      Math.hypot(p.x - this.smashMark.x, p.y - this.smashMark.y) <= TUNE.starRadius;
    const isAI = p.side === FAR;
    const aimX = isAI ? this.ai.aimX : c.mx;
    const push = isAI ? this.ai.aimY : p.side === NEAR ? -c.my : c.my; // +1 = deeper

    let depth: number; // meters in from the opponent's baseline
    if (kind === 'smash') depth = push > 0.3 ? 2.2 : push < -0.3 ? 6.5 : 4.0;
    else if (kind === 'lob') depth = push < -0.3 ? 3.5 : 1.8;
    else if (kind === 'drop') depth = HALF - (push > 0.3 ? 3.2 : dropVolley ? 1.4 : 2.0);
    else if (kind === 'flat') depth = push > 0.3 ? 0.9 : push < -0.3 ? 5.0 : 2.2;
    else if (kind === 'volley') depth = push > 0.3 ? 2.0 : push < -0.3 ? 6.4 : 3.6;
    else depth = push > 0.3 ? 1.4 : push < -0.3 ? 5.6 : 3.0;
    let xt = Math.abs(aimX) > 0.3 ? Math.sign(aimX) * (SW - 0.75) : clamp(b.x * 0.25, -1.5, 1.5);
    if (ch < 0.15 && kind !== 'smash') xt += rand(-0.9, 0.9); // rushed shots are sloppy
    if (kind === 'flat') { // fast and flat, so less room for error
      xt += rand(-1, 1) * TUNE.flatErr;
      depth += rand(-0.6, 1) * TUNE.flatErr;
    }
    if (kind === 'volley') xt += rand(-0.5, 0.5);
    const yt = p.side === NEAR ? depth : L - depth;

    const dxBody = b.x - p.x;
    b.kind = kind;
    b.power = ch;
    b.spinActive = true;
    b.rolling = false;
    b.lastHitter = p.side;
    b.isServe = false;
    b.curve = 0;
    b.trail = [];
    b.trailMax = TRAIL_COLORS[kind] ? 2 + Math.round(ch * 6) : 0;
    b.z = Math.max(b.z, 0.25);
    this.bounces = 0;
    const G = TUNE.gravity;
    const highMul = highBall && kind !== 'smash' ? 0.8 : 1; // overheads without A+B are tamer
    switch (kind) {
      case 'top':
        b.g = G * TUNE.topGravMul;
        solveShot(b, xt, yt, lerp(TUNE.topSpeedMin, TUNE.topSpeedMax, ch) * highMul);
        break;
      case 'slice':
        b.g = G * TUNE.sliceGravMul;
        b.curve = -Math.sign(xt - b.x || 1) * TUNE.sliceCurve * (0.5 + 0.5 * ch);
        solveShot(b, xt, yt, lerp(TUNE.sliceSpeedMin, TUNE.sliceSpeedMax, ch) * highMul);
        break;
      case 'flat':
        b.g = G * TUNE.flatGravMul;
        solveShot(b, xt, yt, lerp(TUNE.flatSpeedMin, TUNE.flatSpeedMax, ch), 0.08);
        break;
      case 'volley': // punchy, flat, charge matters less
        b.g = G * 1.15;
        solveShot(b, xt, yt, lerp(TUNE.volleySpeedMin, TUNE.volleySpeedMax, 0.3 + 0.5 * ch), 0.15);
        break;
      case 'lob':
        b.g = G;
        solveApex(b, xt, yt, TUNE.lobApex + ch * 1.5);
        break;
      case 'drop':
        b.g = G;
        solveShot(b, xt, yt, TUNE.dropSpeed * (dropVolley ? 0.8 : 1 + 0.2 * ch));
        break;
      default: // smash
        b.g = G;
        solveShot(b, xt, yt, TUNE.smashSpeed + ch * TUNE.smashChargeBonus + (star ? TUNE.smashStarBonus : 0));
    }
    if (kind === 'smash') b.trailMax = star ? 10 : 7;

    // Feel: freeze frames, shake, sparks, sound.
    const pw = kind === 'smash' ? 1 : ch;
    this.hitstop = Math.round(1 + pw * TUNE.hitstopMax) + (kind === 'smash' ? 3 : 0);
    if (kind === 'smash') {
      this.shake = star ? 18 : 12;
      this.flash = star ? 3 : 2;
      this.msg(star ? 'MEGA SMASH!' : 'SMASH!', star ? '#f870c8' : '#f8f848');
      if (star) this.hitstop += 3;
      sfx.smash();
    } else if (kind === 'volley' || dropVolley) {
      this.hitstop = Math.min(this.hitstop, 2);
      sfx.volley();
    } else sfx.hit(pw);
    const sx = px(b.x, b.y), sy = py(b.y, b.z);
    const n = 4 + Math.round(pw * 10);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rand(20, 50 + pw * 50);
      this.spawn(sx, sy, Math.cos(a) * v, Math.sin(a) * v, rand(0.15, 0.35), SHOT_COLORS[kind], 0);
    }

    p.setState('swing');
    p.chargeT = 0;
    p.swingKind = kind === 'smash' ? 'smash' : kind === 'volley' || dropVolley ? 'volley' : dxBody * p.fhSign >= 0 ? 'fore' : 'back';
    if (p.swingKind === 'volley') p.stateT = TUNE.swingTime * 0.45; // short punch: recover sooner
    this.smashMark = p.side === FAR ? this.predictSmash() : null;
    this.ai.plan = null;
    this.ai.pressed = false;
  }

  toss(p: Player, shot: Shot) {
    const b = this.ball;
    p.setState('serveToss');
    p.shot = shot;
    b.held = false;
    b.rolling = false;
    b.g = TUNE.gravity;
    b.spinActive = false;
    b.vx = b.vy = 0;
    b.vz = Math.sqrt(2 * b.g * (SERVE_APEX - b.z));
    if (p.side === NEAR) sfx.toss();
  }

  serveHit(p: Player, c: Ctrl) {
    const b = this.ball;
    const q = clamp(1 - Math.abs(b.z - SERVE_APEX) / 1.4, 0, 1); // timing quality: hit at the top!
    const perfect = q > 0.88;
    const boxSign = -this.serveXSign;
    const aim = p.side === FAR ? rand(-1, 1) : c.mx;
    const xt = clamp(boxSign * SW * 0.5 + aim * SW * 0.4, boxSign > 0 ? 0.3 : -SW + 0.3, boxSign > 0 ? SW - 0.3 : -0.3);
    const yt = p.side === NEAR ? HALF - SERVICE + 1.0 : HALF + SERVICE - 1.0;
    const slice = p.shot === 'slice';
    b.kind = slice ? 'slice' : 'serve';
    b.g = TUNE.gravity * (slice ? 1.0 : 1.3);
    b.curve = slice ? boxSign * 2.0 : 0;
    b.power = perfect ? 1 : q * 0.55;
    b.trailMax = perfect ? 7 : slice ? 2 + Math.round(b.power * 4) : 0;
    b.spinActive = true;
    b.isServe = true;
    b.inPlay = true;
    b.lastHitter = p.side;
    b.trail = [];
    this.bounces = 0;
    solveShot(b, xt, yt, lerp(TUNE.serveSpeedMin, TUNE.serveSpeedMax, q * q) * (slice ? 0.85 : 1));
    this.phase = 'rally';
    p.setState('swing');
    p.swingKind = 'serve';
    this.hitstop = perfect ? TUNE.hitstopMax : 2;
    sfx.hit(perfect ? 1 : q * 0.5);
    if (perfect && p.side === NEAR) this.msg('PERFECT!', '#f8d048', 0.8);
    if (p.side === NEAR) this.showServeHint = false;
  }

  handleEvents() {
    const b = this.ball;
    for (const ev of this.events) {
      if (ev.type === 'net') { sfx.net(); continue; }
      sfx.bounce();
      for (let i = 0; i < 3; i++) this.spawn(px(ev.x, ev.y), py(ev.y), rand(-15, 15), rand(-10, -2), 0.25, '#a8c8f8', 10);
      if (this.phase !== 'rally') continue;
      const side: Side = ev.y > HALF ? NEAR : FAR;
      const hitter = b.lastHitter;
      const other = (1 - hitter) as Side;
      if (this.bounces === 0) {
        if (b.isServe) {
          const inBox = side === other && Math.abs(ev.x) <= SW + 0.05 && ev.x * -this.serveXSign >= -0.05 &&
            Math.abs(ev.y - HALF) <= SERVICE + 0.05;
          if (!inBox) { this.fault(); continue; }
        } else if (side === hitter) { this.pointTo(other, ''); continue; }
        else if (Math.abs(ev.x) > SW + 0.04 || ev.y < -0.04 || ev.y > L + 0.04) { this.pointTo(other, 'OUT!'); continue; }
        this.bounces = 1;
      } else {
        this.pointTo(hitter, hitter === NEAR ? 'NICE!' : '');
      }
    }
  }

  // ───────────────────────────── rally partner ─────────────────────────────
  // Placeholder opponent so there's something to rally with. Not the real AI.

  aiCtrl(dt: number): Ctrl {
    const p = this.far, b = this.ball, a = this.ai;
    const c = emptyCtrl();
    if (this.phase === 'serve') {
      if (this.server !== FAR) return c;
      if (p.state === 'serveReady') {
        a.serveT += dt;
        if (a.serveT > 1.0) { c.aPressed = true; a.serveT = 0; a.tossHitZ = SERVE_APEX - rand(0, 0.6); }
      } else if (p.state === 'serveToss' && b.vz < 0 && b.z <= a.tossHitZ) c.aPressed = true;
      return c;
    }
    if (this.phase === 'rally' && b.inPlay && b.lastHitter === NEAR) {
      a.replan -= dt;
      if (!a.plan || a.replan <= 0) { a.plan = this.predictContact(p); a.replan = 0.12; }
      if (a.plan) {
        a.plan.t -= dt;
        this.steer(c, p, a.plan.x - p.fhSign * 0.75, a.plan.y - p.front * 0.25);
        if (!a.pressed && a.plan.t < a.lead && p.state === 'idle') {
          const r = Math.random();
          const tap = (t: number, A: boolean, B: boolean) => a.queue.push({ t, a: A, b: B });
          if (r < 0.2) { c.aPressed = true; tap(0.15, false, true); } // lob: A then B
          else if (r < 0.3) { c.aPressed = c.bPressed = true; } // flat: A+B
          else if (r < 0.65) { c.bPressed = true; if (Math.random() < 0.5) tap(0.1, false, true); } // slice, maybe charged
          else { c.aPressed = true; if (Math.random() < 0.6) tap(0.1, true, false); } // topspin, maybe charged
          a.pressed = true;
          a.aimX = [-1, 0, 1][Math.floor(Math.random() * 3)];
          a.aimY = [-1, 0, 0, 1][Math.floor(Math.random() * 4)];
        }
      }
      for (const q of a.queue) {
        q.t -= dt;
        if (q.t <= 0) { c.aPressed ||= q.a; c.bPressed ||= q.b; }
      }
      a.queue = a.queue.filter((q) => q.t > 0);
    } else {
      a.queue.length = 0;
      if (this.phase === 'rally') this.steer(c, p, clamp(b.x * 0.4, -2, 2), -1.0);
      a.pressed = false;
      a.lead = rand(0.15, 0.55);
    }
    return c;
  }

  steer(c: Ctrl, p: Player, tx: number, ty: number) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d > 0.12) {
      const k = Math.min(1, d / 0.6);
      c.mx = (dx / d) * k;
      c.my = (dy / d) * k;
    }
  }

  predictContact(p: Player): Plan | null {
    const sim = this.ball.clone();
    let bounces = this.bounces;
    const ev: BallEvent[] = [];
    let best: Plan | null = null, bestSlack = -1e9;
    for (let i = 1; i <= 240; i++) {
      ev.length = 0;
      sim.step(1 / 60, ev);
      for (const e of ev) if (e.type === 'bounce') bounces++;
      if (bounces >= 2) break;
      if (bounces === 0 || sim.y > HALF - 0.5 || sim.z < 0.2 || sim.z > 2.0) continue;
      const t = i / 60;
      const tx = sim.x - p.fhSign * 0.75, ty = sim.y - p.front * 0.25;
      const slack = t - (Math.hypot(tx - p.x, ty - p.y) / TUNE.aiSpeed + 0.08);
      if (slack >= 0) return { x: sim.x, y: sim.y, t };
      if (slack > bestSlack) { bestSlack = slack; best = { x: sim.x, y: sim.y, t }; }
    }
    return best;
  }

  /** Where a high ball will come down through smash height on your side: the ★. */
  predictSmash() {
    const sim = this.ball.clone();
    const ev: BallEvent[] = [];
    for (let i = 0; i < 300; i++) {
      ev.length = 0;
      sim.step(1 / 60, ev);
      if (ev.some((e) => e.type !== 'net')) return null;
      if (sim.y > HALF + 1 && sim.vz < 0 && sim.z <= 3.0 && sim.z > 2.3) return { x: sim.x, y: sim.y };
    }
    return null;
  }

  // ───────────────────────────── fx & camera ─────────────────────────────

  spawn(x: number, y: number, vx: number, vy: number, life: number, color: string, g: number) {
    this.parts.push({ x, y, vx, vy, life, max: life, color, g });
  }

  updateFx(dt: number) {
    for (const p of this.parts) {
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const m of this.msgs) m.t += dt;
    this.msgs = this.msgs.filter((m) => m.t < m.dur);
    if (this.shake > 0) this.shake--;
    if (this.flash > 0) this.flash--;
  }

  updateCamera(dt: number) {
    const b = this.ball;
    const lo = py(this.near.y) + 3 - VIEW; // keep your feet on screen
    const hi = py(this.far.y) - 21; // keep the partner's head on screen when possible
    let t = py(b.y, b.z * 0.5) - 82;
    t = Math.max(lo, Math.min(t, hi));
    t = clamp(t, 0, WORLD_H - VIEW);
    this.camY += (t - this.camY) * Math.min(1, dt * TUNE.camFollow);
  }
}
