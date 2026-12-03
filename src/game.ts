import {
  TUNE, L, HALF, SW, DW, SERVICE, SERVE_APEX, NEAR, FAR, Side, VIEW, WORLD_H, clamp, lerp, rand,
} from './config';
import { Ball, BallEvent, ShotKind, solveShot, solveApex } from './ball';
import { Player, Shot } from './player';
import { AI, AILevel, LEVELS } from './ai';
import { Score, MatchFormat, FORMATS } from './score';
import { CharDef, ROSTER } from './characters';
import { Court, COURTS } from './courts';
import type { Training } from './training';

export interface MatchOptions {
  format: MatchFormat;
  level: AILevel | null; // CPU difficulty
  /** Per player, in Game.players order [far0, near0, far1, near1]: is it a person? */
  humans: boolean[];
  names: [string, string]; // per side [far, near]
  chars: CharDef[]; // per player
  lefty: boolean[]; // per player
  court: Court;
  doubles: boolean;
}
export interface SideStats { points: number; winners: number; errors: number; aces: number; doubleFaults: number; fastestServe: number }
const newStats = (): SideStats => ({ points: 0, winners: 0, errors: 0, aces: 0, doubleFaults: 0, fastestServe: 0 });
import { Ctrl, emptyCtrl } from './ctrl';
import { px, py } from './projection';
import { sfx } from './audio';

