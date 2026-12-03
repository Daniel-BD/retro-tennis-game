// Training mode: a ball machine on the far side feeds shots; hit the target zones.
import { HALF, SW, L, FAR, NEAR } from './config';
import { emptyCtrl } from './ctrl';
import type { Game } from './game';
import type { BallEvent } from './ball';
import type { ShotKind } from './ball';

export const FEEDS = ['TOPSPIN', 'SLICE', 'FLAT', 'LOB', 'SHORT', 'WIDE', 'MIX'] as const;
export const SPEEDS = ['SLOW', 'MEDIUM', 'FAST'] as const;
export const RATES = [2.4, 1.8, 1.3];

export interface Target { x0: number; x1: number; y0: number; y1: number; hits: number; flash: number }

export class Training {
  feed = 0; // index into FEEDS
  speed = 1;
  rate = 1; // index into RATES
  timer = 1.2;
  fed = 0;
  returns = 0; // balls you got back in
  targetHits = 0;
  targets: Target[] = [
    { x0: -SW, x1: -SW + 2.2, y0: 0, y1: 3, hits: 0, flash: 0 }, // deep left corner
    { x0: SW - 2.2, x1: SW, y0: 0, y1: 3, hits: 0, flash: 0 }, // deep right corner
    { x0: -1.4, x1: 1.4, y0: HALF - 3, y1: HALF - 0.2, hits: 0, flash: 0 }, // drop zone
  ];
  machine = { x: 0, y: -0.6 };
  /** Draw the ball machine (mini-games may hide it). */
  showMachine = true;
  /** Optional extra drawing: on the court (under players) and in front of everything. */
  draw?(g: CanvasRenderingContext2D, game: Game, cam: number): void;
  drawFront?(g: CanvasRenderingContext2D, game: Game, cam: number): void;
  /** Optional HUD replacing the training one. */
  hud?(g: CanvasRenderingContext2D, game: Game): void;

  attach(g: Game) {
    g.training = this;
    g.brains[FAR] = null;
    g.phase = 'rally';
    g.far.reset(this.machine.x, this.machine.y, 'idle');
    g.near.reset(0.8, L - 0.6, 'idle');
    const b = g.ball;
    b.held = false;
    b.visible = false;
    b.inPlay = false;
  }

  update(g: Game, dt: number) {
    for (const t of this.targets) t.flash = Math.max(0, t.flash - dt);
    g.far.x = this.machine.x;
    g.far.y = this.machine.y;
    g.far.vx = g.far.vy = 0;
    if (g.ball.inPlay) return;
    this.timer -= dt;
    if (this.timer <= 0) this.shoot(g);
  }

  /** The next ball: shot kind and the machine's aim (far side: +my = deeper, -my = shorter). */
  protected nextFeed(): { kind: ShotKind; mx: number; my: number } {
    let name = FEEDS[this.feed] as string;
    if (name === 'MIX') name = FEEDS[Math.floor(Math.random() * (FEEDS.length - 1))];
    const kind: ShotKind = name === 'SLICE' ? 'slice' : name === 'FLAT' ? 'flat' : name === 'LOB' ? 'lob' : 'top';
    const mx = name === 'WIDE' ? (Math.random() < 0.5 ? -1 : 1) : [-1, 0, 0, 1][Math.floor(Math.random() * 4)] * 0.5;
    return { kind, mx, my: name === 'SHORT' ? -1 : 0 };
  }

  protected shoot(g: Game) {
    const b = g.ball, m = g.far;
    const f = this.nextFeed();
    const kind = f.kind;
    const c = emptyCtrl();
    c.mx = f.mx;
    c.my = f.my;
    b.reset();
    b.visible = true;
    b.inPlay = true;
    b.x = m.x + 0.8;
    b.y = m.y + 0.12;
    b.z = 1.0;
    m.setState('charging');
    m.chargeT = [0.05, 0.3, 0.6][this.speed];
    g.phase = 'rally';
    g.hit(m, kind, c);
    g.hitstop = 0;
    this.fed++;
    this.timer = RATES[this.rate];
  }

  /** Replaces the scoring rules: no points, just outcomes. */
  events(g: Game, events: BallEvent[]) {
    const b = g.ball;
    for (const ev of events) {
      if (ev.type !== 'bounce' || !b.inPlay) continue;
      const side = ev.y > HALF ? NEAR : FAR;
      if (b.lastHitter === NEAR) {
        // your return: count it if it lands in, and check the targets
        if (side === FAR && Math.abs(ev.x) <= SW && ev.y >= 0) {
          this.returns++;
          for (const t of this.targets) {
            if (ev.x >= t.x0 && ev.x <= t.x1 && ev.y >= t.y0 && ev.y <= t.y1) {
              t.hits++;
              t.flash = 0.8;
              this.targetHits++;
              g.msg('TARGET!', '#f8d048', 0.6);
            }
          }
        } else g.msg(side === NEAR ? 'NET' : 'OUT', '#f86060', 0.5);
        this.dead(g);
      } else if (g.bounces >= 1 || side === FAR) {
        this.dead(g); // machine ball bounced twice (missed) or never crossed
      } else g.bounces = 1;
    }
  }

  dead(g: Game) {
    g.ball.inPlay = false;
    g.smashMark = null;
    this.timer = Math.max(this.timer, 0.7);
  }
}

