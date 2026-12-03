// Tour mode scenes (ticket 27): the academy overworld, dialogue, drills and exams.
import { VIEW, NEAR } from './config';
import { app, persist } from './app';
import { Scene, Menu, Item, UI, INK } from './ui';
import { InputFrame } from './input';
import { drawText, drawTextOutlined, textWidth } from './font';
import { frameCanvas, SHEET } from './spritesheet';
import { sfx } from './audio';
import { ROSTER, charById, CharDef, Pal, HeadStyle } from './characters';
import { courtById } from './courts';
import { FORMATS } from './score';
import { LEVELS } from './ai';
import { MatchScene, ResultsScene, MODES } from './scenes';
import { CharSelectScene } from './charselect';
import { MatchOptions, Game } from './game';
import { StarSmash, TargetRush, PanelWall, SkyRings, MiniGame } from './minigames';
import { checkUnlocks } from './unlocks';
import {
  TourSave, RANKS, StatKey, nextExam, examOpponent, passExam, failExam, train, tourChar, statsOf, Exam,
} from './tour';

const tour = (): TourSave => app.save.tour;

// ───────────────────────────── map ─────────────────────────────

export const TILE = 8;
/** 20×20 tiles. T tree, B building, D door, . grass, = path, c practice court, W pond, G gate, S sign. */
export const ACADEMY_MAP = [
  'TTTTTTTTTTTTTTTTTTTT',
  'T.BBBBBBB..........T',
  'T.BBBBBBB..ccccccc.T',
  'T.BBBDBBB..ccccccc.T',
  'T....=.....ccccccc.T',
  'T....=.....ccccccc.T',
  'T....=.....ccccccc.T',
  'T....=.....ccccccc.T',
  'T....=======.......T',
  'T....=......=......T',
  'T.WWW=......=..TT..T',
  'T.WWW=......=..TT..T',
  'T....=......=......T',
  'T....=========.S...T',
  'T.........=........T',
  'T..TT.....=....TT..T',
  'T..TT.....=....TT..T',
  'T.........=........T',
  'TTTTTTTTT.=.TTTTTTTT',
  'TTTTTTTTTTGTTTTTTTTT',
];
const SOLID = new Set(['T', 'B', 'D', 'W', 'G', 'S']);

export function solidAt(px: number, py: number) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  const row = ACADEMY_MAP[ty];
  if (!row || tx < 0 || tx >= row.length) return true;
  return SOLID.has(row[tx]);
}

