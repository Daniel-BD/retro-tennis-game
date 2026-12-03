import { VIEW } from './config';
import { Game } from './game';
import { initRender, render } from './render';
import { readCtrl } from './input';
import { unlockAudio, toggleMute } from './audio';
import { buildTuning } from './tuning';

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const g = canvas.getContext('2d')!;
g.imageSmoothingEnabled = false;
initRender();

let game = new Game();
(window as unknown as { game: Game }).game = game; // handy for console debugging
const tuning = buildTuning(document.getElementById('tune')!);

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
  unlockAudio();
  if (e.code === 'KeyT' || e.code === 'Backquote') tuning.toggle();
  if (e.code === 'KeyH') game.debug = !game.debug;
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyR') {
    game = new Game();
    (window as unknown as { game: Game }).game = game;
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
