// Title, menus, match, pause, results and settings screens.
import { VIEW, FAR, NEAR, Side } from './config';
import { Game, MatchOptions } from './game';
import { render } from './render';
import { LEVELS } from './ai';
import { FORMATS } from './score';
import { app, persist, applyAll } from './app';
import { Scene, Menu, Item, center, panel, backdrop, cycle, UI, INK } from './ui';
import { drawText, drawTextOutlined, textWidth } from './font';
import { InputFrame, input, keyName, Binding, Action, SOLO_KEYS, P1_KEYS, P2_KEYS } from './input';
import { sfx } from './audio';
import { ROSTER, charById } from './characters';
import { CharSelectScene, isUnlocked } from './charselect';

/** A CPU opponent different from the player's character. */
export function cpuChar(not: string) {
  const pool = ROSTER.filter((c) => c.id !== not && isUnlocked(c));
  return pool[Math.floor(Math.random() * pool.length)];
}

export const GAME_NAME = 'PIXEL ACE';

// ───────────────────────────── title ─────────────────────────────

export class TitleScene implements Scene {
  t = 0;
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    if (inp.nav.a || inp.nav.start) {
      sfx.combo();
      app.stack.replace(new MainMenuScene());
    }
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    // Logo with a drop shadow and a ball for the dot
    center(g, GAME_NAME, 34, '#f8b848', 3);
    center(g, 'A RETRO TENNIS GAME', 56, UI.dim, 1, false);
    // bouncing ball
    const u = (this.t * 1.4) % 2;
    const bx = 20 + ((this.t * 40) % 120);
    const by = 112 - Math.abs(Math.sin(u * Math.PI)) * 36;
    g.fillStyle = 'rgba(8,16,40,0.5)';
    g.fillRect(Math.round(bx) - 1, 113, 4, 1);
    g.fillStyle = '#e8f040';
    g.fillRect(Math.round(bx), Math.round(by), 3, 3);
    g.fillStyle = '#ffffff';
    g.fillRect(Math.round(bx), Math.round(by), 1, 1);
    g.fillStyle = UI.edge;
    g.fillRect(16, 116, VIEW - 32, 1);
    if (Math.floor(this.t * 2) % 2 === 0) center(g, 'PRESS START', 128, UI.text);
    center(g, 'ENTER / X / START', 146, '#505878', 1, false);
  }
}

// ───────────────────────────── main menu ─────────────────────────────

/** Extra main menu entries registered by game modes (tickets 19-27). */
export const MODES: { label: string; open: () => Scene; order: number }[] = [];

export class MainMenuScene implements Scene {
  t = 0;
  menu: Menu;
  constructor() {
    const items: Item[] = [...MODES].sort((a, b) => a.order - b.order).map((m) => ({ label: m.label, a: () => app.stack.push(m.open()) }));
    if (!items.length) items.push({ label: 'QUICK MATCH', a: () => app.stack.push(new MatchSetupScene()) });
    items.push({ label: 'SETTINGS', a: () => app.stack.push(new SettingsScene()) });
    this.menu = new Menu(items, 96);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    this.menu.update(inp.nav);
    if (inp.nav.b) app.stack.replace(new TitleScene());
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    center(g, GAME_NAME, 14, '#f8b848', 2);
    this.menu.render(g, 44, this.t);
  }
}

// ───────────────────────────── quick match setup ─────────────────────────────

export class MatchSetupScene implements Scene {
  t = 0;
  menu: Menu;
  constructor() {
    const s = app.save;
    this.menu = new Menu([
      { label: 'PLAYER', value: () => charById(s.lastChar).name + (s.lastLefty ? ' (L)' : ''), a: () => app.stack.push(new CharSelectScene(1, ([p]) => {
        s.lastChar = p.char.id; s.lastLefty = p.lefty; persist(); app.stack.pop();
      })) },
      { label: 'FORMAT', value: () => FORMATS[s.lastFormat].name, change: (d) => { s.lastFormat = cycle(s.lastFormat, d, FORMATS.length); persist(); } },
      { label: 'CPU', value: () => LEVELS[s.cpuLevel].name, change: (d) => { s.cpuLevel = cycle(s.cpuLevel, d, LEVELS.length); persist(); } },
      { label: 'START', a: () => app.stack.push(new MatchScene({
        format: FORMATS[s.lastFormat], level: LEVELS[s.cpuLevel],
        chars: [cpuChar(s.lastChar), charById(s.lastChar)], lefty: [Math.random() < 0.15, s.lastLefty],
      })) },
      { label: 'BACK', a: () => app.stack.pop() },
    ], 120);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    this.menu.update(inp.nav);
    if (inp.nav.b) app.stack.pop();
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    center(g, 'QUICK MATCH', 14, UI.hi, 2);
    this.menu.render(g, 50, this.t);
  }
}

