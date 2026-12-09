// Computer opponent. It plays through a virtual controller (the same Ctrl a human produces),
// so it obeys the same movement, timing and shot rules.
import { TUNE, HALF, L, SERVE_APEX, NEAR, Side, clamp, rand, random } from './config';
import { Ctrl, emptyCtrl } from './ctrl';
import type { Game } from './game';
import type { Player } from './player';
import type { BallEvent } from './ball';

export interface AILevel {
  name: string;
  reaction: number; // seconds before reacting to a new shot
  speedMul: number; // fraction of full running speed
  readErr: number; // meters of misjudged contact point (shrinks as the ball approaches)
  chargeUse: number; // chance to charge a normal shot
  late: number; // chance to press too late (rushed, sloppy shot)
  aggression: number; // chance to attack short balls / go for the lines
  netRush: number; // chance to follow an attacking shot to the net
  smash: number; // chance to use A+B on a high ball
  flatUse: number; // chance to pick a flat shot in a rally
  serveErr: number; // meters of toss-timing error
  dive: number; // share of out-of-reach balls it dives for (ticket 40); the rest it lets go
  dodge: number; // share of balls flying at its body (that it isn't playing) it steps out of the way of (ticket 41)
}

export const LEVELS: AILevel[] = [
  { name: 'ROOKIE', reaction: 0.34, speedMul: 0.74, readErr: 0.95, chargeUse: 0.15, late: 0.3, aggression: 0.15, netRush: 0.03, smash: 0.4, flatUse: 0.03, serveErr: 0.9, dive: 0, dodge: 0.35 },
  { name: 'AMATEUR', reaction: 0.24, speedMul: 0.84, readErr: 0.6, chargeUse: 0.4, late: 0.15, aggression: 0.35, netRush: 0.12, smash: 0.75, flatUse: 0.1, serveErr: 0.55, dive: 0.4, dodge: 0.6 },
  { name: 'PRO', reaction: 0.15, speedMul: 0.93, readErr: 0.32, chargeUse: 0.65, late: 0.06, aggression: 0.55, netRush: 0.25, smash: 0.95, flatUse: 0.18, serveErr: 0.3, dive: 0.8, dodge: 0.85 },
  { name: 'ACE', reaction: 0.08, speedMul: 1.0, readErr: 0.14, chargeUse: 0.85, late: 0.02, aggression: 0.75, netRush: 0.35, smash: 1, flatUse: 0.25, serveErr: 0.14, dive: 1, dodge: 1 },
];

type PlanKind = 'ground' | 'volley' | 'smash';
export interface Plan { x: number; y: number; z: number; t: number; kind: PlanKind; slack: number }
type Choice = 'top' | 'slice' | 'flat' | 'smash' | 'lob' | 'drop';
interface Press { at: number; a: boolean; b: boolean; needPos: boolean }

const gauss = () => (random() + random() + random() - 1.5) / 0.5;

export class AI {
  plan: Plan | null = null;
  choice: Choice | null = null;
  target = { x: 0, y: 0 };
  netMode = false;
  private seenHit = -1;
  private react = 0;
  private err = 0;
  private hand = 1;
  private replan = 0;
  private queue: Press[] = [];
  private aimX = 0;
  private push = 0;
  private serveT = 0;
  private serveType: 'top' | 'slice' | 'flat' = 'top';
  private hitZ = SERVE_APEX;
  private tossed = false;

  private called = -1;

  constructor(public side: Side, public level: AILevel, public idx: number = side) {}

  /** A new point is about to be served. */
  onPoint(g: Game) {
    // Doubles: the server's partner starts at the net and stays there.
    const sv = g.players[g.serverIdx];
    this.netMode = g.opts.doubles && sv.side === this.side && sv.idx !== this.idx;
    this.plan = null;
    this.choice = null;
    this.queue = [];
  }