let mapCv: HTMLCanvasElement | null = null;
function mapImage() {
  if (mapCv) return mapCv;
  mapCv = document.createElement('canvas');
  mapCv.width = mapCv.height = VIEW;
  const g = mapCv.getContext('2d')!;
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ACADEMY_MAP.forEach((row, ty) => [...row].forEach((ch, tx) => {
    const x = tx * TILE, y = ty * TILE;
    const fill = (c: string, dx = 0, dy = 0, w = TILE, h = TILE) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h); };
    fill('#58a048');
    for (let k = 0; k < 3; k++) fill('#4c9440', Math.floor(rnd() * 8), Math.floor(rnd() * 8), 1, 1);
    switch (ch) {
      case 'T':
        fill('#2c6a30', 0, 1, 8, 6); fill('#387a38', 1, 0, 6, 6); fill('#4c9a48', 2, 1, 2, 2); fill('#604028', 3, 6, 2, 2);
        break;
      case '=': fill('#d8c088'); if (rnd() < 0.5) fill('#c8b078', Math.floor(rnd() * 7), Math.floor(rnd() * 7), 1, 1); break;
      case 'B': {
        const roof = ty === 1;
        fill(roof ? '#a04838' : '#e0a878');
        if (roof) fill('#c05848', 0, 6, 8, 2);
        else if (tx % 2 === 0) fill('#78b8e8', 2, 2, 4, 3); // windows
        break;
      }
      case 'D': fill('#e0a878'); fill('#603020', 1, 1, 6, 7); fill('#f8d048', 5, 4, 1, 1); break;
      case 'c': {
        fill('#3a6ec2');
        const r = [...ACADEMY_MAP[ty]], up = ACADEMY_MAP[ty - 1]?.[tx], dn = ACADEMY_MAP[ty + 1]?.[tx];
        g.fillStyle = '#f8f8f8';
        if (up !== 'c') g.fillRect(x, y + 1, 8, 1);
        if (dn !== 'c') g.fillRect(x, y + 6, 8, 1);
        if (r[tx - 1] !== 'c') g.fillRect(x + 1, y, 1, 8);
        if (r[tx + 1] !== 'c') g.fillRect(x + 6, y, 1, 8);
        if (ty === 4 || ty === 5) { g.fillStyle = '#202838'; if (ty === 5) g.fillRect(x, y, 8, 1); }
        break;
      }
      case 'W': fill('#3880d0'); if (rnd() < 0.6) fill('#88c8f8', Math.floor(rnd() * 6), Math.floor(rnd() * 7), 2, 1); break;
      case 'G': fill('#806040'); fill('#a08060', 0, 2, 8, 1); fill('#a08060', 0, 5, 8, 1); break;
      case 'S': fill('#806040', 3, 4, 2, 4); fill('#e0c890', 0, 0, 8, 5); fill('#604020', 1, 1, 6, 1); fill('#604020', 1, 3, 4, 1); break;
    }
  }));
  return mapCv;
}

// ───────────────────────────── people ─────────────────────────────

interface Npc { id: string; name: string; tx: number; ty: number; style: HeadStyle; pal: Pal; talk: () => void }

const K = '#181820';
const ADA_PAL: Pal = { k: K, c: '#f8f8f8', h: '#909098', s: '#e0a070', w: '#c83838', d: '#f8f8f8', p: '#c83838', e: '#f8f8f8', l: '#e0a070' };
const MO_PAL: Pal = { k: K, c: '#58b8f8', h: '#402818', s: '#b87848', w: '#f8f0d8', d: '#58b8f8', p: '#404860', e: '#383838', l: '#b87848' };

/** Word-wrap to lines of at most n characters. */
export function wrap(s: string, n: number) {
  const out: string[] = [];
  let line = '';
  for (const w of s.split(' ')) {
    if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out;
}

/** A dialogue box: pages of text, then optional choices. */
export class DialogScene implements Scene {
  overlay = true;
  t = 0;
  page = 0;
  pages: string[][];
  menu: Menu | null;
  constructor(public speaker: string, text: string[], choices?: Item[], public onEnd?: () => void) {
    this.pages = [];
    for (const s of text) {
      const lines = wrap(s, 28);
      for (let i = 0; i < lines.length; i += 4) this.pages.push(lines.slice(i, i + 4));
    }
    this.menu = choices?.length ? new Menu(choices.map((c) => ({ ...c, a: () => { app.stack.pop(); c.a?.(); } })), 100) : null;
  }
  get lastPage() { return this.page >= this.pages.length - 1; }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    if (this.t < 0.15) return;
    if (this.lastPage && this.menu) {
      this.menu.update(inp.nav);
      return;
    }
    if (inp.nav.a || inp.nav.b) {
      sfx.ready();
      if (this.lastPage) { app.stack.pop(); this.onEnd?.(); }
      else { this.page++; this.t = 0.1; }
    }
  }
  render(g: CanvasRenderingContext2D) {
    const y = 110;
    g.fillStyle = UI.edge;
    g.fillRect(2, y, VIEW - 4, 48);
    g.fillStyle = UI.panel;
    g.fillRect(3, y + 1, VIEW - 6, 46);
    if (this.speaker) {
      g.fillStyle = UI.edge;
      g.fillRect(6, y - 7, textWidth(this.speaker) + 6, 8);
      drawText(g, this.speaker, 9, y - 6, INK);
    }
    const lines = this.pages[this.page] ?? [];
    const shown = Math.floor(this.t * 60); // typewriter
    let left = shown;
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, left));
      left -= l.length;
      drawText(g, part, 8, y + 5 + i * 10, UI.text);
    });
    if (!this.lastPage && Math.floor(this.t * 3) % 2) drawText(g, '>', VIEW - 12, y + 40, UI.hi);
    if (this.lastPage && this.menu) {
      const n = this.menu.items.length;
      this.menu.render(g, y - 12 - n * 10, this.t);
    }
  }
}