// ───────────────────────────── match ─────────────────────────────

export class MatchScene implements Scene {
  game: Game;
  /**
   * @param onOver called when the match ends instead of showing the default results screen
   * @param setup optional hook to configure the new Game (training, mini-games)
   */
  constructor(public opts: Partial<MatchOptions>, public onOver?: (g: Game) => void, public setup?: (g: Game) => void) {
    this.game = this.create();
  }
  create() {
    const g = new Game(this.opts);
    this.setup?.(g);
    (globalThis as unknown as { game: Game }).game = g; // console debugging
    return g;
  }
  restart() { this.game = this.create(); }
  update(dt: number, inp: InputFrame) {
    if (inp.nav.start) {
      app.stack.push(new PauseScene(this));
      return;
    }
    const g = this.game;
    g.debug = app.debug;
    g.update(dt, inp.p[0], inp.p[1]);
    if (g.phase === 'over' && g.deadT <= 0) {
      if (this.onOver) this.onOver(g);
      else app.stack.replace(new ResultsScene(g, this.opts));
    }
  }
  render(g: CanvasRenderingContext2D) {
    render(g, this.game);
  }
}

export class PauseScene implements Scene {
  overlay = true;
  t = 0;
  menu: Menu;
  constructor(match: MatchScene, extra: Item[] = []) {
    const items: Item[] = [
      { label: 'RESUME', a: () => app.stack.pop() },
      { label: 'RESTART', a: () => { match.restart(); app.stack.pop(); } },
      ...extra,
      { label: 'SETTINGS', a: () => app.stack.push(new SettingsScene()) },
      { label: 'QUIT', a: () => { app.stack.pop(); app.stack.pop(); } },
    ];
    if (app.dev) {
      items.push({ label: 'HITBOXES', value: () => (app.debug ? 'ON' : 'OFF'), change: () => { app.debug = !app.debug; } });
      items.push({ label: 'TUNING PANEL', a: () => document.getElementById('tune')?.toggleAttribute('hidden') });
    }
    this.menu = new Menu(items, 100);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    if (inp.nav.start || inp.nav.b) { app.stack.pop(); return; }
    this.menu.update(inp.nav);
  }
  render(g: CanvasRenderingContext2D) {
    g.fillStyle = 'rgba(8,10,24,0.6)';
    g.fillRect(0, 0, VIEW, VIEW);
    center(g, 'PAUSE', 30, UI.hi, 2);
    this.menu.render(g, 56, this.t);
  }
}

// ───────────────────────────── results ─────────────────────────────

export class ResultsScene implements Scene {
  t = 0;
  menu: Menu;
  constructor(public game: Game, opts: Partial<MatchOptions>, items?: Item[]) {
    this.menu = new Menu(items ?? [
      { label: 'REMATCH', a: () => app.stack.replace(new MatchScene(opts)) },
      { label: 'MENU', a: () => app.stack.pop() },
    ], 70);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    if (this.t > 0.6) this.menu.update(inp.nav);
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    const game = this.game, sc = game.score;
    const w = sc.winner ?? NEAR;
    const names = game.opts.names;
    const human = game.brains[w] === null;
    const title = human && game.brains[(1 - w) as Side] !== null ? 'YOU WIN!' : `${names[w]} WINS`;
    center(g, title, 8, human ? '#f8d048' : '#f86060', 2);
    const sets = sc.history.map(([f, n]) => `${n}-${f}`).join('  ') || '-';
    center(g, sets, 24, UI.text);
    panel(g, 8, 34, VIEW - 16, 84);
    const rows: [string, (s: Side) => string][] = [
      ['POINTS', (s) => String(game.stats[s].points)],
      ['WINNERS', (s) => String(game.stats[s].winners)],
      ['ERRORS', (s) => String(game.stats[s].errors)],
      ['ACES', (s) => String(game.stats[s].aces)],
      ['DBL FAULTS', (s) => String(game.stats[s].doubleFaults)],
      ['TOP SERVE', (s) => `${game.stats[s].fastestServe}`],
    ];
    drawText(g, names[NEAR], 86 - textWidth(names[NEAR]) / 2, 38, '#f8b848');
    drawText(g, names[FAR], 126 - textWidth(names[FAR]) / 2, 38, '#b888f8');
    rows.forEach(([label, f], i) => {
      const y = 48 + i * 9;
      drawText(g, label, 14, y, UI.dim);
      const a = f(NEAR), b = f(FAR);
      drawText(g, a, 86 - textWidth(a) / 2, y, UI.text);
      drawText(g, b, 126 - textWidth(b) / 2, y, UI.text);
    });
    drawText(g, `LONGEST RALLY ${game.longestRally}`, 14, 106, UI.dim);
    this.menu.render(g, 130, this.t);
  }
}

