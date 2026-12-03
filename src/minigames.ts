// Mini-games (ticket 25): score attacks built on the training ball machine, plus a one vs two match.
import { HALF, SW, DW, L, FAR, NEAR, clamp, rand } from './config';
import { Training } from './training';
import type { Game } from './game';
import type { BallEvent, ShotKind } from './ball';
import { px, py, sAt, PXM, ZPX } from './projection';
import { drawText, drawTextOutlined, textWidth } from './font';
import { sfx } from './audio';
import { app, persist } from './app';
import { VIEW } from './config';

const INK = '#101018';

/** Unlock an id in the save. Returns true if it was new. */
export function unlock(id: string) {
  if (app.save.unlocks.includes(id)) return false;
  app.save.unlocks.push(id);
  persist();
  return true;
}

export abstract class MiniGame extends Training {
  abstract readonly id: string;
  abstract readonly title: string;
  score = 0;
  /** Seconds left; Infinity for games that end on a ball count. */
  timeLeft = 60;
  over = false;
  combo = 0;
  /** Unlocks earned by this run (names shown on the results screen). */
  earned: string[] = [];
  best = 0;
  newBest = false;

  get recordKey() { return `mg-${this.id}`; }

  update(g: Game, dt: number) {
    if (this.over) {
      g.far.x = this.machine.x;
      g.far.y = this.machine.y;
      return;
    }
    if (Number.isFinite(this.timeLeft)) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.finish(g, 'TIME!'); return; }
    }
    super.update(g, dt);
  }

  protected add(g: Game, pts: number, text?: string, color = '#f8d048') {
    this.score += pts;
    if (text) g.msg(text, color, 0.7);
  }

  finish(g: Game, text = 'FINISH!') {
    if (this.over) return;
    this.over = true;
    g.ball.inPlay = false;
    g.phase = 'over';
    g.deadT = 1.8;
    g.msg(text, '#f8d048', 1.8);
    sfx.jingle([523, 659, 784, 1046], 0.09);
    const rec = app.save.records;
    this.best = rec[this.recordKey] ?? 0;
    if (this.score > this.best) { rec[this.recordKey] = this.best = this.score; this.newBest = true; }
    this.checkUnlocks();
    persist();
  }

  protected checkUnlocks() {
    const r = app.save.records;
    if (((r['mg-star'] ?? 0) >= 600 || (r['mg-target'] ?? 0) >= 800) && unlock('mg-wall')) this.earned.push('PANEL WALL');
  }

  hud(g: CanvasRenderingContext2D, _game: Game) {
    drawTextOutlined(g, `${this.score}`, 3, 3, '#f8f8f8', INK);
    const right = this.rightHud();
    drawTextOutlined(g, right, VIEW - 3 - textWidth(right), 3, '#f8d048', INK);
    if (this.combo > 1) drawTextOutlined(g, `X${Math.min(this.combo, 9)}`, 3, 11, '#f870c8', INK);
  }

  protected rightHud() { return `TIME ${Math.ceil(this.timeLeft)}`; }

  /** The ball is dead: next feed soon. */
  protected miss(g: Game, text = 'MISS') {
    this.combo = 0;
    g.msg(text, '#f86060', 0.5);
    this.dead(g);
  }

  /** A near-side return landed: was it in? */
  protected landedIn(ev: BallEvent) {
    return ev.y < HALF && ev.y >= 0 && Math.abs(ev.x) <= SW;
  }

  /** Machine balls: dead after two bounces on your side or if they never cross. */
  protected machineBounce(g: Game, ev: BallEvent) {
    const side = ev.y > HALF ? NEAR : FAR;
    if (g.bounces >= 1 || side === FAR) this.miss(g, '');
    else g.bounces = 1;
  }
}

// ───────────────────────────── STAR SMASH ─────────────────────────────

/** High balls: smash them onto the ★. Each star in a row raises the multiplier. 15 balls. */
export class StarSmash extends MiniGame {
  readonly id = 'star';
  readonly title = 'STAR SMASH';
  timeLeft = Infinity;
  balls = 15;

  constructor() {
    super();
    this.targets = [];
  }
  star = { x: 0, y: 5 };
  rate = 2;

