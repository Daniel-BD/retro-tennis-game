import {
  TUNE, L, HALF, SW, DW, SERVICE, SERVE_APEX, NEAR, FAR, Side, VIEW, WORLD_W, WORLD_H, clamp, lerp, rand, random,
  JUDGE_CALL_T, KID_PICK_T, BUMP_FLASH,
} from './config';
import { Ball, BallEvent, ShotKind, solveShot, solveApex } from './ball';
import { Player, Shot, PState } from './player';
import { AI, AILevel, LEVELS } from './ai';
import { Score, MatchFormat, FORMATS } from './score';
import { CharDef, ROSTER } from './characters';
import { Court, COURTS } from './courts';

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
  /** Players on court; 3 = one vs two (you alone on the near side). Defaults to 2 or 4. */
  count?: number;
}
export interface SideStats { points: number; winners: number; errors: number; aces: number; doubleFaults: number; fastestServe: number }
const newStats = (): SideStats => ({ points: 0, winners: 0, errors: 0, aces: 0, doubleFaults: 0, fastestServe: 0 });
import { Ctrl, emptyCtrl } from './ctrl';
import { px, py } from './projection';
import { sfx } from './audio';
import { BOUNCE_MARK_T, HIT_MARK_T, type Mark } from './markers';

/** How far the sideways camera leans from the ball toward the human player (0 = ball, 1 = player). */
const CAM_PULL = 0.4;
/** Pixels a human player's feet are kept from the screen edge: half the sprite plus the racket. */
const CAM_MARGIN = 16;