export interface Msg { text: string; t: number; dur: number; color: string }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; g: number }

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
  /** [far0, near0] in singles; [far0, near0, far1, near1] in doubles. */
  players: Player[] = [];
  serverIdx = 1; // which player serves this game
  private nextSlot = [0, 0]; // per team: which player serves the team's next service game
  private gameKey = '';
  /** For each player: 0 = first human controller, 1 = second, -1 = CPU. */
  humanSlot: number[] = [];
  score: Score;
  stats: [SideStats, SideStats] = [newStats(), newStats()];
  rally = 0; // hits in the current point
  longestRally = 0;
  opts: MatchOptions;
  serveXSign = 1; // which side of the center mark the server stands on
  faults = 0;
  bounces = 0; // bounces since the last hit
  phase: 'serve' | 'rally' | 'dead' | 'over' = 'serve';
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
  smashMark: { x: number; y: number; side: Side } | null = null;
  /** Computer brains per side; null = human controlled. */
  brains: (AI | null)[];
  hitCount = 0;
  debug = false;
  showServeHint = true;
  serveKmh = 0;
  serveKmhT = 0;
  events: BallEvent[] = [];
  marks: { x: number; y: number }[] = []; // clay ball marks this point
  training: Training | null = null; // ball machine mode (ticket 22)

  get near() { return this.players[NEAR]; }
  get far() { return this.players[FAR]; }

  get pts() { return this.score.pts; }
  get games() { return this.score.games; }
  get server() { return this.score.server; }
  /** Sideline for rally shots: doubles alleys count once there are four players. */
  get width() { return this.opts.doubles ? DW : SW; }
  team(side: Side) { return this.players.filter((p) => p.side === side); }
  teamHuman(side: Side) { return this.team(side).some((p) => this.brains[p.idx] === null); }

  constructor(opts: Partial<MatchOptions> = {}) {
    this.opts = {
      format: FORMATS[2], level: LEVELS[1], humans: [false, true], names: ['CPU', 'YOU'],
      chars: [ROSTER[5], ROSTER[0]], lefty: [false, false], court: COURTS[0], doubles: false, ...opts,
    };
    const o = this.opts;
    const n = o.doubles ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const p = new Player(i % 2 === 0 ? FAR : NEAR);
      p.idx = i;
      p.slot = i < 2 ? 0 : 1;
      p.setChar(o.chars[i] ?? ROSTER[(i * 3 + 2) % ROSTER.length], o.lefty[i] ?? false);
      p.slideMul = o.court.surface.slide;
      this.players.push(p);
    }
    // Humans get controllers near side first: P1 is always at the bottom.
    let hk = 0;
    this.humanSlot = this.players.map(() => -1);
    for (const i of [1, 3, 0, 2]) if (i < n && o.humans[i]) this.humanSlot[i] = hk++;
    this.ball.surf = this.opts.court.surface;
    this.score = new Score(this.opts.format, NEAR);
    this.brains = this.players.map((p) => (this.humanSlot[p.idx] >= 0 ? null : new AI(p.side, this.opts.level ?? LEVELS[1], p.idx)));
    this.startPoint();
  }

  // ───────────────────────────── flow ─────────────────────────────

  startPoint() {
    const b = this.ball;
    this.phase = 'serve';
    this.smashMark = null;
    this.bounces = 0;
    this.rally = 0;
    this.marks.length = 0;
    const deuce = this.score.deuceSide;
    const srv = this.server, rcv = (1 - srv) as Side;
    // New service game (or tie-break server change): the team's other player serves next time.
    const key = `${this.score.sets}|${this.score.games}|${srv}`;
    if (key !== this.gameKey) {
      this.gameKey = key;
      const team = this.team(srv);
      this.serverIdx = team[this.nextSlot[srv] % team.length].idx;
      this.nextSlot[srv]++;
    }
    this.serveXSign = (srv === NEAR ? 1 : -1) * (deuce ? 1 : -1);
    const sv = this.players[this.serverIdx];
    // Receiver: in doubles, whoever covers the half the serve goes to.
    const rc = this.team(rcv).find((p) => !this.opts.doubles || p.halfSign === -this.serveXSign) ?? this.team(rcv)[0];
    const dbl = this.opts.doubles;
    sv.reset(this.serveXSign * (dbl ? 1.6 : 0.9), srv === NEAR ? L + 0.6 : -0.6, 'serveReady');
    rc.reset(-this.serveXSign * 2.6, srv === NEAR ? -0.9 : L + 0.9, 'idle');
    if (dbl) {
      // Server's partner up at the net, receiver's partner on the service line, each on the other half.
      const sp = this.team(srv).find((p) => p !== sv)!;
      const rp = this.team(rcv).find((p) => p !== rc)!;
      sp.reset(-this.serveXSign * 2.4, srv === NEAR ? HALF + 3 : HALF - 3, 'idle');
      rp.reset(this.serveXSign * 2.4, srv === NEAR ? HALF - SERVICE : HALF + SERVICE, 'idle');
    }
    b.reset();
    b.held = true;
    b.visible = true;
    this.holdBall(sv);
    for (const ai of this.brains) ai?.onPoint(this);
  }

  holdBall(p: Player) {
    const b = this.ball;
    b.x = p.x - p.fhSign * 0.35;
    b.y = p.y + p.front * 0.05;
    b.z = 1.0;
  }

  /** Award a point. `reason` feeds the match stats: errors and double faults count against the loser. */
  pointTo(w: Side, text: string, reason: 'winner' | 'ace' | 'error' | 'df' = 'winner') {
    if (this.phase === 'dead' || this.phase === 'over') return;
    this.phase = 'dead';
    this.ball.inPlay = false;
    this.faults = 0;
    this.smashMark = null;
    for (const p of this.players) if (p.preparing) p.setState('idle');
    const l = (1 - w) as Side;
    const st = this.stats;
    st[w].points++;
    if (reason === 'winner') st[w].winners++;
    else if (reason === 'ace') st[w].aces++;
    else if (reason === 'error') st[l].errors++;
    else st[l].doubleFaults++;
    this.longestRally = Math.max(this.longestRally, this.rally);
    const wasTb = this.score.tiebreak;
    const r = this.score.point(w);
    if (text) this.msg(text, text === 'OUT!' ? '#f86060' : '#f8f8f8');
    sfx.point(this.teamHuman(w));
    // Umpire and crowd: calls on errors, applause for winners and long rallies, a groan when one is thrown away.
    if (text === 'OUT!') sfx.call('out');
    if (reason === 'winner' || reason === 'ace' || this.rally >= 8) sfx.cheer(Math.min(1, 0.3 + this.rally / 16 + (reason === 'ace' ? 0.3 : 0)));
    else if (this.rally >= 5) sfx.groan();
    this.next = () => this.startPoint();
    this.deadT = 1.5;
    if (r.match !== null) {
      this.msg('GAME SET MATCH', '#f8d048', 2.4);
      sfx.jingle(this.players[w].char.jingle);
      this.phase = 'over';
      this.next = null;
      this.deadT = 2.6;
    } else if (r.set !== null) {
      this.msg(`SET ${this.opts.names[w]}`, '#f8d048', 1.8);
      this.deadT = 2.4;
    } else if (r.game !== null) {
      this.msg(wasTb ? 'TIE-BREAK WON' : 'GAME', '#f8d048');
      sfx.call('game');
      this.deadT = 2.2;
    } else if (this.score.label(0) === 'DEUCE') sfx.call('deuce');
    if (this.score.tiebreak && !wasTb) this.msg('TIE-BREAK', '#58b8f8', 1.6);
  }

  fault() {
    this.faults++;
    this.ball.inPlay = false;
    if (this.faults >= 2) {
      this.pointTo((1 - this.server) as Side, 'DOUBLE FAULT', 'df');
      return;
    }
    this.msg('FAULT', '#f86060');
    sfx.fault();
    sfx.call('fault');
    this.phase = 'dead';
    this.deadT = 1.0;
    this.next = () => this.startPoint();
  }

  msg(text: string, color = '#f8f8f8', dur = 1.1) {
    this.msgs.push({ text, t: 0, dur, color });
  }

  // ───────────────────────────── update ─────────────────────────────

  update(dt: number, human: Ctrl, human2?: Ctrl) {
    this.time += dt;
    this.frame++;
    this.updateFx(dt);
    if (this.hitstop > 0) {
      this.hitstop--;
      for (const p of this.players) {
        const c = this.humanSlot[p.idx] === 0 ? human : this.humanSlot[p.idx] === 1 ? human2 : null;
        if (c?.aPressed) p.bufA = 0.12;
        if (c?.bPressed) p.bufB = 0.12;
      }
      return;
    }

    if (this.phase === 'over') this.deadT -= dt;
    if (this.phase === 'dead') {
      this.deadT -= dt;
      if (this.deadT <= 0 && this.next) {
        const n = this.next;
        this.next = null;
        n();
      }
    }

    this.training?.update(this, dt);
    const ctrls = this.players.map((p) =>
      this.brains[p.idx]?.think(this, dt) ?? (this.humanSlot[p.idx] === 0 ? human : human2 ?? emptyCtrl()));
    for (const p of this.players) this.updatePlayer(p, ctrls[p.idx], dt);
    if (this.opts.doubles) this.separate();

    const b = this.ball;
    this.events.length = 0;
    b.step(dt, this.events);
    if (b.held) this.holdBall(this.players[this.serverIdx]);
    this.handleEvents();
    for (const p of this.players) this.checkHit(p, ctrls[p.idx]);

    // Safety net: ball wandered off the world
    if (this.phase === 'rally' && (b.y < -12 || b.y > L + 12 || Math.abs(b.x) > 14)) {
      if (this.training) { if (b.inPlay) this.training.dead(this); }
      else if (this.bounces === 0) this.pointTo((1 - b.lastHitter) as Side, 'OUT!', 'error');
      else this.pointTo(b.lastHitter, '', b.isServe ? 'ace' : 'winner');
    }

    this.updateCamera(dt);
  }

  /** Teammates never overlap: push them apart sideways. */
  separate() {
    for (const side of [FAR, NEAR] as Side[]) {
      const [a, b] = this.team(side);
      if (!b) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (Math.abs(dx) < 0.9 && Math.abs(dy) < 0.9) {
        const push = (0.9 - Math.abs(dx)) / 2 * (dx >= 0 ? 1 : -1);
        a.x -= push;
        b.x += push;
      }
    }
  }

  private ownerKey = -1;
  private ownerIdx = -1;
  /** Doubles: which player of the receiving team takes the current shot.
   *  Next to a human, the CPU partner covers its own half; two CPUs take whoever is closer. */
  shotOwner(side: Side): Player {
    const team = this.team(side);
    if (team.length < 2) return team[0];
    if (this.ownerKey !== this.hitCount) {
      this.ownerKey = this.hitCount;
      // Where the ball will be when it reaches this side at a playable height.
      const sim = this.ball.clone();
      const ev: BallEvent[] = [];
      let x = sim.x, y = sim.y;
      for (let i = 0; i < 180; i++) {
        sim.step(1 / 60, ev);
        x = sim.x; y = sim.y;
        const inHalf = side === NEAR ? sim.y > HALF + 1 : sim.y < HALF - 1;
        if (inHalf && sim.z < 2.6) break;
      }
      const [a, b] = team;
      const human = team.find((p) => this.brains[p.idx] === null);
      let pick: Player;
      if (human && team.every((p) => this.brains[p.idx] === null)) pick = Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a : b;
      else if (human) {
        const cpu = team.find((p) => p !== human)!;
        // The human can always play it; the CPU only claims balls on its own half.
        pick = x * cpu.halfSign > 0.4 ? cpu : human;
      } else pick = Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a : b;
      this.ownerIdx = pick.idx;
    }
    return this.players[this.ownerIdx];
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
          this.toss(p);
          p.bufA = p.bufB = 0;
        }
        break;
      case 'serveToss':
        mx = my = 0;
        if (p.serveWait > 0) {
          // A few frames' grace so A+B pressed a hair apart still counts as together.
          p.serveA ||= c.aPressed;
          p.serveB ||= c.bPressed;
          p.serveWait -= dt;
          if (p.serveWait <= 0) this.serveHit(p, c, p.serveA && p.serveB ? 'flat' : p.serveA ? 'top' : 'slice');
        } else if ((p.bufA > 0 || p.bufB > 0) && b.z > 1.5) {
          p.serveA = p.bufA > 0;
          p.serveB = p.bufB > 0;
          p.bufA = p.bufB = 0;
          if (p.serveA && p.serveB) this.serveHit(p, c, 'flat');
          else p.serveWait = 0.034;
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
    if (Math.abs(dx) <= reach + TUNE.stretchExtra && rel >= -0.55 && rel <= (high ? 1.1 : 0.8)) {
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

  /**
   * How clean the contact is from the ball's sideways distance to the body (ticket 05):
   * 1 in the sweet spot, less when cramped or stretched, ~0.2 for a last-ditch lunge past normal reach.
   */
  contactQuality(d: number, reach: number, control = 1) {
    const lo = TUNE.sweetMin - (control - 1), hi = TUNE.sweetMax + (control - 1) * 1.5;
    if (d < lo) return lerp(0.55, 1, d / lo);
    if (d <= hi) return 1;
    if (d <= reach) return lerp(1, 0.4, (d - hi) / Math.max(0.01, reach - hi));
    return 0.2;
  }

  hit(p: Player, kind: ShotKind, c: Ctrl) {
    const b = this.ball;
    const ch = p.charge();
    const highBall = b.z > 2.3;
    const inKind = b.kind, inPow = b.power, inZ = b.z; // incoming spin (ticket 06)
    const net = this.atNet(p);
    const dxBody = b.x - p.x;
    const m = p.mod;
    const q = this.contactQuality(Math.abs(dxBody), TUNE.reach * (net ? TUNE.volleyReachMul : 1), m.control);
    p.lunge = q < 0.6 && Math.abs(dxBody) > TUNE.sweetMax;
    if (q <= 0.25 && kind !== 'smash') kind = 'lob'; // lunging: just get it back
    if ((kind === 'top' || kind === 'slice' || kind === 'flat') && net) kind = 'volley';
    const dropVolley = kind === 'drop' && net;
    const star = kind === 'smash' && this.smashMark?.side === p.side &&
      Math.hypot(p.x - this.smashMark.x, p.y - this.smashMark.y) <= TUNE.starRadius;
    const aimX = c.mx;
    const push = p.side === NEAR ? -c.my : c.my; // +1 = deeper

    let depth: number; // meters in from the opponent's baseline
    if (kind === 'smash') depth = push > 0.3 ? 2.2 : push < -0.3 ? 6.5 : 4.0;
    else if (kind === 'lob') depth = q <= 0.25 ? 4.5 : push < -0.3 ? 3.5 : 1.8;
    else if (kind === 'drop') depth = HALF - (push > 0.3 ? 3.2 : dropVolley ? 1.4 : 2.0);
    else if (kind === 'flat') depth = push > 0.3 ? 0.9 : push < -0.3 ? 5.0 : 2.2;
    else if (kind === 'volley') depth = push > 0.3 ? 2.0 : push < -0.3 ? 6.4 : 3.6;
    else depth = push > 0.3 ? 1.4 : push < -0.3 ? 5.6 : 3.0;
    let xt = Math.abs(aimX) > 0.3 ? Math.sign(aimX) * (SW - 0.75) : clamp(b.x * 0.25, -1.5, 1.5);
    // Timing: early contact (ball well in front) pulls cross-court, late pushes down the line.
    const rel = (b.y - p.y) * p.front;
    const timing = clamp((rel - 0.12) / 0.5, -1, 1);
    if (kind !== 'smash' && kind !== 'lob') {
      xt = clamp(xt - Math.sign(dxBody || p.fhSign) * timing * TUNE.timingAngle, -SW + 0.35, SW - 0.35);
    }
    const err = 2 - m.control; // Control stat: less scatter
    if (ch < 0.15 && kind !== 'smash') xt += rand(-0.9, 0.9) * err; // rushed shots are sloppy
    xt += rand(-1, 1) * (1 - q) * 1.6 * err; // poor contact sprays
    if (inKind === 'top' && inPow > 0.5 && inZ > 1.3) xt += rand(-0.7, 0.7) * err; // heavy kick is hard to control
    if (kind === 'flat') { // fast and flat, so less room for error
      xt += rand(-1, 1) * TUNE.flatErr * err;
      depth += rand(-0.6, 1) * TUNE.flatErr * err;
    }
    if (kind === 'volley') xt += rand(-0.5, 0.5) * err;
    xt = clamp(xt, -SW - 1, SW + 1);
    const yt = p.side === NEAR ? depth : L - depth;

    b.kind = kind;
    b.power = ch * q;
    b.spinActive = true;
    b.rolling = false;
    b.cord = false;
    b.lastHitter = p.side;
    b.isServe = false;
    b.curve = 0;
    b.trail = [];
    b.trailMax = TRAIL_COLORS[kind] ? 2 + Math.round(b.power * 6) : 0;
    b.spinMul = m.spin;
    b.tricky = m.tricky;
    b.z = Math.max(b.z, 0.25);
    this.bounces = 0;
    const G = TUNE.gravity;
    let mul = lerp(0.55, 1, q) * m.power; // contact quality, Power stat
    if (highBall && kind !== 'smash') mul *= 0.8; // overheads without A+B are tamer
    if (inKind === 'slice' && inZ < 0.6) mul *= 0.85; // low skidding slice is hard to hit hard
    const float = q < 0.5 ? 0.85 : 1; // stretched shots float
    const spin = (0.5 + 0.5 * ch) * m.spin * (m.tricky ? 1.3 : 1);
    const dir = Math.sign(xt) || Math.sign(xt - b.x) || 1; // + = toward the sideline
    switch (kind) {
      case 'top': // dips and bends outward
        b.g = G * (1 + (TUNE.topGravMul - 1) * m.spin) * float;
        b.curve = dir * TUNE.topCurve * spin;
        solveShot(b, xt, yt, lerp(TUNE.topSpeedMin, TUNE.topSpeedMax, ch) * mul);
        break;
      case 'slice': // floats and bends inward
        b.g = G * TUNE.sliceGravMul * float;
        b.curve = -dir * TUNE.sliceCurve * spin;
        solveShot(b, xt, yt, lerp(TUNE.sliceSpeedMin, TUNE.sliceSpeedMax, ch) * mul);
        break;
      case 'flat':
        b.g = G * TUNE.flatGravMul * float;
        solveShot(b, xt, yt, lerp(TUNE.flatSpeedMin, TUNE.flatSpeedMax, ch) * mul, 0.08);
        break;
      case 'volley': // punchy, flat, charge matters less
        b.g = G * 1.15;
        solveShot(b, xt, yt, lerp(TUNE.volleySpeedMin, TUNE.volleySpeedMax, 0.3 + 0.5 * ch) * mul, 0.15);
        break;
      case 'lob':
        b.g = G;
        solveApex(b, xt, yt, q <= 0.25 ? TUNE.lobApex * 0.65 : TUNE.lobApex + ch * 1.5);
        break;
      case 'drop':
        b.g = G;
        solveShot(b, xt, yt, TUNE.dropSpeed * (dropVolley ? 0.8 : 1 + 0.2 * ch));
        break;
      default: // smash
        b.g = G;
        solveShot(b, xt, yt, (TUNE.smashSpeed + ch * TUNE.smashChargeBonus + (star ? TUNE.smashStarBonus : 0)) * lerp(0.8, 1, q) * m.power);
    }
    if (kind === 'smash') b.trailMax = star ? 10 : 7;

    // Feel: freeze frames, shake, sparks, sound.
    const sweet = ch >= 1 && q >= 1 && kind !== 'smash' && kind !== 'lob' && kind !== 'drop';
    const pw = kind === 'smash' ? 1 : ch * q;
    this.hitstop = Math.round(1 + pw * TUNE.hitstopMax) + (kind === 'smash' ? 3 : 0) + (sweet ? 2 : 0);
    if (kind === 'smash') {
      this.shake = star ? 18 : 12;
      this.flash = star ? 3 : 2;
      this.msg(star ? 'MEGA SMASH!' : 'SMASH!', star ? '#f870c8' : '#f8f848');
      if (star) this.hitstop += 3;
      sfx.smash();
    } else if (kind === 'volley' || dropVolley) {
      this.hitstop = Math.min(this.hitstop, 2);
      sfx.volley();
    } else sfx.shot(kind, pw);
    if (sweet && p.side === NEAR) this.msg('NICE!', '#f8d048', 0.7);
    const sx = px(b.x, b.y), sy = py(b.y, b.z);
    const n = 4 + Math.round(pw * 10) + (sweet ? 8 : 0);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rand(20, 50 + pw * 50);
      this.spawn(sx, sy, Math.cos(a) * v, Math.sin(a) * v, rand(0.15, 0.35), sweet && i % 3 === 0 ? '#ffffff' : SHOT_COLORS[kind], 0);
    }

    p.setState('swing');
    p.chargeT = 0;
    p.swingKind = kind === 'smash' ? 'smash' : kind === 'volley' || dropVolley ? 'volley' : dxBody * p.fhSign >= 0 ? 'fore' : 'back';
    if (p.swingKind === 'volley') p.stateT = TUNE.swingTime * 0.45; // short punch: recover sooner
    this.smashMark = this.predictSmash((1 - p.side) as Side);
    this.hitCount++;
    this.rally++;
  }

  toss(p: Player) {
    const b = this.ball;
    p.setState('serveToss');
    p.serveWait = 0;
    b.held = false;
    b.rolling = false;
    b.g = TUNE.gravity;
    b.spinActive = false;
    b.vx = b.vy = 0;
    b.vz = Math.sqrt(2 * b.g * (SERVE_APEX - b.z));
    if (p.side === NEAR) sfx.toss();
  }

  /** Serve (ticket 07): A topspin (kicks), B slice (curves wide, low), A+B flat (fastest). D-pad picks T / body / wide. */
  serveHit(p: Player, c: Ctrl, type: 'top' | 'slice' | 'flat') {
    const b = this.ball;
    const q = clamp(1 - Math.abs(b.z - SERVE_APEX) / 1.4, 0, 1); // timing quality: hit at the top!
    const perfect = q > 0.88;
    const boxSign = -this.serveXSign; // which side of the center line the target box is on
    const aim = c.mx;
    const zone = aim * boxSign > 0.3 ? 'wide' : aim * boxSign < -0.3 ? 'T' : 'body';
    let xt = boxSign * (zone === 'wide' ? SW - 0.45 : zone === 'T' ? 0.45 : SW * 0.5);
    let yt = HALF - SERVICE + (type === 'flat' ? 0.6 : 1.0);
    if (type === 'flat') { xt += rand(-1, 1) * (0.25 + 0.4 * (1 - q)); yt += rand(-0.5, 0.4); }
    if (p.side === FAR) yt = L - yt;
    const G = TUNE.gravity;
    b.kind = type;
    b.g = G * (type === 'top' ? 1.6 : type === 'flat' ? 1.25 : 1.0);
    b.curve = type === 'slice' ? boxSign * 2.4 : 0;
    b.power = perfect ? 1 : q * 0.55;
    b.trailMax = 2 + Math.round(b.power * 6);
    b.spinActive = true;
    b.isServe = true;
    b.inPlay = true;
    b.cord = false;
    b.lastHitter = p.side;
    b.trail = [];
    this.bounces = 0;
    const speed = lerp(TUNE.serveSpeedMin, TUNE.serveSpeedMax, q * q) * (type === 'flat' ? 1.08 : 0.85) * p.mod.power;
    b.spinMul = p.mod.spin;
    b.tricky = p.mod.tricky;
    solveShot(b, xt, yt, speed, type === 'flat' ? 0.1 : 0.25);
    this.serveKmh = Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6 * 1.6); // "game" km/h
    this.serveKmhT = 1.8;
    this.hitCount++;
    this.rally = 1;
    this.stats[p.side].fastestServe = Math.max(this.stats[p.side].fastestServe, this.serveKmh);
    this.phase = 'rally';
    p.setState('swing');
    p.swingKind = 'serve';
    this.hitstop = perfect ? TUNE.hitstopMax : 2;
    sfx.hit(perfect ? 1 : q * 0.5);
    if (perfect && p.side === NEAR) this.msg('PERFECT!', '#f8d048', 0.8);
    if (p.side === NEAR) this.showServeHint = false;
  }

  /** Serve clipped the net but landed in: replay it. */
  let() {
    this.ball.inPlay = false;
    this.msg('LET', '#f8f8f8');
    sfx.call('let');
    this.phase = 'dead';
    this.deadT = 1.0;
    this.next = () => this.startPoint();
  }

  handleEvents() {
    const b = this.ball;
    for (const ev of this.events) {
      if (ev.type === 'net') { sfx.net(); continue; }
      if (ev.type === 'cord') { sfx.cord(); continue; }
      sfx.bounce();
      if (this.opts.court.surface.marks && this.marks.length < 12) this.marks.push({ x: ev.x, y: ev.y });
      for (let i = 0; i < 3; i++) this.spawn(px(ev.x, ev.y), py(ev.y), rand(-15, 15), rand(-10, -2), 0.25, '#a8c8f8', 10);
      if (this.phase !== 'rally' || this.training) continue;
      const side: Side = ev.y > HALF ? NEAR : FAR;
      const hitter = b.lastHitter;
      const other = (1 - hitter) as Side;
      if (this.bounces === 0) {
        if (b.isServe) {
          const inBox = side === other && Math.abs(ev.x) <= SW + 0.05 && ev.x * -this.serveXSign >= -0.05 &&
            Math.abs(ev.y - HALF) <= SERVICE + 0.05;
          if (!inBox) { this.fault(); continue; }
          if (b.cord) { this.let(); continue; }
        } else if (side === hitter) { this.pointTo(other, '', 'error'); continue; }
        else if (Math.abs(ev.x) > this.width + 0.04 || ev.y < -0.04 || ev.y > L + 0.04) { this.pointTo(other, 'OUT!', 'error'); continue; }
        this.bounces = 1;
      } else {
        this.pointTo(hitter, b.isServe ? 'ACE!' : this.teamHuman(hitter) ? 'WINNER!' : '', b.isServe ? 'ace' : 'winner');
      }
    }
    if (this.training) this.training.events(this, this.events);
  }

  /** Where a high ball will come down through smash height on your side: the ★. */
  predictSmash(side: Side) {
    const sim = this.ball.clone();
    const ev: BallEvent[] = [];
    for (let i = 0; i < 300; i++) {
      ev.length = 0;
      sim.step(1 / 60, ev);
      if (ev.some((e) => e.type !== 'net' && e.type !== 'cord')) return null;
      const onSide = side === NEAR ? sim.y > HALF + 1 : sim.y < HALF - 1;
      if (onSide && sim.vz < 0 && sim.z <= 3.0 && sim.z > 2.3) return { x: sim.x, y: sim.y, side };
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
    if (this.serveKmhT > 0) this.serveKmhT -= dt;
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
