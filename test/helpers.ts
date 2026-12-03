import { vi } from 'vitest';
import { Game } from '../src/game';
import { Ctrl, emptyCtrl } from '../src/ctrl';
import { HALF, NEAR } from '../src/config';

/** Deterministic Math.random for reproducible simulations. */
export function seed(n: number) {
  let a = n >>> 0;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

export const ctrl = (o: Partial<Ctrl> = {}): Ctrl => ({ ...emptyCtrl(), ...o });

/** Run the game for n frames at 60 Hz with a controller function for the near player. */
export function run(g: Game, frames: number, c: (f: number) => Ctrl = () => ctrl()) {
  for (let f = 0; f < frames; f++) g.update(1 / 60, c(f));
}

/** A simple scripted near-side player: serves, chases the ball, picks random shots. */
export function bot(g: Game) {
  let t = 0;
  return (): Ctrl => {
    t++;
    const c = ctrl();
    const p = g.near, b = g.ball;
    if (g.phase === 'serve' && g.server === NEAR) {
      if (p.state === 'serveReady' && t % 40 === 0) c.aPressed = true;
      if (p.state === 'serveToss' && b.vz < 0 && b.z < 3.2) c.aPressed = true;
    } else if (g.incoming(p)) {
      const sim = b.clone();
      let tx = b.x;
      for (let i = 0; i < 200; i++) {
        sim.step(1 / 60);
        if (sim.y >= p.y - 0.3) { tx = sim.x - 0.8; break; }
      }
      const dx = tx - p.x;
      c.mx = Math.abs(dx) > 0.15 ? Math.sign(dx) : 0;
      c.my = p.y < 22 ? 1 : 0;
      if (b.y > HALF - 4 && p.state === 'idle') {
        const r = Math.random();
        if (r < 0.5) c.aPressed = true;
        else if (r < 0.75) c.bPressed = true;
        else c.aPressed = c.bPressed = true;
      }
      if (p.state === 'ready' && p.stateT > 0.1 && Math.random() < 0.05) {
        if (p.shot === 'slice') c.bPressed = true; else c.aPressed = true;
      }
    }
    return c;
  };
}