  think(g: Game, dt: number): Ctrl {
    const c = emptyCtrl();
    const p = g.players[this.idx];
    if (g.phase === 'serve') {
      this.plan = null;
      return this.serve(g, p, dt, c);
    }
    if (g.phase !== 'rally') return c;
    this.tossed = false;
    let mine = g.incoming(p);
    if (mine && g.opts.doubles) {
      mine = g.shotOwner(this.side) === p;
      // Next to a human partner, call the ball once so they know to leave it.
      if (mine && this.called !== g.hitCount && g.teamHuman(this.side) && g.ball.lastHitter !== this.side) {
        this.called = g.hitCount;
        if (random() < 0.25) g.msg('MINE!', '#f8d048', 0.5);
      }
    }
    if (!mine) {
      this.plan = null;
      this.choice = null;
      this.recover(g, p, c);
      this.dodge(g, p, c);
      return c;
    }
    if (this.seenHit !== g.hitCount) this.newShot(g);
    if (this.react > 0) {
      this.react -= dt;
      this.recover(g, p, c);
      return c;
    }

    this.replan -= dt;
    if (!this.plan || this.replan <= 0) {
      this.plan = this.predict(g, p);
      this.replan = 0.1;
      if (!this.plan) { this.dodge(g, p, c); return c; }
      if (!this.choice) {
        // A new ball that has to be played from deep cancels any net rush.
        if (this.plan.kind === 'ground' && Math.abs(this.plan.y - HALF) > 7) this.netMode = false;
        this.decide(g, p);
      }
    } else this.plan.t -= dt;
    const plan = this.plan;

    // Where the body should be: beside the ball at the sweet spot, a little behind it.
    const off = plan.kind === 'smash' ? 0.5 : (TUNE.sweetMin + TUNE.sweetMax) / 2;
    const readErr = this.err * clamp(plan.t, 0, 1);
    this.target.x = plan.x - this.hand * off + readErr;
    this.target.y = plan.y - p.front * 0.2;
    const dist = Math.hypot(this.target.x - p.x, this.target.y - p.y);

    for (const q of this.queue) {
      if (plan.t > q.at) continue;
      if (q.needPos && dist > 0.6 && plan.t > 0.25) continue; // don't slow down to charge until in place
      c.aPressed ||= q.a;
      c.bPressed ||= q.b;
      q.at = -99;
    }
    this.queue = this.queue.filter((q) => q.at > -99 && plan.t > 0.2 - (q.needPos ? 0 : 1));

    if (plan.t < 0.12) {
      // About to hit: the d-pad is now aiming, like a human would.
      c.mx = this.aimX;
      c.my = p.side === NEAR ? -this.push : this.push;
    } else steer(c, p, this.target.x, this.target.y, this.level.speedMul);
    // Dives come from the same rule as for a human (pushing toward a ball out of reach, Game.tryDive).
    // A level that doesn't dive for this ball stops pushing once it's too late to run there, and lets it go.
    // Picked without the random generator, so online lockstep and seeded games stay as they were.
    const diveOk = ((g.hitCount * 0.618034) % 1) < this.level.dive;
    if (!diveOk && plan.t < TUNE.diveLead + 0.05 && Math.abs(plan.x - p.x) > TUNE.reach) c.mx = 0;
    return c;
  }

  /**
   * A ball it isn't going to play is flying at its body: step sideways out of the way (ticket 41).
   * Lower levels often don't notice. Picked without the random generator, like the dive, and the look-ahead
   * ignores Tricky bounces so it doesn't draw from it either.
   */
  private dodge(g: Game, p: Player, c: Ctrl) {
    if (!g.incoming(p) || p.preparing) return;
    if (((g.hitCount * 0.754877 + this.idx * 0.31) % 1) >= this.level.dodge) return;
    const sim = g.ball.clone();
    sim.tricky = false;
    const mx = TUNE.bodyHalfW + 0.25, my = TUNE.bodyHalfD + 0.2;
    for (let i = 1; i <= 36; i++) {
      sim.step(1 / 60);
      if (sim.z > TUNE.bodyH + 0.1) continue;
      if (Math.abs(sim.x - p.x) < mx && Math.abs(sim.y - p.y) < my) {
        const away = Math.abs(sim.x - p.x) > 0.05 ? Math.sign(p.x - sim.x) : Math.sign(p.x) || 1;
        c.mx = away;
        c.my = 0;
        return;
      }
    }
  }

  private newShot(g: Game) {
    this.seenHit = g.hitCount;
    this.react = this.level.reaction * rand(0.7, 1.3);
    this.err = gauss() * this.level.readErr;
    this.plan = null;
    this.choice = null;
    this.queue = [];
  }