  protected nextFeed(): { kind: ShotKind; mx: number; my: number } {
    this.star = { x: rand(-SW + 1, SW - 1), y: rand(1.5, HALF - 3) };
    return { kind: 'lob', mx: rand(-0.5, 0.5), my: -0.6 };
  }

  protected rightHud() { return `BALLS ${this.balls}`; }

  events(g: Game, events: BallEvent[]) {
    const b = g.ball;
    for (const ev of events) {
      if (ev.type !== 'bounce' || !b.inPlay) continue;
      if (b.lastHitter !== NEAR) { this.machineBounce(g, ev); if (!b.inPlay) this.used(g); continue; }
      if (!this.landedIn(ev)) this.miss(g, ev.y > HALF ? 'NET' : 'OUT');
      else if (b.kind !== 'smash') { this.combo = 0; g.msg('SMASH IT!', '#f8f8f8', 0.6); this.dead(g); }
      else if (Math.hypot(ev.x - this.star.x, ev.y - this.star.y) <= 1.7) {
        this.combo++;
        this.add(g, 100 * this.combo, this.combo > 1 ? `STAR X${this.combo}!` : 'STAR!');
        sfx.combo();
        this.dead(g);
      } else { this.combo = 0; this.add(g, 30, '+30', '#f8f8f8'); this.dead(g); }
      this.used(g);
    }
  }

  private used(g: Game) {
    this.balls--;
    if (this.balls <= 0) this.finish(g);
  }

  draw(g: CanvasRenderingContext2D, game: Game, cam: number) {
    if (this.over || !game.ball.visible) return;
    const x = Math.round(px(this.star.x, this.star.y)), y = Math.round(py(this.star.y)) - cam;
    const on = Math.floor(game.time * 8) % 2 === 0;
    g.fillStyle = on ? '#f8f848' : '#f8b848';
    g.fillRect(x, y - 3, 1, 2);
    g.fillRect(x - 4, y - 1, 9, 1);
    g.fillRect(x - 2, y, 5, 1);
    g.fillRect(x - 2, y + 1, 2, 1);
    g.fillRect(x + 1, y + 1, 2, 1);
    g.fillRect(x - 3, y + 2, 2, 1);
    g.fillRect(x + 2, y + 2, 2, 1);
    // the scoring radius
    g.fillStyle = 'rgba(248,248,72,0.35)';
    const rx = Math.round(1.7 * PXM * sAt(this.star.y));
    for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      g.fillRect(Math.round(x + Math.cos(t) * rx), Math.round(y + Math.sin(t) * rx * 0.45), 1, 1);
    }
  }
}

// ───────────────────────────── TARGET RUSH ─────────────────────────────

/** One lit zone at a time: hit it, it moves. Hits in a row are worth more. 60 seconds. */
export class TargetRush extends MiniGame {
  readonly id = 'target';
  readonly title = 'TARGET RUSH';
  feed = 6; // MIX
  rate = 2;

  constructor() {
    super();
    this.targets = [];
    this.move();
  }

  private move() {
    const w = 2.6, h = 3;
    const old = this.targets[0];
    let x0 = 0, y0 = 0;
    for (let k = 0; k < 10; k++) {
      x0 = rand(-SW, SW - w);
      y0 = rand(0, HALF - h - 0.3);
      if (!old || Math.hypot(x0 - old.x0, y0 - old.y0) > 3) break;
    }
    this.targets = [{ x0, x1: x0 + w, y0, y1: y0 + h, hits: 0, flash: 0.4 }];
  }

  events(g: Game, events: BallEvent[]) {
    const b = g.ball;
    for (const ev of events) {
      if (ev.type !== 'bounce' || !b.inPlay) continue;
      if (b.lastHitter !== NEAR) { this.machineBounce(g, ev); continue; }
      const t = this.targets[0];
      if (!this.landedIn(ev)) { this.miss(g, ev.y > HALF ? 'NET' : 'OUT'); continue; }
      if (ev.x >= t.x0 && ev.x <= t.x1 && ev.y >= t.y0 && ev.y <= t.y1) {
        this.combo++;
        const pts = 100 * Math.min(this.combo, 5);
        this.add(g, pts, `+${pts}`);
        sfx.combo();
        this.move();
      } else { this.combo = 0; this.add(g, 10, '+10', '#f8f8f8'); }
      this.dead(g);
    }
  }
}

