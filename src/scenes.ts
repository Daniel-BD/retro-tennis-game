// Title, menus, match, pause, results and settings screens.
import { VIEW, FAR, NEAR, Side } from './config';
import { Game, MatchOptions, Snap } from './game';
import { render, courtImage } from './render';
import { COURTS, Court, courtById } from './courts';

export const courtUnlocked = (c: Court) => !c.unlock || app.save.unlocks.includes(c.unlock);
/** The court picked in Exhibition, or the default one if that court is still locked. */
export const playableCourt = () => { const c = courtById(app.save.exh.court); return courtUnlocked(c) ? c : COURTS[0]; };
import { LEVELS } from './ai';
import { FORMATS } from './score';
import { app, persist, applyAll } from './app';
import { Scene, Menu, Item, center, panel, backdrop, cycle, UI, INK } from './ui';
import { drawText, drawTextOutlined, textWidth } from './font';
import { InputFrame, input, keyName, Binding, Action, SOLO_KEYS, P1_KEYS, P2_KEYS } from './input';
import { sfx } from './audio';
import { music } from './music';
import { ROSTER, charById } from './characters';
import { CharSelectScene, isUnlocked } from './charselect';
import { checkUnlocks, hintFor } from './unlocks';

/** A CPU opponent different from the player's character. */
export function cpuChar(not: string) {
  const pool = ROSTER.filter((c) => c.id !== not && isUnlocked(c));
  return pool[Math.floor(Math.random() * pool.length)];
}

export const GAME_NAME = 'PIXEL ACE';

// ───────────────────────────── title ─────────────────────────────