  /** Simulate the ball forward and pick where to meet it. */
  predict(g: Game, p: Player): Plan | null {
    const sim = g.ball.clone();
    let bounces = g.bounces;
    const speed = TUNE.runSpeed * this.level.speedMul;
    const mine = (y: number) => (this.side === NEAR ? y > HALF + 0.4 : y < HALF - 0.4);
    const forward = Math.abs(p.y - HALF) < TUNE.volleyZone + 1.5;
    const ev: BallEvent[] = [];
    let firstGround: Plan | null = null;
    let best: Plan | null = null;
    for (let i = 1; i <= 240; i++) {
      ev.length = 0;
      sim.step(1 / 60, ev);
      for (const e of ev) if (e.type === 'bounce') bounces++;
      if (bounces >= 2) break;
      if (!mine(sim.y)) continue;
      const high = sim.z > 2.4 && sim.z < 3.5 && sim.vz < 0;
      let kind: PlanKind | null = null;
      if (bounces === 0) {
        if (sim.isServe) continue;
        if (high) kind = 'smash';
        else if (Math.abs(sim.y - HALF) < TUNE.volleyZone + 1.5 && sim.z > 0.3 && sim.z < 2.4) kind = 'volley';
      } else if (high) kind = 'smash';
      else if (sim.z > 0.35 && sim.z < 1.7) kind = 'ground';
      if (!kind) continue;
      const t = i / 60;
      const hand = Math.abs(sim.x - p.x) > 0.8 ? Math.sign(sim.x - p.x) : p.fhSign;
      const off = kind === 'smash' ? 0.5 : 0.8;
      const dist = Math.hypot(sim.x - hand * off - p.x, sim.y - p.front * 0.2 - p.y);
      const slack = t - (dist / speed + 0.1);
      const plan: Plan = { x: sim.x, y: sim.y, z: sim.z, t, kind, slack };
      if (!best || slack > best.slack) best = plan;
      if (slack < 0) continue;
      if (kind === 'smash' && this.level.smash > 0) return this.lock(plan, p);
      if (kind === 'volley' && (forward || this.netMode)) return this.lock(plan, p);
      if (kind === 'ground') {
        if (sim.vz < 0 && sim.z < 1.3) return this.lock(plan, p);
        firstGround ??= plan;
      }
    }
    const pick = firstGround ?? best;
    return pick ? this.lock(pick, p) : null;
  }

  /** Choose forehand/backhand once per shot so the target doesn't flip back and forth. */
  private lock(plan: Plan, p: Player) {
    if (!this.plan) this.hand = Math.abs(plan.x - p.x) > 0.8 ? Math.sign(plan.x - p.x) : p.fhSign;
    return plan;
  }