// ───────────────────────────── PANEL WALL ─────────────────────────────

const WALL_Y = -0.4, WALL_H = 4.5, ROW_H = WALL_H / 3;

/** A practice wall with nine numbered panels: hit them in order, 1 to 9, against the clock. */
export class PanelWall extends MiniGame {
  readonly id = 'wall';
  readonly title = 'PANEL WALL';
  showMachine = false;
  nextPanel = 1;
  cleared: boolean[] = Array(9).fill(false);
  flashPanel = -1;
  flashT = 0;
  timeLeft = 90;
  rate = 1;

  constructor() {
    super();
    this.targets = [];
  }

  protected nextFeed(): { kind: ShotKind; mx: number; my: number } {
    return { kind: 'top', mx: rand(-0.4, 0.4), my: 0 };
  }

  update(g: Game, dt: number) {
    if (this.flashT > 0) this.flashT -= dt;
    const b = g.ball;
    if (!this.over && b.inPlay && b.vy < 0 && b.y < WALL_Y && b.lastHitter === NEAR) {
      if (b.z < WALL_H && Math.abs(b.x) < DW + 1.5) this.rebound(g);
      else this.miss(g, 'OVER!');
    }
    super.update(g, dt);
  }

  /** The ball comes back off the wall: it is now "the machine's" ball again. */
  private rebound(g: Game) {
    const b = g.ball;
    b.y = WALL_Y;
    b.vy = -b.vy * 0.72;
    b.vx *= 0.85;
    b.vz = Math.max(b.vz * 0.6, 1.5);
    b.lastHitter = FAR;
    g.bounces = 0;
    g.hitCount++;
    sfx.bounce();
    if (Math.abs(b.x) > SW) return;
    const col = clamp(Math.floor((b.x + SW) / ((2 * SW) / 3)), 0, 2);
    const row = clamp(2 - Math.floor(b.z / ROW_H), 0, 2);
    const n = row * 3 + col + 1;
    this.flashPanel = n;
    this.flashT = 0.4;
    if (n === this.nextPanel) {
      this.cleared[n - 1] = true;
      this.add(g, 100, `${n}!`);
      sfx.combo();
      this.nextPanel++;
      if (this.nextPanel > 9) {
        this.add(g, Math.ceil(this.timeLeft) * 20);
        unlock('mg-rings') && this.earned.push('SKY RINGS');
        this.finish(g, 'CLEAR!');
      }
    }
  }

  events(g: Game, events: BallEvent[]) {
    const b = g.ball;
    for (const ev of events) {
      if (ev.type !== 'bounce' || !b.inPlay) continue;
      const side = ev.y > HALF ? NEAR : FAR;
      if (b.lastHitter === NEAR) {
        if (side === NEAR) this.miss(g, 'NET'); // didn't clear the net
        continue; // a bounce before the wall is fine
      }
      if (side === FAR) continue;
      if (g.bounces >= 1) this.miss(g, 'MISSED');
      else g.bounces = 1;
    }
  }

  protected rightHud() { return `NEXT ${Math.min(this.nextPanel, 9)}  ${Math.ceil(this.timeLeft)}`; }

  draw(g: CanvasRenderingContext2D, _game: Game, cam: number) {
    const s = sAt(WALL_Y);
    const top = Math.round(py(WALL_Y, WALL_H)) - cam, bot = Math.round(py(WALL_Y)) - cam;
    const wx0 = Math.round(px(-DW - 1.5, WALL_Y)), wx1 = Math.round(px(DW + 1.5, WALL_Y));
    g.fillStyle = '#586078';
    g.fillRect(wx0, top, wx1 - wx0, bot - top);
    g.fillStyle = '#808aa8';
    g.fillRect(wx0, top, wx1 - wx0, 1);
    const pw = (2 * SW * PXM * s) / 3, ph = ROW_H * ZPX * s;
    const x0 = px(-SW, WALL_Y);
    for (let n = 1; n <= 9; n++) {
      const col = (n - 1) % 3, row = Math.floor((n - 1) / 3);
      const x = Math.round(x0 + col * pw) + 1, y = Math.round(top + row * ph) + 1;
      const w = Math.round(pw) - 2, h = Math.round(ph) - 1;
      const lit = n === this.nextPanel;
      const flash = n === this.flashPanel && this.flashT > 0 && Math.floor(this.flashT * 20) % 2 === 0;
      g.fillStyle = flash ? '#f8f8f8' : this.cleared[n - 1] ? '#2c3448' : lit ? '#f8d048' : '#3a6ec2';
      g.fillRect(x, y, w, h);
      if (!this.cleared[n - 1]) drawText(g, `${n}`, x + Math.round(w / 2) - 2, y + Math.round(h / 2) - 2, lit ? INK : '#f8f8f8');
    }
  }
}

