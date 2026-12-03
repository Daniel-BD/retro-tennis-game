import { VIEW } from './config';
import { Game } from './game';
import { initRender, render } from './render';
import { readCtrl } from './input';
import { unlockAudio, toggleMute } from './audio';
import { buildTuning } from './tuning';
import { LEVELS } from './ai';
import { FAR } from './config';

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const g = canvas.getContext('2d')!;
g.imageSmoothingEnabled = false;
initRender();

// CPU difficulty (dev toggle until the menus in ticket 12): L cycles it.
let level = Math.min(LEVELS.length - 1, +(localStorage.getItem('pixel-tennis-level') ?? 1) || 0);
function newGame() {
  const g = new Game();
  g.brains[FAR]!.level = LEVELS[level];
  (window as unknown as { game: Game }).game = g; // handy for console debugging
  return g;
}
let game = newGame();
const tuning = buildTuning(document.getElementById('tune')!);

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
  unlockAudio();
  if (e.code === 'KeyT' || e.code === 'Backquote') tuning.toggle();
  if (e.code === 'KeyH') game.debug = !game.debug;
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyR') game = newGame();
  if (e.code === 'KeyL') {
    level = (level + 1) % LEVELS.length;
    localStorage.setItem('pixel-tennis-level', String(level));
    game.brains[FAR]!.level = LEVELS[level];
    game.msg(`CPU ${LEVELS[level].name}`, '#b888f8');
  }
});
window.addEventListener('pointerdown', unlockAudio);

function fit() {
  const avail = Math.min(window.innerWidth - 80, window.innerHeight - 140);
  const s = Math.max(1, Math.floor(avail / VIEW));
  canvas.style.width = canvas.style.height = `${VIEW * s}px`;
}
window.addEventListener('resize', fit);
fit();

// Fixed 60 Hz simulation, rendered every animation frame.
const STEP = 1 / 60;
let acc = 0;
let last = performance.now();
function frame(now: number) {
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  while (acc >= STEP) {
    game.update(STEP, readCtrl());
    acc -= STEP;
  }
  render(g, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