/** One frame of play, for replays. */
export interface Snap {
  time: number; camY: number; camX: number; smashMark: Game['smashMark'];
  hitMark: Mark | null; bounceMark: Mark | null;
  /** The phase matters for drawing: once the match is over, players are drawn in victory/defeat poses. */
  phase: Game['phase']; deadAge: number;
  ball: Partial<Ball>; players: Partial<Player>[]; kids: Game['kids'];
}
/** A popup message; with `at` (a player's feet, in world metres) it is drawn beside that player's head (ticket 39). */
export interface Msg { text: string; t: number; dur: number; color: string; at?: { x: number; y: number } }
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
  /** Left edge of the view in the world image; follows the ball sideways (ticket 33). */
  camX = (WORLD_W - VIEW) / 2;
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

  // ── presentation (ticket 24) ──
  deadAge = 0; // seconds since the point ended
  cheerT = 0; // the crowd jumps while > 0
  outMark: { x: number; y: number; t: number } | null = null;
  /** Where the ball was last struck, and where it last bounced in play (ticket 38). Cosmetic: not synced online. */
  hitMark: Mark | null = null;
  bounceMark: Mark | null = null;
  /** Line judges, seated beside the baselines; `call` > 0 while the arm is up. */
  judges = [{ x: DW + 2.3, y: L - 1.2, call: 0 }, { x: -DW - 2.3, y: 1.2, call: 0 }];
  /** Ball kids crouch by the net posts and behind the baselines and fetch dead balls: `pick` > 0 while stooping, `carry` once they have it. */
  kids = [
    { x: DW + 2.4, y: HALF + 0.8, hx: DW + 2.4, hy: HALF + 0.8, run: false, pick: 0, carry: false },
    { x: -DW - 2.4, y: HALF - 0.8, hx: -DW - 2.4, hy: HALF - 0.8, run: false, pick: 0, carry: false },
    // and in the four corners behind the baselines
    ...[[-1, L + 3.2], [1, L + 3.2], [-1, -3.2], [1, -3.2]].map(([sx, y]) =>
      ({ x: sx * (DW + 1.6), y, hx: sx * (DW + 1.6), hy: y, run: false, pick: 0, carry: false })),
  ];
  /** The last few seconds of play, for instant replays. */
  snaps: Snap[] = [];
  replayReady: 'smash' | 'match' | null = null;
  replaying = false; // a replay is drawing this game: no HUD
  private walkTo: { p: Player; x: number; y: number }[] | null = null;
  /** Bumper Depot court: round bumpers beside the court that knock the ball back. */
  bumpers: { x: number; y: number; flash: number }[] = [];
  get gimmick() { return this.opts.court.gimmick; }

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
    const n = o.count ?? (o.doubles ? 4 : 2);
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
    if (this.gimmick === 'bumpers') {
      for (const sx of [-1, 1]) for (const dy of [-5.5, 5.5]) this.bumpers.push({ x: sx * (DW + 1.4), y: HALF + dy, flash: 0 });
    }
    this.score = new Score(this.opts.format, NEAR);
    this.brains = this.players.map((p) => (this.humanSlot[p.idx] >= 0 ? null : new AI(p.side, this.opts.level ?? LEVELS[1], p.idx)));
    this.startPoint();
  }

  // ───────────────────────────── flow ─────────────────────────────

  /** Where everyone stands for the next serve (pure: nothing changes until startPoint commits it). */
  formation() {
    const srv = this.server, rcv = (1 - srv) as Side;
    // New service game (or tie-break server change): the team's other player serves next time.
    const key = `${this.score.sets}|${this.score.games}|${srv}`;
    let serverIdx = this.serverIdx;
    if (key !== this.gameKey) {
      const team = this.team(srv);
      serverIdx = team[this.nextSlot[srv] % team.length].idx;
    }
    const sx = (srv === NEAR ? 1 : -1) * (this.score.deuceSide ? 1 : -1);
    const sv = this.players[serverIdx];
    // Receiver: in doubles, whoever covers the half the serve goes to.
    const rc = this.team(rcv).find((p) => !this.opts.doubles || p.halfSign === -sx) ?? this.team(rcv)[0];
    const dbl = this.opts.doubles;
    const spots: { p: Player; x: number; y: number; state: PState }[] = [
      { p: sv, x: sx * (dbl ? 1.6 : 0.9), y: srv === NEAR ? L + 0.6 : -0.6, state: 'serveReady' },
      { p: rc, x: -sx * 2.6, y: srv === NEAR ? -0.9 : L + 0.9, state: 'idle' },
    ];
    if (dbl) {
      // Server's partner up at the net, receiver's partner on the service line, each on the other half.
      const sp = this.team(srv).find((p) => p !== sv);
      const rp = this.team(rcv).find((p) => p !== rc);
      if (sp) spots.push({ p: sp, x: -sx * 2.4, y: srv === NEAR ? HALF + 3 : HALF - 3, state: 'idle' });
      if (rp) spots.push({ p: rp, x: sx * 2.4, y: srv === NEAR ? HALF - SERVICE : HALF + SERVICE, state: 'idle' });
    }
    return { key, serverIdx, sx, spots };
  }

  startPoint() {
    const b = this.ball;
    this.phase = 'serve';
    this.smashMark = null;
    this.bounces = 0;
    this.rally = 0;
    this.marks.length = 0;
    this.outMark = null;
    this.hitMark = this.bounceMark = null;
    this.walkTo = null;
    this.snaps.length = 0;
    const f = this.formation();
    if (f.key !== this.gameKey) {
      this.gameKey = f.key;
      this.nextSlot[this.server]++;
    }
    this.serverIdx = f.serverIdx;
    this.serveXSign = f.sx;
    for (const s of f.spots) s.p.reset(s.x, s.y, s.state);
    const sv = this.players[this.serverIdx];
    b.reset();
    // Beach wind: a new breeze every point, up to a firm push either way.
    if (this.gimmick === 'wind') b.wind = Math.round(rand(-2.4, 2.4) * 4) / 4;
    b.held = true;
    b.visible = true;
    this.holdBall(sv);
    for (const ai of this.brains) ai?.onPoint(this);
    this.banner();
  }

  /** MATCH POINT / SET POINT / BREAK POINT before the serve. */
  private banner() {
    for (const s of [NEAR, FAR] as Side[]) {
      const st = this.score.stakes(s);
      const text = st === 'match' ? 'MATCH POINT' : st === 'set' ? 'SET POINT' : st === 'game' && s !== this.server && !this.score.tiebreak ? 'BREAK POINT' : '';
      if (text) { this.msg(text, st === 'match' ? '#f870c8' : '#58b8f8', 1.6); return; }
    }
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
    this.deadAge = 0;
    if (reason === 'winner' && this.ball.kind === 'smash' && this.snaps.length > 30) this.replayReady = 'smash';
    if (reason === 'winner' || reason === 'ace' || this.rally >= 8) this.cheerT = 1.6;
    if (reason === 'winner' || reason === 'ace' || this.rally >= 8) sfx.cheer(Math.min(1, 0.3 + this.rally / 16 + (reason === 'ace' ? 0.3 : 0)));
    else if (this.rally >= 5) sfx.groan();
    this.next = () => this.startPoint();
    this.deadT = 1.5;
    if (r.match !== null) {
      this.msg('GAME SET MATCH', '#f8d048', 2.4);
      if (this.snaps.length > 30) this.replayReady = 'match';
      this.cheerT = 3;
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

  msg(text: string, color = '#f8f8f8', dur = 1.1, at?: { x: number; y: number }) {
    this.msgs.push({ text, t: 0, dur, color, ...(at && { at: { x: at.x, y: at.y } }) });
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

    if (this.phase === 'over') { this.deadT -= dt; this.deadAge += dt; }
    if (this.phase === 'dead') {
      this.deadT -= dt;
      this.deadAge += dt;
      // Don't snap players across the court: give the walk back a moment to finish.
      const far = this.walkTo?.some((w) => Math.hypot(w.p.x - w.x, w.p.y - w.y) > 0.4) && this.deadT > -2.5;
      if (this.deadT <= 0 && this.next && !far) {
        const n = this.next;
        this.next = null;
        n();
      }
    }

    const ctrls = this.players.map((p) =>
      this.brains[p.idx]?.think(this, dt) ?? (this.humanSlot[p.idx] === 0 ? human : human2 ?? emptyCtrl()));
    this.presentation(dt, ctrls);
    for (const p of this.players) this.updatePlayer(p, ctrls[p.idx], dt);
    if (this.opts.doubles) this.separate();

    const b = this.ball;
    this.events.length = 0;
    const x0 = b.x, y0 = b.y, z0 = b.z;
    b.step(dt, this.events);
    this.bump(dt);
    if (b.held) this.holdBall(this.players[this.serverIdx]);
    this.handleEvents();
    for (const p of this.players) this.checkHit(p, ctrls[p.idx]);
    this.checkBody(x0, y0, z0);

    // Safety net: ball wandered off the world
    if (this.phase === 'rally' && (b.y < -12 || b.y > L + 12 || Math.abs(b.x) > 14)) {
      if (this.bounces === 0) this.pointTo((1 - b.lastHitter) as Side, 'OUT!', 'error');
      else this.pointTo(b.lastHitter, '', b.isServe ? 'ace' : 'winner');
    }

    this.updateCamera(dt);
    this.record();
  }

  /** Between points: walk back into position, ball kids fetch the ball, judges lower their arms. */
  private presentation(dt: number, ctrls: Ctrl[]) {
    if (this.cheerT > 0) this.cheerT -= dt;
    if (this.outMark) this.outMark.t -= dt;
    if (this.hitMark && (this.hitMark.t -= dt) <= 0) this.hitMark = null;
    if (this.bounceMark && (this.bounceMark.t -= dt) <= 0) this.bounceMark = null;
    for (const j of this.judges) if (j.call > 0) j.call -= dt;
    // Ball kids finish their errand whatever the phase: one with the ball runs home holding it up; one still
    // on the way out when the next point starts turns back empty-handed. The fetch itself is below.
    const b = this.ball;
    for (const k of this.kids) {
      if (k.pick > 0) { k.pick = Math.max(0, k.pick - dt); continue; }
      const fetching = k.run && !k.carry && this.phase === 'dead' && b.visible;
      if (k.run && !fetching && this.stepTo(k, k.hx, k.hy, 4, dt)) { k.run = false; k.carry = false; }
    }
    if (this.phase !== 'dead' || !this.next) return;
    if (this.deadAge > 0.7) {
      if (!this.walkTo) {
        this.walkTo = this.formation().spots.map((s) => ({ p: s.p, x: s.x, y: s.y }));
        for (const w of this.walkTo) if (w.p.state === 'serveReady' || w.p.state === 'serveToss') w.p.setState('idle');
      }
      for (const w of this.walkTo) {
        const c = emptyCtrl();
        const dx = w.x - w.p.x, dy = w.y - w.p.y, d = Math.hypot(dx, dy);
        if (d > 0.15) { c.mx = (dx / d) * Math.min(1, d) * 0.85; c.my = (dy / d) * Math.min(1, d) * 0.85; }
        ctrls[w.p.idx] = c;
      }
    }
    // The nearest free ball kid runs to a ball lying on the ground, stoops to pick it up and goes back with it.
    const free = this.kids.filter((k) => !k.carry);
    if (this.deadAge > 0.5 && b.visible && b.z < 0.4 && free.length) {
      const k = free.reduce((a, c) => (Math.hypot(c.x - b.x, c.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? c : a));
      k.run = true;
      const tx = clamp(b.x, -DW - 3.2, DW + 3.2), ty = clamp(b.y, -4, L + 4);
      if (this.stepTo(k, tx, ty, 5.5, dt)) { b.visible = false; k.pick = KID_PICK_T; k.carry = true; }
    }
  }

  private stepTo(o: { x: number; y: number }, tx: number, ty: number, speed: number, dt: number) {
    const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy);
    if (d < 0.25) return true;
    const s = Math.min(d, speed * dt);
    o.x += (dx / d) * s;
    o.y += (dy / d) * s;
    return false;
  }

  /** Keep the last ~4 seconds of play for an instant replay. */
  private record() {
    if (!(this.phase === 'rally' || (this.phase !== 'serve' && this.deadAge < 0.6))) return;
    this.snaps.push(this.snapshot());
    if (this.snaps.length > 240) this.snaps.shift();
  }

  snapshot(): Snap {
    return {
      time: this.time, camY: this.camY, camX: this.camX, smashMark: this.smashMark,
      hitMark: this.hitMark && { ...this.hitMark }, bounceMark: this.bounceMark && { ...this.bounceMark }, phase: this.phase, deadAge: this.deadAge,
      ball: { ...this.ball, trail: this.ball.trail.slice() },
      players: this.players.map((p) => ({ ...p })),
      kids: this.kids.map((k) => ({ ...k })),
    };
  }

  applySnap(s: Snap) {
    this.time = s.time;
    this.camY = s.camY;
    this.camX = s.camX;
    this.smashMark = s.smashMark;
    this.hitMark = s.hitMark && { ...s.hitMark };
    this.bounceMark = s.bounceMark && { ...s.bounceMark };
    this.phase = s.phase;
    this.deadAge = s.deadAge;
    Object.assign(this.ball, s.ball);
    this.players.forEach((p, i) => Object.assign(p, s.players[i]));
    this.kids.forEach((k, i) => Object.assign(k, s.kids[i]));
  }

  /** Bumpers: a ball in the air that touches one bounces off it, faster. */
  private bump(dt: number) {
    const b = this.ball;
    for (const u of this.bumpers) {
      if (u.flash > 0) u.flash -= dt;
      if (!b.visible || b.held || b.z > 1.1) continue;
      const dx = b.x - u.x, dy = b.y - u.y, d = Math.hypot(dx, dy);
      if (d > 0.7 || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, dot = b.vx * nx + b.vy * ny;
      if (dot >= 0) continue;
      b.vx = (b.vx - 2 * dot * nx) * 1.15;
      b.vy = (b.vy - 2 * dot * ny) * 1.15;
      b.x = u.x + nx * 0.72;
      b.y = u.y + ny * 0.72;
      b.vz = Math.max(b.vz, 2);
      b.rolling = false;
      u.flash = BUMP_FLASH;
      this.shake = 4;
      sfx.combo();
    }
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
        if (this.tryDive(p, c)) return;
        mul = p.state === 'ready' ? TUNE.readyMoveMul : TUNE.chargeMoveMul;
        this.shotInput(p, c, dt);
        break;
      case 'dive': {
        // Flat out sideways, fastest at take-off but still flying when it lands (the glide carries that speed
        // on); the shadow stays on the ground under the body.
        const e = (t: number) => { const u = clamp(t / TUNE.diveTime, 0, 1); return 1.4 * u - 0.4 * u * u; };
        p.x = clamp(p.x + p.diveDir * TUNE.diveReach * (e(p.stateT) - e(p.stateT - dt)), minX, maxX);
        p.vx = p.vy = 0;
        if (p.stateT >= TUNE.diveTime) {
          p.setState('down');
          sfx.thud();
          for (let i = 0; i < 8; i++) {
            this.spawn(px(p.x, p.y) + rand(-8, 8), py(p.y), rand(-18, 18), rand(-16, -4), rand(0.25, 0.45), '#c8d8f0', 25);
          }
        }
        return;
      }
      case 'hit': {
        // Knocked back along the ball's path, fastest at first, then dazed on the spot (ticket 41).
        const e = (t: number) => 1 - (1 - clamp(t / TUNE.bonkTime, 0, 1)) ** 2;
        const k = e(p.stateT) - e(p.stateT - dt);
        p.x = clamp(p.x + p.kbx * k, minX, maxX);
        p.y = clamp(p.y + p.kby * k, minY, maxY);
        p.vx = p.vy = 0;
        p.bufA = p.bufB = 0;
        if (p.stateT >= TUNE.dazeTime) p.setState('idle');
        return;
      }
      case 'down': {
        // On the court, then getting up: no running, no shots. The landing glides on along the court first,
        // slowing to a stop, with dust flying up off the chest (ticket 45).
        p.vx = p.vy = 0;
        p.bufA = p.bufB = 0;
        if (p.stateT - dt < TUNE.diveSlideTime) {
          const e = (t: number) => 1 - (1 - clamp(t / TUNE.diveSlideTime, 0, 1)) ** 2;
          p.x = clamp(p.x + p.diveDir * TUNE.diveSlide * (e(p.stateT) - e(p.stateT - dt)), minX, maxX);
          if (this.frame % 2 === 0) {
            this.spawn(px(p.x, p.y) - p.diveDir * rand(0, 6), py(p.y), -p.diveDir * rand(4, 16), rand(-12, -3), 0.3, '#c8d8f0', 20);
          }
        }
        if (p.stateT >= TUNE.downTime + TUNE.getupTime) p.setState('idle');
        return;
      }
      case 'swing':
        if (p.jumping) {
          // Smash or serve jump: no steering in the air; the landing squats and glides on a little.
          p.bufA = p.bufB = 0;
          const ev = p.stepJump(dt, { x: 0, y: p.front }, minX, maxX, minY, maxY);
          if (ev === 'landed') {
            sfx.land();
            const fx = px(p.x, p.y), fy = py(p.y);
            for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
              this.spawn(fx + s * rand(3, 7), fy, s * rand(10, 24), rand(-10, -3), rand(0.2, 0.35), '#c8d8f0', 25);
            }
          }
          if (ev === 'done') p.setState('idle');
          else if (p.sliding && this.frame % 3 === 0) this.spawn(px(p.x, p.y) + rand(-3, 3), py(p.y), rand(-8, 8), rand(-12, -4), 0.3, '#c8d8f0', 20);
          return;
        }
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
    else if (p.shot === 'slice' && a) { if (p.canDrop) combo('drop'); }
    else if (p.state === 'ready' && (a || b) && (p.shot === 'flat' || (p.shot === 'top') === a)) this.startCharge(p);
    if (p.side === NEAR && p.state === 'charging' && before < 1 && p.charge() >= 1) sfx.charged();
  }

  /** Player is close enough to the net that a no-bounce hit is a volley. */
  atNet(p: Player) {
    return this.bounces === 0 && Math.abs(p.y - HALF) < TUNE.volleyZone;
  }

  checkHit(p: Player, c: Ctrl) {
    const b = this.ball;
    const diving = p.state === 'dive' && !p.diveHit;
    if (!this.incoming(p) || !(p.preparing || diving)) return;
    if (b.isServe && this.bounces === 0) return; // serve must bounce first
    const onSide = p.side === NEAR ? b.y > HALF : b.y < HALF;
    if (!onSide) return;
    const rel = (b.y - p.y) * p.front; // + = ball in front of the player
    const dx = b.x - p.x;
    const high = b.z > 2.3;
    const reach = TUNE.reach * (this.atNet(p) ? TUNE.volleyReachMul : 1);
    if (Math.abs(dx) <= reach && rel >= -0.55 && rel <= (high ? 1.1 : 0.8)) {
      // Mid-dive, any ball in reach is scooped back as a floater.
      if (diving) return b.z > 0.02 && b.z < 3.9 ? this.hit(p, 'lob', c) : undefined;
      // Only A+B smashes; a plain A or B on a high ball is played as a (weaker) high shot.
      if (high && b.z < 3.9) return this.hit(p, p.shot === 'flat' ? 'smash' : p.shot, c);
      if (!high && b.z > 0.02) return this.hit(p, p.shot, c);
    }
    if (rel < -0.6 && !diving) {
      // Ball got past: swing at air.
      p.setState('swing');
      p.swingKind = dx * p.fhSign >= 0 ? 'fore' : 'back';
      p.chargeT = 0;
      if (p.side === NEAR) sfx.whiff();
    }
  }

  /**
   * The ball hits a player's body (ticket 41): anyone on the receiving team who didn't play it, before or after
   * the bounce, serves included. Runs after `checkHit`, so a readied player with the ball in reach returns it
   * instead. The ball's path this frame is sampled so a fast shot can't skip through the body.
   */
  checkBody(x0: number, y0: number, z0: number) {
    const b = this.ball;
    if (this.phase !== 'rally' || !b.inPlay || b.held) return;
    const N = 4;
    for (let i = 1; i <= N; i++) {
      const u = i / N;
      const x = lerp(x0, b.x, u), y = lerp(y0, b.y, u), z = lerp(z0, b.z, u);
      if (z < 0 || z > TUNE.bodyH) continue;
      for (const p of this.players) {
        if (p.side === b.lastHitter || p.grounded || p.state === 'hit') continue;
        if (Math.abs(x - p.x) <= TUNE.bodyHalfW && Math.abs(y - p.y) <= TUNE.bodyHalfD) return this.bonk(p, x, y, z);
      }
    }
  }

  /** Hit by the ball: knocked back and dazed, the ball dies at their feet, and the hitter wins the point. */
  bonk(p: Player, x: number, y: number, z: number) {
    const b = this.ball;
    const sp = Math.hypot(b.vx, b.vy);
    const dx = sp > 0.01 ? b.vx / sp : 0, dy = sp > 0.01 ? b.vy / sp : -p.front;
    const push = lerp(TUNE.bonkPushMin, TUNE.bonkPushMax, clamp((sp - 8) / 22, 0, 1));
    // The ball comes off the body with almost nothing left: it drops in front of them and dribbles back a little.
    Object.assign(b, {
      x, y, z, vx: -dx * 0.9, vy: -dy * 0.9, vz: Math.min(0, b.vz) * 0.2 + 0.4,
      g: TUNE.gravity, curve: 0, spinActive: false, rolling: false, dead: true,
    });
    this.pointTo(b.lastHitter, '', 'winner');
    p.setState('hit');
    p.kbx = dx * push;
    p.kby = dy * push;
    p.vx = p.vy = 0;
    p.chargeT = 0;
    p.lunge = false;
    this.hitstop = 6;
    this.shake = 8;
    sfx.bonk();
    const sx = px(x, y), sy = py(y, z);
    for (let i = 0; i < 5; i++) this.spawn(sx, sy, rand(-30, 30), rand(-30, -8), rand(0.2, 0.35), '#f8f8f8', 60);
  }

  /**
   * How clean the contact is from the ball's sideways distance to the body (ticket 05):
   * 1 in the sweet spot, less when cramped or stretched. Nothing past normal reach is hit standing: that
   * takes a dive (ticket 40).
   */
  contactQuality(d: number, reach: number, control = 1) {
    const lo = TUNE.sweetMin - (control - 1), hi = TUNE.sweetMax + (control - 1) * 1.5;
    if (d < lo) return lerp(0.55, 1, d / lo);
    if (d <= hi) return 1;
    return lerp(1, 0.4, Math.min(1, (d - hi) / Math.max(0.01, reach - hi)));
  }

  hit(p: Player, kind: ShotKind, c: Ctrl) {
    const b = this.ball;
    const ch = p.charge();
    const highBall = b.z > 2.3;
    const inKind = b.kind, inPow = b.power, inZ = b.z; // incoming spin (ticket 06)
    const net = this.atNet(p);
    const dxBody = b.x - p.x;
    const m = p.mod;
    // A dive only scoops the ball back: a weak, floaty lob aimed loosely at the middle (ticket 40).
    const diving = p.state === 'dive';
    const q = diving ? 0.2 : this.contactQuality(Math.abs(dxBody), TUNE.reach * (net ? TUNE.volleyReachMul : 1), m.control);
    p.lunge = !diving && q < 0.6 && Math.abs(dxBody) > TUNE.sweetMax;
    if (diving) kind = 'lob';
    if ((kind === 'top' || kind === 'slice' || kind === 'flat') && net) kind = 'volley';
    const dropVolley = kind === 'drop' && net;
    const star = kind === 'smash' && this.smashMark?.side === p.side &&
      Math.hypot(p.x - this.smashMark.x, p.y - this.smashMark.y) <= TUNE.starRadius;
    const aimX = diving ? 0 : c.mx;
    const push = diving ? 0 : p.side === NEAR ? -c.my : c.my; // +1 = deeper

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
    if (sweet && p.side === NEAR) this.msg('NICE!', '#f8d048', 0.7, p);
    this.hitMark = { x: b.x, y: b.y, z: b.z, t: HIT_MARK_T };
    const sx = px(b.x, b.y), sy = py(b.y, b.z);
    const n = 4 + Math.round(pw * 10) + (sweet ? 8 : 0);
    for (let i = 0; i < n; i++) {
      const a = random() * Math.PI * 2, v = rand(20, 50 + pw * 50);
      this.spawn(sx, sy, Math.cos(a) * v, Math.sin(a) * v, rand(0.15, 0.35), sweet && i % 3 === 0 ? '#ffffff' : SHOT_COLORS[kind], 0);
    }

    this.smashMark = this.predictSmash((1 - p.side) as Side);
    this.hitCount++;
    this.rally++;
    p.chargeT = 0;
    if (diving) { p.diveHit = true; return; } // the dive carries on to the ground
    p.setState('swing');
    p.swingKind = kind === 'smash' ? 'smash' : kind === 'volley' || dropVolley ? 'volley' : dxBody * p.fhSign >= 0 ? 'fore' : 'back';
    if (p.swingKind === 'volley') p.stateT = TUNE.swingTime * 0.45; // short punch: recover sooner
    if (p.swingKind === 'smash') p.jump(TUNE.smashAirTime);
  }

  /**
   * Dive (ticket 40): a player with a shot readied or charging throws themselves sideways at a ball that
   * will pass out of reach within `diveLead` seconds, but no further than `diveReach` past it. Only while
   * pushing toward the ball's side, so letting a ball go never dives. CPU and touch players follow the same
   * rule: it reads only the controller.
   */
  tryDive(p: Player, c: Ctrl) {
    const b = this.ball;
    if (!p.preparing || !this.incoming(p) || (b.isServe && this.bounces === 0)) return false;
    const rel = (b.y - p.y) * p.front, closing = -b.vy * p.front;
    if (rel < 0 || closing < 0.5) return false;
    const t = rel / closing;
    if (t > TUNE.diveLead) return false;
    if (b.z + b.vz * t - 0.5 * b.g * t * t > 2.3) return false; // a high ball is a smash, not a dive
    const gap = b.x + b.vx * t - (p.x + p.vx * t);
    const reach = TUNE.reach * (this.atNet(p) ? TUNE.volleyReachMul : 1);
    if (Math.abs(gap) <= reach || Math.abs(gap) > reach + TUNE.diveReach) return false;
    if (c.mx * Math.sign(gap) < 0.5) return false;
    p.setState('dive');
    p.diveDir = Math.sign(gap);
    p.diveHit = false;
    p.vx = p.vy = 0;
    p.sliding = false;
    sfx.dive();
    return true;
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
    this.hitMark = { x: b.x, y: b.y, z: b.z, t: HIT_MARK_T };
    this.hitCount++;
    this.rally = 1;
    this.stats[p.side].fastestServe = Math.max(this.stats[p.side].fastestServe, this.serveKmh);
    this.phase = 'rally';
    p.setState('swing');
    p.swingKind = 'serve';
    p.vx = p.vy = 0;
    p.jump(TUNE.serveAirTime); // up on the toes to hit, landing a step into the court
    this.hitstop = perfect ? TUNE.hitstopMax : 2;
    sfx.hit(perfect ? 1 : q * 0.5);
    if (perfect && p.side === NEAR) this.msg('PERFECT!', '#f8d048', 0.8, p);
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
      if (this.gimmick === 'ice') for (let i = 0; i < 4; i++) this.spawn(px(ev.x, ev.y), py(ev.y), rand(-25, 25), rand(-20, -6), 0.35, '#ffffff', 30);
      if (this.opts.court.surface.marks && this.marks.length < 12) this.marks.push({ x: ev.x, y: ev.y });
      for (let i = 0; i < 3; i++) this.spawn(px(ev.x, ev.y), py(ev.y), rand(-15, 15), rand(-10, -2), 0.25, '#a8c8f8', 10);
      if (this.phase !== 'rally') continue;
      this.bounceMark = { x: ev.x, y: ev.y, z: 0, t: BOUNCE_MARK_T };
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
        else if (Math.abs(ev.x) > this.width + 0.04 || ev.y < -0.04 || ev.y > L + 0.04) {
          this.outMark = { x: ev.x, y: ev.y, t: 2.4 };
          this.bounceMark = null; // an out keeps its own ring
          const j = this.judges.reduce((a, c) => (Math.hypot(c.x - ev.x, c.y - ev.y) < Math.hypot(a.x - ev.x, a.y - ev.y) ? c : a));
          j.call = JUDGE_CALL_T;
          this.pointTo(other, 'OUT!', 'error');
          continue;
        }
        this.bounces = 1;
      } else {
        this.pointTo(hitter, b.isServe ? 'ACE!' : this.teamHuman(hitter) ? 'WINNER!' : '', b.isServe ? 'ace' : 'winner');
      }
    }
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

    // Sideways: lead with the ball, pulled toward the human players, and never let a human leave the screen.
    // Computed from shared game state only, so both online peers frame play the same way.
    const humans = this.players.filter((p) => this.brains[p.idx] === null);
    const focus = humans.length ? humans : [this.near];
    const hx = focus.reduce((a, p) => a + px(p.x, p.y), 0) / focus.length;
    const bx = b.visible ? px(b.x, b.y) : hx;
    let tx = bx + (hx - bx) * CAM_PULL - VIEW / 2;
    tx = clamp(tx, 0, WORLD_W - VIEW);
    this.camX += (tx - this.camX) * Math.min(1, dt * TUNE.camFollowX);
    // Hard limits after easing: far-side humans first, so the near human wins when both can't fit.
    for (const p of [...focus].sort((a, c) => a.y - c.y)) {
      const x = px(p.x, p.y);
      this.camX = clamp(this.camX, x + CAM_MARGIN - VIEW, x - CAM_MARGIN);
    }
    this.camX = clamp(this.camX, 0, WORLD_W - VIEW);
  }
}