export class TitleScene implements Scene {
  t = 0;
  music = 'title';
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
    if (!items.length) items.push({ label: 'EXHIBITION', a: () => app.stack.push(new ExhibitionScene()) });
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

// ───────────────────────────── exhibition ─────────────────────────────

export const EXH_MODES = ['1P VS CPU', '2P VS', 'DOUBLES 1P', 'DOUBLES CO-OP', 'DOUBLES 2P VS'];
/** Who a person controls in each mode, by player index [far0, near0, far1, near1]. */
const EXH_HUMANS: boolean[][] = [[false, true], [true, true], [false, true, false, false], [false, true, false, true], [true, true, false, false]];
const EXH_NAMES: [string, string][] = [['CPU', 'YOU'], ['P2', 'P1'], ['CPU', 'YOU'], ['CPU', 'P1+P2'], ['P2', 'P1']];

export class ExhibitionScene implements Scene {
  t = 0;
  menu: Menu;
  constructor() {
    const s = app.save, e = s.exh;
    const twoP = () => e.mode === 1 || e.mode === 4;
    const court = () => courtById(e.court);
    const pick = (onPick: (c: string, l: boolean) => void, title: string) => () =>
      app.stack.push(new CharSelectScene(1, ([p]) => { onPick(p.char.id, p.lefty); persist(); app.stack.pop(); }, title));
    this.menu = new Menu([
      { label: 'MODE', value: () => EXH_MODES[e.mode], change: (d) => { e.mode = cycle(e.mode, d, EXH_MODES.length); persist(); } },
      { label: () => (twoP() ? 'P1' : 'YOU'), value: () => charById(s.lastChar).name + (s.lastLefty ? ' (L)' : ''),
        a: pick((c, l) => { s.lastChar = c; s.lastLefty = l; }, twoP() ? 'P1: CHOOSE' : 'CHOOSE PLAYER') },
      { label: () => (twoP() ? 'P2' : 'OPPONENT'), value: () => (e.p2 === 'random' ? 'RANDOM' : charById(e.p2).name + (e.p2Lefty ? ' (L)' : '')),
        a: pick((c, l) => { e.p2 = c; e.p2Lefty = l; }, 'CHOOSE OPPONENT'),
        change: () => { e.p2 = e.p2 === 'random' ? s.lastChar : 'random'; persist(); } },
      // Locked courts are listed too (as ???) so players know there is more to find.
      { label: 'COURT', value: () => (courtUnlocked(court()) ? court().name : '???'), change: (d) => {
        e.court = COURTS[cycle(Math.max(0, COURTS.indexOf(court())), d, COURTS.length)].id;
        persist();
      } },
      { label: 'CPU', value: () => LEVELS[s.cpuLevel].name, change: (d) => { s.cpuLevel = cycle(s.cpuLevel, d, LEVELS.length); persist(); }, disabled: () => app.save.exh.mode === 1 },
      { label: 'FORMAT', value: () => FORMATS[s.lastFormat].name, change: (d) => { s.lastFormat = cycle(s.lastFormat, d, FORMATS.length); persist(); } },
      { label: 'PLAY!', a: () => app.stack.push(new MatchScene(this.options())), disabled: () => !courtUnlocked(court()) },
      { label: 'BACK', a: () => app.stack.pop() },
    ], 136);
  }
  options(): Partial<MatchOptions> {
    const s = app.save, e = s.exh;
    const mode = e.mode % EXH_MODES.length;
    const p2 = e.p2 === 'random' ? cpuChar(s.lastChar) : charById(e.p2);
    const chars = [p2, charById(s.lastChar)];
    const lefty = [e.p2 === 'random' ? Math.random() < 0.15 : e.p2Lefty, s.lastLefty];
    const doubles = mode >= 2;
    if (doubles) {
      // Partners: random CPU characters not already on court.
      for (let i = 0; i < 2; i++) {
        let c = cpuChar(s.lastChar);
        for (let k = 0; k < 8 && chars.includes(c); k++) c = cpuChar(s.lastChar);
        chars.push(c);
        lefty.push(Math.random() < 0.15);
      }
    }
    return {
      format: FORMATS[s.lastFormat], level: LEVELS[s.cpuLevel], court: courtById(e.court),
      humans: EXH_HUMANS[mode], names: EXH_NAMES[mode], chars, lefty, doubles,
    };
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    this.menu.update(inp.nav);
    if (inp.nav.b) app.stack.pop();
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    center(g, 'EXHIBITION', 6, UI.hi, 2);
    this.menu.render(g, 28, this.t);
    // court preview
    const c = courtById(app.save.exh.court);
    panel(g, 12, 116, 136, 40);
    if (!courtUnlocked(c)) {
      drawText(g, 'LOCKED COURT', 18, 121, '#f86060');
      const words = hintFor(c.unlock!).split(' ');
      let line = '', y = 131;
      for (const w of words) {
        if ((line + ' ' + w).trim().length > 30) { drawText(g, line, 18, y, UI.dim); y += 8; line = w; } else line = (line + ' ' + w).trim();
      }
      if (line) drawText(g, line, 18, y, UI.dim);
      return;
    }
    g.drawImage(courtImage(c), 0, 30, 160, 140, 16, 119, 38, 34);
    drawText(g, c.name, 60, 122, UI.text);
    drawText(g, `SURFACE: ${c.surfaceName}`, 60, 131, UI.dim);
    const sp = c.surface.speed >= 1.1 ? 'FASTEST' : c.surface.speed > 1.02 ? 'FAST' : c.surface.speed < 0.95 ? 'SLOW' : 'NORMAL';
    const bo = c.surface.bounce >= 1.05 ? 'HIGH' : c.surface.bounce < 0.9 ? 'LOW' : 'NORMAL';
    drawText(g, `${sp} / ${bo} BOUNCE`, 60, 140, UI.dim);
    if (c.gimmick) drawText(g, `RULE: ${c.gimmick.toUpperCase()}`, 60, 149, '#58b8f8');
  }
}

// ───────────────────────────── match ─────────────────────────────

export class MatchScene implements Scene {
  game: Game;
  music = 'match';
  /**
   * @param onOver called when the match ends instead of showing the default results screen
   * @param setup optional hook to configure the new Game (training, mini-games)
   */
  twoPlayer: boolean;
  /** Extra pause menu entries (training options etc.). */
  pauseItems: () => Item[] = () => [];
  constructor(public opts: Partial<MatchOptions>, public onOver?: (g: Game) => void, public setup?: (g: Game) => void) {
    this.game = this.create();
    this.twoPlayer = this.game.humanSlot.filter((h) => h >= 0).length >= 2;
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
      app.stack.push(new PauseScene(this, this.pauseItems()));
      return;
    }
    const g = this.game;
    g.debug = app.debug;
    g.update(dt, inp.p[0], inp.p[1]);
    music.duck(g.phase === 'rally');
    if (g.replayReady && g.deadAge > 1.0) {
      app.stack.push(new ReplayScene(g, g.replayReady));
      g.replayReady = null;
      return;
    }
    if (g.phase === 'over' && g.deadT <= 0) {
      if (this.onOver) this.onOver(g);
      else app.stack.replace(new ResultsScene(g, this.opts));
    }
  }
  render(g: CanvasRenderingContext2D) {
    render(g, this.game);
  }
}