export const say = (speaker: string, text: string[], choices?: Item[], onEnd?: () => void) =>
  app.stack.push(new DialogScene(speaker, text, choices, onEnd));

// ───────────────────────────── academy ─────────────────────────────

export class AcademyScene implements Scene {
  music = 'menu';
  t = 0;
  x = 10 * TILE + 4; // feet position in px
  y = 16 * TILE + 6;
  facing: 'front' | 'back' = 'back';
  mirror = false;
  walk = 0;
  npcs: Npc[];

  constructor() {
    this.npcs = [
      { id: 'mo', name: 'REGISTRAR MO', tx: 5, ty: 4, style: 'band', pal: MO_PAL, talk: () => this.talkMo() },
      { id: 'ada', name: 'COACH ADA', tx: 10, ty: 5, style: 'bun', pal: ADA_PAL, talk: () => this.talkAda() },
      { id: 'kaito', name: 'KAITO', tx: 14, ty: 9, style: charById('kaito').style, pal: charById('kaito').pal, talk: () => this.talkKaito() },
    ];
  }

  private npcAt(x: number, y: number) {
    return this.npcs.find((n) => Math.abs(n.tx * TILE + 4 - x) < 6 && Math.abs(n.ty * TILE + 6 - y) < 4);
  }

  private blocked(x: number, y: number) {
    return solidAt(x - 3, y - 2) || solidAt(x + 3, y - 2) || solidAt(x - 3, y) || solidAt(x + 3, y) || !!this.npcAt(x, y);
  }

  update(dt: number, inp: InputFrame) {
    this.t += dt;
    if (!tour().intro && this.t > 0.3) {
      tour().intro = true;
      persist();
      say('COACH ADA', [
        'WELCOME TO SEASIDE ACADEMY! I AM ADA, YOUR COACH.',
        'TALK TO ME TO TRAIN. EVERY DRILL MAKES ONE OF YOUR STATS GROW.',
        'BUT STATS YOU NEGLECT WILL SLIP A LITTLE AFTER EACH EXAM. KEEP THEM ALL SHARP!',
        'WHEN YOU ARE READY, REGISTRAR MO BY THE CLUBHOUSE DOOR WILL BOOK YOUR RANK EXAMS.',
      ]);
      return;
    }
    const c = inp.p[0];
    const n = inp.nav;
    let mx = c.mx, my = c.my;
    if (Math.abs(mx) < 0.3) mx = 0;
    if (Math.abs(my) < 0.3) my = 0;
    const sp = 48 * dt;
    if (mx || my) {
      const len = Math.hypot(mx, my);
      const nx = this.x + (mx / len) * sp, ny = this.y + (my / len) * sp;
      if (!this.blocked(nx, this.y)) this.x = nx;
      if (!this.blocked(this.x, ny)) this.y = ny;
      this.walk += sp;
      if (my > 0) this.facing = 'front';
      else if (my < 0) this.facing = 'back';
      if (mx) this.mirror = mx < 0;
    }
    if (n.a) this.interact();
    if (n.start || n.b) this.leave();
  }

