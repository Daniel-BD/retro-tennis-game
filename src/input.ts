export interface Ctrl {
  mx: number;
  my: number;
  aPressed: boolean; // A = topspin
  bPressed: boolean; // B = slice
  aDown: boolean;
  bDown: boolean;
  cancel: boolean; // Select: drop a readied/charging shot
}

export const emptyCtrl = (): Ctrl => ({ mx: 0, my: 0, aPressed: false, bPressed: false, aDown: false, bDown: false, cancel: false });

const A_KEYS = ['KeyX', 'KeyK', 'Space'];
const B_KEYS = ['KeyZ', 'KeyJ'];
const CANCEL_KEYS = ['KeyC', 'ShiftLeft', 'ShiftRight'];
const down = new Set<string>();
const pressed = new Set<string>();

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  down.add(e.code);
});
window.addEventListener('keyup', (e) => down.delete(e.code));
window.addEventListener('blur', () => down.clear());

const padPrev: Record<number, boolean[]> = {};

/** Called once per fixed simulation step; consumes the "pressed" edges. */
export function readCtrl(): Ctrl {
  const k = (codes: string[]) => codes.some((c) => down.has(c));
  let mx = (k(['ArrowRight', 'KeyD']) ? 1 : 0) - (k(['ArrowLeft', 'KeyA']) ? 1 : 0);
  let my = (k(['ArrowDown', 'KeyS']) ? 1 : 0) - (k(['ArrowUp', 'KeyW']) ? 1 : 0);
  let aPressed = A_KEYS.some((c) => pressed.has(c));
  let bPressed = B_KEYS.some((c) => pressed.has(c));
  let aDown = k(A_KEYS);
  let bDown = k(B_KEYS);
  let cancel = CANCEL_KEYS.some((c) => pressed.has(c));
  pressed.clear();

  for (const pad of navigator.getGamepads?.() ?? []) {
    if (!pad) continue;
    const b = pad.buttons.map((x) => x.pressed);
    const prev = padPrev[pad.index] ?? [];
    const edge = (i: number) => !!b[i] && !prev[i];
    // Nintendo-style positions: right/top face button = A, bottom/left = B.
    if (edge(1) || edge(3)) aPressed = true;
    if (edge(0) || edge(2)) bPressed = true;
    if (edge(8)) cancel = true; // Select / Back
    aDown ||= !!(b[1] || b[3]);
    bDown ||= !!(b[0] || b[2]);
    const ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0;
    if (Math.abs(ax) > 0.3) mx = Math.sign(ax);
    if (Math.abs(ay) > 0.3) my = Math.sign(ay);
    if (b[14]) mx = -1;
    if (b[15]) mx = 1;
    if (b[12]) my = -1;
    if (b[13]) my = 1;
    padPrev[pad.index] = b;
  }
  return { mx, my, aPressed, bPressed, aDown, bDown, cancel };
}