// ───────────────────────────── settings ─────────────────────────────

export class SettingsScene implements Scene {
  t = 0;
  menu: Menu;
  constructor() {
    const s = app.save.settings;
    const set = (f: () => void) => () => { f(); persist(); applyAll(); };
    this.menu = new Menu([
      { label: 'SFX VOLUME', value: () => String(s.sfxVol), change: (d) => set(() => { s.sfxVol = Math.max(0, Math.min(10, s.sfxVol + d)); })() },
      { label: 'MUSIC VOLUME', value: () => String(s.musicVol), change: (d) => set(() => { s.musicVol = Math.max(0, Math.min(10, s.musicVol + d)); })() },
      { label: 'SCREEN SCALE', value: () => (s.scale ? `${s.scale}X` : 'AUTO'), change: (d) => set(() => { s.scale = cycle(s.scale, d, 7); })() },
      { label: 'LCD FILTER', value: () => (s.lcd ? 'ON' : 'OFF'), change: () => set(() => { s.lcd = !s.lcd; })() },
      { label: 'CHARGE', value: () => (s.doubleTap ? 'DOUBLE TAP' : 'PRESS EARLY'), change: () => set(() => { s.doubleTap = !s.doubleTap; })() },
      { label: 'PAD LAYOUT', value: () => (s.padSwap ? 'XBOX' : 'NINTENDO'), change: () => set(() => { s.padSwap = !s.padSwap; })() },
      { label: 'CONTROLS', a: () => app.stack.push(new ControlsScene()) },
      { label: 'BACK', a: () => app.stack.pop() },
    ], 136);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    this.menu.update(inp.nav);
    if (inp.nav.b) app.stack.pop();
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    center(g, 'SETTINGS', 12, UI.hi, 2);
    this.menu.render(g, 40, this.t);
  }
}

const KEY_SETS: { name: string; key: 'solo' | 'p1' | 'p2'; def: Binding }[] = [
  { name: '1 PLAYER', key: 'solo', def: SOLO_KEYS },
  { name: '2P: P1', key: 'p1', def: P1_KEYS },
  { name: '2P: P2', key: 'p2', def: P2_KEYS },
];
const ACTIONS: [Action, string][] = [['a', 'A BUTTON'], ['b', 'B BUTTON'], ['cancel', 'CANCEL'], ['start', 'START'],
  ['up', 'UP'], ['down', 'DOWN'], ['left', 'LEFT'], ['right', 'RIGHT']];

export class ControlsScene implements Scene {
  t = 0;
  set = 0;
  waiting: string | null = null;
  menu: Menu;
  constructor() {
    const keys = () => app.save.settings.keys[KEY_SETS[this.set].key];
    this.menu = new Menu([
      { label: 'KEYS FOR', value: () => KEY_SETS[this.set].name, change: (d) => { this.set = cycle(this.set, d, KEY_SETS.length); } },
      ...ACTIONS.map(([act, label]): Item => ({
        label,
        value: () => keys()[act].map(keyName).slice(0, 2).join(' '),
        a: () => {
          this.waiting = label;
          input.capture = (code) => {
            this.waiting = null;
            if (code !== 'Escape' || act === 'start') keys()[act] = [code];
            persist();
            applyAll();
          };
        },
      })),
      { label: 'RESET KEYS', a: () => { app.save.settings.keys[KEY_SETS[this.set].key] = JSON.parse(JSON.stringify(KEY_SETS[this.set].def)); persist(); applyAll(); } },
      { label: 'BACK', a: () => app.stack.pop() },
    ], 136);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    if (this.waiting) return;
    this.menu.update(inp.nav);
    if (inp.nav.b) app.stack.pop();
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    center(g, 'CONTROLS', 6, UI.hi, 2);
    this.menu.render(g, 30, this.t);
    if (this.waiting) {
      panel(g, 20, 64, 120, 30);
      center(g, `PRESS A KEY FOR`, 70, UI.text, 1, false);
      center(g, this.waiting, 80, UI.hi, 1, false);
    }
    drawTextOutlined(g, 'GAMEPADS: SEE PAD LAYOUT', 4 + 0, 152, '#505878', INK);
  }
}