  /** Whoever is within reach in front of you. */
  private interact() {
    const reach = 13;
    const npc = this.npcs.find((p) => Math.hypot(p.tx * TILE + 4 - this.x, p.ty * TILE + 6 - this.y) < reach);
    if (npc) { sfx.combo(); npc.talk(); return; }
    const tx = Math.floor(this.x / TILE), ty = Math.floor(this.y / TILE);
    for (const [dx, dy] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const ch = ACADEMY_MAP[ty + dy]?.[tx + dx];
      if (ch === 'S') { this.board(); return; }
      if (ch === 'G') { this.leave(); return; }
    }
  }

  private leave() {
    say('', ['LEAVE THE ACADEMY? YOUR PROGRESS IS SAVED.'], [
      { label: 'STAY', a: () => {} },
      { label: 'LEAVE', a: () => app.stack.pop() },
    ]);
  }

  private board() {
    const t = tour(), s = statsOf(t);
    const shots = ['TOPSPIN', 'SLICE', 'FLAT', 'SMASH', ...(t.lob ? ['LOB'] : []), ...(t.drop ? ['DROP'] : [])];
    say('NOTICE BOARD', [
      `RANK: ${RANKS[t.stage]}`,
      `SPEED ${s.speed}  POWER ${s.power}  SPIN ${s.spin}  CONTROL ${s.control}`,
      `SHOTS: ${shots.join(', ')}`,
      nextExam(t) ? `NEXT EXAM: ${nextExam(t)!.title}` : 'ALL EXAMS PASSED. LEGEND!',
    ]);
  }

  private talkAda() {
    const drills: { stat: StatKey; name: string; make: () => MiniGame }[] = [
      { stat: 'speed', name: 'PANEL WALL', make: () => new PanelWall() },
      { stat: 'power', name: 'STAR SMASH', make: () => new StarSmash() },
      { stat: 'spin', name: 'SKY RINGS', make: () => new SkyRings() },
      { stat: 'control', name: 'TARGET RUSH', make: () => new TargetRush() },
    ];
    const s = statsOf(tour());
    say('COACH ADA', ['WHAT SHALL WE WORK ON TODAY?'], [
      ...drills.map((d) => ({ label: `${d.stat.toUpperCase()} ${s[d.stat]}`, a: () => startDrill(d.stat, d.name, d.make) })),
      { label: 'NOT NOW', a: () => {} },
    ]);
  }

  private talkMo() {
    const t = tour(), e = nextExam(t);
    const friendly: Item[] = [
      { label: 'FRIENDLY 1V1', a: () => startFriendly(false) },
      { label: 'FRIENDLY 2V2', a: () => startFriendly(true) },
      { label: 'LATER', a: () => {} },
    ];
    if (!e) { say('REGISTRAR MO', ['YOU HAVE BEATEN EVERYONE. THE ACADEMY IS PROUD OF YOU!', 'FANCY A FRIENDLY MATCH?'], friendly); return; }
    say('REGISTRAR MO', [`RANK: ${RANKS[t.stage]}. NEXT UP: ${e.title}.`, e.intro], [{ label: 'TAKE THE EXAM', a: () => startExam(e) }, ...friendly]);
  }

  private talkKaito() {
    const lines = [
      'NEW HERE? I WILL BE YOUR JUNIOR EXAM. DON\'T BOTHER WARMING UP.',
      'FINE, YOU BEAT ME ONCE. OLGA WILL FLATTEN YOU ON THE CLAY.',
      'DOUBLES IS ALL ABOUT TRUST. MEI COVERS HER HALF, YOU COVER YOURS.',
      'BRUNO HITS HARD BUT TURNS SLOWLY. MAKE HIM RUN!',
      'NOVA READS THE WIND LIKE A BOOK. AIM INTO IT, NOT WITH IT.',
      'THEY SAY ZED\'S BALL BOUNCES WHERE IT WANTS. WATCH THE SPIN.',
      'A LEGEND... I STILL WANT A REMATCH SOMEDAY.',
    ];
    say('KAITO', [lines[Math.min(tour().stage, lines.length - 1)]]);
  }