/** Instant replay of the last moments of a point, in slow motion. A or START skips it. */
export class ReplayScene implements Scene {
  music = 'match';
  private live: Snap;
  private liveMsgs: Game['msgs'];
  private liveParts: Game['parts'];
  private snaps: Snap[];
  private i = 0;
  private t = 0;
  constructor(public game: Game, public kind: 'smash' | 'match') {
    this.live = game.snapshot();
    this.liveMsgs = game.msgs;
    this.liveParts = game.parts;
    // From a little before the last shot to just after the point ended.
    const n = kind === 'match' ? 210 : 150;
    this.snaps = game.snaps.slice(-n);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    this.i += dt * 60 * (this.kind === 'smash' ? 0.4 : 0.5);
    if (this.i >= this.snaps.length - 1 || (this.t > 0.3 && (inp.nav.a || inp.nav.start || inp.nav.b))) this.finish();
  }
  finish() {
    const g = this.game;
    g.applySnap(this.live);
    g.msgs = this.liveMsgs;
    g.parts = this.liveParts;
    app.stack.pop();
  }
  render(g: CanvasRenderingContext2D) {
    const game = this.game;
    game.applySnap(this.snaps[Math.min(this.snaps.length - 1, Math.floor(this.i))]);
    game.msgs = [];
    game.parts = [];
    game.shake = 0;
    game.flash = 0;
    game.replaying = true;
    render(g, game);
    game.replaying = false;
    // Letterbox + label, so it never looks like live play.
    g.fillStyle = INK;
    g.fillRect(0, 0, VIEW, 16);
    g.fillRect(0, VIEW - 14, VIEW, 14);
    if (Math.floor(this.t * 2) % 2 === 0) { g.fillStyle = '#f83838'; g.fillRect(6, 5, 5, 5); }
    drawText(g, 'REPLAY', 14, 5, '#f8f8f8');
    const label = this.kind === 'smash' ? 'SMASH!' : 'MATCH POINT';
    drawText(g, label, VIEW - 6 - textWidth(label), 5, '#f8d048');
    drawText(g, 'A: SKIP', 6, VIEW - 10, UI.dim);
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
  music: string;
  unlocked: string[] = [];
  constructor(public game: Game, opts: Partial<MatchOptions>, items?: Item[]) {
    const w = game.score.winner ?? NEAR;
    this.music = game.teamHuman(w) ? 'victory' : 'defeat';
    // Beating a strong CPU one-on-one opens the 1 VS 2 challenge (ticket 25).
    if (game.teamHuman(w) && !game.teamHuman((1 - w) as Side) && game.players.length === 2 && LEVELS.indexOf(game.opts.level!) >= 2 &&
      !app.save.unlocks.includes('mg-1v2')) {
      app.save.unlocks.push('mg-1v2');
      persist();
      this.unlocked.push('1 VS 2 MINI-GAME');
    }
    this.unlocked.push(...checkUnlocks());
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
    const human = game.teamHuman(w);
    const title = human && !game.teamHuman((1 - w) as Side) ? 'YOU WIN!' : `${names[w]} WINS`;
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
    if (this.unlocked.length && Math.floor(this.t * 3) % 3) center(g, `NEW: ${this.unlocked[Math.floor(this.t / 2) % this.unlocked.length]}`, 120, '#58b8f8');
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
