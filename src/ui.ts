// Scene stack and pixel menu widgets.
import { VIEW } from './config';
import { drawText, drawTextOutlined, textWidth } from './font';
import { input, InputFrame, Nav } from './input';
import { sfx } from './audio';
import { music } from './music';

export interface Scene {
  update(dt: number, inp: InputFrame): void;
  render(g: CanvasRenderingContext2D): void;
  /** Draw the scene below first (pause menus over a match). */
  overlay?: boolean;
  /** Two humans share the keyboard while this scene (or an overlay on it) is active. */
  twoPlayer?: boolean;
  /** Music track for this scene (see music.ts); menus default to 'menu'. */
  music?: string | null;
}

export class Stack {
  scenes: Scene[] = [];
  get top() { return this.scenes[this.scenes.length - 1]; }
  push(s: Scene) { this.scenes.push(s); }
  pop() { this.scenes.pop(); }
  replace(s: Scene) { this.scenes.pop(); this.scenes.push(s); }
  reset(s: Scene) { this.scenes = [s]; }
  update(dt: number, inp: InputFrame) {
    // Split-keyboard bindings apply to a 2P match and the overlays (pause) drawn on it.
    let i = this.scenes.length - 1;
    while (i > 0 && this.scenes[i].overlay) i--;
    input.twoPlayer = !!this.scenes[i]?.twoPlayer;
    const s = this.scenes[i];
    if (s) music.play(s.music === undefined ? 'menu' : s.music);
    this.top?.update(dt, inp);
  }
  render(g: CanvasRenderingContext2D) {
    let i = this.scenes.length - 1;
    while (i > 0 && this.scenes[i].overlay) i--;
    for (; i < this.scenes.length; i++) this.scenes[i].render(g);
  }
}

export const INK = '#101018';
export const UI = { bg: '#182038', bg2: '#1f2a48', panel: '#0c1020', edge: '#f8d048', text: '#f8f8f8', dim: '#8890b0', hi: '#f8b848' };

export function center(g: CanvasRenderingContext2D, s: string, y: number, col: string, scale = 1, outline = true) {
  const x = Math.round((VIEW - textWidth(s, scale)) / 2);
  if (outline) drawTextOutlined(g, s, x, y, col, INK, scale);
  else drawText(g, s, x, y, col, scale);
}

export function panel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = UI.edge;
  g.fillRect(x, y, w, h);
  g.fillStyle = UI.panel;
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
}

/** Checkerboard backdrop that slowly scrolls. */
export function backdrop(g: CanvasRenderingContext2D, t: number) {
  g.fillStyle = UI.bg;
  g.fillRect(0, 0, VIEW, VIEW);
  g.fillStyle = UI.bg2;
  const o = Math.floor(t * 8) % 16;
  for (let y = -16; y < VIEW; y += 16)
    for (let x = -16; x < VIEW + 16; x += 16) if (((x + y) / 16) % 2 === 0) g.fillRect(x + o, y + o, 8, 8);
}

export interface Item {
  label: string | (() => string);
  /** Shown right-aligned, e.g. the current value of an option. */
  value?: () => string;
  a?: () => void;
  /** Left/right changes an option: dir is -1 or 1. */
  change?: (dir: number) => void;
  disabled?: () => boolean;
}

export class Menu {
  i = 0;
  constructor(public items: Item[], public width = 120) {}

  update(nav: Nav) {
    const n = this.items.length;
    const step = (d: number) => {
      for (let k = 0; k < n; k++) {
        this.i = (this.i + d + n) % n;
        if (!this.items[this.i].disabled?.()) break;
      }
      sfx.ready();
    };
    if (nav.up) step(-1);
    if (nav.down) step(1);
    const it = this.items[this.i];
    if (it.change && (nav.left || nav.right)) {
      it.change(nav.left ? -1 : 1);
      sfx.chargeStart();
    }
    if (nav.a && !it.disabled?.()) {
      if (it.a) { sfx.combo(); it.a(); }
      else if (it.change) { it.change(1); sfx.chargeStart(); }
    }
  }

  render(g: CanvasRenderingContext2D, y: number, time: number) {
    const x = Math.round((VIEW - this.width) / 2);
    panel(g, x - 4, y - 5, this.width + 8, this.items.length * 10 + 8);
    this.items.forEach((it, k) => {
      const sel = k === this.i;
      const dis = it.disabled?.();
      const col = dis ? '#505470' : sel ? UI.hi : UI.text;
      const label = typeof it.label === 'string' ? it.label : it.label();
      drawText(g, label, x + 6, y + k * 10, col);
      if (it.value) {
        const v = it.change ? `< ${it.value()} >` : it.value();
        drawText(g, v, x + this.width - textWidth(v), y + k * 10, sel ? UI.hi : UI.dim);
      }
      if (sel && Math.floor(time * 4) % 4 !== 0) drawText(g, '>', x, y + k * 10, UI.hi);
    });
  }
}

export const cycle = (i: number, d: number, n: number) => (i + d + n) % n;