  render(g: CanvasRenderingContext2D) {
    g.drawImage(mapImage(), 0, 0);
    const people: { y: number; draw: () => void }[] = this.npcs.map((n) => ({
      y: n.ty * TILE + 6,
      draw: () => drawPerson(g, n.tx * TILE + 4, n.ty * TILE + 6, 'front', n.style, 'idle', n.pal, false),
    }));
    const me = tourChar(tour());
    const moving = Math.floor(this.walk / 5);
    people.push({ y: this.y, draw: () => drawPerson(g, this.x, this.y, this.facing, me.style, this.walkingPose(moving), me.pal, this.mirror) });
    people.sort((a, b) => a.y - b.y).forEach((p) => p.draw());
    // Speech marks over whoever you can talk to.
    for (const n of this.npcs) {
      if (Math.hypot(n.tx * TILE + 4 - this.x, n.ty * TILE + 6 - this.y) < 13 && Math.floor(this.t * 3) % 2) {
        drawTextOutlined(g, '!', n.tx * TILE + 3, n.ty * TILE - 22, '#f8d048', INK);
      }
    }
    const rank = RANKS[tour().stage];
    drawTextOutlined(g, rank, 3, 2, '#f8d048', INK);
    const hint = 'A: TALK';
    drawTextOutlined(g, hint, VIEW - 3 - textWidth(hint), 2, '#f8f8f8', INK);
  }

  private lastWalk = 0;
  private walkingPose(step: number) {
    const moving = this.walk !== this.lastWalk;
    this.lastWalk = this.walk;
    return moving ? `run${step % 4}` : 'idle';
  }
}

function drawPerson(g: CanvasRenderingContext2D, x: number, y: number, facing: 'front' | 'back', style: HeadStyle, pose: string, pal: Pal, mirror: boolean) {
  g.fillStyle = 'rgba(8,16,40,0.35)';
  g.fillRect(Math.round(x) - 3, Math.round(y) - 1, 7, 2);
  g.drawImage(frameCanvas(facing, style, pose, pal, mirror), Math.round(x) - SHEET.anchor.x, Math.round(y) - SHEET.anchor.y);
}

// ───────────────────────────── matches and drills ─────────────────────────────

/** Back to the academy with something to say. */
function backToAcademy(speaker: string, text: string[]) {
  app.stack.pop(); // the match / results
  say(speaker, text);
}

/** Lessons not learned yet are locked in tour matches. */
function applyLessons(g: Game) {
  const t = tour();
  const me = g.players[NEAR];
  me.canLob = t.lob;
  me.canDrop = t.drop;
}

export function examOptions(e: Exam): Partial<MatchOptions> {
  const t = tour();
  const me = tourChar(t);
  const rival = examOpponent(e);
  const base = { level: LEVELS[e.level], format: FORMATS[e.format], court: courtById(e.court) };
  if (e.partner) {
    const r2 = examOpponent(e, 'rival2');
    return {
      ...base, doubles: true, humans: [false, true, false, false],
      chars: [rival, me, r2, charById(e.partner)], lefty: [false, t.lefty, false, false],
      names: [`${rival.name}+${r2.name}`.slice(0, 10), 'YOU+' + charById(e.partner).name],
    };
  }
  return { ...base, humans: [false, true], chars: [rival, me], lefty: [false, t.lefty], names: [rival.name, 'YOU'] };
}

