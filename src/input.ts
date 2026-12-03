// Keyboard + gamepad → per-player controllers and menu navigation. Bindings come from the save data.
import type { Ctrl } from './ctrl';
export type { Ctrl } from './ctrl';
export { emptyCtrl } from './ctrl';

export interface Binding {
  up: string[]; down: string[]; left: string[]; right: string[];
  a: string[]; b: string[]; cancel: string[]; start: string[];
}
export type Action = keyof Binding;

/** One player on the keyboard uses everything; two players split it left/right. */
export const SOLO_KEYS: Binding = {
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  a: ['KeyX', 'KeyK', 'Space'], b: ['KeyZ', 'KeyJ'], cancel: ['KeyC', 'ShiftLeft', 'ShiftRight'], start: ['Enter', 'Escape'],
};
export const P1_KEYS: Binding = {
  up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  a: ['KeyG'], b: ['KeyF'], cancel: ['KeyQ'], start: ['Escape', 'Tab'],
};
export const P2_KEYS: Binding = {
  up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
  a: ['Period'], b: ['Comma'], cancel: ['Slash'], start: ['Enter'],
};

export interface Nav { up: boolean; down: boolean; left: boolean; right: boolean; a: boolean; b: boolean; start: boolean }
export interface InputFrame { p: [Ctrl, Ctrl]; nav: Nav }

export const input = {
  twoPlayer: false,
  sets: { solo: SOLO_KEYS, p1: P1_KEYS, p2: P2_KEYS }, // solo = one player; p1/p2 = split keyboard
  padSwap: false, // true = Xbox layout (bottom face button = A)
  /** Set by a settings screen to grab the next key press instead of playing. */
  capture: null as ((code: string) => void) | null,
};

const down = new Set<string>();
const pressed = new Set<string>(); // edges for gameplay (no key repeat)
const navPressed = new Set<string>(); // edges for menus (with key repeat)
const NO_DEFAULT = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'];

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
    if (NO_DEFAULT.includes(e.code)) e.preventDefault();
    if (input.capture) {
      const cb = input.capture;
      input.capture = null;
      cb(e.code);
      return;
    }
    if (!e.repeat) pressed.add(e.code);
    navPressed.add(e.code);
    down.add(e.code);
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());
}

const emptyCtrlLocal = (): Ctrl => ({ mx: 0, my: 0, aPressed: false, bPressed: false, aDown: false, bDown: false, cancel: false });
const padPrev: Record<number, boolean[]> = {};
/** On-screen touch controls (ticket 28) act like one more gamepad, always player 1, standard button layout:
 *  0 = B, 1 = A, 8 = cancel, 9 = start, 12-15 = d-pad up/down/left/right. */
export const touchPad = {
  active: false, index: 99, buttons: Array<boolean>(16).fill(false), axes: [0, 0],
  /** Presses not yet seen by readInput: a quick tap can press and release between two frames. */
  latch: Array<boolean>(16).fill(false),
};
const padRepeat: Record<number, number> = {};

function keyCtrl(k: Binding): Ctrl {
  const any = (codes: string[]) => codes.some((c) => down.has(c));
  const edge = (codes: string[]) => codes.some((c) => pressed.has(c));
  return {
    mx: (any(k.right) ? 1 : 0) - (any(k.left) ? 1 : 0),
    my: (any(k.down) ? 1 : 0) - (any(k.up) ? 1 : 0),
    aPressed: edge(k.a), bPressed: edge(k.b), aDown: any(k.a), bDown: any(k.b), cancel: edge(k.cancel),
  };
}

/** Called once per fixed simulation step; consumes the "pressed" edges. */
export function readInput(): InputFrame {
  const S = input.sets;
  const binds = input.twoPlayer ? [S.p1, S.p2] : [S.solo];
  const p: [Ctrl, Ctrl] = [keyCtrl(binds[0]), input.twoPlayer ? keyCtrl(binds[1]) : emptyCtrlLocal()];
  const navKey = (a: Action) => binds.some((k) => k[a].some((c) => navPressed.has(c)));
  const nav: Nav = {
    up: navKey('up'), down: navKey('down'), left: navKey('left'), right: navKey('right'),
    a: navKey('a') || navPressed.has('Enter'), b: navKey('b') || navPressed.has('Backspace'),
    start: binds.some((k) => k.start.some((c) => pressed.has(c))),
  };
  pressed.clear();
  navPressed.clear();

  let padSlot = 0;
  type PadLike = { index: number; buttons: readonly ({ pressed: boolean } | boolean)[]; axes: readonly number[] };
  const pads: (PadLike | null)[] = [...(globalThis.navigator?.getGamepads?.() ?? [])];
  if (touchPad.active) pads.push(touchPad);
  for (const pad of pads) {
    if (!pad) continue;
    const isTouch = pad === touchPad;
    const c = isTouch ? p[0] : p[input.twoPlayer ? Math.min(1, padSlot++) : 0];
    const b = pad.buttons.map((x, i) => (typeof x === 'boolean' ? x || (isTouch && touchPad.latch[i]) : x.pressed));
    if (isTouch) touchPad.latch.fill(false);
    const prev = padPrev[pad.index] ?? [];
    const edge = (i: number) => !!b[i] && !prev[i];
    // Nintendo layout: right/top face buttons = A. Xbox layout: bottom/left = A.
    const [aBtns, bBtns] = input.padSwap && !isTouch ? [[0, 2], [1, 3]] : [[1, 3], [0, 2]];
    const aEdge = aBtns.some(edge), bEdge = bBtns.some(edge);
    if (aEdge) c.aPressed = true;
    if (bEdge) c.bPressed = true;
    if (edge(8)) c.cancel = true; // Select / Back
    c.aDown ||= aBtns.some((i) => b[i]);
    c.bDown ||= bBtns.some((i) => b[i]);
    const ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0;
    let dx = Math.abs(ax) > 0.3 ? Math.sign(ax) : 0, dy = Math.abs(ay) > 0.3 ? Math.sign(ay) : 0;
    if (b[14]) dx = -1;
    if (b[15]) dx = 1;
    if (b[12]) dy = -1;
    if (b[13]) dy = 1;
    if (dx) c.mx = dx;
    if (dy) c.my = dy;
    // Menu navigation with auto-repeat.
    const dirNow = dx || dy;
    const wasDir = padRepeat[pad.index] ?? 0;
    padRepeat[pad.index] = dirNow ? wasDir + 1 : 0;
    const fire = dirNow && (wasDir === 0 || (wasDir > 18 && wasDir % 6 === 0));
    if (fire) {
      if (dy < 0) nav.up = true;
      if (dy > 0) nav.down = true;
      if (dx < 0) nav.left = true;
      if (dx > 0) nav.right = true;
    }
    if (aEdge) nav.a = true;
    if (bEdge) nav.b = true;
    if (edge(9)) nav.start = true; // Start
    padPrev[pad.index] = b;
  }
  return { p, nav };
}

/** Readable key name for menus: "KeyX" → "X". */
export function keyName(code: string) {
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '').replace('Left', 'L').replace('Right', 'R').toUpperCase();
}