  /** Shot selection by situation, then schedule the button presses. */
  private decide(g: Game, p: Player) {
    const plan = this.plan!;
    const L_ = this.level;
    const opps = g.team((1 - this.side) as Side);
    const opp = opps.length > 1 ? { x: (opps[0].x + opps[1].x) / 2, y: 0 } : opps[0];
    const oppAtNet = opps.some((o) => Math.abs(o.y - HALF) < 5.5);
    const oppDeep = opps.every((o) => Math.abs(o.y - HALF) > HALF - 0.8);
    const short = Math.abs(plan.y - HALF) < 9.5; // contact well inside the baseline: attackable
    const stretched = plan.slack < 0.05;
    const away = Math.abs(opp.x) > 0.6 ? -Math.sign(opp.x) : random() < 0.5 ? -1 : 1;
    const r = random();
    let choice: Choice;
    let charge = false;
    this.aimX = [-1, 0, 1][Math.floor(random() * 3)];
    this.push = [-1, 0, 0, 1][Math.floor(random() * 4)];

    if (plan.kind === 'smash') {
      choice = random() < L_.smash ? 'smash' : 'top';
      this.aimX = away;
      this.push = random() < 0.5 ? 1 : 0;
    } else if (plan.kind === 'volley') {
      choice = oppDeep && r < 0.2 + L_.aggression * 0.2 ? 'drop' : r < 0.6 ? 'top' : 'slice';
      this.aimX = away;
    } else if (stretched) {
      choice = oppAtNet && r < 0.5 ? 'lob' : 'slice'; // defensive
      this.push = 1;
    } else if (oppAtNet) {
      if (r < 0.3) { choice = 'lob'; this.push = 1; }
      else { choice = random() < L_.flatUse * 2 ? 'flat' : 'top'; this.aimX = away; charge = random() < L_.chargeUse; }
    } else if (short && oppDeep && r < L_.aggression * 0.3) {
      choice = 'drop';
      this.aimX = away;
    } else if (short && r < L_.aggression) {
      choice = random() < L_.flatUse * 2.5 ? 'flat' : 'top';
      charge = random() < L_.chargeUse + 0.2;
      this.aimX = away;
      this.push = random() < 0.6 ? 1 : 0;
      if (random() < L_.netRush * 2) this.netMode = true;
    } else {
      choice = r < L_.flatUse ? 'flat' : r < 0.6 ? 'top' : 'slice';
      charge = random() < L_.chargeUse;
      if (random() < L_.aggression * 0.6) this.aimX = away;
      if (short && random() < L_.netRush * 1.5) this.netMode = true;
    }
    this.choice = choice;

    let lead = rand(0.45, 0.8);
    if (random() < L_.late) lead = rand(0.03, 0.14);
    lead = Math.min(lead, Math.max(0.03, plan.t - 0.02));
    const q = (at: number, a: boolean, b: boolean, needPos = false) => this.queue.push({ at, a, b, needPos });
    switch (choice) {
      case 'top': q(lead, true, false); if (charge) q(Math.min(lead - 0.06, 0.62), true, false, true); break;
      case 'slice': q(lead, false, true); if (charge) q(Math.min(lead - 0.06, 0.62), false, true, true); break;
      case 'flat': q(lead, true, true); if (charge) q(Math.min(lead - 0.08, 0.62), true, false, true); break;
      case 'smash': q(lead, true, true); break;
      case 'lob': q(lead, true, false); q(lead - 0.12, false, true); break;
      case 'drop': q(lead, false, true); q(lead - 0.12, true, false); break;
    }
  }

  /** Between shots: get back to a sensible spot. */
  private recover(g: Game, p: Player, c: Ctrl) {
    const b = g.ball;
    const baseY = this.side === NEAR ? L + 0.8 : -0.8;
    const ty = this.netMode ? HALF - p.front * 3.2 : baseY;
    // Doubles: hold your half of the court, shading toward the ball.
    const tx = g.opts.doubles ? p.halfSign * 2.4 + clamp(b.x * 0.2, -1, 1) : clamp(b.x * 0.35, -2.2, 2.2);
    steer(c, p, tx, ty, this.level.speedMul);
  }

  private serve(g: Game, p: Player, dt: number, c: Ctrl): Ctrl {
    if (g.serverIdx !== this.idx) return c;
    const b = g.ball;
    if (p.state === 'serveReady') {
      this.serveT += dt;
      if (this.serveT > rand(0.7, 1.1)) {
        this.serveT = 0;
        c.aPressed = true;
        const second = g.faults === 1;
        const r = random();
        this.serveType = second ? (r < 0.6 ? 'top' : 'slice') : r < 0.35 ? 'flat' : r < 0.7 ? 'top' : 'slice';
        this.aimX = [-1, 0, 1][Math.floor(random() * 3)];
        this.hitZ = Math.max(1.6, SERVE_APEX - Math.abs(gauss()) * this.level.serveErr * (second ? 0.6 : 1));
        this.tossed = true;
      }
    } else if (p.state === 'serveToss' && this.tossed) {
      c.mx = this.aimX;
      if (p.serveWait <= 0 && b.vz < 0 && b.z <= this.hitZ) {
        c.aPressed = this.serveType !== 'slice';
        c.bPressed = this.serveType !== 'top';
        this.tossed = false;
      }
    }
    return c;
  }
}

function steer(c: Ctrl, p: Player, tx: number, ty: number, mul: number) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d > 0.12) {
    const k = Math.min(1, d / 0.6) * mul;
    c.mx = (dx / d) * k;
    c.my = (dy / d) * k;
  }
}