function startExam(e: Exam) {
  const opts = examOptions(e);
  app.stack.push(new MatchScene(opts, (g) => {
    const t = tour();
    const won = g.score.winner === NEAR;
    const lines: string[] = [];
    if (won) {
      const r = passExam(t);
      for (const id of r.unlocks) if (!app.save.unlocks.includes(id)) app.save.unlocks.push(id);
      lines.push(`YOU PASSED! YOUR RANK IS NOW ${r.rank}.`);
      for (const l of r.lessons) lines.push(l === 'LOB' ? 'NEW SHOT: LOB! PRESS A, THEN B WHILE READY.' : 'NEW SHOT: DROP SHOT! PRESS B, THEN A WHILE READY.');
      for (const id of r.unlocks) lines.push(`${charById(id).name} CAN NOW BE PICKED IN EXHIBITION!`);
      if (r.slipped.length) lines.push(`UNTRAINED STATS SLIPPED: ${r.slipped.join(', ').toUpperCase()}.`);
      if (r.done) lines.push('YOU BEAT ZED. YOU ARE A LEGEND OF SEASIDE ACADEMY!');
    } else {
      const slipped = failExam(t);
      lines.push('NOT THIS TIME. TRAIN WITH ADA AND TRY AGAIN.');
      if (slipped.length) lines.push(`UNTRAINED STATS SLIPPED: ${slipped.join(', ').toUpperCase()}.`);
    }
    for (const u of checkUnlocks()) lines.push(`UNLOCKED: ${u}!`);
    persist();
    app.stack.replace(new ResultsScene(g, opts, [{ label: 'CONTINUE', a: () => backToAcademy(won ? 'REGISTRAR MO' : 'COACH ADA', lines) }]));
  }, applyLessons));
}

function startFriendly(doubles: boolean) {
  const t = tour();
  const pool = ROSTER.filter((c) => !c.unlock || app.save.unlocks.includes(c.unlock));
  const pick = () => pool[Math.floor(Math.random() * pool.length)];
  const me = tourChar(t);
  const opts: Partial<MatchOptions> = doubles
    ? { doubles: true, humans: [false, true, false, false], chars: [pick(), me, pick(), pick()], lefty: [false, t.lefty, false, false], names: ['RIVALS', 'YOU+PAL'] }
    : { humans: [false, true], chars: [pick(), me], lefty: [false, t.lefty], names: ['FRIEND', 'YOU'] };
  Object.assign(opts, { level: LEVELS[Math.min(3, Math.max(1, t.stage - 1))], format: FORMATS[0], court: courtById('hard') });
  app.stack.push(new MatchScene(opts, (g) => {
    app.stack.replace(new ResultsScene(g, opts, [{ label: 'CONTINUE', a: () => backToAcademy('REGISTRAR MO', ['GOOD GAME! FRIENDLIES DO NOT COUNT FOR RANK, BUT THEY KEEP YOU SHARP.']) }]));
  }, applyLessons));
}

function startDrill(stat: StatKey, name: string, make: () => MiniGame) {
  const t = tour();
  let mg: MiniGame;
  const opts: Partial<MatchOptions> = { court: courtById('hard'), chars: [ROSTER[0], tourChar(t) as CharDef], lefty: [false, t.lefty], format: FORMATS[0], names: ['MACHINE', 'YOU'] };
  app.stack.push(new MatchScene(opts, () => {
    const r = train(t, stat, mg.score);
    persist();
    const up = r.after > r.before ? ` ${stat.toUpperCase()} ROSE TO ${r.after}!` : '';
    backToAcademy('COACH ADA', [`${name}: ${mg.score} POINTS. +${r.xp} ${stat.toUpperCase()} XP.${up}`]);
  }, (g) => { mg = make(); mg.attach(g); applyLessons(g); }));
}

// ───────────────────────────── entry ─────────────────────────────

export function openTour(): Scene {
  const t = tour();
  if (t.char) return new AcademyScene();
  // First visit: pick a look. Everyone starts with the same modest stats.
  return new CharSelectScene(1, ([p]) => {
    t.char = p.char.id;
    t.lefty = p.lefty;
    persist();
    app.stack.replace(new AcademyScene());
  }, 'CHOOSE YOUR LOOK');
}

MODES.push({ label: 'TOUR', order: 5, open: openTour });
