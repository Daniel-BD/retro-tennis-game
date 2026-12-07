import { VIEW } from './config';
import { initRender } from './render';
import { loadSprites } from './spritesheet';
import { readInput } from './input';
import { unlockAudio, toggleMute } from './audio';
import { buildTuning } from './tuning';
import { app, applyAll } from './app';
import { TitleScene } from './scenes';
import './online'; // registers ONLINE in the main menu (ticket 29)
import { initTouch, wantsTouch } from './touch';

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const lcd = document.getElementById('lcd') as HTMLDivElement;
const g = canvas.getContext('2d')!;
g.imageSmoothingEnabled = false;
initRender();

const tuning = buildTuning(document.getElementById('tune')!);

window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
  unlockAudio();
  if (e.code === 'KeyM') toggleMute();
  if (!app.dev) return;
  if (e.code === 'KeyT' || e.code === 'Backquote') tuning.toggle();
  if (e.code === 'KeyH') app.debug = !app.debug;
});
window.addEventListener('pointerdown', unlockAudio);

function fit() {
  let s: number;
  if (document.body.classList.contains('touch')) {
    // Handheld layout: fill the width (portrait) or the height (landscape), any scale, leaving room for the controls.
    const land = window.innerWidth > window.innerHeight;
    const avail = land ? Math.min(window.innerHeight - 50, window.innerWidth - 360) : Math.min(window.innerWidth - 40, window.innerHeight - 300);
    s = Math.max(1, avail / VIEW);
  } else {
    // Controls panel beside the screen on wide windows, below it otherwise; size the screen around it.
    const legend = document.getElementById('legend')!;
    const W = window.innerWidth, H = window.innerHeight;
    document.body.classList.toggle('side', W - H > 220);
    const avail = document.body.classList.contains('side')
      ? Math.min(W - legend.offsetWidth - 120, H - 60)
      : Math.min(W - 60, H - legend.offsetHeight - 80);
    const auto = Math.max(1, Math.floor(avail / VIEW));
    s = app.save.settings.scale || auto;
  }
  canvas.style.width = canvas.style.height = `${VIEW * s}px`;
  lcd.hidden = !app.save.settings.lcd || s < 3;
  lcd.style.width = lcd.style.height = `${VIEW * s}px`;
  lcd.style.backgroundSize = `${s}px ${s}px`;
  canvas.classList.toggle('lcd', app.save.settings.lcd);
}
if (wantsTouch()) initTouch();
app.refreshDisplay = fit;
window.addEventListener('resize', fit);
if (!app.dev) for (const id of ['devkeys', 'devkeys2']) document.getElementById(id)!.hidden = true;
applyAll();

// Fixed 60 Hz simulation, rendered every animation frame.
const STEP = 1 / 60;
let acc = 0;
let last = performance.now();
function frame(now: number) {
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  while (acc >= STEP) {
    app.time += STEP;
    app.stack.update(STEP, readInput());
    acc -= STEP;
  }
  app.stack.render(g);
  requestAnimationFrame(frame);
}

loadSprites().then(() => {
  app.stack.reset(new TitleScene());
  last = performance.now();
  requestAnimationFrame(frame);
});
