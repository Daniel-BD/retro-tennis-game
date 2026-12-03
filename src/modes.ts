// Game modes register themselves in the main menu here (tickets 19-27).
import { MODES, ExhibitionScene, MatchScene, ResultsScene, cpuChar } from './scenes';
import { MINI_GAMES, ONE_VS_TWO, MiniGame } from './minigames';
import { LEVELS } from './ai';
import { NEAR } from './config';
import { persist } from './app';
import { sfx } from './audio';
import { InputFrame } from './input';
import { Scene, Menu, Item, center, backdrop, UI } from './ui';
import { Training, FEEDS, SPEEDS, RATES } from './training';
import { app } from './app';
import { charById, ROSTER } from './characters';
import { courtById } from './courts';
import { FORMATS } from './score';
import { cycle } from './ui';

MODES.push({ label: 'EXHIBITION', order: 10, open: () => new ExhibitionScene() });

// ── Training (ticket 22) ──
const trainCfg = { feed: 0, speed: 1, rate: 1 };
function trainingScene() {
  const s = app.save;
  const m = new MatchScene(
    { court: courtById(s.exh.court), chars: [ROSTER[0], charById(s.lastChar)], lefty: [false, s.lastLefty], format: FORMATS[0], names: ['MACHINE', 'YOU'] },
    undefined,
    (g) => { const t = new Training(); Object.assign(t, trainCfg); t.attach(g); },
  );
  const tr = () => m.game.training!;
  m.pauseItems = () => [
    { label: 'FEED', value: () => FEEDS[trainCfg.feed], change: (d) => { trainCfg.feed = tr().feed = cycle(trainCfg.feed, d, FEEDS.length); } },
    { label: 'SPEED', value: () => SPEEDS[trainCfg.speed], change: (d) => { trainCfg.speed = tr().speed = cycle(trainCfg.speed, d, SPEEDS.length); } },
    { label: 'RATE', value: () => `${RATES[trainCfg.rate]}S`, change: (d) => { trainCfg.rate = tr().rate = cycle(trainCfg.rate, d, RATES.length); } },
  ];
  return m;
}
MODES.push({ label: 'TRAINING', order: 40, open: trainingScene });

// ── Mini-games (ticket 25) ──
const isOpen = (u?: string) => !u || app.save.unlocks.includes(u);

function miniGameScene(def: (typeof MINI_GAMES)[number]) {
  const s = app.save;
  let mg: MiniGame;
  const m: MatchScene = new MatchScene(
    { court: courtById(s.exh.court), chars: [ROSTER[0], charById(s.lastChar)], lefty: [false, s.lastLefty], format: FORMATS[0], names: ['MACHINE', 'YOU'] },
    () => app.stack.replace(new MiniResultScene(mg, () => miniGameScene(def))),
    (g) => { mg = def.make(); mg.attach(g); },
  );
  return m;
}

function oneVsTwoScene() {
  const s = app.save;
  const level = LEVELS[Math.max(1, s.cpuLevel)];
  const opts = {
    court: courtById(s.exh.court), format: FORMATS[1], level, count: 3, doubles: true,
    humans: [false, true, false], names: ['CPU X2', 'YOU'] as [string, string],
    chars: [cpuChar(s.lastChar), charById(s.lastChar), cpuChar(s.lastChar)], lefty: [false, s.lastLefty, false],
  };
  return new MatchScene(opts, (g) => {
    const won = g.score.winner === NEAR;
    if (won) { s.records['mg-1v2'] = (s.records['mg-1v2'] ?? 0) + 1; persist(); }
    app.stack.replace(new ResultsScene(g, opts));
  });
}

class MiniMenuScene implements Scene {
  t = 0;
  menu: Menu;
  constructor() {
    const rec = (id: string) => app.save.records[`mg-${id}`];
    const items: Item[] = MINI_GAMES.map((d) => ({
      label: () => (isOpen(d.unlock) ? d.name : '???'),
      value: () => (isOpen(d.unlock) ? `${rec(d.id) ?? '-'}` : ''),
      a: () => { if (isOpen(d.unlock)) app.stack.push(miniGameScene(d)); else sfx.fault(); },
    }));
    items.push({
      label: () => (isOpen(ONE_VS_TWO.unlock) ? ONE_VS_TWO.name : '???'),
      value: () => (isOpen(ONE_VS_TWO.unlock) ? `${rec('1v2') ?? 0}W` : ''),
      a: () => { if (isOpen(ONE_VS_TWO.unlock)) app.stack.push(oneVsTwoScene()); else sfx.fault(); },
    });
    items.push({ label: 'BACK', a: () => app.stack.pop() });
    this.menu = new Menu(items, 120);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    this.menu.update(inp.nav);
    if (inp.nav.b) app.stack.pop();
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    center(g, 'MINI-GAMES', 8, UI.hi, 2);
    this.menu.render(g, 34, this.t);
    const all = [...MINI_GAMES, ONE_VS_TWO];
    const d = all[this.menu.i];
    if (d && !isOpen(d.unlock)) {
      center(g, 'LOCKED: TO OPEN', 112, UI.dim);
      wrap(d.hint, 26).forEach((line, k) => center(g, line, 122 + k * 9, UI.text));
    } else if (d) {
      const help: Record<string, string> = {
        star: 'SMASH HIGH BALLS ONTO THE STAR',
        target: 'HIT THE LIT ZONE. 60 SECONDS',
        wall: 'HIT PANELS 1 TO 9 IN ORDER',
        rings: 'SHOOT THROUGH THE RINGS',
        '1v2': 'YOU ALONE VS TWO CPUS',
      };
      wrap(help[d.id] ?? '', 26).forEach((line, k) => center(g, line, 116 + k * 9, UI.dim));
    }
  }
}

function wrap(s: string, n: number) {
  const out: string[] = [];
  let line = '';
  for (const w of s.split(' ')) {
    if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out;
}

class MiniResultScene implements Scene {
  t = 0;
  menu: Menu;
  constructor(public mg: MiniGame, retry: () => Scene) {
    this.menu = new Menu([
      { label: 'RETRY', a: () => app.stack.replace(retry()) },
      { label: 'BACK', a: () => app.stack.pop() },
    ], 60);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    if (this.t > 0.5) this.menu.update(inp.nav);
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    const mg = this.mg;
    center(g, mg.title, 12, UI.hi, 2);
    center(g, `${mg.score}`, 40, '#f8f8f8', 3);
    center(g, `BEST ${mg.best}`, 66, UI.dim);
    if (mg.newBest && Math.floor(this.t * 3) % 2 === 0) center(g, 'NEW RECORD!', 76, '#f870c8');
    mg.earned.forEach((e, k) => center(g, `UNLOCKED: ${e}`, 88 + k * 9, '#58b8f8'));
    this.menu.render(g, 118, this.t);
  }
}

MODES.push({ label: 'MINI-GAMES', order: 30, open: () => new MiniMenuScene() });
