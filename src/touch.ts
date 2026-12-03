// On-screen controls for phones and tablets (ticket 28): a d-pad, A / B / A+B, CANCEL and START.
// They write into `touchPad`, which readInput treats like a gamepad for player 1.
import { touchPad } from './input';
import { unlockAudio } from './audio';

/** Touch UI is shown on coarse-pointer devices, or forced with ?touch in the URL. */
export function wantsTouch() {
  const q = globalThis.location?.search ?? '';
  if (q.includes('touch=0')) return false;
  if (q.includes('touch')) return true;
  return !!globalThis.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in globalThis;
}

const buzz = () => (navigator as Navigator & { vibrate?: (ms: number) => boolean }).vibrate?.(8);

/** Which d-pad buttons (12 up, 13 down, 14 left, 15 right) a point on the pad presses: 8 directions with a dead zone. */
export function dpadButtons(dx: number, dy: number, radius: number): number[] {
  const d = Math.hypot(dx, dy);
  if (d < radius * 0.22) return [];
  const a = Math.atan2(dy, dx); // 0 = right, +π/2 = down
  const sector = Math.round(a / (Math.PI / 4)); // -4..4
  const map: Record<number, number[]> = {
    0: [15], 1: [15, 13], 2: [13], 3: [14, 13], 4: [14], [-4]: [14], [-3]: [14, 12], [-2]: [12], [-1]: [15, 12],
  };
  return map[sector];
}

export function initTouch() {
  if (!wantsTouch()) return;
  touchPad.active = true;
  document.body.classList.add('touch');

  const root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML = `
    <div class="dpad" aria-label="d-pad"><i class="u"></i><i class="d"></i><i class="l"></i><i class="r"></i><i class="c"></i></div>
    <div class="face">
      <button class="b" data-btn="0">B</button>
      <button class="a" data-btn="1">A</button>
      <button class="ab" data-btn="0,1">A+B</button>
    </div>
    <div class="sys">
      <button data-btn="8">CANCEL</button>
      <button data-btn="9">START</button>
    </div>`;
  document.getElementById('wrap')!.appendChild(root);

  const set = (btns: number[], on: boolean) => {
    for (const b of btns) {
      touchPad.buttons[b] = on;
      if (on) touchPad.latch[b] = true;
    }
  };

  // Buttons: each pointer holds its own button(s); releasing anywhere lets go.
  const held = new Map<number, number[]>();
  root.querySelectorAll<HTMLButtonElement>('button[data-btn]').forEach((el) => {
    const btns = el.dataset.btn!.split(',').map(Number);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      unlockAudio();
      el.setPointerCapture(e.pointerId);
      held.set(e.pointerId, btns);
      set(btns, true);
      el.classList.add('on');
      buzz();
    });
    const up = (e: PointerEvent) => {
      const b = held.get(e.pointerId);
      if (!b) return;
      held.delete(e.pointerId);
      // Only release buttons no other finger is still holding.
      const still = new Set([...held.values()].flat());
      set(b.filter((x) => !still.has(x)), false);
      el.classList.remove('on');
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });

  // D-pad: slide your thumb around it.
  const pad = root.querySelector<HTMLElement>('.dpad')!;
  let padPointer = -1;
  const aim = (e: PointerEvent) => {
    const r = pad.getBoundingClientRect();
    const dirs = dpadButtons(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), r.width / 2);
    const before = [12, 13, 14, 15].filter((b) => touchPad.buttons[b]).join();
    set([12, 13, 14, 15], false);
    set(dirs, true);
    if (dirs.join() !== before && dirs.length) buzz();
    pad.dataset.dir = dirs.join(',');
  };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    unlockAudio();
    pad.setPointerCapture(e.pointerId);
    padPointer = e.pointerId;
    aim(e);
  });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === padPointer) aim(e); });
  const release = (e: PointerEvent) => {
    if (e.pointerId !== padPointer) return;
    padPointer = -1;
    set([12, 13, 14, 15], false);
    pad.dataset.dir = '';
  };
  pad.addEventListener('pointerup', release);
  pad.addEventListener('pointercancel', release);

  // No page scrolling, zooming or long-press menus while playing.
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
}
