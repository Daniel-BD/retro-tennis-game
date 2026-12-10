// Character select: portrait grid, stat bars, handedness. Supports 1 or 2 players choosing in turn.
import { VIEW } from './config';
import { ROSTER, CharDef } from './characters';
import { app } from './app';
import { SHEET, frameCanvas } from './spritesheet';
import { Scene, backdrop, center, panel, UI } from './ui';
import { drawText, textWidth } from './font';
import type { InputFrame } from './input';
import { sfx } from './audio';

export interface Pick { char: CharDef; lefty: boolean }

export class CharSelectScene implements Scene {
  t = 0;
  cur = 0;
  who = 0; // which player is choosing
  hand: boolean | null = null; // null = choosing a character, else choosing a hand (true = left)
  picks: Pick[] = [];

  constructor(public players: 1 | 2, public onDone: (picks: Pick[]) => void, public title = 'CHOOSE PLAYER') {}

  update(dt: number, inp: InputFrame) {
    this.t += dt;
    const n = inp.nav;
    if (this.hand !== null) {
      if (n.left || n.right) { this.hand = !this.hand; sfx.ready(); }
      if (n.a) {
        sfx.combo();
        this.picks.push({ char: ROSTER[this.cur], lefty: this.hand });
        this.hand = null;
        if (this.picks.length >= this.players) this.onDone(this.picks);
        else this.who++;
      }
      if (n.b) this.hand = null;
      return;
    }
    const cols = 4;
    const move = (d: number) => { this.cur = (this.cur + d + ROSTER.length) % ROSTER.length; sfx.ready(); };
    if (n.left) move(-1);
    if (n.right) move(1);
    if (n.up || n.down) move(cols);
    if (n.a) { this.hand = false; sfx.chargeStart(); }
    if (n.b) {
      if (this.picks.length) { this.picks.pop(); this.who--; }
      else app.stack.pop();
    }
  }

  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    center(g, this.players === 2 ? `P${this.who + 1}: ${this.title}` : this.title, 4, UI.hi);
    // portrait grid: 4 x 2
    ROSTER.forEach((c, i) => {
      const x = 8 + (i % 4) * 37, y = 14 + Math.floor(i / 4) * 36;
      const sel = i === this.cur;
      panel(g, x, y, 34, 34);
      if (sel) {
        g.fillStyle = Math.floor(this.t * 6) % 2 ? UI.hi : '#ffffff';
        g.fillRect(x, y, 34, 1); g.fillRect(x, y + 33, 34, 1); g.fillRect(x, y, 1, 34); g.fillRect(x + 33, y, 1, 34);
      }
      const pose = sel && this.hand !== null ? 'victory0' : 'idle0';
      const cv = frameCanvas('front', c.style, pose, c.pal);
      const f = SHEET.frames[`front/${c.style}/${pose}`];
      g.drawImage(cv, f.bodyX - 1, f.bodyY - 2, 16, 16, x + 1, y + 1, 32, 32); // head and shoulders, 2x
      for (const [pi, p] of this.picks.entries()) if (p.char === c) drawText(g, `P${pi + 1}`, x + 2, y + 27, UI.hi);
    });
    // info panel
    const c = ROSTER[this.cur];
    panel(g, 8, 88, VIEW - 16, 66);
    drawText(g, c.name, 14, 93, UI.text, 2);
    const arch = c.arch;
    drawText(g, arch, VIEW - 14 - textWidth(arch), 96, UI.dim);
    const stats: [string, number][] = [['SPEED', c.stats.speed], ['POWER', c.stats.power], ['SPIN', c.stats.spin], ['CONTROL', c.stats.control]];
    stats.forEach(([label, v], i) => {
      const y = 108 + i * 8;
      drawText(g, label, 14, y, UI.dim);
      for (let k = 0; k < 5; k++) {
        g.fillStyle = k < v ? ['#58b8f8', '#f87838', '#c890f8', '#88f088'][i] : '#303850';
        g.fillRect(52 + k * 10, y, 8, 5);
      }
    });
    if (this.hand !== null) {
      const h = `HAND: < ${this.hand ? 'LEFT' : 'RIGHT'} >`;
      drawText(g, h, VIEW - 14 - textWidth(h), 146, UI.hi);
    } else drawText(g, 'A: CHOOSE  B: BACK', 14, 146, '#505878');
  }
}