// ───────────────────────────── SKY RINGS ─────────────────────────────

/** Rings float above the net: send the ball through and land it in. Each ring in a row doubles. */
export class SkyRings extends MiniGame {
  readonly id = 'rings';
  readonly title = 'SKY RINGS';
  ring = { x: 0, z: 2 };
  thru = false;
  private prevY = L;
  feed = 0;
  rate = 1;

  constructor() {
    super();
    this.targets = [];
    this.place();
  }

  private place() { this.ring = { x: rand(-3.2, 3.2), z: rand(1.5, 2.8) }; }

  update(g: Game, dt: number) {
    const b = g.ball;
    if (b.inPlay && b.lastHitter === NEAR && this.prevY > HALF && b.y <= HALF) {
      if (Math.abs(b.x - this.ring.x) < 0.75 && Math.abs(b.z - this.ring.z) < 0.6) {
        this.thru = true;
        sfx.charged();
      }
    }
    this.prevY = b.y;
    super.update(g, dt);
  }

  events(g: Game, events: BallEvent[]) {
    const b = g.ball;
    for (const ev of events) {
      if (ev.type !== 'bounce' || !b.inPlay) continue;
      if (b.lastHitter !== NEAR) { this.thru = false; this.machineBounce(g, ev); continue; }
      if (!this.landedIn(ev)) { this.thru = false; this.miss(g, ev.y > HALF ? 'NET' : 'OUT'); continue; }
      if (this.thru) {
        const pts = 100 * 2 ** Math.min(this.combo, 5);
        this.combo++;
        this.add(g, pts, `RING +${pts}`);
        this.place();
      } else { this.combo = 0; this.add(g, 10, '+10', '#f8f8f8'); }
      this.thru = false;
      this.dead(g);
    }
  }

  drawFront(g: CanvasRenderingContext2D, game: Game, cam: number) {
    const s = sAt(HALF);
    const cx = px(this.ring.x, HALF), cy = py(HALF, this.ring.z) - cam;
    const rx = 0.75 * PXM * s, ry = 0.6 * ZPX * s * 1.3;
    const col = this.thru ? '#f8f8f8' : Math.floor(game.time * 4) % 2 ? '#f870c8' : '#f8a8e8';
    g.fillStyle = col;
    for (let a = 0; a < 40; a++) {
      const t = (a / 40) * Math.PI * 2;
      g.fillRect(Math.round(cx + Math.cos(t) * rx), Math.round(cy + Math.sin(t) * ry), 1, 1);
      g.fillRect(Math.round(cx + Math.cos(t) * (rx - 1)), Math.round(cy + Math.sin(t) * (ry - 1)), 1, 1);
    }
    // the pole holding it
    g.fillStyle = '#a0a0b0';
    g.fillRect(Math.round(cx), Math.round(cy + ry) + 1, 1, Math.max(0, Math.round(py(HALF, 1.07) - cam - cy - ry)));
  }
}

export const MINI_GAMES = [
  { id: 'star', name: 'STAR SMASH', make: () => new StarSmash(), hint: '' },
  { id: 'target', name: 'TARGET RUSH', make: () => new TargetRush(), hint: '' },
  { id: 'wall', name: 'PANEL WALL', make: () => new PanelWall(), hint: 'SCORE 600 IN STAR SMASH OR 800 IN TARGET RUSH', unlock: 'mg-wall' },
  { id: 'rings', name: 'SKY RINGS', make: () => new SkyRings(), hint: 'CLEAR THE PANEL WALL', unlock: 'mg-rings' },
] as { id: string; name: string; make: () => MiniGame; hint: string; unlock?: string }[];

export const ONE_VS_TWO = { id: '1v2', name: '1 VS 2', hint: 'BEAT A PRO OR ACE CPU IN EXHIBITION', unlock: 'mg-1v2' };
